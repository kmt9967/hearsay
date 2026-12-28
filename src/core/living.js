// Living in the houses of homes.js. Three of them can be rented by the day or bought: a bed, a wardrobe, a safe the wardens'
// fines cannot reach, a kitchen, a television, and a place at the kerb for your cars. In the other five live people you pass in
// the street: they leave for work in the morning, come home, cook, sit, go up to bed. Knock and they may ask you in, unless
// you have given them cause not to. Walk in uninvited and they tell you to get out, then they send for the wardens, and what
// you did goes round the town like anything else you do.
import { callerActions, callerDo } from './calls.js';
import { CAST } from './cast.js';
import { on } from './decks.js';
import { DEEP, homeAt, homeFloor, homeWalls, IN, LIST, LOW } from './homes.js';
import { caught, WARDENS } from './law.js';
import { KINDS, witness } from './mind.js';
import { floorAt } from './solids.js';

export const BY_NUM = Object.fromEntries(LIST.map((h) => [h.id, h]));
const book = (s) => (s.homes ??= { own: {}, safe: 0, can: 0, seen: {} });
export const yours = (s, id) => !!s.homes?.own?.[id];
const VIEW = [8, 20],
  AWAKE = [7, 22],
  STAY = 1.6;
/** What the makings of a meal cost. */
export const MEAL = 4;
const clock = (game) => game.hour() % 24,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const residentOf = (s, h) => (h.who === undefined ? null : s.walkers?.[h.who]);
/** In the house and not on the way in or out. */
export const inHouse = (w) => !!w?.at && !w.at.visit && w.at.phase === 'home';
export const crossWith = (s, w) => cross(s, w);
const cross = (s, w) => s.t - (w.cross ?? -1e9) < 24 * 20 || (w.bumps ?? 0) >= 4;

/** Where somebody at home is at this hour. */
function habit(w, hour, day) {
  if (hour >= 22.3 || hour < 6.4) return 'sleep';
  if (hour < 7.2) return 'cook';
  if (hour < 9) return 'eat';
  if (hour >= 18.6 && hour < 19.4) return 'cook';
  if (hour >= 19.4 && hour < 20.2) return 'eat';
  return (Math.floor(hour) + day + +w.id.slice(1)) % 3 ? 'sofa' : 'desk';
}

/** The way from one place to another inside a house, by a flood over a grid of its two floors; corners only. Worked out when somebody sets off. */
export function wayIn(h, from, to) {
  const S = .2,
    nx = Math.round(IN / S),
    nz = Math.round(DEEP / S),
    free = new Map(),
    id = (i, j, up) => (up * 4096 + j) * 64 + i,
    X = (i) => h.x0 + (i + .5) * S,
    Z = (j) => h.z0 + (j + .5) * S;
  const open = (i, j, y) => {
    const k = id(i, j, y > 2.15 ? 1 : 0);
    let v = free.get(k);
    if (v === undefined) {
      const p = { x: X(i), z: Z(j) };
      v = !on({ lv: y }, () => homeWalls(h, p, .27));
      free.set(k, v);
    }
    return v;
  };
  const cells = (p) => {
    const i0 = Math.floor((p.x - h.x0) / S),
      j0 = Math.floor((p.z - h.z0) / S),
      y = p.lv ?? LOW,
      out = []; /* the free spots round a chair or a bed, the one in front of it first */
    for (let i = Math.max(0, i0 - 8); i <= Math.min(nx - 1, i0 + 8); i++)
      for (let j = Math.max(0, j0 - 8); j <= Math.min(nz - 1, j0 + 8); j++) {
        const f = homeFloor(h, X(i), Z(j), y);
        if (Math.abs(f - y) > .5 || !open(i, j, f)) continue;
        const dx = X(i) - p.x,
          dz = Z(j) - p.z,
          d = Math.hypot(dx, dz);
        out.push({ i, j, y: f, d: d + (p.a === undefined ? 0 : .4 * Math.max(0, d - dx * Math.sin(p.a) - dz * Math.cos(p.a))) });
      }
    return out.sort((a, b) => a.d - b.d);
  };
  const goal = cells(to),
    key = (c) => id(c.i, c.j, c.y > 2.15 ? 1 : 0),
    want = new Map(goal.map((c) => [key(c), c.d])),
    tried = new Set();
  let seen,
    end = null;
  for (const a of cells(from)) {
    if (tried.has(key(a))) continue; /* a pocket behind the sofa is no place to start from or to end at */
    seen = new Map([[key(a), null]]);
    const queue = [a];
    let best = Infinity;
    for (let n = 0; n < queue.length; n++) {
      const c = queue[n],
        g = want.get(key(c));
      tried.add(key(c));
      if (g < best) {
        best = g;
        end = c;
        if (g === goal[0].d) break;
      }
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const i = c.i + di,
          j = c.j + dj;
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const y = homeFloor(h, X(i), Z(j), c.y),
          k = id(i, j, y > 2.15 ? 1 : 0);
        if (
          Math.abs(y - c.y) > .35 ||
          seen.has(k) ||
          !open(i, j, y) ||
          (di && dj && !(open(c.i + di, c.j, y) && open(c.i, c.j + dj, y)))
        )
          continue;
        seen.set(k, c);
        queue.push({ i, j, y });
      }
    }
    if (end && queue.length > 40) break;
    end = null;
  }
  if (!end) return null;
  const all = [];
  for (let c = end; c; c = seen.get(id(c.i, c.j, c.y > 2.15 ? 1 : 0))) all.unshift(c);
  const out = [];
  for (let n = 1; n < all.length; n++) {
    const p = all[n - 1],
      c = all[n],
      q = all[n + 1];
    if (!q || q.i - c.i !== c.i - p.i || q.j - c.j !== c.j - p.j) out.push({ x: +X(c.i).toFixed(2), z: +Z(c.j).toFixed(2) });
  }
  return out;
}

