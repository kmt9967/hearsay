// Everything in town that is written: shop boards, posters and street names, all painted on one picture.
import * as THREE from 'three';
import { HOURS, ROOM_IDS } from '../core/city.js';
import { STOPS } from '../core/bus.js';
import { PLATES } from '../core/doorsteps.js';

const SHOPS = [
  'HOBB & DAUGHTER, IRONMONGERS',
  'FINCH THE BAKER',
  'M. PELHAM, TAILOR',
  'SALT & SONS, CHANDLERS',
  'NEWS AND TOBACCO',
  'WIRELESS REPAIRS',
  'WHITLOW DRAPERY',
  'A. CRUMB, BUTCHER',
  'THE GREEN BASKET',
  'BOOTS MENDED',
  'COPPER KETTLE TEA ROOMS',
  'OLD TOWN PAWNBROKER',
  'HARBOUR CHEMIST',
  'SECOND-HAND BOOKS',
  'MADAME ORLA, HATS',
  'COAL AND COKE',
  'TWINE & TACKLE',
  'THE CLOCK DOCTOR',
  'BICYCLES FOR HIRE',
  'FRESH FISH DAILY',
  'LAUNDRY AND PRESSING',
  'PICTURE FRAMES',
  'SEEDS AND BULBS',
  'GROCER AND TEA DEALER',
];
const ROWS = ['COUNCIL ROW', 'CHAPEL STREET', 'LANTERN ROAD', 'MARKET STREET', 'FOUNDRY LANE', 'ROPE WALK', 'THE QUAY'],
  COLUMNS = [
    'WEST WALL',
    'PIER STREET',
    'COOPER LANE',
    'MIDDLE STREET',
    'BELL LANE',
    'FERRY STREET',
    'NET LANE',
    'CANNERY ROAD',
    'UNION AVENUE',
    'LINDEN STREET',
    'DUNE ROAD',
    'SEAVIEW AVENUE',
    'POINT ROAD',
    'EAST WALL',
  ];
const POSTERS = [
  ['#a8402c', '#f4e6c4', 'LANTERN|NIGHT', 'IN THE GARDENS', 'Speak up. Be heard.'],
  ['#1f4a58', '#f0e2bc', 'NIGHT|FERRY', 'EVERY EVENING', 'From the Ferry Pier'],
  ['#e4d6b0', '#20202a', 'MORNING|BELL', 'HEAR IT FIRST', 'Every morning'],
  ['#d09a34', '#2a1c14', 'MARROW|STOUT', 'DARK AS THE QUAY', 'Ask for it by name'],
  ['#e8ddc4', '#7a2420', 'TOWN|HEARING', 'COUNCIL HOUSE', 'All may attend'],
  ['#2f4a34', '#efe3c2', 'SPRING|SHOW', 'FLOWERS & FRUIT', 'Lantern Gardens'],
  ['#5a3048', '#f2dfc0', 'BRASS|BAND', 'SUNDAY AT THREE', 'On the Quay'],
  ['#ddd0ae', '#1d3550', 'MIND|YOUR WORDS', 'A RUMOUR TRAVELS', 'Think before you talk'],
  ['#234a60', '#f6e9c8', 'SALT|SOAP', 'WASHES WHITER', 'Two for a crown'],
  ['#c8bda0', '#33261c', 'ROOMS|TO LET', 'CLEAN AND QUIET', 'Apply within'],
];
const SIGNS = [
  ['FIRE STATION No. 1', '#8a1f18', '#f4ead8'],
  ['COUNTY COURTHOUSE', '#e9e2d0', '#2a2620'],
  ['GAS · OIL · SERVICE', '#1f5a8a', '#f4f1e8'],
  ['SALTMARROW MOTORS', '#20242c', '#e8c45a'],
  ['GRAND HOTEL', '#4a1e1a', '#efd9a0'],
  ['SEAVIEW MOTEL', '#1f6a78', '#fff2c8'],
  ['UNION BANK', '#e9e2d0', '#1d2e44'],
  ['FRESHWAY GROCERY', '#2f6a4a', '#f4f1e8'],
  ['MOONLIGHT DINER', '#c03a2a', '#fff6e2'],
  ['PARKING', '#1f4f9a', '#ffffff'],
  ['THE OYSTER SHACK', '#1d3a4a', '#f2e6c4'],
  ['SANDPIPER HOTEL', '#f4f0e6', '#2f7a86'],
  ['TYRES · REPAIRS', '#2a2c30', '#f2c040'],
  ['COLD STORAGE CO.', '#e9e4d8', '#6a2a20'],
  ['SALTMARROW LOOKOUT', '#4a3a2c', '#f2e6c4'],
  ['MAX. HEIGHT 2.4 m', '#f2c21a', '#1a1a1a'],
];
const HALTS = [...new Set(STOPS.map((q) => q.name))];
const W = 2048,
  H = 1600;
/** Where each piece stands on the picture: [x, y, width, height]. */
const shopAt = (k) => [(k % 2) * 512, (k >> 1) * 64, 512, 64],
  posterAt = (k) => [1030 + (k % 5) * 200, 4 + Math.floor(k / 5) * 270, 192, 262],
  plateAt = (k) => [(k % 8) * 256, 780 + (k >> 3) * 64, 250, 58];
