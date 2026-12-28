// Pool at the Drowned Bell: a short pub frame, three reds, three yellows and the black. The balls slide, take up a roll, knock
// one another on, come off the cushions and drop, all worked out here in steps small enough that none passes through another.
// You aim by looking, draw the cue back for as long as you like and let go. Against you, or against each other when you leave
// the table to them, play the people who are in the pub: they look for a pot, walk round to it, and miss as people do.
import { BY_ID, CAST } from './cast.js';
import { SHUT } from './city.js';
import { dice } from './roads.js';
import { ROOMS } from './rooms.js';
import { chased } from './law.js';
import { hear, remember } from './will.js';
import { wayAbout } from './shops.js';
import { called } from './counter.js';

const T = ROOMS.bar.things.find((t) => t.kind === 'pool'),
  P0 = T.piece;
/** The table: its middle in the room, half its length and width to the outside and to the cushions, and the height of the cloth. */
export const TABLE = {
  x: P0.x,
  z: P0.z,
  L: P0.wide / 2,
  W: P0.deep / 2,
  l: P0.wide / 2 - .11,
  w: P0.deep / 2 - .11,
  y: .16 + .815,
  lamp: 2.2,
};
export const R = .029,
  CUE = 1.45;
const SPOT = { x: -.62, z: 0 },
  XC = TABLE.l - R,
  ZC = TABLE.w - R,
  SLIDE = 1.96,
  ROLL = .36,
  RAIL = .74,
  STOP = .03;
const POCKETS = [-1, 0, 1].flatMap((i) =>
    [-1, 1].map((j) => ({ x: i * (TABLE.l + (i ? .01 : 0)), z: j * (TABLE.w + .01), mid: !i })),
  ),
  CORNER = .078,
  MIDDLE = .056;
const hyp = Math.hypot,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Six balls round the black, as close as they will go, and the white on its spot. */
export function rack() {
  const p = R * 2 + .0008,
    row = (p * Math.sqrt(3)) / 2,
    x = .5,
    at = [
      [x - row, -p / 2],
      [x - row, p / 2],
      [x, p],
      [x + row, p / 2],
      [x + row, -p / 2],
      [x, -p],
    ],
    ball = (k, x, z) => ({ k, x, z, vx: 0, vz: 0, wx: 0, wz: 0 });
  return [ball('white', SPOT.x, SPOT.z), ...at.map(([a, b], n) => ball(n % 2 ? 'yellow' : 'red', a, b)), ball('black', x, 0)];
}
export const moving = (balls) => balls.some((b) => !b.out && (b.vx || b.vz || b.wx || b.wz));
/** The balls, on by `dt`. `v` is how the middle of a ball moves and `w` how fast its foot turns under it: while the two differ it
 *  slides, and the cloth brings them together, which is why the white follows on after a full hit. Says what happened. */