/** The gate of the yard, on the pavement: where a resident turns in, and the rules of the street take over again. */
export const gateOf = (h) => ({ x: h.door.x, z: (h.n ? h.b.yard.z0 : h.b.yard.z1) + h.door.out * .9 });
export const inside = (h) => ({ x: h.door.x, z: h.door.z - h.door.out * .75 });
/** Gives the houses their people. Older saves have the same people, who then move in. */
export function moveIn(s) {
  book(s);
  for (const h of LIST) {
    const w = residentOf(s, h);
    if (w && w.house !== h.id) {
      w.house = h.id;
      const g = gateOf(h);
      w.home = { x: g.x, z: g.z };
      if (w.inside && (!w.goal || w.goal === 'home')) {
        w.goal = 'home';
        w.at = { phase: 'home', spot: null };
      }
    }
  }
}

/** The next few steps along `A.path`, in and about house `h`. True when there. Far from you they are simply there. */
export function along(game, w, A, h, dt) {
  const you = game.state.player,
    near = Math.hypot(you.x - h.door.x, you.z - h.door.z) < 45,
    speed = Math.min(1.25, w.pace),
    q = A.path?.[0];
  if (!q) return true;
  const dx = q.x - w.x,
    dz = q.z - w.z,
    d = Math.hypot(dx, dz),
    step = speed * dt;
  if (!near) {
    const e = A.path[A.path.length - 1];
    w.x = e.x;
    w.z = e.z;
    A.path = [];
    return true;
  }
  if (d <= step) {
    w.x = q.x;
    w.z = q.z;
    A.path.shift();
  } else {
    const ox = you.x - w.x,
      oz = you.z - w.z,
      od = Math.hypot(ox, oz);
    if (
      od < .75 &&
      ox * dx + oz * dz > 0 &&
      Math.abs((you.lv ?? 0) - (w.lv ?? 0)) < 1 &&
      !you.car &&
      !you.sitting &&
      !(A.you && (A.held = (A.held ?? 0) + dt) > 3)
    )
      return false;
    if (od > 1) A.held = 0; /* somebody in the way: they wait */
    w.x += (dx / d) * step;
    w.z += (dz / d) * step;
    w.a = Math.atan2(dx, dz);
    w.moving = true;
  }
  if (homeAt(w.x, w.z) === h) {
    w.lv = homeFloor(h, w.x, w.z, w.lv || LOW);
    w.h = 0;
  } else {
    w.lv = 0;
    w.h = Math.max(0, floorAt(w.x, w.z, .95) - .14);
    if (w.h < 0 || !Number.isFinite(w.h)) w.h = 0;
  }
  return !A.path.length;
}
/** A resident at their own house: up the path, in, about the rooms, and out again. Returns false once they are the street's business. */
export function resident(game, w, want, dt) {
  const s = game.state,
    h = BY_NUM[w.house],
    you = s.player,
    near = Math.hypot(you.x - h.door.x, you.z - h.door.z) < 45;
  w.at ??= { phase: 'home', spot: null };
  const A = w.at,
    stay = want.key === 'home',
    go = () => along(game, w, A, h, dt);
  if (A.phase === 'in' && go()) {
    A.phase = 'home';
    A.spot = null;
    w.inside = true;
  } else if (A.phase === 'out') {
    w.inside = false;
    if (stay && A.path?.length > 3) {
      A.phase = 'in';
      A.path = [inside(h)];
    } else if (go()) {
      w.at = null;
      w.lv = 0;
      w.h = 0;
      w.goal = null;
      w.path = null;
      w.stay = 0;
      return false;
    }
  }
  if (A.phase === 'home') {
    w.inside = true;
    const out = !stay && !(A.shown > s.t);
    let spot = out ? 'door' : A.guest ? (A.guest.up ? 'talk' : 'greet') : habit(w, clock(game), game.day());
    const stand = spot === 'door' || spot === 'greet',
      sp = stand
        ? { ...inside(h), a: 0, lv: LOW }
        : h.spots[spot]; /* a friend at the door (calls.js): to let them in, then to the table with them */
    if (A.meet > s.t) {
      spot = 'meet';
      if (A.spot !== 'meet') {
        A.spot = 'meet';
        if (A.sat) {
          const e = A.from ?? wayIn(h, { ...inside(h), lv: LOW }, w)?.pop();
          if (e) {
            w.x = e.x;
            w.z = e.z;
          }
          A.sat = false;
        }
        A.up = null;
        const to = Math.abs((you.lv ?? 0) - (w.lv ?? 0)) < 1.5 && homeAt(you.x, you.z) === h ? null : { ...inside(h), lv: LOW };
        A.path = to && !(w.lv === undefined) ? (wayIn(h, w, to) ?? []) : [];
      }
      go();
      if (!A.path?.length) w.a = Math.atan2(you.x - w.x, you.z - w.z);
      return true;
    }
    if (A.spot !== spot) {
      // up, and off to the next thing
      const was = A.spot;
      A.spot = spot;
      if (!near || (was === null && w.lv === undefined)) {
        Object.assign(w, { x: sp.x, z: sp.z, a: sp.a, lv: sp.lv, h: 0 });
        A.path = [];
        A.sat = !stand;
        A.k = 1;
        A.from = null;
      } else {
        if (A.sat) {
          const sit = { x: w.x, z: w.z, a: w.a, lv: w.lv },
            e = A.from ?? wayIn(h, { ...inside(h), lv: LOW }, sit)?.pop() ?? sit;
          A.up = { sit, to: e, spot: was };
        }
        A.path = null;
      }
    }
    if (A.up) {
      A.k = Math.max(0, (A.k ?? 1) - dt / .8);
      settle(w, A.up.to, A.up.sit, A.k);
      if (A.k > 0) return true;
      A.up = null;
      A.sat = false;
      A.path = null;
    } /* up from the chair, or out of bed, to where they stood before it */
    A.path ??= wayIn(h, w, sp) ?? [{ x: sp.x, z: sp.z }];
    if (A.sat) {
      if (A.k < 1) {
        A.k = Math.min(1, A.k + dt / .8);
        settle(w, A.from, sp, A.k);
      }
    }
    if (!A.sat && go()) {
      if (spot === 'door') {
        if (out) {
          A.phase = 'out';
          A.path = [{ x: h.step.x, z: h.step.z }, { x: h.path.x, z: h.path.z }, gateOf(h)];
          w.inside = false;
        }
      } else if (spot === 'greet') w.a = h.door.out > 0 ? 0 : Math.PI;
      else {
        A.sat = true;
        A.from = { x: w.x, z: w.z, a: w.a };
        A.k = 0;
        w.lv = sp.lv;
      }
    }
  }
  return true;
}
/** Between standing at a seat and being in it. */
export function settle(w, from, to, k) {
  const e = k * k * (3 - 2 * k),
    da = Math.atan2(Math.sin(to.a - (from.a ?? to.a)), Math.cos(to.a - (from.a ?? to.a)));
  w.x = from.x + (to.x - from.x) * e;
  w.z = from.z + (to.z - from.z) * e;
  w.a = to.a - da * (1 - e);
}
/** Home from the street: from the gate up to the door. */
export function goIn(w) {
  const h = BY_NUM[w.house];
  w.inside = false;
  w.sit = null;
  w.at = { phase: 'in', path: [{ x: h.path.x, z: h.path.z }, { x: h.step.x, z: h.step.z }, inside(h)], spot: null };
}

