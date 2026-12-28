// Effects, weather, town and music are made here, live, from oscillators and noise. Nothing is borrowed.
import { kindOf } from '../core/fleet.js';
import { PEDAL } from '../core/ride.js';
import { engineOf } from '../render/gearbox.js';
// People's voices are recordings of this game's own lines; see voices.js and tools/voices.
import { Town } from './town.js';
import { Voices } from './voices.js';
const CHORDS = [
  [50, 57, 60, 65],
  [46, 53, 58, 62],
  [53, 57, 60, 64],
  [48, 55, 58, 64],
]; // Dm, Bb, F, C7 in slow waltz time
const TUNE = [69, 72, 74, 77, 76, 74, 72, 69, 70, 69, 65, 67];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  constructor(options) {
    this.options = options;
    this.voices = new Voices(this, options);
    this.town = new Town(this);
    this.duck = 1;
    this.beat = 0;
    this.next = 0;
    this.mood = 0;
  }
  /** Browsers only allow sound after a click, so this is called from the first one. */
  start() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return;
    }
    const C = window.AudioContext ?? window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C());
    this.out = c.createDynamicsCompressor();
    this.out.threshold.value = -16;
    this.out.ratio.value = 5;
    this.out.connect(c.destination);
    this.master = c.createGain();
    this.master.connect(this.out);
    this.music = c.createGain();
    this.music.connect(this.master);
    this.fx = c.createGain();
    this.fx.connect(this.master);
    this.air = c.createGain();
    this.air.connect(this.master); // sea, wind, rain, birds
    this.voice = c.createGain();
    const lift = c.createDynamicsCompressor();
    lift.threshold.value = -22;
    lift.ratio.value = 2.5;
    lift.attack.value = .008;
    lift.release.value = .18;
    this.all = c.createGain();
    this.voice.connect(lift).connect(this.all).connect(c.destination); // speech has its own way out, so loud music cannot push it down
    this.hall = c.createConvolver();
    this.hall.buffer = this.street();
    this.hall.connect(this.voice);
    const n = c.sampleRate * 2,
      buf = c.createBuffer(1, n, c.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.sea = this.loop('lowpass', 420, 0);
    this.wind = this.loop('bandpass', 700, 0);
    this.tyres = this.loop('bandpass', 1500, 0, this.fx);
    this.rain = this.loop('highpass', 2600, 0);
    this.patter = this.loop('bandpass', 900, 0);
    this.murmur = this.loop('bandpass', 380, 0); /* a room full of people, low */
    this.engine = c.createOscillator();
    this.engine.type = 'sawtooth';
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.lump = c.createOscillator();
    this.lump.type = 'square';
    this.lumpGain = c.createGain();
    this.lumpGain.gain.value = 0; // the uneven beat under it: a V8's burble, a V-twin's thump
    const f = (this.engineTone = c.createBiquadFilter());
    f.type = 'lowpass';
    f.frequency.value = 340;
    f.Q.value = 1.4;
    this.engine.connect(f);
    this.lump.connect(this.lumpGain).connect(f);
    f.connect(this.engineGain).connect(this.fx);
    this.engine.start();
    this.lump.start();
    this.volume();
  }
  /** The sound of a narrow street: a few early knocks off the walls and a short tail. */
  street() {
    const c = this.ctx,
      n = Math.floor(c.sampleRate * .7),
      b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / c.sampleRate) * 9) * .25;
      for (const [ms, g] of [
        [13, .7],
        [23, .5],
        [37, .4],
        [58, .25],
      ])
        d[Math.floor(((ms + k * 3) / 1000) * c.sampleRate)] += g;
    }
    return b;
  }
  loop(type, freq, gain, bus = this.air) {
    const c = this.ctx,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    g.gain.value = gain;
    s.connect(f).connect(g).connect(bus);
    s.start(0, Math.random());
    return { f, g };
  }
  volume() {
    if (!this.ctx) return;
    const o = this.options;
    this.master.gain.value = this.all.gain.value = o.volume;
    this.voice.gain.value = o.dialogue * 1.5;
    this.mix(0.02);
  }
  /** Music and the town make room while somebody is speaking to you. */
  mix(k = 0.25) {
    const t = this.ctx.currentTime,
      o = this.options,
      d = this.duck,
      f = this.hushed ? 0.25 : 1;
    this.music.gain.setTargetAtTime(o.music * 0.5 * (0.35 + 0.65 * d), t, k);
    this.fx.gain.setTargetAtTime(o.effects * f * (0.6 + 0.4 * d), t, k);
    this.air.gain.setTargetAtTime(o.ambience * (this.hushed ? 0.5 : 1) * (0.5 + 0.5 * d), t, k);
  }
  hush(on) {
    this.hushed = on;
    if (this.ctx) this.mix(0.2);
  }

  tone(freq, { at = 0, len = 0.2, gain = 0.1, type = 'sine', to = null, bus = this.fx, attack = 0.01 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  burst({ freq = 800, len = 0.1, gain = 0.1, type = 'bandpass', at = 0, q = 1, bus = this.fx, swell = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(swell ? 0.0001 : gain, t);
    if (swell) g.gain.linearRampToValueAtTime(gain, t + swell);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + len);
  }

  play(name, near = 1) {
    if (!this.ctx) return;
    const T = (...a) => this.tone(...a),
      B = (o) => this.burst(o);
    switch (name) {
      case 'tick':
        B({ freq: near > .5 ? 2900 : 2300, len: 0.018, gain: 0.05, type: 'bandpass', q: 3 });
        T(near > .5 ? 1300 : 1050, { len: 0.03, gain: 0.012, type: 'square' });
        break; /* the indicator relay: tick on, tock off */
      case 'click':
        T(520, { len: 0.06, gain: 0.05, type: 'triangle' });
        break;
      case 'open':
        T(330, { len: 0.12, gain: 0.05, type: 'triangle', to: 495 });
        break;
      case 'close':
        T(495, { len: 0.12, gain: 0.05, type: 'triangle', to: 330 });
        break;
      case 'good':
        [62, 65, 69].forEach((m, i) => T(hz(m + 12), { at: i * 0.08, len: 0.5, gain: 0.07, type: 'triangle' }));
        break;
      case 'bad':
        [57, 56, 50].forEach((m, i) => T(hz(m), { at: i * 0.1, len: 0.45, gain: 0.09, type: 'triangle' }));
        break;
      case 'clue':
        [62, 69, 74, 77].forEach((m, i) => T(hz(m + 12), { at: i * 0.13, len: 1.4, gain: 0.07 }));
        break;
      case 'seen':
        T(hz(81), { len: 0.16, gain: 0.06, type: 'triangle' });
        T(hz(80), { at: 0.14, len: 0.3, gain: 0.06, type: 'triangle' });
        break;
      case 'whistle':
        for (const at of [0, 0.34]) {
          T(2100, { at, len: 0.26, gain: 0.07, to: 2300 });
          T(2160, { at, len: 0.26, gain: 0.05, to: 2240 });
        }
        break;
      case 'crash': {
        const k = Math.min(1.4, near);
        B({ freq: 500 + 900 * k, len: 0.25 + 0.35 * k, gain: 0.25 + 0.3 * k, type: 'lowpass' });
        T(90, { len: 0.2 + 0.15 * k, gain: 0.15 + 0.15 * k, to: 40 });
        if (k > .5) {
          B({ at: 0.04, freq: 4200, len: 0.4 * k, gain: 0.08 * k, type: 'highpass' });
          B({ at: 0.1, freq: 2600, len: 0.25, gain: 0.06 * k, type: 'bandpass', q: 6 });
        }
        break;
      } // a hard one: metal and glass after the thump
      case 'bumper':
        for (let i = 0; i < 4; i++)
          B({
            at: 0.06 + i * 0.09 + i * i * 0.02,
            freq: 1400 - i * 180,
            len: 0.09,
            gain: (0.07 * Math.min(1, near)) / (1 + i * .5),
            type: 'bandpass',
            q: 5,
          });
        break; // a bumper off, clattering along the road
      case 'glass':
        for (let i = 0; i < 9; i++) {
          const at = .02 + i * .035 + ((i * i) % 7) * .012;
          T(2600 + ((i * 977) % 3400), { at, len: .07 + (i % 3) * .04, gain: .022 * near, type: 'triangle' });
        }
        B({ at: .01, freq: 5200, len: .22, gain: .12 * near, type: 'highpass' });
        B({ at: .2, freq: 6400, len: .35, gain: .035 * near, type: 'highpass' });
        break; // a pane going, then the bits landing
      case 'bin':
        T(190, { len: .16, gain: .07 * near, type: 'triangle', to: 120 });
        B({ freq: 420, len: .16, gain: .22 * near, type: 'bandpass', q: 3 });
        B({ at: .16, freq: 360, len: .12, gain: .1 * near, type: 'bandpass', q: 3 });
        break; // hollow plastic
      case 'knockbox':
        B({ freq: 300, len: .09, gain: .2 * near, type: 'lowpass' });
        break;
      case 'splinter':
        for (let i = 0; i < 5; i++)
          B({
            at: i * .03 + (i % 2) * .015,
            freq: 900 + i * 420,
            len: .06,
            gain: (.17 * near) / (1 + i * .3),
            type: 'bandpass',
            q: 2.5,
          });
        break; // a crate giving way
      case 'scrape':
        B({ freq: 1800, len: 0.28, gain: 0.07 * Math.min(1, near), type: 'bandpass', q: 3, swell: 0.04 });
        break;
      case 'skid':
        B({ freq: 2300, len: 0.55, gain: 0.05 * Math.min(1.5, near), type: 'bandpass', q: 9, swell: 0.08 });
        T(1150, { len: 0.5, gain: 0.012, type: 'sawtooth', to: 980 });
        break;
      case 'carOpen':
        B({ freq: 2600, len: 0.04, gain: 0.12, type: 'bandpass', q: 4 });
        B({ at: 0.05, freq: 380, len: 0.18, gain: 0.08, type: 'lowpass' });
        break; // the latch, and the door swinging
      case 'carShut':
        B({ freq: 170, len: 0.2, gain: 0.5, type: 'lowpass' });
        B({ freq: 2100, len: 0.03, gain: 0.08, type: 'bandpass', q: 4 });
        break;
      case 'nozzle':
        B({ freq: 2200, len: 0.04, gain: 0.12, type: 'bandpass', q: 5 });
        B({ at: 0.09, freq: 700, len: 0.07, gain: 0.12, type: 'bandpass', q: 3 });
        break; // off its hook
      case 'clunk':
        B({ freq: 520, len: 0.07, gain: 0.3, type: 'bandpass', q: 3 });
        B({ at: 0.03, freq: 1900, len: 0.03, gain: 0.07, type: 'bandpass', q: 5 });
        break; // the trigger snaps off, full
      case 'pour':
        B({ freq: 620, len: 0.62, gain: 0.05 * near, type: 'bandpass', q: 1.4, swell: 0.06 });
        T(92, { len: 0.6, gain: 0.022 * near, type: 'sawtooth' });
        break; // petrol running, and the pump's motor
      case 'cough':
        for (const [at, g] of [
          [0, .3],
          [.24, .22],
          [.55, .15],
          [.95, .08],
        ])
          B({ at, freq: 130, len: 0.13, gain: g, type: 'lowpass' });
        break; // the engine catching, and dying
      case 'low':
        T(880, { len: 0.12, gain: 0.03, type: 'triangle' });
        T(880, { at: 0.2, len: 0.12, gain: 0.03, type: 'triangle' });
        break;
      case 'land':
        B({ freq: 300, len: 0.09, gain: 0.3, type: 'lowpass' });
        break;
      case 'thud':
        B({ freq: 160, len: 0.22, gain: 0.55, type: 'lowpass' });
        T(70, { len: 0.18, gain: 0.2, to: 45 });
        break;
      case 'plunge':
        B({ freq: 420, len: .5, gain: .5 * near, type: 'lowpass' });
        B({ at: .05, freq: 1500, len: .7, gain: .2 * near, type: 'bandpass', q: .6 });
        B({ at: .3, freq: 3000, len: .6, gain: .06 * near, type: 'highpass', swell: .1 });
        break; // somebody going into the sea
      case 'soaked':
        B({ freq: 700, len: .34, gain: .34 * Math.min(1, near), type: 'lowpass' });
        B({ at: .04, freq: 2600, len: .5, gain: .13 * Math.min(1, near), type: 'bandpass', q: .7 });
        break; // a sheet of water landing
      case 'jump':
        B({ freq: 900, len: 0.06, gain: 0.08, type: 'bandpass' });
        break;
      case 'busdoor':
        B({ freq: 3200, len: 0.55, gain: 0.07 * near, type: 'bandpass', q: .8, swell: 0.05 });
        B({ at: 0.62, freq: 240, len: 0.12, gain: 0.22 * near, type: 'lowpass' });
        break; // air, and the leaves folding home
      case 'busbell':
        for (const at of [0, 0.2]) T(1480, { at, len: 0.5, gain: 0.05, attack: 0.002 });
        break;
      case 'door':
        B({ freq: 220, len: 0.14, gain: 0.35, type: 'lowpass' });
        break;
      case 'chime':
        for (const [f, at] of [
          [hz(96), 0],
          [hz(91), 0.11],
        ])
          T(f, { at, len: 0.9, gain: 0.035, attack: 0.003 });
        break; /* the bell over a shop door */
      case 'curtain':
        B({ freq: 3400, len: 0.3, gain: 0.05 * near, type: 'bandpass', q: 1.2, swell: 0.09 });
        B({ freq: 5200, len: 0.2, gain: 0.02 * near, type: 'bandpass', q: 7, at: .03, swell: 0.04 });
        break; /* rings along a rail, and the cloth after them */
      case 'snip':
        for (let k = 0; k < 4; k++) B({ freq: 4200, len: 0.03, gain: 0.07, type: 'bandpass', q: 6, at: k * 0.16 });
        break;
      case 'till':
        T(hz(100), { len: 0.5, gain: 0.04, attack: 0.002 });
        B({ freq: 2500, len: 0.05, gain: 0.06, at: 0.02 });
        break;
      case 'coin':
        T(hz(88), { len: 0.12, gain: 0.05 });
        T(hz(93), { at: 0.07, len: 0.4, gain: 0.05 });
        break;
      case 'bell':
        for (const [r, g] of [
          [1, 0.12],
          [2.02, 0.06],
          [2.76, 0.05],
          [4.1, 0.02],
        ])
          T(220 * r, { len: 3.4, gain: g, attack: 0.004 });
        break;
      default:
    }
  }

  /** Called every frame: engine, sea, wind, footsteps and the band. */
  update(game, dt, playing, people) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const s = game.state,
      p = s.player,
      now = this.ctx.currentTime,
      set = (a, v, k = 0.15) => a.setTargetAtTime(v, now, k);
    const car = p.car && playing ? game.car(p.car) : null,
      v = car ? Math.abs(car.v) : 0,
      shore = Math.max(0, Math.min(1, (p.z - 120) / 150));
    // each kind's own engine (render/gearbox.js): the beat follows the revs, the gear changes come through, a wreck is silent; a bicycle has none, only its tyres
    const k = car ? kindOf(car) : null,
      pedal = PEDAL.has(k),
      box = this.gearbox,
      e = car && !pedal && box?.id === car.id ? engineOf(car) : null;
    if (e) {
      const beat = ((box.rpm / 60) * e.cyl) / 2,
        r = Math.min(1, box.rpm / e.red);
      set(this.engine.frequency, Math.max(18, beat), 0.04);
      set(this.lump.frequency, Math.max(9, beat / 2), 0.04);
      set(this.lumpGain.gain, e.lump * .55, .2);
      set(this.engineTone.frequency, e.tone * (.75 + .5 * box.load + .6 * r), 0.08);
      set(this.engineGain.gain, box.rpm > 50 ? (.04 + .035 * box.load + .05 * r) * (e.loud ?? 1) * (e.soft ?? 1) : 0, 0.08);
    } else set(this.engineGain.gain, 0);
    set(
      this.tyres.g.gain,
      v * (pedal ? 0.0012 : 0.0022) * (1 + .9 * Math.min(1, game.weather().wet ?? 0)),
    ); /* tyres hiss on a wet road */
    const indoors = p.room || p.home,
      out = indoors ? .22 : 1,
      busy = ['cafe', 'bar', 'diner', 'catch'].includes(p.room) ? 1 : indoors ? .35 : 0; // indoors the sea, wind and rain come through the walls, faint
    set(this.murmur.g.gain, busy * (.016 + .006 * Math.sin(now * .7)), .5);
    set(this.sea.g.gain, out * (0.05 + 0.17 * shore) * (0.75 + 0.25 * Math.sin(now * 0.55)), 0.4);
    set(this.wind.g.gain, out * (0.012 + 0.03 * (this.town.gust ?? 0.2)), 1.1);
    set(this.wind.f.frequency, 420 + 420 * (this.town.gust ?? 0.2), 1.1);
    const wet = game.weather().rain;
    set(this.rain.g.gain, out * wet * 0.045, 0.6);
    set(this.patter.g.gain, (indoors ? .6 : 1) * wet * 0.05, 0.6);
    this.town.update(game, dt, playing, this.voices.ear, people);
    const chased = playing && game.exposure().chased;
    this.mood += ((chased ? 1 : 0) - this.mood) * Math.min(1, dt * 2);
    const beat = 0.62 - 0.26 * this.mood;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.2) {
      if (!(this.town.on && this.town.on.room === p.room) || chased) this.band(this.next - now, this.beat, chased);
      this.beat++;
      this.next += beat;
    } /* the town's own music gives way to a tune in the room */
  }
  /** One beat of a small harbour waltz: bass on one, squeeze-box chords on two and three, a sparse tune. */
  band(at, n, chased) {
    const bar = Math.floor(n / 3),
      c = CHORDS[Math.floor(bar / 2) % 4],
      k = n % 3,
      bus = this.music;
    if (k === 0) this.tone(hz(c[0] - 12), { at, len: 1.1, gain: 0.2, type: 'triangle', bus });
    else
      for (const m of c.slice(1))
        for (const detune of [-1.6, 1.6])
          this.tone(hz(m) + detune, { at, len: 0.4, gain: 0.018, type: 'sawtooth', bus, attack: 0.05 });
    if (chased) this.tone(hz(c[0]), { at: at + 0.16, len: 0.14, gain: 0.12, type: 'square', bus });
    else if (bar % 8 > 1 && (n * 7 + bar * 3) % 5 < 2)
      this.tone(hz(TUNE[(n * 5 + bar) % TUNE.length]), { at: at + (n % 2) * 0.04, len: 1.5, gain: 0.07, bus, attack: 0.02 });
  }
}
