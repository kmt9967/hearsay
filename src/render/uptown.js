// Uptown and the town's trades: the yards of the detached houses on the hill (lawns, picket fences, drives, garages, porches,
// mailboxes with their numbers), and the courthouse, fire station, filling station, car dealer and car park.
// Whatever stands in the way is marked with m.hold(), so tools/solids.mjs makes it solid in the rules too.
import { BUILDINGS, LANDMARK, ROAD, blockRect } from '../core/city.js';
import { LABEL } from './lettering.js';
import { shade } from './mesh.js';

const Y = .14,
  WHITE = '#f4f1e8',
  LAWN = '#9bbd6a',
  HEDGE = '#4f6e3a';
const flat = (m, x0, z0, x1, z1, y, mat, t) => {
  if (x1 > x0 && z1 > z0) m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], mat, t);
};

/** A picket fence from x0 to x1 along z, skipping the gaps. */
function pickets(m, x0, x1, z, gaps, far) {
  const runs = [];
  let a = x0;
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (g0 > a) runs.push([a, g0]);
    a = Math.max(a, g1);
  }
  if (x1 > a) runs.push([a, x1]);
  for (const [p, q] of runs) {
    if (q - p < .3) continue;
    m.hold('fence', (p + q) / 2, z, 0, () => {
      if (far) {
        m.box(p, Y, z - .03, q, Y + .95, z + .03, 'paint', WHITE);
        return;
      }
      for (const h of [.35, .78]) m.box(p, Y + h, z - .05, q, Y + h + .07, z - .02, 'paint', shade(WHITE, .92));
      for (let x = p + .04; x < q - .02; x += .16) {
        m.box(x - .035, Y + .05, z - .02, x + .035, Y + .92, z + .02, 'paint', WHITE);
        m.tri([x - .035, Y + .92, z + .021], [x + .035, Y + .92, z + .021], [x, Y + 1.02, z + .021], 'paint', WHITE);
      }
      for (const x of [p, q]) m.box(x - .06, Y, z - .06, x + .06, Y + 1.05, z + .06, 'paint', WHITE);
    });
  }
}

