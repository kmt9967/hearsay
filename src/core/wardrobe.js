// What the SHOP sells, and what you have on. Coats keep their part in the story: a witness describes you by your coat, and
// now by your hat too, so a hat bought after the fact half hides you. The rest changes only how you look.
import { COATS } from './mind.js';

const C = (kind, id, label, price, tint, extra = {}) => ({ key: `${kind}:${id}`, kind, id, label, price, tint, ...extra });
export const KINDS = [
  ['coat', 'Coats'],
  ['shirt', 'Shirts'],
  ['trousers', 'Trousers'],
  ['shoes', 'Shoes'],
  ['hat', 'Hats'],
  ['outfit', 'Whole outfits'],
];
const COAT_TINT = { grey: '#6f7378', red: '#9c3a32', navy: '#283a5c', mustard: '#b8922e', green: '#3f5f45' };
export const ITEMS = [
  ...COATS.map((c) => C('coat', c, `${c[0].toUpperCase()}${c.slice(1)} coat`, 15, COAT_TINT[c])),
  C('shirt', 'white', 'White shirt', 6, '#e8e4da'),
  C('shirt', 'blue', 'Blue oxford shirt', 7, '#8fa8c8'),
  C('shirt', 'check', 'Red check shirt', 8, '#a4483e'),
  C('shirt', 'black', 'Black shirt', 7, '#25262a'),
  C('trousers', 'jeans', 'Blue jeans', 9, '#2f4561'),
  C('trousers', 'khaki', 'Khaki chinos', 9, '#a89470'),
  C('trousers', 'charcoal', 'Charcoal trousers', 11, '#3a3b3e'),
  C('trousers', 'brown', 'Brown cords', 10, '#5e4532'),
  C('shoes', 'brown', 'Brown boots', 8, '#5a3a24'),
  C('shoes', 'black', 'Black shoes', 8, '#16161a'),
  C('shoes', 'white', 'White canvas shoes', 6, '#d8d6d0'),
  C('hat', 'none', 'No hat', 0, null),
  C('hat', 'flat', 'Flat cap', 6, '#4a4a46'),
  C('hat', 'fedora', 'Fedora', 12, '#2f2a26'),
  C('hat', 'beanie', 'Wool beanie', 4, '#7a2e2e'),
  C('hat', 'cap', 'Baseball cap', 5, '#26425e'),
  C('outfit', 'dock', 'Dock worker: green coat, check shirt, jeans, boots, beanie', 36, '#3f5f45', {
    set: { coat: 'green', shirt: 'check', trousers: 'jeans', shoes: 'brown', hat: 'beanie' },
  }),
  C('outfit', 'office', 'Office: navy coat, white shirt, charcoal, black shoes', 40, '#283a5c', {
    set: { coat: 'navy', shirt: 'white', trousers: 'charcoal', shoes: 'black', hat: 'none' },
  }),
  C('outfit', 'sunday', 'Sunday best: grey coat, blue shirt, charcoal, fedora', 44, '#6f7378', {
    set: { coat: 'grey', shirt: 'blue', trousers: 'charcoal', shoes: 'black', hat: 'fedora' },
  }),
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.key, i]));
/** Haircuts: a shape and a colour, each with a price. 'kept' is what you came in with. */
export const HAIR = [
  ['kept', 'As it is', 0],
  ['crop', 'Short crop', 6],
  ['side', 'Side parting', 8],
  ['slick', 'Slicked back', 9],
  ['buzz', 'Buzz cut', 5],
  ['curls', 'Grown-out curls', 10],
];
export const HAIR_TINT = [
  ['natural', 'Natural', 0, null],
  ['black', 'Black', 4, '#141210'],
  ['brown', 'Chestnut', 4, '#4b2e1d'],
  ['grey', 'Silver', 6, '#9a9a96'],
  ['blond', 'Fair', 6, '#b8945a'],
];

/** What a new player wears and owns. Older saves get the same, kept in step with their coat. */
export function dress(p) {
  p.wear ??= { coat: p.coat ?? 'grey', shirt: 'white', trousers: 'jeans', shoes: 'brown', hat: 'none' };
  p.wear.coat = p.coat ?? p.wear.coat;
  p.owned ??= ['coat:' + p.wear.coat, 'shirt:white', 'trousers:jeans', 'shoes:brown', 'hat:none'];
  p.hair ??= { cut: 'kept', tint: 'natural' };
  p.hat = p.wear.hat === 'none' ? null : p.wear.hat;
  return p;
}
/** Buying (or putting on what you own). Returns the cost, or -1 when it cannot be done. */
export function buy(p, money, key) {
  const it = ITEM[key];
  if (!it) return -1;
  dress(p);
  const pieces = it.set ? Object.entries(it.set).map(([k, v]) => `${k}:${v}`) : [key],
    fresh = pieces.filter((q) => !p.owned.includes(q));
  const cost = it.set ? (fresh.length ? it.price : 0) : fresh.length ? it.price : 0;
  if (cost > money) return -1;
  for (const q of pieces) {
    if (!p.owned.includes(q)) p.owned.push(q);
    const [k, v] = q.split(':');
    p.wear[k] = v;
  }
  p.coat = p.wear.coat;
  p.hat = p.wear.hat === 'none' ? null : p.wear.hat;
  return cost;
}
export function cut(p, money, style, tint) {
  const a = HAIR.find((h) => h[0] === style),
    b = HAIR_TINT.find((h) => h[0] === tint);
  if (!a || !b) return -1;
  dress(p);
  const cost = (style === p.hair.cut ? 0 : a[2]) + (tint === p.hair.tint ? 0 : b[2]);
  if (cost > money) return -1;
  p.hair = { cut: style, tint };
  return cost;
}