const signAt = (k) => [(k % 4) * 512, 980 + (k >> 2) * 64, 512, 64],
  digitAt = (d) => [1040 + d * 48, 560, 44, 60],
  parkAt = () => [1540, 560, 60, 60],
  haltAt = (k) => [(k % 8) * 256, 1474 + (k >> 3) * 62, 252, 58],
  nameAt = (k) => [1030 + (k % 7) * 144, 626 + Math.floor(k / 7) * 74, 140, 70],
  hoursAt = (k) => [(k % 16) * 128, 1272 + (k >> 4) * 100, 124, 96];
const clock = (h) => {
  const q = Math.round(h) % 24;
  return q === 0 ? 'midnight' : q === 12 ? 'noon' : `${q % 12} ${q < 12 ? 'am' : 'pm'}`;
};
export const LABEL = {
  halt: (n) => haltAt(HALTS.indexOf(n)),
  bus: () => haltAt(15),
  sign: (k) => signAt(k),
  digit: (d) => digitAt(d),
  park: parkAt,
  name: (k) => nameAt(k),
  hours: (id) => hoursAt(ROOM_IDS.indexOf(id)),
  shop: (k) => shopAt(k % SHOPS.length),
  poster: (k) => posterAt(k % POSTERS.length),
  row: (j) => plateAt(j),
  column: (i) => plateAt(ROWS.length + i),
};

function paint(x) {
  const serif = '"Bricolage Grotesque Variable", Georgia, serif',
    fit = (t, size, wide, face) => {
      for (;;) {
        x.font = face.replace('$', size);
        const w = x.measureText(t).width;
        if (w <= wide || size <= 9) return;
        size = Math.max(9, Math.min(size - 1, Math.floor((size * wide) / w) + 1));
      }
    }; /* the largest size that fits, from 9 up: nearly there in one leap, then a step at a time */
  x.clearRect(0, 0, W, H);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  SHOPS.forEach((t, k) => {
    const [a, b, w, h] = shopAt(k);
    x.fillStyle = ['#f0dfae', '#ece6d6', '#e2c27a'][k % 3];
    fit(t, 46, w - 24, k % 4 === 1 ? 'italic 700 $px Georgia, serif' : `700 $px ${serif}`);
    x.fillText(t, a + w / 2, b + h / 2 + 2);
  });
  POSTERS.forEach(([paper, ink, big, mid, small], k) => {
    const [a, b, w, h] = posterAt(k);
    x.fillStyle = paper;
    x.fillRect(a, b, w, h);
    x.strokeStyle = ink;
    x.lineWidth = 3;
    x.strokeRect(a + 8, b + 8, w - 16, h - 16);
    x.fillStyle = ink;
    big.split('|').forEach((t, n) => {
      fit(t, 52, w - 34, `800 $px ${serif}`);
      x.fillText(t, a + w / 2, b + 46 + n * 46);
    });
    x.globalAlpha = .85;
    x.beginPath();
    if (k % 3 === 0) x.arc(a + w / 2, b + 154, 26, 0, 7);
    else if (k % 3 === 1) {
      x.moveTo(a + 40, b + 176);
      x.lineTo(a + w / 2, b + 128);
      x.lineTo(a + w - 40, b + 176);
    } else x.rect(a + 34, b + 136, w - 68, 34);
    x.fill();
    x.globalAlpha = 1;
    fit(mid, 24, w - 34, `700 $px ${serif}`);
    x.fillText(mid, a + w / 2, b + 204);
    fit(small, 18, w - 34, 'italic 400 $px Georgia, serif');
    x.fillText(small, a + w / 2, b + 232);
    for (let n = 0; n < 90; n++) {
      x.fillStyle = n % 2 ? 'rgba(30,22,14,.05)' : 'rgba(255,250,235,.06)';
      x.fillRect(a + ((n * 71) % (w - 30)), b + ((n * 113) % (h - 24)), 8 + ((n * 7) % 24), 3 + ((n * 5) % 20));
    } // rain and sun have been at it
  });
  SIGNS.forEach(([t, bg, ink], k) => {
    const [a, b, w, h] = signAt(k);
    x.fillStyle = bg;
    x.fillRect(a, b, w, h);
    x.fillStyle = ink;
    fit(t, 42, w - 30, `800 $px ${serif}`);
    x.fillText(t, a + w / 2, b + h / 2 + 2);
  });
  for (let d = 0; d < 10; d++) {
    const [a, b, w, h] = digitAt(d);
    x.fillStyle = '#f3efe4';
    x.fillRect(a, b, w, h);
    x.fillStyle = '#1c1a18';
    fit(String(d), 50, w - 6, `700 $px ${serif}`);
    x.fillText(String(d), a + w / 2, b + h / 2 + 3);
  }
  {
    const [a, b, w, h] = parkAt();
    x.fillStyle = '#1f4f9a';
    x.fillRect(a, b, w, h);
    x.fillStyle = '#ffffff';
    x.font = `800 50px ${serif}`;
    x.fillText('P', a + w / 2, b + h / 2 + 3);
  }
  PLATES.forEach(({ names }, k) => {
    const [a, b, w, h] = nameAt(k);
    x.fillStyle = '#b8924a';
    x.fillRect(a, b, w, h);
    x.strokeStyle = '#5a4218';
    x.lineWidth = 3;
    x.strokeRect(a + 4, b + 4, w - 8, h - 8);
    x.fillStyle = '#2a1e0c';
    names.forEach((t, i) => {
      fit(t, names.length > 1 ? 23 : 30, w - 22, `700 $px ${serif}`);
      x.fillText(t, a + w / 2, b + h / 2 + 1 + (i - (names.length - 1) / 2) * 25);
    });
  }); // brass, by the front door of whoever lives there
  ROOM_IDS.forEach((id, k) => {
    const [a, b, w, h] = hoursAt(k),
      [from, to] = HOURS[id] ?? [0, 48],
      all = to - from >= 24;
    x.fillStyle = '#1f3a34';
    x.fillRect(a, b, w, h);
    x.strokeStyle = '#e8dfc4';
    x.lineWidth = 2;
    x.strokeRect(a + 5, b + 5, w - 10, h - 10);
    x.fillStyle = '#f2ead2';
    fit('OPEN', 30, w - 24, `800 $px ${serif}`);
    x.fillText('OPEN', a + w / 2, b + 27);
    fit(all ? 'day and night' : clock(from), 23, w - 20, `700 $px ${serif}`);
    x.fillText(all ? 'day' : clock(from), a + w / 2, b + 53);
    x.fillText(all ? 'and night' : `to ${clock(to)}`, a + w / 2, b + 77);
  }); // on the wall by each door, from the same hours the door keeps
  [...HALTS, 'BUS'].forEach((t, k) => {
    const [a, b, w, h] = t === 'BUS' ? haltAt(15) : haltAt(k);
    x.fillStyle = t === 'BUS' ? '#24605e' : '#efe8d2';
    x.fillRect(a, b, w, h);
    x.fillStyle = t === 'BUS' ? '#f7efd8' : '#1f4f4d';
    fit(t === 'BUS' ? t : t.replace(/^the /, '').toUpperCase(), t === 'BUS' ? 46 : 32, w - 22, `800 $px ${serif}`);
    x.fillText(t === 'BUS' ? t : t.replace(/^the /, '').toUpperCase(), a + w / 2, b + h / 2 + 2);
  });
  [...ROWS, ...COLUMNS].forEach((t, k) => {
    const [a, b, w, h] = plateAt(k);
    x.fillStyle = '#e9e4d4';
    x.fillRect(a, b, w, h);
    x.strokeStyle = '#1c2a3a';
    x.lineWidth = 4;
    x.strokeRect(a + 5, b + 5, w - 10, h - 10);
    x.fillStyle = '#1c2a3a';
    fit(t, 32, w - 30, `700 $px ${serif}`);
    x.fillText(t, a + w / 2, b + h / 2 + 2);
  });
}

