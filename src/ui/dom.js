// Small helpers shared by every screen.
import { BY_ID, JURORS } from '../core/cast.js';
import { KINDS, opinion } from '../core/mind.js';

const SVG = new Set(['svg', 'g', 'circle', 'line', 'path', 'rect', 'text', 'ellipse', 'title']);
/** h('button', { class: 'x', onclick }, 'Text', child) builds an element. Text is always inserted as text. */
export function h(tag, props = {}, ...kids) {
  const e = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
export const $ = (q) => document.querySelector(q);
export const fill = (e, ...kids) => { e.replaceChildren(...kids.flat(9).filter(Boolean)); return e; };
export const first = (id) => (id === 'player' ? 'you' : BY_ID[id].name.replace(/^(Dr\. Kofi|Warden) /, (m) => (m[0] === 'D' ? 'Dr. ' : '')).split(' ').slice(0, BY_ID[id].name.startsWith('Dr.') ? 2 : 1).join(' '));
export const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export const isJuror = (id) => JURORS.includes(id);
export const clock = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`;

export function stance(state, id) {
  const o = opinion(state, id);
  return o >= 45 ? 'Would lie for you' : o >= 22 ? 'Likes you' : o >= 5 ? 'Friendly enough' : o > -10 ? 'Undecided about you' : o > -35 ? 'Does not trust you' : 'Wants you gone';
}
/** Who a person blames, in words a player can act on. */
export function blame(state, id) {
  const g = state.minds[id].guilt, top = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
  return { top, sure: g[top], player: g.player, clears: g.player < 0.34 };
}
/** How a story reached somebody: [who saw it, ..., this person]. */
export function chain(state, id, fact) {
  const out = [id]; let at = id;
  for (let i = 0; i < 12; i++) {
    const b = state.minds[at]?.beliefs[fact]; if (!b || b.src === 'saw' || b.src === 'player' || out.includes(b.src)) break;
    out.unshift((at = b.src));
  }
  return out;
}
export const deed = (kind) => KINDS[kind].text.replace('theirs', 'yours').replace('their', 'your').replace(/^is /, 'are ').replace(/^was /, 'were ');

/** A small drawn portrait in the person's own colours. */
export function face(id, size = 56) {
  const p = BY_ID[id], [coat, skin, hair] = p?.look ?? ['#8b8f96', '#c99a78', '#3a2820'];
  return h('svg', { viewBox: '0 0 56 56', width: size, height: size, class: 'face', 'aria-hidden': true },
    h('rect', { width: 56, height: 56, rx: 10, fill: '#22304f' }), h('path', { d: 'M6 56c1-15 10-20 22-20s21 5 22 20z', fill: coat }), h('path', { d: 'M22 38l6 8 6-8-6-5z', fill: '#efe6d2' }),
    h('rect', { x: 24, y: 29, width: 8, height: 9, fill: skin }), h('ellipse', { cx: 28, cy: 23, rx: 9.5, ry: 11, fill: skin }), h('path', { d: 'M17.5 22c-1-11 5-14 10.5-14s11.500 3 10.500 14c-2-5-4-7-10.500-7s-8.500 2-10.500 7z', fill: hair }),
    p?.warden && h('path', { d: 'M14 16h28l-4-9H18z', fill: '#16263c' }), h('circle', { cx: 24, cy: 24, r: 1.3, fill: '#1a1512' }), h('circle', { cx: 32, cy: 24, r: 1.3, fill: '#1a1512' }));
}
