// All sound is made here, live, from oscillators and noise. There are no recordings and no borrowed music.
const CHORDS = [[50, 57, 60, 65], [46, 53, 58, 62], [53, 57, 60, 64], [48, 55, 58, 64]];   // Dm, Bb, F, C7 in slow waltz time
const TUNE = [69, 72, 74, 77, 76, 74, 72, 69, 70, 69, 65, 67];
const VOICE = { odile: 205, bram: 98, wick: 150, mercy: 188, osei: 112, vane: 176, pell: 124, crane: 104, dov: 92, sable: 214, juno: 232, nell: 196, tansy: 222, rook: 118, lark: 240, hesper: 170, ivo: 106, marlo: 130, w1: 190, w2: 110, w3: 182, w4: 96 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  constructor(options) { this.options = options; this.beat = 0; this.next = 0; this.mood = 0; }
  /** Browsers only allow sound after a click, so this is called from the first one. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C());
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -16; this.out.ratio.value = 5; this.out.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.out);
    this.music = c.createGain(); this.music.connect(this.master);
    this.fx = c.createGain(); this.fx.connect(this.master);
    const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.sea = this.loop('lowpass', 420, 0); this.wind = this.loop('bandpass', 700, 0); this.tyres = this.loop('bandpass', 1500, 0); this.rain = this.loop('highpass', 2600, 0); this.patter = this.loop('bandpass', 900, 0);
    this.engine = c.createOscillator(); this.engine.type = 'sawtooth'; this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 340;
    this.engine.connect(f).connect(this.engineGain).connect(this.fx); this.engine.start();
    this.volume();
  }
  loop(type, freq, gain) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = gain; s.connect(f).connect(g).connect(this.fx); s.start(0, Math.random());
    return { f, g };
  }
  volume() { if (!this.ctx) return; this.master.gain.value = this.options.volume; this.music.gain.value = this.options.music * 0.5; }
  hush(on) { if (this.ctx) this.fx.gain.setTargetAtTime(on ? 0.25 : 1, this.ctx.currentTime, 0.2); }

  tone(freq, { at = 0, len = 0.2, gain = 0.1, type = 'sine', to = null, bus = this.fx, attack = 0.01 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.05);
  }
  burst({ freq = 800, len = 0.1, gain = 0.1, type = 'bandpass', at = 0, q = 1 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.fx); s.start(t, Math.random()); s.stop(t + len);
  }

  play(name, near = 1) {
    if (!this.ctx) return;
    const T = (...a) => this.tone(...a), B = (o) => this.burst(o);
    switch (name) {
      case 'click': T(520, { len: 0.06, gain: 0.05, type: 'triangle' }); break;
      case 'open': T(330, { len: 0.12, gain: 0.05, type: 'triangle', to: 495 }); break;
      case 'close': T(495, { len: 0.12, gain: 0.05, type: 'triangle', to: 330 }); break;
      case 'step': B({ freq: 260 + Math.random() * 160, len: 0.05, gain: 0.1 }); break;
      case 'murmur': for (let i = 0; i < 5; i++) T(150 + Math.random() * 130, { at: i * 0.1 + Math.random() * 0.04, len: 0.11, gain: 0.035 * near, type: 'triangle' }); break;
      case 'good': [62, 65, 69].forEach((m, i) => T(hz(m + 12), { at: i * 0.08, len: 0.5, gain: 0.07, type: 'triangle' })); break;
      case 'bad': [57, 56, 50].forEach((m, i) => T(hz(m), { at: i * 0.1, len: 0.45, gain: 0.09, type: 'triangle' })); break;
      case 'clue': [62, 69, 74, 77].forEach((m, i) => T(hz(m + 12), { at: i * 0.13, len: 1.4, gain: 0.07 })); break;
      case 'seen': T(hz(81), { len: 0.16, gain: 0.06, type: 'triangle' }); T(hz(80), { at: 0.14, len: 0.3, gain: 0.06, type: 'triangle' }); break;
      case 'whistle': for (const at of [0, 0.34]) { T(2100, { at, len: 0.26, gain: 0.07, to: 2300 }); T(2160, { at, len: 0.26, gain: 0.05, to: 2240 }); } break;
      case 'crash': B({ freq: 500, len: 0.35, gain: 0.5, type: 'lowpass' }); T(90, { len: 0.2, gain: 0.25, to: 40 }); break;
      case 'door': B({ freq: 220, len: 0.14, gain: 0.35, type: 'lowpass' }); break;
      case 'coin': T(hz(88), { len: 0.12, gain: 0.05 }); T(hz(93), { at: 0.07, len: 0.4, gain: 0.05 }); break;
      case 'bell': for (const [r, g] of [[1, 0.12], [2.02, 0.06], [2.76, 0.05], [4.1, 0.02]]) T(220 * r, { len: 3.4, gain: g, attack: 0.004 }); break;
      case 'gull': { const p = 900 + Math.random() * 300; for (let i = 0; i < 3; i++) T(p, { at: i * 0.24, len: 0.2, gain: 0.018, to: p * 0.72, type: 'triangle' }); break; }
      default:
    }
  }

  /** Wordless speech. Everyone has their own pitch, pace and colour, and the tune follows the sentence: up for a question, down for a full stop. */
  voice(id, text, near = 1) {
    if (!this.ctx || near <= 0 || !/[a-z]/i.test(text)) return;
    const c = this.ctx, seed = [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7), base = VOICE[id] ?? 110 + (seed % 110), pace = 0.085 + (seed % 7) * 0.006;
    const beats = Math.min(16, Math.max(3, Math.round((text.match(/[aeiouyé]+/gi) ?? []).length * 0.8))), up = /\?\s*$/.test(text), loud = /!/.test(text) ? 1.5 : 1;
    const t0 = c.currentTime + 0.02, o = c.createOscillator(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), g = c.createGain(), end = t0 + beats * pace;
    o.type = 'sawtooth'; low.type = high.type = 'bandpass'; low.Q.value = 5; high.Q.value = 8; g.gain.setValueAtTime(0.0001, t0);
    for (let k = 0; k < beats; k++) {
      const t = t0 + k * pace, letter = (text.charCodeAt((k * 5) % text.length) + seed) % 5, f = k / beats;
      o.frequency.setTargetAtTime(base * (1 + 0.1 * Math.sin(k * 1.7 + seed) + (up ? 0.28 * f * f : -0.16 * f)), t, 0.025);
      low.frequency.setTargetAtTime([730, 530, 300, 570, 440][letter], t, 0.02); high.frequency.setTargetAtTime([1250, 1840, 2250, 900, 1100][letter], t, 0.02);
      g.gain.setTargetAtTime(0.5 * near * loud * (k % 4 === 3 ? 0.5 : 1), t, 0.012); g.gain.setTargetAtTime(0.05 * near, t + pace * 0.6, 0.015);
    }
    g.gain.setTargetAtTime(0.0001, end, 0.03); o.connect(low).connect(g); o.connect(high).connect(g); g.connect(this.fx); o.start(t0); o.stop(end + 0.3);
  }

  /** Called every frame: engine, sea, wind, footsteps and the band. */
  update(game, dt, playing) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const s = game.state, p = s.player, now = this.ctx.currentTime, set = (a, v, k = 0.15) => a.setTargetAtTime(v, now, k);
    const car = p.car && playing ? game.car(p.car) : null, v = car ? Math.abs(car.v) : 0, shore = Math.max(0, Math.min(1, (p.z - 120) / 150));
    set(this.engineGain.gain, car ? 0.05 + v * 0.0022 : 0); set(this.engine.frequency, 42 + v * 5.2 + (v % 7) * 2.4, 0.06); set(this.tyres.g.gain, v * 0.0022);
    set(this.sea.g.gain, (0.05 + 0.17 * shore) * (0.75 + 0.25 * Math.sin(now * 0.55)), 0.4); set(this.wind.g.gain, 0.012 + 0.008 * Math.sin(now * 0.21), 0.5);
    const wet = game.weather().rain; set(this.rain.g.gain, wet * 0.045, 0.6); set(this.patter.g.gain, wet * 0.05, 0.6);
    if (playing && !car) {
      this.pace = (this.pace ?? 0) + Math.hypot(p.vx, p.vz) * dt;
      if (this.pace > 1.35) { this.pace = 0; this.play('step'); }
      if (!game.isNight() && Math.random() < dt * 0.05 * (0.3 + shore)) this.play('gull');
    }
    const chased = playing && game.exposure().chased;
    this.mood += ((chased ? 1 : 0) - this.mood) * Math.min(1, dt * 2);
    const beat = 0.62 - 0.26 * this.mood;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.2) { this.band(this.next - now, this.beat++, chased); this.next += beat; }
  }
  /** One beat of a small harbour waltz: bass on one, squeeze-box chords on two and three, a sparse tune. */
  band(at, n, chased) {
    const bar = Math.floor(n / 3), c = CHORDS[Math.floor(bar / 2) % 4], k = n % 3, bus = this.music;
    if (k === 0) this.tone(hz(c[0] - 12), { at, len: 1.1, gain: 0.2, type: 'triangle', bus });
    else for (const m of c.slice(1)) for (const detune of [-1.6, 1.6]) this.tone(hz(m) + detune, { at, len: 0.4, gain: 0.018, type: 'sawtooth', bus, attack: 0.05 });
    if (chased) this.tone(hz(c[0]), { at: at + 0.16, len: 0.14, gain: 0.12, type: 'square', bus });
    else if (bar % 8 > 1 && (n * 7 + bar * 3) % 5 < 2) this.tone(hz(TUNE[(n * 5 + bar) % TUNE.length]), { at: at + (n % 2) * 0.04, len: 1.5, gain: 0.07, bus, attack: 0.02 });
  }
}
