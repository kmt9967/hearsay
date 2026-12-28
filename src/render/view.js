// The renderer, the camera that follows you, and a resolution that adapts so slow machines stay smooth.
import { Hidden, without } from './hidden.js';
import { SCREENS } from './houses.js';
import { OutingSights } from './outings.js';
import { LooseThings } from './loose.js';
import { Fixtures } from './fixtures.js';
import { Wet } from './wet.js';
import { flicker, lightning } from '../core/weather.js';
import { grounded } from './materials.js';
import { lanternNight } from '../core/night.js';
import * as THREE from 'three';
import { BUILDINGS, SHORE, groundAt } from '../core/city.js';
import { WATER, inBay, sandAt } from '../core/bay.js';
import { heave } from './bathing.js';
import { along as parkFloor, inside as inPark, level as floor, boxes as parkBoxes, TOP as PARK_ROOF } from '../core/decks.js';
import { HIGH, homeAt, homeBoxes, homeFloor, LOW } from '../core/homes.js';
import { Homes, screen as tube } from './homes.js';
import { Flat } from './flat.js';
import { Baize } from './pool.js';
import { Jukebox } from './juke.js';
import { TABLE, hint, inFrame } from '../core/pool.js';
import { Fittings } from './furniture.js';
import { ROOMS } from '../core/rooms.js';
import { CarPark } from './carpark.js';
import { CAST } from '../core/cast.js';
import { STOPS } from '../core/bus.js';
import { QUALITY, loadAssets } from './assets.js';
import { People, carried } from './figures.js';
import { Film, Mirror } from './film.js';
import { shared } from './materials.js';
import { SOLIDS } from '../core/solids.js';
const THIN = SOLIDS.filter((o) => ['lamp', 'pole', 'speed', 'plates', 'meter', 'post'].includes(o.kind)); // what a camera can end up behind
import { Cars } from './motors.js';
import { buildWorld, VEILED } from './world.js';
import { Signals } from './signals.js';
import { Hoses } from './pumps.js';
import { Doors } from './rooms.js';
import { Shops } from './shops.js';
import { Booths } from './booths.js';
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
    shared.uYou.value.w = 0;
    floor.y = game.state.player.lv ?? 0;
    const p = game.state.player,
      car = p.car && game.car(p.car),
      l = car ? { ...this.cars.where(game, p.car), ...game.pose(car) } : this.people.last[me],
      speed = car ? car.v : 0,
      quiet = this.options.calm,
      far = this.options.view === 'far',
      soft = (r) => 1 - Math.exp(-dt * r);
    if (Math.abs(input.yaw - this.yaw) > .001 || Math.abs(input.pitch - this.pitch) > .001) this.looking = 1.2;
    else this.looking = Math.max(0, (this.looking ?? 0) - dt); // the mouse has moved since the last frame
    {
      const at = p.ride && p.ride.phase !== 'go' ? this.cars.at[this.cars.ids.indexOf(p.ride.bus)] : null;
      /* by its name: the lists have changed since the last picture when a car came or went */ if (
        at &&
        at.M &&
        !at.idle &&
        this.aboard(at, l, input, dt, far)
      ) {
        floor.y = 0;
        return;
      }
      this.bus = null;
    }
    if (inFrame(game.state, 'you')) {
      this.tableside(game, input, dt);
      floor.y = 0;
      return;
    }
    this.cueing = null;
    if (!car && Math.hypot(p.x - this.at.x, p.z - this.at.z) > 25)
      this.snap = true; /* you are somewhere else altogether: cut there, never fly through the town */
    if (this.snap && car) input.yaw = car.a; // a game saved at the wheel opens behind the car
    const turn = (to, r) => {
      input.yaw += Math.atan2(Math.sin(to - input.yaw), Math.cos(to - input.yaw)) * soft(r);
    };
    if (car && Math.abs(speed) > 1.5 && !this.looking) {
      turn(l.a + (speed < -2 ? Math.PI : 0), .8 + Math.min(2.2, Math.abs(speed) * .28));
      input.pitch += (.02 - input.pitch) * soft(.8);
    }
    const other = game.talkingTo && game.state.npcs[game.talkingTo];
    let spot = this.snap && !car ? { ...l, x: p.x, z: p.z } : l,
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
    } else if (p.sitting?.table && !car) {
      /* across a table from a neighbour: both of you in the picture, from whichever corner of the room has the space; look about and it lets you */
      const b = p.sitting.bench,
        mx = b.x + Math.sin(b.a) * 1.05,
        mz = b.z + Math.cos(b.a) * 1.05;
      if (this.with !== b) {
        this.with = b;
        const y = (p.lv ?? 0) + 1.3,
          room = (q) => {
            const d = Math.min(2.9, this.clear(this.v.set(mx, y, mz), -Math.sin(b.a + q), .2, -Math.cos(b.a + q), 2.9)),
              ex = mx - Math.sin(b.a + q) * d,
              ez = mz - Math.cos(b.a + q) * d;
            let hid = 0;
            for (const k of [0, 2.1])
              for (const off of [-.3, .3]) {
                const x = b.x + Math.sin(b.a) * k + Math.cos(b.a) * off,
                  z = b.z + Math.cos(b.a) * k - Math.sin(b.a) * off,
                  L = Math.hypot(ex - x, ez - z);
                if (this.clear(this.v.set(x, y, z), (ex - x) / L, .1, (ez - z) / L, L) < L - .25) hid++;
              }
            return d - Math.abs(Math.abs(q) - .95) * .7 - hid;
          };
        this.side = [.7, .95, 1.2, 1.45, -.7, -.95, -1.2, -1.45].sort((m, n) => room(n) - room(m))[0];
      }
      spot = { x: mx, z: mz };
      if (!this.looking) {
        turn(b.a + this.side, 3);
        input.pitch += (.08 - input.pitch) * soft(3);
      }
      back = 2.9;
      up = 1.12;
      lens = 62;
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
      else if (p.booth?.hide && p.booth.phase === 'in' && !car) {
        spot = { x: p.x + Math.sin(p.a) * .8, z: p.z + Math.cos(p.a) * .8 };
        if (!this.looking) {
          turn(p.a + Math.PI, 4);
          input.pitch += (.1 - input.pitch) * soft(3);
        }
        back = 3.4;
      } /* behind the curtain: the room in front of it */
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
    this.base =
      (this.base ?? 0) +
      (groundAt(spot.x, spot.z) + (p.swim && !car ? .72 + heave(p.x, p.z) : 0) - (this.base ?? 0)) *
        (this.snap === false && k === 1 ? 1 : soft(9));
    this.at.y += (up + this.base - this.at.y) * Math.max(slow, soft(9));
    /* on the hills the camera rides up and down with the ground */ this.dist += (back - this.dist) * slow;
    this.shoulder = (this.shoulder ?? .5) + ((car || other || p.sitting?.table ? 0 : .5) - (this.shoulder ?? .5)) * slow;
    if (Math.abs(lens - this.camera.fov) > .05) {
      this.camera.fov += (lens - this.camera.fov) * slow;
      this.camera.updateProjectionMatrix();
    }
    this.look(input.yaw, input.pitch + (car ? .22 : .16), this.dist, this.shoulder, dt);
    floor.y = 0; /* the rest of the picture is of the street */
  }
  /** At the pool table: behind the white and above it while it is your shot, looking along the cue; between shots, across the whole table. */
  tableside(game, input, dt) {
    const f = game.state.pool,
      mine = f.men[f.turn].id === 'you' && (f.phase === 'aim' || f.phase === 'walk'),
      soft = (r) => 1 - Math.exp(-dt * r),
      u = (this.cueing ??= { E: this.camera.position.clone(), T: new THREE.Vector3(TABLE.x, 1, TABLE.z), turn: null, in: 0 });
    const key = mine ? f.shots : -1;
    if (mine && u.turn !== key) {
      input.yaw += Math.atan2(Math.sin(hint(f) - input.yaw), Math.cos(hint(f) - input.yaw));
      f.aim = input.yaw;
      input.pitch = .12;
    }
    u.turn = key;
    if (mine && f.draw > 0) input.yaw = f.aim; /* the line is held while the cue is drawn back */
    input.pitch = Math.max(-.32, Math.min(.6, input.pitch));
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    const q = .26 + (input.pitch + .32) * .42,
      s = Math.sin(input.yaw),
      c = Math.cos(input.yaw),
      w = f.balls[0],
      E = this.v,
      d = 1.62;
    if (mine) E.set(TABLE.x + w.x - s * Math.cos(q) * d, TABLE.y + Math.sin(q) * d + .06, TABLE.z + w.z - c * Math.cos(q) * d);
    else E.set(TABLE.x - s * 2.35, 2.02, TABLE.z - c * 2.1);
    const T = mine
        ? [TABLE.x + w.x + s * .45, TABLE.y, TABLE.z + w.z + c * .45]
        : [TABLE.x + s * .1, TABLE.y - .05, TABLE.z + c * .1],
      k = soft(mine ? (f.draw > 0 ? 20 : 7) : 3.2);
    u.E.lerp(E, k);
    u.T.x += (T[0] - u.T.x) * k;
    u.T.y += (T[1] - u.T.y) * k;
    u.T.z += (T[2] - u.T.z) * k;
    this.camera.position.copy(u.E);
    this.eye.copy(u.E);
    this.camera.lookAt(u.T);
    if (Math.abs(this.camera.fov - 50) > .05) {
      this.camera.fov += (50 - this.camera.fov) * soft(4);
      this.camera.updateProjectionMatrix();
    }
    const p = game.state.player;
    this.at.set(p.x, 1.62, p.z);
    this.base = 0;
    this.dist = 2;
    this.room = 2;
    this.snap = false;
  }
  /** On the bus: behind your own head, inside, turning as the bus turns, so that you look along the aisle or out of the windows. With
   *  the far view it is seen from the street behind. */
  aboard(at, l, input, dt, far) {
    if (this.bus?.at !== at) {
      this.bus = { at, a: at.a, in: this.snap ? 1 : 0, from: this.camera.position.clone() };
      if (this.snap) input.yaw = at.a;
    }
    const b = this.bus;
    input.yaw += Math.atan2(Math.sin(at.a - b.a), Math.cos(at.a - b.a));
    b.a = at.a;
    this.snap = false;
    if (!this.looking) {
      input.yaw +=
        Math.atan2(Math.sin(at.a - input.yaw), Math.cos(at.a - input.yaw)) * (1 - Math.exp(-dt * (b.sat > .9 ? .6 : 2.2)));
      input.pitch += (.05 - input.pitch) * (1 - Math.exp(-dt * .8));
    }
    /* looking ahead, until you look about */ input.pitch = Math.max(-.32, Math.min(.6, input.pitch));
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    const soft = (r) => 1 - Math.exp(-dt * r);
    const T = (b.T ??= new THREE.Vector3()),
      E = (b.E ??= new THREE.Vector3()),
      sat = l.bx !== undefined && Math.abs(l.bx) > .3 && Math.abs(l.ba ?? 1) < .4 ? 1 : 0;
    b.sat = (b.sat ?? 0) + (sat - (b.sat ?? 0)) * soft(3);
    if (far) {
      T.set(at.x, at.y + 2.1, at.z);
      const q = input.pitch + .2,
        d = this.clear(T, -Math.sin(input.yaw) * Math.cos(q), Math.sin(q), -Math.cos(input.yaw) * Math.cos(q), 11.5);
      E.set(T.x - Math.sin(input.yaw) * Math.cos(q) * d, T.y + Math.sin(q) * d, T.z - Math.cos(input.yaw) * Math.cos(q) * d);
    } else {
      /* measured in the bus: x to its left, z ahead */
      const y = input.yaw - at.a,
        q = input.pitch + .1,
        dx = -Math.sin(y) * Math.cos(q),
        dy = Math.sin(q),
        dz = -Math.cos(y) * Math.cos(q),
        x = Math.max(-.72, Math.min(.72, (l.bx ?? 0) * (1 - .3 * b.sat))),
        h = (l.by ?? .62) + 1.58 - .3 * b.sat,
        z = l.bz ?? 0;
      let d = 1.5;
      const fit = (o, v, lo, hi) => {
        if (v > 1e-4) d = Math.min(d, (hi - o) / v);
        else if (v < -1e-4) d = Math.min(d, (lo - o) / v);
      };
      fit(x, dx, -.98, .98);
      fit(h, dy, 1.1, 2.44);
      fit(z, dz, -3.66, 3.5);
      d = Math.max(.02, d);
      b.d = (b.d ?? d) + (d - (b.d ?? d)) * soft(d < (b.d ?? d) ? 14 : 4);
      d = Math.min(d, b.d);
      E.set(x + dx * d, h + dy * d, z + dz * d).applyMatrix4(at.M);
      T.set(x - dx, h - dy, z - dz).applyMatrix4(at.M); /* looking past where you sit, never at a point on top of the camera */
    }
    b.in = Math.min(1, b.in + dt / .9);
    const k = b.in * b.in * (3 - 2 * b.in);
    this.camera.position.lerpVectors(b.from, E, k);
    this.eye.copy(this.camera.position);
    this.camera.lookAt(T);
    const lens = far ? 58 : 66;
    this.camera.fov += (lens - this.camera.fov) * soft(4);
    this.camera.updateProjectionMatrix();
    this.at.set(l.x, l.y + 1.62, l.z);
    this.base = l.y;
    this.dist = 2;
    this.room = 2;
    return true;
  }
  look(yaw, pitch, dist, shoulder = 0, dt = 1) {
    if (inPark(this.at.x, this.at.z) && this.base < PARK_ROOF - .4) {
      /* under the decks of the car park: behind you, between that floor and its ceiling, whichever way the ramp goes */
      const y = parkFloor(this.at.x, this.at.z, this.at.x - Math.sin(yaw) * dist, this.at.z - Math.cos(yaw) * dist, this.base),
        a = (h) => Math.asin(Math.max(-.9, Math.min(.9, (y + h - this.at.y) / dist)));
      pitch = Math.max(a(.7), Math.min(a(2.1), pitch));
    }
    const own = homeAt(this.at.x, this.at.z);
    if (own) {
      /* in a house: nearer, and between the floor and the ceiling of the storey behind you, on the stairs too */
      dist = Math.min(dist, 3);
      shoulder *= .6;
      const bx = this.at.x - Math.sin(yaw) * dist,
        bz = this.at.z - Math.cos(yaw) * dist,
        y =
          homeAt(bx, bz) === own
            ? homeFloor(own, bx, bz, this.base > 2.15 && this.base < HIGH - .3 ? LOW : this.base)
            : this.base,
        S = own.stair,
        well = bx > S.x0 && bx < S.x1 && bz > S.z0 && bz < S.z1,
        a = (h) => Math.asin(Math.max(-.9, Math.min(.9, (h - this.at.y) / dist)));
      pitch = Math.max(a(y + .7), Math.min(a(well ? HIGH + 2.2 : y + 2.2), pitch));
      if (well && this.base > 2.15) pitch = Math.max(pitch, .06); /* over the stairs there is no ceiling but the upper one */
    }
    const flat = roomAt(this.at.x, this.at.z) === 'flat' && this.base < 1;
    if (flat) {
      dist = Math.min(dist, 3.2);
      shoulder *= .6;
    } /* rooms of a flat are no bigger than those of a house */
    if (flat || own) {
      /* just through a doorway the wall over it comes between you and the camera: it dips to look under */
      const low = Math.asin(Math.max(-.5, Math.min(.9, ((flat ? .14 : this.base) + 1.7 - this.at.y) / dist))),
        probe = (q) => this.clear(this.at, -Math.sin(yaw) * Math.cos(q), Math.sin(q), -Math.cos(yaw) * Math.cos(q), dist);
      const want = pitch > low && probe(low) > probe(pitch) + .3 ? 1 : 0;
      this.duck = (this.duck ?? 0) + (want - (this.duck ?? 0)) * (1 - Math.exp(-dt * 7));
      if (pitch > low) pitch += (low - pitch) * this.duck;
      const side = this.clear(this.at, -Math.cos(yaw), 0, Math.sin(yaw), shoulder),
        o = (this.w ??= new THREE.Vector3()).set(this.at.x - Math.cos(yaw) * side, this.at.y, this.at.z + Math.sin(yaw) * side),
        from = (o0) => this.clear(o0, -Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch), dist),
        in1 = from(this.at) > from(o) + .3 ? 1 : 0;
      this.slim = (this.slim ?? 0) + (in1 - (this.slim ?? 0)) * (1 - Math.exp(-dt * 9));
      shoulder *= 1 - this.slim; /* and it comes in from your shoulder to pass between the posts */
    } else this.duck = this.slim = 0;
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
    this.eye.set(
      ex,
      Math.max(
        ez > SHORE - 2 && inBay(ex, ez)
          ? Math.max(sandAt(ez), WATER + heave(ex, ez)) + .38
          : .4 + (ez < 0 ? groundAt(ex, ez) : 0),
        this.at.y + Math.sin(pitch) * r,
      ),
      ez,
    );
    /* never into the hillside behind */ this.camera.position.copy(this.eye);
    this.camera.lookAt(tx, this.at.y, tz);
    this.ghost(ex, ez, tx, tz, dt);
    shared.uYou.value.set(
      tx,
      this.at.y,
      tz,
      1.05 + Math.min(1.3, Math.max(0, r - 3.2) * .3),
    ); /* more room round a car, which is seen from further back */
    if (this.shake > .01) {
      const k = this.shake,
        t = performance.now() / 1000;
      this.camera.position.y += Math.sin(t * 53) * .09 * k;
      this.camera.rotateZ(Math.sin(t * 41) * .035 * k);
      this.camera.rotateX(Math.sin(t * 37 + 1) * .02 * k);
      this.shake *= Math.exp(-dt * 6);
    }
  }
  /** A sign, a lamp post or a meter that comes between you and the camera steps out of the picture while it is there. Its shadow stays. */
  ghost(ex, ez, tx, tz, dt) {
    const g = shared.uGhost.value,
      dx = tx - ex,
      dz = tz - ez,
      d = Math.hypot(dx, dz) || 1;
    let best = null,
      near = 3;
    for (const o of THIN) {
      const x = o.x - ex,
        z = o.z - ez;
      if (Math.abs(x) > 3 || Math.abs(z) > 3) continue;
      const on = (x * dx + z * dz) / d,
        off = Math.abs(x * dz - z * dx) / d;
      if (
        on < -.3 ||
        on > Math.min(d - .4, near) ||
        off >
          .5 +
            (o.kind === 'speed' || (o.kind === 'post' && o.r < .2) ? .55 * Math.max(0, Math.min(1, 2.8 - on)) : 0) +
            (g.w > 0 && o === this.thin ? .12 : 0)
      )
        continue;
      best = o;
      near = on;
    }
    const soft = Math.min(1, dt * 9);
    if (best && best !== this.thin) {
      this.thin = best;
      g.set(best.x, best.z, .56, 0);
    }
    g.w = best ? Math.min(1, g.w + soft) : Math.max(0, g.w - soft);
    if (!best && g.w === 0) this.thin = null;
    this.gone = g.w;
  }
  /** A knock to the camera when you crash, harder the harder you hit. */
  jolt(k) {
    this.shake = Math.max(this.shake ?? 0, k);
  }
  /** How far the camera can back off before a wall gets in the way. */
  clear(o, dx, dy, dz, far) {
    let best = far;
    const r = 0.35;
    const slim = .17,
      hit = (x0, x1, y0, y1, z0, z1, r = .35) => {
        /* `slim`: inside walls, or no camera would fit through a doorway */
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
    if (o.y < 2.05)
      for (const { shelter: q } of STOPS) {
        if (Math.abs(q.x - o.x) > 8 || Math.abs(q.z - o.z) > 8) continue;
        const w = Math.abs(Math.cos(q.a)) > .5 ? [1.74, .76] : [.76, 1.74];
        hit(q.x - w[0], q.x + w[0], 2.24, 2.62, q.z - w[1], q.z + w[1], slim);
      } /* the roof of a bus shelter */
    for (const b of BUILDINGS) {
      if (Math.abs((b.x0 + b.x1) / 2 - o.x) > 34 || Math.abs((b.z0 + b.z1) / 2 - o.z) > 34) continue;
      if (b.decks) {
        if (this.at.y < b.h + 2 || dy < 0) for (const w of parkBoxes()) hit(w.x0, w.x1, w.y0, w.y1, w.z0, w.z1);
        continue;
      }
      if (b.home) {
        if (Math.hypot(b.home.door.x - o.x, b.home.door.z - o.z) < 16) {
          for (const w of homeBoxes(b.home)) hit(w.x0, w.x1, w.y0, w.y1, w.z0, w.z1, slim);
          const g = b.home.gate;
          if (!(this.homes?.doors.find((d) => d.h === b.home)?.open > .5)) hit(g.x0, g.x1, 0, b.h, g.z0, g.z1);
        } else hit(b.x0, b.x1, 0, b.h, b.z0, b.z1);
        continue;
      }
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
        for (const w of ROOMS[b.place ?? b.venue]?.walls ?? []) hit(w.x0, w.x1, 0, STOREY, w.z0, w.z1, slim);
        for (const w of ROOMS[b.place ?? b.venue]?.lintels ?? []) hit(w.x0, w.x1, 2.24, STOREY, w.z0, w.z1, slim);
        continue;
      }
      for (const w of b.slabs) hit(w.x0, w.x1, 0, b.h, w.z0, w.z1);
      {
        const open = this.doors?.list.find((d) => d.r.door.x === h.door.x && d.r.door.z === h.door.z)?.open > .5;
        hit(h.shut.x0, h.shut.x1, open ? 2.5 : 0, STOREY, h.shut.z0, h.shut.z1);
      }
      /* a shut door is a wall to the camera too: it backed through one into the dark */ hit(b.x0, b.x1, STOREY, b.h, b.z0, b.z1); // its walls, with the doorway open, and the floors above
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
  /** Hands every shader of the town to the graphics driver at once and waits until it has built them, side by side and without
   *  holding up the page. Left to the first picture they are built one after another: 9 s of a 14 s start on the test laptop. */
  async warm(game, now, progress = () => {}) {
    const gl = this.gl,
      was = gl.getRenderTarget(),
      tone = gl.toneMapping;
    this.arrange(game, 1 / 60, now);
    if (this.film) {
      gl.toneMapping = THREE.NoToneMapping;
      gl.setRenderTarget(this.film.scene);
    }
    const extra = new THREE.Group(),
      hid = [],
      all0 = () => {
        this.scene.add(extra);
        this.scene.traverse((o) => {
          if (!o.visible) {
            o.visible = true;
            hid.push(o);
          }
        });
      },
      back0 = () => {
        for (const o of hid) o.visible = false;
        hid.length = 0;
        extra.removeFromParent();
      };
    for (const k of carried()) extra.add(k); // what is hidden now (far models, the things people carry) shows later, and built its shader then: 100 to 240 ms in the street. Shadow shaders are still left to
    // the first shadow of each kind (about 150 ms, three times in town): building them here took 6 s, one at a time
    all0();
    gl.compile(this.scene, this.camera);
    back0();
    gl.setRenderTarget(was);
    gl.toneMapping = tone;
    const all = gl.info.programs.slice(),
      t = performance.now();
    while (performance.now() - t < 30000) {
      const left = all.filter((p) => !p.isReady()).length;
      progress(1 - left / Math.max(1, all.length));
      if (!left) break;
      await new Promise((r) => setTimeout(r, 30));
    }
  }
  draw(game, dt, now) {
    this.arrange(game, dt, now);
    this.paint(game);
  }
  /** Puts everything where it belongs for this moment. */
  arrange(game, dt, now) {
    const gl = this.gl,
      w = Object.assign(game.weather(), { clock: game.state.t }),
      L = lightning(game.state.seed, game.state.t);
    w.flash = L
      ? flicker(L.age) * (.55 + .65 * L.near) * (this.options.calm ? .2 : 1)
      : 0; /* hardly a flash at all when movement is turned down */
    gl.info.reset();
    this.camera.updateMatrixWorld();
    if (!this.debug) {
      this.debug = new Debug(this.scene);
      if (/[?&]solids/.test(location.search)) this.debug.toggle(true);
    }
    if (this.debug.group.visible) this.debug.update(game);
    this.cars.splash = this.wet ??= new Wet(this.scene);
    this.cars.calm = this.options.calm;
    {
      const e = this.camera.position;
      (this.hidden ??= new Hidden([...SCREENS.values()])).look(e.x, e.y, e.z);
      this.cars.hidden = this.seeAll ? null : this.hidden;
    }
    this.cars.update(game, dt, this.camera);
    {
      const P = this.people,
        all = [...(P.last ?? []).entries()].filter(([, l]) => l && !l.off);
      all.you = P.last?.[me];
      all.dips = P.dips ??= [];
      this.wet.update(game, dt, this.camera, all);
    }
    (this.signals ??= new Signals(this.scene)).update(game);
    (this.hoses ??= new Hoses(this.scene)).update(this.people.held);
    (this.park ??= new CarPark(this.scene)).update(game, dt, this.camera);
    (this.fixtures ??= new Fixtures(this.scene, this.world.walls)).update(game, dt, this.camera);
    (this.doors ??= new Doors(this.scene)).update(
      game,
      dt,
      Object.values(this.people.last ?? {}),
      this.people.last?.[this.people.list?.length - 1],
      this.camera.position,
      this.q.near,
    );
    (this.homes ??= new Homes(this.scene, this.world.walls, this.doors.light)).update(game, dt, now, this.camera, this.people);
    (this.fittings ??= new Fittings(this.scene, this.world.walls, () => this.cars)).update(game, this.camera);
    (this.flat ??= new Flat(this.scene, this.world.walls, this.doors.light)).update(game, dt, now, this.camera);
    (this.booths ??= new Booths(this.scene)).update(game, dt, this.camera);
    (this.shops ??= new Shops(this.scene, tube({ things: [{ kind: 'tv', a: 0, deep: .5, x: 0, z: 0 }] }))).update(
      game,
      now,
      this.camera,
      this.people,
    );
    (this.juke ??= new Jukebox(this.scene)).update(game, dt, this.camera, this.options.calm);
    (this.outings ??= new OutingSights(this.scene)).update(game, now, this.camera);
    (this.loose ??= new LooseThings(this.scene, grounded)).update(game, dt, this.camera);
    this.people.grips = [...this.doors.grips, ...this.homes.grips];
    this.people.update(game, dt, now, this.camera, this.cars);
    (this.baize ??= new Baize(this.scene)).update(game, now, this.camera, this.people);
    this.world.detail(this.camera.position, this.snap);
    this.world.indoors =
      (!!roomAt(this.camera.position.x, this.camera.position.z) && this.camera.position.y < STOREY) ||
      !!homeAt(this.camera.position.x, this.camera.position.z);
    this.world.update(game.hour(), now, this.at, this.camera.position, w, lanternNight(game.hour(), game.day()));
    this.world.jump = false;
  }
  /** Draws it. */
  paint(game) {
    const gl = this.gl;
    gl.shadowMap.needsUpdate =
      (this.odd = !this.odd) ||
      game.state.cars.some((c) => c.loose) ||
      !!game.state.player.car ||
      game.state.traffic.some(
        (c) => Math.abs(c.v ?? 0) > .5 && Math.abs(c.x - this.camera.position.x) + Math.abs(c.z - this.camera.position.z) < 45,
      ); // shadows at half rate: nobody sees it, the graphics chip does
    // What the houses hide is left out, and the people nobody can see are not posed joint by joint.
    const H = this.hidden,
      out = [],
      e = this.camera.position,
      rest = [],
      S = this.scene;
    if (H && !this.seeAll) {
      if (e.x !== H.x || e.y !== H.y || e.z !== H.z) H.look(e.x, e.y, e.z);
      this.sight ??= new THREE.Frustum();
      this.sight.setFromProjectionMatrix(
        (this.eyeM = (this.eyeM ?? new THREE.Matrix4()).multiplyMatrices(
          this.camera.projectionMatrix,
          this.camera.matrixWorldInverse,
        )),
      );
      this.ball ??= new THREE.Sphere(new THREE.Vector3(), 2.2);
      for (const v of VEILED)
        if (
          v.o.visible &&
          this.sight.intersectsBox(
            (v.box ??= new THREE.Box3(new THREE.Vector3(v.x0, -20, v.z0), new THREE.Vector3(v.x1, v.top, v.z1))),
          ) &&
          H.behind(v.x0, v.x1, v.z0, v.z1, v.top)
        )
          out.push(v.o);
      const look = (p, casts) => {
        const r = p?.root;
        if (!r) return;
        p.away = false;
        if (!p.shown) {
          rest.push(r);
          return;
        }
        const { x, y, z } = r.position,
          far = Math.abs(x - e.x) + Math.abs(z - e.z);
        if (far < 14) return;
        const behind = H.behind(x - 1, x + 1, z - 1, z + 1, y + 2.6);
        this.ball.center.set(x, y + 1, z);
        if (behind) out.push(r);
        if ((behind || !this.sight.intersectsSphere(this.ball)) && (!casts || far > this.q.reach * 2.2)) {
          p.away = true;
          rest.push(r);
          if (!behind)
            out.push(
              r,
            ); /* not posed, so not drawn either: turn your head a little and a ghost stood where they last were, its legs yards away */
        }
      };
      for (const p of this.people.list) look(p, true);
      for (const p of this.people.crew) look(p, true);
      for (const q of this.people.passers.values()) look(q.p, false);
    }
    this.left = out.length;
    for (const r of rest) r.unseen = true;
    S.matrixAutoUpdate = false;
    S.matrixWorldAutoUpdate = true;
    S.updateMatrixWorld();
    S.matrixWorldAutoUpdate = false; /* once a picture: it was done again for the reflections in the wet and for every pass */
    if (this.mirror) {
      // the street in the wet, or the harbour in the water
      const wet = shared.uWet.value > .3,
        sea = this.camera.position.z > SHORE - 70 && !wet;
      shared.uMirrorOn.value = wet || sea ? 1 : 0;
      if (wet || sea) this.mirror.draw(S, this.camera, sea ? -1.05 : 0, [this.world.sea, ...out]);
    }
    try {
      without(
        out,
        this.world.sun,
        () => {
          if (this.film) this.film.draw(S, this.camera);
          else gl.render(S, this.camera);
        },
        [...(this.cars.shades ?? []), ...(this.people?.shades ?? [])],
      );
    } finally {
      S.matrixWorldAutoUpdate = true;
      for (const r of rest) r.unseen = false;
    }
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
