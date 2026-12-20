// Small helpers shared by every screen.
import { BY_ID, JURORS } from '../core/cast.js';
import { KINDS, opinion } from '../core/mind.js';

const SVG = new Set(['svg', 'g', 'circle', 'line', 'path', 'rect', 'text', 'ellipse', 'title']);
/** h('button', { class: 'x', onclick }, 'Text', child) builds an element. Text is always inserted as text. */
export function h(tag, props = {}, ...kids) {
  const e = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
export const $ = (q) => document.querySelector(q);
export const fill = (e, ...kids) => {
  e.replaceChildren(...kids.flat(9).filter(Boolean));
  return e;
};
export const first = (id) =>
  id === 'player'
    ? 'you'
    : id === 'driver'
      ? 'a driver'
      : id === 'passer'
        ? 'a passer-by'
        : BY_ID[id].name
            .replace(/^(Dr\. Kofi|Warden) /, (m) => (m[0] === 'D' ? 'Dr. ' : ''))
            .split(' ')
            .slice(0, BY_ID[id].name.startsWith('Dr.') ? 2 : 1)
            .join(' ');
export const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export const isJuror = (id) => JURORS.includes(id);
export const clock = (hour) =>
  `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`;

export function stance(state, id) {
  const o = opinion(state, id);
  return o >= 45
    ? 'Would lie for you'
    : o >= 22
      ? 'Likes you'
      : o >= 5
        ? 'Friendly enough'
        : o > -10
          ? 'Undecided about you'
          : o > -35
            ? 'Does not trust you'
            : 'Wants you gone';
}
/** Who a person blames, in words a player can act on. */
export function blame(state, id) {
  const g = state.minds[id].guilt,
    top = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
  return { top, sure: g[top], player: g.player, clears: g.player < 0.34 };
}
/** How a story reached somebody: [who saw it, ..., this person]. */
export function chain(state, id, fact) {
  const out = [id];
  let at = id;
  for (let i = 0; i < 12; i++) {
    const b = state.minds[at]?.beliefs[fact];
    if (!b || b.src === 'saw' || b.src === 'player' || out.includes(b.src)) break;
    out.unshift((at = b.src));
    if (at === 'driver' || at === 'passer') break; /* the one who was robbed: a stranger, with no mind of their own here */
  }
  return out;
}
export const deed = (kind) =>
  KINDS[kind].text.replace('theirs', 'yours').replace('their', 'your').replace(/^is /, 'are ').replace(/^was /, 'were ');

/** A person's portrait, taken in the game by tools/portraits.mjs. The name is always written beside it. */
export const face = (id, size = 56) =>
  h('img', { src: `assets/faces/${id}.webp`, alt: '', width: size, height: size, class: 'face', 'aria-hidden': true });
