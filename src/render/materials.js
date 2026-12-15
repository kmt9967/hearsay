// Shader materials for walls (windows that light up at night), sea and sky. Shared uniforms drive them all.
import * as THREE from 'three';

export const shared = { uNight: { value: 0 }, uTime: { value: 0 } };

export function facade() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFace; attribute float aSeed; varying vec4 vFace; varying float vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFace = aFace; vSeed = aSeed;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; varying vec4 vFace; varying float vSeed;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lit = vec3(0.);
        if (vFace.z > .5) {
          float cols = max(1., floor(vFace.w / 2.7));
          vec2 cell = vec2(vFace.x / (vFace.w / cols), vFace.y / 3.3), id = floor(cell), f = fract(cell);
          float shop = step(id.y, .5) * step(1.5, vFace.z);
          vec2 lo = mix(vec2(.27, .24), vec2(.1, .2), shop), hi = mix(vec2(.73, .8), vec2(.9, .82), shop);
          float win = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y);
          float frame = step(lo.x - .05, f.x) * step(f.x, hi.x + .05) * step(lo.y - .04, f.y) * step(f.y, hi.y + .04) - win;
          float bar = max(step(abs(f.x - .5), .018), step(abs(f.y - .55), .016)) * win;
          float r = h21(id + vSeed * 7.13), on = step(1. - mix(.5, .95, shop), r) * uNight;
          diffuseColor.rgb *= .94 + .1 * h21(floor(vec2(vFace.x * 1.6, vFace.y * 4.)) + vSeed);
          diffuseColor.rgb *= 1. - .22 * step(.955, fract(vFace.y / 3.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .04, frame);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .1, .15) + .07 * f.y, win * (1. - bar));
          vec3 warm = mix(vec3(1., .55, .2), vec3(1., .76, .42), h21(id.yx + vSeed));
          lit = warm * on * win * (1. - bar) * (.7 + .4 * f.y);
          lit += diffuseColor.rgb * vec3(1., .6, .28) * uNight * exp(-vFace.y * .3) * .55;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += lit;`);
  };
  return m;
}

export const seaMaterial = () => new THREE.ShaderMaterial({
  uniforms: { ...shared, uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() } },
  vertexShader: `
    uniform float uTime; varying vec3 vP;
    void main(){
      vec3 p = position;
      p.y += sin(p.x * .09 + uTime * .9) * .22 + sin(p.z * .13 - uTime * .7) * .2;
      vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: `
    uniform float uTime, uNight; uniform vec3 uDeep, uSky; varying vec3 vP;
    float n(vec2 p){ return sin(p.x + sin(p.y * 1.3 + uTime * .6)) * sin(p.y * .9 - uTime * .5 + sin(p.x * .7)); }
    void main(){
      float w = n(vP.xz * .35) + .6 * n(vP.zx * .8 + 4.), d = length(cameraPosition - vP);
      vec3 v = normalize(cameraPosition - vP);
      float fr = pow(1. - max(v.y, 0.), 3.);
      vec3 c = mix(uDeep, uSky, clamp(fr * .9 + w * .05, 0., 1.));
      c += smoothstep(.95, 1.35, w) * mix(vec3(.16), vec3(.5, .32, .14), uNight) * (1. - smoothstep(30., 160., d));
      gl_FragColor = vec4(mix(c, uSky, smoothstep(140., 420., d)), 1.);
      #include <colorspace_fragment>
    }`,
});

export const skyMaterial = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { ...shared, uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } },
  vertexShader: `
    varying vec3 vD;
    void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform vec3 uTop, uLow; uniform float uNight; varying vec3 vD;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
    void main(){
      float k = pow(clamp(vD.y * 1.5 + .06, 0., 1.), .6);
      vec3 c = mix(uLow, uTop, k);
      c += step(.9975, h(floor(vD * 170.))) * uNight * k * .8;
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});

let dot;
/** A soft round spot, used for lamp glow. */
export function radial() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}