export function run(balls, dt, tell = () => {}) {
  let top = 0;
  for (const b of balls) if (!b.out) top = Math.max(top, hyp(b.vx, b.vz), hyp(b.wx, b.wz));
  const n = Math.max(1, Math.ceil((top * dt) / (R * .4))),
    h = dt / n;
  for (let k = 0; k < n; k++) {
    for (const b of balls) {
      if (b.out || !(b.vx || b.vz || b.wx || b.wz)) continue;
      const sx = b.vx - b.wx,
        sz = b.vz - b.wz,
        s = hyp(sx, sz);
      if (s > 1e-4) {
        const d = Math.min(SLIDE * h, s / 3.5) / s;
        b.vx -= sx * d;
        b.vz -= sz * d;
        b.wx += sx * d * 2.5;
        b.wz += sz * d * 2.5;
      }
      const v = hyp(b.vx, b.vz),
        w = hyp(b.wx, b.wz),
        f = Math.max(0, 1 - (ROLL * h) / Math.max(v, w, 1e-6));
      b.vx *= f;
      b.vz *= f;
      b.wx *= f;
      b.wz *= f;
      if (Math.max(v, w) < STOP) b.vx = b.vz = b.wx = b.wz = 0;
      b.x += b.vx * h;
      b.z += b.vz * h;
      const hole = POCKETS.find((q) =>
        q.mid ? Math.abs(b.x) < MIDDLE && b.z * q.z > 0 && Math.abs(b.z) > ZC + .003 : hyp(b.x - q.x, b.z - q.z) < CORNER,
      );
      if (hole) {
        Object.assign(b, { out: true, x: hole.x, z: hole.z });
        tell('pot', b, hyp(b.vx, b.vz));
        b.vx = b.vz = b.wx = b.wz = 0;
        continue;
      }
      if (Math.abs(b.x) > XC) {
        const g = Math.sign(b.x);
        b.x = g * XC;
        if (b.vx * g > 0) {
          tell('rail', b, Math.abs(b.vx));
          b.vx *= -RAIL;
          b.wx *= -.4;
        }
      }
      if (Math.abs(b.z) > ZC && Math.abs(b.x) >= MIDDLE) {
        const g = Math.sign(b.z);
        b.z = g * ZC;
        if (b.vz * g > 0) {
          tell('rail', b, Math.abs(b.vz));
          b.vz *= -RAIL;
          b.wz *= -.4;
        }
      }
    }
    for (let i = 0; i < balls.length; i++)
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i],
          b = balls[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x,
          dz = b.z - a.z,
          d = hyp(dx, dz);
        if (d >= R * 2 || d < 1e-9) continue;
        const nx = dx / d,
          nz = dz / d,
          gap = (R * 2 - d) / 2,
          into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        a.x -= nx * gap;
        a.z -= nz * gap;
        b.x += nx * gap;
        b.z += nz * gap;
        if (into <= 0) continue;
        const q = into * .97;
        a.vx -= nx * q;
        a.vz -= nz * q;
        b.vx += nx * q;
        b.vz += nz * q;
        tell('click', a, into, b);
      }
  }
}
/** How fast the white leaves the cue for a pull of 0 to 1. */
export const pace = (draw) => .45 + 4.8 * draw ** 1.5;
const strike = (b, aim, v) => {
  b.vx = Math.sin(aim) * v;
  b.vz = Math.cos(aim) * v;
  b.wx = b.wz = 0;
};

/** The first thing the white meets along a line: a ball and where the white is when it touches, or the cushion. For the line you see, and for the players. */
export function sight(balls, aim) {
  const c = balls[0],
    sx = Math.sin(aim),
    sz = Math.cos(aim);
  let best = Infinity,
    ball = null;
  for (const b of balls) {
    if (b === c || b.out) continue;
    const dx = b.x - c.x,
      dz = b.z - c.z,
      along = dx * sx + dz * sz,
      off = Math.abs(dx * sz - dz * sx);
    if (along <= 0 || off >= R * 2) continue;
    const d = along - Math.sqrt(4 * R * R - off * off);
    if (d < best) {
      best = Math.max(0, d);
      ball = b;
    }
  }
  const wall = Math.min(sx ? (Math.sign(sx) * XC - c.x) / sx : Infinity, sz ? (Math.sign(sz) * ZC - c.z) / sz : Infinity);
  if (wall < best) {
    best = Math.max(0, wall);
    ball = null;
  }
  const at = { x: c.x + sx * best, z: c.z + sz * best };
  return { at, ball, d: best, on: ball && Math.atan2(ball.x - at.x, ball.z - at.z) };
}

// ---- Round the table. ----
const OFF = .4,
  A = TABLE.L + OFF,
  B = TABLE.W + OFF,
  ROUND = 4 * (A + B),
  REACH = 1;
