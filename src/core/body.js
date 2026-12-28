// Your body when it leaves the ground, or the ground leaves it: jumps, vaults and climbs, falls and how you land, and
// tumbling after a bad fall or a jump from a moving car until you stop and get back up. Plain arithmetic on the fixed game
// step: the same keys give the same result every time, and none of it uses the story's dice.
// How it looks (the stride in the air, bent knees, the roll, the limp body) is the renderer's business: it reads p.move.
import { depthAt, RAFT, STAND, SWIM } from './bay.js';
import { collide, groundAt } from './city.js';
import { homeAt } from './homes.js';
import { stepAt } from './steps.js';
import { floorAt, nearby, overlap } from './solids.js';

/** How wide you are between the furniture and through the doors of a house. */
export const INDOORS = .3;
export const GRAVITY = 15,
  R = .45,
  STEP_UP = .25,
  JUMP = 4.8,
  TALL = 1.85;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  ease = (u) => u * u * (3 - 2 * u);

/** How high above the street the thing under you is: 0 on the street, or the top of the bench or crate you stand on. */
export function support(p, reach = STEP_UP) {
  const g = groundAt(p.x, p.z),
    top = floorAt(p.x, p.z, g + p.h + reach);
  return Math.max(0, top - g);
}
const feet = (p) => groundAt(p.x, p.z) + p.h;
const airborne = (p) => p.vy > 0 || p.h > support(p, .02) + .005;

/** Moves you a little at a time and keeps you out of walls, props and cars. Returns how hard you hit something, along the push. */
function travel(game, p, dt, grounded) {
  const n = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vz) * dt) / .2));
  let worst = 0;
  for (let k = 0; k < n; k++) {
    const from = homeAt(p.x, p.z),
      g0 = groundAt(p.x, p.z),
      x = p.x + (p.vx * dt) / n,
      z = p.z + (p.vz * dt) / n;
    p.x = x;
    p.z = z;
    const wide = from ? INDOORS : R;
    collide(p, wide, (homeAt(x, z) === from ? feet(p) : g0 + p.h) + (grounded ? STEP_UP : 0));
    if (!from) for (const c of [...game.state.cars, ...game.state.traffic]) game.bodyOut(p, R, c);
    if (homeAt(p.x, p.z) !== from)
      p.h = Math.max(
        0,
        p.h + g0 - groundAt(p.x, p.z),
      ); /* over the threshold: the porch is a thing you stand on, the floor behind it is ground */
    const dx = p.x - x,
      dz = p.z - z,
      d = Math.hypot(dx, dz);
    if (d > 1e-5) {
      const nx = dx / d,
        nz = dz / d,
        into = -(p.vx * nx + p.vz * nz);
      if (into > 0) {
        p.vx += nx * into;
        p.vz += nz * into;
        worst = Math.max(worst, into);
      }
    } // lose the speed that went into it
  }
  return worst;
}

/** Hurt the body: health goes down by n (of 100), and the town's clinic is where you wake if it reaches nothing. */
export function hurt(game, p, n) {
  if (n <= 0) return;
  p.hp = clamp((p.hp ?? 100) - n, 0, 100);
  p.hurtAt = game.state.t;
  game.emit('hurt', { n: Math.round(n), hp: Math.round(p.hp) });
}

/** On the ground again after falling this fast. What follows depends on how hard, and how fast you were going. */
function land(game, p, vi) {
  if (p.h < .3 && depthAt(p.x, p.z) > .9) {
    p.vy = 0;
    game.emit('plunge', { v: vi, x: p.x, z: p.z });
    return;
  } // water takes a fall
  const hs = Math.hypot(p.vx, p.vz);
  p.vy = 0;
  if (vi < 5.6) return game.emit('land', { hard: 0 }); // an ordinary jump
  if (vi < 7.5) {
    p.move = { kind: 'knees', t: 0, len: .22 + (vi - 5.6) * .14 };
    return game.emit('land', { hard: 1 });
  } // knees bend to take it
  if (vi < 10) {
    if (hs > 4) {
      p.move = { kind: 'roll', t: 0, len: .85 };
      hurt(game, p, (vi - 7.5) * 2);
    } // fast and forward: roll out of it
    else {
      p.move = { kind: 'knees', t: 0, len: .7 };
      hurt(game, p, (vi - 7) * 6);
    }
    return game.emit('land', { hard: 2 });
  }
  if (vi < 12.5 && hs > 4.5) {
    p.move = { kind: 'roll', t: 0, len: 1 };
    hurt(game, p, (vi - 8) * 6);
    return game.emit('land', { hard: 3 });
  }
  if (vi < 12.5) {
    p.move = { kind: 'stumble', t: 0, len: 1.4 };
    hurt(game, p, (vi - 7) * 7);
    return game.emit('land', { hard: 3 });
  }
  tumble(game, p, (vi - 8) * 8);
  game.emit('land', { hard: 4 });
}

