// What the street says by itself: a word as you pass, shopkeepers, wardens on your heels. Words and voices only; the town's minds are in core.
import { BY_ID, CAST } from '../core/cast.js';
import { sees } from '../core/city.js';
import { dist } from '../core/rng.js';
import { tone } from '../core/talk.js';
import { paperCry } from '../core/speech.js';
import { MORE } from '../core/greets.js';
import { CHASE, DAY, fits, OWN, STRANGERS } from '../core/words.js';
import { DOORS } from '../core/city.js';
import { TALKS } from '../core/scenes.js';
import { brolly } from '../core/walkers.js';
import { streetTalks } from '../core/street.js';
import { atTable } from '../core/calls.js';
import { RANK } from './voices.js';

const WHICH = { cold: 0, plain: 1, warm: 2 },
  SHOPS = ['odile', 'pell', 'nell', 'tansy', 'marlo'];
export class Chatter {
  constructor(app) {
    this.app = app;
    this.reset();
  }
  reset() {
    this.wait = 6;
    this.shop = 10;
    this.yell = 0;
    this.greeted = new Map();
    this.turn = Math.floor(Math.random() * 6);
    this.talk = 5;
    this.part();
    this.told ??= new Map();
  }
  /** The two who were talking turn back to what they were doing. */
  part() {
    this.scene = null;
    this.app.view?.people?.facing.clear();
    if (this.app.view?.people) this.app.view.people.street = null;
  }
  /** People standing in the street together, near enough to overhear: what is going round town first, else this and that. */
  group() {
    const { game } = this.app,
      s = game.state,
      you = s.player;
    let best = null;
    if (you.home) {
      const two = atTable(s, you.home);
      return two && Math.abs((you.lv ?? 0) - (two.w.lv ?? 0)) < 1.5
        ? { w: two.w, mate: two.host, all: [two.w, two.host], house: you.home }
        : null;
    } /* two friends at a table, and you in the house */
    if (you.ride?.phase === 'on') {
      /* on the bus: two who are riding with you, sitting near each other */
      const on = s.walkers.filter((w) => w.ride?.bus === you.ride.bus && w.ride.phase === 'on' && w.ride.to !== null);
      for (const w of on) {
        const mate = on.find((o) => o.voice !== w.voice && dist(o, w) < 4.5);
        if (mate) return { w, mate, all: [w, mate], bus: you.ride.bus };
      }
      return null;
    }
    for (const w of s.walkers ?? []) {
      if (!(w.chat > 6) || !w.with || w.inside || w.down > 0 || w.flee > 0 || w.sit) continue;
      const d = dist(w, you);
      if (d > 12 || d < 1 || (best && d > best.d) || !sees(w, you)) continue;
      const mates = s.walkers.filter(
          (o) => o !== w && !o.inside && o.chat > 6 && !(o.down > 0) && !(o.flee > 0) && dist(o, w) < 2.6,
        ),
        mate = mates.find((o) => o.voice !== w.voice);
      if (mate) best = { d, w, mate, all: [w, ...mates] };
    }
    return best;
  }
  async overhear({ w, mate, all, house, bus }, talk) {
    const { hud, view, sound } = this.app,
      scene = (this.scene = {});
    this.told.set(talk.lines[0], performance.now());
    const S = (view.people.street = { all: new Set(all.map((o) => o.id)), says: null, known: talk.on === 'known' });
    await Promise.all([w, mate].map((o) => Promise.race([sound.voices.more(o.voice), new Promise((r) => setTimeout(r, 4000))])));
    for (const [i, text] of talk.lines.entries()) {
      const who = i % 2 ? mate : w;
      if (
        this.scene !== scene ||
        this.app.now !== 'play' ||
        (house
          ? this.app.game.state.player.home !== house || !atTable(this.app.game.state, house)
          : bus
            ? this.app.game.state.player.ride?.bus !== bus || [w, mate].some((n) => n.ride?.bus !== bus || n.ride.phase !== 'on')
            : [w, mate].some((n) => n.inside || n.down > 0 || n.flee > 0 || !(n.chat > 0))) ||
        dist(w, mate) > (bus ? 6 : 4)
      )
        break;
      const speech = hud.stranger(who, text, talk.on === 'known' ? 'bad' : talk.on === 'liked' ? 'good' : '');
      if (!speech) break;
      S.says = who.id;
      await speech.done;
      S.says = null;
      await new Promise((r) => setTimeout(r, 220 + ((text.length * 37) % 330)));
    }
    if (this.scene === scene) {
      this.part();
      this.talk = 5 + Math.random() * 7;
    }
  }
  /** Two neighbours standing near you have a short talk. Each line waits for the one before; if they walk apart or you step in, it ends. */
  async chat([a, b, ...lines]) {
    const { game, hud, view, sound } = this.app,
      s = game.state,
      scene = (this.scene = {});
    this.told.set(lines[0], performance.now());
    view.people.facing.set(a, b).set(b, a);
    sound.voices.want(a);
    sound.voices.want(b);
    await new Promise((r) => setTimeout(r, 500));
    for (const [i, text] of lines.entries()) {
      const who = i % 2 ? b : a,
        A = s.npcs[a],
        B = s.npcs[b];
      if (
        this.scene !== scene ||
        this.app.now !== 'play' ||
        [A, B].some((n) => n.inside || n.riding || n.chase > 0 || n.alarm > 0 || n.down > 0) ||
        dist(A, B) > 7.5
      )
        break;
      const speech = hud.say(who, text, '', 2, RANK.CHAT);
      if (!speech) break;
      await speech.done;
      await new Promise((r) => setTimeout(r, 260 + ((text.length * 37) % 380)));
    }
    if (this.scene === scene) {
      this.part();
      this.talk = 6 + Math.random() * 8;
    }
  }
  update(dt) {
    const { game, hud, sound } = this.app,
      s = game.state,
      you = s.player,
      t = performance.now() / 1000;
    this.wait -= dt;
    this.shop -= dt;
    this.yell -= dt;
    if ((this.tick = (this.tick ?? 0) - dt) > 0) return;
    this.tick = .25;
    const free = (id) => {
        const n = s.npcs[id];
        return !n.inside && !n.riding && !(n.down > 0) && !sound.voices.saying(id) && !hud.bubbles.has(id);
      },
      busy = sound.voices.live.length > 0;
    const after = Object.keys(CHASE).filter((id) => s.npcs[id].chase > 0 && dist(s.npcs[id], you) < 26);
    if (after.length && this.yell < 0 && free(after[0])) {
      this.yell = 5 + Math.random() * 3;
      return hud.say(after[0], CHASE[after[0]][1 + (this.turn++ % 2)], 'bad', 2.6, RANK.CALL);
    }
    const held = s.traffic.find((c) => {
      const x = you.x - c.x,
        z = you.z - c.z,
        f = x * Math.sin(c.a) + z * Math.cos(c.a);
      return c.v < .5 && f > 0 && f < 8.5 && Math.abs(x * Math.cos(c.a) - z * Math.sin(c.a)) < 2.4;
    }); // you are in a driver's way
    if (held && !after.length && (this.horn = (this.horn ?? 1.2) - .25) < 0) {
      this.horn = 6;
      sound.town.horn(held.x, held.z);
      const who = s.traffic.indexOf(held) % 2 ? 's1' : 's2';
      setTimeout(
        () =>
          sound.voices.say(who, STRANGERS[who][this.turn++ % 3], {
            at: () => ({ x: held.x, y: 1.3, z: held.z }),
            rank: RANK.CALL,
          }),
        700,
      );
      return;
    }
    if (!held) this.horn = 1.2;
    this.talk -= .25;
    if (!busy && !this.scene && this.talk < 0 && !you.car && (!you.hidden || you.ride?.phase === 'on')) {
      const can = TALKS.filter(([a, b]) => {
        const A = s.npcs[a],
          B = s.npcs[b];
        return free(a) && free(b) && !A.moving && !B.moving && dist(A, B) < 6 && dist(A, you) < 17 && sees(A, you);
      }).sort((x, y) => (this.told.get(x[2]) ?? 0) - (this.told.get(y[2]) ?? 0))[0];
      if (can && performance.now() - (this.told.get(can[2]) ?? -1e9) > 400000) return void this.chat(can);
      const g = this.group();
      if (g) {
        const { news, any } = streetTalks(s, game.look(), game.hour()),
          old = (q) => performance.now() - (this.told.get(q.lines[0]) ?? -1e9),
          pick =
            news.filter((q) => old(q) > 240000)[0] ??
            any.filter((q) => old(q) > 400000).sort((x, y) => old(y) - old(x) || Math.random() - .5)[0];
        if (pick) return void this.overhear(g, pick);
      }
      this.talk = 1;
    }
    const hour = game.hour(),
      stand = DOORS.press;
    if (
      !busy &&
      s.papers?.length &&
      hour > 8.1 &&
      hour < 11 &&
      dist(stand, you) < 34 &&
      (this.cry = (this.cry ?? 3) - .25) < 0
    ) {
      this.cry = 16 + Math.random() * 10;
      return void sound.voices.say('crier', paperCry(s.papers[0].top), { at: () => ({ ...stand, y: 1.6 }), rank: RANK.NOTICE });
    }
    if (busy || this.scene || after.length || you.car || you.hidden) return;
    const rain = game.weather().rain ?? 0;
    if (rain < .3) this.dry = true; /* the start of a shower: somebody near you without an umbrella has a word to say about it */
    if (rain > .45 && this.dry) {
      const w = s.walkers?.find(
        (q, k) =>
          !q.inside && !q.drive && !(q.down > 0) && !(q.flee > 0) && !brolly(k, game.day()) && dist(q, you) < 14 && sees(q, you),
      );
      if (w) {
        this.dry = false;
        return void sound.voices.say(w.voice, DAY.rain[this.turn++ % 2], {
          at: () => ({ x: w.x, y: 1.5, z: w.z }),
          rank: RANK.CHAT,
        });
      }
    }
    if (this.wait < 0)
      for (const p of CAST) {
        const n = s.npcs[p.id],
          d = dist(n, you);
        if (
          d > 4.2 ||
          d < .6 ||
          n.chat > 0 ||
          n.alarm > 0 ||
          !free(p.id) ||
          t - (this.greeted.get(p.id) ?? -1e9) < 110 ||
          !sees(n, you)
        )
          continue;
        this.greeted.set(p.id, t);
        this.wait = 9 + Math.random() * 6;
        if (tone(s, p.id) === 'warm' && !n.moving) this.app.view.people.wave = { id: p.id, until: performance.now() / 1000 + 2 };
        const hail = OWN[p.id].hail[WHICH[tone(s, p.id)]];
        return hud.say(
          p.id,
          fits(hail, hour) ? hail : MORE[p.id][1],
          { cold: 'bad', warm: 'good' }[tone(s, p.id)] ?? '',
          2.4,
          RANK.NOTICE,
        );
      }
    const h = game.hour();
    if (this.shop < 0 && h > 8 && h < 18) {
      this.shop = 14 + Math.random() * 14;
      const who = SHOPS.filter(
        (id) =>
          free(id) &&
          s.npcs[id].chat <= 0 &&
          dist(s.npcs[id], you) < 22 &&
          s.npcs[id].goal &&
          [BY_ID[id].work, '@'].some((q) => String(s.npcs[id].goal).startsWith(q)),
      )[0];
      if (who) hud.say(who, OWN[who].shop[this.turn++ % 3], '', 2.4, RANK.CHAT);
    }
  }
}