/** A place on the way round the table, from how far along it is; and the other way about. */
export const ringAt = (s) => {
  let q = ((s % ROUND) + ROUND) % ROUND;
  for (const [len, f] of [
    [2 * A, (u) => ({ x: -A + u, z: -B })],
    [2 * B, (u) => ({ x: A, z: -B + u })],
    [2 * A, (u) => ({ x: A - u, z: B })],
    [2 * B, (u) => ({ x: -A, z: B - u })],
  ]) {
    if (q <= len) return f(q);
    q -= len;
  }
  return { x: -A, z: -B };
};
const ringOf = (x, z) => {
  let best = 0,
    near = Infinity;
  for (const [s0, len, px, pz, ux, uz] of [
    [0, 2 * A, -A, -B, 1, 0],
    [2 * A, 2 * B, A, -B, 0, 1],
    [2 * A + 2 * B, 2 * A, A, B, -1, 0],
    [4 * A + 2 * B, 2 * B, -A, B, 0, -1],
  ]) {
    const u = clamp((x - px) * ux + (z - pz) * uz, 0, len),
      d = hyp(px + ux * u - x, pz + uz * u - z);
    if (d < near) {
      near = d;
      best = s0 + u;
    }
  }
  return best;
};
const turn = (a, b) => {
  const d = (((b - a) % ROUND) + ROUND) % ROUND;
  return d > ROUND / 2 ? d - ROUND : d;
}; /* the shorter way, with its sign */
/** Where you stand for a shot: as near as the table lets you to an arm's length behind the white, a little to the left of the cue. */
const stance = (c, aim) =>
  ringOf(c.x - Math.sin(aim) * REACH + Math.cos(aim) * .17, c.z - Math.cos(aim) * REACH - Math.sin(aim) * .17);

// ---- A frame. ----
const mates = (f) => f.men.map((m) => m.id);
export const inFrame = (s, id) => !!s.pool?.on && mates(s.pool).includes(id);
const you = (f) => f.men.find((m) => m.id === 'you'),
  left = (f, k) => f.balls.filter((b) => b.k === k && !b.out).length;
/** What somebody has to hit first: their own colour, then the black; anything but the black while nobody has a colour. */
const wants = (f, m) =>
  f.men.length < 2
    ? (b) => b.k !== 'white'
    : m.k
      ? left(f, m.k)
        ? (b) => b.k === m.k
        : (b) => b.k === 'black'
      : (b) => b.k !== 'white' && b.k !== 'black';
export const STAKES = [0, 5, 10];
const nameOf = (id) => (BY_ID[id] ? called(BY_ID[id].name) : 'the other player');

/** Who in the pub would play: the townspeople sat in it, then the customers. */
function rivals(game) {
  const s = game.state;
  return [
    ...CAST.filter((c) => {
      const D = s.npcs[c.id].indoor;
      return (
        !c.warden &&
        s.npcs[c.id].inside &&
        s.npcs[c.id].goal === 'bar' &&
        D?.room === 'bar' &&
        D.k >= 0 &&
        D.out == null &&
        !s.errands[c.id] &&
        !s.npcs[c.id].sent &&
        s.pooled?.[c.id] !== game.day() &&
        s.minds[c.id].favour > -30
      );
    }).map((c) => c.id),
    ...(s.walkers ?? [])
      .filter((w) => w.shop?.room === 'bar' && w.shop.phase === 'at' && w.shop.to?.top && !w.shop.hid)
      .map((w) => w.id),
  ];
}
const body = (s, id) => (id === 'you' ? s.player : (s.npcs[id]?.indoor ?? s.walkers.find((w) => w.id === id)));
function begin(game, ids, stake) {
  const s = game.state;
  s.pool = {
    on: true,
    n: (s.pools = (s.pools ?? 0) + 1),
    stake,
    turn: 0,
    phase: 'walk',
    t: 0,
    shots: 0,
    balls: rack(),
    draw: 0,
    aim: Math.PI / 2,
    note: '',
    men: ids.map((id) => {
      const b = body(s, id);
      return {
        id,
        k: null,
        x: b.x,
        z: b.z,
        a: b.a ?? 0,
        s: ringOf(b.x - TABLE.x, b.z - TABLE.z),
        way: id === 'you' ? null : (wayAbout(ROOMS.bar, b, near(b)) ?? []),
      };
    }),
  };
  for (const id of ids) {
    if (id === 'you') {
      Object.assign(s.player, { vx: 0, vz: 0 });
      continue;
    }
    const w = s.walkers.find((q) => q.id === id);
    if (w) {
      w.shop.phase = 'pool';
      w.shop.back = w.shop.to;
      w.shop.to = null;
    }
  }
}
const near = (b) => {
  const q = ringAt(ringOf(b.x - TABLE.x, b.z - TABLE.z));
  return { x: q.x + TABLE.x, z: q.z + TABLE.z };
};