/** Down and out of control: slide and roll until friction stops you, lie a moment, then get up. */
export function tumble(game, p, harm = 0) {
  p.move = { kind: 'tumble', t: 0, still: 0, lie: .9 + harm / 22 };
  hurt(game, p, harm);
}

/** Something in front low enough to go over: a vault if there is room beyond it, a climb onto it if there is not. */
function overThing(game, p, dx, dz) {
  const f = feet(p);
  let best = null;
  for (const o of nearby(p.x + dx, p.z + dz, 1.3)) {
    if (o.top - f < .3 || o.top - f > 1.3 || o.top - groundAt(o.x, o.z) >= TALL) continue; // too low to bother, too high, or a post cut off at head height
    for (let a = .3; a <= 1.25; a += .1) {
      const q = { x: p.x + dx * a, z: p.z + dz * a };
      if (overlap(q, .12, o)) {
        if (!best || a < best.at) best = { o, at: a };
        break;
      }
    }
  }
  if (!best) return null;
  const { o } = best,
    thick = o.r !== undefined ? o.r * 2 : 2 * (Math.abs(dx * o.c - dz * o.s) * o.w + Math.abs(dx * o.s + dz * o.c) * o.d); // how far across it is, this way
  const far = { x: p.x + dx * (best.at + thick + R + .15), z: p.z + dz * (best.at + thick + R + .15) },
    test = { ...far };
  collide(test, R, groundAt(far.x, far.z) + STEP_UP);
  const clear =
    Math.hypot(test.x - far.x, test.z - far.z) < .05 &&
    !game.state.cars.concat(game.state.traffic).some((c) => game.bodyOut({ ...far }, R, c));
  const top = o.top - groundAt(p.x, p.z);
  const L = best.at + thick + R + .15,
    over = [clamp((best.at - .34) / L, .12, .6), clamp((best.at + thick + .34) / L, .4, .9)]; // the stretch where the body is above it
  if (clear && thick < 1.3)
    return {
      kind: 'vault',
      t: 0,
      len: .42 + thick * .25 + (o.top - f) * .2,
      from: { x: p.x, z: p.z, h: p.h },
      to: { ...far, h: 0 },
      top: top + .1,
      over,
      speed: Math.max(2.6, Math.hypot(p.vx, p.vz)),
    };
  const on = {
      x: p.x + dx * (best.at + Math.min(thick, .9) * .5 + .12),
      z: p.z + dz * (best.at + Math.min(thick, .9) * .5 + .12),
    },
    g = groundAt(on.x, on.z);
  if (floorAt(on.x, on.z, o.top + .01) < o.top - .02) return null; // nowhere to stand up there
  return {
    kind: 'climb',
    t: 0,
    len: .55 + (o.top - f) * .45,
    from: { x: p.x, z: p.z, h: p.h },
    to: { ...on, h: o.top - g },
    top: o.top - g,
    speed: 0,
  };
}

