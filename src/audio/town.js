// The town you hear: steps on stone, gravel, grass and planks, passing cars, doors, weather, birds, the shore and the shops.
// Everything here is made live from oscillators and noise, and placed where it happens.
import { blockRect, BLOCK, DEPTH, DOORS, PITCH, PLACES, ROAD, SHORE } from '../core/city.js';
import { CAST } from '../core/cast.js';

const rnd = (a, b) => a + Math.random() * (b - a),
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  hz = (m) => 440 * 2 ** ((m - 69) / 12);
const park = blockRect(...PLACES.lantern.at),
  PIERS = ['wreck', 'ferry'].map((k) => blockRect(...PLACES[k].at)),
  within = (p, r) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
/** What is underfoot: grass, wood, road or stone. */
export function surface(p) {
  if (within(p, park)) return 'grass';
  if (PIERS.some((r) => within(p, r)) || p.z > SHORE - 4) return 'wood';
  const u = ((p.x % PITCH) + PITCH) % PITCH,
    w = ((p.z % PITCH) + PITCH) % PITCH;
  return (u > 2 && u < ROAD - 2) || (w > 2 && w < ROAD - 2) || p.z > DEPTH ? 'road' : 'stone';
}
// Places with a sound of their own: when it is made, and what a moment of it sounds like.
const BEDS = [
  { id: 'cafe', from: 7, to: 21, every: [.5, 2.6], make: (t, b) => (Math.random() < .7 ? t.clink(b, .05) : t.pour(b)) },
  { id: 'bar', from: 17, to: 24, every: [.5, 2.2], make: (t, b) => t.clink(b, .06) },
  { id: 'garage', from: 8, to: 18, every: [.45, 5], make: (t, b) => t.hammer(b) },
  { id: 'works', from: 7, to: 19, every: [1.1, 1.1], make: (t, b) => t.press(b, 70) },
  { id: 'press', from: 5, to: 17, every: [.34, .34], make: (t, b) => t.press(b, 190, .35) },
  { id: 'tailor', from: 9, to: 18, every: [2, 7], make: (t, b) => t.sew(b) },
];

