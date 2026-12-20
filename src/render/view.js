// The renderer, the camera that follows you, and a resolution that adapts so slow machines stay smooth.
import { OutingSights } from './outings.js';
import { LooseThings } from './loose.js';
import { grounded } from './materials.js';
import { lanternNight } from '../core/night.js';
import * as THREE from 'three';
import { BUILDINGS, SHORE, groundAt } from '../core/city.js';
import { CAST } from '../core/cast.js';
import { QUALITY, loadAssets } from './assets.js';
import { People } from './figures.js';
import { Film, Mirror } from './film.js';
import { shared } from './materials.js';
import { Cars } from './motors.js';
import { buildWorld } from './world.js';
import { Signals } from './signals.js';
import { Doors } from './rooms.js';
import { STOREY, roomAt } from '../core/city.js';
import { Debug } from './debug.js';

const me = CAST.length;
// The shots behind the title: the camera goes from the first place to the second, looking at the third (and, if given, turning to the fourth).
const LONG = 13,
  SHOTS = [
    [[228, 2.1, SHORE - 5], [206, 2.5, SHORE - 5.5], [300, 4, SHORE + 22], [300, 4, SHORE + 26], 42],
    [[94, 1.5, 152], [94, 1.9, 138], [94, 4.2, 60], undefined, 46],
    [[250, 46, SHORE + 45], [190, 40, SHORE + 62], [160, 4, SHORE - 70], undefined, 48],
    [[156, 1.6, 186], [146, 2, 185], [120, 4.5, 176], undefined, 44],
  ];