/** One game step on foot. Called by Game.walk. */
export function onFoot(game, dt, { x = 0, z = 0, run = false, jump = false }) {
  const p = game.state.player,
    s = game.state;
  p.h ??= 0;
  p.vy ??= 0;
  p.hp ??= 100;
  const pressed = jump && !game.jumping;
  game.jumping = jump;
  if (p.hp < 100 && s.t - (p.hurtAt ?? -1e9) > 20) p.hp = Math.min(100, p.hp + dt * .25); // heals slowly once you have been left alone a while
  if (p.move) return moving(game, p, dt, { x, z });
  const deep = depthAt(p.x, p.z),
    wade = p.h < .3 ? Math.min(1, deep / 1.1) : 0;
  if (inSea(game, p, deep) && p.h < .3) return swim(game, p, dt, { x, z, run, pressed });
  const m = Math.hypot(x, z),
    air = airborne(p),
    running = run && m > .1 && p.wind > 0;
  p.wind = clamp(p.wind + dt * (running ? -0.11 : 0.16), 0, 1);
  const top =
      (running ? (p.wind > 0.02 ? 6.6 : 4) : 3.9) *
      (p.hp < 30 ? .75 : 1) *
      (!air && p.lv > .2 && stepAt(p.x, p.z, p.lv) ? .36 : 1) *
      (1 - .6 * wade),
    /* stairs take longer, and so does water about your legs */ k = Math.min(1, dt * (air ? 1.1 : 12)); // in the air you keep the speed you left the ground with
  p.vx += ((m ? x / Math.max(1, m) : 0) * top - p.vx) * k * (air && !m ? 0 : 1);
  p.vz += ((m ? z / Math.max(1, m) : 0) * top - p.vz) * k * (air && !m ? 0 : 1);
  if (pressed && !air && wade < .75) {
    const len = Math.hypot(p.vx, p.vz),
      dx = m > .1 ? x / m : len > .5 ? p.vx / len : Math.sin(p.a),
      dz = m > .1 ? z / m : len > .5 ? p.vz / len : Math.cos(p.a);
    const over = (m > .1 || len > .5) && overThing(game, p, dx, dz);
    if (over) {
      p.move = over;
      p.a = Math.atan2(dx, dz);
      game.emit(over.kind, {});
      return moving(game, p, 0, {});
    }
    p.vy = JUMP + Math.min(.4, len * .05);
    p.from = feet(p);
    game.emit('jump', {}); // a run-up adds a little height, and all of its length
  }
  if (m > .1) p.a = turnTo(p.a, Math.atan2(x, z), dt * (air ? 2.5 : 12));
  s.stats.walked += Math.hypot(p.vx, p.vz) * dt;
  travel(game, p, dt, !air);
  if (full(p) && depthAt(p.x, p.z) > .95) {
    const z0 = p.z;
    p.z -= (depthAt(p.x, p.z) - .95) / .0957;
    p.vz = Math.min(0, p.vz);
    if (z0 - p.z > 1e-4 && s.t - (s.flags.armsAt ?? -99) > 30) {
      s.flags.armsAt = s.t;
      game.emit('armsFull', {});
    }
  } // you wade no deeper with your arms full
  vertical(game, p, dt);
}

// ---- In the sea. ----
/** Something in your hands that you will not let go of. */
export const full = (p) => !!(p.cargo || p.basket || p.tray || p.can > 0);
/** Swimming or not: out of your depth, or not yet back in it. Also keeps the time you were last in the water, for how you look and what people say. */
function inSea(game, p, deep) {
  if (deep > .45 && p.h < .3) {
    p.dunk = Math.max(p.dunk ?? 0, Math.min(1, deep / 1.2));
    p.seaAt = game.state.t;
  } else if (deep < .12 && p.dunk > .5) {
    p.soakedAt = game.state.t;
    p.dunk = 0;
    game.emit('ashore', {});
  } // out again: it runs off you
  const was = !!p.swim;
  if (p.h < .3) p.swim = deep > (was ? STAND : SWIM) && !full(p);
  if (p.swim && !was) {
    if (p.vy < -1) game.emit('plunge', { v: -p.vy, x: p.x, z: p.z });
    game.emit('swim', {});
  }
  return p.swim;
}
/** One step in water too deep to stand in. Slowly you keep your head up; with the run key you strike out, for as long as your breath holds. */
function swim(game, p, dt, { x, z, run, pressed }) {
  const s = game.state,
    m = Math.hypot(x, z),
    fast = run && m > .1 && p.wind > 0,
    sea = game.weather().sea ?? .2;
  p.wind = clamp(p.wind + dt * (fast ? -.07 : m > .1 ? .05 : .1), 0, 1);
  p.stroke = fast;
  if (pressed && upRaft(game, p)) return;
  const top = fast ? 2 : 1.15,
    k = Math.min(1, dt * 2.6),
    n = Math.max(1, m);
  p.vx += ((m ? x / n : 0) * top - p.vx) * k;
  p.vz += ((m ? z / n : 0) * top - .5 * Math.max(0, sea - .45) - p.vz) * k; // a heavy sea sets towards the beach
  if (m > .1) p.a = turnTo(p.a, Math.atan2(x, z), dt * 3.2);
  s.stats.swum = (s.stats.swum ?? 0) + Math.hypot(p.vx, p.vz) * dt;
  travel(game, p, dt, false);
  p.h = 0;
  p.vy = 0;
  inSea(game, p, depthAt(p.x, p.z));
}
/** Close enough to the raft to get hold of it: its nearest edge, or null. */
export function raftEdge(p) {
  const dx = clamp(p.x, RAFT.x - RAFT.w, RAFT.x + RAFT.w),
    dz = clamp(p.z, RAFT.z - RAFT.d, RAFT.z + RAFT.d),
    d = Math.hypot(p.x - dx, p.z - dz);
  if (d > 1.1) return null;
  return {
    x: clamp(p.x, RAFT.x - RAFT.w + .5, RAFT.x + RAFT.w - .5),
    z: clamp(p.z, RAFT.z - RAFT.d + .5, RAFT.z + RAFT.d - .5),
  };
}
/** Up out of the water onto the raft. */
export function upRaft(game, p) {
  const to = p.swim && raftEdge(p);
  if (!to) return false;
  const h = RAFT.top - groundAt(to.x, to.z);
  p.a = Math.atan2(to.x - p.x, to.z - p.z);
  p.swim = false;
  p.move = { kind: 'climb', wet: true, t: 0, len: 1.25, from: { x: p.x, z: p.z, h: 0 }, to: { ...to, h }, top: h, speed: 0 };
  p.soakedAt = game.state.t;
  game.emit('climb', {});
  return true;
}

