// The town on the stage: blocks that swap between full and simple, sky, sea, lamps, and the light of every hour and weather.
import { drift } from './banks.js';
import * as THREE from 'three';
import { NX, NZ, PITCH, SHORE, WIDTH } from '../core/city.js';
import { STEP_AT } from '../core/night.js';
import { Rng } from '../core/rng.js';
import { labelMaterial, letter } from './lettering.js';
import { life, rainfall, signs } from './dressing.js';
import { bathing, heave, now as tide } from './bathing.js';
import { BAY, WATER } from '../core/bay.js';
import { BAKED, grounded, paneMaterial, radial, seaMaterial, shared, skyMaterial, surfaceMaterial } from './materials.js';
import { Mesh, Panes } from './mesh.js';
import { LAMPS, PARTY, cell, harbour, land, landmarks } from './town.js';
import { country, northWall } from './country.js';
import { fishingBoat } from './props.js';
import { castSpill, forget, relight, spill, tube, tubes } from './spill.js';
import { VENDORS as VENDORS_AT } from '../core/fixtures.js';
import { plantSprigs, plantTrees, plantWoods, sprigMaterial, walkWoods } from './trees.js';

const color = (c) => new THREE.Color(c);
// Sky through the day: hour, top, horizon, sun colour, sun strength, ambient strength.
const KEYS = [
  [0, '#070d20', '#16233f', '#8fa6dc', 1.25, 1.45],
  [4.8, '#0c1530', '#26324f', '#8fa6dc', 1, 1.35],
  [6.2, '#4a6390', '#d8ab90', '#ffb884', 1.9, .68],
  [8.5, '#3f74ad', '#b9cfdb', '#ffe6c4', 3.9, .95],
  [12, '#3a70b0', '#bcd3e2', '#fff2de', 4.4, .88],
  [16, '#3f72ad', '#c6d2d6', '#ffe9c8', 4.1, .85],
  [18, '#4e6a9c', '#d8bea4', '#ffcb98', 3.6, 1.0],
  [19.6, '#34416c', '#b48c80', '#ffb890', 2.3, 1.15],
  [20.8, '#16223f', '#4a4a68', '#8fa6dc', .95, 1.4],
  [22, '#080f24', '#1a2845', '#8fa6dc', 1.25, 1.45],
  [24.01, '#070d20', '#16233f', '#8fa6dc', 1.25, 1.45],
].map(([h, a, c, s, i, m]) => ({ h, a: color(a), c: color(c), s: color(s), i, m }));

/** Things that stand still and may be hidden behind houses: { o, x0, x1, z0, z1, top } (hidden.js). */
export const VEILED = [];
/** Notes how much room something takes up, whatever it is made of. */
function veil(o) {
  const B = new THREE.Box3(),
    one = new THREE.Box3();
  o.updateMatrixWorld(true);
  o.traverse((m) => {
    if (!m.geometry) return;
    if (m.isInstancedMesh) {
      m.computeBoundingBox();
      one.copy(m.boundingBox);
    } else {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      one.copy(m.geometry.boundingBox);
    }
    B.union(one.applyMatrix4(m.matrixWorld));
  });
  VEILED.push({ o, x0: B.min.x, x1: B.max.x, z0: B.min.z, z1: B.max.z, top: B.max.y });
}
/** One wide shape as many, by area, sharing the same points: only the ones in view are worked out. */
function parcels(mesh, size) {
  const g = mesh.geometry,
    p = g.attributes.position,
    ix = g.index.array,
    by = new Map();
  for (let k = 0; k < ix.length; k += 3) {
    const key = `${Math.floor((p.getX(ix[k]) + p.getX(ix[k + 1]) + p.getX(ix[k + 2])) / 3 / size)},${Math.floor((p.getZ(ix[k]) + p.getZ(ix[k + 1]) + p.getZ(ix[k + 2])) / 3 / size)}`;
    let l = by.get(key);
    if (!l) by.set(key, (l = []));
    l.push(ix[k], ix[k + 1], ix[k + 2]);
  }
  const out = new THREE.Group(),
    v = new THREE.Vector3();
  for (const l of by.values()) {
    const q = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a);
    q.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1));
    q.boundingBox = new THREE.Box3();
    for (const k of l) q.boundingBox.expandByPoint(v.fromBufferAttribute(p, k));
    q.boundingSphere = q.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(q, mesh.material);
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    out.add(m);
  }
  out.traverse((o) => {
    o.matrixAutoUpdate = false;
  });
  for (const m of out.children) veil(m);
  mesh.parent.add(out);
  mesh.removeFromParent();
  return out;
}