/** The yard in front of a detached house, its porch, and the mailbox at the kerb. */
export function yard(m, h, far) {
  const { yard: Yd, drive, front } = h,
    n = front === 'n',
    line = n ? Yd.z0 : Yd.z1,
    cx = (h.x0 + h.x1) / 2,
    hz = n ? h.z0 : h.z1,
    out = n ? -1 : 1;
  const r = blockRect(Math.floor((cx - ROAD) / 44), Math.floor((hz - ROAD) / 44)),
    kerb = n ? r.z0 - 2.25 : r.z1 + 2.25;
  // Lawn either side of the drive and the path, the drive itself out over the pavement, and the path up to the porch.
  const g0 = Math.min(line, hz),
    g1 = Math.max(line, hz),
    pw = .6;
  for (const [a, b] of [
    [Yd.x0, Math.min(drive.x0, cx - pw)],
    [Math.max(drive.x1, cx + pw), Yd.x1],
    drive.x1 < cx ? [drive.x1, cx - pw] : [cx + pw, drive.x0],
  ])
    flat(m, a, g0, b, g1, Y + .03, 'grass', LAWN);
  const garage = BUILDINGS.find(
    (b) => b.kind === 'garage' && Math.abs(b.x0 - drive.x0 - .1) < .05 && b.front === front && Math.abs(b.z0 - h.z0) < 9,
  );
  const d0 = n ? kerb : garage ? garage.z1 : g1,
    d1 = n ? (garage ? garage.z0 : g0) : kerb;
  flat(m, drive.x0, Math.min(d0, d1), drive.x1, Math.max(d0, d1), Y + .035, 'concrete', '#d6d1c6');
  flat(m, cx - pw, g0, cx + pw, g1, Y + .035, 'paving', '#cbbfa8');
  if (!far)
    for (let k = 0; k < 2; k++) {
      const x = k ? Yd.x1 - .5 : Yd.x0 + .5;
      if (x > drive.x0 - .4 && x < drive.x1 + .4) continue;
      for (let q = 0; q < 6; q++)
        m.sprig(
          [x + (q % 2 ? .2 : -.2), Y + .3 + (q % 3) * .12, line + (n ? 1 : -1) * (.8 + q * .55)],
          .28,
          q % 3 === 0 ? 1 + ((h.num + q) % 4) : 0,
        );
    } // a border of shrubs and flowers
  pickets(
    m,
    Yd.x0 + .08,
    Yd.x1 - .08,
    line + (n ? .12 : -.12),
    [
      [cx - pw - .1, cx + pw + .1],
      [drive.x0 - .05, drive.x1 + .05],
    ],
    far,
  );
  // A hedge down the side of the lot that has no drive.
  const side = drive.x0 < cx ? Yd.x1 - .35 : Yd.x0 + .35;
  m.hold('hedge', side, (g0 + g1) / 2, 0, () => m.box(side - .35, Y, g0 + .2, side + .35, Y + 1.15, g1 - .1, 'grass', HEDGE));
  // The porch: a deck up two steps, turned posts, a rail and a roof.
  const pd = 2.1,
    w0 = h.x0 + .6,
    w1 = h.x1 - .6,
    pz0 = n ? hz - pd : hz,
    pz1 = n ? hz : hz + pd,
    top = Y + .55,
    roof = 3.25;
  // Held as three pieces, left deck, steps and right deck, so each collision box stays close to what it covers.
  const ez = n ? pz0 + .12 : pz1 - .12,
    mz = (pz0 + pz1) / 2;
  for (const [a, b] of [
    [w0, cx - .8],
    [cx + .8, w1],
  ])
    m.hold('porch', (a + b) / 2, mz, 0, () => {
      m.box(a, Y, pz0, b, top, pz1, 'planks', '#c9b89c');
      if (far) return;
      const inner = a < cx ? b - .15 : a + .15,
        outer = a < cx ? a + .12 : b - .12;
      for (const x of [outer, inner])
        m.turned(
          x,
          ez,
          [
            [.09, top],
            [.09, top + .1],
            [.06, top + .2],
            [.06, roof - .2],
            [.09, roof - .1],
            [.09, roof],
          ],
          'paint',
          WHITE,
          8,
        );
      const r0 = Math.min(outer, inner),
        r1 = Math.max(outer, inner);
      m.box(r0, top + .82, ez - .05, r1, top + .9, ez + .05, 'paint', WHITE);
      for (let x = r0 + .1; x < r1; x += .14)
        m.box(x - .02, top + .05, ez - .02, x + .02, top + .82, ez + .02, 'paint', WHITE);
    });
  m.hold('porch', cx, mz, 0, () => {
    m.box(cx - .8, Y, pz0, cx + .8, top, pz1, 'planks', '#c9b89c');
    for (let k = 0; k < 2; k++) {
      const e = n ? pz0 - .32 * (k + 1) : pz1 + .32 * (k + 1),
        f = n ? pz0 : pz1;
      m.box(cx - .8, Y, Math.min(e, f), cx + .8, top - .18 * (k + 1), Math.max(e, f), 'planks', '#bfae92');
    }
  });
  m.box(w0 - .2, Y + roof, n ? pz0 - .25 : hz, w1 + .2, Y + roof + .12, n ? hz : pz1 + .25, 'slate', '#7d8590');
  m.box(
    w0 - .2,
    Y + roof - .2,
    n ? pz0 - .27 : pz1 + .13,
    w1 + .2,
    Y + roof + .02,
    n ? pz0 - .13 : pz1 + .27,
    'paint',
    WHITE,
    '',
  );
  // The house's number over the porch steps, and again on the mailbox by the drive.
  const digits = String(h.num).split(''),
    dw = .2,
    dir = n ? -1 : 1,
    fz = n ? pz0 - .28 : pz1 + .28,
    sx = cx - (dir * digits.length * dw) / 2;
  digits.forEach((d, k) => {
    const xa = sx + dir * k * dw,
      xb = xa + dir * dw;
    m.label(
      [xa, Y + roof - .17, fz],
      [xb, Y + roof - .17, fz],
      [xb, Y + roof - .02, fz],
      [xa, Y + roof - .02, fz],
      LABEL.digit(+d),
    );
  });
  const mx = drive.x0 < cx ? drive.x0 - .5 : drive.x1 + .5;
  m.hold(
    'post',
    mx,
    kerb + out * -.35,
    0,
    () => {
      const z = kerb + out * -.35;
      m.box(mx - .05, Y, z - .05, mx + .05, Y + 1.05, z + .05, 'planks', '#6b5240');
      m.box(
        mx - .14,
        Y + 1.05,
        z - .26,
        mx + .14,
        Y + 1.3,
        z + .26,
        'metal',
        ['#2c3a4c', '#3a3a3a', '#7a2a24', '#e8e4da'][h.num % 4],
      );
      m.turned(
        mx,
        z,
        [
          [0, Y + 1.3],
          [.14, Y + 1.3],
          [0, Y + 1.38],
        ],
        'metal',
        '#3a3a3a',
        6,
      );
      for (const s of [-1, 1]) {
        const x = mx + s * .145,
          dz = s > 0 ? -.11 : .11,
          z0 = z - (dz * digits.length) / 2;
        digits.forEach((d, k) => {
          const za = z0 + dz * k,
            zb = za + dz;
          m.label([x, Y + 1.1, za], [x, Y + 1.1, zb], [x, Y + 1.24, zb], [x, Y + 1.24, za], LABEL.digit(+d));
        });
      }
    },
    true,
  );
}

