import * as THREE from 'three';

/** The direction a set of points is thinnest in: for a wheel, its axle (the smallest spread, by the covariance). */
export function axle(points) {
  const c = points.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / points.length),
    C = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
  for (const q of points) {
    const d = [q.x - c.x, q.y - c.y, q.z - c.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (d[i] * d[j]) / points.length;
  }
  const tr = C[0][0] + C[1][1] + C[2][2];
  let e = [1, 0, 0]; // the largest of (trace - C) is the smallest of C
  for (let it = 0; it < 300; it++) {
    const n = [0, 1, 2].map((i) => tr * e[i] - (C[i][0] * e[0] + C[i][1] * e[1] + C[i][2] * e[2])),
      l = Math.hypot(...n);
    e = n.map((x) => x / l);
  }
  return new THREE.Vector3(...e);
}
