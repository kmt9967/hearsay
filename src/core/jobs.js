// Work for hire. Offers are generated from who is around and what they think of you.
import { BY_ID, CAST } from './cast.js';
import { BUILDINGS, DOORS, PLACES, called, NODES, route } from './city.js';
import { dist } from './rng.js';
import { isTwo } from './ride.js';
import { gossip, opinion, witness } from './mind.js';
import { remember } from './will.js';
import { sideWork } from './outings.js';

const GOODS = [
  'a crate of lamp oil',
  'six hot loaves',
  'a box of valves',
  "ship's papers",
  'a parcel of linen',
  'a sack of mussels',
  'medicine',
  'a wrapped clock',
];
const LOST = ['a brass locket', 'a pair of spectacles', "a child's kite", 'a fiddle bow', 'a set of keys'];

export class Jobs {
  constructor(game) {
    this.game = game;
  }
  get s() {
    return this.game.state;
  }

  refresh() {
    const s = this.s,
      rng = this.game.rng;
    const givers = rng.shuffle(CAST.filter((p) => !p.warden && opinion(s, p.id) > -25).map((p) => p.id));
    const kinds = [
      'parcel',
      'fare',
      'lost',
      rng.chance(0.5) ? 'letter' : 'round',
      this.game.isNight() || rng.chance(0.5) ? 'quiet' : 'parcel',
    ];
    s.offers = kinds.map((kind, i) => this.make(kind, givers[i % Math.max(1, givers.length)] ?? 'odile')).filter(Boolean);
    s.offers.push(sideWork(s)); // something from the east side's counters (outings.js)
    if (!this.game.isNight() && opinion(s, 'bram') > -25) s.offers.push(this.motor()); // by day, Bram may have a mended car to go back uptown
  }
  /** Return a mended car from Bram's garage to a house uptown. Its own dice, so the story's are not touched. */
  motor() {
    const s = this.s,
      id = `j${s.nextJob++}`,
      k = (s.seed * 31 + s.nextJob * 17) % 997,
      homes = BUILDINGS.filter((b) => b.kind === 'detached'),
      h = homes[k % homes.length],
      n = h.front === 'n';
    const spot = { x: (h.drive.x0 + h.drive.x1) / 2, z: n ? h.yard.z0 + 2.6 : h.yard.z1 - 2.6 },
      kind = ['sedan', 'wagon', 'hatch', 'scout'][k % 4];
    return {
      id,
      kind: 'motor',
      giver: 'bram',
      from: 'garage',
      spot,
      car: `m${id}`,
      model: kind,
      paint: ['white', 'teal', 'cream', 'plum'][(k >> 2) % 4],
      num: h.num,
      pay: 45,
      limit: 160,
      title: `Return a mended car to number ${h.num}`,
      text: `Bram has mended a ${kind === 'scout' ? '4×4' : kind} for the people at number ${h.num}, uptown. Drive it into their drive. Every new dent comes out of your pay.`,
    };
  }
  make(kind, giver) {
    const rng = this.game.rng,
      s = this.s,
      id = `j${s.nextJob++}`;
    const places = Object.keys(PLACES).filter((p) => !['home', 'warden', 'ferry'].includes(p));
    const p = BY_ID[giver];
    if (kind === 'quiet') {
      const from = rng.pick(['wreck', 'bar', 'works']),
        to = rng.pick(['garage', 'tailor', 'chapel', 'lantern']);
      return {
        id,
        kind,
        giver: 'rook',
        from,
        to,
        pay: 110 + 10 * rng.int(0, 6),
        limit: 110,
        title: 'A quiet crate',
        text: 'Rook has a crate that does not exist. Wardens who get close will notice it.',
      };
    }
    if (kind === 'lost') {
      const n = NODES[rng.int(0, NODES.length - 1)],
        what = rng.pick(LOST);
      return {
        id,
        kind,
        giver,
        spot: { x: n.x, z: n.z },
        to: p.work,
        pay: 25,
        limit: 170,
        what,
        title: `Find ${what}`,
        text: `${p.name} lost ${what}. Bring it back and people will hear of it.`,
      };
    }
    if (kind === 'letter') {
      const who = rng.pick(CAST.filter((q) => !q.warden && q.id !== giver).map((q) => q.id));
      return {
        id,
        kind,
        giver,
        from: p.work,
        who,
        pay: 35,
        limit: 130,
        what: 'a sealed letter',
        title: `A letter for ${BY_ID[who].name}`,
        text: `${p.name} wants it put into ${BY_ID[who].name}'s own hand, wherever they are. Both will think better of you.`,
      };
    }
    if (kind === 'round') {
      const stops = rng.shuffle(places.filter((q) => q !== p.work)).slice(0, 4);
      return {
        id,
        kind,
        giver,
        from: p.work,
        stops,
        to: stops[3],
        pay: 70,
        limit: 150,
        what: 'the morning round',
        title: `${p.name}'s round`,
        text: `Four doors in one go: ${stops.map((q) => called(q)).join(', ')}. A van helps.`,
      };
    }
    const from = p.work,
      to = rng.pick(places.filter((q) => q !== from && dist(DOORS[q], DOORS[from]) > 70));
    const far = dist(DOORS[from], DOORS[to]);
    if (kind === 'fare')
      return {
        id,
        kind,
        giver,
        from,
        to,
        pay: Math.round(30 + far / 4),
        limit: Math.round(50 + far / 3),
        title: `A ride for ${p.name}`,
        text: `Drive ${p.name} to ${called(to)}. People talk in cars.`,
      };
    const what = rng.pick(GOODS);
    return {
      id,
      kind,
      giver,
      from,
      to,
      pay: Math.round(25 + far / 5),
      limit: Math.round(45 + far / 3),
      what,
      title: `Deliver ${what}`,
      text: `From ${called(from)} to ${called(to)}.`,
    };
  }
  accept(id) {
    const s = this.s,
      job = s.offers.find((j) => j.id === id);
    if (!job || s.job) return false;
    s.offers = s.offers.filter((j) => j !== job);
    s.job = { ...job, stage: 'pickup', left: null };
    if (job.kind === 'motor') {
      const d = DOORS.garage;
      s.cars.push({
        id: job.car,
        kind: job.model,
        x: d.x + 7,
        z: d.z + 3.4,
        a: Math.PI / 2,
        v: 0,
        u: 0,
        paint: job.paint,
        owner: null,
        damage: 0,
        dents: [0, 0, 0, 0],
        job: job.id,
      });
    } // parked by the workshop, keys in
    if (job.kind === 'cab') {
      const all = s.walkers.filter((q) => !q.local),
        w = all[all.length - 1 - (job.guest % 8)];
      s.job.walker = w.id;
      Object.assign(w, {
        x: job.start.x,
        z: job.start.z,
        a: 0,
        inside: false,
        hired: true,
        ride: null,
        trip: null,
        path: null,
        goal: null,
        sit: null,
        chat: 0,
        stare: 0,
        flee: 0,
        down: 0,
      });
    } // a passer-by is the guest, waiting at the door
    this.game.emit('job', { job: s.job });
    return true;
  }
  /** Where the current job sends you next. */
  target() {
    const j = this.s.job;
    if (!j) return null;
    if (j.kind === 'motor') return j.stage === 'pickup' ? (this.game.car(j.car) ?? DOORS.garage) : j.spot;
    if (j.side) return j.stage === 'pickup' ? j.start : j.stops ? j.stops[0] : j.spot;
    if (j.stage === 'pickup') return j.kind === 'lost' ? j.spot : j.kind === 'fare' ? this.s.npcs[j.giver] : DOORS[j.from];
    if (j.kind === 'letter') return this.s.npcs[j.who];
    return DOORS[j.kind === 'round' ? j.stops[0] : j.to];
  }
  update(dt) {
    const s = this.s,
      j = s.job,
      you = s.player;
    if (!j) return;
    if (j.left !== null) {
      j.left -= dt;
      if (j.left <= 0) return this.fail('Too late.');
    }
    const at = this.target(),
      d = dist(you, at);
    if (j.kind === 'motor') {
      const c = this.game.car(j.car);
      if (!c) return this.fail('The car is gone.');
      if (j.stage === 'pickup') {
        if (you.car === j.car) {
          j.dents = c.damage ?? 0;
          this.go(j);
        }
      } else if (you.car === j.car && dist(c, j.spot) < 4.5 && Math.abs(c.v) < 1.5) this.done(j);
      return;
    }
    if (j.kind === 'cab') {
      // the guest gets in where the car stops for them, and out again at the other end
      const c = you.car && this.game.car(you.car),
        w = s.walkers.find((q) => q.id === j.walker);
      if (!w) return this.fail('The guest has gone.');
      if (j.stage === 'pickup' ? w.down > 0 : false) return this.fail('The guest has had an accident.');
      if (!c || Math.abs(c.v) > 1.5 || d > 8 || isTwo(c)) return;
      if (j.stage === 'pickup') {
        w.inside = true;
        w.cab = c.id;
        j.dents = c.damage ?? 0;
        j.cab = c.id;
        this.go(j);
      } /* `cab`: the drawing walks them to the passenger's door and in */ else {
        if (j.cab === c.id) j.harm = Math.max(0, (c.damage ?? 0) - j.dents);
        this.done(j);
      }
      return;
    }
    if (j.stage === 'pickup') {
      if (j.kind === 'fare') {
        const n = s.npcs[j.giver];
        if (you.car && d < 6 && Math.abs(this.game.car(you.car).v) < 1.5) {
          n.riding = you.car;
          n.inside = false;
          n.path = null;
          n.goal = null;
          this.go(j);
        }
      } else if (d < 2.6) {
        you.cargo = { what: j.what ?? 'the crate', hot: j.kind === 'quiet' };
        this.go(j);
      }
    } else if (d < (you.car ? 6 : 2.6) && (!you.car || Math.abs(this.game.car(you.car).v) < 2)) {
      if (j.stops && j.stops.length > 1) {
        j.stops.shift();
        this.game.emit('stop', { left: j.stops.length });
      } else this.done(j);
    }
  }
  go(j) {
    j.stage = 'deliver';
    j.left = j.limit;
    this.game.emit('jobstage', { job: j });
  }
  done(j) {
    const s = this.s;
    s.job = null;
    s.player.cargo = null;
    if (j.kind === 'motor') {
      // handed over: dents cost you, and the car stays in its drive
      const c = this.game.car(j.car),
        harm = Math.max(0, (c.damage ?? 0) - (j.dents ?? 0));
      j.pay = Math.max(8, Math.round(j.pay - harm * .8));
      j.harm = Math.round(harm);
      Object.assign(c, { v: 0, u: 0, owner: 'stranger', job: null });
      const p = s.player;
      p.car = null;
      p.x = c.x + Math.cos(c.a) * 1.6;
      p.z = c.z - Math.sin(c.a) * 1.6;
      p.vx = p.vz = 0;
    }
    if (j.side) {
      // the people of the counters: paid, tipped, and counted as custom; nobody's opinion in the story moves
      const quick = j.tip ? Math.round(j.tip * Math.max(0, Math.min(1, (j.left / j.limit) * 1.6)) * (j.harm > 1 ? 0 : 1)) : 0;
      j.tipped = quick;
      s.money += j.pay + quick;
      s.stats.jobs++;
      (s.custom ??= {})[j.hand] = (s.custom[j.hand] ?? 0) + 1;
      this.letOut(j);
      this.game.emit('jobdone', { job: j });
      if (!s.offers.some((q) => q.kind !== 'motor' && !q.side)) this.refresh();
      return;
    }
    s.money += j.pay;
    s.stats.jobs++;
    if (j.kind === 'fare') this.dropOff(j);
    if (j.kind !== 'quiet') {
      const kind = j.kind === 'lost' ? 'kindness' : 'delivery';
      const { fact } = witness(this.game, kind, s.player);
      s.minds[j.giver].beliefs[fact.id] ??= {
        kind,
        sev: kind === 'kindness' ? 2 : 1,
        good: true,
        conf: 1,
        t: s.t,
        src: 'saw',
        hops: 0,
        who: 'player',
        coat: null,
        paint: null,
      };
    }
    s.minds[j.giver].favour += j.kind === 'lost' ? 22 : 9;
    remember(s, j.giver, { lost: 'found', fare: 'ride', letter: 'letter' }[j.kind] ?? 'job');
    if (j.kind === 'letter') {
      s.minds[j.who].favour += 8;
      gossip(this.game, j.giver, j.who);
      if (!s.met.includes(j.who)) s.met.push(j.who);
    }
    if (!s.met.includes(j.giver)) s.met.push(j.giver);
    this.game.emit('jobdone', { job: j });
    if (!s.offers.some((q) => q.kind !== 'motor' && !q.side)) this.refresh(); // the ordinary work is all taken: new offers (Bram's car alone does not keep the board from filling)
  }
  /** The guest of a cab job is an ordinary passer-by again, where the car is. */
  letOut(j) {
    if (j.kind !== 'cab') return;
    const w = this.s.walkers.find((q) => q.id === j.walker),
      you = this.s.player;
    if (!w) return;
    w.hired = false;
    w.goal = null;
    w.path = null;
    w.cab = null;
    if (w.inside) {
      const at =
        j.stage === 'deliver' && dist(you, j.spot) < 12
          ? j.spot
          : { x: you.x + Math.cos(you.a) * 2, z: you.z - Math.sin(you.a) * 2 };
      w.inside = false;
      w.x = at.x;
      w.z = at.z;
      w.stay = 6;
    }
  }
  dropOff(j) {
    const s = this.s,
      n = s.npcs[j.giver];
    if (!n.riding) return;
    n.riding = null;
    n.x = DOORS[j.to].x;
    n.z = DOORS[j.to].z;
    n.path = null;
    n.goal = null;
  }
  fail(why) {
    const s = this.s,
      j = s.job;
    if (!j) return;
    if (j.kind === 'fare' && j.stage === 'deliver') this.dropOff({ ...j, to: closestDoor(s.player) });
    if (j.kind === 'motor') {
      const c = this.game.car(j.car);
      if (c) Object.assign(c, { owner: 'bram', job: null });
    } // not delivered: it is still Bram's
    if (j.side) {
      this.letOut(j);
      s.job = null;
      s.player.cargo = null;
      this.game.emit('jobfail', { job: j, why });
      return;
    }
    s.job = null;
    s.player.cargo = null;
    s.minds[j.giver].favour -= 6;
    if (j.stage === 'deliver') remember(s, j.giver, 'late');
    this.game.emit('jobfail', { job: j, why });
  }
}
export function closestDoor(p) {
  return Object.keys(DOORS).sort((a, b) => dist(DOORS[a], p) - dist(DOORS[b], p))[0];
}
