// What things are made of. One material draws every wall, road and roof from a stack of photographs; another draws window panes
// with rooms behind them. `grounded` gives any material the town's baked light: less sky in an alley, lamp light at night.
import { BANKS, banks } from './banks.js';
import * as THREE from 'three';
import { OLD_NX, PITCH, SHORE, WIDTH } from '../core/city.js';
import { LEVELS, RISE, STRIP, STRIPS, TOP, X0, X1, Z0, Z1, STAIR } from '../core/decks.js';

const dark = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
dark.needsUpdate = true;
const one = new THREE.DataTexture(new Uint8Array([255, 0, 128, 128]), 1, 1);
one.needsUpdate = true;
export const shared = {
  uNight: { value: 0 },
  uHour: { value: 12 },
  uTime: { value: 0 },
  uSea: { value: .2 },
  uBody: { value: new THREE.Vector4() },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uBake: { value: one },
  uSpill: { value: dark },
  uLampTint: { value: new THREE.Color('#ffd8ae') },
  uGlow: { value: new THREE.Color() },
  uFlash: { value: new THREE.Vector4() },
  uFlashTint: { value: new THREE.Color() }, // the nearest patrol car or ambulance on a call (beacons.js)
  uBeam: { value: new THREE.Vector4() },
  uAim: { value: new THREE.Vector2(0, 1) }, // the headlamps of the car you drive: where, how bright, which way
  uRoom: { value: new THREE.Vector4() }, // the walls of the room whose lamp is lit: x0, z0, x1, z1 (rooms.js, homes.js, flat.js)
  uStorey: { value: new THREE.Vector2(0, 4.3) }, // its floor and its ceiling
  uFill: { value: new THREE.Vector3() }, // what its walls and ceiling send back of the lamps: without it only the floor under the one real lamp was light
  uGhost: { value: new THREE.Vector4() }, // a post or sign between you and the camera: x, z, how far round it, and how far gone it is (view.js)
  uYou: { value: new THREE.Vector4() }, // whom the camera looks at, and how much room to leave round them: what grows in between thins out (trees.js, view.js)
  uMirror: { value: null },
  uMirrorOn: { value: 0 },
  uScreen: { value: new THREE.Vector2(1, 1) },
};
/** The part of the town the baked light covers: left, top, width, depth in metres. The baking tool uses the same numbers. */
export const BAKED = { x: -8, z: -8, w: WIDTH + 16, d: SHORE + 48 };

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }`;
// Under the decks of the car park: less sky the further in you go, and rows of strip lights that are always on.
const n1 = (v) => v.toFixed(2),
  PARK = `
  float parkIn(vec3 p) { if (p.y > ${n1(TOP - .1)}) return -1.; vec2 e = min(p.xz - vec2(${n1(X0)}, ${n1(Z0)}), vec2(${n1(X1)}, ${n1(Z1)}) - p.xz); return min(e.x, e.y); }
  vec3 stripAt(vec3 p, vec3 n) { vec3 c = vec3(0.); float up = ${n1(STRIP)} - mod(p.y - ${n1(LEVELS[0] - .02)}, ${n1(RISE)}); for (int k = 0; k < 3; k++) { vec3 d = vec3(0., up, (k == 0 ? ${n1(STRIPS[0])} : k == 1 ? ${n1(STRIPS[1])} : ${n1(STRIPS[2])}) - p.z); c += vec3(.94, 1., .93) * (.22 + .78 * max(0., dot(n, normalize(d)))) / (1. + dot(d, d) * .2); } if (p.x > ${n1(STAIR.box.x0 + .1)} && p.x < ${n1(STAIR.box.x1 - .1)} && p.z > ${n1(STAIR.box.z0 + .1)} && p.z < ${n1(STAIR.box.z1 - .1)}) { vec3 d = vec3(${n1(STAIR.box.x0 + .3)}, up - .3, 157.1) - p; c = c * .6 + vec3(1., .95, .84) * 2.6 * (.5 + .5 * max(0., dot(n, normalize(d)))) / (1. + dot(d, d) * .14); } return c * .62; }`;
const BAKE = `
  uniform vec4 uRoom; uniform vec2 uStorey; uniform vec3 uFill;
  float inRoom(vec3 p) { vec2 q = min(p.xz - uRoom.xy, uRoom.zw - p.xz); return smoothstep(-.14, -.04, min(q.x, q.y)) * step(uStorey.x, p.y) * step(p.y, uStorey.y); }      /* as far as the face of its walls, not through them */
  uniform sampler2D uBake, uSpill; uniform float uNight; uniform vec3 uLampTint; uniform vec4 uBeam, uFlash; uniform vec3 uFlashTint; uniform vec2 uAim;
  vec3 flashAt(vec3 p, vec3 n) { if (uFlash.w < .01) return vec3(0.); vec3 d = uFlash.xyz - p; float r = dot(d, d); return uFlashTint * uFlash.w * (.25 + .75 * max(0., dot(n, d) / sqrt(r + .01))) / (1. + r * .035) * smoothstep(900., 200., r); }
  vec3 beamAt(vec3 p, vec3 n) { vec3 d = p - uBeam.xyz; float z = dot(d.xz, uAim); if (uBeam.w < .01 || z < .15) return vec3(0.); float x = dot(d.xz, vec2(uAim.y, -uAim.x)), w = 1.2 + z * .4, h = .45 + z * .085, up = (d.y + z * .02) / h; return vec3(1., .88, .68) * uBeam.w * smoothstep(.15, 3.5, z) * exp(-x * x / (w * w) - max(0., up) * max(0., up) * 1.2) / (1. + z * z * .006) * (.22 + .78 * max(0., dot(n, -normalize(d - vec3(0., z * .16, 0.))))); }
  vec4 bakedAt(vec3 p, vec3 n) { return texture2D(uBake, (p.xz + n.xz * .7 - vec2(${BAKED.x.toFixed(1)}, ${BAKED.z.toFixed(1)})) / vec2(${BAKED.w.toFixed(1)}, ${BAKED.d.toFixed(1)})); }
  vec3 spillAt(vec3 p, vec3 n) { vec3 s = texture2D(uSpill, (p.xz + n.xz * .9 - vec2(${BAKED.x.toFixed(1)}, ${BAKED.z.toFixed(1)})) / vec2(${BAKED.w.toFixed(1)}, ${BAKED.d.toFixed(1)})).rgb; return s * s * 2. * uNight * (n.y > .5 ? 1. : .5 + .3 * n.y) * exp(-max(0., p.y - 1.6) * .55); }      // what shops and signs throw on the street (spill.js)
  float skyAt(vec4 b, float y) { return mix(.45 + .55 * b.r, 1., smoothstep(0., 15., y)); }      // where little sky is seen, the walls opposite still send some light back
  vec3 lampAt(vec4 b, vec3 p, vec3 n) { vec2 d = (b.ba * 255. - 128.) / 127.; vec3 l = vec3(d.x, max(.12, (4. - p.y) * .25 * (1.1 - length(d))), d.y); return uLampTint * uNight * b.g * b.g * 3.4 * max(0., .25 + .75 * dot(n, normalize(l))) * exp(-max(0., p.y - 3.) * .34); }
