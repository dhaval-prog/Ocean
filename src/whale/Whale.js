// A giant humpback whale that now and then glides past under the boat.
//
// The model (public/models/whale.glb) is reshaped when it loads so it reads well
// from above: a broad, rounded head, a massive torso, a slim tail stock, big
// two-lobed flukes and long pectoral fins laid out flat and swept back. It is
// drawn in a soft, painterly way just under the surface: tinted by the sea's own
// colours (deeper = more tinted, very deep = gone), mottled skin, pale scars, a
// soft rim light and caustic light rippling over its back.
//
// A visit: a faint sonar ping, then a dark shadow rises from the deep and it
// passes beside the boat, blowing now and then (a little rainbow in the sun,
// glowing plankton at night). If the boat is close it slows, rolls to look up
// at it with one eye and swims alongside for a while. Some visits it leaps
// clear of the water (a breach), some it blows a ring of bubbles and lunges up
// through the middle with its throat full, some end with a tail-up dive. On
// calm nights its song drifts in before it arrives. Tap it and it calls back.
//
//   const whale = new Whale(scene, ocean, { camera, on });   // on(kind, info): 'call' | 'splash' | 'ping' | 'song' | 'crash'
//   whale.update(dt, { focus, boat, boatSpeed, allowed, light, night, rain, calm });
//   whale.cameraWant           // 0 … 1: how much the camera should rise to show it whole
//   whale.hit(x, z)            // is (x, z) on the whale's back?
//   whale.poke()               // it calls back
//   whale.visit({ event })     // start a visit now ('breach' | 'bubble' | 'dive' | 'pass')

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MODEL = '/models/whale.glb';
const SCALE = 1.55;            // ≈ 23 units nose to fluke: about ten boat lengths
const DEPTH = 2.7;             // swimming depth: the back just under the surface
const DEEP = 6.4;              // arriving: a dark shadow down in the deep
const SPEED = 2.4;             // units / s — slow and majestic
const REACH = 46;              // it appears / leaves this far from the view centre
const BODY_HALF = 7.6 * SCALE, BODY_W = 2.5 * SCALE;   // hit ellipse

// ---------------------------------------------------------------- the shape
// body profile multipliers along the length (x: +7 head … −7 tail)
const PX = [7.2, 6, 5, 4, 2, 0, -1, -2, -3, -4, -5, -6, -7.5];
const PW = [2.6, 1.5, 1.38, 1.45, 1.6, 1.62, 1.55, 1.38, 1.12, 0.88, 0.72, 0.78, 0.9];   // width
const PH = [0.8, 0.85, 0.9, 1.0, 1.15, 1.18, 1.12, 1.04, 0.94, 0.82, 0.78, 0.82, 0.9];    // height
const prof = (arr, x) => {
  if (x >= PX[0]) return arr[0];
  for (let i = 1; i < PX.length; i++) if (x >= PX[i]) { const t = (x - PX[i]) / (PX[i - 1] - PX[i]), e = t * t * (3 - 2 * t); return arr[i] + (arr[i - 1] - arr[i]) * e; }
  return arr[arr.length - 1];
};
const YC = -0.2;                                                          // the body's centre line
const lift = x => THREE.MathUtils.smoothstep(-x, 2.5, 7.0) * 1.1;          // the tail stock rises toward the surface
const shape = v => { v.z *= prof(PW, v.x); v.y = YC + (v.y - YC) * prof(PH, v.x) + lift(v.x); return v; };
const FLUKE_LEN = 1.3, FLUKE_SPAN = 1.45;

// colours: deep teal / blue-green, lighter fins, pale patches
const COL = {
  skin_body_painted: '#86d0cc', skin_teal_slate: '#3f8288', skin_teal_slate_0: '#3f8288', skin_teal_slate_1: '#3f8288',
  groove_deep_teal: '#7fb9b4', belly_pale_teal: '#a9cfc8', fin_white: '#cfe6df', patch_white: '#c6dcd6',
  mouth_line: '#16323a', blowhole_dark: '#122a30', eye_black: '#0d1d22',
};

const anc = (o, re) => { for (let p = o; p; p = p.parent) if (re.test(p.name || '')) return p.name; return null; };
const smooth = t => t * t * (3 - 2 * t);
// piecewise-smooth keyframes: key(t, [t0, t1, …], [v0, v1, …])
function key(t, T, V) {
  if (t <= T[0]) return V[0];
  for (let i = 1; i < T.length; i++) if (t <= T[i]) return V[i - 1] + (V[i] - V[i - 1]) * smooth((t - T[i - 1]) / (T[i] - T[i - 1]));
  return V[V.length - 1];
}