/** The same for something planted many times over in one go: grass, rocks, the pictures of trees in the woods. */
function plots(mesh, size) {
  const M = new THREE.Matrix4(),
    C = new THREE.Color(),
    by = new Map(),
    own = Object.entries(mesh.geometry.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
  for (let k = 0; k < mesh.count; k++) {
    mesh.getMatrixAt(k, M);
    const key = `${Math.floor(M.elements[12] / size)},${Math.floor(M.elements[14] / size)}`;
    let l = by.get(key);
    if (!l) by.set(key, (l = []));
    l.push(k);
  }
  for (const l of by.values()) {
    const g = new THREE.BufferGeometry();
    g.setIndex(mesh.geometry.index);
    for (const [n, a] of Object.entries(mesh.geometry.attributes)) if (!a.isInstancedBufferAttribute) g.setAttribute(n, a);
    for (const [n, a] of own)
      g.setAttribute(
        n,
        new THREE.InstancedBufferAttribute(
          Float32Array.from(l, (k) => a.getX(k)),
          1,
        ),
      );
    const o = new THREE.InstancedMesh(g, mesh.material, l.length);
    l.forEach((k, j) => {
      mesh.getMatrixAt(k, M);
      o.setMatrixAt(j, M);
      if (mesh.instanceColor) {
        mesh.getColorAt(k, C);
        o.setColorAt(j, C);
      }
    });
    o.castShadow = mesh.castShadow;
    o.receiveShadow = mesh.receiveShadow;
    o.name = mesh.name;
    o.computeBoundingSphere();
    o.matrixAutoUpdate = false;
    mesh.parent.add(o);
    veil(o);
  }
  mesh.removeFromParent();
  mesh.dispose();
}

function blocks(scene, q, walls, glass, leaf, ink) {
  forget();
  const list = [],
    far = new THREE.Group(),
    near = new THREE.Group();
  scene.add(far, near);
  const build = (i, j, simple) => {
    const m = new Mesh(),
      g = new Panes();
    cell(m, g, i, j, simple);
    const group = new THREE.Group(),
      a = new THREE.Mesh(m.geometry(), walls);
    a.castShadow = a.receiveShadow = true;
    group.add(a);
    if (g.n) {
      const b = new THREE.Mesh(g.geometry(), glass);
      b.receiveShadow = true;
      group.add(b);
    }
    if (m.sprigs.length) group.add(plantSprigs(m.sprigs, leaf));
    if (m.labels.length) group.add(letter(m.labels, ink));
    group.traverse((o) => {
      o.matrixAutoUpdate = false;
    });
    veil(group);
    return group;
  };
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const b = {
        x0: i * PITCH,
        z0: j * PITCH,
        x1: i * PITCH + PITCH,
        z1: j * PITCH + PITCH,
        far: build(i, j, true),
        near: null,
        i,
        j,
      };
      far.add(b.far);
      list.push(b);
    }
  for (const o of VENDORS_AT) {
    const s = Math.sin(o.a),
      c = Math.cos(o.a);
    spill(o.x + s * .4, o.z + c * .4, s, c, '#d8ecff', .8, 3.2, .3);
    tube(o.x + s * .37, 1.92, o.z + c * .37, .78, .1, .03, o.a, '#e4f2ff');
    tube(o.x + s * .372 - c * .4, 1.3, o.z + c * .372 + s * .4, .03, 1.12, .02, o.a, '#e4f2ff');
  }
  castSpill();
  return (eye, all) => {
    // full detail is built the first time you come near, at most one block a frame
    let made = all ? -99 : 0;
    for (const b of list) {
      const d = Math.hypot(Math.max(b.x0 - eye.x, 0, eye.x - b.x1), Math.max(b.z0 - eye.z, 0, eye.z - b.z1)),
        want = d < (b.near?.visible ? q.near + 6 : q.near);
      if (want && !b.near && made < 1) {
        b.near = build(b.i, b.j, false);
        near.add(b.near);
        made++;
      }
      if (b.near) b.near.visible = want;
      b.far.visible = !(want && b.near);
    }
  };
}

