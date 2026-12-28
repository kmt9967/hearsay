// Friends who call at each other's houses. Some evenings somebody who lives near one of the houses of homes.js walks round after
// work, knocks, and is let in; the two sit across the table from each other for an hour or two, and then the friend goes home.
// It is not only company: whatever either of them saw that day is told to the other, a little weaker, and may be told on in the
// street the day after. Somebody you have wronged in their own home warns their friends about you. If you were asked in, or are
// standing about in the kitchen, you hear it. And once you have a house of your own, they call on you: when you are in of an
// evening somebody who lives near may knock. Let them in, sit down with them, and they tell you what is said about you; and a
// neighbour who has sat at your table looks the other way once. Everything here is decided without the story's dice.
import { along, BY_NUM, crossWith, gateOf, gossip, inHouse, inside, residentOf, settle, wayIn, yours } from './living.js';
import { LIST, LOW } from './homes.js';
import { dice } from './roads.js';
import { driverOf } from './commute.js';
import { CREW } from './crew.js';

const FROM = 17.4,
  LAST = 21,
  LATE = 22.2,
  EVERY = 1.5,
  FAR = 50,
  CHANCE = .16,
  FADE = .85,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Whose friends they are: the three who live nearest, whose voice is not the same as theirs. */
const pals = new Map();
export function friendsOf(s, h) {
  if (pals.has(h.id)) return pals.get(h.id);
  const host = residentOf(s, h);
  const list = s.walkers
    .slice(0, 40)
    .filter((w) => w !== host && !w.local && w.run == null && !CREW[w.id] && !driverOf(w.id) && w.voice !== host?.voice)
    .sort((a, b) => dist(a.home, h.door) - dist(b.home, h.door))
    .slice(0, 3)
    .map((w) => w.id);
  pals.set(h.id, list);
  return list;
}
/** Who calls where this evening: house number to passer-by. Nobody calls at two houses, or goes out when they expect somebody. */
export function tonight(s, day) {
  const out = {},
    busy = new Set();
  for (const h of LIST) {
    if (h.who === undefined || dice(h.id, day, 103) > .7) continue;
    const host = `b${h.who}`;
    if (busy.has(host)) continue;
    const list = friendsOf(s, h).filter((id) => !busy.has(id)),
      who = list[Math.floor(dice(h.id, day, 107) * list.length)];
    if (who) {
      out[h.id] = who;
      busy.add(who);
      busy.add(host);
    }
  }
  return out;
}
/** In the afternoon it is settled who goes where; after that `calling` (the friend) and `expects` (the host) say so to walkers.js. */
function arrange(game) {
  const s = game.state,
    day = game.day(),
    hour = game.hour();
  if (hour < FROM || hour > LAST || s.called === day) return;
  s.called = day;
  for (const [id, who] of Object.entries(tonight(s, day))) {
    const w = s.walkers.find((q) => q.id === who),
      host = residentOf(s, BY_NUM[id]);
    if (!w || !host || w.calling) continue;
    w.calling = { house: +id, day };
    host.expects = day;
  }
}
/** What the friend wants, while the call is on: to be at that gate. Null when it is not, or not any more. */
export function toCall(w, hour, day, game) {
  const c = w.calling;
  if (!c) return null;
  if (c.day !== day || c.done || hour > LATE || (hour > LAST && !w.at?.visit)) {
    w.calling = null;
    return null;
  }
  const h = BY_NUM[c.house];
  if (c.you && !yours(game.state, c.house)) {
    w.calling = null;
    return null;
  }
  return { to: gateOf(h), key: 'call', exact: true };
}
/** On the way to you, and you indoors where you cannot see them hurry: past this distance they cross the town by the hour (walkers.js). */
export const brisk = (w, you) => w.calling?.you && !!you.home && dist(w, you) > FAR;
/** From the gate up to the door. */
export function callAt(w) {
  const h = BY_NUM[w.calling.house];
  w.inside = false;
  w.sit = null;
  w.stay = 0;
  w.at = {
    visit: h.id,
    ...(w.calling.you ? { you: true } : {}),
    phase: 'up',
    path: [
      { x: h.path.x, z: h.path.z },
      { x: h.step.x, z: h.step.z },
      { x: h.door.x, z: h.door.z + h.door.out * .62 },
    ],
    spot: null,
    t: 0,
  };
}
/** Knocked over, startled or shoved on the garden path: on their own feet in the street again. */
export function callOff(s, w) {
  const host = residentOf(s, BY_NUM[w.at.visit]);
  if (host?.at?.guest?.who === w.id) host.at.guest = null;
  w.at = null;
  w.lv = 0;
  w.h = 0;
  w.path = null;
}