/** A garage at the end of a drive: board walls, a panelled up-and-over door facing the street, a low gable roof. */
export function garageAt(m, h, far) {
  const { x0, x1, z0, z1 } = h,
    n = h.front === 'n',
    top = Y + h.h,
    tint = '#e6e0d2';
  m.box(x0, Y, z0, x1, top, z1, 'planks', tint);
  const cx = (x0 + x1) / 2,
    rise = 1.1;
  for (const z of [z0, z1]) m.tri([x0, top, z], [x1, top, z], [cx, top + rise, z], 'planks', tint);
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x0 - .25 : x1 + .25;
    m.quad(
      s < 0 ? [ex, top - .12, z1 + .2] : [ex, top - .12, z0 - .2],
      s < 0 ? [ex, top - .12, z0 - .2] : [ex, top - .12, z1 + .2],
      s < 0 ? [cx, top + rise, z0 - .2] : [cx, top + rise, z1 + .2],
      s < 0 ? [cx, top + rise, z1 + .2] : [cx, top + rise, z0 - .2],
      'slate',
      '#808890',
    );
  }
  const fz = n ? z0 - .02 : z1 + .02,
    door = (a, b, y0, y1, c) =>
      m.quad(
        n ? [b, y0, fz] : [a, y0, fz],
        n ? [a, y0, fz] : [b, y0, fz],
        n ? [a, y1, fz] : [b, y1, fz],
        n ? [b, y1, fz] : [a, y1, fz],
        'paint',
        c,
      );
  door(x0 + .3, x1 - .3, Y, Y + 2.25, '#f2efe6');
  if (!far) for (let k = 1; k < 5; k++) door(x0 + .32, x1 - .32, Y + k * .45 - .02, Y + k * .45 + .02, '#c9c4b8');
}