/** Gravity, falling off edges, stepping up onto low things, and landing. */
function vertical(game, p, dt) {
  const floor = support(p, p.vy > 0 || p.h > support(p, .02) + .005 ? .02 : STEP_UP);
  if (p.vy !== 0 || p.h > floor + .005) {
    // still falling, even if a hair above the ground
    if (p.from === undefined) p.from = feet(p);
    p.vy -= GRAVITY * dt;
    p.h += p.vy * dt;
    p.peak = Math.max(p.peak ?? -1, feet(p));
    if (p.h <= floor) {
      const vi = -p.vy;
      p.h = floor;
      p.peak = undefined;
      p.from = undefined;
      if (p.move?.kind === 'tumble') {
        p.vy = vi > 3 ? vi * .22 : 0;
        if (vi > 6) hurt(game, p, (vi - 6) * 4);
      } else land(game, p, vi);
    }
  } else {
    p.h = floor;
    p.vy = 0;
  }
}

/** Vault, climb, roll, knees, stumble, tumble: the body runs the show for a moment, not the keys. */
function moving(game, p, dt, { x, z }) {
  const mv = p.move;
  mv.t += dt;
  const u = clamp(mv.t / (mv.len || 1), 0, 1);
  if (mv.kind === 'vault' || mv.kind === 'climb') {
    const a = mv.from,
      b = mv.to,
      e = mv.kind === 'climb' ? ease(clamp((u - .35) / .65, 0, 1)) : ease(u);
    p.x = a.x + (b.x - a.x) * e;
    p.z = a.z + (b.z - a.z) * e;
    const rise = mv.kind === 'climb' ? clamp(u / .55, 0, 1) : 0;
    const [u0, u1] = mv.over ?? [.3, .7],
      up = mv.top - a.h,
      down = mv.top - b.h;
    p.h =
      mv.kind === 'climb'
        ? a.h + (b.h - a.h) * ease(rise)
        : e < u0
          ? a.h + up * Math.sin(((e / u0) * Math.PI) / 2)
          : e > u1
            ? mv.top - down * (1 - Math.cos((((e - u1) / (1 - u1)) * Math.PI) / 2))
            : mv.top; // up, over, down
    p.vx = p.vz = p.vy = 0;
    if (u >= 1) {
      p.move = null;
      p.h = b.h;
      const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.vx = ((b.x - a.x) / d) * mv.speed;
      p.vz = ((b.z - a.z) / d) * mv.speed;
      game.emit('land', { hard: 0 });
    }
    return;
  }
  if (mv.kind === 'tumble') {
    const air = airborne(p),
      sp = Math.hypot(p.vx, p.vz);
    if (!air && sp > 0) {
      const lose = Math.min(sp, dt * (sp > 6 ? 9 : 6.5));
      p.vx -= (p.vx / sp) * lose;
      p.vz -= (p.vz / sp) * lose;
    } // the street takes the speed off
    const hit = travel(game, p, dt, false);
    if (hit > 3) {
      hurt(game, p, (hit - 3) * 5);
      game.emit('thud', { v: hit });
    }
    vertical(game, p, dt);
    if (Math.hypot(p.vx, p.vz) < .25 && !airborne(p)) {
      p.vx = p.vz = 0;
      mv.still += dt;
    } else mv.still = 0;
    if (mv.still > mv.lie && !mv.up) {
      mv.up = mv.t;
      game.emit('getup', {});
    }
    if (mv.up && mv.t - mv.up > 1.5) p.move = null;
    return;
  }
  const keep = mv.kind === 'roll' ? .55 : mv.kind === 'knees' ? .2 : .35; // roll, knees, stumble: slow to a stop
  const sp = Math.hypot(p.vx, p.vz),
    want = sp * (1 - (1 - keep) * Math.min(1, dt / Math.max(.2, mv.len - mv.t + dt)));
  if (sp > 0) {
    p.vx *= want / sp;
    p.vz *= want / sp;
  }
  travel(game, p, dt, true);
  vertical(game, p, dt);
  if (u >= 1) p.move = null;
}

const turnTo = (a, b, k) => {
  let d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + clamp(d, -k, k);
};