export function poolActions(game) {
  const s = game.state,
    p = s.player,
    f = s.pool,
    out = [];
  if (p.room !== 'bar' || p.sitting || p.tray) return out;
  if (f?.on && you(f)) {
    const m = f.men[f.turn];
    if (m.id === 'you' && (f.phase === 'aim' || f.phase === 'walk'))
      out.push({ id: 'cue:draw', label: 'Draw the cue back, let go to strike', hold: 99 });
    else
      out.push({
        id: 'cue:wait',
        label: f.phase === 'roll' ? 'Wait for the balls to stop' : 'Wait for your turn',
        off: true,
      }); /* the same key does nothing while you wait: it gave the frame up */
    out.push({ id: 'cue:quit', label: f.stake ? `Give up the frame (and ${f.stake})` : 'Put the cue down', hold: 1 });
    return out;
  }
  const far = hyp(Math.max(0, Math.abs(p.x - TABLE.x) - TABLE.L), Math.max(0, Math.abs(p.z - TABLE.z) - TABLE.W));
  if (far > 1 || s.shops?.owe?.bar || p.basket) return out;
  if (f?.on) {
    out.push({ id: 'cue:ask', label: 'Ask for the table' });
    return out;
  }
  const who = rivals(game)[0];
  if (who)
    for (const n of STAKES)
      out.push({
        id: `cue:play:${n}`,
        label: `Pool against ${BY_ID[who] ? BY_ID[who].name : 'one of the customers'}${n ? ` for ${n}` : ', for nothing'}`,
        off: s.money < n,
      });
  out.push({ id: 'cue:solo', label: 'Knock the balls about on your own' });
  return out;
}
export function poolAct(game, what, n) {
  const s = game.state,
    f = s.pool;
  if (what === 'quit') over(game, 'quit');
  else if (what === 'ask') {
    over(game, 'asked');
    game.emit('pool', { what: 'asked' });
  } else if (what === 'solo') {
    begin(game, ['you'], 0);
    game.emit('pool', { what: 'start', who: null, stake: 0 });
  } else if (what === 'play') {
    const who = rivals(game)[0];
    if (!who || f?.on) return;
    begin(game, ['you', who], +n);
    if (BY_ID[who]) (s.pooled ??= {})[who] = game.day(); /* one frame a day each: they have a life to get on with */
    game.emit('pool', { what: 'start', who, name: nameOf(who), stake: +n });
  }
}

