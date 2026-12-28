// Downloads the people and their movements once into .cache/rocketbox and shrinks the textures. Usage: node tools/fetch-people.mjs
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { BODY, ROCKETBOX } from './people-list.mjs';
const dir = process.env.ROCKETBOX_CACHE ?? '.cache/rocketbox';
mkdirSync(dir, { recursive: true });
const load = async (url, tries = 4) => {
  for (let k = 0; ; k++)
    try {
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (k >= tries) throw new Error(`${url} ${e.message}`);
      await new Promise((f) => setTimeout(f, 2000 * (k + 1)));
    }
};
/** Plain TGA: an 18-byte header, then blue, green, red (and alpha) from the bottom row up. */
const tga = (b) => {
  const w = b.readUInt16LE(12),
    h = b.readUInt16LE(14),
    ch = b[16] / 8,
    up = b[17] & 32,
    at = 18 + b[0],
    o = Buffer.alloc(w * h * ch);
  if (b[2] !== 2) throw new Error(`TGA type ${b[2]}`);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = at + ((up ? y : h - 1 - y) * w + x) * ch,
        q = (y * w + x) * ch;
      o[q] = b[p + 2];
      o[q + 1] = b[p + 1];
      o[q + 2] = b[p];
      if (ch === 4) o[q + 3] = b[p + 3];
    }
  return sharp(o, { raw: { width: w, height: h, channels: ch } });
};
const tree = await (
    await fetch('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1')
  ).json(),
  files = tree.tree.map((t) => t.path);
const CLIPS = {
  static: [
    'idle_neutral_02',
    'idle_look_around_01',
    'idle_breathe_01',
    '_talk_neutral_01',
    '_talk_relaxed_01',
    '_talk_angry_01',
    '_listen_neutral_02',
    'sit_chair_idle_neutral_01',
    'sit_table_breathe_01',
    'sit_table_idle_neutral_02',
    'wave_01',
    'newspaper_hand_idle',
    'work_table',
    'drink_idle',
    'hold_bag_idle',
    'crouch_idle',
    'crouch_in',
    'crouch_out',
  ],
  xy: [
    'crouch_in',
    'crouch_out',
    'walk_neutral',
    'walk_stroll_01',
    'walk_fast_01',
    'run_neutral',
    'walk_slow_01',
    'run_slow_01',
    'run_fast_01',
    'walk_bruised',
    'run_injured',
  ],
  xyz: ['_talk_angry_01', 'sit_down_chair_01', 'sit_stand_up_chair_01', 'turn_left_90', 'turn_right_90'],
};
for (const [kind, names] of Object.entries(CLIPS))
  for (const n of names)
    for (const s of 'mf') {
      const f = files.find(
        (p) =>
          p.includes(`motextr_${kind}/`) &&
          p.split('/').pop().replace('.max.fbx', '').replace('hold_bag_idle_01', 'hold_bag_idle') ===
            `${s}_${n.startsWith('_') ? `gestic${n}` : n}`,
      );
      if (!f) continue;
      const out = `${dir}/${s}_${n.replace(/^_/, '')}.clip.fbx`;
      if (!existsSync(out)) writeFileSync(out, await load(`${ROCKETBOX}/${f.slice(7)}`));
      console.log(f.split('/').pop());
    }
for (const path of new Set(Object.values(BODY))) {
  const name = path.split('/')[1],
    fbx = `${dir}/${name}.fbx`;
  if (!existsSync(fbx)) writeFileSync(fbx, await load(`${ROCKETBOX}/Avatars/${path}/Export/${name}.fbx`));
  for (const f of files.filter((f) => f.startsWith(`Assets/Avatars/${path}/Textures/`) && /_(color|normal)(_a)?\.tga$/.test(f))) {
    const part = f.match(/_(body|head|opacity|hat)_(color|normal)/);
    if (!part || f.includes('glasses') || (part[1] === 'opacity' && part[2] === 'normal')) continue;
    if (existsSync(`${dir}/${name}_${part[1]}_${part[2]}.png`)) continue;
    const out = `${dir}/${name}_${part[1]}_${part[2]}.png`;
    if (existsSync(out)) continue;
    const size = part[2] === 'normal' || part[1] === 'opacity' ? 512 : 1024;
    await tga(await load(`${ROCKETBOX}/${f.slice(7)}`))
      .resize(size, size)
      .png({ compressionLevel: 3 })
      .toFile(out);
  }
  console.log(name);
}