export class View {
  /** Makes the renderer first, then fetches the pictures and models, then builds the town. */
  static async make(canvas, options, progress) {
    const gl = new THREE.WebGLRenderer({
      canvas,
      antialias: !QUALITY[options.quality].film,
      powerPreference: 'high-performance',
    });
    return new View(gl, options, await loadAssets(gl, options.quality, progress));
  }
  constructor(gl, options, assets) {
    this.options = options;
    this.gl = gl;
    this.assets = assets;
    this.quality = options.quality;
    const q = (this.q = QUALITY[this.quality]);
    gl.shadowMap.enabled = q.shadow > 0;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.info.autoReset = false;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.15, q.far + 900);
    this.world = buildWorld(this.scene, gl, assets, q);
    this.film = q.film ? new Film(gl, q) : null;
    this.mirror = q.mirror ? new Mirror(gl, q.mirror) : null;
    this.scale = 1;
    this.dist = 7;
    this.at = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.frames = [];
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  start(game) {
    this.people?.dispose();
    this.cars?.dispose();
    this.people = new People(this.scene, this.assets, this.q);
    this.cars = new Cars(this.scene, game, this.assets, this.q);
    this.snap = true;
    this.world.jump = true;
    for (const a of Object.values(this.assets.cars)) for (const t of [a.map, a.detail]) if (t) this.gl.initTexture(t); // every car's pictures on the card now, not the first time one drives past
  }
  resize() {
    const r = Math.min(devicePixelRatio || 1, this.q.most) * this.q.pixels * this.scale;
    this.gl.setPixelRatio(r);
    this.gl.setSize(innerWidth, innerHeight, false);
    const w = this.gl.domElement.width,
      h = this.gl.domElement.height;
    this.film?.size(w, h);
    this.mirror?.size(w, h);
    shared.uScreen.value.set(w, h);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
  /** Drops the resolution when most frames run long, never below the setting's own floor, and raises it again when there is room.
   *  It goes by the usual frame, not the average: the odd long pause is the browser's, and a smaller picture would not cure it. */
  adapt(ms, held = false) {
    this.held = held;
    this.frames.push(ms);
    if (this.frames.length > 600) this.frames.shift();
    this.wait = (this.wait ?? 180) - 1;
    if (this.wait > 0 || this.frames.length < 120) return;
    const { least } = this.q,
      aim = held ? Math.max(this.q.aim, 34) : this.q.aim,
      usual = this.frames.slice(-120).sort((a, b) => a - b)[72],
      to =
        usual > aim * 1.38 ? Math.max(least, this.scale - .1) : usual < aim * 1.04 ? Math.min(1, this.scale + .1) : this.scale;
    this.wait = 60;
    if (to > this.scale && (this.raise = (this.raise ?? 0) - 60) > 0) return;
    if (to === this.scale) return;
    if (to < this.scale) this.raise = this.patience = Math.min(7200, (this.patience ?? 600) * 2); // every drop makes the next attempt to raise it wait longer
    this.scale = to;
    this.wait = 180;
    this.resize();
  }

  /** Follow the player. A moving car draws the camera round behind it, unless you are looking about; a conversation brings it close. */
  follow(game, input, dt) {
    const p = game.state.player,
      car = p.car && game.car(p.car),
      l = car ? { ...this.cars.where(game, p.car), ...game.pose(car) } : this.people.last[me],
      speed = car ? car.v : 0,
      quiet = this.options.calm,
      far = this.options.view === 'far',
      soft = (r) => 1 - Math.exp(-dt * r);
    if (this.snap && car) input.yaw = car.a; // a game saved at the wheel opens behind the car
    if (Math.abs(input.yaw - this.yaw) > .001 || Math.abs(input.pitch - this.pitch) > .001) this.looking = 1.2;
    else this.looking = Math.max(0, (this.looking ?? 0) - dt); // the mouse has moved since the last frame
    const turn = (to, r) => {
      input.yaw += Math.atan2(Math.sin(to - input.yaw), Math.cos(to - input.yaw)) * soft(r);
    };
    if (car && Math.abs(speed) > 1.5 && !this.looking) {
      turn(l.a + (speed < -2 ? Math.PI : 0), .8 + Math.min(2.2, Math.abs(speed) * .28));
      input.pitch += (.02 - input.pitch) * soft(.8);
    }
    const other = game.talkingTo && game.state.npcs[game.talkingTo];
    let spot = l,
      back = car ? 6.4 + (this.cars.tall?.(p.car) ? 1.5 : 0) + Math.abs(speed) * (quiet ? 0 : .13) : 3.9,
      up = car ? 1.35 : 1.62,
      lens = car ? 56 + (quiet ? 0 : Math.min(10, Math.abs(speed) * .6)) : 55;
    if (far) back *= 1.55;
    if (other) {
      // over your shoulder, with both faces above the words
      const a = Math.atan2(other.x - p.x, other.z - p.z),
        wide = .62 + Math.max(0, 1.7 - Math.hypot(other.x - p.x, other.z - p.z)) * .6;
      p.a = a; // the closer you stand, the more to the side it has to be
      other.a = a + Math.PI;
      spot = { x: p.x + (other.x - p.x) * .8, z: p.z + (other.z - p.z) * .8 };
      if (this.with !== other) {
        this.with = other;
        const room = (s) => this.clear(this.v.set(spot.x, 1.5, spot.z), -Math.sin(a + s), .1, -Math.cos(a + s), 3.3),
          way = (s) => Math.abs(Math.atan2(Math.sin(a + s - input.yaw), Math.cos(a + s - input.yaw)));
        this.side = room(wide) - way(wide) * .3 > room(-wide) - way(-wide) * .3 ? wide : -wide;
      }
      turn(a + Math.sign(this.side) * wide, 5);
      input.pitch += (-.06 - input.pitch) * soft(5);
      back = 2.9;
      up = 1.27;
      lens = 31;
    } else {
      this.with = null;
      if (this.facing) {
        const c = this.people.chair,
          a = c ? c.a : p.a;
        if (c) spot = c;
        turn(a + Math.PI, 6);
        input.pitch += (.04 - input.pitch) * soft(5);
        back = c ? 2.1 : 2.5;
        up = c ? 1.38 : 1.35;
        lens = 38;
      } /* at the SHOP: you, from the front */
    }
    input.pitch = Math.max(-.32, Math.min(.95, input.pitch));
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    if (this.was !== p.car) {
      if (this.was !== undefined && !this.snap) this.glide = 1;
      this.was = p.car;
    }
    this.glide = Math.max(0, (this.glide ?? 0) - dt / 1.2); // in and out of a car the camera sails across
    const k = this.snap ? 1 : soft(other || this.glide ? 5 - 2.5 * this.glide : 16),
      slow = this.snap ? 1 : soft(4),
      ahead = car && !quiet ? speed * .11 : 0;
    this.snap = false;
    this.lead = (this.lead ?? 0) + (ahead - (this.lead ?? 0)) * slow;
    this.at.x += (spot.x + (car ? Math.sin(l.a) * this.lead : 0) - this.at.x) * k;
    this.at.z += (spot.z + (car ? Math.cos(l.a) * this.lead : 0) - this.at.z) * k;
    this.base = (this.base ?? 0) + (groundAt(spot.x, spot.z) - (this.base ?? 0)) * (this.snap === false && k === 1 ? 1 : soft(9));
    this.at.y += (up + this.base - this.at.y) * Math.max(slow, soft(9));
    /* on the hills the camera rides up and down with the ground */ this.dist += (back - this.dist) * slow;
    this.shoulder = (this.shoulder ?? .5) + ((car || other ? 0 : .5) - (this.shoulder ?? .5)) * slow;
    if (Math.abs(lens - this.camera.fov) > .05) {
      this.camera.fov += (lens - this.camera.fov) * slow;
      this.camera.updateProjectionMatrix();
    }
    this.look(input.yaw, input.pitch + (car ? .22 : .16), this.dist, this.shoulder, dt);
  }
  look(yaw, pitch, dist, shoulder = 0, dt = 1) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      cp = Math.cos(pitch),
      side = this.clear(this.at, -c, 0, s, shoulder),
      tx = this.at.x - c * side,
      tz = this.at.z + s * side,
      from = this.v.set(tx, this.at.y, tz),
      d = this.clear(from, -s * cp, Math.sin(pitch), -c * cp, dist);
    this.room ??= d;
    this.room = d < this.room ? d : this.room + (d - this.room) * (1 - Math.exp(-dt * 3.5));
    const r = Math.min((this.room = Math.min(this.room, dist)), d); // a wall pushes the camera in at once; it eases back out
    const ex = tx - s * cp * r,
      ez = tz - c * cp * r;
    this.eye.set(ex, Math.max(.4 + (ez < 0 ? groundAt(ex, ez) : 0), this.at.y + Math.sin(pitch) * r), ez);
    /* never into the hillside behind */ this.camera.position.copy(this.eye);
    this.camera.lookAt(tx, this.at.y, tz);
    if (this.shake > .01) {
      const k = this.shake,
        t = performance.now() / 1000;
      this.camera.position.y += Math.sin(t * 53) * .09 * k;
      this.camera.rotateZ(Math.sin(t * 41) * .035 * k);
      this.camera.rotateX(Math.sin(t * 37 + 1) * .02 * k);
      this.shake *= Math.exp(-dt * 6);
    }
  }
  /** A knock to the camera when you crash, harder the harder you hit. */
  jolt(k) {
    this.shake = Math.max(this.shake ?? 0, k);
  }
  /** How far the camera can back off before a wall gets in the way. */
  clear(o, dx, dy, dz, far) {
    let best = far;
    const r = 0.35;
    const hit = (x0, x1, y0, y1, z0, z1) => {
      let t0 = 0,
        t1 = best;
      for (const [q, d, lo, hi] of [
        [o.x, dx, x0 - r, x1 + r],
        [o.y, dy, y0 - r, y1 + r],
        [o.z, dz, z0 - r, z1 + r],
      ]) {
        if (Math.abs(d) < 1e-6) {
          if (q < lo || q > hi) t1 = -1;
          continue;
        }
        const a = (lo - q) / d,
          e = (hi - q) / d;
        t0 = Math.max(t0, Math.min(a, e));
        t1 = Math.min(t1, Math.max(a, e));
      }
      if (t0 < t1) best = Math.max(0.2, Math.min(best, t0));
    };
    for (const b of BUILDINGS) {
      if (Math.abs((b.x0 + b.x1) / 2 - o.x) > 34 || Math.abs((b.z0 + b.z1) / 2 - o.z) > 34) continue;
      const h = b.hollow;
      if (!h) {
        hit(b.x0, b.x1, 0, b.h, b.z0, b.z1);
        continue;
      }
      if (o.x > h.x0 && o.x < h.x1 && o.z > h.z0 && o.z < h.z1 && o.y < STOREY) {
        // in the room: the camera stays inside its walls
        let t1 = best;
        for (const [q, d, lo, hi] of [
          [o.x, dx, h.x0 + r, h.x1 - r],
          [o.y, dy, .3, STOREY - r],
          [o.z, dz, h.z0 + r, h.z1 - r],
        ])
          if (Math.abs(d) > 1e-6) t1 = Math.min(t1, Math.max((lo - q) / d, (hi - q) / d));
        best = Math.max(.2, Math.min(best, t1));
        continue;
      }
      for (const w of b.slabs) hit(w.x0, w.x1, 0, b.h, w.z0, w.z1);
      hit(b.x0, b.x1, STOREY, b.h, b.z0, b.z1); // its walls, with the doorway open, and the floors above
    }
    return best;
  }
  /** Slow shots of the town behind the title, one after another, with a dip to dark between them. */
  orbit(t) {
    const calm = this.options.calm,
      n = calm ? 0 : Math.floor(t / LONG) % SHOTS.length,
      f = calm ? .3 : (t / LONG) % 1,
      [from, to, see, see2 = see, lens = 50] = SHOTS[n],
      at = (a, b, k) => a[k] + (b[k] - a[k]) * f;
    this.camera.position.set(at(from, to, 0), at(from, to, 1), at(from, to, 2));
    if (this.camera.fov !== lens) {
      this.camera.fov = lens;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(at(see, see2, 0), at(see, see2, 1), at(see, see2, 2));
    this.at.set(at(from, see, 0), 0, 0);
    const ux = see[0] - from[0],
      uz = see[2] - from[2],
      l = Math.hypot(ux, uz) || 1,
      reach = Math.min(l, 40);
    this.at.set(this.camera.position.x + (ux / l) * reach, 0, this.camera.position.z + (uz / l) * reach);
    this.fade(calm ? 1 : Math.min(1, (f * LONG) / .9, ((1 - f) * LONG) / .9));
    this.snap = true;
  }
  fade(v) {
    if (v !== this.shown) this.gl.domElement.style.opacity = this.shown = v;
  }
  draw(game, dt, now) {
    const gl = this.gl,
      w = game.weather();
    gl.info.reset();
    this.camera.updateMatrixWorld();
    if (!this.debug) {
      this.debug = new Debug(this.scene);
      if (/[?&]solids/.test(location.search)) this.debug.toggle(true);
    }
    if (this.debug.group.visible) this.debug.update(game);
    this.cars.update(game, dt, this.camera);
    (this.signals ??= new Signals(this.scene)).update(game);
    (this.doors ??= new Doors(this.scene)).update(game, dt);
    (this.outings ??= new OutingSights(this.scene)).update(game, now, this.camera);
    (this.loose ??= new LooseThings(this.scene, grounded)).update(game, dt, this.camera);
    this.people.update(game, dt, now, this.camera, this.cars);
    this.world.detail(this.camera.position, this.snap);
    this.world.indoors = !!roomAt(this.camera.position.x, this.camera.position.z) && this.camera.position.y < STOREY;
    this.world.update(game.hour(), now, this.at, this.camera.position, w, lanternNight(game.hour(), game.day()));
    this.world.jump = false;
    gl.shadowMap.needsUpdate =
      (this.odd = !this.odd) ||
      game.state.cars.some((c) => c.loose) ||
      !!game.state.player.car ||
      game.state.traffic.some(
        (c) => Math.abs(c.v ?? 0) > .5 && Math.abs(c.x - this.camera.position.x) + Math.abs(c.z - this.camera.position.z) < 45,
      ); // shadows at half rate: nobody sees it, the graphics chip does
    if (this.mirror) {
      // the street in the wet, or the harbour in the water
      const wet = shared.uWet.value > .05,
        sea = this.camera.position.z > SHORE - 70 && !wet;
      shared.uMirrorOn.value = wet || sea ? 1 : 0;
      if (wet || sea) this.mirror.draw(this.scene, this.camera, sea ? -1.05 : 0, [this.world.sea]);
    }
    if (this.film) this.film.draw(this.scene, this.camera);
    else gl.render(this.scene, this.camera);
  }
  /** Where a spot in the town is on screen, or null when it is behind you. */
  toScreen(x, y, z) {
    const v = this.v.set(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: v.z > 1 };
  }
  report() {
    const f = this.frames.slice().sort((a, b) => a - b),
      q = (p) => +(f[Math.floor((f.length - 1) * p)] ?? 0).toFixed(1);
    return {
      held: !!this.held,
      frames: f.length,
      average: +(
        (1000 * f.length) /
        Math.max(
          1,
          f.reduce((a, b) => a + b, 0),
        )
      ).toFixed(1),
      median: q(0.5),
      p95: q(0.95),
      p99: q(0.99),
      calls: this.gl.info.render.calls,
      triangles: this.gl.info.render.triangles,
      scale: +this.scale.toFixed(2),
      pixelRatio: this.gl.getPixelRatio(),
      quality: this.quality,
      width: this.gl.domElement.width,
      height: this.gl.domElement.height,
    };
  }
}