/** The end of a frame, one way or another: money and memories, and everybody back to where they sat. */
function over(game, how, who = null) {
  const s = game.state,
    f = s.pool,
    me = you(f),
    other = f.men.find((m) => m.id !== 'you'),
    won = who === 'you';
  f.on = false;
  for (const m of f.men) {
    if (m.id === 'you') {
      s.player.a = m.a;
      continue;
    }
    const w = s.walkers.find((q) => q.id === m.id),
      D = s.npcs[m.id]?.indoor;
    if (w?.shop) {
      const A = w.shop;
      A.phase = 'go';
      A.to = A.back;
      A.back = null;
      A.path = null;
      A.until = Math.max(A.until ?? 0, s.t + 14);
      A.t = 0;
      if (!A.to) A.phase = 'out';
    }
    if (D) {
      const q = ROOMS.bar.seats[Math.max(0, D.k ?? 0) % ROOMS.bar.seats.length];
      D.cue = false;
      if (D.out == null) D.path = [...(wayAbout(ROOMS.bar, D, q) ?? []), { x: q.x, z: q.z }];
    }
  }
  if (!me || !other) {
    if (me && how === 'done')
      game.emit('pool', { what: 'cleared', shots: f.shots, best: !s.best?.pool || f.shots < s.best.pool });
    if (me && how === 'done') (s.best ??= {}).pool = Math.min(s.best.pool ?? 999, f.shots);
    return;
  }
  const cast = BY_ID[other.id],
    settled = how === 'done' && who,
    lost = (settled && !won) || how === 'quit' || how === 'left';
  if (settled && won) s.money += f.stake;
  else if (lost) s.money = Math.max(0, s.money - f.stake);
  if (cast && how === 'done') {
    const m = s.minds[other.id];
    m.favour += 3 + (lost && f.stake ? 2 : 0) - (won && f.stake > 5 ? 1 : 0);
    if (!(m.past ?? []).some((e) => e.what === 'pool')) remember(s, other.id, 'pool');
    if (m.smear && s.t - m.smear.t < 480) hear(game, m.smear.by, 'told');
  } /* over a frame people say things: who has been working on them, for one */
  else if (cast && how === 'quit') s.minds[other.id].favour -= 2;
  game.emit('pool', {
    what: how === 'done' ? (who ? (won ? 'won' : 'lost') : 'drew') : how,
    who: other.id,
    name: nameOf(other.id),
    stake: f.stake,
    shots: f.shots,
    why: f.why,
  });
}

/** What the balls lying still mean by the rules: whose colour is whose, whose turn it is, and whether it is over. */
function settle(game) {
  const f = game.state.pool,
    m = f.men[f.turn],
    o = f.men[1 - f.turn],
    white = f.balls[0],
    sunk = f.sunk.filter((k) => k !== 'white');
  f.phase = 'walk';
  f.t = 0;
  f.draw = 0;
  f.note = '';
  if (white.out) {
    Object.assign(white, { out: false, x: SPOT.x, z: SPOT.z });
    for (let k = 0; k < 40 && f.balls.some((b) => b !== white && !b.out && hyp(b.x - white.x, b.z - white.z) < R * 2.05); k++) {
      white.x = SPOT.x - (.2 * (k % 5)) / 5;
      white.z = (((k / 5) | 0) % 2 ? 1 : -1) * Math.ceil(((k / 5) | 0) / 2) * .06;
    }
  }
  if (!o) {
    if (f.balls.every((b) => b.k === 'white' || b.out)) over(game, 'done');
    return;
  }
  const foul = f.sunk.includes('white')
    ? 'in off'
    : !f.first
      ? 'nothing hit'
      : f.on1.includes(f.first)
        ? null
        : 'wrong ball first';
  if (sunk.includes('black')) {
    const good = f.on1 === 'black' && !foul;
    f.why = good ? 'black' : 'early';
    over(game, 'done', good ? m.id : o.id);
    return;
  }
  if (!m.k && sunk.length && !foul) {
    m.k = sunk[0];
    o.k = m.k === 'red' ? 'yellow' : 'red';
    f.note = 'colours';
  }
  if (f.shots >= 44) {
    const a = left(f, m.k ?? 'red'),
      b = left(f, o.k ?? 'yellow');
    f.why = 'time';
    over(game, 'done', a === b ? null : a < b ? m.id : o.id);
    return;
  }
  if (foul) f.note = foul;
  if (foul || !sunk.includes(m.k)) f.turn = 1 - f.turn;
  const next = f.men[f.turn];
  if (you(f)) game.emit('pool', { what: 'turn', who: next.id, name: nameOf(next.id), foul, k: next.k, note: f.note });
}

