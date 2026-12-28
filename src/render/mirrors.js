// Wing mirrors. The models have mirror housings with a flat grey face where the glass is; a pane of glass is laid just behind
// it, and it shines with the sky and street round it (the scene's environment, on the qualities that have one). A live view of
// the road behind in your own car's mirrors was tried and measured: about 2.3 ms more a frame on 'high' (40.3 against 38.0 ms,
// median, on the test laptop) for a picture some 13 by 4 pixels from the follow camera, so it was left out.
import { send } from './send.js';
import * as THREE from 'three';

/** The glass of the driver's-side mirror in each model's own frame (forward +z, the driver's side +x), metres: [x0, x1, y0, y1, z],
 *  the other side its reflection. Measured from the models' own mirror faces (small panels looking straight back, standing out
 *  beside the front of the doors) and checked against pictures of every model with the glass painted magenta. The fifties
 *  saloon and the limousine were built without door mirrors. */
const PANES = {
  sedan: [.74, .93, .90, .98, .445],
  cruiser: [.72, .93, .93, 1.03, .495],
  cab: [.90, 1.0, 1.11, 1.17, .625],
  muscle: [.91, 1.02, .92, 1.01, .275],
  roadster: [.73, .81, .85, .92, .145],
  scout: [.90, 1.02, 1.27, 1.40, .485],
  wagon: [.72, .94, .94, 1.04, .435],
  van: [.82, .96, 1.76, 1.87, 1.275],
  ambulance: [.99, 1.12, 1.33, 1.46, 1.515],
  pickup: [.71, .94, 1.14, 1.26, .705],
  boxtruck: [1.06, 1.20, 1.29, 1.55, 2.005],
  hatch: [.80, .87, .99, 1.08, .485],
};
const findMirrors = (kind) => {
  const p = PANES[kind];
  if (!p) return [];
  const [x0, x1, y0, y1, z] = p;
  return [
    { side: 1, x0, x1, y0, y1, z },
    { side: -1, x0: -x1, x1: -x0, y0, y1, z },
  ];
};

/** Both panes of a model as one shape, facing back. */
function panes(list) {
  const pos = [],
    index = [];
  for (const m of list) {
    const k = pos.length / 3;
    pos.push(m.x0, m.y0, m.z, m.x1, m.y0, m.z, m.x1, m.y1, m.z, m.x0, m.y1, m.z);
    index.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 2 ? -1 : 0)),
      3,
    ),
  );
  g.setIndex(index);
  return g;
}

export class Mirrors {
  constructor(group, sets, n, q) {
    this.kinds = {};
    this.found = {};
    const glass = (this.glass = q.rich
      ? new THREE.MeshStandardMaterial({
          color: '#c9d0d4',
          metalness: 1,
          roughness: .04,
          envMapIntensity: 1.5,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshBasicMaterial({ color: '#8d9aa2', side: THREE.DoubleSide }));
    for (const [k, set] of Object.entries(sets)) {
      const list = findMirrors(k);
      this.found[k] = list;
      if (!list.length) continue;
      const g = panes(list),
        mesh = new THREE.InstancedMesh(g, glass, n);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      group.add(mesh);
      this.kinds[k] = mesh;
    }
  }
  begin() {
    for (const m of Object.values(this.kinds)) m.count = 0;
  }
  /** One car's mirrors this picture, with its body's matrix and its distance from the camera. */
  put(kind, M, far) {
    const m = this.kinds[kind];
    if (m && far < 40) m.setMatrixAt(m.count++, M);
  }
  end() {
    for (const m of Object.values(this.kinds)) {
      m.visible = m.count > 0;
      send(m);
    }
  }
  dispose() {
    for (const m of Object.values(this.kinds)) {
      m.removeFromParent();
      m.geometry.dispose();
      m.dispose();
    }
    this.glass.dispose();
  }
}