export class Town {
  constructor(sound) {
    this.s = sound;
    this.pool = [];
    this.wait = {};
    this.doors = {};
    this.paces = {};
    this.motors = [];
    this.next = { bird: 2, gull: 5, wave: 1, boom: 20, buoy: 8, horn: 70, gust: 4, owl: 12 };
    this.tune = 0;
  }
  /** A place in the town to play something from. The same few are used again and again. */
  spot(x, z, ref = 4, y = 1.2) {
    const c = this.s.ctx;
    let p = this.pool.length < 14 ? null : this.pool.shift();
    if (!p) {
      p = c.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.rolloffFactor = 1.5;
    }
    p.disconnect();
    p.connect(this.bus ?? this.s.air);
    p.refDistance = ref;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    this.pool.push(p);
    return p;
  }
  // ---- Small sounds ----
  clink(b, g) {
    const f = rnd(2300, 3900);
    this.s.tone(f, { len: rnd(.08, .2), gain: g * rnd(.3, 1), bus: b, attack: .002 });
    this.s.tone(f * 1.51, { len: .07, gain: g * .4, bus: b, attack: .002 });
  }
  pour(b) {
    this.s.burst({ freq: 1800, len: rnd(.6, 1.3), gain: .025, q: 2, bus: b });
  }
  hammer(b) {
    const f = rnd(800, 1100);
    for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) {
      const at = i * .42;
      this.s.tone(f, { at, len: .25, gain: .06, type: 'triangle', bus: b, attack: .001 });
      this.s.tone(f * 2.76, { at, len: .12, gain: .035, bus: b, attack: .001 });
      this.s.burst({ at, freq: 2600, len: .04, gain: .12, bus: b });
    }
  }
  press(b, f, g = 1) {
    this.s.burst({ freq: f * 3, len: .12, gain: .2 * g, type: 'lowpass', bus: b });
    this.s.burst({ at: .16, freq: 1500, len: .05, gain: .07 * g, bus: b });
  }
  sew(b) {
    for (let i = 0; i < 14; i++) this.s.burst({ at: i * .07, freq: 2100, len: .025, gain: .06, bus: b });
  }
  door(x, z, bell) {
    const b = this.spot(x, z, 4);
    this.s.burst({ freq: 900, len: .05, gain: .12, bus: b });
    this.s.burst({ at: .5, freq: 190, len: .16, gain: .5, type: 'lowpass', bus: b });
    this.s.burst({ at: .52, freq: 1400, len: .03, gain: .14, bus: b });
    if (bell) for (const at of [.1, .26]) this.s.tone(2093, { at, len: .5, gain: .035, bus: b, attack: .002 });
  }
  carDoor(x, z) {
    const b = this.spot(x, z, 5);
    this.s.burst({ freq: 1100, len: .04, gain: .16, bus: b });
    this.s.burst({ at: .75, freq: 150, len: .2, gain: .7, type: 'lowpass', bus: b });
    this.s.burst({ at: .76, freq: 2000, len: .04, gain: .15, bus: b });
  }
  horn(x, z) {
    if (!this.s.ctx) return;
    const b = this.spot(x, z, 9);
    /* no sound started yet (before the first key or tap): nothing to play it on */ for (const at of [0, .3])
      for (const f of [349, 440])
        this.s.tone(f, { at, len: at ? .4 : .18, gain: .09, type: 'sawtooth', bus: b, attack: .012 });
  }
  step(kind, g, b, wet) {
    const s = this.s,
      k = rnd(.85, 1.15);
    if (kind === 'grass') {
      s.burst({ freq: 900 * k, len: .12, gain: .07 * g, q: .6, bus: b });
      s.burst({ at: .05, freq: 2600 * k, len: .07, gain: .025 * g, q: .6, bus: b });
    } else if (kind === 'wood') {
      s.burst({ freq: 170 * k, len: .11, gain: .34 * g, type: 'lowpass', bus: b });
      s.tone(118 * k, { len: .09, gain: .09 * g, bus: b, attack: .002 });
      s.burst({ at: .055, freq: 700 * k, len: .04, gain: .06 * g, bus: b });
    } else {
      const hard = kind === 'stone' ? 1 : .55;
      s.burst({ freq: 320 * k, len: .05, gain: .17 * g, type: 'lowpass', bus: b });
      s.burst({ freq: 2300 * k, len: .018, gain: .085 * g * hard, bus: b });
      s.burst({ at: .07, freq: 1200 * k, len: .035, gain: .04 * g, bus: b });
    }
    if (wet > .3 && kind !== 'wood') s.burst({ at: .02, freq: 3200 * k, len: .09, gain: .05 * g * wet, q: .5, bus: b });
  }
  thunder() {
    const c = this.s.ctx,
      t = c.currentTime,
      n = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      near = Math.random(),
      len = rnd(3.5, 6.5);
    n.buffer = this.s.noise;
    n.loop = true;
    n.playbackRate.value = .5;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(140 + near * 700, t);
    f.frequency.exponentialRampToValueAtTime(60, t + len);
    g.gain.setValueAtTime(.0001, t);
    let u = t;
    for (let i = 0; i < 6; i++) {
      u += rnd(.08, len / 7);
      g.gain.linearRampToValueAtTime(rnd(.25, .9) * (.5 + near * .6) * (1 - i / 8), u);
    }
    g.gain.exponentialRampToValueAtTime(.0001, t + len);
    n.connect(f).connect(g).connect(this.s.air);
    n.start(t, Math.random());
    n.stop(t + len + .1);
  }
  bird(x, z) {
    const b = this.spot(x, z, 7, 6),
      f = rnd(2600, 4400),
      n = 2 + Math.floor(Math.random() * 6),
      up = Math.random() < .5;
    for (let i = 0; i < n; i++)
      this.s.tone(f * rnd(.95, 1.05), {
        at: i * rnd(.1, .16),
        len: rnd(.05, .11),
        gain: .03,
        to: f * (up ? 1.3 : .75),
        bus: b,
        attack: .008,
      });
  }
  gull(x, z) {
    const b = this.spot(x, z, 12, 14),
      p = rnd(900, 1250);
    for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
      this.s.tone(p, { at: i * .27, len: .22, gain: .05, to: p * .7, type: 'triangle', bus: b, attack: .03 });
      this.s.tone(p * 2.02, { at: i * .27, len: .18, gain: .016, to: p * 1.4, type: 'sawtooth', bus: b, attack: .03 });
    }
  }
  owl(x, z) {
    const b = this.spot(x, z, 9, 8);
    for (const [at, len] of [
      [0, .25],
      [.5, .16],
      [.72, .6],
    ])
      this.s.tone(392, { at, len, gain: .05, to: 360, bus: b, attack: .05 });
  }

  /** Two cars at most have an engine you can hear besides your own. */
  traffic(list, ear) {
    const s = this.s,
      c = s.ctx,
      t = c.currentTime,
      near = list
        .map((q) => [q, Math.hypot(q.x - ear.x, q.z - ear.z)])
        .filter((q) => q[1] < 45)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 2)
        .map((q) => q[0]);
    while (this.motors.length < 2) {
      const o = c.createOscillator(),
        o2 = c.createOscillator(),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        p = c.createPanner(),
        r = c.createBufferSource(),
        rf = c.createBiquadFilter(),
        rg = c.createGain();
      o.type = 'sawtooth';
      o2.type = 'square';
      f.type = 'lowpass';
      f.frequency.value = 260;
      g.gain.value = 0;
      p.panningModel = 'equalpower';
      p.refDistance = 4;
      p.rolloffFactor = 1.6;
      r.buffer = s.noise;
      r.loop = true;
      rf.frequency.value = 900;
      rg.gain.value = 0;
      o.connect(f);
      o2.connect(f);
      f.connect(g).connect(p);
      r.connect(rf).connect(rg).connect(p);
      p.connect(s.fx);
      o.start();
      o2.start();
      r.start();
      this.motors.push({ o, o2, g, p, rg, id: null });
    }
    for (const m of this.motors) {
      const q = near.find((n) => n.id === m.id) ?? near.find((n) => !this.motors.some((e) => e.id === n.id));
      if (!q) {
        m.g.gain.setTargetAtTime(0, t, .15);
        m.rg.gain.setTargetAtTime(0, t, .15);
        m.id = null;
        continue;
      }
      const v = Math.abs(q.v ?? 0),
        k = m.id === q.id ? .08 : .001;
      m.id = q.id;
      m.p.positionX.setTargetAtTime(q.x, t, k);
      m.p.positionY.value = .6;
      m.p.positionZ.setTargetAtTime(q.z, t, k);
      m.o.frequency.setTargetAtTime(38 + v * 5.5, t, .12);
      m.o2.frequency.setTargetAtTime(19.2 + v * 2.75, t, .12);
      m.g.gain.setTargetAtTime(.1 + v * .008, t, .12);
      m.rg.gain.setTargetAtTime(v * .012, t, .12);
    }
  }
  /** The wardens' hand siren, wound up at their post while they are after you. */
  siren(on) {
    const c = this.s.ctx,
      t = c.currentTime;
    if (!this.wail) {
      if (!on) return;
      const o = c.createOscillator(),
        o2 = c.createOscillator(),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        p = c.createPanner(),
        d = DOORS.warden;
      o.type = 'sawtooth';
      o2.type = 'square';
      f.type = 'lowpass';
      f.frequency.value = 1100;
      g.gain.value = 0;
      p.panningModel = 'equalpower';
      p.refDistance = 22;
      p.rolloffFactor = .9;
      p.positionX.value = d.x;
      p.positionY.value = 9;
      p.positionZ.value = d.z;
      o.connect(f);
      o2.connect(f);
      f.connect(g).connect(p).connect(this.s.fx);
      o.start();
      o2.start();
      this.wail = { o, o2, g };
    }
    const w = this.wail,
      f = on ? 430 + 170 * Math.sin(t * .85) : 120;
    w.o.frequency.setTargetAtTime(f, t, .25);
    w.o2.frequency.setTargetAtTime(f * 1.005, t, .25);
    w.g.gain.setTargetAtTime(on ? .05 : 0, t, on ? .8 : 1.2);
  }

  update(game, dt, playing, ear, people) {
    const s = this.s,
      st = game.state,
      you = st.player,
      h = game.hour(),
      sky = game.weather(),
      day = h > 6 && h < 19.5,
      N = this.next,
      due = (k, a, b) => ((N[k] -= dt) < 0 ? ((N[k] = rnd(a, b)), true) : false),
      shore = clamp((ear.z - 170) / 100),
      around = (r) => {
        const a = rnd(0, Math.PI * 2),
          d = rnd(r * .4, r);
        return [ear.x + Math.sin(a) * d, ear.z + Math.cos(a) * d];
      };
    this.bus = s.air;
    if (due('bird', 1.5, 7) && day && sky.rain < .3 && (shore < .6 || within(ear, park)))
      this.bird(...around(within(ear, park) ? 14 : 28));
    if (due('gull', 5, 16) && day && Math.random() < .25 + shore) {
      const [x, z] = around(40);
      this.gull(x, Math.max(z, 190));
    }
    if (due('owl', 14, 40) && (h > 22 || h < 4) && shore < .4) this.owl(...around(35));
    if (due('wave', 1.6, 4.2) && shore > .1) {
      const b = this.spot(ear.x + rnd(-18, 18), SHORE + 2, 9, 0);
      s.burst({ freq: rnd(380, 700), len: rnd(.7, 1.5), gain: .32, type: 'lowpass', bus: b, swell: .25 });
      if (Math.random() < .4) s.burst({ at: .4, freq: 2400, len: .7, gain: .04, q: .5, bus: b, swell: .2 });
    }
    if (due('buoy', 6, 13) && shore > .05) {
      const b = this.spot(150, SHORE + 45, 16, 1);
      for (const [r, g] of [
        [1, .07],
        [2.4, .03],
      ])
        s.tone(523 * r, { len: 1.8, gain: g, bus: b, attack: .003 });
    }
    if (due('horn', 80, 200) && shore > .05) {
      const b = this.spot(60, SHORE + 120, 40, 4);
      for (const f of [98, 147]) s.tone(f, { len: 3, gain: .12, type: 'sawtooth', bus: b, attack: .3 });
    }
    if (due('boom', 16, 50) && sky.rain > .6) this.thunder();
    if (due('gust', 3, 9)) this.gust = rnd(.2, 1) * (.4 + sky.rain * .9 + shore * .4);
    // shops and workshops at the hours they work
    for (const q of BEDS) {
      const d = DOORS[q.id],
        far = Math.hypot(d.x - ear.x, d.z - ear.z);
      if (h < q.from || h >= q.to || far > 34) continue;
      if ((this.wait[q.id] = (this.wait[q.id] ?? 0) - dt) < 0) {
        this.wait[q.id] = rnd(...q.every);
        q.make(this, this.spot(d.x, d.z + (PLACES[q.id].door === 's' ? -3 : 3), 3.2));
      }
    }
    const bar = DOORS.bar;
    if (h > 18 && Math.hypot(bar.x - ear.x, bar.z - ear.z) < 40 && (this.reel = (this.reel ?? 0) - dt) < 0) {
      this.reel = .21;
      const n = this.tune++,
        REEL = [74, 78, 81, 78, 74, 78, 81, 83, 79, 83, 86, 83, 81, 78, 76, 73],
        b = this.spot(bar.x, bar.z + 3, 3.4);
      if (n % 128 < 112) {
        s.tone(hz(REEL[(n + (Math.floor(n / 32) % 2) * 4) % 16] - 12), {
          len: .2,
          gain: .045,
          type: 'sawtooth',
          bus: b,
          attack: .015,
        });
        if (n % 4 === 0) s.tone(hz(n % 32 < 16 ? 50 : 55), { len: .25, gain: .09, type: 'triangle', bus: b });
      }
    }
    if (playing) {
      this.bus = s.fx;
      if (this.drove !== undefined && this.drove !== you.car) this.carDoor(you.x, you.z);
      this.drove = you.car;
      if (!you.car && !you.hidden) {
        const v = Math.hypot(you.vx, you.vz);
        this.pace = v > .3 ? (this.pace ?? 0) + v * dt : .5;
        if (this.pace > (v > 4 ? 1.55 : .82)) {
          this.pace = 0;
          this.step(surface(you), v > 4 ? 1.2 : .75, s.fx, sky.rain);
        }
      }
      people.last.slice(0, CAST.length).forEach((l, i) => {
        const id = CAST[i].id,
          n = st.npcs[id],
          d = Math.hypot(l.x - ear.x, l.z - ear.z);
        if (this.doors[id] !== undefined && this.doors[id] !== n.inside && d < 26) {
          const at = n.inside ? l : n;
          this.door(
            at.x,
            at.z,
            ['cafe', 'tailor', 'press'].some((k) => Math.hypot(DOORS[k].x - at.x, DOORS[k].z - at.z) < 5),
          );
        }
        this.doors[id] = n.inside;
        if (l.off || l.s < .4 || d > 13 || n.riding) return;
        const p = (this.paces[id] = (this.paces[id] ?? Math.random() * .6) + l.s * dt);
        if (p > (l.s > 2.6 ? 1.4 : .78)) {
          this.paces[id] = 0;
          this.step(surface(l), .6, this.spot(l.x, l.z, 2.2, 0), sky.rain);
        }
      });
    }
    this.traffic(st.traffic, ear);
    this.siren(playing && game.exposure().chased);
  }
}