/** The line to the nearest ball that would do: where your eye goes when you come to the table. */
export function hint(f) {
  const c = f.balls[0],
    ok = wants(f, f.men[f.turn]);
  return (
    f.balls
      .filter((b) => !b.out && ok(b))
      .map((b) => {
        const a = Math.atan2(b.x - c.x, b.z - c.z);
        return { a, d: hyp(b.x - c.x, b.z - c.z) + (sight(f.balls, a).ball === b ? 0 : 5) };
      })
      .sort((p, q) => p.d - q.d)[0]?.a ?? Math.PI / 2
  );
}
/** A player's choice: every ball that would do into every pocket it can reach, the straightest and shortest first; failing that, simply to hit one. */
export function choose(game) {
  const s = game.state,
    f = s.pool,
    m = f.men[f.turn],
    c = f.balls[0],
    ok = wants(f, m),
    sharp = BY_ID[m.id]?.sharp ?? (m.id === 'you' ? .5 : dice(+m.id.slice(1), 7, 31)),
    n = f.n * 100 + f.shots,
    bell = ((dice(n, s.seed % 97, 1) + dice(n, s.seed % 97, 2) + dice(n, s.seed % 97, 3)) * 2) / 3 - 1,
    slip = bell * (.05 - .026 * sharp);
  if (!f.shots) return { aim: Math.atan2(.5 - c.x, .012 - c.z) + slip * .5, draw: .92 };
  const clear = (a, b, not) =>
    !f.balls.some((o) => {
      if (o.out || not.includes(o)) return false;
      const L = hyp(b.x - a.x, b.z - a.z) || 1,
        ux = (b.x - a.x) / L,
        uz = (b.z - a.z) / L,
        u = clamp((o.x - a.x) * ux + (o.z - a.z) * uz, 0, L);
      return hyp(a.x + ux * u - o.x, a.z + uz * u - o.z) < R * 2;
    });
  let best = null;
  for (const b of f.balls) {
    if (b.out || !ok(b)) continue;
    for (const q of POCKETS) {
      const to = { x: q.x * (q.mid ? 1 : .985), z: q.z * (q.mid ? 1 : .97) },
        D = hyp(to.x - b.x, to.z - b.z),
        ux = (to.x - b.x) / D,
        uz = (to.z - b.z) / D;
      if (q.mid && Math.abs(uz) < .55) continue;
      const g = { x: b.x - ux * R * 2, z: b.z - uz * R * 2 };
      if (Math.abs(g.x) > XC || Math.abs(g.z) > ZC) continue;
      const d = hyp(g.x - c.x, g.z - c.z) || 1e-6,
        cut = ((g.x - c.x) * ux + (g.z - c.z) * uz) / d;
      if (cut < .3 || !clear(b, to, [b, c]) || !clear(c, g, [b, c])) continue;
      const score = (cut * cut) / (d + 1.4 * D + .4);
      if (!best || score > best.score)
        best = { score, aim: Math.atan2(g.x - c.x, g.z - c.z), v: Math.sqrt(2 * ROLL * (D + .5)) / cut + .5 * d + .25 };
    }
  }
  if (best) return { aim: best.aim + slip, draw: clamp(((best.v * 1.25 - .45) / 4.8) ** (1 / 1.5), .12, .85) };
  return { aim: hint(f) + slip, draw: .34 };
}