/** One step of the houses: which doors open to you, whose house you are in and whether you may be, and the rent. */
export function homesStep(game, dt) {
  const s = game.state,
    p = s.player,
    b = book(s),
    hour = clock(game);
  moveIn(s);
  for (const h of LIST)
    h.shut = h.sale ? !yours(s, h.id) && !(hour >= VIEW[0] && hour < VIEW[1]) : !(s.t < (b.open?.[h.id] ?? 0));
  const day = game.day();
  if (b.day === undefined) b.day = day;
  if (day !== b.day) {
    b.day = day;
    for (const [id, o] of Object.entries(b.own))
      if (o === 'rent') {
        const r = BY_NUM[id].sale.rent;
        if (s.money >= r) {
          s.money -= r;
          game.emit('rent', { id: +id, cost: r });
        } else if (b.safe >= r) {
          b.safe -= r;
          game.emit('rent', { id: +id, cost: r, safe: true });
        } else {
          delete b.own[id];
          game.emit('evicted', { id: +id, back: closeUp(s) });
        }
      }
  }
  const h = p.car || (p.hidden && !p.home) ? null : homeAt(p.x, p.z),
    was = p.home ?? null;
  p.home = h?.id ?? null;
  if (p.home !== was) {
    p.watching = p.home ? p.watching : null;
    if (h) enter(game, h);
    else {
      game.emit('outhome', { id: was });
      if (p.guest === was) p.guest = null;
      p.warned = null;
    }
  }
  if (h?.who !== undefined) intrude(game, h, dt);
  if (h)
    for (const w of s.walkers)
      if (w.at && (w.at.visit ?? w.house) === h.id && !w.at.sat && Math.abs((w.lv ?? 0) - (p.lv ?? 0)) < 1) {
        const dx = p.x - w.x,
          dz = p.z - w.z,
          d = Math.hypot(dx, dz);
        if (d < .55 && d > 1e-3) {
          const q = { x: p.x + (dx / d) * (.55 - d), z: p.z + (dz / d) * (.55 - d) };
          on(p, () => homeWalls(h, q, .3));
          p.x = q.x;
          p.z = q.z;
        }
      } /* round each other, not through */
  for (const id of WARDENS) {
    // a warden who was sent for: at the gate first, then through the door
    const n = s.npcs[id],
      c = n.sent;
    if (!c) continue;
    if (s.t > c.until || n.chase > 0) {
      n.sent = null;
      continue;
    }
    if (Math.hypot(n.x - c.x, n.z - c.z) > 2.5) continue;
    if (c.there === undefined) {
      c.there = s.t;
      if (p.home === c.house) game.emit('atdoor', { id });
    } else if (s.t - c.there > 4) {
      n.sent = null;
      n.goal = null;
      if (p.home === c.house) {
        p.home = null;
        p.sitting = null;
        caught(game, id);
      }
    }
  }
}
/** What was in the safe comes back to you when the last house goes. */
function closeUp(s) {
  const b = s.homes,
    back = Object.keys(b.own).length ? 0 : b.safe;
  if (back) {
    s.money += back;
    b.safe = 0;
  }
  if (!Object.keys(b.own).length && b.can > 0) {
    s.player.can = b.can;
    b.can = 0;
  }
  return back;
}

