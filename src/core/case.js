// The fire on the ferry Marigold. One of four people set it; which one changes every game.
// Four independent ways to learn something true, and an alibi to be won from every wrong guess.
import { BY_ID, SUSPECTS } from './cast.js';
import { DOORS } from './city.js';
import { dist } from './rng.js';
import { sees } from './city.js';
import { opinion, witness } from './mind.js';

export const MOTIVE = {
  vane: {
    why: 'The Marigold was bleeding Vane Shipping dry.',
    mark: 'a cufflink with the Vane crest',
    ledger: 'a berth paid for by Vane Shipping, an hour before the fire',
  },
  crane: {
    why: 'Crane had been selling the same berth twice.',
    mark: 'a harbour-issue brass whistle',
    ledger: "a page cut out, in the harbourmaster's own hand",
  },
  dov: {
    why: "Dov's cable had failed inspection, and it was all aboard.",
    mark: 'a cable-works cutter with a burnt grip',
    ledger: 'forty drums of condemned cable, signed in by Dov Lazar',
  },
  sable: {
    why: 'Sable wrote the policy, and took a third of the payout.',
    mark: 'a fountain pen with S and F engraved on it',
    ledger: 'a policy on the Marigold dated the day before, sold by Sable Finch',
  },
};
export const CLUES = {
  ledger: { name: 'The berth ledger', how: 'Get into the Harbour Office at night, when nobody can see the door.' },
  witness: { name: 'What Ivo saw', how: 'Ivo the deckhand was aboard. He talks only to people he likes.' },
  salvage: { name: 'Something from the wreck', how: 'Search Pier 4 at low tide: 5 to 8 in the morning, or 16 to 19.' },
  tail: { name: 'A meeting in the dark', how: 'In the evening, follow the right suspect without being noticed.' },
};
export const lowTide = (h) => (h >= 5 && h < 8) || (h >= 16 && h < 19);

export function clueText(state, id) {
  const c = state.culprit,
    m = MOTIVE[c],
    name = BY_ID[c].name;
  return {
    ledger: `The ledger shows ${m.ledger}.`,
    witness: `Ivo saw ${name} come off the Marigold ten minutes before the smoke.`,
    salvage: `In the wreck you found ${m.mark}.`,
    tail: `${name} paid someone off behind the lamps, and said it was for the fire.`,
  }[id];
}

export class Case {
  constructor(game) {
    this.game = game;
  }
  get s() {
    return this.game.state;
  }
  has(id) {
    return this.s.clues.includes(id);
  }
  find(id) {
    if (this.has(id)) return;
    this.s.clues.push(id);
    this.game.emit('clue', { id, text: clueText(this.s, id) });
  }
  /** What can be done about the case where the player stands. */
  actions() {
    const s = this.s,
      you = s.player,
      h = this.game.hour(),
      out = [];
    if (you.car) return out;
    if (!this.has('ledger') && dist(you, DOORS.customs) < 3)
      out.push(
        h >= 20 || h < 5
          ? { id: 'ledger', label: 'Force the Harbour Office lock', hold: 3 }
          : { id: null, label: 'The Harbour Office is staffed until 20:00' },
      );
    if (!this.has('salvage') && dist(you, DOORS.wreck) < 7)
      out.push(
        lowTide(h)
          ? { id: 'salvage', label: `Search the wreck (${s.salvage}/3)`, hold: 2 }
          : { id: null, label: 'The wreck is under water. Low tide: 5-8 and 16-19' },
      );
    return out;
  }
  act(id) {
    const s = this.s;
    if (id === 'ledger') {
      witness(this.game, 'breakin', s.player);
      this.find('ledger');
    }
    if (id === 'salvage') {
      s.salvage++;
      this.game.emit('salvage', { n: s.salvage });
      if (s.salvage >= 3) this.find('salvage');
    }
  }
  update(dt) {
    const s = this.s,
      you = s.player,
      h = this.game.hour();
    if (Math.hypot(you.vx, you.vz) > 1) s.flags.stirred = s.t; // standing at home is not following anyone
    let best = null;
    if (h >= 17.5 && h < 23 && !you.car && s.t - (s.flags.stirred ?? -99) < 5)
      for (const id of SUSPECTS) {
        if (s.tailed.includes(id)) continue;
        const n = s.npcs[id];
        if (n.inside || n.riding || !(n.moving || n.chat > 0)) continue;
        const d = dist(n, you);
        if (d < 26 && d > 7 && sees(n, you) && (!best || d < best.d)) best = { id, d, n };
      }
    for (const id of SUSPECTS) if (id !== best?.id && s.tail[id] > 0) s.tail[id] = Math.max(0, s.tail[id] - dt * 0.35);
    s.tailing = best?.id ?? null;
    if (!best) return;
    // Being close and in front of them gives you away.
    const front = Math.cos(Math.atan2(you.x - best.n.x, you.z - best.n.z) - best.n.a) > 0.55;
    if (front && best.d < 13 && best.n.chat <= 0) s.notice += dt * (14 - best.d) * 0.09;
    else s.notice = Math.max(0, s.notice - dt * 0.25);
    if (s.notice >= 1) {
      s.notice = 0;
      s.tail[best.id] = 0;
      s.minds[best.id].favour -= 8;
      this.game.emit('noticed', { id: best.id });
      return;
    }
    s.tail[best.id] = (s.tail[best.id] ?? 0) + dt;
    if (s.tail[best.id] >= 22) {
      s.tailed.push(best.id);
      if (best.id === s.culprit) this.find('tail');
      else {
        s.alibis.push(best.id);
        this.game.emit('alibi', {
          id: best.id,
          text: `${BY_ID[best.id].name} spent the night of the fire at cards, and three people can say so.`,
        });
      }
    }
  }
  ivoWillTalk() {
    return opinion(this.s, 'ivo') >= 20;
  }
}