/** The landmark blocks: what stands on them besides their buildings. */
export function landmark(m, g, i, j, far) {
  const kind = LANDMARK[`${i},${j}`];
  if (!kind) return;
  const r = blockRect(i, j);
  if (kind === 'court') {
    // a lawn, a path up to a portico of columns, a flag
    const b = BUILDINGS.find((q) => q.kind === 'court'),
      cx = (b.x0 + b.x1) / 2;
    flat(m, r.x0 + 2, r.z0 + 2, r.x1 - 2, b.z0, Y + .03, 'grass', LAWN);
    flat(m, cx - 2, r.z0 + 2, cx + 2, b.z0 - 3.2, Y + .04, 'paving', '#d9d2c2');
    for (const q of [-1, 0, 1])
      m.hold('steps', cx + q * 4, b.z0 - 1.6, 0, () => {
        for (let k = 0; k < 4; k++)
          m.box(
            cx + q * 4 - 2 + (q < 0 ? k * .1 : 0),
            Y,
            b.z0 - 3.2 + k * .45,
            cx + q * 4 + 2 - (q > 0 ? k * .1 : 0),
            Y + .16 * (k + 1),
            b.z0,
            'stone',
            '#e4ddcc',
          );
      }); // in three pieces, as the porches
    for (let k = 0; k < 6; k++) {
      const x = cx - 5 + k * 2;
      m.hold(
        'post',
        x,
        b.z0 - .9,
        0,
        () =>
          m.turned(
            x,
            b.z0 - .9,
            [
              [.42, Y + .64],
              [.42, Y + .8],
              [.32, Y + .9],
              [.3, Y + 7.6],
              [.42, Y + 7.8],
              [.46, Y + 8.1],
            ],
            'stone',
            '#efe9da',
            far ? 6 : 14,
          ),
        true,
      );
    }
    m.box(cx - 6, Y + 8.1, b.z0 - 1.6, cx + 6, Y + 9, b.z0, 'stone', '#ece5d4');
    for (let k = 0; k < 8; k++)
      m.tri([cx - 6.2, Y + 9, b.z0 - 1.62], [cx + 6.2, Y + 9, b.z0 - 1.62], [cx, Y + 10.6, b.z0 - 1.62], 'stone', '#e6dfcc');
    m.quad(
      [cx - 6.2, Y + 9, b.z0 - 1.62],
      [cx, Y + 10.6, b.z0 - 1.62],
      [cx, Y + 10.6, b.z0],
      [cx - 6.2, Y + 9, b.z0],
      'slate',
      '#8f97a0',
    );
    m.quad(
      [cx, Y + 10.6, b.z0 - 1.62],
      [cx + 6.2, Y + 9, b.z0 - 1.62],
      [cx + 6.2, Y + 9, b.z0],
      [cx, Y + 10.6, b.z0],
      'slate',
      '#8f97a0',
    );
    m.label(
      [cx + 4.6, Y + 8.25, b.z0 - 1.63],
      [cx - 4.6, Y + 8.25, b.z0 - 1.63],
      [cx - 4.6, Y + 8.85, b.z0 - 1.63],
      [cx + 4.6, Y + 8.85, b.z0 - 1.63],
      LABEL.sign(1),
    );
    const fx = cx + 9,
      fz = r.z0 + 4.5;
    m.hold(
      'post',
      fx,
      fz,
      0,
      () =>
        m.turned(
          fx,
          fz,
          [
            [.1, Y],
            [.07, Y + 10],
            [.12, Y + 10.1],
            [0, Y + 10.25],
          ],
          'metal',
          '#d8d8d4',
          8,
        ),
      true,
    );
    if (!far)
      for (let k = 0; k < 4; k++)
        m.quad(
          [fx, Y + 9.6 - k * .3, fz],
          [fx + 2.4, Y + 9.6 - k * .3, fz + .1 * Math.sin(k)],
          [fx + 2.4, Y + 9.3 - k * .3, fz + .1 * Math.sin(k)],
          [fx, Y + 9.3 - k * .3, fz],
          'paint',
          k % 2 ? '#f2efe8' : '#a63a32',
        );
  }
  if (kind === 'fire') {
    // two tall red doors for the engines, and the name above them
    const b = BUILDINGS.find((q) => q.kind === 'fire'),
      z = b.z1 + .03,
      cx = (b.x0 + b.x1) / 2;
    for (const s of [-1, 1]) {
      const a = cx + s * 6.5 - 2.4,
        e = cx + s * 6.5 + 2.4;
      m.quad([a, Y, z], [e, Y, z], [e, Y + 4.3, z], [a, Y + 4.3, z], 'paint', '#a3261e');
      if (!far)
        for (let k = 1; k < 6; k++)
          m.quad(
            [a + .1, Y + k * .72 - .03, z + .01],
            [e - .1, Y + k * .72 - .03, z + .01],
            [e - .1, Y + k * .72 + .03, z + .01],
            [a + .1, Y + k * .72 + .03, z + .01],
            'paint',
            '#7a1a14',
          );
      m.quad(
        [a - .2, Y + 4.3, z + .01],
        [e + .2, Y + 4.3, z + .01],
        [e + .2, Y + 4.55, z + .01],
        [a - .2, Y + 4.55, z + .01],
        'stone',
        '#e8e0cc',
      );
    }
    flat(m, cx - 9, b.z1, cx + 9, r.z1 + 2.3, Y + .03, 'concrete', '#c9c3b8');
    m.label(
      [cx - 4, Y + 4.75, z + .02],
      [cx + 4, Y + 4.75, z + .02],
      [cx + 4, Y + 5.45, z + .02],
      [cx - 4, Y + 5.45, z + .02],
      LABEL.sign(0),
    );
  }
  if (kind === 'gas' || kind === 'motors' || kind === 'lot') {
    const z0 = kind === 'lot' ? r.z0 + 2 : r.z0 + 12,
      x1 = r.x1 - 2;
    flat(m, r.x0 + 2, z0, x1, r.z1 - 2, Y + .02, 'asphalt', '#9a9894');
    for (const x of kind === 'lot' ? [r.x0 + 6.5, r.x1 - 6.5] : [])
      flat(m, x - 2.5, r.z1 - 2, x + 2.5, r.z1 + 2.3, Y + .025, 'concrete', '#bdb8ae');
  }
  if (kind === 'gas') {
    // a canopy over two islands of pumps, lettered both sides
    const a = r.x0 + 3,
      e = r.x0 + 18,
      c0 = r.z0 + 16,
      c1 = r.z1 - 4,
      top = Y + 4.6;
    for (const [x, z] of [
      [a + 1, c0 + 1],
      [e - 1, c0 + 1],
      [a + 1, c1 - 1],
      [e - 1, c1 - 1],
    ])
      m.hold('post', x, z, 0, () => m.box(x - .18, Y, z - .18, x + .18, top, z + .18, 'paint', '#e8e4da'), true);
    m.box(a, top, c0, e, top + .7, c1, 'paint', '#f2efe8', '');
    m.quad([a, top + .02, c1], [e, top + .02, c1], [e, top + .02, c0], [a, top + .02, c0], 'paint', '#d8d4ca');
    for (const z of [c0 - .01, c1 + .01]) {
      const s = z === c1 + .01;
      m.quad([a, top + .12, z], [e, top + .12, z], [e, top + .3, z], [a, top + .3, z], 'paint', '#1f5a8a');
      m.label(
        s ? [a + 2.5, top + .3, z + .01] : [e - 2.5, top + .3, z - .01],
        s ? [e - 2.5, top + .3, z + .01] : [a + 2.5, top + .3, z - .01],
        s ? [e - 2.5, top + .68, z + .01] : [a + 2.5, top + .68, z - .01],
        s ? [a + 2.5, top + .68, z + .01] : [e - 2.5, top + .68, z - .01],
        LABEL.sign(2),
      );
    }
    for (const z of [c0 + 3.4, c1 - 3.4]) {
      m.box(a + 2.4, Y, z - .8, e - 2.4, Y + .2, z + .8, 'concrete', '#d4cfc4');
      for (const x of [a + 4.5, e - 4.5])
        m.hold('pump', x, z, 0, () => {
          m.box(
            x - .45,
            Y + .2,
            z - .3,
            x + .45,
            Y + 1.75,
            z + .3,
            'paint',
            ['#b8312a', '#1f5a8a'][x < (a + e) / 2 ? 0 : 1],
          );
          m.box(x - .48, Y + 1.75, z - .33, x + .48, Y + 2.05, z + .33, 'paint', '#f2efe8');
          if (!far)
            for (const s of [-1, 1]) {
              g.quad(
                [x - .3, Y + 1.1, z + s * .31],
                [x + .3, Y + 1.1, z + s * .31],
                [x + .3, Y + 1.55, z + s * .31],
                [x - .3, Y + 1.55, z + s * .31],
                0,
                s,
                1,
                x * 7 + z,
              );
              m.bar([x + .38, Y + 1.2, z + s * .31], [x + .55, Y + .6, z + s * .5], .03, 'iron', '#202020');
            }
        });
    }
  }
  if (kind === 'motors') {
    // bunting over the cars for sale
    if (!far) {
      const x0 = r.x0 + 16.5,
        x1 = r.x1 - 2.5;
      for (const x of [x0, x1])
        m.hold(
          'post',
          x,
          r.z0 + 14,
          0,
          () =>
            m.turned(
              x,
              r.z0 + 14,
              [
                [.06, Y],
                [.05, Y + 4],
              ],
              'metal',
              '#cfcfcb',
              6,
            ),
          true,
        );
      for (let k = 0; k < 18; k++) {
        const t = k / 18,
          x = x0 + (x1 - x0) * t,
          y = Y + 3.9 - Math.sin(t * Math.PI) * .6;
        m.tri(
          [x, y, r.z0 + 14],
          [x + .5, y - .02, r.z0 + 14],
          [x + .25, y - .45, r.z0 + 14],
          'paint',
          ['#c23a2e', '#f2d24a', '#2c6aa8'][k % 3],
        );
      }
    }
  }
  if (kind === 'lot' || kind === 'motors') {
    // white lines for the bays
    const bays =
      kind === 'lot'
        ? [
            [r.x0 + 4, r.x1 - 4, r.z0 + 4.5, 5.2],
            [r.x0 + 4, r.x1 - 4, r.z1 - 9.7, 5.2],
          ]
        : [
            [r.x0 + 16.5, r.x1 - 2.5, r.z0 + 15.2, 5.6],
            [r.x0 + 16.5, r.x1 - 2.5, r.z0 + 22.6, 5.6],
          ];
    for (const [a, e, z, d] of bays)
      for (let x = a; x <= e + .01; x += 3) flat(m, x - .06, z, x + .06, z + d, Y + .03, 'paint', '#ecebe4');
    if (kind === 'lot')
      for (const x of [r.x0 + 3.2, r.x1 - 3.2])
        m.hold(
          'post',
          x,
          r.z1 - 1.2,
          0,
          () => {
            m.box(x - .05, Y, r.z1 - 1.25, x + .05, Y + 2.4, r.z1 - 1.15, 'metal', '#9a9a96');
            m.box(x - .5, Y + 1.8, r.z1 - 1.12, x + .5, Y + 2.5, r.z1 - 1.08, 'paint', '#1f4f9a');
            m.label(
              [x - .45, Y + 1.85, r.z1 - 1.07],
              [x + .45, Y + 1.85, r.z1 - 1.07],
              [x + .45, Y + 2.45, r.z1 - 1.07],
              [x - .45, Y + 2.45, r.z1 - 1.07],
              LABEL.park(),
            );
          },
          true,
        );
  }
}