function softGradient() {   // four soft bands: painterly, not hard cel
  const tex = new THREE.DataTexture(new Uint8Array([70, 120, 170, 220]), 4, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- the look
function paint(mat, uni, ink) {
  mat.transparent = true;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aKind; attribute float aFin;
        uniform float uPhase; uniform float uBeat; uniform float uSway; uniform float uFlex; uniform float uCurl; uniform float uGulp;
        varying vec3 vLoc; varying vec3 vW; varying float vKind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLoc = transformed; vKind = aKind;
        // the flukes curl about their root (in a dive they fold back to show their underside)
        float cw = smoothstep(-5.8, -6.6, transformed.x);
        if (cw > 0.0 && uCurl != 0.0) {
          vec2 r = vec2(transformed.x + 6.2, transformed.y - 0.9); float ca0 = cos(uCurl * cw), sa0 = sin(uCurl * cw);
          transformed.x = -6.2 + r.x * ca0 - r.y * sa0; transformed.y = 0.9 + r.x * sa0 + r.y * ca0;
        }
        // lunge feeding: the pleated throat balloons
        if (uGulp > 0.0 && aFin == 0.0) {
          float gw = smoothstep(0.0, 2.5, transformed.x) * smoothstep(-0.1, -1.1, transformed.y) * (1.0 - smoothstep(6.0, 7.4, transformed.x));
          transformed.y -= uGulp * gw * 1.1; transformed.z *= 1.0 + 0.4 * uGulp * gw;
        }
        // the swim: a wave runs down the body, growing toward the tail (up-and-down beat, a little sway)
        float bt = clamp((2.0 - transformed.x) / 9.0, 0.0, 1.0); bt *= bt;
        float wv = transformed.x * 0.42 - uPhase;
        transformed.y += uBeat * bt * sin(wv);
        transformed.z += uSway * bt * sin(wv + 1.3);
        transformed.y += abs(aFin) * uFlex;                       // the long fins flex softly
        ${ink ? 'transformed += normalize(normal) * 0.035;' : ''}
        vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLoc; varying vec3 vW; varying float vKind;
        uniform float uSurf; uniform vec3 uDeep; uniform vec3 uMid; uniform float uT; uniform float uFade; uniform float uLight;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm(vec3 p){ return 0.55*n3(p) + 0.3*n3(p*2.1) + 0.15*n3(p*4.3); }`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec3 c = gl_FragColor.rgb;
        ${ink ? '' : `
        // painterly skin: turquoise & grey mottling, scattered pale scars, smoother on top
        float m = fbm(vLoc * vec3(0.7, 1.2, 1.2));
        c = mix(c, c * vec3(1.25, 1.45, 1.4) + vec3(0.02, 0.06, 0.06), smoothstep(0.58, 0.72, m) * 0.55 * vKind);
        c = mix(c, vec3(dot(c, vec3(0.33))) * 1.15, smoothstep(0.62, 0.8, fbm(vLoc * 1.9 + 7.0)) * 0.35 * vKind);
        float scar = step(0.985, h3(floor(vLoc * vec3(3.0, 6.0, 6.0)))) * step(vLoc.y, 0.6) * vKind;
        c = mix(c, vec3(0.75, 0.85, 0.82), scar * 0.7);
        // soft rim light on the jaw, fin edges and tail
        vec3 nv = normalize(vNormal), vv = normalize(vViewPosition);
        c += vec3(0.25, 0.48, 0.47) * pow(1.0 - abs(dot(nv, vv)), 2.2) * 0.45 * (0.35 + 0.65 * uLight);`}
        // under the water: tinted toward the sea, caustics on the back; very deep fades away
        float depth = uSurf - vW.y;
        float d = clamp(depth / 4.0, 0.0, 1.0), under = step(0.0, depth);
        float ca = sin(vW.x * 1.7 + sin(vW.z * 1.3 + uT) * 1.4) * sin(vW.z * 1.9 + sin(vW.x * 1.1 - uT * 0.8) * 1.2);
        c += vec3(0.55, 0.85, 0.85) * pow(max(ca, 0.0), 6.0) * 0.22 * under * (1.0 - d) * uLight;
        c = mix(c, mix(uMid, uDeep, d) * 0.85, 0.16 + 0.34 * d * under);      // continuous across the waterline
        // deeper still it is just a dark shape: a shadow rising from the deep
        float sh = smoothstep(3.6, 6.2, depth);
        c = mix(c, uDeep * 0.45, sh * 0.8);
        gl_FragColor.rgb = c;
        float a = ${ink ? '0.32 * (1.0 - 0.7 * d)' : 'mix(1.0, 0.96 - 0.2 * d, under)'};
        gl_FragColor.a = a * uFade * (1.0 - 0.3 * sh) * (1.0 - smoothstep(7.5, 13.0, depth));`);
  };
  return mat;
}

// ---------------------------------------------------------------- cartoon foam
// Flat foam-coloured blobs with crisp edges, drawn like the sea's own foam: each
// one holds its shape, then dissolves into lace (holes open until only the
// outline is left) instead of blurring away. Four blob shapes in one atlas.
function foamAtlas() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N * 2;
  const x = c.getContext('2d'), img = x.createImageData(N * 2, N * 2), d = img.data;
  const hash = (a, b, s) => { const h = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
  const noise = (u, v, s) => {
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
    return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b;
  };
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * N, oy = Math.floor(cell / 2) * N, ph = [0, 1, 2, 3].map(k => hash(cell, k, 9) * 6.283);
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = (px + 0.5) / N * 2 - 1, v = (py + 0.5) / N * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u);
      // a wobbly, lumpy outline (a few lobes), like the sea's foam patches
      const R = 0.72 + 0.1 * Math.sin(a * 3 + ph[0]) + 0.07 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 7 + ph[2]) + (noise(u * 3 + cell * 5, v * 3, 3) - 0.5) * 0.12;
      const field = Math.max(0, Math.min(1, 1 - r / R));                          // 1 in the middle → 0 at the edge
      const holes = noise(u * 4.2 + cell * 9, v * 4.2 + ph[3], 7) * 0.7 + noise(u * 9, v * 9 + cell, 11) * 0.3;
      const k = ((oy + py) * N * 2 + ox + px) * 4;
      d[k] = field * 255; d[k + 1] = holes * 255; d[k + 2] = 0; d[k + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}