function enter(game, h) {
  const s = game.state,
    w = residentOf(s, h),
    b = book(s);
  b.seen[h.id] = (b.seen[h.id] ?? 0) + 1;
  game.emit('inhome', { id: h.id, yours: yours(s, h.id), sale: !!h.sale, who: w?.id ?? null, guest: s.player.guest === h.id });
}
/** In somebody's house: a guest until late, and after that, or without being asked, an intruder. */
function intrude(game, h, dt) {
  const s = game.state,
    p = s.player,
    w = residentOf(s, h),
    hour = clock(game);
  if (!w) return;
  if (p.guest === h.id) {
    if (hour < 21.5 && hour >= AWAKE[0] && inHouse(w) && !(w.bumps >= 4)) {
      if (dist(w, p) < 5) w.at.meet = Math.max(w.at.meet ?? 0, 0);
      return;
    }
    if (!p.late) {
      p.late = s.t + 20;
      game.emit('home', { id: w.id, voice: w.voice, say: 'late' });
    }
    if (s.t < p.late) return;
    p.guest = null;
    p.late = 0;
  }
  const W = (p.warned ??= { t: 0, at: null, told: false });
  if (!W.fact) {
    W.fact = witness(game, 'trespass', { x: h.step.x, z: h.step.z }).fact.id;
  }
  if (!inHouse(w)) return;
  const same = Math.abs((w.lv ?? 0) - (p.lv ?? 0)) < 1.5,
    asleep = w.at.spot === 'sleep' && w.at.sat,
    heard = Math.hypot(p.vx ?? 0, p.vz ?? 0) > (asleep ? 2.6 : 1.2),
    d = dist(w, p);
  if (W.at === null) {
    if (!(same && d < (asleep ? 1.6 : 6)) && !(heard && d < 9)) return;
    W.at = s.t;
    w.at.meet = s.t + 30;
    w.cross = s.t;
    for (const o of [w, ...s.walkers.filter((q) => q.at?.visit === h.id && q.inside)])
      o.saw ??= { fact: W.fact, t: s.t, conf: .9 };
    /* theirs to tell, and their friend's if one is at the table */ game.emit('home', { id: w.id, voice: w.voice, say: 'out' });
    return;
  } // seen, or heard about the house
  w.at.meet = s.t + 6;
  W.t += dt;
  if (W.t > 5 && !W.told) {
    W.told = true;
    report(game, W.fact, h);
    game.emit('home', { id: w.id, voice: w.voice, say: 'wardens' });
  }
}
/** The wardens hear of it from the resident, who saw your face: the nearest comes. */
function report(game, fact, h) {
  const s = game.state,
    f = s.facts[fact];
  if (!f) return;
  const near = WARDENS.filter((id) => s.npcs[id] && !s.npcs[id].inside)
    .sort((a, b) => dist(s.npcs[a], h.step) - dist(s.npcs[b], h.step))
    .slice(0, 2);
  for (const id of near) {
    const old = s.minds[id].beliefs[fact];
    s.minds[id].beliefs[fact] = {
      kind: 'trespass',
      sev: KINDS.trespass.sev,
      good: false,
      conf: .9,
      t: s.t,
      src: 'told',
      hops: 1,
      who: 'player',
      coat: f.coat,
      hat: f.hat ?? null,
      settled: old?.settled,
    };
  }
  const n = near[0] && s.npcs[near[0]];
  if (n && !(n.chase > 0)) {
    n.goal = null;
    n.path = null;
    n.sent = { x: gateOf(h).x, z: gateOf(h).z, until: s.t + 90, house: h.id };
  }
  game.emit('sentfor', { id: near[0] ?? null, house: h.id });
}

