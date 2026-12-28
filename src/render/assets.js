// Loads textures and models, and says what each quality setting means. Every file and its licence is listed in docs/ASSETS.md.
import { busModel } from './bus.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SURFACES } from './mesh.js';

/** A first guess at the right quality from the name of the graphics chip. The player can change it under Options. */
export function suggest() {
  const gl = document.createElement('canvas').getContext('webgl2'),
    e = gl?.getExtension('WEBGL_debug_renderer_info'),
    name = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900) return 'phone'; // a phone or a small tablet
  return /swiftshader|llvmpipe|basic render/i.test(name)
    ? 'low'
    : /intel(?!.*\b(arc|xe)\b)|mali|adreno|powervr/i.test(name)
      ? 'medium'
      : 'high';
}

/**
 * pixels   how much of the window's own resolution to draw, at most    rich      bumps, reflections and puddles
 * near     how far full detail reaches, in metres                      texture   width of each texture
 * shadow   width of the shadow map (0: none) and its reach             film      bloom, shading in corners, colour grading
 * skin     size of the pictures people and cars wear               crowd      how many trees, people and cars are drawn in detail
 * least    the smallest share of that resolution it may fall to, and aim: the frame time in milliseconds it tries to hold
 * mirror   size of the picture of the street that wet ground and water reflect
 */
export const QUALITY = {
  phone: {
    pixels: .85,
    most: 1.25,
    least: .55,
    aim: 30,
    rich: false,
    near: 16,
    texture: 512,
    aniso: 1,
    shadow: 0,
    reach: 28,
    film: false,
    mirror: 0,
    samples: 0,
    far: 200,
    crowd: 12,
    skin: .35,
  },
  low: {
    pixels: .7,
    most: 1,
    least: 0.7,
    aim: 17,
    rich: false,
    near: 22,
    texture: 512,
    aniso: 2,
    shadow: 1024,
    reach: 34,
    film: false,
    mirror: 0,
    samples: 0,
    far: 260,
    crowd: 22,
    skin: .5,
  },
  medium: {
    pixels: .85,
    most: 1,
    least: 0.75,
    aim: 17,
    rich: true,
    near: 34,
    texture: 512,
    aniso: 4,
    shadow: 1024,
    reach: 40,
    film: false,
    mirror: 0,
    samples: 0,
    far: 420,
    crowd: 34,
    skin: .5,
  },
  high: {
    pixels: 1,
    most: 1.5,
    least: 0.75,
    aim: 25,
    rich: true,
    near: 56,
    texture: 1024,
    aniso: 8,
    shadow: 2048,
    reach: 46,
    film: true,
    mirror: .5,
    samples: 4,
    far: 700,
    crowd: 60,
    skin: .7,
  },
  ultra: {
    pixels: 1,
    most: 2,
    least: 0.85,
    aim: 34,
    rich: true,
    near: 100,
    texture: 1024,
    aniso: 16,
    shadow: 4096,
    reach: 64,
    film: true,
    mirror: 1,
    samples: 4,
    far: 900,
    crowd: 120,
    skin: 1,
    corners: true,
  },
};

const bitmap = async (url, size, flip = true, share = 1) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = await r.blob();
  if (share < 1) {
    const whole = await createImageBitmap(b);
    size = [Math.round(whole.width * share), Math.round(whole.height * share)];
    whole.close();
  }
  return createImageBitmap(b, {
    ...(size ? { resizeWidth: size[0] ?? size, resizeHeight: size[1] ?? size, resizeQuality: 'high' } : {}),
    imageOrientation: flip ? 'flipY' : 'none',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
};

/** Puts pictures of one size into a texture array, straight into the graphics memory, one after another. */
async function stack(gl, urls, size, srgb, aniso, step) {
  const t = new THREE.DataArrayTexture(null, size, size, urls.length);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.source.dataReady = false;
  t.needsUpdate = true;
  gl.initTexture(t);
  const c = gl.getContext(),
    at = () => gl.state.bindTexture(c.TEXTURE_2D_ARRAY, gl.properties.get(t).__webglTexture);
  const all = urls.map((url) => bitmap(url, size));
  all.forEach((p) => p.catch(() => {})); // fetched side by side, put on the card in order
  for (const k of urls.keys()) {
    const b = await all[k];
    at();
    c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false);
    c.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    c.pixelStorei(c.UNPACK_COLORSPACE_CONVERSION_WEBGL, c.NONE);
    c.pixelStorei(c.UNPACK_ALIGNMENT, 4);
    c.texSubImage3D(c.TEXTURE_2D_ARRAY, 0, 0, 0, k, size, size, 1, c.RGBA, c.UNSIGNED_BYTE, b);
    b.close();
    step();
  }
  at();
  c.generateMipmap(c.TEXTURE_2D_ARRAY);
  return t;
}
async function picture(url, { srgb = true, repeat = false, aniso = 4, mip = true, flip = true, share = 1 } = {}, step) {
  const t = new THREE.Texture(await bitmap(url, 0, flip, share));
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = mip;
  if (!mip) t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  step();
  return t;
}