${PARK}`;
// Runs after three.js has added up its own lights.
const WORLD_NORMAL = '#include <normal_fragment_maps>\nvec3 wn = inverseTransformDirection(normal, viewMatrix);';
const LIT = `
  { vec4 bk = bakedAt(vWorld, wn); float open = skyAt(bk, vWorld.y), pk = parkIn(vWorld); if (pk > .02) { open = mix(.8, .26, smoothstep(0., 9., pk)); reflectedLight.directDiffuse += BRDF_Lambert(LITBY) * stripAt(vWorld, wn) * 3.14159; } reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open;
    if (uFill.x > .005) reflectedLight.directDiffuse += BRDF_Lambert(LITBY) * uFill * inRoom(vWorld) * (.82 + .18 * wn.y) * 3.14159;
    if (uNight + uFlash.w + uBeam.w > .005) /* by day none of it is lit */ reflectedLight.directDiffuse += BRDF_Lambert(LITBY) * (lampAt(bk, vWorld, wn) + spillAt(vWorld, wn) + flashAt(vWorld, wn) + beamAt(vWorld, wn)) * 3.14159; }`;

/** The one lamp in the town that is a real light hangs in a room, and shines no further than its walls. */
const INSIDE = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  `getPointLightInfo( pointLight, geometryPosition, directLight );
    directLight.color *= inRoom(vWorld);`,
);
/** Lights one room, and only that: its walls {x0, z0, x1, z1}, its floor and ceiling, and how bright the light off its walls is. */
export function lightRoom(r, y0, y1, fill) {
  shared.uRoom.value.set(r.x0, r.z0, r.x1, r.z1);
  shared.uStorey.value.set(y0, y1);
  shared.uFill.value.set(1, .84, .62).multiplyScalar(fill);
}
/** Adds the baked light to a three.js material. `more` may change the shader further. */
export function grounded(m, more) {
  const lambert = m.isMeshLambertMaterial;
  m.onBeforeCompile = (s, gl) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld; varying vec3 vFacing;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        vWorld = (modelMatrix * q).xyz; vFacing = inverseTransformDirection(normalize(transformedNormal), viewMatrix); }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld; varying vec3 vFacing;${BAKE}`)
      .replace('#include <lights_fragment_begin>', INSIDE)
      .replace('#include <normal_fragment_maps>', WORLD_NORMAL)
      .replace('#include <aomap_fragment>', LIT.replaceAll('LITBY', lambert ? 'diffuseColor.rgb' : 'material.diffuseColor'));
    more?.(s, gl);
  };
  m.customProgramCacheKey = () => `${m.type}${more ?? ''}`;
  return m;
}