/** What can be done at a house, outside its door or inside. */
export function homeActions(game) {
  const s = game.state,
    p = s.player,
    out = [],
    b = book(s),
    h = p.home ? BY_NUM[p.home] : LIST.find((q) => dist(p, q.step) < STAY);
  if (!h || p.car) return out;
  const mine = yours(s, h.id),
    w = residentOf(s, h),
    up = (p.lv ?? 0) > 2.15 ? 1 : 0,
    by = (o, r = 1.3) => p.home && o.up === up && dist(p, o) < r;
  if (p.sitting?.home) {
    if (p.sitting.table) return callerActions(game, h);
    out.push(...(mine ? callerActions(game, h) : []));
    out.push({ id: 'home:tv', label: p.watching ? 'Switch the television off' : 'Switch the television on' });
    return out;
  }
  if (h.sale && !mine) {
    if (!p.home && h.shut)
      out.push({ id: 'home:shut', label: `To let or for sale: open to view from ${VIEW[0]} to ${VIEW[1]}`, off: true });
    else if (!up) {
      out.push({ id: `home:rent:${h.id}`, label: `Rent this house (${h.sale.rent} a day)`, off: s.money < h.sale.rent });
      out.push({ id: `home:buy:${h.id}`, label: `Buy this house (${h.sale.buy})`, off: s.money < h.sale.buy });
    }
    return out;
  }
  if (mine) {
    if (!p.home) {
      if (b.own[h.id] === 'rent' && dist(p, h.step) < STAY) out.push({ id: `home:leave:${h.id}`, label: 'Give up this house' });
      return out;
    }
    out.push(...callerActions(game, h));
    if (by(h.bed, 1.5)) {
      out.push({ id: 'sleep:4', label: 'Rest 4 hours' });
      out.push({ id: 'sleep:8', label: 'Sleep 8 hours' });
    }
    if (by(h.wardrobe)) out.push({ id: 'home:wardrobe', label: 'Open your wardrobe' });
    if (by(h.safe)) out.push(...strongbox(s, 'home'));
    if (by(h.cook)) out.push({ id: 'home:cook', label: `Cook a meal (${MEAL})`, off: s.money < MEAL });
  }
  if ((mine || p.guest === h.id) && p.home && by({ ...h.seat, up: 0 }, 1.7) && !(w && w.at?.spot === 'sofa'))
    out.push({ id: 'home:sit', label: 'Sit down' });
  if (w && !p.home) {
    out.push({ id: `home:knock:${h.id}`, label: 'Knock' });
    if (h.shut) out.push({ id: `home:slip:${h.id}`, label: 'Let yourself in', crime: true });
  }
  if (w && p.home && p.guest === h.id && inHouse(w) && dist(w, p) < 3.2 && !up)
    out.push({ id: `home:ask:${h.id}`, label: 'Ask what people are saying' });
  return out;
}

