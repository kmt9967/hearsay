// What people tell each other at work, and in the evening over a drink. On the bus, too: whoever rides together (bus.js). Somebody who saw something on the way in (or out of the window, or in their dinner hour)
// tells it to the others who work there when they get round to it: another passer-by, who may tell somebody else in the street
// later, or one of the town's own people, who then believes it as far as they trust a colleague. It weakens each time it is told.
// The story's dice are not used.
import { CAST } from './cast.js';
import { atSite } from './crew.js';
import { dice } from './roads.js';

/** Where people sit together who do not work together. */
const COMPANY = new Set(['bar', 'cafe', 'diner', 'catch', 'grand']);
const EVERY = 1.5,
  CHANCE = .12,
  FADE = .8,
  LAST = 10 * 20;
const place = (w) =>
    w.ride?.phase === 'on'
      ? w.ride.bus
      : w.work === 'site' && atSite(w)
        ? 'site'
        : w.goal === w.work || (w.inside && COMPANY.has(w.goal))
          ? w.goal
          : null,
  there = (w) => place(w) && !w.path && !w.drive && !(w.down > 0) && !(w.flee > 0);
export function atWork(game, dt) {
  const s = game.state;
  s.workClock = (s.workClock ?? EVERY) - dt;
  if (s.workClock > 0 || !s.walkers) return;
  s.workClock = EVERY;
  const now = Math.floor(s.t / EVERY);
  for (const w of s.walkers) {
    const saw = w.saw,
      f = saw && s.facts[saw.fact];
    if (!f || saw.conf < .12 || s.t - saw.t > LAST || !there(w) || dice(+w.id.slice(1), now, 97) > CHANCE) continue;
    const conf = saw.conf * FADE,
      at = place(w);
    const one = CAST.find((c) => {
      const n = s.npcs[c.id],
        b = s.minds[c.id]?.beliefs[saw.fact];
      return n && n.goal === at && (c.work === at || n.inside) && !n.path && !n.riding && !(n.down > 0) && !(b && b.conf >= conf);
    });
    let mate = null;
    if (one) {
      const old = s.minds[one.id].beliefs[saw.fact];
      s.minds[one.id].beliefs[saw.fact] = {
        kind: f.kind,
        sev: old?.sev ?? (f.kind === 'knock' ? 3 : f.kind === 'shoplift' ? 1 : 2),
        good: false,
        conf,
        t: s.t,
        src: 'passer',
        hops: (saw.hops ?? 0) + 1,
        who: old?.who ?? null,
        coat: f.coat,
        hat: f.hat ?? null,
        paint: f.paint ?? null,
        ...(f.ride ? { ride: f.ride } : {}),
        settled: old?.settled,
      };
      w.saw = null;
    } else {
      mate = s.walkers.find((o) => o !== w && there(o) && place(o) === at && !o.saw && !o.knew?.includes(saw.fact));
      if (!mate) continue;
      mate.saw = { fact: saw.fact, t: s.t, conf, hops: (saw.hops ?? 0) + 1 };
      mate.knew = [...(mate.knew ?? []), saw.fact].slice(-6);
      w.chat = w.inside ? 0 : 3;
      mate.chat = mate.inside ? 0 : 3;
      w.knew = [...(w.knew ?? []), saw.fact].slice(-6);
      w.saw = null;
    }
    game.emit('worktalk', {
      from: w.id,
      to: one?.id ?? null,
      mate: mate?.id ?? null,
      fact: f.id,
      kind: f.kind,
      place: at,
      x: w.x,
      z: w.z,
    });
  }
}