/** How brightly each of SIGNS is lit at night: the ones with neon or lamps behind them, and nothing on a courthouse or a height limit. */
const LITUP = [0, 0, 1.5, 1.3, 1.5, 2.6, .5, 1.5, 2.6, .9, 1.7, 1.9, 1.1, 0, 0, 0];
export function labelMaterial(grounded) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d'),
    map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  paint(x);
  document.fonts?.load('700 46px "Bricolage Grotesque Variable"').then(
    () => {
      paint(x);
      map.needsUpdate = true;
    },
    () => {},
  );
  return grounded(
    new THREE.MeshLambertMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      { vec2 at = vec2(vMapUv.x * ${W}., (1. - vMapUv.y) * ${H}.); float lit = 0.;
        if (at.y > 980. && at.y < 1236.) { float up[16] = float[16](${LITUP.map((v) => v.toFixed(2)).join(', ')}); lit = up[int(at.x / 512.) + 4 * int((at.y - 980.) / 64.)]; float ink = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); lit *= .22 + .78 * smoothstep(.45, .85, ink); }
        else if (at.x < 1024. && at.y < 780.) lit = .55;      // a lamp over the board
        totalEmissiveRadiance += diffuseColor.rgb * lit * uNight; }`,
      );
    },
  );
}
/** One mesh for all the writing in a block. Each entry: four corners from the lower left round to the upper left, and its place on the picture. */
export function letter(list, material) {
  const v = [],
    u = [],
    n = [];
  for (const [a, b, c, d, [x, y, w, h]] of list) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
      q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      l = Math.hypot(...q);
    for (const p of [a, b, c, a, c, d]) v.push(...p);
    for (let k = 0; k < 6; k++) n.push(q[0] / l, q[1] / l, q[2] / l);
    const u0 = x / W,
      u1 = (x + w) / W,
      v0 = 1 - (y + h) / H,
      v1 = 1 - y / H;
    u.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  const g = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)),
    m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}