/** What the neighbours say about you most: the tale most of the town has heard, and how many believe it was you. */
export function gossip(s) {
  const heard = {};
  for (const c of CAST)
    if (!c.warden)
      for (const [fid, q] of Object.entries(s.minds[c.id].beliefs))
        if (!q.hushed && KINDS[q.kind]) {
          const e = (heard[fid] ??= { fid, kind: q.kind, good: q.good, n: 0, you: 0 });
          e.n++;
          if (q.who === 'player') e.you++;
        }
  return Object.values(heard).sort((a, b) => b.you * 2 + b.n - a.you * 2 - a.n)[0] ?? null;
}

/** What the strongbox at home offers. One account, wherever you live: it is yours, not the house's. */
export function strongbox(s, verb) {
  const b = book(s),
    p = s.player,
    out = [];
  if (s.money > 0) out.push({ id: `${verb}:put`, label: `Put your money in the strongbox (${s.money})` });
  if (b.safe > 0) out.push({ id: `${verb}:take`, label: `Take the money out (${b.safe})` });
  if (p.can > 0) out.push({ id: `${verb}:can`, label: 'Leave the petrol can here' });
  else if (b.can > 0) out.push({ id: `${verb}:can`, label: 'Take the petrol can' });
  return out;
}
function stow(game, what) {
  const s = game.state,
    p = s.player,
    b = book(s);
  if (what === 'put') {
    b.safe += s.money;
    game.emit('safe', { put: s.money });
    s.money = 0;
  } else if (what === 'take') {
    s.money += b.safe;
    game.emit('safe', { take: b.safe });
    b.safe = 0;
  } else if (what === 'can') {
    if (p.can > 0) {
      b.can = p.can;
      p.can = 0;
    } else {
      p.can = b.can;
      b.can = 0;
    }
    game.emit('safe', { can: p.can > 0 ? 'take' : 'put' });
  } else return false;
  return true;
}
function telly(game, id) {
  const s = game.state,
    p = s.player;
  p.watching = p.watching ? null : { t: s.t, id };
  if (p.watching) game.emit('telly', { news: gossip(s) });
}
/** The same things in the flat on Linden Court (rooms.js), which is a room of the town and not one of the houses. */
export function flatDo(game, what, q) {
  const p = game.state.player;
  if (stow(game, what)) return;
  if (what === 'cook') cook(game);
  else if (what === 'tv') telly(game, 'flat');
  else if (what === 'sit') {
    p.sitting = {
      x: q.x + Math.sin(q.a) * .72,
      z: q.z + Math.cos(q.a) * .72,
      a: q.a,
      flat: true,
      bench: { x: q.x, z: q.z, a: q.a, top: .46 },
    };
    p.vx = p.vz = 0;
    p.a = q.a;
    game.emit('sat', {});
  }
}