/** One step of the friend at the house, from the gate and back to it. True while it lasts. */
export function visitor(game, w, dt) {
  const s = game.state,
    A = w.at,
    h = BY_NUM[A.visit],
    host = residentOf(s, h),
    in_ = { ...inside(h), lv: LOW },
    home = inHouse(host) && !(host.at.spot === 'sleep') ? host.at : null,
    mine = home?.guest?.who === w.id ? home.guest : null,
    facing = Math.atan2(h.door.x - w.x, h.door.z - w.z),
    you = s.player,
    here = A.you && you.home === h.id;
  A.t += dt;
  if (here) A.seen = s.t;
  const away = () => {
    A.phase = 'back';
    A.path = [{ x: h.step.x, z: h.step.z }, { x: h.path.x, z: h.path.z }, gateOf(h)];
    if (w.calling) w.calling.done = true;
  };
  if (A.phase === 'up') {
    if (along(game, w, A, h, dt)) {
      A.phase = 'knock';
      A.t = 0;
      game.emit('callknock', { id: w.id, house: h.id, x: w.x, z: w.z, ...(A.you ? { you: true } : {}) });
    }
    return true;
  }
  if (A.phase === 'knock' && A.you) {
    /* at your door: they knock three times over, and wait for you to say */
    w.a = facing;
    if (A.ok) {
      A.wait = (A.wait ?? 0) + dt;
      if (A.wait > 1) {
        A.phase = 'in';
        A.path = [{ ...in_ }];
      }
      return true;
    }
    if (A.no || A.t > (here ? 27 : 9)) {
      if (here) says(game, w, 'turned');
      away();
      return true;
    }
    if (here && A.t - (A.rap ?? 0) > 9) {
      A.rap = A.t;
      game.emit('callknock', { id: w.id, house: h.id, x: w.x, z: w.z, you: true });
    }
    return true;
  }
  if (A.phase === 'knock') {
    w.a = facing;
    if (home && !home.guest) home.guest = { who: w.id, up: false };
    else if (!mine && A.t > 7) {
      away();
      return true;
    } /* nobody in: they wait a little, and go */
    if (mine && host.at.spot === 'greet' && !host.at.path?.length && !host.at.up) {
      A.wait = (A.wait ?? 0) + dt;
      if (A.wait > 1.6 && !mine.up) {
        mine.up = true;
        game.emit('calledin', { id: w.id, host: host.id, house: h.id });
      }
      if (A.wait > 1.6 + 1.5) {
        A.phase = 'in';
        A.path = [{ ...in_ }];
      }
    } else if (mine?.up) {
      A.wait = (A.wait ?? 0) + dt;
      if (A.wait > 1.6 + 1.5) {
        A.phase = 'in';
        A.path = [{ ...in_ }];
      }
    } /* the host at the door, a word, and then ahead of them to the table */
    if (A.t > 40) {
      if (mine) home.guest = null;
      away();
    }
    return true;
  }
  if (A.phase === 'in') {
    if (along(game, w, A, h, dt)) {
      A.phase = 'home';
      A.spot = 'guest';
      A.sat = false;
      A.k = 0;
      A.path = wayIn(h, w, h.spots.guest) ?? [{ x: h.spots.guest.x, z: h.spots.guest.z }];
      {
        const r = dice(+w.id.slice(1), game.day(), 109);
        A.until = s.t + (A.you ? 34 + r * 20 : Math.min(30 + r * 24, Math.max(12, (21.3 + r * .9 - game.hour()) * game.HOUR)));
      }
      w.inside = true;
    }
    return true;
  }
  if (A.phase === 'home') {
    w.inside = true;
    const sp = h.spots.guest;
    if (!A.sat) {
      if (along(game, w, A, h, dt)) {
        A.sat = true;
        A.from = { x: w.x, z: w.z, a: w.a };
        A.k = 0;
        w.lv = sp.lv;
      }
      return true;
    }
    if (
      s.t < A.until &&
      (mine || (A.you && s.t - (A.seen ?? -99) < 8)) &&
      game.hour() < (A.you ? 23.6 : LATE) &&
      game.hour() > 12
    ) {
      if (A.you && A.k >= 1) sitting(game, w, h, dt);
      if (A.k < 1) {
        A.k = Math.min(1, A.k + dt / .8);
        settle(w, A.from, sp, A.k);
      }
      return true;
    }
    if (here && !A.bye) {
      A.bye = true;
      says(game, w, 'leave');
    }
    A.k = Math.max(0, A.k - dt / .8);
    settle(w, A.from, sp, A.k);
    if (A.k > 0) return true;
    A.sat = false;
    A.phase = 'go';
    A.path = wayIn(h, w, in_) ?? [{ ...in_ }];
    if (mine) home.guest = null;
    game.emit('calledout', { id: w.id, house: h.id });
    return true;
  }
  if (A.phase === 'go') {
    if (along(game, w, A, h, dt)) {
      w.inside = false;
      away();
    }
    return true;
  }
  if (along(game, w, A, h, dt)) {
    w.at = null;
    w.calling = null;
    Object.assign(w, { lv: 0, h: 0, goal: null, path: null, stay: 0, inside: false });
    return false;
  }
  return true;
}