function lampGlow(scene) {
  const M = new THREE.Matrix4(),
    glassM = new THREE.MeshBasicMaterial({ color: '#2a2620' }),
    glass = new THREE.InstancedMesh(new THREE.CylinderGeometry(.215, .13, .46, 6).translate(0, 3.99, 0), glassM, LAMPS.length);
  LAMPS.forEach(([x, z], k) => glass.setMatrixAt(k, M.makeTranslation(x, z > SHORE - 8 ? 0 : .14, z)));
  glass.computeBoundingSphere();
  const at = new THREE.Float32BufferAttribute(
      LAMPS.flatMap(([x, z]) => [x, 4.1, z]),
      3,
    ),
    halo = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', at),
      new THREE.PointsMaterial({
        color: '#ffb468',
        size: 3,
        map: radial(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    );
  scene.add(glass, halo);
  const off = color('#3a3832'),
    on = color('#ffd9a0').multiplyScalar(3.2);
  return (n, haze) => {
    glassM.color.lerpColors(off, on, n);
    halo.material.opacity = n * (.3 + .5 * haze);
    halo.material.size = 2.4 + haze * 3;
    halo.visible = n > .02;
  };
}

function lanterns(scene) {
  const group = new THREE.Group(),
    glow = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#ffb45c',
        transparent: true,
        opacity: .5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: radial(),
        fog: false,
      }),
    );
  glow.position.set(STEP_AT.x, .27, STEP_AT.z);
  group.add(glow);
  PARTY.forEach(([x, z], k) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(.27, 10, 8).scale(1, 1.25, 1),
      new THREE.MeshBasicMaterial({
        color: color(['#ffb45c', '#ff8f6b', '#ffe2a8', '#f7a6c0'][k % 4]).multiplyScalar(1.8),
        fog: false,
      }),
    );
    m.position.set(x, 3.32, z);
    group.add(m);
  });
  scene.add(group);
  return (on) => {
    group.visible = on;
  };
}

