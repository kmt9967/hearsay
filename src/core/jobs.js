// Work for hire. Offers are generated from who is around and what they think of you.
import { BY_ID, CAST } from './cast.js';
import { DOORS, PLACES, NODES, route } from './city.js';
import { dist } from './rng.js';
import { gossip, opinion, witness } from './mind.js';
import { remember } from './will.js';

const GOODS = ['a crate of lamp oil', 'six hot loaves', 'a box of valves', 'ship\'s papers', 'a parcel of linen', 'a sack of mussels', 'medicine', 'a wrapped clock'];
const LOST = ['a brass locket', 'a pair of spectacles', 'a child\'s kite', 'a fiddle bow', 'a set of keys'];

export class Jobs {
  constructor(game) { this.game = game; }
  get s() { return this.game.state; }

  refresh() {
    const s = this.s, rng = this.game.rng;
    const givers = rng.shuffle(CAST.filter((p) => !p.warden && opinion(s, p.id) > -25).map((p) => p.id));
    const kinds = ['parcel', 'fare', 'lost', rng.chance(0.5) ? 'letter' : 'round', this.game.isNight() || rng.chance(0.5) ? 'quiet' : 'parcel'];
    s.offers = kinds.map((kind, i) => this.make(kind, givers[i % Math.max(1, givers.length)] ?? 'odile')).filter(Boolean);
  }
  make(kind, giver) {
    const rng = this.game.rng, s = this.s, id = `j${s.nextJob++}`;
    const places = Object.keys(PLACES).filter((p) => !['home', 'warden', 'ferry'].includes(p));
    const p = BY_ID[giver];
    if (kind === 'quiet') {
      const from = rng.pick(['wreck', 'bar', 'works']), to = rng.pick(['garage', 'tailor', 'chapel', 'lantern']);
      return { id, kind, giver: 'rook', from, to, pay: 110 + 10 * rng.int(0, 6), limit: 110, title: 'A quiet crate', text: 'Rook has a crate that does not exist. Wardens who get close will notice it.' };
    }
    if (kind === 'lost') {
      const n = NODES[rng.int(0, NODES.length - 1)], what = rng.pick(LOST);
      return { id, kind, giver, spot: { x: n.x, z: n.z }, to: p.work, pay: 25, limit: 170, what, title: `Find ${what}`, text: `${p.name} lost ${what}. Bring it back and people will hear of it.` };
    }
    if (kind === 'letter') {
      const who = rng.pick(CAST.filter((q) => !q.warden && q.id !== giver).map((q) => q.id));
      return { id, kind, giver, from: p.work, who, pay: 35, limit: 130, what: 'a sealed letter', title: `A letter for ${BY_ID[who].name}`, text: `${p.name} wants it put into ${BY_ID[who].name}'s own hand, wherever they are. Both will think better of you.` };
    }
    if (kind === 'round') {
      const stops = rng.shuffle(places.filter((q) => q !== p.work)).slice(0, 4);
      return { id, kind, giver, from: p.work, stops, to: stops[3], pay: 70, limit: 150, what: 'the morning round', title: `${p.name}'s round`, text: `Four doors in one go: ${stops.map((q) => PLACES[q].name).join(', ')}. A van helps.` };
    }
    const from = p.work, to = rng.pick(places.filter((q) => q !== from && dist(DOORS[q], DOORS[from]) > 70));
    const far = dist(DOORS[from], DOORS[to]);
    if (kind === 'fare') return { id, kind, giver, from, to, pay: Math.round(30 + far / 4), limit: Math.round(50 + far / 3), title: `A ride for ${p.name}`, text: `Drive ${p.name} to ${PLACES[to].name}. People talk in cars.` };
    const what = rng.pick(GOODS);
    return { id, kind, giver, from, to, pay: Math.round(25 + far / 5), limit: Math.round(45 + far / 3), what, title: `Deliver ${what}`, text: `From ${PLACES[from].name} to ${PLACES[to].name}.` };
  }
  accept(id) {
    const s = this.s, job = s.offers.find((j) => j.id === id);
    if (!job || s.job) return false;
    s.offers = s.offers.filter((j) => j !== job);
    s.job = { ...job, stage: 'pickup', left: null };
    this.game.emit('job', { job: s.job });
    return true;
  }
  /** Where the current job sends you next. */
  target() {
    const j = this.s.job; if (!j) return null;
    if (j.stage === 'pickup') return j.kind === 'lost' ? j.spot : j.kind === 'fare' ? this.s.npcs[j.giver] : DOORS[j.from];
    if (j.kind === 'letter') return this.s.npcs[j.who];
    return DOORS[j.kind === 'round' ? j.stops[0] : j.to];
  }
  update(dt) {
    const s = this.s, j = s.job, you = s.player; if (!j) return;
    if (j.left !== null) { j.left -= dt; if (j.left <= 0) return this.fail('Too late.'); }
    const at = this.target(), d = dist(you, at);
    if (j.stage === 'pickup') {
      if (j.kind === 'fare') {
        const n = s.npcs[j.giver];
        if (you.car && d < 6 && Math.abs(this.game.car(you.car).v) < 1.5) { n.riding = you.car; n.inside = false; n.path = null; n.goal = null; this.go(j); }
      } else if (d < 2.6) { you.cargo = { what: j.what ?? 'the crate', hot: j.kind === 'quiet' }; this.go(j); }
    } else if (d < (you.car ? 6 : 2.6) && (!you.car || Math.abs(this.game.car(you.car).v) < 2)) {
      if (j.kind === 'round' && j.stops.length > 1) { j.stops.shift(); this.game.emit('stop', { left: j.stops.length }); } else this.done(j);
    }
  }
  go(j) { j.stage = 'deliver'; j.left = j.limit; this.game.emit('jobstage', { job: j }); }
  done(j) {
    const s = this.s; s.job = null; s.player.cargo = null;
    s.money += j.pay; s.stats.jobs++;
    if (j.kind === 'fare') this.dropOff(j);
    if (j.kind !== 'quiet') {
      const kind = j.kind === 'lost' ? 'kindness' : 'delivery';
      const { fact } = witness(this.game, kind, s.player);
      s.minds[j.giver].beliefs[fact.id] ??= { kind, sev: kind === 'kindness' ? 2 : 1, good: true, conf: 1, t: s.t, src: 'saw', hops: 0, who: 'player', coat: null, paint: null };
    }
    s.minds[j.giver].favour += j.kind === 'lost' ? 22 : 9;
    remember(s, j.giver, { lost: 'found', fare: 'ride', letter: 'letter' }[j.kind] ?? 'job');
    if (j.kind === 'letter') { s.minds[j.who].favour += 8; gossip(this.game, j.giver, j.who); if (!s.met.includes(j.who)) s.met.push(j.who); }
    if (!s.met.includes(j.giver)) s.met.push(j.giver);
    this.game.emit('jobdone', { job: j });
    if (!s.offers.length) this.refresh();
  }
  dropOff(j) {
    const s = this.s, n = s.npcs[j.giver]; if (!n.riding) return;
    n.riding = null; n.x = DOORS[j.to].x; n.z = DOORS[j.to].z; n.path = null; n.goal = null;
  }
  fail(why) {
    const s = this.s, j = s.job; if (!j) return;
    if (j.kind === 'fare' && j.stage === 'deliver') this.dropOff({ ...j, to: closestDoor(s.player) });
    s.job = null; s.player.cargo = null; s.minds[j.giver].favour -= 6; if (j.stage === 'deliver') remember(s, j.giver, 'late');
    this.game.emit('jobfail', { job: j, why });
  }
}
export function closestDoor(p) { return Object.keys(DOORS).sort((a, b) => dist(DOORS[a], p) - dist(DOORS[b], p))[0]; }