/** Both sat at the table: company you could listen to. */
export const atTable = (s, id) => {
  const h = BY_NUM[id],
    host = h && residentOf(s, h),
    g = host?.at?.guest,
    w = g && s.walkers.find((q) => q.id === g.who);
  return w?.at?.sat && w.at.k >= 1 && host.at.spot === 'talk' && host.at.sat ? { host, w } : null;
};
/** Who else is under this roof: the friend, from the door in. */
export const guestIn = (s, h) => {
  if (h?.sale) return callerOf(s, h.id);
  const g = h && residentOf(s, h)?.at?.guest,
    w = g && s.walkers.find((q) => q.id === g.who);
  return w?.at?.visit === h.id ? w : null;
};

const says = (game, w, say) => game.emit('home', { id: w.id, voice: w.voice, say, house: w.at?.visit });
/** Whoever is calling on you at house `id`: at the door, at the table, or on their way out. */
export const callerOf = (s, id) => s.walkers?.find((w) => w.at?.you && w.at.visit === id && w.at.phase !== 'back') ?? null;
/** Your neighbours: the twelve who live nearest, and have no work that keeps them. */
const around = (s, h) =>
  s.walkers
    .slice(0, 40)
    .filter((w) => !w.local && w.run == null && !CREW[w.id] && !driverOf(w.id))
    .sort((a, b) => dist(a.home, h.door) - dist(b.home, h.door))
    .slice(0, 12);
