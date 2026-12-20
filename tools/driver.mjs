// A careful driver for filming: a way along the streets, and the pedals to follow it.
import { PITCH } from '../src/core/city.js';
const L = 1.4,
  mid = (v) => Math.round((v - 6) / PITCH) * PITCH + 6;
/** Roads between two points in the right-hand lane: on to a corner, along the cross street, then the last stretch. `ahead` is 1 if the car faces east now, -1 if west. Ends close to whoever waits on the pavement. */
export const roadTo = ([x0, z0], [x1, z1], ahead = 0) => {
  const za = mid(z0),
    zb = mid(z1),
    near = (z) => zb + Math.max(-2.2, Math.min(2.2, z - zb)),
    same = za === zb && (!ahead || Math.sign(x1 - x0) === ahead),
    e1 = ahead || Math.sign(x1 - x0) || 1;
  if (same)
    return [
      [x0, z0],
      [x1 - 12 * e1, za + L * e1],
      [x1 - 2 * e1, near(z1)],
    ];
  const down = Math.sign(zb - za) || 1;
  let xs = mid((x0 + x1) / 2);
  if ((xs - x0) * e1 < 8) {
    xs = mid(x0);
    while ((xs - x0) * e1 < 8) xs += PITCH * e1;
  }
  const e2 = Math.sign(x1 - xs) || 1;
  return [
    [x0, z0],
    [xs - L * down, za + L * e1],
    [xs - L * down, zb + L * e2],
    [x1 - 12 * e2, zb + L * e2],
    [x1 - 2 * e2, near(z1)],
  ];
};
/** One frame of driving along trip.way: keeps right, slows for bends, stops for whoever is in the way. Runs in the page too, so it uses nothing from outside. */
export function pedals(g, trip) {
  const { way } = trip,
    c = g.car(g.state.player.car),
    turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (;;) {
    const [ax, az] = way[trip.k - 1],
      [bx, bz] = way[trip.k],
      len = Math.hypot(bx - ax, bz - az) || 1,
      ux = (bx - ax) / len,
      uz = (bz - az) / len,
      f = (c.x - ax) * ux + (c.z - az) * uz,
      left = len - f,
      last = trip.k === way.length - 1;
    if (left < (last ? 1.5 : 4.5)) {
      if (last) {
        trip.there = Math.abs(c.v) < .6;
        return { x: 0, z: c.v > .4 ? .7 : 0, brake: true };
      }
      trip.k++;
      continue;
    }
    const t = Math.min(len, f + 6 + c.v * .35),
      off = turn(Math.atan2(ax + ux * t - c.x, az + uz * t - c.z) - c.a),
      top = Math.min(13.5, last ? 1.2 + left * .55 : 5.4 + Math.max(0, left - 5) * .5, Math.abs(off) > .35 ? 5 : 99);
    const inWay = [
      ...g.state.traffic,
      ...g.state.cars,
      ...Object.values(g.state.npcs).filter((n) => !n.inside && !n.riding),
    ].some((o) => {
      if (o === c) return false;
      const x = o.x - c.x,
        z = o.z - c.z,
        fwd = x * Math.sin(c.a) + z * Math.cos(c.a);
      return fwd > 1 && fwd < 4 + c.v && Math.abs(x * Math.cos(c.a) - z * Math.sin(c.a)) < 1.5;
    });
    return {
      x: Math.max(-1, Math.min(1, -off * 2.4)),
      z: inWay ? (c.v > .3 ? .9 : 0) : c.v < top - .4 ? -1 : c.v > top + .8 ? .6 : -.25,
      brake: false,
    };
  }
}
