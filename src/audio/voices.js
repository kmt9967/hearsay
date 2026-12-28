// People's voices. Each person has two files: what they say unasked, fetched from afar, and their answers, fetched when you come close. Nobody waits.
// A director decides who may speak: a conversation comes first, then people calling to you, then talk you overhear.
import { BY_ID } from '../core/cast.js';
import { sees } from '../core/city.js';
import { keyOf, manner, pieces, spoken } from '../core/speech.js';

const REACH = 30,
  TALK = 3,
  CALL = 2,
  NOTICE = 1,
  CHAT = 0,
  WOMEN = /^(odile|mercy|vane|sable|juno|nell|tansy|hesper|w1|w3|teller|s2)$/;
export const RANK = { TALK, CALL, NOTICE, CHAT };
const FROM = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const guess = (text) => .35 + text.length / 16; // seconds, until the real length is known

export class Voices {
  constructor(sound, options) {
    this.sound = sound;
    this.options = options;
    this.packs = new Map();
    this.live = [];
    this.heard = new Map();
    this.sounds = new Map();
    this.ear = { x: 0, y: 1.6, z: 0 };
    this.late = 0;
    this.stats = { said: 0, missing: 0, skipped: 0, waits: [] };
  }

  // ---- Recordings ----
  /** Fetches somebody's recordings once. (Not called .bin: download managers such as IDM take those away from the page.) */
  want(id) {
    let p = this.packs.get(id);
    if (p) return p.ready;
    p = { lines: null };
    this.packs.set(id, p);
    p.ready = fetch(`assets/voices/${id}.vox`)
      .then((r) => {
        if (!r.ok) throw new Error(`${id}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => {
        const n = new DataView(b).getUint32(0, true);
        p.lines = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
        p.at = 4 + n;
        p.data = b;
        return p;
      })
      .catch((e) => {
        console.warn('No voice for', id, e.message);
        p.failed = true;
        return null;
      });
    return p.ready;
  }
  /** The second file: their answers. Fetched when you are close enough to ask. */
  more(id) {
    const p = this.packs.get(id);
    if (!p) return this.want(id).then((q) => q && this.more(id));
    return (p.rest ??= p.ready
      .then(
        (q) =>
          q &&
          (Object.values(q.lines).some((l) => l[5])
            ? fetch(`assets/voices/${id}.more.vox`)
                .then((r) => {
                  if (!r.ok) throw new Error(`${id}: ${r.status}`);
                  return r.arrayBuffer();
                })
                .then((b) => {
                  q.late = b;
                  return q;
                })
            : q),
      )
      .catch((e) => {
        console.warn('No answers for', id, e.message);
        p.rest = null;
        return null;
      }));
  }
  async clip(id, key) {
    const k = `${id}|${key}`,
      p = this.packs.get(id),
      l = p?.lines?.[key];
    if (!l || (l[5] && !p.late)) return null;
    let c = this.sounds.get(k);
    if (!c) {
      c = this.sound.ctx.decodeAudioData(l[5] ? p.late.slice(l[0], l[0] + l[1]) : p.data.slice(p.at + l[0], p.at + l[0] + l[1]));
      this.sounds.set(k, c);
      if (this.sounds.size > 80) this.sounds.delete(this.sounds.keys().next().value);
    } else {
      this.sounds.delete(k);
      this.sounds.set(k, c);
    }
    const mouth = [];
    let t = 0;
    for (let i = 0; i < l[3].length; i += 2) {
      t += FROM.indexOf(l[3][i]) / 50;
      mouth.push([t, +l[3][i + 1]]);
    }
    return { buffer: await c, mouth, feel: l[2] };
  }
  /** How long this will take to say. */
  length(id, text) {
    const line = manner(id, spoken(text)),
      p = this.packs.get(id);
    if (!p?.lines) return guess(line);
    return pieces(line, (k) => k in p.lines).reduce((s, q) => s + (q.key ? p.lines[q.key][4] / 100 : guess(q.text)) + .12, 0);
  }

  // ---- Speaking ----
  /** Says it, if the director agrees. `at` gives where the voice comes from; without it the voice is right here. Returns a speech or null; `done` settles when it is over. */
  say(id, text, { at = null, rank = CHAT, after = null, gain = 1 } = {}) {
    if (typeof text !== 'string') {
      console.error(`nothing for ${id} to say: ${new Error().stack}`);
      return null;
    } /* a gap in the words is a fault to be found (the checks fail on it), not a reason to stop the street */
    const line = manner(id, spoken(text));
    if (!/[a-z]/i.test(line)) return null;
    const mine = this.live.find((s) => s.id === id),
      now = performance.now();
    if (mine && mine !== after) {
      if (mine.rank > rank) return this.refuse();
      this.stop(mine);
    }
    if (rank < TALK) {
      const d = at ? this.far(at()) : 0,
        others = this.live.filter((s) => s !== after),
        top = Math.max(-1, ...others.map((s) => s.rank));
      if (d > REACH) return this.refuse();
      if (top === TALK && rank < CALL) return this.refuse();
      if (rank === CHAT && (others.length > 1 || now - (this.heard.get(keyOf(line)) ?? -1e9) < 75000)) return this.refuse();
      if (others.length > 2) {
        const low = others.reduce((a, b) => (b.rank < a.rank ? b : a));
        if (low.rank >= rank) return this.refuse();
        this.stop(low);
      }
    } else for (const s of [...this.live]) if (s !== after && s.rank < CALL) this.stop(s);
    this.heard.set(keyOf(line), now);
    if (this.heard.size > 200) this.heard.delete(this.heard.keys().next().value);
    const speech = {
      id,
      turn: this.stats.said + this.live.length,
      line,
      rank,
      at,
      gain,
      mouths: [],
      nodes: [],
      start: Infinity,
      end: Infinity,
      asked: now,
      feel: 'plain',
    };
    speech.done = new Promise((r) => {
      speech.finish = r;
    });
    this.live.push(speech);
    this.begin(speech, after).catch((e) => {
      console.warn(e);
      this.over(speech);
    });
    return speech;
  }
  refuse() {
    this.stats.skipped++;
    return null;
  }
  async begin(s, after) {
    if (after) await after.done;
    if (s.stopped) return;
    const { ctx } = this.sound,
      t0 = performance.now();
    if (ctx && ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1200))]);
    const quiet = !ctx || ctx.state !== 'running' || !this.options.volume || !this.options.dialogue;
    if (s.stopped) return;
    if (quiet) return this.mime(s, this.length(s.id, s.line));
    const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, s.rank === TALK ? 5000 : 1500, null))]),
      pack = await soon(this.want(s.id));
    if (s.stopped) return;
    if (!pack) return this.lend(s);
    const bits = pieces(s.line, (k) => k in pack.lines);
    if (bits.some((b) => pack.lines[b.key]?.[5]) && !pack.late) {
      await soon(this.more(s.id));
      if (s.stopped) return;
      if (!pack.late) return this.lend(s);
    }
    const clips = await Promise.all(bits.map((b) => (b.key ? this.clip(s.id, b.key) : null)));
    if (s.stopped) return;
    const lost = bits.filter((b) => !b.key);
    if (lost.length) {
      this.stats.missing += lost.length;
      console.warn(
        'Not recorded:',
        s.id,
        lost.map((b) => b.text),
      );
      if (lost.length === bits.length) return this.lend(s);
    }
    this.stats.said++;
    this.stats.waits.push(performance.now() - t0);
    if (this.stats.waits.length > 200) this.stats.waits.shift();
    const out = this.path(s);
    let t = ctx.currentTime + .03;
    s.start = t;
    s.feel = clips.find(Boolean).feel;
    clips.forEach((c, i) => {
      if (!c) return;
      const n = ctx.createBufferSource();
      n.buffer = c.buffer;
      n.connect(out);
      n.start(t);
      s.nodes.push(n);
      s.mouths.push({ t, end: t + c.buffer.duration, list: c.mouth, feel: c.feel });
      t += c.buffer.duration + (/:$/.test(bits[i].text) ? .03 : .1);
    });
    s.end = t;
    s.timer = setTimeout(() => this.over(s), (t - ctx.currentTime) * 1000 + 60);
  }
  /** Speaker, wall, direction and distance, then the room. */
  path(s) {
    const { ctx, voice, hall } = this.sound,
      g = (s.out = ctx.createGain());
    g.gain.value = s.gain;
    if (!s.at) {
      g.connect(voice);
      return g;
    }
    const f = (s.wall = ctx.createBiquadFilter()),
      p = (s.pan = ctx.createPanner());
    f.type = 'lowpass';
    f.frequency.value = 16000;
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = s.rank === TALK ? 3.4 : 2.6;
    p.rolloffFactor = s.rank === CALL ? 1 : 1.35;
    p.maxDistance = 60;
    g.connect(f).connect(p).connect(voice);
    const r = (s.echo = ctx.createGain());
    r.gain.value = .1;
    f.connect(r).connect(hall);
    this.move(s, true);
    return g;
  }
  move(s, now) {
    const a = s.at?.();
    if (!a || !s.pan) return;
    const c = this.sound.ctx,
      d = this.far(a),
      k = now ? .001 : .06,
      set = (p, v) => p.setTargetAtTime(v, c.currentTime, k);
    set(s.pan.positionX, a.x);
    set(s.pan.positionY, a.y ?? 1.6);
    set(s.pan.positionZ, a.z);
    const behind = s.rank < TALK && d > 3 && !sees(a, this.ear);
    set(s.wall.frequency, behind ? 750 : Math.max(3500, 16000 - d * 400));
    set(s.echo.gain, (behind ? .05 : .1) / Math.max(1, d / 8));
    if (d > REACH + 6 && s.rank < TALK) this.stop(s);
  }
  far(a) {
    return Math.hypot(a.x - this.ear.x, a.z - this.ear.z);
  }
  /** No sound to play: the mouth still moves for as long as the line would take. */
  mime(s, sec) {
    const t = performance.now() / 1000;
    s.mime = [t, t + sec];
    s.timer = setTimeout(() => this.over(s), sec * 1000);
  }
  /** Recordings could not be had: the browser's own voice reads the line, if it has one. */
  lend(s) {
    this.mime(s, guess(s.line));
    const S = globalThis.speechSynthesis;
    if (!S?.getVoices || s.rank < CALL) return;
    const list = S.getVoices().filter((v) => v.lang.startsWith('en') && v.localService);
    if (!list.length) return;
    const her = WOMEN.test(s.id),
      fit = list.filter((v) => /female|zira|hazel|susan|samantha|karen|moira|aria|jenny/i.test(v.name) === her),
      pool = fit.length ? fit : list,
      u = new SpeechSynthesisUtterance(s.line);
    u.voice = pool[[...s.id].reduce((n, c) => n + c.charCodeAt(0), 0) % pool.length];
    u.volume = this.options.volume * this.options.dialogue;
    clearTimeout(s.timer);
    u.onend = u.onerror = () => this.over(s);
    s.lent = true;
    S.speak(u);
    s.timer = setTimeout(() => this.over(s), guess(s.line) * 2500);
  }
  over(s) {
    if (s.stopped) return;
    s.stopped = true;
    clearTimeout(s.timer);
    const i = this.live.indexOf(s);
    if (i >= 0) this.live.splice(i, 1);
    s.finish(true);
    setTimeout(() => {
      for (const n of [s.out, s.wall, s.pan, s.echo]) n?.disconnect();
    }, 400);
  }
  stop(s) {
    if (!s || s.stopped) return;
    const c = this.sound.ctx;
    if (s.out) {
      s.out.gain.setTargetAtTime(0, c.currentTime, .035);
      for (const n of s.nodes)
        try {
          n.stop(c.currentTime + .25);
        } catch {
          /* not started yet */
        }
    }
    if (s.lent) speechSynthesis.cancel();
    this.over(s);
  }
  quiet(rank = TALK) {
    for (const s of [...this.live]) if (s.rank <= rank) this.stop(s);
  }
  saying(id) {
    return this.live.find((s) => s.id === id && (s.mime || this.sound.ctx?.currentTime >= s.start));
  }

  /** The shape of somebody's mouth now: { shape, feel, turn }, or null when they are silent. 0 closed, 1 open, 2 wide, 3 round, 4 half open, 5 teeth on lip, 6 tongue up, 7 hiss. */
  mouth(id) {
    const s = this.saying(id);
    if (!s) return null;
    if (s.mime) {
      const t = performance.now() / 1000,
        k = Math.floor(t * 8.5 + id.length);
      return { shape: [1, 6, 2, 0, 4, 3, 7, 1, 5, 2][(k * 7) % 10], feel: s.feel, turn: s.turn };
    }
    const t = this.sound.ctx.currentTime - (this.sound.ctx.outputLatency || 0) + .02,
      m = s.mouths.find((q) => t < q.end);
    if (!m || t < m.t) return { shape: 0, feel: s.feel, turn: s.turn };
    const u = t - m.t;
    let lo = 0;
    while (lo + 1 < m.list.length && m.list[lo + 1][0] <= u) lo++;
    return { shape: m.list[lo][1], feel: m.feel, turn: s.turn + s.mouths.indexOf(m) };
  }

  /** Every frame: ears where the camera is, voices where the people are, and the recordings of whoever is near. */
  update(camera, game, dt, playing) {
    const c = this.sound.ctx,
      e = camera.matrixWorld.elements,
      L = c?.listener;
    this.ear = { x: e[12], y: e[13], z: e[14] };
    if (L?.positionX) {
      const set = (p, v) => p.setTargetAtTime(v, c.currentTime, .03);
      set(L.positionX, e[12]);
      set(L.positionY, e[13]);
      set(L.positionZ, e[14]);
      set(L.forwardX, -e[8]);
      set(L.forwardY, -e[9]);
      set(L.forwardZ, -e[10]);
      set(L.upX, e[4]);
      set(L.upY, e[5]);
      set(L.upZ, e[6]);
    } else if (L?.setPosition) {
      L.setPosition(e[12], e[13], e[14]);
      L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    }
    for (const s of [...this.live]) this.move(s);
    const top = Math.max(-1, ...this.live.filter((s) => s.start !== Infinity).map((s) => s.rank)),
      to = top === TALK ? 0 : top === CALL ? .45 : 1;
    if (c && to !== this.sound.duck) {
      this.sound.duck = to;
      this.sound.mix(to < 1 ? .12 : .5);
    } // the rest of the town steps back while someone speaks to you
    if ((this.late -= dt) < 0 && playing) {
      this.late = .7;
      const near = Object.keys(BY_ID)
        .map((id) => [id, this.far(game.state.npcs[id])])
        .filter((q) => q[1] < 45 && !this.packs.has(q[0]))
        .sort((a, b) => a[1] - b[1])[0];
      const close = Object.keys(BY_ID).find((id) => {
        const p = this.packs.get(id);
        return p?.lines && !p.rest && this.far(game.state.npcs[id]) < 13;
      });
      if (close) this.more(close);
      else if (near) this.want(near[0]);
      else if (!this.packs.has('s1')) this.want('s1');
      else if (!this.packs.has('s2')) this.want('s2');
    }
  }
}
