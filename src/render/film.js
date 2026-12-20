// What happens to the picture after the town is drawn: shade gathers in corners, bright lamps bloom, and the colours are graded.
// Also draws the street upside down into a small picture, which the wet ground and the sea reflect.
import * as THREE from 'three';
import { shared } from './materials.js';

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    vertexShader: FULL,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

export class Film {
  constructor(gl, q) {
    this.gl = gl;
    this.q = q;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples });
    if (q.corners) this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.glow = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, half));
    if (q.corners) this.dark = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
    const t = () => ({ value: null }),
      px = () => ({ value: new THREE.Vector2() });
    this.down = pass(
      `uniform sampler2D a; uniform vec2 px; uniform float first; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec3 s = min(texture2D(a, vUv + vec2(i, j) * px).rgb, vec3(12.)); c += s * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); } c /= 16.;
        if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.85, 2.2, l); } gl_FragColor = vec4(c, 1.); }`,
      { a: t(), px: px(), first: { value: 0 } },
    );
    this.up = pass(
      `uniform sampler2D a, b; uniform vec2 px; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(a, vUv + vec2(i, j) * px * 1.2).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }`,
      { a: t(), b: t(), px: px() },
    );
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    this.ao = pass(
      `uniform sampler2D z; uniform vec2 px; uniform mat4 un; uniform mat4 pr; varying vec2 vUv;
      vec3 at(vec2 u){ vec4 p = un * vec4(vec3(u, texture2D(z, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
      void main(){ vec3 p = at(vUv); if (p.z < -90.) { gl_FragColor = vec4(1.); return; } vec3 n = normalize(cross(dFdx(p), dFdy(p))); float r = .75, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, s = 0.;
        for (int i = 0; i < 12; i++) { float a = turn + float(i) * 2.39996, q = sqrt((float(i) + .5) / 12.) * r; vec2 o = vec2(cos(a), sin(a)) * q * pr[1][1] * .5 / -p.z; o.x *= px.x / px.y; vec3 d = at(vUv + o) - p; float l = length(d); s += max(0., dot(n, d) / (l + .001) - .08) * smoothstep(r * 1.6, r * .4, l); }
        gl_FragColor = vec4(vec3(pow(max(0., 1. - s / 12. * 2.1), 1.3)), 1.); }`,
      { z: t(), px: px(), un: { value: new THREE.Matrix4() }, pr: { value: new THREE.Matrix4() } },
    );
    this.soft = pass(
      'uniform sampler2D a; uniform vec2 px; varying vec2 vUv; void main(){ float c = 0.; for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) c += texture2D(a, vUv + (vec2(i, j) + .5) * px).r; gl_FragColor = vec4(vec3(c / 16.), 1.); }',
      { a: t(), px: px() },
    );
    this.end = pass(
      `uniform sampler2D a, glow, dark; uniform float uNight, uTime, corners; varying vec2 vUv;
      vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){ vec3 c = texture2D(a, vUv).rgb; if (corners > .5) c *= texture2D(dark, vUv).r; c += texture2D(glow, vUv).rgb * .16;
        vec2 e = vUv - .5; c *= 1. - dot(e, e) * .42; c = film(c * .72);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.06); c = mix(c * vec3(.97, 1., 1.045), c * vec3(1.03, 1.005, .965), smoothstep(.06, .62, l));   // cool shadows, warm lights
        c = mix(c, c * c * (3. - 2. * c), .22); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) / 128.; gl_FragColor = vec4(c, 1.); }`,
      { a: t(), glow: t(), dark: t(), uNight: shared.uNight, uTime: shared.uTime, corners: { value: q.corners ? 1 : 0 } },
    );
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    this.scene.setSize(w, h);
    this.glow.forEach((g, k) => g.setSize(Math.max(2, w >> (k + 1)), Math.max(2, h >> (k + 1))));
    this.dark?.forEach((d) => d.setSize(w >> 1, h >> 1));
  }
  run(m, to) {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    this.gl.render(this.quad, this.cam);
  }
  draw(scene, camera) {
    const gl = this.gl;
    gl.toneMapping = THREE.NoToneMapping;
    gl.setRenderTarget(this.scene);
    gl.render(scene, camera);
    const keep = { calls: gl.info.render.calls, triangles: gl.info.render.triangles },
      auto = gl.autoClear;
    if (this.dark) {
      const u = this.ao.uniforms;
      u.z.value = this.scene.depthTexture;
      u.px.value.set(1 / this.dark[0].width, 1 / this.dark[0].height);
      u.px.value.set(this.dark[0].height / this.dark[0].width, 1);
      u.un.value.copy(camera.projectionMatrixInverse);
      u.pr.value.copy(camera.projectionMatrix);
      this.run(this.ao, this.dark[0]);
      this.soft.uniforms.a.value = this.dark[0].texture;
      this.soft.uniforms.px.value.set(1 / this.dark[0].width, 1 / this.dark[0].height);
      this.run(this.soft, this.dark[1]);
    }
    let from = this.scene;
    this.glow.forEach((g, k) => {
      const u = this.down.uniforms;
      u.a.value = from.texture;
      u.px.value.set(1 / from.width, 1 / from.height);
      u.first.value = k ? 0 : 1;
      this.run(this.down, g);
      from = g;
    });
    gl.autoClear = false;
    for (let k = 3; k > 0; k--) {
      const u = this.up.uniforms;
      u.a.value = this.glow[k].texture;
      u.px.value.set(1 / this.glow[k].width, 1 / this.glow[k].height);
      this.run(this.up, this.glow[k - 1]);
    }
    gl.autoClear = auto;
    const e = this.end.uniforms;
    e.a.value = this.scene.texture;
    e.glow.value = this.glow[0].texture;
    if (this.dark) e.dark.value = this.dark[1].texture;
    this.run(this.end, null);
    this.drawn = keep;
  }
}