/** Along the ring towards a place at `v` a second, or away from whoever is coming. True once there. */
function go(m, to, v, dt, dodge) {
  if (m.way?.length) {
    const q = m.way[0],
      dx = q.x - m.x,
      dz = q.z - m.z,
      d = hyp(dx, dz),
      st = v * dt;
    if (d <= st) {
      m.x = q.x;
      m.z = q.z;
      m.way.shift();
    } else {
      m.x += (dx / d) * st;
      m.z += (dz / d) * st;
      m.a = Math.atan2(dx, dz);
    }
    m.s = ringOf(m.x - TABLE.x, m.z - TABLE.z);
    m.go = v;
    return false;
  }
  let d = turn(m.s, to);
  if (dodge !== undefined) {
    const o = turn(m.s, dodge);
    if (Math.sign(o) === Math.sign(d) && Math.abs(o) < Math.abs(d) && Math.abs(o) < 1.6) d -= Math.sign(d) * ROUND;
  } /* not through the other player */
  const st = Math.min(Math.abs(d), v * dt),
    q = ringAt((m.s += Math.sign(d) * st)),
    x = TABLE.x + q.x,
    z = TABLE.z + q.z,
    dx = x - m.x,
    dz = z - m.z,
    L = hyp(dx, dz),
    k = Math.min(1, (v * 1.5 * dt) / (L || 1));
  m.x += dx * k;
  m.z += dz * k;
  const there = Math.abs(d) < .03 && L < .05;
  m.go = there ? 0 : v;
  if (!there && L > .004) m.a = Math.atan2(dx, dz);
  return there;
}
/** You put yourself to the shot; the others keep out of the way, across the table. */
function wait(f, m, o, dt) {
  if (m.way?.length) {
    go(m, 0, 1.4, dt);
    return;
  }
  const gap = turn(o.s, m.s);
  if (Math.abs(gap) < 2.6) go(m, o.s + (gap < 0 ? -1 : 1) * 3.4, o.go > 0 ? 2.6 : 1.5, dt);
  else m.go = 0;
  if (!m.go) m.a = Math.atan2(TABLE.x - m.x, TABLE.z - m.z);
}

/** Two of the customers take the table when it stands free. */
function locals(game) {
  const s = game.state,
    p = s.player,
    d = ROOMS.bar.door;
  if (SHUT.has('bar') || !(p.room === 'bar' || (!p.room && hyp(p.x - d.x, p.z - d.z) < 26)) || s.t < (s.poolNext ??= s.t + 6))
    return;
  s.poolNext = s.t + 25;
  if (p.room === 'bar' && hyp(p.x - TABLE.x, p.z - TABLE.z) < 3) return;
  const who = rivals(game).filter((id) => !BY_ID[id]);
  if (who.length >= 4) begin(game, [who[0], who[1]], 0);
}

