// The renderer, the camera that follows you, and a resolution that adapts so slow machines stay smooth.
import { lanternNight } from '../core/night.js';
import * as THREE from 'three';
import { BUILDINGS, SHORE } from '../core/city.js';
import { CAST } from '../core/cast.js';
import { Cars, People } from './actors.js';
import { buildWorld } from './world.js';

const me = CAST.length;

export class View {
  constructor(canvas, options) {
    this.options = options;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
    this.world = buildWorld(this.scene);
    this.scale = 1; this.slow = 16; this.dist = 7; this.at = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.v = new THREE.Vector3(); this.frames = [];
    addEventListener('resize', () => this.resize()); this.resize();
  }
  start(game) {
    for (const x of [this.people?.mesh, this.cars?.mesh, this.cars?.lights]) if (x) { this.scene.remove(x); x.geometry.dispose(); x.material.dispose(); }
    this.people = new People(this.scene); this.cars = new Cars(this.scene, game); this.snap = true;
  }
  resize() {
    const top = Math.min(devicePixelRatio || 1, 1.5) * { high: 1, medium: 0.8, low: 0.6 }[this.options.quality];
    this.gl.setPixelRatio(top * this.scale); this.gl.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.gl.shadowMap.enabled = this.options.quality !== 'low'; this.world.sun.castShadow = this.options.quality !== 'low';
  }
  /** Drops the resolution when frames run long, and raises it again when there is room. Changing it costs a pause, so one slow
   *  moment is not enough, and every drop makes the next attempt to raise it wait longer. */
  adapt(ms) {
    this.frames.push(ms); if (this.frames.length > 600) this.frames.shift();
    this.slow += (Math.min(ms, 60) - this.slow) * 0.04; this.wait = (this.wait ?? 180) - 1;
    if (this.wait > 0) return;
    if (this.slow > 24 && this.scale > 0.55) { this.scale = Math.max(0.55, this.scale - 0.15); this.patience = Math.min(7200, (this.patience ?? 600) * 2); this.wait = 120; this.raise = this.patience; this.resize(); }
    else if (this.slow < 17.5 && this.scale < 1 && (this.raise = (this.raise ?? 0) - 60) <= 0) { this.scale = Math.min(1, this.scale + 0.1); this.wait = 240; this.resize(); }
    else this.wait = 60;
  }

  /** Follow the player. In a car the camera drifts round behind it. */
  follow(game, input, dt) {
    const p = game.state.player, l = p.car ? this.cars.where(game, p.car) : this.people.last[me];
    const speed = p.car ? game.car(p.car).v : 0, quiet = this.options.calm;
    if (p.car && Math.abs(speed) > 2) { const to = l.a + (speed < -2 ? Math.PI : 0); input.yaw += Math.atan2(Math.sin(to - input.yaw), Math.cos(to - input.yaw)) * Math.min(1, dt * 2.2); }
    input.pitch = Math.max(-0.32, Math.min(0.95, input.pitch));
    const other = game.talkingTo && game.state.npcs[game.talkingTo];
    if (other) {                                  // step aside so both faces are in the picture
      const a = Math.atan2(other.x - p.x, other.z - p.z), to = a + 0.95;
      p.a = a; other.a = a + Math.PI; input.pitch += (0 - input.pitch) * Math.min(1, dt * 4);
      input.yaw += Math.atan2(Math.sin(to - input.yaw), Math.cos(to - input.yaw)) * Math.min(1, dt * 5);
    }
    const want = other ? 4.2 : p.car ? 9.5 + Math.abs(speed) * (quiet ? 0 : 0.14) : 5.6, pitch = input.pitch + (p.car ? 0.3 : 0.2);
    this.dist += (want - this.dist) * Math.min(1, dt * 4);
    const k = this.snap ? 1 : Math.min(1, dt * 14); this.snap = false;
    const gx = other ? (l.x + other.x) / 2 : l.x, gz = other ? (l.z + other.z) / 2 : l.z;
    this.at.x += (gx - this.at.x) * (other ? Math.min(1, dt * 6) : k); this.at.z += (gz - this.at.z) * (other ? Math.min(1, dt * 6) : k); this.at.y = p.car ? 1.5 : other ? 1.15 : 1.75;
    this.look(input.yaw, pitch, this.dist, p.car || other ? 0 : 0.55);
  }
  look(yaw, pitch, dist, shoulder = 0) {
    const s = Math.sin(yaw), c = Math.cos(yaw), cp = Math.cos(pitch), side = this.clear(this.at, -c, 0, s, shoulder);
    const tx = this.at.x - c * side, tz = this.at.z + s * side, from = this.v.set(tx, this.at.y, tz), d = this.clear(from, -s * cp, Math.sin(pitch), -c * cp, dist);
    this.eye.set(tx - s * cp * d, Math.max(0.5, this.at.y + Math.sin(pitch) * d), tz - c * cp * d);
    this.camera.position.copy(this.eye); this.camera.lookAt(tx, this.at.y, tz);
  }
  /** How far the camera can back off before a wall gets in the way. */
  clear(o, dx, dy, dz, far) {
    let best = far; const r = 0.35;
    for (const b of BUILDINGS) {
      if (Math.abs((b.x0 + b.x1) / 2 - o.x) > 34 || Math.abs((b.z0 + b.z1) / 2 - o.z) > 34) continue;
      let t0 = 0, t1 = best;
      for (const [q, d, lo, hi] of [[o.x, dx, b.x0 - r, b.x1 + r], [o.y, dy, 0, b.h + r], [o.z, dz, b.z0 - r, b.z1 + r]]) {
        if (Math.abs(d) < 1e-6) { if (q < lo || q > hi) t1 = -1; continue; }
        const a = (lo - q) / d, e = (hi - q) / d; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      }
      if (t0 < t1) best = Math.max(0.2, Math.min(best, t0));
    }
    return best;
  }
  /** A slow flight round the harbour for the title screen. */
  orbit(t) {
    const a = this.options.calm ? 0.6 : t * 0.025 + 0.6;
    this.camera.position.set(160 + Math.sin(a) * 120, 46, SHORE - 40 + Math.cos(a) * 105); this.camera.lookAt(160, 8, SHORE - 70); this.at.set(160, 0, SHORE - 60);
  }
  draw(game, dt, now) {
    this.people.update(game, dt, now); this.cars.update(game, dt);
    this.world.update(game.hour(), now, this.at, this.camera.position, game.weather(), lanternNight(game.hour(), game.day()));
    this.gl.shadowMap.needsUpdate = this.odd = !this.odd;                        // shadows at half rate: nobody sees it, the graphics chip does
    this.gl.render(this.scene, this.camera);
  }
  /** Where a spot in the town is on screen, or null when it is behind you. */
  toScreen(x, y, z) {
    const v = this.v.set(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1 };
  }
  report() {
    const f = this.frames.slice().sort((a, b) => a - b), q = (p) => +(f[Math.floor((f.length - 1) * p)] ?? 0).toFixed(1);
    return { frames: f.length, median: q(0.5), p95: q(0.95), p99: q(0.99), calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, scale: +this.scale.toFixed(2), pixelRatio: this.gl.getPixelRatio() };
  }
}
