// The time trials' start lines, the light over the next gate, and the postcards that are still out there.
import * as THREE from 'three';
import { groundAt } from '../core/city.js';
import { CARDS, TRIALS, trialTarget } from '../core/outings.js';

export class OutingSights {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 4; j++) {
        x.fillStyle = (i + j) % 2 ? '#14151a' : '#f1efe8';
        x.fillRect(i * 8, j * 8, 8, 8);
      }
    const check = new THREE.CanvasTexture(c);
    check.colorSpace = THREE.SRGBColorSpace;
    check.anisotropy = 4;
    const line = new THREE.PlaneGeometry(7.2, 1.4).rotateX(-Math.PI / 2),
      paint = new THREE.MeshLambertMaterial({ map: check, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const t of TRIALS) {
      const m = new THREE.Mesh(line, paint),
        at = { x: t.start.x + Math.sin(t.start.a) * 3, z: t.start.z + Math.cos(t.start.a) * 3 };
      m.position.set(at.x, groundAt(at.x, at.z) + .025, at.z);
      m.rotation.y = t.start.a;
      this.group.add(m);
    }
    const fade = document.createElement('canvas');
    fade.width = 2;
    fade.height = 64;
    const y = fade.getContext('2d'),
      g = y.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,190,92,0)');
    g.addColorStop(1, 'rgba(255,190,92,.75)');
    y.fillStyle = g;
    y.fillRect(0, 0, 2, 64);
    const glow = new THREE.CanvasTexture(fade);
    glow.colorSpace = THREE.SRGBColorSpace;
    this.gate = new THREE.Mesh(
      new THREE.CylinderGeometry(4, 4, 9, 28, 1, true),
      new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.gate.visible = false;
    this.group.add(this.gate);
    const face = document.createElement('canvas');
    face.width = 96;
    face.height = 64;
    const z = face.getContext('2d');
    z.fillStyle = '#f4ead0';
    z.fillRect(0, 0, 96, 64);
    z.fillStyle = '#5a94b8';
    z.fillRect(6, 6, 84, 26);
    z.fillStyle = '#4f7a5b';
    z.fillRect(6, 32, 84, 26);
    z.fillStyle = '#f0c860';
    z.beginPath();
    z.arc(70, 20, 7, 0, 7);
    z.fill();
    z.fillStyle = '#b8483a';
    z.fillRect(22, 26, 16, 16);
    const pic = new THREE.CanvasTexture(face);
    pic.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.PlaneGeometry(.42, .28),
      mat = new THREE.MeshLambertMaterial({
        map: pic,
        side: THREE.DoubleSide,
        emissive: '#fff2d0',
        emissiveMap: pic,
        emissiveIntensity: .35,
      });
    this.cards = CARDS.map(([cx, cz]) => {
      const m = new THREE.Mesh(card, mat);
      m.position.set(cx, groundAt(cx, cz) + .75, cz);
      this.group.add(m);
      return m;
    });
  }
  update(game, now, camera) {
    const s = game.state,
      t = trialTarget(s);
    this.gate.visible = !!t;
    if (t) this.gate.position.set(t.x, groundAt(t.x, t.z) + 4.4, t.z);
    this.cards.forEach((m, i) => {
      m.visible = !s.cards?.includes(i) && Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z) < 70;
      if (m.visible) {
        m.rotation.y = now * 1.1 + i;
        m.position.y = groundAt(m.position.x, m.position.z) + .75 + Math.sin(now * 1.7 + i) * .06;
      }
    });
  }
}