class Foam {
  constructor(scene, max = 420, { glow = false } = {}) {
    this.uni = { uMap: { value: foamAtlas() }, uCol: { value: new THREE.Color(glow ? '#7ff0ff' : '#f2ffff') }, uOpacity: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        attribute float aCell; attribute float aLace; attribute float aFade;
        varying vec2 vUv; varying float vLace; varying float vFade;
        void main() {
          vUv = (uv + vec2(mod(aCell, 2.0), floor(aCell / 2.0))) * 0.5;
          vLace = aLace; vFade = aFade;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform vec3 uCol; uniform float uOpacity;
        varying vec2 vUv; varying float vLace; varying float vFade;
        void main() {
          vec4 tx = texture2D(uMap, vUv);
          float f = tx.r, aa = max(fwidth(f) * 1.2, 0.004);
          float body = smoothstep(0.03, 0.03 + aa, f);
          float rim = body * (1.0 - smoothstep(0.17, 0.17 + aa, f));                 // clean outline band
          float ht = mix(1.05, 0.34, vLace);                                          // lace opens as it fades
          float hole = smoothstep(ht - 0.015, ht, tx.g);
          float a = max(body * (1.0 - hole), rim * (1.0 - vLace * 0.35)) * vFade * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uCol, a);
        }`,
    });
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.aCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.aLace = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.aFade = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.aCell.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCell', this.aCell); geo.setAttribute('aLace', this.aLace); geo.setAttribute('aFade', this.aFade);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.count = 0;
    scene.add(this.mesh);
    this.max = max; this.p = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._v = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0);
  }
  /** A blob: on the surface (vy = 0) or flying (spray falls back and settles as surface foam). */
  add(x, y, z, size, life, vx = 0, vy = 0, vz = 0, stretch = 1, rot = Math.random() * 6.28) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, size: size * 1.35, life, age: 0, rot, stretch, cell: Math.floor(Math.random() * 4), fly: vy !== 0 });
  }
  update(dt, base) {
    const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) {
      const f = P[i]; f.age += dt;
      if (f.fly) {
        f.vy -= 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        if (f.y <= base + 0.05 && f.vy < 0) { f.fly = false; f.y = base + 0.05; f.vx *= 0.15; f.vz *= 0.15; f.age = Math.max(f.age, f.life * 0.3); }
      } else { f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= 1 - dt; f.vz *= 1 - dt; f.y = base + 0.05; }
      if (f.age >= f.life) P.splice(i, 1);
    }
    const m = this._m, q = this._q, s = this._s, v = this._v;
    for (let i = 0; i < P.length; i++) {
      const f = P[i], k = f.age / f.life;
      // pops in, spreads a little as it settles, then dissolves into lace (the size holds, like the sea's patches)
      const sz = f.size * (f.fly ? 0.8 : 0.85 + 0.3 * Math.min(1, k * 2.5)) * Math.min(1, 0.4 + f.age * 6);
      q.setFromAxisAngle(this._up, f.rot);
      m.compose(v.set(f.x, f.y, f.z), q, s.set(sz * f.stretch, 1, sz));
      this.mesh.setMatrixAt(i, m);
      this.aCell.setX(i, f.cell);
      this.aLace.setX(i, f.fly ? 0 : smooth(Math.max(0, (k - 0.35) / 0.6)));
      this.aFade.setX(i, 1 - smooth(Math.max(0, (k - 0.88) / 0.12)));
    }
    this.mesh.count = P.length;
    this.mesh.instanceMatrix.needsUpdate = this.aCell.needsUpdate = this.aLace.needsUpdate = this.aFade.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the whale
export class Whale {
  constructor(scene, ocean, { camera, on } = {}) {
    this.scene = scene; this.ocean = ocean; this.camera = camera; this.on = on;
    this.ready = false; this.active = false; this.cameraWant = 0;
    this.event = null; this.visits = 0;
    this.wait = 22 + Math.random() * 10;                     // the first visit comes fairly soon
    this.uni = {
      uSurf: { value: ocean.base }, uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() },
      uT: { value: 0 }, uFade: { value: 0 }, uLight: { value: 1 },
      uPhase: { value: 0 }, uBeat: { value: 0.55 }, uSway: { value: 0.22 }, uFlex: { value: 0 }, uCurl: { value: 0 }, uGulp: { value: 0 },
    };
    this.group = new THREE.Group(); this.group.visible = false;   // position + heading on the sea
    this.body = new THREE.Group(); this.group.add(this.body);     // pitch / roll / scale
    this.body.scale.setScalar(SCALE);
    scene.add(this.group);
    this.foam = new Foam(scene);
    this.glow = new Foam(scene, 160, { glow: true });           // night: the blow sparkles with plankton
    this.rainbow = this._makeRainbow(); scene.add(this.rainbow);
    this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(1, 0, 0);
    this.heading = 0; this.pitch = 0; this.roll = 0; this.depth = DEPTH; this.flex = 0;
    this._load();
  }

  async _load() {
    let root;
    try { root = (await new GLTFLoader().loadAsync(MODEL)).scene; } catch (e) { console.warn('whale model failed to load', e); return; }
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), col = new THREE.Color(), parts = [], inkParts = [], fins = {};
    const list = []; root.traverse(o => o.isMesh && list.push(o));
    for (const o of list) {
      const g = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
      const fin = anc(o, /^pectoral_(left|right)$/), tail = anc(o, /fluke/);
      const pos = g.attributes.position, v = new THREE.Vector3();
      if (tail) {      // big symmetrical two-lobed fluke, flat, on the slim stock
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); v.x = -6.4 + (v.x + 6.4) * FLUKE_LEN; v.z *= FLUKE_SPAN; v.y = YC + (v.y - YC) * 0.6 + 1.15; pos.setXYZ(i, v.x, v.y, v.z); }
      } else if (fin) (fins[fin] ||= []).push(g);
      else if (/^eye_(left|right)$/.test(o.name)) {            // a slightly bigger eye, so its look reads from above
        g.computeBoundingBox(); const c0 = g.boundingBox.getCenter(new THREE.Vector3());
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(c0).multiplyScalar(1.7).add(c0); shape(v); pos.setXYZ(i, v.x, v.y, v.z); }
      }
      else for (let i = 0; i < pos.count; i++) { shape(v.fromBufferAttribute(pos, i)); pos.setXYZ(i, v.x, v.y, v.z); }
      // colour per vertex (the body keeps the model's painted shading), skin flag, fin flag
      const name = o.material.name;
      col.set(tail ? '#2f6c74' : fin ? (/knob/.test(o.name) ? '#d4ebe5' : '#8cc3be') : (COL[name] || o.material.color));
      const painted = name === 'skin_body_painted' && g.attributes.color, n = pos.count;
      const cArr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const r = painted ? painted.getX(i) : 1, gg = painted ? painted.getY(i) : 1, b = painted ? painted.getZ(i) : 1;
        cArr[i * 3] = col.r * r; cArr[i * 3 + 1] = col.g * gg; cArr[i * 3 + 2] = col.b * b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
      g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(tail || /skin_body_painted|skin_teal_slate/.test(name) ? 1 : 0), 1));
      g.setAttribute('aFin', new THREE.BufferAttribute(new Float32Array(n), 1));
      parts.push({ g, fin, ink: /^(body|flukes|throat)$/.test(o.name) });
    }
    // pectoral fins: lay each one out flat, broad side up, reaching outward and back from just behind the head
    for (const [name, geos] of Object.entries(fins)) {
      const side = name.endsWith('right') ? 1 : -1;
      const all = []; geos.forEach(g => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(a, i)); });
      const root0 = all.reduce((a, b) => (b.x > a.x ? b : a));                          // attachment: the most forward point
      const tip = all.reduce((a, b) => (b.distanceTo(root0) > a.distanceTo(root0) ? b : a));
      const want = new THREE.Vector3(-0.55, 0, side * 0.83).normalize();
      const q1 = new THREE.Quaternion().setFromUnitVectors(tip.clone().sub(root0).normalize(), want);
      let best = 0, bestH = Infinity;                                                    // roll until it lies flattest
      for (let k = 0; k < 72; k++) {
        const qq = new THREE.Quaternion().setFromAxisAngle(want, k / 72 * Math.PI).multiply(q1);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < all.length; i += 3) { const y = all[i].clone().sub(root0).applyQuaternion(qq).y; lo = Math.min(lo, y); hi = Math.max(hi, y); }
        if (hi - lo < bestH) { bestH = hi - lo; best = k / 72 * Math.PI; }
      }
      const q = new THREE.Quaternion().setFromAxisAngle(want, best).multiply(q1);
      const anchor = shape(new THREE.Vector3(3.0, 0.35, side * 1.0));
      geos.forEach(g => {
        const a = g.attributes.position, f = g.attributes.aFin, v = new THREE.Vector3();
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).sub(root0).applyQuaternion(q);
          const t = Math.max(0, v.dot(want)); v.x -= t * t * 0.045;                     // a gentle backward curve to the tip
          f.setX(i, side * t);
          v.add(anchor); a.setXYZ(i, v.x, v.y, v.z);
        }
      });
    }
    const flat = parts.map(p => { p.g.computeVertexNormals(); const g = p.g.index ? p.g.toNonIndexed() : p.g; if (p.ink) inkParts.push(g); return g; });
    const gradientMap = softGradient();
    this.mesh = new THREE.Mesh(mergeGeometries(flat), paint(new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap, side: THREE.DoubleSide }), this.uni, false));
    this.ink = new THREE.Mesh(mergeGeometries(inkParts), paint(new THREE.MeshBasicMaterial({ color: '#0d2a33', side: THREE.BackSide, depthWrite: false }), this.uni, true));
    this.mesh.renderOrder = 2; this.ink.renderOrder = 1;          // over the (see-through) sea surface
    this.mesh.frustumCulled = this.ink.frustumCulled = false;     // the vertex shader bends it beyond its bounds
    this.body.add(this.ink, this.mesh);
    this.ready = true;
  }

  // ------------------------------------------------------------------ visits
  /** Start a visit now. event: 'breach' | 'dive' | 'pass' (random when omitted). */
  visit({ event, focus } = {}) {
    if (!this.ready) { this._pending = { event }; return; }
    const f = focus || this._focus || new THREE.Vector3();
    const east = Math.random() < 0.55;                        // mostly across the screen, head leading
    this.heading = (east ? 0 : Math.PI) + (Math.random() - 0.5) * 0.6;
    this.dir.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    const side = Math.random() < 0.5 ? 1 : -1, off = side * (6 + Math.random() * 3.5);
    const right = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    this.pos.copy(f).addScaledVector(this.dir, -REACH).addScaledVector(right, off); this.pos.y = 0;
    this.travelled = 0; this.active = true; this.group.visible = true; this.uni.uFade.value = 0; this.diveAfter = 7;
    this.pitch = 0; this.roll = 0; this.depth = DEEP; this.speed = SPEED; this.curious = 0; this._curiousDone = false;
    const r = Math.random();
    this.plan = event || (r < 0.28 ? 'breach' : r < 0.52 ? 'bubble' : r < 0.82 ? 'dive' : 'pass');
    this.event = null; this.eventT = 0; this.visits++;
    this._wander = Math.random() * 10; this._blowAt = 6 + Math.random() * 4; this._sung = false;
    this.on?.('ping');                                          // a faint ping before the shadow shows
  }

  _end() {
    this.uni.uCurl.value = 0; this.uni.uGulp.value = 0; this._sung = false;
    this.active = false; this.group.visible = false; this.event = null;
    this.wait = 70 + Math.random() * 70;
  }

  /** Is the water point (x, z) on the whale (only while it is close enough to see)? */
  hit(x, z) {
    if (!this.active || this.uni.uFade.value < 0.5 || this.depth > 5) return false;
    const c = this._centre(), dx = x - c.x, dz = z - c.z, h = this.heading;
    const lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
    return (lx / BODY_HALF) ** 2 + (lz / BODY_W) ** 2 < 1;
  }

  /** Tapped: a deep call, the fins sweep, a blow of spray from the blowhole, rings on the water. */
  poke() {
    if (!this.active) return;
    this.on?.('call');
    this.flex = 1;
    this.rollKick = (Math.random() < 0.5 ? -1 : 1) * 0.35;
    this.blow(1.2);
  }

  /** A blow from the blowhole: a column of spray (a small rainbow in the sun, glowing plankton at night). */
  blow(size = 1) {
    const b = this._point(4.2, 1.2), base = this.ocean.base, env = this._env || {};
    const glow = (env.night || 0) > 0.5, F = glow ? this.glow : this.foam;
    for (let i = 0; i < 34 * size; i++) {
      const a = Math.random() * 6.283, sp = (0.3 + Math.random() * 0.9) * size;
      F.add(b.x + Math.cos(a) * 0.2, base + 0.3, b.z + Math.sin(a) * 0.2, (0.22 + Math.random() * 0.3) * size, 1.8 + Math.random() * 0.8,
        Math.cos(a) * sp + (env.windX || 0), (6.5 + Math.random() * 4) * size, Math.sin(a) * sp + (env.windZ || 0));
    }
    if (glow) for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, r = Math.random() * 2.2; this.glow.add(b.x + Math.cos(a) * r, base, b.z + Math.sin(a) * r, 0.18 + Math.random() * 0.2, 2.5 + Math.random()); }
    this.ocean.addRipple(b.x, b.z, 0.8);
    // sunny and dry: the spray catches a little rainbow
    if (!glow && (env.light || 0) > 0.62 && (env.rain || 0) < 0.15) { this._bow = { t: 0, x: b.x, y: base + 2.6 * size, z: b.z, s: size }; }
  }

  _makeRainbow() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uA; varying vec2 vUv;
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main(){ float r = length(vUv - vec2(0.5, 0.0)) * 2.0; float band = smoothstep(0.62, 0.7, r) * (1.0 - smoothstep(0.92, 1.0, r));
          float ends = smoothstep(0.0, 0.25, vUv.y);
          gl_FragColor = vec4(hue((1.0 - (r - 0.66) / 0.3) * 0.8) * band * ends * uA * 0.55, 1.0); }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5).translate(0, 0.25, 0), mat);
    m.visible = false; m.renderOrder = 4; m.frustumCulled = false;
    return m;
  }

  _updateRainbow(dt) {
    const B = this._bow, m = this.rainbow;
    if (!B) { m.visible = false; return; }
    B.t += dt;
    const a = Math.min(1, B.t / 0.4) * (1 - THREE.MathUtils.smoothstep(B.t, 1.4, 2.8));
    if (B.t > 2.8) { this._bow = null; m.visible = false; return; }
    m.visible = true; m.material.uniforms.uA.value = a;
    m.position.set(B.x, B.y - 1.4 * B.s, B.z);
    if (this.camera) m.quaternion.copy(this.camera.quaternion);   // always faces you
    m.scale.setScalar(5.5 * B.s);
  }

  // a point on the whale in its own (unscaled model) coordinates → world, ignoring the swim wave
  _point(lx, ly = 0, lz = 0) {
    return this.body.localToWorld(new THREE.Vector3(lx, ly, lz));
  }
  _centre() { return this._point(0.5, 0, 0); }
  // a point on the flukes, following their curl
  _flukePoint(lx, lz) {
    const a = this.uni.uCurl.value * THREE.MathUtils.smoothstep(-lx, 5.8, 6.6), rx = lx + 6.2, ry = 1.1 - 0.9;
    return this._point(-6.2 + rx * Math.cos(a) - ry * Math.sin(a), 0.9 + rx * Math.sin(a) + ry * Math.cos(a), lz);
  }
  // where the body pierces the surface: churn white water there
  _waterline(n, spread = 1) {
    const base = this.ocean.base; let prev = null;
    for (let lx = 7; lx >= -7; lx -= 0.5) {
      const p = this._point(lx, 0, 0);
      if (prev && (prev.y - base) * (p.y - base) <= 0) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283, r = (1.6 + Math.random() * 1.6) * spread, sp = 1 + Math.random() * 1.5;
          this.foam.add(p.x + Math.cos(a) * r, base, p.z + Math.sin(a) * r, 0.5 + Math.random() * 0.7, 1.6 + Math.random() * 1.2, Math.cos(a) * sp, 0, Math.sin(a) * sp, 1.3, a);
          if (Math.random() < 0.35) this.foam.add(p.x + Math.cos(a) * r * 0.8, base + 0.2, p.z + Math.sin(a) * r * 0.8, 0.2 + Math.random() * 0.25, 1.6, Math.cos(a) * sp * 1.5, 2 + Math.random() * 3, Math.sin(a) * sp * 1.5);
        }
        return p;
      }
      prev = p;
    }
    return null;
  }
  /** The middle of the whale from nose to fluke tips (for framing it). */
  viewCentre() { return this._point(-0.6, 0, 0); }

  // ------------------------------------------------------------------ frame
  /**
   * @param {number} dt
   * @param {{ focus: THREE.Vector3, boat?: THREE.Vector3, boatSpeed?: number, allowed: boolean, light: number,
   *   night: number, rain?: number, calm?: boolean, windX?: number, windZ?: number }} env
   *   focus: the centre of the view; boat: where the boat is (no breaching on top of it, swims alongside it);
   *   allowed: false while something covers the sea (no new visits); calm: quiet weather (night song)
   */
  update(dt, env = {}) {
    const { focus, boat, boatSpeed = 0, allowed = true, light = 1, night = 0, calm = false } = env;
    this._env = env;
    if (focus) this._focus = focus;
    if (boat) this.boatAt = boat;
    const U = this.uni, o = this.ocean.uniforms, m = o.uMix.value;
    U.uDeep.value.copy(o.uPalA.value[1]).lerp(o.uPalB.value[1], m);
    U.uMid.value.copy(o.uPalA.value[2]).lerp(o.uPalB.value[2], m);
    U.uSurf.value = this.ocean.base; U.uLight.value = THREE.MathUtils.clamp(light, 0.25, 1);
    U.uT.value += dt;
    // the same foam colour as the sea's own foam (quieter at night)
    this.foam.uni.uCol.value.copy(o.uPalA.value[5]).lerp(o.uPalB.value[5], m).multiplyScalar(1 - night * 0.3);
    this.foam.update(dt, this.ocean.base);
    this.glow.update(dt, this.ocean.base);
    this._updateRainbow(dt);
    if (!this.ready) return;
    if (this._pending) { const p = this._pending; this._pending = null; this.visit(p); }

    if (!this.active) {
      this.cameraWant = 0;
      if (!allowed) return;
      this.wait -= dt;
      // calm nights: its song drifts in from far away before it shows up
      if (!this._sung && this.wait < 14 && night > 0.55 && calm) { this._sung = true; if (Math.random() < 0.75) this.on?.('song'); }
      if (this.wait <= 0) this.visit();
      return;
    }

    // swimming: a slow wander, the body wave, fins flexing
    this._wander += dt;
    const turn = Math.sin(this._wander * 0.21) * 0.035 * dt;
    if (!this.event) { this.heading += turn; this.dir.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); }
    if (!this.event?.startsWith('bubble')) this.pos.addScaledVector(this.dir, this.speed * dt);
    this.travelled += this.speed * dt;
    U.uPhase.value += dt * (1.3 + this.speed * 0.25);
    this.flex = Math.max(0, this.flex - dt * 0.6);
    U.uFlex.value = Math.sin(U.uT.value * 0.9) * 0.08 + Math.sin(U.uT.value * 4) * 0.12 * this.flex;

    // events
    const f = this._focus || this.pos, ahead = this.pos.clone().sub(f).dot(this.dir);   // < 0 still coming, > 0 passed
    const boatClear = d => !this.boatAt || this.boatAt.distanceTo(this._point(d, 0, 0).setY(0)) > 11;
    // the boat close by: it slows, rolls to look up at it with one eye, swims alongside a while
    const C0 = this._centre(), toBoat = this.boatAt ? this.boatAt.clone().sub(C0).setY(0) : null;
    if (!this.event && !this._curiousDone && toBoat && ahead > -14 && toBoat.length() < 12.5 && this.depth < 3.6) {
      this._curiousDone = true; this.curious = 7; this.on?.('call', 0.45);
      this._lookSide = toBoat.dot(new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading))) > 0 ? 1 : -1;
    }
    if (this.curious > 0 && !this.event) {
      this.curious -= dt;
      const k = Math.min(1, dt * 1.2), along = Math.max(0, boatSpeed);
      this.speed += ((this.curious > 0.8 ? Math.max(0.7, Math.min(SPEED, along)) : SPEED) - this.speed) * k;
      this.roll += ((this.curious > 0.8 ? -0.5 * this._lookSide : 0) - this.roll) * k;
      this.flex = Math.max(this.flex, 0.35);
    } else if (!this.event) this.speed += (SPEED - this.speed) * Math.min(1, dt);
    if (!this.event && this.curious <= 0) {
      if (this.plan === 'breach' && ahead > -9 && boatClear(4)) this._start('breach');
      else if (this.plan === 'bubble' && ahead > -12) this._startBubble();
      else if (this.plan === 'dive' && ahead > this.diveAfter) this._start('dive');
    }
    if (this.event) this._runEvent(dt);
    else {
      // arriving: a shadow down in the deep that rises as it nears
      const want = DEPTH + (DEEP - DEPTH) * (1 - THREE.MathUtils.smoothstep(ahead, -30, -17)) + Math.sin(this._wander * 0.5) * 0.25;
      this.depth += (want - this.depth) * Math.min(1, dt * 0.8); this.pitch *= 1 - Math.min(1, dt);
      // now and then it blows
      if (this.depth < 3.4 && (this._blowAt -= dt) <= 0) { this._blowAt = 9 + Math.random() * 6; this.blow(1); }
    }
    if (this.rollKick) { this.roll += this.rollKick * dt * 3; this.rollKick *= 1 - Math.min(1, dt * 2.5); if (Math.abs(this.rollKick) < 0.01) this.rollKick = 0; }
    if (this.event !== 'breach' && this.curious <= 0) this.roll *= 1 - Math.min(1, dt * 0.8);

    // place it
    this.group.position.set(this.pos.x, this.ocean.base - this.depth, this.pos.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.set(this.roll, 0, this.pitch);
    this.group.updateMatrixWorld(true);

    // fade in from far, out at the far side
    const inView = 1 - THREE.MathUtils.smoothstep(Math.abs(ahead), REACH - 12, REACH);
    U.uFade.value += (inView - U.uFade.value) * Math.min(1, dt * 2);
    // while it glides just under the surface, the water parts over its head and back
    if (!this.event && this.depth < 3.4) this._wake(dt);

    // the camera rises to take it in whole while it is close
    const c = this._centre();
    this.cameraWant = this.event === 'dive' && this.eventT > 4 ? 0 : 1 - THREE.MathUtils.smoothstep(Math.hypot(c.x - f.x, c.z - f.z), 18, 34);
    if ((ahead > REACH && !this.event) || this.event === 'done') this._end();
  }

  _wake(dt) {
    const base = this.ocean.base;
    this._wakeT = (this._wakeT || 0) - dt;
    if (this._wakeT > 0) return;
    this._wakeT = 0.09;
    // a soft bow cushion where the head pushes the water, streaks along the spine
    const h = this._point(6.4 + Math.random() * 0.9, 0.9, (Math.random() - 0.5) * 2.6), r = this.heading + (Math.random() - 0.5) * 0.4;
    this.foam.add(h.x, base, h.z, 0.55 + Math.random() * 0.5, 2.4 + Math.random(), this.dir.x * 0.5, 0, this.dir.z * 0.5, 1.7, r);
    const s = this._point(Math.random() * 7 - 2.5, 1.2, (Math.random() - 0.5) * 1.4);
    if (Math.random() < 0.5) this.foam.add(s.x, base, s.z, 0.3 + Math.random() * 0.3, 2 + Math.random(), 0, 0, 0, 2.6, r);
    if ((this._ringT = (this._ringT || 0) - 0.05) <= 0) { this._ringT = 0.9; this.ocean.addRipple(h.x, h.z, 0.45); }
  }

  _start(kind) { this.event = kind; this.eventT = 0; this._fx = {}; }

  // bubble-net feeding: circle below blowing a ring of bubbles, then lunge up through the middle
  _startBubble() {
    const R = 5.2, right = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    // put the ring on the side away from the boat (and well clear of it)
    let side = 1;
    if (this.boatAt) side = this.boatAt.clone().sub(this.pos).dot(right) > 0 ? -1 : 1;
    const C = this.pos.clone().addScaledVector(this.dir, 3).addScaledVector(right, side * R); C.y = 0;
    if (this.boatAt && this.boatAt.distanceTo(C) < 11) C.addScaledVector(right, side * (11 - this.boatAt.distanceTo(C)));
    const a0 = Math.atan2(this.pos.z - C.z, this.pos.x - C.x);
    const tan = new THREE.Vector3(-Math.sin(a0), 0, Math.cos(a0));
    this._ring = { C, R, a: a0, spin: tan.dot(this.dir) >= 0 ? 1 : -1, dir: this.dir.clone(), heading: this.heading };
    this._start('bubble');
  }

  _runEvent(dt) {
    const t = (this.eventT += dt), fx = this._fx, base = this.ocean.base;
    if (this.event === 'bubble') {
      const G = this._ring, CIRCLE = 7.5;
      if (t < CIRCLE) {
        // round and round below, a ring of bubbles welling up behind it
        G.a += G.spin * dt * (Math.PI * 2 / CIRCLE);
        this.pos.set(G.C.x + Math.cos(G.a) * G.R, 0, G.C.z + Math.sin(G.a) * G.R);
        this.heading = Math.atan2(-Math.cos(G.a) * G.spin, -Math.sin(G.a) * G.spin);
        this.dir.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
        this.depth += (5.6 - this.depth) * Math.min(1, dt * 1.5); this.pitch *= 1 - Math.min(1, dt * 2); this.roll += (0.3 * G.spin - this.roll) * Math.min(1, dt);
        this.speed = (Math.PI * 2 * G.R) / CIRCLE;
        if ((fx.bub = (fx.bub || 0) - dt) <= 0) {
          fx.bub = 0.03;
          for (let i = 0; i < 2; i++) {
            const a = G.a - G.spin * (0.35 + Math.random() * 0.25), r = G.R + (Math.random() - 0.5) * 0.9;
            this.foam.add(G.C.x + Math.cos(a) * r, base, G.C.z + Math.sin(a) * r, 0.18 + Math.random() * 0.22, CIRCLE + 4.8 - t + Math.random());   // still there when it bursts through
          }
          if (Math.random() < 0.25) { const a = G.a - G.spin * 0.5; this.ocean.addRipple(G.C.x + Math.cos(a) * G.R, G.C.z + Math.sin(a) * G.R, 0.35); }
        }
        this.uni.uFade.value = Math.max(this.uni.uFade.value, 0.8);
      } else {
        // dive under the middle, then burst up through it, throat full, and sink back
        const u = t - CIRCLE, T = [0, 1.4, 2.4, 3.4, 4.6, 6.2];
        if (!fx.centre) { fx.centre = 1; this.pos.copy(G.C); this.heading = G.heading; this.dir.copy(G.dir); }
        this.pitch = key(u, T, [0, 1.45, 1.45, 1.3, 1.1, 0.4]);
        this.depth = key(u, T, [5.6, 15, 6.8, 7.4, 13, 15]);
        this.roll = key(u, T, [0.3 * G.spin, 0, 0.15, 0.25, 0.2, 0]);
        this.uni.uGulp.value = key(u, T, [0, 0, 0.4, 1, 1, 0]);
        if (u > 1.9 && !fx.out) { fx.out = 1; this._splash(G.C, 1.1, 'out'); this.on?.('crash', { x: G.C.x, z: G.C.z, size: 1.1 }); }
        if (u > 1.6 && u < 4.4) this._waterline(3, 1);
        if (u > 6.2) {                                           // carry on, rising from the deep
          this.event = null; this.pitch = 0; this.roll = 0; this.depth = 12; this.uni.uGulp.value = 0;
          this.plan = Math.random() < 0.4 ? 'dive' : 'pass'; this.diveAfter = this.pos.clone().sub(this._focus || this.pos).dot(this.dir) + 16;
        }
      }
      return;
    }
    if (this.event === 'breach') {
      // up out of the water nose first, twist, crash down on its side
      const T = [0, 0.9, 1.9, 2.9, 3.7, 5.0];
      this.depth = DEPTH - key(t, T, [0, 4.6, 7.6, 5.2, 0.6, 0]);
      this.pitch = key(t, T, [0, 0.95, 0.72, -0.1, -0.22, 0]);
      this.roll = key(t, T, [0, 0.15, 0.7, 1.35, 1.2, 0.3]);
      this.speed = SPEED * (t < 3.7 ? 1.5 : 1);
      if (t > 0.45 && !fx.out) { fx.out = 1; this._splash(this._point(5, 0, 0), 1.25, 'out'); }
      if (t < 4.2) this._waterline(3, 1.2);
      if (t > 3.05 && !fx.in) { fx.in = 1; const c = this._point(0, 0, 0); this._splash(c, 1.6, 'in'); this.on?.('crash', { x: c.x, z: c.z, size: 1.6 }); }
      if (t > 5.0) { this.event = null; this.plan = Math.random() < 0.5 ? 'dive' : 'pass'; this.diveAfter = this.pos.clone().sub(this._focus || this.pos).dot(this.dir) + 14; this.speed = SPEED; }
    } else if (this.event === 'dive') {
      // arch down, the tail rises out of the water dripping, then slides under
      const T = [0, 1.6, 3.2, 4.8, 6.5, 8];
      this.pitch = key(t, T, [0, -0.6, -1.25, -1.4, -1.45, -1.45]);
      this.depth = key(t, T, [DEPTH, 4.6, 8.4, 11, 14, 16]);
      this.speed = SPEED * key(t, T, [1, 0.8, 0.45, 0.3, 0.2, 0.2]);
      this.uni.uCurl.value = key(t, T, [0, -0.5, -1.5, -1.6, -1.2, 0]);
      if (t > 0.8 && t < 5.5) this._waterline(2, 0.7);
      const tail = this._flukePoint(-7.4, 0);
      if (tail.y > base - 0.2) {
        if (!fx.ring) { fx.ring = 1; this.ocean.addRipple(tail.x, tail.z, 1); this.on?.('splash', 0.5); }
        // water pours off the flukes' trailing edge
        if ((fx.drip = (fx.drip || 0) - dt) <= 0) {
          fx.drip = 0.03;
          const e = this._flukePoint(-8.0 - Math.random() * 0.4, (Math.random() - 0.5) * 6.4);
          if (e.y > base) this.foam.add(e.x, e.y, e.z, 0.14 + Math.random() * 0.12, 1.4, (Math.random() - 0.5) * 0.3, -0.5, (Math.random() - 0.5) * 0.3);
          if (Math.random() < 0.3) this.foam.add(tail.x + (Math.random() - 0.5) * 2, base, tail.z + (Math.random() - 0.5) * 2, 0.3 + Math.random() * 0.3, 2.4);
        }
      } else if (fx.ring && !fx.gone) { fx.gone = 1; this.ocean.addRipple(tail.x, tail.z, 0.8); }
      if (t > 8) { this.event = 'done'; this.uni.uCurl.value = 0; }
    }
  }

  /** White water where it bursts out or crashes back: a crown of spray, a pool of foam, rings. */
  _splash(at, size, kind) {
    const base = this.ocean.base;
    this.on?.('splash', size);
    for (let i = 0; i < 4; i++) this.ocean.addRipple(at.x + (Math.random() - 0.5) * 3, at.z + (Math.random() - 0.5) * 3, 1);
    const n = Math.round(48 * size);
    for (let i = 0; i < n; i++) {                       // the crown: spray thrown up and out
      const a = Math.random() * 6.283, r = (1.5 + Math.random() * 2) * size, sp = (2 + Math.random() * 3) * size;
      this.foam.add(at.x + Math.cos(a) * r, base + 0.2, at.z + Math.sin(a) * r, (0.25 + Math.random() * 0.4) * size, 2 + Math.random() * 1.5,
        Math.cos(a) * sp, (kind === 'in' ? 6 : 4.5) + Math.random() * 5 * size, Math.sin(a) * sp);
    }
    for (let i = 0; i < 26 * size; i++) {               // the pool of foam left behind
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 4 * size;
      this.foam.add(at.x + Math.cos(a) * r, base, at.z + Math.sin(a) * r, (0.45 + Math.random() * 0.7) * size, 2.4 + Math.random() * 2.2, Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    }
  }
}