/** Roads, walls, roofs and everything built from them. `t` holds the texture stacks, and `rich` asks for bumps and puddles. */
export function surfaceMaterial(t, rich) {
  const m = rich ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }) : new THREE.MeshLambertMaterial();
  return grounded(m, (s) => {
    Object.assign(s.uniforms, { uColour: { value: t.colour }, uDetail: { value: t.detail } });
    /* whatever stands at that spot draws in to nothing. Done to the corners, not the pixels: a shader that may drop pixels costs every wall in town its early depth test */
    s.vertexShader = s.vertexShader.replace('#include <common>', 'uniform vec4 uGhost;\n#include <common>').replace(
      'viewMatrix); }',
      `viewMatrix);
        if (uGhost.w > 0. && distance(vWorld.xz, uGhost.xy) < (vWorld.y > .2 ? uGhost.z : abs(vFacing.y) < .5 ? .3 : 0.)) { vWorld.xz = mix(vWorld.xz, uGhost.xy, uGhost.w); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); } }`,
    );
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aTint; varying vec2 vUvM; varying vec3 vTint; flat varying float vLayer;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvUvM = uv; vTint = aTint.rgb * aTint.rgb / 65025.; vLayer = aTint.a;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uColour, uDetail; uniform float uWet, uRain, uTime, uMirrorOn; uniform sampler2D uMirror; uniform vec2 uScreen; varying vec2 vUvM; varying vec3 vTint; flat varying float vLayer;${NOISE}`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 key = vec3(vUvM, vLayer); vec4 tx = texture(uColour, key); bool ground = vFacing.y > .9 && vWorld.y < .3;
        float patchy = noise(vWorld.xz * .13 + vWorld.y * .11) * .6 + noise(vWorld.xz * .61 + vWorld.y * .4) * .4;
        diffuseColor.rgb = tx.rgb * vTint * (ground ? .78 + .4 * patchy : .88 + .22 * patchy);
        if (!ground && abs(vFacing.y) < .5) diffuseColor.rgb *= mix(vec3(.66, .63, .58), vec3(1.), smoothstep(.1, 1.5 + patchy * 1.6, vWorld.y));   // splashes and soot low on the walls
        float openSky = skyAt(bakedAt(vWorld, vFacing), vWorld.y), damp = ground ? smoothstep(0., .3, uWet * 1.45 - .45 * (1. - patchy)) : uWet * .45, pool = 0.;      // it dries in patches
        ${rich ? 'vec4 dt = texture(uDetail, key); if (ground) pool = smoothstep(.02, .3, uWet) * smoothstep(.92 - .36 * uWet, 1.04 - .36 * uWet, noise(vWorld.xz * .42) * .7 + noise(vWorld.xz * 1.7) * .18 + (1. - dt.a) * .22);' : ''}
        if (ground && vWorld.z > ${(SHORE + 2).toFixed(1)}) damp = max(damp, smoothstep(${(SHORE + 4.2).toFixed(1)}, ${(SHORE + 6.4).toFixed(1)}, vWorld.z + (noise(vWorld.xz * .45) - .5) * 2.2));      // sand the waves have been over
        if (uWet > .01) { float dry = 1. - max(inRoom(vWorld), smoothstep(0., 1.5, parkIn(vWorld))); damp *= dry; pool *= dry; }      // no rain on a shop's floor, nor under the decks of the car park
        diffuseColor.rgb *= 1. - damp * mix(.5, .36, smoothstep(${(SHORE - 6).toFixed(1)}, ${(SHORE + 5).toFixed(1)}, vWorld.z));`,
      );
    if (!rich) return;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = vFacing.y < -.9 ? 1. : mix(mix(clamp(dt.b, .18, 1.), .38, damp * .75), .03, pool); if (vFacing.y > .5) roughnessFactor = max(roughnessFactor, (vWorld.y > .3 ? .82 : .5) * inRoom(vWorld));      /* a ceiling is flat paint: it shone; and a table top under the lamp went white from across it */',
      )
      .replace(
        WORLD_NORMAL,
        `
        vec3 N = normalize(vFacing), T = abs(N.y) > .98 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x)), B = cross(N, T);
        vec2 bump = (dt.rg * 2. - 1.) * (1. - pool);
        if (pool > .1 && uRain > .05) { vec2 g = vWorld.xz * 3.5, c = floor(g); float ph = fract(uTime * 1.3 + hash(c) * 7.), r = length(fract(g) - .5); bump += (fract(g) - .5) * sin((r - ph * .5) * 42.) * smoothstep(.12, 0., abs(r - ph * .5)) * (1. - ph) * .9 * uRain; }
        vec3 wn = normalize(T * bump.x + B * bump.y + N * 1.); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (uMirrorOn > .5 && ground && damp > .02) {                              // what stands in the street, seen upside down in the wet
          vec2 at = gl_FragCoord.xy / uScreen + wn.xz * vec2(.05, .09); float f = pow(1. - max(dot(normalize(cameraPosition - vWorld), vec3(0., 1., 0.)), 0.), 4.);
          outgoingLight = mix(outgoingLight, texture2D(uMirror, vec2(at.x, 1. - at.y)).rgb, mix(damp * (1. - dt.b * .6) * (.06 + .5 * f), .1 + .85 * f, pool));
        }
        #include <opaque_fragment>`,
      );
  });
}