/** A meal of your own making, in a house or in the flat. */
export function cook(game) {
  const s = game.state,
    p = s.player;
  s.money -= MEAL;
  p.hp = Math.min(100, (p.hp ?? 100) + 25);
  p.wind = 1;
  game.skip(.4);
  game.emit('cooked', { hp: Math.round(p.hp) });
}

export function homeDo(game, what, arg) {
  const s = game.state,
    p = s.player,
    b = book(s),
    h = BY_NUM[arg ?? p.home];
  if (!h) return;
  const w = residentOf(s, h),
    id = h.id;
  if (what === 'rent' || what === 'buy') {
    const cost = h.sale[what];
    if (s.money < cost) return;
    s.money -= cost;
    b.own[id] = what === 'rent' ? 'rent' : 'own';
    b.day = game.day();
    game.emit('gothome', { id, what, cost });
    return;
  }
  if (what === 'leave') {
    delete b.own[id];
    game.emit('evicted', { id, back: closeUp(s), mine: true });
    return;
  }
  if (stow(game, what)) return;
  if (['letin', 'notnow', 'join', 'news'].includes(what)) {
    callerDo(game, h, what);
    return;
  }
  if (what === 'cook') cook(game);
  else if (what === 'sit') {
    const q = h.seat;
    p.sitting = {
      x: q.x + Math.sin(q.a) * .66,
      z: q.z + Math.cos(q.a) * .66,
      a: q.a,
      home: id,
      bench: { x: q.x, z: q.z, a: q.a, top: .4, base: LOW },
    };
    p.vx = p.vz = 0;
    p.a = q.a;
    game.emit('sat', {});
  } else if (what === 'tv') telly(game, id);
  else if (what === 'knock') {
    const hour = clock(game),
      say = (k) => game.emit('home', { id: w.id, voice: w.voice, say: k, house: id });
    game.emit('doorknock', { id });
    p.rapped = s.t;
    if (h.door) p.a = Math.atan2(h.door.x - p.x, h.door.z - p.z);
    if (!inHouse(w)) {
      game.emit('nobody', { id });
      return;
    }
    if (hour < AWAKE[0] || hour >= AWAKE[1]) {
      w.bumps = (w.bumps ?? 0) + 1;
      say('night');
      return;
    }
    if (cross(s, w)) {
      say('no');
      return;
    }
    if (hour >= 21) {
      say('tomorrow');
      return;
    }
    (b.open ??= {})[id] = s.t + 14;
    p.guest = id;
    p.late = 0;
    w.at.meet = s.t + 9;
    say('in');
  } else if (what === 'slip') {
    (b.open ??= {})[id] = s.t + 5;
    game.emit('latch', { id });
  } else if (what === 'ask') {
    w.at.meet = s.t + 6;
    const g = gossip(s);
    game.emit('home', { id: w.id, voice: w.voice, say: !g ? 'quiet' : g.good ? 'good' : 'bad' });
    if (g) game.emit('housetalk', { ...g });
  }
}
