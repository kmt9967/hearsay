// Fog that lies in banks: thick here, thin there, drifting through the streets, and lowest in the low places, so roofs and hills
// stand out of it. The engine's own fog is one even grey; this puts a few lines into the piece of shader every material shares.
// The banks are where the rules have them (bank in core/weather.js): in a thick one, people really do see less far.
import * as THREE from 'three';
import { bankPhase } from '../core/weather.js';

/** Where the banks have drifted to, and how much of it there is (w: 0 none, and then none of this is worked out). A plain object, so all materials share it. */
export const banks = { x: 0, y: 0, z: 0, w: 0 };
export function drift(t, much) {
  const [a, b, c] = bankPhase(t);
  banks.x = a;
  banks.y = b;
  banks.z = c;
  banks.w = much < .01 ? 0 : much;
}

/** How much thicker than even the fog is between the eye and a place: 1 is as before. */
export const BANKS = `
  float bankAt(vec2 p) { return smoothstep(.2, .8, .5 + .5 * sin(p.x * .052 + sin(p.y * .037 + fogBank.x) * 1.6 + fogBank.y) * sin(p.y * .061 + sin(p.x * .029 + fogBank.x) * 1.3 - fogBank.z)); }
  float thick(vec3 eye, vec3 p) {
    if (fogBank.w <= 0.) return 1.;
    vec3 v = p - eye; float d = length(v); v *= min(1., 80. / max(d, .01)); float b = bankAt(eye.xz + v.xz * .25) * .55 + bankAt(eye.xz + v.xz * .75) * .45;
    return mix(1., (.4 + 1.25 * b) * mix(1., .35, smoothstep(7., 30., mix(eye.y, p.y, .7))), fogBank.w);
  }`;

const C = THREE.ShaderChunk,
  swap = (chunk, from, to) => {
    if (!C[chunk].includes(from)) throw new Error(`the engine's ${chunk} has changed`);
    C[chunk] = C[chunk].replace(from, to);
  };
swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogAt;');
swap(
  'fog_vertex',
  'vFogDepth = - mvPosition.z;',
  'vFogDepth = - mvPosition.z; vFogAt = mvPosition.xyz * mat3(viewMatrix) + cameraPosition;',
); // back from the eye's axes to the town's
swap(
  'fog_pars_fragment',
  'varying float vFogDepth;',
  `varying float vFogDepth; varying vec3 vFogAt; uniform vec4 fogBank;${BANKS}`,
);
swap(
  'fog_fragment',
  'smoothstep( fogNear, fogFar, vFogDepth )',
  'smoothstep( fogNear, fogFar, vFogDepth * thick(cameraPosition, vFogAt) )',
);
for (const k of Object.values(THREE.ShaderLib)) if (k.uniforms?.fogColor) k.uniforms.fogBank = { value: banks };