/** Glass: reflects the sky, and shows a furnished room that lights up in the evening. */
export function paneMaterial(rich) {
  const m = rich
    ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .06, metalness: 0, envMapIntensity: 1.5 })
    : new THREE.MeshLambertMaterial();
  return grounded(m, (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aPane, aRoom; varying vec4 vPane; flat varying vec4 vRoom;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane; vRoom = aRoom;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vPane; flat varying vec4 vRoom; uniform vec3 uGlow; uniform float uHour;${NOISE}
        // Who still has a light on. A home: from dusk until its own bedtime, again before dawn if they rise early, and a few all night. A shop: while it is open (spill.js, burning), and one in four leaves a small lamp.
        float awake(float seed) { float h = uHour < 12. ? uHour + 24. : uHour, up = 29. + 1.7 * fract(seed * 19.9); return max(step(.24, fract(seed * 17.31)) * step(h, 21.6 + 4. * fract(seed * 43.7)), max(step(fract(seed * 61.3), .42) * step(up, h) * step(h, 34.), step(fract(seed * 97.1), .07))); }
        float trading(vec2 hours) { float stays = step(99., hours.x), from = hours.x - 100. * stays; return uHour >= from && uHour < hours.y || uHour + 24. < hours.y ? 1. : .3 * stays; }
        vec3 shelf(vec2 p, float seed, vec3 tone) {                             // a counter, then shelves; what stands on them differs from shop to shop
          vec3 wood = mix(vec3(.2, .12, .07), vec3(.3, .2, .12), fract(seed * 7.7)), wall = tone * mix(.5, .95, fract(seed * 3.9)); float a = fract(seed * 11.3), b = fract(seed * 17.1);
          if (p.y < .5) return wood * (fract(p.x * 1.6) < .04 ? .5 : 1.); if (p.y < .56) return wood * 1.7; if (p.y > 2.15 + b * .4) return wall;
          vec2 g = vec2(p.x * mix(2.4, 5.4, a), p.y * mix(1.7, 2.6, b)), f = fract(g); float id = hash(floor(g) + seed * 91.), tall = .3 + id * .45, w = mix(.36, .24, id) * (a < .5 && f.y > tall * .7 ? .55 : 1.); if (f.y < .07) return wood;
          vec3 one = mix(vec3(.5, .18, .12), vec3(.7, .62, .42), b), two = mix(vec3(.2, .34, .36), vec3(.42, .46, .26), a);
          return id > .2 && abs(f.x - .5) < w && f.y < tall ? mix(one, two, step(.5, fract(id * 9.))) * (.7 + .5 * fract(id * 31.)) : wall * (.75 + .25 * f.y); }
        // What stands on the ledge just behind the glass, by trade (render/houses.js TRADE): colour, and in w whether there is anything here. Looked at on a plane of its own, so it moves against the shop behind it.
        vec4 display(vec2 p, vec2 size, float trade, float seed) {
          if (p.x < .05 || p.x > size.x - .05 || p.y < 0. || p.y > size.y) return vec4(0.); vec4 no = vec4(0.);
          if (trade < 1.5) {                                                      // two tiers of loaves
            float row = step(.42, p.y), y = p.y - row * .42; if (row > 1.5 || p.y > .84) return no; if (y < .04) return vec4(.62, .56, .44, 1.); vec2 g = vec2(p.x / .3 + row * .5, y); float id = hash(vec2(floor(g.x), row + seed * 37.)), w = mix(.11, .145, id), h = mix(.09, .15, fract(id * 7.)); vec2 f = vec2((fract(g.x) - .5) * .3 / w, (g.y - .04) / h);
            float r = f.x * f.x + f.y * f.y; if (r > 1. || id < .12) return no; float cut = step(.82, sin(f.x * 9. + f.y * 2.)) * step(.35, f.y); return vec4(mix(vec3(.5, .24, .08), vec3(.72, .44, .17), f.y) * (1. - .35 * r) + cut * .16, 1.); }
          if (trade < 2.5) {                                                      // dummies in coats and dresses
            float n = max(1., floor(size.x / .85)), u = p.x / size.x * n, id = hash(vec2(floor(u), seed * 53.)), x = (fract(u) - .5) * size.x / n, y = p.y; vec3 col = mix(mix(vec3(.4, .1, .09), vec3(.1, .17, .3), step(.33, id)), mix(vec3(.45, .38, .24), vec3(.12, .26, .2), step(.8, id)), step(.6, id));
            if (y > 1.72) return no; if (y > 1.5) return abs(x) < .055 ? vec4(.55, .46, .34, 1.) : no; float gown = step(.5, fract(id * 9.)), w = y > 1.36 ? mix(.07, .2, (1.5 - y) / .14) : y > .98 ? mix(.14, .2, (y - .98) / .38) : mix(.14, mix(.19, .3, gown), min(1., (.98 - y) / .55)); if (y < mix(.55, .3, gown)) return abs(x) < .018 || (y < .04 && abs(x) < .14) ? vec4(.1, .08, .07, 1.) : no;
            if (abs(x) > w) return no; float fold = .8 + .2 * sin(x * 60. + id * 9.) * (1. - step(.98, y)); if (gown < .5 && abs(x) < (y - .95) * .16) return vec4(.62, .6, .54, 1.); return vec4(col * fold * (1.1 - 1.6 * abs(x)), 1.); }
          if (trade < 3.5) {                                                      // books standing open to be looked at
            float row = floor(p.y / .36); if (row > 2.) return no; vec2 g = vec2(p.x / .27 + row * .37, p.y - row * .36); float id = hash(vec2(floor(g.x), row + seed * 71.)); if (g.y < .03) return vec4(.2, .13, .08, 1.); float x = (fract(g.x) - .5) * .27, h = mix(.2, .29, id); if (id < .14 || abs(x) > .095 || g.y > h) return no;
            vec3 col = .5 + .5 * cos(6.283 * (id * 1.7 + vec3(0., .33, .6))); col = mix(vec3(dot(col, vec3(.33))), col, .3) * .42; return vec4(abs(g.y - h * .68) < .025 && abs(x) < .06 ? vec3(.7, .62, .42) : col * (abs(x) > .085 ? .6 : 1.), 1.); }
          if (trade < 4.5) {                                                      // crates, tipped to the street, heaped up
            float n = max(1., floor(size.x / .6)), u = p.x / size.x * n, id = hash(vec2(floor(u), seed * 83.)), x = (fract(u) - .5) * size.x / n, y = p.y; if (abs(x) > .27) return no; if (y < .24) return vec4(mix(vec3(.45, .32, .18), vec3(.3, .2, .1), step(.86, fract(y * 12.))), 1.);
            vec2 g = vec2(x / .085, (y - .24) / .075); g.x += .5 * mod(floor(g.y), 2.); if (y > .24 + .26 * (1. - x * x / .075) - .06) return no; float o = length(fract(g) - .5); vec3 col = id < .25 ? vec3(.62, .1, .06) : id < .5 ? vec3(.75, .36, .06) : id < .75 ? vec3(.2, .4, .1) : vec3(.52, .42, .24); return vec4(col * (o > .5 ? .35 : 1.15 - o) * (.85 + .3 * hash(floor(g))), 1.); }
          if (trade < 5.5) {                                                      // clocks and sets, each with a dial
            float row = floor(p.y / .5); if (row > 1.) return no; vec2 g = vec2(p.x / .44 + row * .5, p.y - row * .5); float id = hash(vec2(floor(g.x), row + seed * 29.)), x = (fract(g.x) - .5) * .44, y = g.y, w = mix(.1, .18, id), h = mix(.2, .36, fract(id * 5.)); if (y < .03) return vec4(.24, .16, .1, 1.); if (id < .1 || abs(x) > w || y > h) return no;
            float r = length(vec2(x, y - h * .6)); if (r < .07) return vec4(abs(x) < .006 && y > h * .6 || (abs(y - h * .6) < .006 && x > 0. && r < .045) ? vec3(.05) : r > .062 ? vec3(.5, .36, .12) : vec3(.78, .74, .62), 1.); return vec4(mix(vec3(.3, .15, .07), vec3(.16, .1, .06), fract(id * 3.)) * (y < h * .22 && fract(x * 40.) < .4 ? .5 : 1.), 1.); }
          if (trade < 6.5 || trade > 9.5) {                                                      // a rail, and what hangs from it
            float top = size.y - .28, y = top - p.y; if (abs(y) < .014) return vec4(.5, .5, .5, 1.); if (y < 0.) return no; float u = p.x / .23, id = hash(vec2(floor(u), seed * 47.)), x = (fract(u) - .5) * .23, h = mix(.36, .72, id), fish = step(trade, 7.); if (id < .16) return no; if (y < .07) return abs(x) < .005 ? vec4(.5, .5, .5, 1.) : no; float t = (y - .07) / h; if (t > 1.) return no;
            float w = mix(.065, .08, id) * sqrt(max(0., sin(3.1416 * pow(t, mix(.62, .85, fish))))); if (abs(x) > w) return no; return vec4(fish > .5 ? mix(vec3(.3, .38, .44), vec3(.72, .74, .72), smoothstep(-.05, .05, x)) : mix(vec3(.42, .09, .07), vec3(.72, .55, .46), step(.55, noise(vec2(x * 40., y * 14. + id * 9.)))), 1.); }
          if (trade < 7.5) {                                                      // pairs of boots on steps
            float row = floor(p.y / .36); if (row > 1.) return no; vec2 g = vec2(p.x / .34 + row * .5, p.y - row * .36); float id = hash(vec2(floor(g.x), row + seed * 61.)), x = (fract(g.x) - .5) * .34, y = g.y - .03; if (y < 0.) return vec4(.3, .2, .12, 1.); float tall = mix(.1, .25, id); bool shaft = x > -.09 && x < .01 && y < tall, foot = x > -.09 && x < .12 && y < .085 - .035 * smoothstep(.02, .12, x); if (id < .1 || !(shaft || foot)) return no;
            return vec4(y < .018 ? vec3(.05) : mix(vec3(.26, .13, .06), vec3(.09, .07, .06), step(.5, fract(id * 7.))) * (1. + 3. * x), 1.); }
          if (trade < 8.5) {                                                      // wheels leaning in a row
            float n = max(1., floor(size.x / .78)), u = p.x / size.x * n, id = hash(vec2(floor(u), seed * 31.)), x = (fract(u) - .5) * size.x / n, R = mix(.27, .36, id), y = p.y - R, r = length(vec2(x, y)); if (r > R) return no; if (r > R - .06) return vec4(vec3(.05), 1.); if (r > R - .085) return vec4(.6, .6, .58, 1.); if (r < .035) return vec4(.5, .5, .5, 1.); return abs(fract(atan(y, x) * 2.2282 + id) - .5) * r < .012 ? vec4(.62, .62, .6, 1.) : no; }
          { vec2 g = vec2(p.x / .62, p.y / .66); float id = hash(floor(g) + seed * 43.); vec2 f = (fract(g) - .5) * vec2(.62, .66), h = mix(vec2(.16, .22), vec2(.26, .19), id); if (g.y > 3. || id < .15 || any(greaterThan(abs(f), h))) return no; vec2 e = h - abs(f); if (min(e.x, e.y) < .035) return vec4(mix(vec3(.5, .36, .12), vec3(.16, .09, .05), step(.6, id)), 1.);
            float hill = f.y - .04 * sin(f.x * 14. + id * 20.); return vec4(hill > 0. ? mix(vec3(.62, .6, .5), vec3(.32, .44, .54), f.y * 5.) : mix(vec3(.2, .28, .14), vec3(.36, .3, .16), fract(id * 9.)), 1.); }
        }
        // Looks through the pane into a box the size of the window's room, and paints whichever wall the eye meets.
        vec3 room(vec2 q, vec2 size, vec3 v, float kind, float seed, out float lamp) {
          vec2 pad = kind > .5 ? vec2(.2, .4) : vec2(1.1, .7); vec3 lo = vec3(-pad.x, -pad.y, -3.2), hi = vec3(size.x + pad.x, size.y + pad.y * .8, 0.), o = vec3(q, 0.);
          vec3 t = (mix(lo, hi, step(0., v)) - o) / v; float d = min(min(t.x, t.y), abs(t.z)); vec3 p = o + v * d;
          vec3 tone = kind > .5 ? vec3(.5, .42, .32) : mix(vec3(.42, .36, .28), mix(vec3(.3, .38, .36), vec3(.46, .3, .25), fract(seed * 7.)), fract(seed * 3.3)), c = tone;
          if (d == abs(t.z)) {                                                      // the back wall: goods on shelves, or a picture and a cupboard
            if (kind > .5) c = shelf(p.xy, seed, tone);
            else { vec2 f = p.xy - vec2(size.x * fract(seed * 13.), size.y * .6); if (abs(f.x) < .32 && abs(f.y) < .24) c = abs(f.x) > .27 || abs(f.y) > .19 ? vec3(.3, .2, .08) : mix(vec3(.2, .26, .3), vec3(.45, .38, .2), f.y * 2. + .5); if (p.y < .5 && fract(seed * 5.) > .4) c = vec3(.2, .12, .07); }
          } else if (d == t.x && kind > .5) c = shelf(p.zy, seed + .37, tone) * .8;
          else if (d == t.y) c = v.y > 0. ? vec3(.62, .58, .5) : vec3(.24, .15, .09);
          lamp = 1.6 / (1. + dot(p - vec3(size.x * .5, size.y * .95, -1.5), p - vec3(size.x * .5, size.y * .95, -1.5)) * .55); return c;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 Nf = normalize(vFacing), Tf = normalize(vec3(Nf.z, 0., -Nf.x)), look = normalize(vWorld - cameraPosition), inside = vec3(dot(look, Tf), look.y, dot(look, Nf)); inside = vec3(abs(inside.x) < 1e-3 ? 1e-3 : inside.x, abs(inside.y) < 1e-3 ? 1e-3 : inside.y, min(inside.z, -1e-3));
        float kind = vRoom.x, seed = vRoom.y, lamp, busy = kind > .5 ? trading(vRoom.zw) : 1., on = (kind > .5 ? kind > 1.5 ? 0. : busy : awake(seed)) * smoothstep(fract(seed * 5.7) * .6, fract(seed * 5.7) * .6 + .25, uNight);
        vec2 q = vPane.xy, size = vPane.zw; vec3 c = room(q, size, inside, kind, seed, lamp); if (kind > 1.005 && kind < 1.5) { vec4 out_ = display(q + inside.xy * (.42 / -inside.z), size, floor((kind - 1.) * 100. + .5), seed); if (out_.w > .5) { c = out_.rgb; lamp = .62; } } vec3 cloth = mix(vec3(.62, .57, .46), vec3(.4, .16, .12), step(.6, fract(seed * 29.)));
        float drawn = kind > .5 ? 0. : mix(.1, .34, fract(seed * 41.)) * size.x, fold = .78 + .22 * sin(q.x * 46. + seed * 9.), curtain = kind > .5 ? 0. : max(step(q.x, drawn), step(size.x - drawn, q.x)); curtain = max(curtain, kind > .5 ? 0. : step(.86, fract(seed * 53.)) * step(size.y * .4, q.y));
        vec3 warm = mix(vec3(1., .62, .3), vec3(1., .76, .5), fract(seed * 23.)) * (kind > .5 ? 1.25 : 1.), open = vec3(skyAt(bakedAt(vWorld, vFacing), vWorld.y));
        float trade = kind > .5 && kind < 1.5 ? .2 * (1. - uNight) * busy : 0.;   // shops keep a light on by day
        vec3 lane = uLampTint * uNight * mix(.05, .16, step(.5, kind)) * (.35 + bakedAt(vWorld, vFacing).g);      /* the street lamps look in a little: a dark window is not a black board */
        vec3 seen = mix(c * (lane + uGlow * mix(.1, .3, step(.5, kind)) * open + warm * (on + trade) * lamp), cloth * fold * (lane * .8 + uGlow * .32 * open + warm * on * .42), curtain);
        diffuseColor.rgb = vec3(.004);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += seen * 1.5;${rich ? '' : ' { float f = pow(1. - abs(inside.z), 3.); outgoingLight += uGlow * (.1 + .5 * f) * open; }'}\n#include <opaque_fragment>`,
      );
  });
}