/** The surface of the sea. Its rows and columns are close together where you can be in the water and wide apart further out. */
function waters() {
  const g = new THREE.PlaneGeometry(1400, 900, 76, 56).rotateX(-Math.PI / 2),
    p = g.attributes.position,
    near = (u, n, a, b, step, lo, hi) => {
      const N = Math.round((b - a) / step),
        left = Math.round(((n - N) * (a - lo)) / (a - lo + (hi - b))),
        k = u * n;
      return k < left
        ? lo + ((a - lo) * k) / left
        : k <= left + N
          ? a + ((b - a) * (k - left)) / N
          : b + (hi - b) * ((k - left - N) / (n - left - N)) ** 1.6;
    };
  for (let k = 0; k < p.count; k++)
    p.setXYZ(
      k,
      near((p.getX(k) + 700) / 1400, 76, BAY.x0 - 20, BAY.x1 + 20, 5, WIDTH / 2 - 700, WIDTH / 2 + 700),
      WATER,
      near((p.getZ(k) + 450) / 900, 56, SHORE - 2, SHORE + 72, 2.4, SHORE - 120, SHORE + 780),
    );
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export function buildWorld(scene, gl, assets, q) {
  shared.uBake.value = assets.bake;
  const walls = surfaceMaterial(assets, q.rich),
    glass = paneMaterial(q.rich),
    detail = blocks(scene, q, walls, glass, sprigMaterial(assets, grounded), labelMaterial(grounded));
  const add = (make, shadow) => {
    const m = new Mesh(),
      g = new Panes();
    make(m, g);
    const a = new THREE.Mesh(m.geometry(), walls);
    a.castShadow = shadow;
    a.receiveShadow = true;
    scene.add(a);
    if (g.n) scene.add(new THREE.Mesh(g.geometry(), glass));
    return a;
  };
  add(harbour, true);
  add(landmarks, true);
  parcels(add(land, false), 110);
  parcels(
    add((m, g) => {
      country(m, g, false);
      northWall(m);
    }, true),
    110,
  );
  // Two fishing boats out on the water, coming and going round the harbour mouth on long slow loops, rising on the swell.
  const boats = ['#2f6268', '#8f3f30'].map((paint, k) => {
    const m = new Mesh(),
      g = new Panes();
    fishingBoat(m, g, 0, -4.1, paint, new Rng(70 + k), (x0, y0, z0, x1, y1, z1) =>
      g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 1, 0, k),
    );
    const o = new THREE.Group(),
      a = new THREE.Mesh(m.geometry(), walls);
    a.castShadow = true;
    o.add(a);
    if (g.n) o.add(new THREE.Mesh(g.geometry(), glass));
    scene.add(o);
    return o;
  });
  const afloat = bathing(scene, walls),
    sail = (t) =>
      boats.forEach((o, k) => {
        const w = (k ? -1 : 1) * .011,
          a = t * w + k * 2.4,
          cx = WIDTH * (k ? .62 : .36),
          cz = SHORE + 78 + k * 20,
          rx = 70 + k * 18,
          rz = 26 + k * 6,
          x = cx + Math.cos(a) * rx,
          z = cz + Math.sin(a) * rz,
          dx = -Math.sin(a) * rx * w,
          dz = Math.cos(a) * rz * w;
        o.position.set(x, -.55 + heave(x, z), z);
        o.rotation.set(Math.sin(t * .7 + k) * .03, Math.atan2(dx, dz), Math.sin(t * .55 + k * 2) * .05);
      });
  plantWoods(scene, gl, plantTrees(scene, assets, q, grounded), q);
  for (const o of [...scene.children])
    if (o.name === 'tree') {
      o.matrixAutoUpdate = false;
      veil(o);
    } else if (o.name === 'meadow' || o.name === 'rocks' || o.name === 'woods') plots(o, 150);
  const sea = new THREE.Mesh(waters(), seaMaterial(assets.wave)),
    sky = new THREE.Mesh(new THREE.SphereGeometry(850, 32, 16), skyMaterial());
  sky.frustumCulled = false;
  sky.renderOrder = 5;
  const lit = tubes(scene),
    lamps = lampGlow(scene),
    party = lanterns(scene),
    alive = life(scene, new Rng(8)),
    rain = rainfall(scene),
    hemi = new THREE.HemisphereLight('#fff', '#556', 1),
    sun = new THREE.DirectionalLight('#fff', 2),
    R = q.reach;
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadow || 16, q.shadow || 16);
  sun.shadow.bias = -.00012;
  sun.shadow.normalBias = .06;
  sun.shadow.radius = 1.3;
  /* any more and shadows come away from the feet that cast them */ Object.assign(sun.shadow.camera, {
    left: -R,
    right: R,
    top: R,
    bottom: -R,
    near: 1,
    far: 260,
  });
  scene.fog = new THREE.Fog('#8aa', 70, 330);
  scene.add(sea, sky, hemi, sun, sun.target);
  signs(scene, grounded);
  // The sky is photographed into a small cube now and then, so glass, paint and puddles have something to reflect.
  const probe = new THREE.Scene(),
    dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), sky.material.clone()),
    floor = new THREE.Mesh(
      new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -6, 0),
      new THREE.MeshBasicMaterial(),
    );
  dome.material.toneMapped = floor.material.toneMapped = false;
  probe.add(dome, floor);
  const pm = q.rich ? new THREE.PMREMGenerator(gl) : null;
  let shot = null,
    when = -1;
  const top = color(0),
    low = color(0),
    dir = new THREE.Vector3(),
    white = color('#ffffff'),
    grey = color(0),
    warm = color('#ffc890');

  return {
    sun,
    sea,
    sky,
    detail,
    walls,
    /** For the checks: how much light shops throw at a spot (0 to 255), and how strong your own headlamp is. */
    spill: (x, z) => {
      const t = shared.uSpill.value.image;
      return t.data[(Math.floor(z - BAKED.z) * t.width + Math.floor(x - BAKED.x)) * 4];
    },
    beam: () => shared.uBeam.value.w,
    update(hour, t, focus, eye, sky0, festive) {
      party(festive);
      let k = 0;
      while (KEYS[k + 1].h <= hour) k++;
      const A = KEYS[k],
        B = KEYS[k + 1],
        f = (hour - A.h) / (B.h - A.h),
        mix = (n) => A[n] + (B[n] - A[n]) * f;
      top.lerpColors(A.a, B.a, f);
      low.lerpColors(A.c, B.c, f);
      const raw = sky0 ?? { rain: 0, fog: 0 },
        w = {
          ...raw,
          fog: Math.max(raw.fog, (raw.mist ?? 0) * .5 * Math.max(0, Math.min(1, ((eye?.z ?? focus.z) - SHORE + 130) / 120))),
        },
        wetNow = raw.wet ?? raw.rain,
        flash = raw.flash ?? 0; /* sea mist lies by the water and thins out up the town */
      const dull = Math.min(1, w.rain * .85 + w.fog * .85),
        lum = low.r * .3 + low.g * .5 + low.b * .2;
      top.lerp(grey.set('#9aa6b2').multiplyScalar(lum * .95 + .004), dull);
      low.lerp(grey.set('#c2c8cc').multiplyScalar(lum * 1.15 + .006), dull);
      const n = hour < 5 || hour > 20.6 ? 1 : hour < 7 ? 1 - (hour - 5) / 2 : hour > 18 ? (hour - 18) / 2.6 : dull * .25;
      // Fog takes the colour of the horizon, and at night a little of the lamps.
      drift(raw.clock ?? t, w.fog);
      scene.fog.color.copy(low).lerp(warm, n * .05 * (1 + w.fog));
      scene.fog.near = 70 - 68 * w.fog - 56 * w.rain;
      scene.fog.far = 980 - 905 * w.fog - 690 * w.rain;
      const day = hour > 5.5 && hour < 20.3,
        p = day ? (hour - 5.5) / 14.8 : ((hour + 3.7) % 24) / 9.2,
        a = Math.PI * (.06 + .88 * p);
      dir.set(Math.cos(a), Math.max(.1, Math.sin(a) * (day ? .95 : .7)), .55).normalize();
      top.lerp(scene.fog.color, w.fog * .85);
      sun.color.lerpColors(A.s, B.s, f);
      sun.intensity = mix('i') * (1 - .86 * dull);
      hemi.color
        .copy(top)
        .lerp(low, .5)
        .lerp(grey.set('#ffffff').multiplyScalar(Math.max(.1, lum * 1.5)), .4);
      hemi.groundColor.copy(low).lerp(warm, .18).multiplyScalar(.62);
      hemi.intensity = mix('m') * (q.rich ? 2.5 : 3) * (1 + .5 * dull);
      if (flash > 0) {
        hemi.color.lerp(grey.set('#cdd8ff'), flash * .8);
        hemi.intensity += flash * 5;
        top.lerp(grey.set('#dfe6ff'), Math.min(1, flash * .7));
        scene.fog.color.lerp(grey.set('#dfe6ff'), Math.min(1, flash * .5));
      } /* a stroke of lightning: the whole street for an instant */
      const su = sky.material.uniforms;
      su.uTop.value.copy(top);
      su.uLow.value.copy(scene.fog.color);
      su.uSun.value.copy(dir);
      su.uSunTint.value.copy(sun.color).multiplyScalar((day ? .8 : .12) * (1 - dull * .96));
      su.uCover.value = .46 + dull * .5;
      const se = sea.material.uniforms;
      se.uSky.value.copy(scene.fog.color);
      se.uTop.value.copy(top);
      se.uDeep.value
        .set('#1f4a52')
        .multiplyScalar(lum * .5 + .006)
        .lerp(top, .12);
      se.uSun.value.copy(dir);
      se.uSunTint.value.copy(su.uSunTint.value);
      se.uFog.value.set(scene.fog.near, scene.fog.far);
      this.wet = w.rain;
      shared.uNight.value = n;
      shared.uHour.value = hour % 24;
      if (this.jump) castSpill(hour % 24);
      else relight(hour % 24);
      shared.uTime.value = tide.t = t % 3600;
      {
        const to = raw.sea ?? .2;
        tide.sea = this.jump ? to : tide.sea + (to - tide.sea) * .02;
        shared.uSea.value = tide.sea;
      }
      if (eye) afloat(eye);
      shared.uWet.value += (wetNow - shared.uWet.value) * .05;
      if (Math.abs(wetNow - shared.uWet.value) > .2 && this.jump) shared.uWet.value = wetNow;
      shared.uRain.value = w.rain;
      shared.uGlow.value.copy(low).lerp(top, .3).multiplyScalar(1.1);
      lamps(n, Math.max(w.fog, w.rain * .5));
      lit(n);
      alive(t, low, n);
      sail(t);
      if (eye) rain(t, eye, this.indoors ? 0 : w.rain, low); /* no rain falls in a room */
      const g = (R / (q.shadow || 1024)) * 4,
        sx = Math.round(focus.x / g) * g,
        sz = Math.round(focus.z / g) * g;
      sun.target.position.set(sx, 0, sz);
      sun.position.set(sx, 0, sz).addScaledVector(dir, 130);
      sky.position.set(eye?.x ?? focus.x, 0, eye?.z ?? focus.z);
      walkWoods(eye?.x ?? focus.x, eye?.z ?? focus.z);
      if (pm && Math.abs(hour - when) + Math.abs((this.was ?? 0) - dull) * 2 > .16) {
        when = hour;
        this.was = dull;
        for (const u of ['uTop', 'uLow', 'uSun', 'uSunTint', 'uCover']) {
          const v = su[u].value;
          if (v.copy) dome.material.uniforms[u].value.copy(v);
          else dome.material.uniforms[u].value = v;
        }
        dome.material.uniforms.uNight.value = n;
        dome.material.uniforms.uSunTint.value.multiplyScalar(.4);
        floor.material.color.copy(low).multiplyScalar(.22);
        const old = shot;
        shot = pm.fromScene(probe, .03, .5, 100);
        scene.environment = shot.texture;
        old?.dispose();
      }
      scene.environmentIntensity = .62 * (1 - n * .35);
    },
  };
}
