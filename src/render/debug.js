// What stops you, drawn over the town for testing: F9 turns it on and off (or open the game with ?solids).
// Orange: solid props, at foot and top. Blue: the walls of houses. Green: you, or the three rounds of the car you drive.
import * as THREE from 'three';
import { BUILDINGS } from '../core/city.js';
import { SOLIDS } from '../core/solids.js';
import { groundAt } from '../core/city.js';

function outline(list, o, y) {
  if (o.r !== undefined) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.2832,
        b = ((k + 1) / 16) * 6.2832;
      list.push(o.x + Math.cos(a) * o.r, y, o.z + Math.sin(a) * o.r, o.x + Math.cos(b) * o.r, y, o.z + Math.sin(b) * o.r);
    }
    return;
  }
  const at = (u, f) => [o.x + u * o.c + f * o.s, y, o.z - u * o.s + f * o.c],
    q = [at(-o.w, -o.d), at(o.w, -o.d), at(o.w, o.d), at(-o.w, o.d)];
  for (let k = 0; k < 4; k++) list.push(...q[k], ...q[(k + 1) % 4]);
}
const lines = (pos, color) =>
  new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)),
    new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: .9 }),
  );

export class Debug {
  constructor(scene) {
    const props = [],
      walls = [];
    for (const o of SOLIDS) {
      const g = groundAt(o.x, o.z);
      outline(props, o, g + .05);
      outline(props, o, o.top);
    }
    for (const b of BUILDINGS)
      for (const y of [.2, 2])
        outline(walls, { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, c: 1, s: 0, w: (b.x1 - b.x0) / 2, d: (b.z1 - b.z0) / 2 }, y);
    this.group = new THREE.Group();
    this.group.add(lines(props, '#ff9a2a'), lines(walls, '#4aa8ff'));
    this.me = lines(new Array(16 * 6 * 3).fill(0), '#5aff7a');
    this.group.add(this.me);
    this.group.visible = false;
    this.group.renderOrder = 9;
    scene.add(this.group);
  }
  toggle(on = !this.group.visible) {
    this.group.visible = on;
    return on;
  }
  /** Moves the green rounds to where you are. */
  update(game) {
    if (!this.group.visible) return;
    const p = game.state.player,
      c = p.car && game.car(p.car),
      list = [],
      y = groundAt(p.x, p.z) + .1;
    if (c)
      for (const o of [-1.45, 0, 1.45]) outline(list, { x: c.x + Math.sin(c.a) * o, z: c.z + Math.cos(c.a) * o, r: .95 }, y);
    else outline(list, { x: p.x, z: p.z, r: .45 }, y + (p.h ?? 0));
    const a = this.me.geometry.attributes.position;
    a.array.fill(0);
    a.array.set(list.slice(0, a.array.length));
    a.needsUpdate = true;
    this.me.geometry.computeBoundingSphere();
  }
}
