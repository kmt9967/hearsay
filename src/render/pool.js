// The pool table while it is in use: the balls, rolling as they really roll, the cues, and the line you aim along. The table
// itself is furniture (furniture.js); core/pool.js says where everything is.
import * as THREE from 'three';
import { CUE, R, TABLE, inFrame, rack, sight } from '../core/pool.js';
import { grounded } from './materials.js';

const TINT = { white: '#f3efe2', red: '#b3221f', yellow: '#e0ad25', black: '#15151a' },
  MOST = 8,
  FAR = 34,
  M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3(1, 1, 1),
  AX = new THREE.Vector3(),
  C = new THREE.Color(),
  UP = new THREE.Vector3(0, 1, 0),
  D = new THREE.Vector3();
const RAILTOP = .16 + .86 + .024,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A ball with a pale spot at each end, so that you can see it turn. */
function ballShape() {
  const g = new THREE.SphereGeometry(R, 20, 14),
    p = g.attributes.position,
    c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const on = Math.abs(p.getY(i)) > R * .93;
    c.set(on ? [1.6, 1.6, 1.6] : [1, 1, 1], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** Where the cue lies for the shot being played: from its tip to its butt, clear of the cushion behind the white. */
export function shotCue(f, out, now) {
  const c = f.phase === 'roll' ? (f.from ?? f.balls[0]) : ((f.from = null), f.balls[0]),
    sx = Math.sin(f.aim),
    sz = Math.cos(f.aim),
    e = Math.min(sx ? (Math.sign(sx) * TABLE.l + c.x) / sx : 9, sz ? (Math.sign(sz) * TABLE.w + c.z) / sz : 9),
    lift = Math.atan(clamp((RAILTOP - TABLE.y - R) / Math.max(e, .07), .07, .55)),
    k = Math.min(1, f.t / .06),
    back =
      R +
      (f.phase === 'roll'
        ? (.02 + .24 * (f.hit ?? .3)) * (1 - k) - .1 * k
        : .014 + .012 * Math.sin(now * 2.1) + .24 * f.draw);
  out.dir.set(-sx * Math.cos(lift), Math.sin(lift), -sz * Math.cos(lift));
  out.tip.set(TABLE.x + c.x, TABLE.y + R + .002, TABLE.z + c.z).addScaledVector(out.dir, back);
  out.white = c;
  return out;
}
export class Baize {
  constructor(scene) {
    const g = (this.group = new THREE.Group());
    scene.add(g);
    this.shown = null;
    this.balls = new THREE.InstancedMesh(
      ballShape(),
      grounded(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: '#8a8a8a' })),
      MOST,
    );
    this.balls.frustumCulled = false;
    this.balls.castShadow = true;
    this.balls.setColorAt(0, C.set('#fff'));
    this.turned = Array.from({ length: MOST }, () => ({ q: new THREE.Quaternion(), x: 0, z: 0 }));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    {
      const x = dot.getContext('2d'),
        k = x.createRadialGradient(16, 16, 2, 16, 16, 15);
      k.addColorStop(0, 'rgba(0,0,0,.55)');
      k.addColorStop(.55, 'rgba(0,0,0,.4)');
      k.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = k;
      x.fillRect(0, 0, 32, 32);
    }
    this.under = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(R * 3, R * 3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(dot),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      MOST,
    );
    this.under.frustumCulled = false; /* the dark spot under each ball, from the lamp above */
    const wood = (color, r0, r1, len, at) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(r0, r1, len, 10).translate(0, at, 0),
        grounded(new THREE.MeshLambertMaterial({ color })),
      );
      m.castShadow = true;
      return m;
    };
    this.cues = [0, 1].map((n) => {
      const o = new THREE.Group();
      o.add(
        wood('#3f78a8', .0055, .0055, .012, .006),
        wood('#efe6d0', .006, .006, .02, .022),
        wood('#d2a970', .0062, .0105, CUE * .62, .032 + CUE * .31),
        wood(n ? '#22262c' : '#5a2416', .0105, .0145, CUE * .36, .032 + CUE * .8),
      );
      o.visible = false;
      g.add(o);
      return o;
    });
    const pale = (o) =>
        new THREE.MeshBasicMaterial({
          color: '#fffbe8',
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
          ...o,
        }),
      strip = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5);
    this.line = new THREE.Mesh(strip(), pale({ opacity: .5 }));
    this.on = new THREE.Mesh(strip(), pale({ opacity: .75, color: '#ffe08a' }));
    this.off = new THREE.Mesh(strip(), pale({ opacity: .28 }));
    this.ghost = new THREE.Mesh(new THREE.RingGeometry(R * .86, R, 28).rotateX(-Math.PI / 2), pale({ opacity: .8 }));
    g.add(this.balls, this.under, this.line, this.on, this.off, this.ghost);
  }
  /** A thin strip on the cloth from a point, `a` round, `len` long. */
  lay(m, x, z, a, len, wide = .006) {
    m.visible = len > .01;
    if (!m.visible) return;
    m.position.set(TABLE.x + x, TABLE.y + .003, TABLE.z + z);
    m.rotation.y = a;
    m.scale.set(wide, 1, len);
  }
  update(game, now, camera, people) {
    const s = game.state,
      near = Math.hypot(camera.position.x - TABLE.x, camera.position.z - TABLE.z) < FAR;
    this.group.visible = near;
    if (!near) return;
    const f = s.pool,
      live = f?.balls ?? (this.idle ??= rack());
    let n = 0;
    live.forEach((b, i) => {
      const t = this.turned[i],
        dx = b.x - t.x,
        dz = b.z - t.z,
        d = Math.hypot(dx, dz);
      if (d > .4) t.q.setFromAxisAngle(AX.set(1, 0, 0), i * 1.3);
      else if (d > 1e-5) t.q.premultiply(Q.setFromAxisAngle(AX.set(dz / d, 0, -dx / d), d / R));
      t.x = b.x;
      t.z = b.z;
      if (b.out) return;
      this.balls.setMatrixAt(n, M.compose(P.set(TABLE.x + b.x, TABLE.y + R, TABLE.z + b.z), t.q, S));
      this.balls.setColorAt(n, C.set(TINT[b.k]));
      this.under.setMatrixAt(n++, M.makeTranslation(TABLE.x + b.x, TABLE.y + .002, TABLE.z + b.z));
    });
    this.balls.count = this.under.count = n;
    this.balls.instanceMatrix.needsUpdate = this.under.instanceMatrix.needsUpdate = this.balls.instanceColor.needsUpdate = true;
    const mine = f?.on && f.men[f.turn].id === 'you' && inFrame(s, 'you') && (f.phase === 'aim' || f.phase === 'walk');
    for (const m of [this.line, this.on, this.off, this.ghost]) m.visible = mine;
    if (mine) {
      /* where the white goes, what it meets, and which way that sends them both */
      const w = f.balls[0],
        q = sight(f.balls, f.aim);
      this.lay(this.line, w.x + Math.sin(f.aim) * R, w.z + Math.cos(f.aim) * R, f.aim, Math.max(0, q.d - R));
      this.ghost.position.set(TABLE.x + q.at.x, TABLE.y + .004, TABLE.z + q.at.z);
      const cut = q.ball ? Math.cos(q.on - f.aim) : 0;
      this.lay(this.on, q.ball?.x ?? 0, q.ball?.z ?? 0, q.on ?? 0, q.ball ? .05 + .34 * cut : 0, .008);
      const side = q.ball ? Math.sign(Math.sin(f.aim - q.on)) || 1 : 0;
      this.lay(
        this.off,
        q.at.x,
        q.at.z,
        (q.on ?? 0) + (side * Math.PI) / 2,
        q.ball ? .3 * Math.sqrt(Math.max(0, 1 - cut * cut)) : 0,
      );
    }
    this.cues.forEach((o, k) => {
      const h = f?.on && people.cues?.[k];
      o.visible = true;
      if (h) {
        o.position.copy(h.tip);
        o.quaternion.setFromUnitVectors(UP, D.copy(h.dir).normalize());
      } else {
        o.position.set(TABLE.x - 1.22 + k * .1, .165 + 1.44, TABLE.z - TABLE.W - .06 - k * .015);
        o.position.set(TABLE.x + (k ? .95 : -.95), .17 + CUE, TABLE.z + TABLE.W + .15);
        o.quaternion.setFromUnitVectors(UP, D.set(0, -1, -.1).normalize());
      }
      if (f?.on && !h) o.visible = false;
      if (
        h &&
        f.men[k].id === 'you' &&
        !(f.phase === 'aim' || (f.phase === 'roll' && f.t < .75)) &&
        Math.hypot(camera.position.x - h.tip.x, camera.position.z - h.tip.z) < 1.2
      )
        o.visible = false; /* your own, upright in front of your eyes while the balls run */
    }); /* leant on the side of the table when nobody is playing */
  }
}