/** An evening you are in, at a house of yours: one of the neighbours sets out, if there is one near enough to be there in time. Till somebody has been, every evening; after that, three in five. */
function visitYou(game) {
  const s = game.state,
    p = s.player,
    day = game.day(),
    hour = game.hour(),
    h = p.home && yours(s, p.home) ? BY_NUM[p.home] : null;
  if (!h || s.visited === day || hour < FROM || hour > 20 || s.ended) return;
  const met = (s.homes.met ??= {});
  if (Object.keys(met).length && dice(h.id, day, 127) > .6) {
    s.visited = day;
    return;
  }
  const G = gateOf(h),
    w = around(s, h)
      .filter(
        (q) =>
          !q.calling &&
          q.expects !== day &&
          !q.at?.visit &&
          !q.drive &&
          !q.ride &&
          !q.hired &&
          !q.cab &&
          !(q.down > 0) &&
          !crossWith(s, q) &&
          hour + (Math.min(dist(q, G), FAR) / 24 + Math.max(0, dist(q, G) - FAR) / 70) * 1.15 < LAST,
      )
      .sort(
        (a, b) => dist(a, G) - dist(b, G) - (met[a.id] ? 40 : 0) + (met[b.id] ? 40 : 0),
      )[0]; /* somebody who has been before, if it is not much further */
  if (w) {
    s.visited = day;
    w.calling = { house: h.id, day, you: true };
    w.stay = Math.min(w.stay ?? 0, 2);
  }
}
/** At your table: once you have sat down with them they tell you how you stand in the town, and after a while they are a friend. */
function sitting(game, w, h, dt) {
  const s = game.state,
    A = w.at;
  if (!(s.player.sitting?.table && s.player.home === h.id)) return;
  A.with = (A.with ?? 0) + dt;
  if (A.with < 14) A.until = Math.max(A.until, s.t + 3); /* they do not get up the moment you sit down */
  if (A.with > 2.5 && !A.told) {
    A.told = true;
    tellYou(game, w);
  }
  if (A.with > 12 && !A.fond) {
    A.fond = true;
    w.fond = s.t;
    w.bumps = 0;
    game.emit('fond', { id: w.id });
  }
}
function tellYou(game, w) {
  const g = gossip(game.state);
  says(game, w, !g ? 'quiet' : g.good ? 'good' : 'bad');
  if (g) game.emit('housetalk', { ...g });
}
/** What you can do about a caller, from inside your house. */
export function callerActions(game, h) {
  const s = game.state,
    p = s.player,
    w = callerOf(s, h.id),
    A = w?.at,
    out = [];
  if (!w || (p.lv ?? 0) > 2.15) return out;
  if (A.phase === 'knock' && !A.ok && !A.no) {
    const near = dist(p, inside(h)) < 3;
    out.push(
      { id: 'home:letin', label: near ? 'Let them in' : 'Call to them to come in' },
      { id: 'home:notnow', label: 'Not tonight' },
    );
  }
  if (A.phase === 'home' && !p.sitting && dist(p, h.spots.talk) < 1.7)
    out.push({ id: 'home:join', label: 'Sit down with your neighbour' });
  if (A.sat && p.sitting?.table && A.told) out.push({ id: 'home:news', label: 'Ask what people are saying' });
  return out;
}
export function callerDo(game, h, what) {
  const s = game.state,
    p = s.player,
    w = callerOf(s, h.id),
    A = w?.at;
  if (!w) return;
  if (what === 'letin' && A.phase === 'knock') {
    A.ok = true;
    A.wait = 0;
    says(game, w, 'call');
    game.emit('calledin', { id: w.id, host: 'player', house: h.id });
    const met = (s.homes.met ??= {});
    if (!met[w.id]) {
      met[w.id] = game.day();
      A.gift = true;
    }
  } else if (what === 'notnow') A.no = true;
  else if (what === 'news') tellYou(game, w);
  else if (what === 'join') {
    const q = h.spots.talk;
    p.sitting = { x: p.x, z: p.z, a: q.a, home: h.id, table: true, bench: { x: q.x, z: q.z, a: q.a, top: .42, base: LOW } };
    p.vx = p.vz = 0;
    p.a = q.a;
    game.emit('sat', {});
    if (A.gift) {
      A.gift = false;
      (p.bag ??= {}).pie = (p.bag.pie ?? 0) + 1;
      A.with = -3.5;
      says(game, w, 'gift');
      game.emit('gift', { id: w.id, what: 'pie' });
    }
  }
}

/** The evening's calls arranged, and what is said across the table. */
export function calls(game, dt) {
  const s = game.state;
  if (!s.walkers) return;
  s.callClock = (s.callClock ?? EVERY) - dt;
  if (s.callClock > 0) return;
  s.callClock = EVERY;
  visitYou(game);
  arrange(game);
  const now = Math.floor(s.t / EVERY);
  for (const h of LIST) {
    if (h.who === undefined) continue;
    const two = atTable(s, h.id);
    if (!two) {
      const g = residentOf(s, h)?.at?.guest;
      if (g && !guestIn(s, h)) residentOf(s, h).at.guest = null;
      continue;
    }
    const { host, w } = two;
    if (host.cross && s.t - host.cross < 480 && !(w.warned >= host.cross)) {
      w.warned = host.cross;
      w.cross = Math.max(w.cross ?? -1e9, host.cross);
      game.emit('warned', { from: host.id, to: w.id, house: h.id });
    } /* a friend's word against you is enough to shut another door */
    if (dice(h.id, now, 113) > CHANCE) continue;
    for (const [a, b] of [
      [w, host],
      [host, w],
    ]) {
      const saw = a.saw,
        f = saw && s.facts[saw.fact];
      if (!f || saw.conf < .12 || b.saw || b.knew?.includes(saw.fact)) continue;
      const note = (q) => {
        q.knew = [...(q.knew ?? []).filter((id) => id !== f.id), f.id].slice(-6);
      };
      b.saw = { fact: saw.fact, t: s.t, conf: saw.conf * FADE, hops: (saw.hops ?? 0) + 1 };
      note(a);
      note(b);
      a.saw = null;
      game.emit('worktalk', {
        from: a.id,
        to: null,
        mate: b.id,
        fact: f.id,
        kind: f.kind,
        place: 'home',
        house: h.id,
        x: a.x,
        z: a.z,
      });
      break;
    }
  }
}