export async function loadAssets(gl, quality, progress = () => {}) {
  const q = QUALITY[quality],
    models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    dir = 'assets/',
    started = performance.now(),
    facts = async (n) => (await fetch(`${dir}${n}`)).json();
  const [who, cars, bikes] = await Promise.all([
      facts('people/people.json'),
      facts('cars/cars.json'),
      facts('bikes/bikes.json').catch(() => ({})),
    ]),
    ids = Object.keys(who.people),
    kinds = Object.keys(cars);
  let done = 0;
  const each = q.rich ? 3 : 2,
    total = SURFACES.length * (q.rich ? 2 : 1) + 4 + (ids.length + kinds.length) * each + Object.keys(bikes).length,
    step = () => progress(++done / total);
  const model = async (n) => {
    const m = await models.loadAsync(`${dir}${n}`);
    step();
    return m;
  };
  const small = q.skin <= .5 ? `${dir}half/` : dir,
    ground = q.texture <= 512 ? `${dir}half/` : dir; // half-size pictures for the settings that would only shrink the big ones (tools/small.py)
  const worn = async (folder, id, bumps) => {
    const flat = { flip: false, share: q.skin <= .5 ? q.skin * 2 : q.skin, aniso: Math.min(4, q.aniso) };
    const [m, map, detail] = await Promise.all([
      model(`${folder}/${id}.glb`),
      picture(`${small}${folder}/${id}.webp`, flat, step),
      q.rich ? picture(`${small}${folder}/${id}_${bumps}.webp`, { ...flat, srgb: false }, step) : null,
    ]);
    return [id, { scene: m.scene, map, detail }];
  };
  const out = {},
    two = Object.keys(bikes),
    wheels = Promise.all(two.map(async (k) => [k, Object.assign(await model(`bikes/${k}.glb`), bikes[k])])),
    light = models.loadAsync(`${dir}bikes/far.glb`).catch(() => null);
  wheels.catch(() => {}); // motorcycles and bicycles: their own pictures, no paint; and a light version for when they are some way off
  [out.colour, out.detail, out.wave, out.bake, out.leaves, out.moves, out.people, out.cars] = await Promise.all([
    stack(
      gl,
      SURFACES.map((n) => `${ground}surface/${n}_colour.webp`),
      q.texture,
      true,
      q.aniso,
      step,
    ),
    q.rich
      ? stack(
          gl,
          SURFACES.map((n) => `${ground}surface/${n}_detail.webp`),
          q.texture,
          false,
          q.aniso,
          step,
        )
      : null,
    picture(`${dir}surface/water.webp`, { srgb: false, repeat: true }, step),
    picture(`${dir}light.webp`, { srgb: false, mip: false, flip: false }, step),
    picture(`${dir}leaves.webp`, {}, step),
    model('people/moves.glb').then((m) => m.animations),
    Promise.all(ids.map((id) => worn('people', id, 'n'))).then(Object.fromEntries),
    Promise.all(kinds.map((id) => worn('cars', id, 'd'))).then(Object.fromEntries),
  ]);
  out.bikes = Object.fromEntries(await wheels);
  out.bikesFar = await light;
  for (const id of ids) Object.assign(out.people[id], who.people[id]);
  for (const k of kinds) Object.assign(out.cars[k], cars[k]);
  out.cars.bus = busModel();
  out.paces = who.moves;
  out.ms = Math.round(performance.now() - started);
  return out;
}