/** One step. `input` has your aim (an angle, as the camera looks) and whether you are drawing the cue back. */
export function poolStep(game, dt, input = {}) {
  const s = game.state,
    f = s.pool,
    p = s.player;
  if (!f) return locals(game);
  if (!f.on) {
    if (p.room !== 'bar' && s.t > (f.gone ??= s.t + 30)) s.pool = null;
    else if (p.room === 'bar') {
      f.gone = s.t + 30;
      if (s.t > (f.again ??= s.t + 70)) s.pool = null;
    }
    return;
  }
  const me = you(f),
    out = (id) => {
      if (id === 'you') return false;
      const w = s.walkers.find((q) => q.id === id);
      return w
        ? !(w.shop?.room === 'bar' && w.shop.phase === 'pool') || w.down > 0 || w.flee > 0
        : !(s.npcs[id].inside && s.npcs[id].indoor?.room === 'bar') || s.npcs[id].indoor.out != null;
    };
  if (SHUT.has('bar')) return over(game, 'gone');
  if (me && (p.room !== 'bar' || p.hidden || chased(s) || p.car || p.move || s.ended)) return over(game, 'left');
  if (f.men.some((m) => out(m.id))) return over(game, 'gone');
  const m = f.men[f.turn],
    o = f.men[1 - f.turn],
    mine = m.id === 'you',
    c = f.balls[0];
  f.t += dt;
  if (o) wait(f, o, m, dt);
  if (f.phase === 'walk' || f.phase === 'aim') {
    if (mine) {
      if (!input.draw) f.free = true;
      if (!f.draw && Number.isFinite(input.aim)) f.aim = input.aim;
      const there = go(m, stance(c, f.aim), 3.2, dt, o?.s);
      if (there) f.phase = 'aim';
      else if (!f.draw) f.phase = 'walk';
      if (input.draw && f.free && (there || f.draw)) {
        f.up ??= 1;
        f.draw += f.up * dt * .85;
        if (f.draw >= 1) {
          f.draw = 1;
          f.up = -1;
        } else if (f.draw <= .04 && f.up < 0) {
          f.draw = .04;
          f.up = 1;
        }
        f.held = true;
      } else if (f.held && !input.draw) {
        f.held = false;
        f.up = 1;
        if (f.draw < .07) f.draw = 0;
        else shoot(game, f.draw);
      }
    } else {
      if (!f.plan) {
        f.plan = choose(game);
        f.look = 0;
      }
      f.aim = f.plan.aim;
      if (go(m, stance(c, f.aim), 2.1, dt, o?.s)) {
        f.phase = 'aim';
        f.look += dt;
        f.draw = clamp((f.look - .6) / .5, 0, 1) * f.plan.draw;
        if (f.look > 1.25) {
          f.plan = null;
          shoot(game, f.draw);
        }
      }
    }
    if (f.phase === 'aim') m.a = facing(f, m);
  } else if (f.phase === 'roll') {
    m.go = 0;
    run(f.balls, dt, (what, b, v, b2) => {
      if (what === 'click' && !f.first && (b.k === 'white' || b2.k === 'white')) f.first = b.k === 'white' ? b2.k : b.k;
      if (what === 'pot') f.sunk.push(b.k);
      if (v > .06) game.emit('ball', { what, k: b.k, v: +v.toFixed(2), x: TABLE.x + b.x, z: TABLE.z + b.z });
    });
    if (!moving(f.balls) || f.t > 14) {
      for (const b of f.balls) b.vx = b.vz = b.wx = b.wz = 0;
      f.free = false;
      settle(game);
    }
  }
  if (s.pool !== f || !f.on) return;
  for (const q of f.men) {
    if (q.id === 'you') {
      Object.assign(p, { x: q.x, z: q.z, a: q.a, vx: 0, vz: 0 });
      continue;
    }
    const b = body(s, q.id);
    Object.assign(b, { x: q.x, z: q.z, a: q.a });
    if (s.npcs[q.id]) {
      b.cue = true;
      b.path = null;
    } else b.moving = q.go > 0;
  }
}
/** Facing the hand that holds the front of the cue. */
const facing = (f, m) => {
  const c = f.balls[0],
    x = c.x - Math.sin(f.aim) * .24,
    z = c.z - Math.cos(f.aim) * .24;
  return Math.atan2(TABLE.x + x - m.x, TABLE.z + z - m.z);
};
function shoot(game, draw) {
  const f = game.state.pool,
    m = f.men[f.turn];
  f.on1 = f.men.length < 2 ? 'red yellow black' : m.k ? (left(f, m.k) ? m.k : 'black') : 'red yellow';
  f.shots++;
  f.first = null;
  f.sunk = [];
  f.phase = 'roll';
  f.t = 0;
  f.hit = draw;
  f.from = { x: f.balls[0].x, z: f.balls[0].z };
  f.draw = 0;
  const v = pace(draw);
  strike(f.balls[0], f.aim, v);
  game.emit('ball', { what: 'cue', v: +v.toFixed(2), x: TABLE.x + f.balls[0].x, z: TABLE.z + f.balls[0].z });
}
/** What the panel says about the frame you are in, or null. */
export function score(s) {
  const f = s.pool,
    m = f?.on && you(f);
  if (!m) return null;
  const o = f.men.find((q) => q.id !== 'you'),
    mine = f.men[f.turn] === m,
    n = (k) => `${left(f, k)} ${k}${left(f, k) === 1 || k === 'black' ? '' : 's'}`;
  if (!o)
    return {
      title: 'Practice',
      text: `${f.balls.filter((b) => b.k !== 'white' && !b.out).length} balls left, ${f.shots} ${f.shots === 1 ? 'shot' : 'shots'}.`,
    };
  const text = !m.k
    ? 'Nobody has a colour yet: pot a red or a yellow.'
    : `You: ${left(f, m.k) ? n(m.k) : 'on the black'}. ${nameOf(o.id)[0].toUpperCase()}${nameOf(o.id).slice(1)}: ${left(f, o.k) ? n(o.k) : 'on the black'}.`;
  return { title: mine ? 'Your shot' : `${nameOf(o.id)[0].toUpperCase()}${nameOf(o.id).slice(1)} to play`, text };
}
