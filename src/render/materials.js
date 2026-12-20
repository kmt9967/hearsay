// What things are made of. One material draws every wall, road and roof from a stack of photographs; another draws window panes
// with rooms behind them. `grounded` gives any material the town's baked light: less sky in an alley, lamp light at night.
import * as THREE from 'three';
import { SHORE, WIDTH } from '../core/city.js';

const one = new THREE.DataTexture(new Uint8Array([255, 0, 128, 128]), 1, 1);
one.needsUpdate = true;
export const shared = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uBake: { value: one },
  uLampTint: { value: new THREE.Color('#ffd8ae') },
  uGlow: { value: new THREE.Color() },
  uBeam: { value: new THREE.Vector4() },
  uAim: { value: new THREE.Vector2(0, 1) }, // the headlamps of the car you drive: where, how bright, which way
  uMirror: { value: null },
  uMirrorOn: { value: 0 },
  uScreen: { value: new THREE.Vector2(1, 1) },
};
/** The part of the town the baked light covers: left, top, width, depth in metres. The baking tool uses the same numbers. */
export const BAKED = { x: -8, z: -8, w: WIDTH + 16, d: SHORE + 48 };

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }`;
const BAKE = `
  uniform sampler2D uBake; uniform float uNight; uniform vec3 uLampTint; uniform vec4 uBeam; uniform vec2 uAim;
  vec3 beamAt(vec3 p, vec3 n) { vec3 d = p - uBeam.xyz; float z = dot(d.xz, uAim); if (uBeam.w < .01 || z < .15) return vec3(0.); float x = dot(d.xz, vec2(uAim.y, -uAim.x)), w = 1.2 + z * .4, h = .45 + z * .085, up = (d.y + z * .02) / h; return vec3(1., .88, .68) * uBeam.w * smoothstep(.15, 3.5, z) * exp(-x * x / (w * w) - max(0., up) * max(0., up) * 1.2) / (1. + z * z * .006) * (.22 + .78 * max(0., dot(n, -normalize(d - vec3(0., z * .16, 0.))))); }
  vec4 bakedAt(vec3 p, vec3 n) { return texture2D(uBake, (p.xz + n.xz * .7 - vec2(${BAKED.x.toFixed(1)}, ${BAKED.z.toFixed(1)})) / vec2(${BAKED.w.toFixed(1)}, ${BAKED.d.toFixed(1)})); }
  float skyAt(vec4 b, float y) { return mix(b.r, 1., smoothstep(0., 15., y)); }
  vec3 lampAt(vec4 b, vec3 p, vec3 n) { vec2 d = (b.ba * 255. - 128.) / 127.; vec3 l = vec3(d.x, max(.12, (4. - p.y) * .25 * (1.1 - length(d))), d.y); return uLampTint * uNight * b.g * b.g * 3.4 * max(0., .25 + .75 * dot(n, normalize(l))) * exp(-max(0., p.y - 3.) * .34); }`;
// Runs after three.js has added up its own lights.
const WORLD_NORMAL = '#include <normal_fragment_maps>\nvec3 wn = inverseTransformDirection(normal, viewMatrix);';
const LIT = `
  { vec4 bk = bakedAt(vWorld, wn); float open = skyAt(bk, vWorld.y); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open;
    reflectedLight.directDiffuse += BRDF_Lambert(LITBY) * (lampAt(bk, vWorld, wn) + beamAt(vWorld, wn)) * 3.14159; }`;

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
      .replace('#include <normal_fragment_maps>', WORLD_NORMAL)
      .replace('#include <aomap_fragment>', LIT.replace('LITBY', lambert ? 'diffuseColor.rgb' : 'material.diffuseColor'));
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
        float openSky = skyAt(bakedAt(vWorld, vFacing), vWorld.y), damp = uWet * (ground ? 1. : .45), pool = 0.;
        ${rich ? 'vec4 dt = texture(uDetail, key); if (ground) pool = uWet * smoothstep(.56, .68, noise(vWorld.xz * .42) * .7 + noise(vWorld.xz * 1.7) * .18 + (1. - dt.a) * .22);' : ''}
        diffuseColor.rgb *= 1. - damp * .42;`,
      );
    if (!rich) return;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(mix(clamp(dt.b, .18, 1.), .38, damp * .75), .03, pool);',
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
        '#include <common>\nattribute vec4 aPane; attribute vec2 aRoom; varying vec4 vPane; flat varying vec2 vRoom;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane; vRoom = aRoom;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vPane; flat varying vec2 vRoom; uniform vec3 uGlow;${NOISE}
        vec3 shelf(vec2 p, float seed, vec3 tone) {                             // a counter, then shelves; what stands on them differs from shop to shop
          vec3 wood = mix(vec3(.2, .12, .07), vec3(.3, .2, .12), fract(seed * 7.7)), wall = tone * mix(.5, .95, fract(seed * 3.9)); float a = fract(seed * 11.3), b = fract(seed * 17.1);
          if (p.y < .5) return wood * (fract(p.x * 1.6) < .04 ? .5 : 1.); if (p.y < .56) return wood * 1.7; if (p.y > 2.15 + b * .4) return wall;
          vec2 g = vec2(p.x * mix(2.4, 5.4, a), p.y * mix(1.7, 2.6, b)), f = fract(g); float id = hash(floor(g) + seed * 91.), tall = .3 + id * .45, w = mix(.36, .24, id) * (a < .5 && f.y > tall * .7 ? .55 : 1.); if (f.y < .07) return wood;
          vec3 one = mix(vec3(.5, .18, .12), vec3(.7, .62, .42), b), two = mix(vec3(.2, .34, .36), vec3(.42, .46, .26), a);
          return id > .2 && abs(f.x - .5) < w && f.y < tall ? mix(one, two, step(.5, fract(id * 9.))) * (.7 + .5 * fract(id * 31.)) : wall * (.75 + .25 * f.y); }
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
        float kind = vRoom.x, seed = vRoom.y, lamp, on = step(1. - mix(.6, .96, step(.5, kind)), fract(seed * 17.31)) * smoothstep(fract(seed * 5.7) * .6, fract(seed * 5.7) * .6 + .25, uNight);
        vec2 q = vPane.xy, size = vPane.zw; vec3 c = room(q, size, inside, kind, seed, lamp), cloth = mix(vec3(.62, .57, .46), vec3(.4, .16, .12), step(.6, fract(seed * 29.)));
        float drawn = kind > .5 ? 0. : mix(.1, .34, fract(seed * 41.)) * size.x, fold = .78 + .22 * sin(q.x * 46. + seed * 9.), curtain = kind > .5 ? 0. : max(step(q.x, drawn), step(size.x - drawn, q.x)); curtain = max(curtain, kind > .5 ? 0. : step(.86, fract(seed * 53.)) * step(size.y * .4, q.y));
        vec3 warm = mix(vec3(1., .62, .3), vec3(1., .76, .5), fract(seed * 23.)) * (kind > .5 ? 1.25 : 1.), open = vec3(skyAt(bakedAt(vWorld, vFacing), vWorld.y));
        float trade = kind > .5 && kind < 1.5 ? .2 * (1. - uNight) : 0.;   // shops keep a light on by day
        vec3 seen = mix(c * (uGlow * mix(.1, .3, step(.5, kind)) * open + warm * (on + trade) * lamp), cloth * fold * (uGlow * .32 * open + warm * on * .42), curtain);
        diffuseColor.rgb = vec3(.004);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += seen * 1.5;${rich ? '' : ' { float f = pow(1. - abs(inside.z), 3.); outgoingLight += uGlow * (.1 + .5 * f) * open; }'}\n#include <opaque_fragment>`,
      );
  });
}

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
    },
    vertexShader: `
    uniform float uTime; varying vec3 vP;
    void main(){ vec3 p = position; p.y += sin(p.x * .09 + uTime * .9) * .12 + sin(p.z * .13 - uTime * .7) * .1; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `
    uniform float uTime, uNight, uMirrorOn; uniform vec3 uDeep, uSky, uTop, uSun, uSunTint; uniform vec2 uFog, uScreen; uniform sampler2D uWave, uMirror; varying vec3 vP;${NOISE}
    void main(){
      vec3 v = cameraPosition - vP; float d = length(v); v /= d;
      vec2 a = texture2D(uWave, vP.xz * .045 + vec2(uTime * .012, uTime * .007)).xy + texture2D(uWave, vP.zx * .11 - vec2(uTime * .02, uTime * .011)).xy + texture2D(uWave, vP.xz * .31 + vec2(-uTime * .03, uTime * .024)).xy * .6 - 1.3;
      float calm = 1. / (1. + d * .012); vec3 n = normalize(vec3(a.x * .55 * calm, 1., a.y * .55 * calm)), r = reflect(-v, n); r.y = abs(r.y);
      float f = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.); vec3 sky = mix(uSky, uTop, pow(clamp(r.y * 1.5, 0., 1.), .6));
      if (uMirrorOn > .5) { vec2 at = gl_FragCoord.xy / uScreen + n.xz * vec2(.07, .12); vec4 m = texture2D(uMirror, vec2(at.x, 1. - at.y)); sky = mix(sky, m.rgb, .85); }
      vec3 c = mix(uDeep * (.75 + .5 * noise(vP.xz * .05)), sky, f);
      c += uSunTint * pow(max(dot(r, uSun), 0.), 240.) * 5. * calm + uSunTint * pow(max(dot(r, uSun), 0.), 24.) * .12;
      float edge = smoothstep(2.6, 0., vP.z - ${SHORE.toFixed(1)} + noise(vP.xz * 1.4 + uTime * .4) * 1.6); c += edge * .16 * (uSky + .03);
      c += smoothstep(.74, .95, noise(vP.xz * vec2(.35, .8) + uTime * vec2(.2, .35)) * (.5 + a.x)) * .1 * uSky;
      gl_FragColor = vec4(mix(c, uSky, smoothstep(uFog.x, uFog.y * 1.7, d)), 1.);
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