const BEACH = (OLD_NX + 3) * PITCH + 2; // where the quay ends and the sand begins
export const seaMaterial = (normal) =>
  new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uDeep: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uTop: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunTint: { value: new THREE.Color() },
      uWave: { value: normal },
      uFog: { value: new THREE.Vector2(70, 330) },
      fogBank: { value: banks },
    },
    vertexShader: `
    uniform float uTime, uSea; varying vec3 vP;
    void main(){ vec3 p = position; p.y += (sin(p.x * .09 + uTime * .9) * .12 + sin(p.z * .13 - uTime * .7) * .1) * (.5 + 1.6 * uSea) + sin(p.x * .05 + p.z * .21 + uTime * 1.35) * .22 * uSea * uSea; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `
    uniform float uTime, uNight, uMirrorOn, uRain, uSea; uniform vec4 uBody; uniform vec3 uGlow, uDeep, uSky, uTop, uSun, uSunTint; uniform vec2 uFog, uScreen; uniform sampler2D uWave, uMirror; uniform vec4 fogBank; varying vec3 vP;${NOISE}${BANKS}
    void main(){
      vec3 v = cameraPosition - vP; float d = length(v); v /= d;
      vec2 a = texture2D(uWave, vP.xz * .045 + vec2(uTime * .012, uTime * .007)).xy + texture2D(uWave, vP.zx * .11 - vec2(uTime * .02, uTime * .011)).xy + texture2D(uWave, vP.xz * .31 + vec2(-uTime * .03, uTime * .024)).xy * .6 - 1.3;
      float calm = 1. / (1. + d * .012); float chop = .42 + .65 * uSea; vec3 n = vec3(a.x * chop * calm, 1., a.y * chop * calm);
      // off the beach the swell rises, breaks in long uneven rows, and runs up the sand
      float q = vP.z - ${(SHORE + 7.9).toFixed(1)}, bay = smoothstep(${BEACH.toFixed(1)}, ${(BEACH + 9).toFixed(1)}, vP.x), surf = 0., front = 0., lace = 0., shoal = 9.;
      if (bay > 0. && q < 46.) {
        float rag = 1.1 + (texture2D(uWave, vP.xz * .075 + .3).x - .5) * 2.8 + (texture2D(uWave, vP.zx * .33).y - .5) * 1.2, row = (q + noise(vP.xz * vec2(.045, .02)) * 11. + rag * smoothstep(60., 12., d)) / 9.5 + uTime * .17, f = fract(row), thin = min(.5, fwidth(row) * 1.6), broad = noise(vec2(vP.x * .07 + floor(row) * 5.3, floor(row) * 1.7)), near = smoothstep(20. + 21. * uSea, 9. + 13. * uSea, q + broad * 8.);
        lace = noise(vP.xz * 2.6 + vec2(0., uTime * .5)) * .6 + noise(vP.xz * 6.1 - uTime * .3) * .4; front = exp((f - 1.) * 5.) * (1. - smoothstep(1. - max(thin, .16), 1., f)) * smoothstep(40. + 10. * uSea, 9., q) * smoothstep(-1., 3., q) * bay;
        surf = near * smoothstep(0., thin, f) * smoothstep(.12, .4, broad) * (smoothstep(.1, .03, f) * mix(.35 + .65 * smoothstep(.25, .6, lace), 1., smoothstep(12., 45., d)) + exp(-f * 4.2) * smoothstep(.36, .74, lace + .22 * exp(-f * 6.))) * smoothstep(-2.5, 0., q); shoal = vP.y + (vP.z - ${(SHORE - 4).toFixed(1)}) * .0957 - .04; n.z -= front * .5;
      }
      n = normalize(n); vec3 r = reflect(-v, n); r.y = abs(r.y);
      float f = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.); vec3 sky = mix(uSky, uTop, pow(clamp(r.y * 1.5, 0., 1.), .6));
      if (uMirrorOn > .5) { vec2 at = gl_FragCoord.xy / uScreen + n.xz * vec2(.07, .12); vec4 m = texture2D(uMirror, vec2(at.x, 1. - at.y)); sky = mix(sky, m.rgb, .85); }
      vec3 c = mix(uDeep * (.75 + .5 * noise(vP.xz * .05)) + uNight * vec3(.007, .012, .021) * (.55 + .9 * smoothstep(-.35, .5, a.x + a.y)) * exp(-d * .02), sky, f);      // by night a little of the sky gets into the water, or you would be swimming in ink
      c = mix(c, uGlow * vec3(.5, .43, .3) * .5, exp(-max(shoal, 0.) * 4.5) * .8 * bay); c = mix(c, uGlow * vec3(.2, .42, .4) * .4, smoothstep(26., 4., q) * .3 * bay);      // sand showing through where it is shallow
      c += uSunTint * pow(max(dot(r, uSun), 0.), 240.) * 5. * calm + uSunTint * pow(max(dot(r, uSun), 0.), 24.) * .12;
      float edge = smoothstep(2.6, 0., vP.z - ${SHORE.toFixed(1)} + noise(vP.xz * 1.4 + uTime * .4) * 1.6); c += edge * .16 * (uSky + .03);
      c += smoothstep(.74, .95, noise(vP.xz * vec2(.35, .8) + uTime * vec2(.2, .35)) * (.5 + a.x)) * .1 * uSky;
      if (uSea > .4) { float cap = noise(vP.xz * vec2(.09, .3) + uTime * vec2(.05, .28)) * .72 + noise(vP.xz * vec2(.5, 1.7) - uTime * .4) * .28; c = mix(c, uGlow * .8, smoothstep(.93 - .2 * uSea, 1.02 - .2 * uSea, cap) * .75 * smoothstep(.4, .75, uSea) * calm); }      // white horses
      if (uBody.w > .01) { vec2 o = vP.xz - uBody.xy; float r = length(o); if (r < 7.) { float ring = sin(r * 6. - uTime * 6. + noise(vP.xz * 1.3) * 2.5) * exp(-r * .7) * smoothstep(.2, 1., r) * uBody.w, fz = noise(vP.xz * 3.1 + uTime * .5) * .5 + noise(vP.xz * 8.3 - uTime * .8) * .3 + noise(vP.zx * 19. + uTime) * .2; c += ring * .06 * (uSky + .04); c = mix(c, uGlow * .8 + uNight * vec3(.03, .04, .055), smoothstep(1.3, .1, r + (fz - .5) * 1.1) * smoothstep(.42, .8, fz) * .45 * uBody.w); } }      // the water round somebody in it
      c = mix(c, uGlow * .82 + uSunTint * .03, clamp(surf + smoothstep(.17, .02, shoal) * smoothstep(.3, .62, lace) * bay, 0., 1.) * .86);
      if (uRain > .1 && d < 45.) { vec2 g = vP.xz * 3.2, e = floor(g); float k = uTime * 1.7 + hash(e) * 7., ph = fract(k), r = length(fract(g) - .5); c += smoothstep(.07, .0, abs(r - ph * .42)) * (1. - ph) * step(1. - .55 * uRain, hash(e + floor(k))) * .2 * smoothstep(45., 12., d) * uSky; }
      gl_FragColor = vec4(mix(c, uSky, smoothstep(uFog.x, uFog.y * 1.7, d * thick(cameraPosition, vP))), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });

/** The sky: a gradient, a sun or moon, drifting clouds that take the light, and stars. */
export const skyMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      ...shared,
      uTop: { value: new THREE.Color() },
      uLow: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunTint: { value: new THREE.Color() },
      uCover: { value: .45 },
      uSunSize: { value: 1 },
    },
    vertexShader: `
    varying vec3 vD;
    void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `
    uniform vec3 uTop, uLow, uSun, uSunTint; uniform float uNight, uTime, uCover, uSunSize; varying vec3 vD;${NOISE}
    float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
    void main(){
      vec3 d = normalize(vD); float up = max(d.y, 0.), sd = max(dot(d, uSun), 0.);
      vec3 c = mix(uLow, uTop, pow(clamp(up * 1.5, 0., 1.), .6)); c += uSunTint * (pow(sd, 6.) * .1 + pow(sd, 60.) * .22) * (1. - uNight * .7);
      vec3 disc = uSunTint * smoothstep(.99935, .99965, sd) * mix(14., 1.6, uNight);
      vec3 cell = floor(d * 150.), off = fract(d * 150.) - .5; float pick = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5); c += smoothstep(.4, .05, length(off)) * step(.994, pick) * (.2 + 150. * (pick - .994)) * smoothstep(.55, 1., uNight) * smoothstep(.05, .4, up);
      vec2 p = d.xz / (up + .16) * 1.15 + vec2(uTime * .004, uTime * .0015); float n = fbm(p + fbm(p * .7) * .5), edge = 1. - uCover, cl = smoothstep(edge, edge + .26, n) * smoothstep(0., .16, up);
      float thick = smoothstep(edge, edge + .5, fbm(p + uSun.xz * .16)); vec3 lit = mix(uLow, vec3(dot(uLow, vec3(.33))), .4) * 1.08 + uSunTint * (.2 + .5 * pow(sd, 4.)), dark = mix(uTop, uLow, .55) * mix(.62, .9, clamp((uCover - .46) * 2.4, 0., 1.));
      c = mix(c + disc, mix(lit, dark, thick * .8), cl * .92);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });

let dot;
/** A soft round spot, used for lamp glow. */
export function radial() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let k = 0; k <= 12; k++) {
    const r = k / 12;
    g.addColorStop(r, `rgba(255,255,255,${((1 - r) ** 2 * Math.exp(-r * 1.6)).toFixed(3)})`);
  }
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}
