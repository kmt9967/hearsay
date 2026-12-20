// Pictures of every two-wheeler from the side and the front, with the front wheel turned and both wheels part-way round, to check
// that the wheels were cut out cleanly and that each model faces forward (+z). node tools/inspect-bikes.mjs -> shots/bikes/
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const page = `<!doctype html><body style="margin:0;background:#9ab"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(900, 560); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#fff', '#665', 2.2)); const sun = new THREE.DirectionalLight('#fff', 2); sun.position.set(3, 5, 2); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshLambertMaterial({ color: '#777' })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const cam = new THREE.PerspectiveCamera(35, 900 / 560, .1, 50); let bike = null;
window.show = async (name, view, steer, spin) => {
  if (bike?.name !== name) { if (bike) scene.remove(bike); bike = (await new GLTFLoader().loadAsync('/bikes/' + name + '.glb')).scene; bike.name = name; scene.add(bike); }
  const f = bike.getObjectByName('front'), b = bike.getObjectByName('rear'); f.rotation.set(0, 0, 0, 'YXZ'); f.rotation.order = 'YXZ'; f.rotation.y = steer; f.rotation.x = spin; b.rotation.x = spin;
  const at = { side: [4.2, 1, 0], front: [0, 1.2, 4.2], back: [0, 1.2, -4.2], top: [2.6, 3.4, 2.4] }[view]; cam.position.set(...at); cam.lookAt(0, .55, 0); r.render(scene, cam);
};
window.ready = true;
</script>`;
const server = createServer(async (q, res) => {
  const p = new URL(q.url, 'http://x').pathname;
  try {
    if (p === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
    const file = p.startsWith('/three/') ? `node_modules${p}` : `public/assets${p}`;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream' }).end(body);
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] });
const tab = await browser.newPage({ viewport: { width: 900, height: 560 } });
await tab.goto(`http://localhost:${server.address().port}/`);
await tab.waitForFunction(() => window.ready);
await mkdir('shots/bikes', { recursive: true });
const names = Object.keys(JSON.parse(await readFile('public/assets/bikes/bikes.json', 'utf8'))).filter(
  (n) => !process.argv[2] || process.argv[2].split(',').includes(n),
);
for (const n of names)
  for (const [view, steer, spin] of [
    ['side', 0, 0],
    ['side', 0, 1.1],
    ['front', 0, 0],
    ['top', .5, .6],
  ]) {
    await tab.evaluate(([a, b, c, d]) => window.show(a, b, c, d), [n, view, steer, spin]);
    await tab.screenshot({ path: `shots/bikes/${n}-${view}${spin ? '-spun' : ''}.png` });
  }
await browser.close();
server.close();
console.log('shots/bikes/', names.join(' '));
