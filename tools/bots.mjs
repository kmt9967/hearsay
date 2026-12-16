// Scripted players. Each plays whole games without a screen, so balance and dead ends show up in numbers.
import { NIGHT, STEP_AT, lanternNight } from '../src/core/night.js';
import { Game, HEARING } from '../src/core/game.js';
import { BY_ID, JURORS, SUSPECTS } from '../src/core/cast.js';
import { DOORS, route } from '../src/core/city.js';
import { dist } from '../src/core/rng.js';
import { lowTide } from '../src/core/case.js';
import { options, choose } from '../src/core/talk.js';
import { verdictOf, opinion } from '../src/core/mind.js';
import { chased } from '../src/core/law.js';
import { canSpeak, wordTargets } from '../src/core/will.js';

const DT = 1 / 15;
export class Bot {
  constructor(seed, style) { this.g = new Game(seed); this.style = style; this.path = null; this.goal = null; this.stuck = 0; this.maxStuck = 0; }
  get s() { return this.g.state; }
  wait(sec) { for (let t = 0; t < sec && !this.s.ended; t += DT) this.g.update(DT, {}); }
  /** Walk to a point that may move. Stops after `limit` seconds or when `until` says so. */
  go(target, near = 1.5, limit = 160, until = () => false) {
    let t = 0, plan = 0, last = { ...this.s.player }, idle = 0, path = null;
    while (t < limit && !this.s.ended) {
      const to = typeof target === 'function' ? target() : target, p = this.s.player;
      if (!to) return false;
      if (dist(p, to) < near || until()) return true;
      if (!path || plan <= 0) { path = dist(p, to) < 8 ? [to] : route(p, to); plan = 4; }
      while (path.length > 1 && dist(p, path[0]) < 1.2) path.shift();
      const q = path[0], d = dist(p, q) || 1, side = idle > 1 ? Math.sin(t * 2) * 1.5 : 0;
      this.g.update(DT, { x: (q.x - p.x) / d - side * (q.z - p.z) / d, z: (q.z - p.z) / d + side * (q.x - p.x) / d, run: true });
      t += DT; plan -= DT;
      if (dist(p, last) < 0.02) { idle += DT; this.maxStuck = Math.max(this.maxStuck, idle); } else idle = 0;
      last = { x: p.x, z: p.z };
    }
    return false;
  }
  talk(id, pick) {
    if (!this.go(() => (this.s.npcs[id].inside ? null : this.s.npcs[id]), 2.2, 90)) return false;
    if (!this.g.act(`talk:${id}`)) return false;
    for (let i = 0; i < 8; i++) { const o = options(this.g, id).filter((q) => !q.off); const c = pick(o); if (!c) break; choose(this.g, id, c); this.wait(1.5); }
    this.g.talkingTo = null; return true;
  }
  job() {
    const j = this.s.offers.find((q) => q.kind !== 'fare' && q.kind !== 'quiet'); if (!j) { this.g.jobs.refresh(); return; }
    this.g.jobs.accept(j.id);
    while (this.s.job?.id === j.id && !this.s.ended) if (!this.go(() => this.g.jobs.target(), 2, 400, () => this.s.job?.id !== j.id) && this.s.job?.id === j.id) { this.g.jobs.fail('gave up'); } else this.wait(DT);   // let time pass, also when already at the door
  }
  /** One decision of a player who wants to win the trial. Returns false when there is nothing useful to do. */
  detect() {
    const s = this.s, h = this.g.hour(), has = (c) => s.clues.includes(c);
    // The speaker spends Lantern Night in the gardens: shows proof to whoever is near, then takes the step.
    if ((this.style === 'speaker' || this.style === 'both') && lanternNight(h, this.g.day()) && h >= 18 && !s.night?.spoke) {
      if (h >= 20.9 && this.go(STEP_AT, 2) && (this.g.act('speak:proof') || this.g.act('speak:plea'))) return true;
      const near = JURORS.find((j) => j !== s.culprit && !s.npcs[j].inside && dist(s.npcs[j], STEP_AT) < 14 && s.clues.some((c) => !s.minds[j].shown.includes(c)));
      if (near) this.talk(near, (o) => o.find((q) => /^(show|alibi|heard):/.test(q.id))?.id); else if (dist(s.player, STEP_AT) > 3) this.go(STEP_AT, 2); else this.wait(1);
      return true;
    }
    if (!has('salvage') && lowTide(h)) { if (this.go({ x: DOORS.wreck.x, z: DOORS.wreck.z }, 3)) while (!has('salvage') && this.g.act('salvage')) this.wait(2); return true; }
    if (!has('tail') && h >= 18.6 && h < 21) {
      const id = SUSPECTS.filter((q) => !s.tailed.includes(q) && !s.npcs[q].inside).sort((a, b) => dist(s.npcs[a], s.player) - dist(s.npcs[b], s.player))[0];
      if (id) { const n0 = s.tailed.length; for (let i = 0; i < 200 && s.tailed.length === n0 && this.g.hour() < 21.2 && !s.ended; i++) { if (dist(s.player, s.npcs[id]) > 16) this.go(() => s.npcs[id], 14.5, 4); else this.wait(0.5); } return true; }
    }
    if (!has('ledger') && (h >= 21 || h < 4)) { if (this.go(DOORS.customs, 2)) this.g.act('ledger'); return true; }
    if (!has('witness') && !s.npcs.ivo.inside && this.ivoHour !== Math.floor(s.t / 100)) {
      this.ivoHour = Math.floor(s.t / 100);
      this.talk('ivo', (o) => (o.find((q) => q.id === 'ivo') ?? o.find((q) => q.id === 'gift') ?? o.find((q) => q.id === 'drink'))?.id); return true;
    }
    const open = (j) => s.clues.filter((c) => !s.minds[j].shown.includes(c)).length;
    // The press bot knows the trick: show the reporter your proof first, and let the morning paper do the talking.
    const worth = (j) => open(j) * (j === 'juno' ? 4 : 1);
    const todo = (this.style === 'press' || this.style === 'both' ? ['juno', ...JURORS] : JURORS).filter((j) => !s.npcs[j].inside && j !== s.culprit && open(j)).sort((a, b) => dist(s.npcs[a], s.player) / worth(a) - dist(s.npcs[b], s.player) / worth(b))[0];
    if (todo) { this.talk(todo, (o) => {
      const proof = o.find((q) => /^(show|alibi|heard):|^pay$/.test(q.id)); if (proof) return proof.id;
      if (o.some((q) => q.id === 'word')) return `word:${wordTargets(s, todo).sort((a, b) => s.minds[b].guilt.player - s.minds[a].guilt.player)[0]}`;
      return o.find((q) => q.id === 'gift' || q.id === 'drink')?.id;
    }); return true; }
    const friend = h > 7 && h < 19 && Object.keys(s.minds).find((f) => canSpeak(s, f) && !s.npcs[f].inside && !s.errands[f] && s.flags[`word${f}`] !== this.g.day() && wordTargets(s, f).some((j) => s.minds[j].guilt.player >= 0.34));
    if (friend) {
      const worst = wordTargets(s, friend).sort((a, b) => s.minds[b].guilt.player - s.minds[a].guilt.player)[0];
      this.talk(friend, (o) => (o.some((q) => q.id === 'word') ? `word:${worst}` : null)); s.flags[`word${friend}`] ??= this.g.day(); return true;
    }
    if (h >= 22 || h < 4) { if (this.go(DOORS.home, 2)) this.g.act('sleep:4'); return true; }
    if (s.money < 120 && h < 14) { this.job(); return true; }
    return false;
  }
  play() {
    const s = () => this.s, h = () => this.g.hour();
    let guard = 0;
    while (!s().ended && guard++ < 3000) {
      if (this.style === 'idle') { this.wait(30); continue; }
      if (this.style === 'worker') { this.job(); continue; }
      const t0 = s().t, busy = this.detect();
      if (!busy) this.wait(4); else if (s().t - t0 < 0.5) this.wait(1);
    }
    const e = s().ended ?? { how: 'stuck' };
    return { how: e.how, clues: s().clues.length, clear: e.votes?.filter((v) => v.clears).length ?? 0, money: s().money, jobs: s().stats.jobs, arrests: s().stats.arrests, stuck: this.maxStuck, named: e.named, culprit: s().culprit, t: s().t };
  }
}
if (process.argv[1]?.endsWith('bots.mjs')) {
  const n = +(process.argv[2] ?? 10);
  for (const style of ['idle', 'worker', 'detective', 'press', 'speaker', 'both']) {
    const t0 = performance.now(), runs = [];
    for (let seed = 1; seed <= n; seed++) runs.push(new Bot(seed * 7919, style).play());
    const mean = (k) => (runs.reduce((a, r) => a + r[k], 0) / n).toFixed(2), count = {};
    for (const r of runs) count[r.how] = (count[r.how] ?? 0) + 1;
    console.log(style.padEnd(10), JSON.stringify(count), `clues ${mean('clues')} jurors ${mean('clear')}/7 money ${mean('money')} jobs ${mean('jobs')} arrests ${mean('arrests')} longest stuck ${Math.max(...runs.map((r) => r.stuck)).toFixed(1)}s  ${((performance.now() - t0) / n / 1000).toFixed(1)}s/game`);
  }
}