/** The world mirrored in the ground. Only drawn when something will show it: wet streets, or the sea in view. */
export class Mirror {
  constructor(gl, share) {
    this.gl = gl;
    this.share = share;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.PerspectiveCamera();
    this.plane = new THREE.Plane();
    this.v = new THREE.Vector4();
    this.flip = new THREE.Matrix4();
    shared.uMirror.value = this.target.texture;
  }
  size(w, h) {
    this.target.setSize(Math.max(4, Math.round(w * this.share * .6)), Math.max(4, Math.round(h * this.share * .6)));
  }
  draw(scene, camera, level, hide) {
    const c = this.cam,
      gl = this.gl;
    this.flip.makeScale(1, -1, 1).setPosition(0, 2 * level, 0);
    // The view through the mirror is the same camera in an upside-down world. Two flips keep the triangles facing the right way.
    c.matrixAutoUpdate = false;
    c.matrixWorldAutoUpdate = false;
    c.matrixWorld
      .copy(this.flip)
      .multiply(camera.matrixWorld)
      .multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.projectionMatrix.copy(camera.projectionMatrix);
    this.plane.set(new THREE.Vector3(0, 1, 0), -level - .02).applyMatrix4(c.matrixWorldInverse);
    const p = c.projectionMatrix.elements,
      cp = this.v.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant); // cut away what is below the ground
    const q = new THREE.Vector4((Math.sign(cp.x) + p[8]) / p[0], (Math.sign(cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    p[2] = cp.x;
    p[6] = cp.y;
    p[10] = cp.z + 1;
    p[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const shown = hide.map((o) => o.visible),
      on = shared.uMirrorOn.value,
      shadows = gl.shadowMap.needsUpdate,
      tone = gl.toneMapping;
    hide.forEach((o) => {
      o.visible = false;
    });
    shared.uMirrorOn.value = 0;
    gl.shadowMap.needsUpdate = false;
    gl.toneMapping = THREE.NoToneMapping;
    shared.uMirror.value = null;
    gl.setRenderTarget(this.target);
    gl.render(scene, c);
    gl.setRenderTarget(null);
    shared.uMirror.value = this.target.texture;
    gl.toneMapping = tone;
    gl.shadowMap.needsUpdate = shadows;
    hide.forEach((o, k) => {
      o.visible = shown[k];
    });
    shared.uMirrorOn.value = on;
  }
}
