// A giant humpback whale that now and then glides past under the boat.
//
// The model (public/models/whale.glb) is reshaped when it loads so it reads well
// from above: a broad, rounded head, a massive torso, a slim tail stock, big
// two-lobed flukes and long pectoral fins laid out flat and swept back. About six
// boat lengths long.
//
// It is coloured from the sea's own palette every frame (so it is pink at dawn,
// gold at sunset, moonlit at night) and shaded in the sea's flat cartoon tones,
// lit by the same sun. What is under the surface is drawn into its own picture
// (layer UNDER_LAYER) that the water shader lays in beneath its foam, glints,
// ripples, cloud shadows and weather, wobbling with the waves; only what breaks
// the surface is drawn on top.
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
//   UNDER_LAYER                // render this layer into a target and hand it to the water (see main.js)

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MODEL = '/models/whale.glb';
const SCALE = 0.9;             // ≈ 13.5 units nose to fluke: about six boat lengths
const DEPTH = 1.65;            // swimming depth: the back just under the surface
const DEEP = 4.4;              // arriving: a dark shadow down in the deep
const K = SCALE / 1.55;        // the moves were tuned for a bigger whale: heights scale with it
const GRAV = 22;               // gravity for the leap (cartoon-strong: a fast, snappy arc)
export const UNDER_LAYER = 6;  // the underwater whale is drawn on this layer only
const SPEED = 2.4;             // units / s — slow and majestic
const REACH = 46;              // it appears / leaves this far from the view centre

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

// which of the sea's colours each material of the model takes (see whaleMat)
const ROLE = {
  skin_body_painted: 0, skin_teal_slate: 0, skin_teal_slate_0: 0, skin_teal_slate_1: 0,
  groove_deep_teal: 6, belly_pale_teal: 1, fin_white: 2, patch_white: 3,
  mouth_line: 4, blowhole_dark: 4, eye_black: 4,
};

const anc = (o, re) => { for (let p = o; p; p = p.parent) if (re.test(p.name || '')) return p.name; return null; };
const smooth = t => t * t * (3 - 2 * t);
// piecewise-smooth keyframes: key(t, [t0, t1, …], [v0, v1, …])
function key(t, T, V) {
  if (t <= T[0]) return V[0];
  for (let i = 1; i < T.length; i++) if (t <= T[i]) return V[i - 1] + (V[i] - V[i - 1]) * smooth((t - T[i - 1]) / (T[i] - T[i - 1]));
  return V[V.length - 1];
}

// ---------------------------------------------------------------- the look
// mode: 'under' (drawn into the water's whale picture), 'above' (only what breaks
// the surface, drawn in the scene), with an ink outline for each.
function whaleMat(uni, mode, ink) {
  const under = mode === 'under';
  return new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: !ink, side: ink ? THREE.BackSide : THREE.DoubleSide,
    vertexShader: `
      attribute float aKind; attribute float aFin; attribute float aRole; attribute float aShade;
      uniform float uPhase; uniform float uBeat; uniform float uSway; uniform float uFlex; uniform float uCurl; uniform float uGulp;
      varying vec3 vLoc; varying vec3 vW; varying vec3 vN; varying float vKind; varying float vRole; varying float vShade;
      void main() {
        vec3 tr = position;
        vLoc = tr; vKind = aKind; vRole = aRole; vShade = aShade;
        // the flukes curl about their root (in a dive they fold back to show their underside)
        float cw = smoothstep(-5.8, -6.6, tr.x);
        if (cw > 0.0 && uCurl != 0.0) {
          vec2 r = vec2(tr.x + 6.2, tr.y - 0.9); float c0 = cos(uCurl * cw), s0 = sin(uCurl * cw);
          tr.x = -6.2 + r.x * c0 - r.y * s0; tr.y = 0.9 + r.x * s0 + r.y * c0;
        }
        // lunge feeding: the pleated throat balloons
        if (uGulp > 0.0 && aFin == 0.0) {
          float gw = smoothstep(0.0, 2.5, tr.x) * smoothstep(-0.1, -1.1, tr.y) * (1.0 - smoothstep(6.0, 7.4, tr.x));
          tr.y -= uGulp * gw * 1.1; tr.z *= 1.0 + 0.4 * uGulp * gw;
        }
        // the swim: a wave runs down the body, growing toward the tail (up-and-down beat, a little sway)
        float bt = clamp((2.0 - tr.x) / 9.0, 0.0, 1.0); bt *= bt;
        float wv = tr.x * 0.42 - uPhase;
        tr.y += uBeat * bt * sin(wv);
        tr.z += uSway * bt * sin(wv + 1.3);
        tr.y += abs(aFin) * uFlex;                                  // the long fins flex
        ${ink ? `tr += normalize(normal) * ${under ? '0.05' : '0.07'};` : ''}
        vec4 wp = modelMatrix * vec4(tr, 1.0); vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform vec3 uBack; uniform vec3 uBelly; uniform vec3 uFin; uniform vec3 uPatch; uniform vec3 uDark; uniform vec3 uTail; uniform vec3 uGroove;
      uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uRimCol; uniform vec3 uSunCol; uniform vec2 uSunDir;
      uniform float uSurf; uniform float uT; uniform float uFade; uniform float uLight;
      uniform float uSeed; uniform float uGlowAmt; uniform float uNight; uniform float uWet;
      varying vec3 vLoc; varying vec3 vW; varying vec3 vN; varying float vKind; varying float vRole; varying float vShade;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ return 0.55*n3(p) + 0.3*n3(p*2.1) + 0.15*n3(p*4.3); }
      void main() {
        float depth = uSurf - vW.y;
        ${under ? 'if (depth < -0.03) discard;      // only what is under the surface' : 'if (depth > 0.03) discard;       // only what breaks the surface'}
        float d = clamp(depth / 3.0, 0.0, 1.0);
        float fade = uFade * (1.0 - smoothstep(5.0, 9.0, depth));
        ${ink ? `
        vec3 c = mix(uDark, uDeep * 0.55, d * 0.7);
        gl_FragColor = vec4(c, ${under ? '0.38 * (1.0 - 0.7 * d)' : '0.9'} * fade);
        ` : `
        // colours straight from the sea's palette (set every frame)
        vec3 base;
        if (vRole < 0.5) base = mix(uBack, uGroove, smoothstep(0.45, 0.9, vShade));    // body: the model's painted light areas lean pale
        else if (vRole < 1.5) base = uBelly; else if (vRole < 2.5) base = uFin; else if (vRole < 3.5) base = uPatch;
        else if (vRole < 4.5) base = uDark; else if (vRole < 5.5) base = uTail; else base = uGroove;
        // flat cartoon tones (three, crisp-edged), lit by the same sun as the water
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 L = normalize(vec3(uSunDir.x, 1.3, uSunDir.y));
        float nl = dot(N, L), aa = fwidth(nl) * 1.5 + 0.002;
        float tone = mix(0.64, 0.82, smoothstep(-0.05 - aa, -0.05 + aa, nl));
        tone = mix(tone, 1.0, smoothstep(0.5 - aa, 0.5 + aa, nl));
        vec3 c = base * tone * mix(vec3(1.0), uSunCol, 0.35);
        // skin: a few flat, crisp-edged lighter blotches and pale scars (smoother on top)
        // (each whale has its own seed: its own blotches, scars and tail pattern)
        float m = fbm(vLoc * vec3(0.7, 1.2, 1.2) + uSeed * 3.1), am = fwidth(m) + 0.004;
        c = mix(c, mix(c, uMid, 0.55), smoothstep(0.62 - am, 0.62 + am, m) * 0.6 * vKind);
        float scar = step(0.985, h3(floor(vLoc * vec3(3.0, 6.0, 6.0)) + uSeed)) * step(vLoc.y, 0.6) * vKind;
        c = mix(c, uPatch, scar * 0.8);
        if (vRole > 4.5 && vRole < 5.5) {                  // the flukes: a pale pattern unique to this whale, like a fingerprint
          float tp = fbm(vLoc * vec3(1.5, 1.0, 1.25) + uSeed * 7.3), at = fwidth(tp) + 0.004;
          c = mix(c, uPatch, smoothstep(0.56 - at, 0.56 + at, tp) * 0.9);
        }
        // a glowing whale on some nights: spots of living light that pulse
        if (uGlowAmt > 0.0) {
          vec3 cell = floor(vLoc * vec3(1.6, 3.2, 3.2)) + uSeed;
          float spot = step(0.9, h3(cell)) * (0.6 + 0.4 * sin(uT * 2.0 + h3(cell + 3.0) * 6.28));
          c += vec3(0.3, 0.95, 1.0) * (spot * 1.4 + 0.12) * uGlowAmt;
        }
        // a crisp rim of light on the jaw, fin edges and tail
        vec3 V = normalize(cameraPosition - vW);
        float rimv = 1.0 - abs(dot(N, V)), ar = fwidth(rimv) + 0.003;
        c += uRimCol * smoothstep(0.66 - ar, 0.66 + ar, rimv) * 0.22 * (0.4 + 0.6 * uLight);
        ${under ? '' : `
        // out of the water: wet and glistening as it leaves the sea, a golden rim from a low sun,
        // and at night a dark silhouette edged with moonlight
        vec3 Rf = reflect(-L, N);
        float sp = pow(max(dot(Rf, V), 0.0), 22.0), asp = fwidth(sp) + 0.01;
        c += uSunCol * smoothstep(0.62 - asp, 0.62 + asp, sp) * uWet * 0.45;
        c += vec3(1.0) * step(0.988, h3(floor(vLoc * 9.0) + floor(uT * 7.0))) * uWet * 0.6;   // water drops twinkling
        float rimA = smoothstep(0.58 - ar, 0.58 + ar, rimv);
        c += uSunCol * rimA * 0.45 * (1.0 - uNight) * uLight;
        c = mix(c, uDark * 1.3, uNight * 0.6);
        c += uRimCol * rimA * 0.8 * uNight;`}
        ${under ? `
        // under the water: caustics dance on the back; tinted toward the sea; deeper = a dark shape
        float ca = sin(vW.x * 1.7 + sin(vW.z * 1.3 + uT) * 1.4) * sin(vW.z * 1.9 + sin(vW.x * 1.1 - uT * 0.8) * 1.2);
        c += uRimCol * pow(max(ca, 0.0), 6.0) * 0.2 * (1.0 - d) * uLight;
        c = mix(c, mix(uMid, uDeep, d) * 0.85, 0.2 + 0.4 * d);
        float sh = smoothstep(2.3, 4.3, depth);
        c = mix(c, uDeep * 0.45, sh * 0.8);
        gl_FragColor = vec4(c, (0.95 - 0.2 * d) * (1.0 - 0.3 * sh) * fade);` : `
        gl_FragColor = vec4(c, fade);`}
        `}
      }`,
  });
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

// ---------------------------------------------------------------- bubbles under the water
// Little rings that wobble up and pop at the surface. Drawn on the underwater layer, so the
// water lays them in beneath its foam and glints, like the whale itself.
class Bubbles {
  constructor(scene, max = 260) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.arc(32, 32, 26, 0, 6.283); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = 6; x.beginPath(); x.arc(32, 32, 26, 0, 6.283); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(23, 22, 6, 0, 6.283); x.fill();   // a glint
    this.mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 3;
    this.mesh.layers.set(UNDER_LAYER);
    scene.add(this.mesh);
    this.max = max; this.p = [];
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
  }
  get alive() { return this.p.length > 0; }
  /** n bubbles around (x, y, z), spread s */
  emit(x, y, z, n = 1, s = 0.4, size = 1) {
    for (let i = 0; i < n; i++) {
      if (this.p.length >= this.max) this.p.shift();
      this.p.push({ x: x + (Math.random() - 0.5) * s, y: y + (Math.random() - 0.5) * s * 0.5, z: z + (Math.random() - 0.5) * s,
        r: (0.13 + Math.random() * 0.22) * size, vy: 1.4 + Math.random() * 1.6, ph: Math.random() * 6.28, age: 0 });
    }
  }
  update(dt, base, cam, onPop) {
    const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) {
      const b = P[i]; b.age += dt;
      b.y += b.vy * dt; b.vy = Math.min(3.2, b.vy + dt * 0.6);
      b.x += Math.sin(b.age * 7 + b.ph) * dt * 0.35; b.z += Math.cos(b.age * 6 + b.ph) * dt * 0.35;
      if (b.y > base - 0.04) { P.splice(i, 1); onPop?.(b); }
    }
    const m = this._m, q = cam ? cam.quaternion : new THREE.Quaternion();
    for (let i = 0; i < P.length; i++) {
      const b = P[i], r = b.r * (1 + 0.15 * Math.sin(b.age * 11 + b.ph)) * Math.min(1, b.age * 8);
      m.compose(this._v.set(b.x, b.y, b.z), q, this._s.setScalar(r * 2));
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.count = P.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- fluke prints
// After each strong tail beat a smooth, glassy oval is left on the water (real whales leave
// these "footprints"); it spreads a little and slowly fades.
class Prints {
  constructor(scene, n = 10) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.items = Array.from({ length: n }, () => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      m.visible = false; m.renderOrder = 1; m.frustumCulled = false; scene.add(m);
      return { m, age: 99, life: 1 };
    });
    this.i = 0; this.col = new THREE.Color();
  }
  add(x, z, heading, len, wid, base) {
    const it = this.items[this.i++ % this.items.length];
    it.age = 0; it.life = 9 + Math.random() * 3; it.len = len; it.wid = wid;
    it.m.position.set(x, base + 0.03, z); it.m.rotation.y = heading; it.m.visible = true;
  }
  update(dt, color) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.age += dt; const k = it.age / it.life;
      if (k >= 1) { it.m.visible = false; continue; }
      const s = 1 + 0.45 * Math.sqrt(k);
      it.m.scale.set(it.len * s, 1, it.wid * s);
      it.m.material.color.copy(color);
      it.m.material.opacity = 0.3 * Math.min(1, it.age * 2) * (1 - smooth(k));
    }
  }
}

// ---------------------------------------------------------------- who's who
// Each visit is one of a handful of regulars (own size, scars, blotches and tail pattern), so
// you get to know them. Rarely: Ghost, the white whale. On some nights a whale glows.
const ROSTER = [
  { name: 'Nimbus', size: 1.0, seed: 1.3, w: 3 }, { name: 'Pebble', size: 0.88, seed: 4.7, w: 3 },
  { name: 'Saga', size: 1.1, seed: 7.1, w: 2 }, { name: 'Kelp', size: 0.95, seed: 9.9, w: 2 },
  { name: 'Juniper', size: 1.03, seed: 12.4, w: 1 }, { name: 'Old Barnacle', size: 1.16, seed: 15.2, w: 1 },
];
const GHOST = { name: 'Ghost', size: 1.06, seed: 21.7, white: true };
function pickWhale(white) {
  if (white) return GHOST;
  let r = Math.random() * ROSTER.reduce((a, b) => a + b.w, 0);
  for (const w of ROSTER) if ((r -= w.w) <= 0) return w;
  return ROSTER[0];
}
function sighted(name) {   // how many times you have seen this one (kept on this device)
  try { const all = JSON.parse(localStorage.getItem('ocean.whales') || '{}'); all[name] = (all[name] || 0) + 1; localStorage.setItem('ocean.whales', JSON.stringify(all)); return all[name]; }
  catch { return 1; }
}

// the model is loaded and reshaped once, and shared by every whale (mother, calf, pod)
let _geo = null;
function loadWhaleGeometry() {
  return _geo ||= (async () => {
    let root;
    try { root = (await new GLTFLoader().loadAsync(MODEL)).scene; } catch (e) { console.warn('whale model failed to load', e); return null; }
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), parts = [], inkParts = [], fins = {};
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
      // which palette colour each part takes (0 back, 1 belly, 2 fin, 3 pale patch, 4 dark detail, 5 tail, 6 groove);
      // the body keeps the model's painted light/dark as a shade (0 … 1)
      const name = o.material.name, n = pos.count;
      const role = tail ? (/mottle/.test(o.name) ? 3 : 5)
        : fin ? (/knob/.test(o.name) ? 3 : /skin_teal_slate/.test(name) ? 0 : 2)
        : ROLE[name] ?? 0;
      const painted = name === 'skin_body_painted' && g.attributes.color;
      const shade = new Float32Array(n).fill(/skin_teal_slate/.test(name) ? 0.2 : 0.5);
      if (painted) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < n; i++) { const l = painted.getX(i) * 0.3 + painted.getY(i) * 0.55 + painted.getZ(i) * 0.15; shade[i] = l; lo = Math.min(lo, l); hi = Math.max(hi, l); }
        for (let i = 0; i < n; i++) shade[i] = (shade[i] - lo) / Math.max(1e-4, hi - lo);
      }
      if (g.attributes.color) g.deleteAttribute('color');
      g.setAttribute('aRole', new THREE.BufferAttribute(new Float32Array(n).fill(role), 1));
      g.setAttribute('aShade', new THREE.BufferAttribute(shade, 1));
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
    return { geo: mergeGeometries(flat), inkGeo: mergeGeometries(inkParts) };
  })();
}

// ---------------------------------------------------------------- the whale
export class Whale {
  constructor(scene, ocean, { camera, on, follower = false } = {}) {
    this.scene = scene; this.ocean = ocean; this.camera = camera; this.on = on;
    this.follower = follower;                                  // a calf or a pod member: it copies a leader
    this.size = SCALE; this.ind = ROSTER[0]; this._hist = []; this._clock = 0; this.companions = {};
    this.ready = false; this.active = false; this.cameraWant = 0;
    this.event = null; this.visits = 0;
    this.wait = 22 + Math.random() * 10;                     // the first visit comes fairly soon
    this.uni = {
      uSurf: { value: ocean.base }, uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() },
      uT: { value: 0 }, uFade: { value: 0 }, uLight: { value: 1 },
      uBack: { value: new THREE.Color() }, uBelly: { value: new THREE.Color() }, uFin: { value: new THREE.Color() },
      uPatch: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uTail: { value: new THREE.Color() },
      uGroove: { value: new THREE.Color() }, uRimCol: { value: new THREE.Color() },
      uSunCol: { value: ocean.uniforms.uLightCol.value }, uSunDir: { value: ocean.uniforms.uLightDir.value },
      uPhase: { value: 0 }, uBeat: { value: 0.55 }, uSway: { value: 0.22 }, uFlex: { value: 0 }, uCurl: { value: 0 }, uGulp: { value: 0 },
      uSeed: { value: 1.3 }, uGlowAmt: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 },
    };
    this.group = new THREE.Group(); this.group.visible = false;   // position + heading on the sea
    this.body = new THREE.Group(); this.group.add(this.body);     // pitch / roll / scale
    this.body.scale.setScalar(this.size);
    this.body.rotation.order = 'ZYX';                            // roll spins it round its own long axis, then pitch
    this.shadow = this._makeShadow(); scene.add(this.shadow);
    scene.add(this.group);
    this.foam = new Foam(scene);
    this.glow = new Foam(scene, 160, { glow: true });           // night: the blow sparkles with plankton
    this.rainbow = this._makeRainbow(); scene.add(this.rainbow);
    this.bubbles = new Bubbles(scene);
    this.prints = new Prints(scene);
    this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(1, 0, 0);
    this.heading = 0; this.pitch = 0; this.roll = 0; this.depth = DEPTH; this.flex = 0;
    this._load();
  }

  async _load() {
    const G = await loadWhaleGeometry();
    if (!G) return;
    const { geo, inkGeo } = G;
    // under the surface: drawn on its own layer into the picture the water lays in under its foam and glints
    this.under = new THREE.Mesh(geo, whaleMat(this.uni, 'under', false));
    this.underInk = new THREE.Mesh(inkGeo, whaleMat(this.uni, 'under', true));
    // what breaks the surface (a breach, a lunge, the flukes): drawn in the scene, over the water
    this.mesh = new THREE.Mesh(geo, whaleMat(this.uni, 'above', false));
    this.ink = new THREE.Mesh(inkGeo, whaleMat(this.uni, 'above', true));
    this.under.layers.set(UNDER_LAYER); this.underInk.layers.set(UNDER_LAYER);
    this.mesh.renderOrder = this.under.renderOrder = 2; this.ink.renderOrder = this.underInk.renderOrder = 1;
    for (const m of [this.under, this.underInk, this.mesh, this.ink]) { m.frustumCulled = false; this.body.add(m); }   // the shader bends it beyond its bounds
    this.ready = true;
  }

  // ------------------------------------------------------------------ visits
  /** Start a visit now. event: 'breach' | 'dive' | 'pass' (random when omitted). */
  visit({ event, focus, group, kind } = {}) {
    if (!this.ready) { this._pending = { event, group, kind }; return; }
    const env = this._env || {}, nightCalm = (env.night || 0) > 0.55 && env.calm;
    const r = Math.random();
    // what this visit will be
    group = group || (event ? null : r < 0.2 ? 'calf' : r < 0.32 ? 'pod' : null);
    if (event) this.plan = event;
    else if (group === 'pod') this.plan = Math.random() < 0.5 ? 'dive' : 'pass';
    else if (nightCalm && Math.random() < 0.45) this.plan = 'log';
    else {
      const W = [['breach', 18], ['bubble', 12], ['dive', 14], ['pass', 8], ['pecslap', 13], ['taillob', 11], ['spyhop', 13], ['under', 11]];
      let q = Math.random() * W.reduce((a, b) => a + b[1], 0); this.plan = 'pass';
      for (const [k, w] of W) if ((q -= w) <= 0) { this.plan = k; break; }
    }
    // who it is: one of the regulars, rarely the white whale; some nights it glows
    this.ind = pickWhale(kind === 'white' || (!kind && Math.random() < 0.05));
    this.glowing = kind === 'glow' || (!kind && (env.night || 0) > 0.55 && Math.random() < 0.25);
    this._setSize(SCALE * this.ind.size); this.uni.uSeed.value = this.ind.seed;
    this.seen = sighted(this.ind.name); this._met = false;
    // where from: across the screen, head leading; past the boat (far off for a pod, right under it for a swim-under)
    const f = focus || this._focus || new THREE.Vector3();
    const east = Math.random() < 0.55;
    this.heading = (east ? 0 : Math.PI) + (Math.random() - 0.5) * 0.6;
    this.dir.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    const side = Math.random() < 0.5 ? 1 : -1;
    const off = this.plan === 'under' ? 0 : group === 'pod' ? side * (16 + Math.random() * 4) : side * (6 + Math.random() * 3.5);
    const right = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const anchor = this.plan === 'under' && this.boatAt ? this.boatAt : f;
    this.pos.copy(anchor).addScaledVector(this.dir, -REACH).addScaledVector(right, off); this.pos.y = 0;
    this.travelled = 0; this.active = true; this.group.visible = true; this.uni.uFade.value = 0; this.diveAfter = 7;
    this.pitch = 0; this.roll = 0; this.depth = DEEP; this.speed = SPEED; this.curious = 0;
    this._curiousDone = this.plan === 'under' || this.plan === 'log' || group === 'pod';
    this.event = null; this.eventT = 0; this.visits++; this._hist.length = 0; this._underDone = false;
    this._wander = Math.random() * 10; this._blowAt = 6 + Math.random() * 4; this._sung = false; this._printAt = 1;
    // company
    const C = this.companions;
    if (group === 'calf' && C.calf) C.calf.join(this, { lat: -side * 3.1, along: -2.2, delay: 0.55, heightK: 0.62, size: 0.42, base: 1.0, calf: true });
    if (group === 'pod' && C.pod) C.pod.forEach((w, i) => w.join(this, { lat: i ? -5 : 5.5, along: i ? -17 : -9, delay: i ? 2.4 : 1.2, heightK: 1, size: 0.9 + Math.random() * 0.2, base: DEPTH }));
    this.group_ = group;
    this.on?.('ping', undefined, this);                          // a faint ping before the shadow shows
  }

  /** A calf or pod member: swim with the leader, copying its moves a beat later. */
  join(leader, o) {
    if (!this.ready) return;
    this.leader = leader; this.fo = o;
    this.ind = o.calf ? { name: leader.ind.name + "'s calf", seed: leader.ind.seed + 0.5, white: leader.ind.white } : pickWhale(false);
    this.glowing = leader.glowing;
    this._setSize(SCALE * (o.calf ? o.size : o.size * this.ind.size)); this.uni.uSeed.value = this.ind.seed;
    this.active = true; this.group.visible = true; this.uni.uFade.value = 0; this.event = null; this._met = false;
    this._above = false; this._blowAt = 5 + Math.random() * 6; this.depth = DEEP; this.uni.uWet.value = 0;
  }

  _setSize(sz) { this.size = sz; this.body.scale.setScalar(sz); }

  _end() {
    this.fo = null;
    for (const w of [this.companions.calf, ...(this.companions.pod || [])]) if (w?.active && w.leader === this) w._end();
    this.leader = null; this.uni.uWet.value = 0;
    this.timeScale = 1; this.shadow.visible = false;
    this.uni.uCurl.value = 0; this.uni.uGulp.value = 0; this._sung = false;
    this.active = false; this.group.visible = false; this.event = null;
    this.wait = 70 + Math.random() * 70;
  }

  /** Is the water point (x, z) on the whale (only while it is close enough to see)? */
  hit(x, z) {
    if (!this.active || this.uni.uFade.value < 0.5 || this.depth > 3.5) return false;
    const c = this._centre(), dx = x - c.x, dz = z - c.z, h = this.heading;
    const lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
    return (lx / (7.6 * this.size)) ** 2 + (lz / (2.5 * this.size)) ** 2 < 1;
  }

  /** Tapped: a deep call, the fins sweep, a blow of spray from the blowhole, rings on the water. */
  poke() {
    if (!this.active) return;
    this.on?.('call', undefined, this);
    if (!this._met) { this._met = true; this.on?.('meet', { name: this.ind.name, seen: this.seen, white: !!this.ind.white, glow: !!this.glowing, calf: !!this.fo?.calf }, this); }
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
    this.on?.('blow', size, this);
    // sunny and dry: the spray catches a little rainbow
    if (!glow && (env.light || 0) > 0.62 && (env.rain || 0) < 0.15) { this._bow = { t: 0, x: b.x, y: base + 2.6 * size, z: b.z, s: size }; }
  }

  // its shadow on the water while it is out of it: slides away from the sun and fades as it rises
  _makeShadow() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#000000', opacity: 0 }));
    m.renderOrder = 2; m.visible = false; m.frustumCulled = false;
    return m;
  }

  _updateShadow() {
    const m = this.shadow, c = this._point(-0.6, 0, 0), h = c.y - this.ocean.base;
    if (!this.active || h < -0.6) { m.visible = false; return; }
    const sun = this.ocean.uniforms.uLightDir.value, len = 14 * this.size * Math.max(0.3, Math.abs(Math.cos(this.pitch)));
    m.visible = true;
    m.position.set(c.x - sun.x * h * 0.6, this.ocean.base + 0.04, c.z - sun.y * h * 0.6);
    m.rotation.y = this.heading;
    m.scale.set(len, 1, 3.4 * this.size * (1 - 0.25 * THREE.MathUtils.clamp(h / 6, 0, 1)));
    m.material.color.copy(this._pal?.[0] || m.material.color).multiplyScalar(0.35);
    m.material.opacity = 0.42 * (1 - THREE.MathUtils.smoothstep(h, 0, 7)) * this.uni.uFade.value;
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
    m.scale.setScalar(4 * B.s);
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
          const a = Math.random() * 6.283, r = (1.1 + Math.random() * 1.1) * spread, sp = 1 + Math.random() * 1.5;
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
  update(dtReal, env = {}) {
    const dt = dtReal * (this.timeScale || 1);      // a breach slows time for a beat at the top
    const { focus, boat, boatSpeed = 0, allowed = true, light = 1, night = 0, calm = false } = env;
    this._env = env;
    if (focus) this._focus = focus;
    if (boat) this.boatAt = boat;
    const U = this.uni, o = this.ocean.uniforms, m = o.uMix.value;
    // every colour comes from the sea's palette right now: navy, deep, mid, shallow, bright, foam
    const P = this._pal ||= Array.from({ length: 6 }, () => new THREE.Color());
    for (let i = 0; i < 6; i++) P[i].copy(o.uPalA.value[i]).lerp(o.uPalB.value[i], m);
    U.uDeep.value.copy(P[1]); U.uMid.value.copy(P[2]);
    U.uBack.value.copy(P[0]).lerp(P[1], 0.45);             // darker than the water around it, so it reads
    U.uGroove.value.copy(P[2]).lerp(P[3], 0.15);
    U.uBelly.value.copy(P[3]).lerp(P[5], 0.22).lerp(P[2], 0.15);
    U.uFin.value.copy(P[3]).lerp(P[4], 0.55);
    U.uPatch.value.copy(P[4]).lerp(P[5], 0.7);
    U.uDark.value.copy(P[0]).multiplyScalar(0.45);
    U.uTail.value.copy(P[0]).lerp(P[1], 0.3);
    U.uRimCol.value.copy(P[4]);
    // at night the sea's own colours are very dark: a moonlit back and a stronger rim keep it visible
    const nt = env.night || 0;
    if (nt > 0) { U.uBack.value.lerp(P[3], 0.45 * nt); U.uTail.value.lerp(P[3], 0.35 * nt); U.uRimCol.value.lerp(P[5], 0.5 * nt).multiplyScalar(1 + nt); }
    if (this.ind?.white) {                               // Ghost: pale all over, from the sea's foam and shallows
      U.uBack.value.copy(P[5]).lerp(P[3], 0.3); U.uTail.value.copy(U.uBack.value); U.uBelly.value.copy(P[5]); U.uFin.value.copy(P[5]);
      U.uGroove.value.copy(P[5]).lerp(P[3], 0.4); U.uPatch.value.copy(P[4]).lerp(P[2], 0.35);
    }
    U.uNight.value = nt; U.uGlowAmt.value = this.glowing ? 0.25 + 0.75 * nt : 0;
    U.uSurf.value = this.ocean.base; U.uLight.value = THREE.MathUtils.clamp(light, 0.25, 1);
    const base = this.ocean.base;
    this.bubbles.update(dt, base, this.camera, b => {        // bubbles pop into tiny flecks of foam at the surface
      if (Math.random() < 0.5) this.foam.add(b.x, base, b.z, 0.07 + Math.random() * 0.08, 0.9 + Math.random() * 0.5);
      if (Math.random() < 0.03) this.ocean.addRipple(b.x, b.z, 0.25);
    });
    this.prints.update(dt, (this._printCol ||= new THREE.Color()).copy(P[3]).lerp(P[4], 0.35));
    U.uT.value += dt;
    // the same foam colour as the sea's own foam (quieter at night)
    this.foam.uni.uCol.value.copy(o.uPalA.value[5]).lerp(o.uPalB.value[5], m).multiplyScalar(1 - night * 0.3);
    this.foam.update(dt, this.ocean.base);
    this.glow.update(dt, this.ocean.base);
    this._updateRainbow(dt);
    if (!this.ready) return;
    if (this.follower) { this._followUpdate(dt); return; }
    if (this._pending) { const p = this._pending; this._pending = null; this.visit(p); }

    if (!this.active) {
      this.cameraWant = 0;
      if (!allowed) return;
      this.wait -= dt;
      // calm nights: its song drifts in from far away before it shows up
      if (!this._sung && this.wait < 14 && night > 0.55 && calm) { this._sung = true; if (Math.random() < 0.75) this.on?.('song', undefined, this); }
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
    U.uFlex.value = this._flexOverride ?? (Math.sin(U.uT.value * 0.9) * 0.08 + Math.sin(U.uT.value * 4) * 0.12 * this.flex);
    this._flexOverride = undefined; this.uni.uBeat.value += (0.55 - this.uni.uBeat.value) * Math.min(1, dt * 2);

    // events
    const f = this._focus || this.pos, ahead = this.pos.clone().sub(f).dot(this.dir);   // < 0 still coming, > 0 passed
    const boatClear = d => !this.boatAt || this.boatAt.distanceTo(this._point(d, 0, 0).setY(0)) > 11;
    // the boat close by: it slows, rolls to look up at it with one eye, swims alongside a while
    const C0 = this._centre(), toBoat = this.boatAt ? this.boatAt.clone().sub(C0).setY(0) : null;
    if (!this.event && !this._curiousDone && toBoat && ahead > -14 && toBoat.length() < 9.5 && this.depth < 2.6) {
      this._curiousDone = true; this.curious = 7; this.on?.('call', 0.45, this);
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
      else if (this.plan === 'pecslap' && ahead > -8) this._start('pecslap');
      else if (this.plan === 'taillob' && ahead > -5 && boatClear(-7)) this._start('taillob');
      else if (this.plan === 'spyhop' && ahead > -4) this._start('spyhop');
      else if (this.plan === 'log' && ahead > -6) this._start('log');
      else if (this.plan === 'bubble' && ahead > -12) this._startBubble();
      else if (this.plan === 'dive' && ahead > this.diveAfter) this._start('dive');
    }
    if (this.event) this._runEvent(dt);
    else {
      // arriving: a shadow down in the deep that rises as it nears
      let want = DEPTH + (DEEP - DEPTH) * (1 - THREE.MathUtils.smoothstep(ahead, -30, -17)) + Math.sin(this._wander * 0.5) * 0.25;
      // swim-under: deeper as it nears the boat, then the boat bobs as the shadow slides beneath
      if (this.plan === 'under' && toBoat) {
        if (toBoat.length() < 16) want = 3.3;
        if (!this._underDone && toBoat.length() < 2.4) { this._underDone = true; this.on?.('under', { x: C0.x, z: C0.z }, this); }
      }
      // fluke prints after its tail beats; a few bubbles from the blowhole
      if (this.depth < 2.7 && (this._printAt -= dt) <= 0) {
        this._printAt = 2.4 + Math.random() * 1.2;
        const tp = this._point(-6.6, 0, 0); this.prints.add(tp.x, tp.z, this.heading, 3.4 * this.size, 2.0 * this.size, base);
      }
      if ((this._bubT = (this._bubT || 0) - dt) <= 0) {
        this._bubT = 1.2 + Math.random() * 1.6;
        const bh = this._point(4.2, 1.0, 0); if (bh.y < base - 0.25) this.bubbles.emit(bh.x, bh.y, bh.z, 2 + Math.floor(Math.random() * 3), 0.3);
      }
      this.depth += (want - this.depth) * Math.min(1, dt * 0.8); this.pitch *= 1 - Math.min(1, dt);
      // now and then it blows
      if (this.depth < 2.5 && (this._blowAt -= dt) <= 0) { this._blowAt = 9 + Math.random() * 6; this.blow(1); }
    }
    if (this.rollKick) { this.roll += this.rollKick * dt * 3; this.rollKick *= 1 - Math.min(1, dt * 2.5); if (Math.abs(this.rollKick) < 0.01) this.rollKick = 0; }
    if (!this.event && this.curious <= 0) this.roll *= 1 - Math.min(1, dt * 0.8);

    // place it
    this.group.position.set(this.pos.x, this.ocean.base - this.depth, this.pos.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.set(this.roll, 0, this.pitch);
    this.group.updateMatrixWorld(true);
    this._wetness(dt);
    this._clock += dt;
    this._hist.push({ t: this._clock, x: this.pos.x, z: this.pos.z, heading: this.heading, depth: this.depth, pitch: this.pitch, roll: this.roll,
      curl: U.uCurl.value, gulp: U.uGulp.value, beat: U.uBeat.value, flex: U.uFlex.value });
    while (this._hist.length > 2 && this._hist[0].t < this._clock - 4) this._hist.shift();

    // fade in from far, out at the far side
    const inView = 1 - THREE.MathUtils.smoothstep(Math.abs(ahead), REACH - 12, REACH);
    U.uFade.value += (inView - U.uFade.value) * Math.min(1, dt * 2);
    // while it glides just under the surface, the water parts over its head and back
    if (!this.event && this.depth < 2.5) this._wake(dt);

    // the camera rises to take it in whole while it is close
    const c = this._centre();
    this.cameraWant = this.event === 'dive' && this.eventT > 4 ? 0 : 1 - THREE.MathUtils.smoothstep(Math.hypot(c.x - f.x, c.z - f.z), 18, 34);
    this._updateShadow();
    if ((ahead > REACH && !this.event) || this.event === 'done') this._end();
  }

  // out of the water it glistens: fully wet the moment it breaks the surface, drying slowly in the air
  _wetness(dt) {
    const base = this.ocean.base, out = this._point(5.5, 0.6, 0).y > base + 0.2 || this._point(0, 0.8, 0).y > base + 0.2 || this._flukePoint(-7.2, 0).y > base + 0.3;
    if (out && !this._wasOut) this.uni.uWet.value = 1;
    this._wasOut = out;
    this.uni.uWet.value = Math.max(0, this.uni.uWet.value - dt * 0.28);
  }

  // a calf or pod member: copy the leader a beat later (from its recent history), at its own offset
  _followUpdate(dt) {
    const L = this.leader, U = this.uni, o = this.fo, base = this.ocean.base;
    if (!this.active) return;
    if (!L || !L.active) { this._end(); return; }
    const H = L._hist, t = L._clock - o.delay;
    if (!H.length) return;
    let st = H[0];
    for (let i = H.length - 1; i >= 0; i--) if (H[i].t <= t) { st = H[i]; break; }
    const h = st.heading, fx = Math.cos(h), fz = -Math.sin(h), rx = Math.sin(h), rz = Math.cos(h);
    this.heading = h; this.dir.set(fx, 0, fz);
    this.pos.set(st.x + rx * o.lat + fx * o.along, 0, st.z + rz * o.lat + fz * o.along);
    this.depth = o.base + (st.depth - DEPTH) * o.heightK;
    const air = this.depth < -0.2;
    this.pitch = st.pitch; this.roll = st.roll + (o.calf && air ? Math.sin(L._clock * 9) * 0.35 : 0);   // a clumsy little wobble in the air
    U.uCurl.value = st.curl; U.uGulp.value = o.calf ? 0 : st.gulp; U.uBeat.value = st.beat; U.uFlex.value = st.flex;
    U.uPhase.value += dt * (o.calf ? 2.6 : 1.6);
    this.group.position.set(this.pos.x, base - this.depth, this.pos.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.set(this.roll, 0, this.pitch);
    this.group.updateMatrixWorld(true);
    U.uFade.value += (L.uni.uFade.value - U.uFade.value) * Math.min(1, dt * 2);
    // breaking the surface: its own little splashes
    const c = this._point(0, 0, 0), above = c.y > base + 0.15;
    if (above !== this._above) {
      this._above = above; this._splash(c, this.size * 1.1, above ? 'out' : 'in');
      if (!above) this.on?.('crash', { x: c.x, z: c.z, size: this.size }, this);
    }
    this._wetness(dt);
    if (this.depth < 2.2 && this.depth > 0.3 && !L.event) this._wake(dt);
    if (this.depth < 2.3 && (this._blowAt -= dt) <= 0) { this._blowAt = 9 + Math.random() * 6; this.blow(Math.max(0.5, this.size / SCALE * 0.9)); }
    this._updateShadow();
  }

  _wake(dt) {
    const base = this.ocean.base;
    this._wakeT = (this._wakeT || 0) - dt;
    if (this._wakeT > 0) return;
    this._wakeT = 0.16;
    // a soft bow cushion where the head pushes the water, streaks along the spine
    const h = this._point(6.4 + Math.random() * 0.9, 0.9, (Math.random() - 0.5) * 2.6), r = this.heading + (Math.random() - 0.5) * 0.4;
    this.foam.add(h.x, base, h.z, 0.4 + Math.random() * 0.4, 2.4 + Math.random(), this.dir.x * 0.5, 0, this.dir.z * 0.5, 1.7, r);
    const s = this._point(Math.random() * 7 - 2.5, 1.2, (Math.random() - 0.5) * 1.4);
    if (Math.random() < 0.18) this.foam.add(s.x, base, s.z, 0.22 + Math.random() * 0.2, 1.6 + Math.random(), 0, 0, 0, 2.6, r);
    if ((this._ringT = (this._ringT || 0) - 0.05) <= 0) { this._ringT = 0.9; this.ocean.addRipple(h.x, h.z, 0.45); }
  }

  _start(kind) { this.event = kind; this.eventT = 0; this._fx = {}; }

  // bubble-net feeding: circle below blowing a ring of bubbles, then lunge up through the middle
  _startBubble() {
    const R = 4.2, right = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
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
    const t = (this.eventT += dt), fx = this._fx, base = this.ocean.base, U = this.uni, k = n => Math.min(1, dt * n);
    const after = () => { this.event = null; this.plan = Math.random() < 0.5 ? 'dive' : 'pass'; this.diveAfter = this.pos.clone().sub(this._focus || this.pos).dot(this.dir) + 12; };
    if (this.event === 'pecslap') {
      // rolls onto its side and slaps its long fin down on the water, again and again
      const n = 5, per = 1.15, T0 = 1.3, end = T0 + n * per;
      this.speed += (0.5 - this.speed) * k(1.5); this.depth += (1.0 - this.depth) * k(1.5); this.pitch *= 1 - k(2);
      if (t < T0) this.roll += (-1.5 - this.roll) * k(3);
      else if (t < end) {
        const ci = Math.floor((t - T0) / per), p = ((t - T0) % per) / per;
        this.roll = p < 0.72 ? -0.15 - 1.4 * smooth(p / 0.72) : -1.55 + 1.4 * Math.pow((p - 0.72) / 0.28, 2);   // a slow lift, a fast slap
        if (fx.ci !== ci) {
          if (fx.ci !== undefined) {
            const tip = this._point(0.6, 0.45, 5.1); tip.y = base;
            this._splash(tip, 0.5, 'in'); this.on?.('slap', 0.55, this);
          }
          fx.ci = ci;
        }
        this._flexOverride = Math.sin(p * 6.283) * 0.12;
      } else {
        this.roll += (0 - this.roll) * k(1.5);
        if (t > end + 1.8) after();
      }
      return;
    }
    if (this.event === 'taillob') {
      // hangs head-down and slams its tail on the water: up slowly, down hard
      const n = 3, per = 1.5, T0 = 1.7, end = T0 + n * per;
      this.speed += (0.15 - this.speed) * k(2);
      if (t < end + 0.4) { this.pitch += (-1.05 - this.pitch) * k(2); this.depth += (4.4 * this.size / SCALE - this.depth) * k(1.8); }
      if (t > T0 && t < end) {
        const ci = Math.floor((t - T0) / per), p = ((t - T0) % per) / per;
        U.uCurl.value = p < 0.7 ? -0.95 * smooth(p / 0.7) : -0.95 + 1.5 * Math.pow((p - 0.7) / 0.3, 2);
        if (fx.ci !== ci) {
          if (fx.ci !== undefined) {
            const tail = this._flukePoint(-7.4, 0); tail.y = base;
            this._splash(tail, 0.95, 'in'); this.on?.('slap', 1, this); this.on?.('crash', { x: tail.x, z: tail.z, size: 0.7 }, this);
            this.prints.add(tail.x, tail.z, this.heading, 3.6 * this.size, 2.6 * this.size, base);
          }
          fx.ci = ci;
        }
      } else if (t >= end) {
        if (!fx.last) { fx.last = 1; const tail = this._flukePoint(-7.4, 0); tail.y = base; this._splash(tail, 0.95, 'in'); this.on?.('slap', 1, this); }
        U.uCurl.value += (0 - U.uCurl.value) * k(3);
        if (t > end + 0.4) { this.pitch += (-1.45 - this.pitch) * k(1); this.depth += dt * 3.2; this._diveBubbles(dt); }
        if (this.depth > 10) { this.event = 'done'; U.uCurl.value = 0; }
      }
      return;
    }
    if (this.event === 'spyhop') {
      // pokes its head straight up out of the water and slowly turns to look around, then sinks back
      const up = 1.3, hold = 5, down = 1.8;
      this.speed += (0 - this.speed) * k(2.5);
      if (t < up + hold) {
        this.pitch += (1.42 - this.pitch) * k(2.2);
        const want = 7.0 * this.size * Math.sin(1.42) - 2.1;              // the head about 2 above the water
        this.depth += (want - this.depth) * k(2);
        if (t > up) this.roll = Math.sin((t - up) * 0.75) * 1.1;
        if (!fx.out && t > 0.7) { fx.out = 1; this._splash(this._point(6.5, 0, 0), 0.6, 'out'); }
        if (t > 0.6) this._waterline(1, 0.6);
      } else {
        this.pitch += (0.6 - this.pitch) * k(1.5); this.depth += dt * 4; this.roll *= 1 - k(2);
        if (!fx.in) { fx.in = 1; this.on?.('splash', 0.45, this); const hp = this._point(6, 0, 0); this.bubbles.emit(hp.x, base - 0.8, hp.z, 26, 1.4); }
        if (t > up + hold + down) this.event = 'done';
      }
      return;
    }
    if (this.event === 'log') {
      // resting at the surface, back showing, barely moving, breathing slowly
      const hold = 24;
      this.speed += ((t < hold ? 0.12 : SPEED) - this.speed) * k(0.8);
      U.uBeat.value = t < hold ? 0.12 : 0.55;
      this.depth += ((t < hold ? 0.62 * this.size / SCALE : DEPTH) - this.depth) * k(0.7);
      this.pitch *= 1 - k(1);
      if (t < hold && (fx.br = (fx.br ?? 3) - dt) <= 0) { fx.br = 6.5 + Math.random() * 2; this.blow(0.6); }
      if (t > hold + 3) { this.event = null; this.plan = 'pass'; }
      return;
    }
    if (this.event === 'bubble') {
      const G = this._ring, CIRCLE = 7.5;
      if (t < CIRCLE) {
        // round and round below, a ring of bubbles welling up behind it
        G.a += G.spin * dt * (Math.PI * 2 / CIRCLE);
        this.pos.set(G.C.x + Math.cos(G.a) * G.R, 0, G.C.z + Math.sin(G.a) * G.R);
        this.heading = Math.atan2(-Math.cos(G.a) * G.spin, -Math.sin(G.a) * G.spin);
        this.dir.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
        this.depth += (3.3 - this.depth) * Math.min(1, dt * 1.5); this.pitch *= 1 - Math.min(1, dt * 2); this.roll += (0.3 * G.spin - this.roll) * Math.min(1, dt);
        this.speed = (Math.PI * 2 * G.R) / CIRCLE;
        if ((fx.bub = (fx.bub || 0) - dt) <= 0) {
          fx.bub = 0.03;
          for (let i = 0; i < 2; i++) {
            const a = G.a - G.spin * (0.35 + Math.random() * 0.25), r = G.R + (Math.random() - 0.5) * 0.9;
            this.foam.add(G.C.x + Math.cos(a) * r, base, G.C.z + Math.sin(a) * r, 0.18 + Math.random() * 0.22, CIRCLE + 4.8 - t + Math.random());   // still there when it bursts through
          }
          if (Math.random() < 0.25) { const a = G.a - G.spin * 0.5; this.ocean.addRipple(G.C.x + Math.cos(a) * G.R, G.C.z + Math.sin(a) * G.R, 0.35); }
          { const a = G.a - G.spin * 0.2; this.bubbles.emit(G.C.x + Math.cos(a) * G.R, base - 1.4 - Math.random() * 1.2, G.C.z + Math.sin(a) * G.R, 1, 0.5); }
        }
        this.uni.uFade.value = Math.max(this.uni.uFade.value, 0.8);
      } else {
        // dive under the middle, then burst up through it, throat full, and sink back
        const u = t - CIRCLE, T = [0, 1.4, 2.4, 3.4, 4.6, 6.2];
        if (!fx.centre) { fx.centre = 1; this.pos.copy(G.C); this.heading = G.heading; this.dir.copy(G.dir); }
        this.pitch = key(u, T, [0, 1.45, 1.45, 1.3, 1.1, 0.4]);
        this.depth = key(u, T, [3.3, 8.7, 3.4, 3.9, 7.5, 8.7]);
        this.roll = key(u, T, [0.3 * G.spin, 0, 0.15, 0.25, 0.2, 0]);
        this.uni.uGulp.value = key(u, T, [0, 0, 0.4, 1, 1, 0]);
        if (u > 1.9 && !fx.out) { fx.out = 1; this._splash(G.C, 0.85, 'out'); this.on?.('crash', { x: G.C.x, z: G.C.z, size: 0.9 }, this); }
        if (u > 1.6 && u < 4.4) this._waterline(3, 1);
        if (u > 6.2) {                                           // carry on, rising from the deep
          this.event = null; this.pitch = 0; this.roll = 0; this.depth = 7; this.uni.uGulp.value = 0;
          this.plan = Math.random() < 0.4 ? 'dive' : 'pass'; this.diveAfter = this.pos.clone().sub(this._focus || this.pos).dot(this.dir) + 16;
        }
      }
      return;
    }
    if (this.event === 'breach') {
      const B = fx;
      if (!B.phase) { B.phase = 'dip'; B.h = -this.depth; B.vy = 0; B.air = 0; }
      const flick = (B.sheet = (B.sheet || 0) - dt) <= 0;
      if (B.phase === 'dip') {
        // building up: a burst of speed, a dip, the tail pumping hard; the water bulges over its head
        this.speed += (SPEED * 1.7 - this.speed) * Math.min(1, dt * 3);
        B.h += (-(DEPTH + 1.2) - B.h) * Math.min(1, dt * 3);
        this.pitch += (-0.22 - this.pitch) * Math.min(1, dt * 4);
        this.uni.uBeat.value = 1.1; this.uni.uPhase.value += dt * 5;
        if (t > 0.45 && flick) {
          B.sheet = 0.04;
          const hp = this._point(7.6 + Math.random() * 1.5, 0, (Math.random() - 0.5) * 2.4), a = Math.random() * 6.28;
          this.foam.add(hp.x, base, hp.z, 0.35 + Math.random() * 0.35, 1.2, Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
        }
        if (t > 0.78) { B.phase = 'air'; B.vy = Math.sqrt(2 * GRAV * (3.6 - B.h)); }   // launch: the centre peaks ~3.6 above the water
      } else if (B.phase === 'air') {
        B.air += dt; B.vy -= GRAV * dt; B.h += B.vy * dt;
        // nose up out of the water, then over the top, rolling round its long axis (the humpback twist)
        const want = B.vy > 0 ? 1.05 : THREE.MathUtils.mapLinear(Math.max(B.vy, -15), 0, -15, 0.55, -0.35);
        this.pitch += (want - this.pitch) * Math.min(1, dt * 5);
        this.roll += dt * 2.15;
        this.speed += (SPEED * 0.9 - this.speed) * Math.min(1, dt * 2);
        this.uni.uBeat.value = B.vy > 9 ? 1.2 : 0.3;
        this._flexOverride = Math.sin(B.air * 7) * 0.55;                     // the long fins flung wide, flapping
        this.timeScale = Math.abs(B.vy) < 4.5 ? 0.45 : 1;                    // a beat of slow motion at the top
        const head = this._point(6.8, 0, 0);
        if (!B.out && head.y > base) { B.out = 1; this._splash(this._point(5.5, 0, 0), 0.95, 'out'); }
        if (B.air < 1.1 && flick) {                                          // water pouring off its body
          B.sheet = 0.03;
          for (let i = 0; i < 2; i++) {
            const q = this._point(Math.random() * 12 - 6, -0.9, (Math.random() - 0.5) * 2.4);
            if (q.y > base + 0.3) this.foam.add(q.x, q.y, q.z, 0.14 + Math.random() * 0.16, 1.6, (Math.random() - 0.5) * 0.8, -0.5 + Math.random(), (Math.random() - 0.5) * 0.8);
          }
        }
        if (B.vy < 0 && B.h < 0.45) {                                         // SMACK
          B.phase = 'down'; B.down = 0; this.timeScale = 1;
          const c = this._point(0, 0, 0); this._splash(c, 1.25, 'in'); this.on?.('crash', { x: c.x, z: c.z, size: 1.25 }, this);
          for (let lx = -6; lx <= 6; lx += 1.5) { const q = this._point(lx, 0, 0); this.bubbles.emit(q.x, base - 0.6 - Math.random() * 1.6, q.z, 6, 1.8, 1.2); }   // it fizzes back up
        }
      } else {
        // under again: the water brakes it, it rolls back upright and swims on
        B.down += dt; B.vy *= 1 - Math.min(1, dt * 5); B.h += B.vy * dt;
        B.h += (-(DEPTH + 0.6) - B.h) * Math.min(1, dt * 1.6);
        this.pitch += (0 - this.pitch) * Math.min(1, dt * 2);
        if (this.roll < Math.PI * 2) this.roll = Math.min(Math.PI * 2, this.roll + dt * Math.max(0.8, 2.1 - B.down));
        this.speed += (SPEED - this.speed) * Math.min(1, dt);
        if (B.down < 0.9) this._waterline(2, 1);
        if (B.down > 2.2) {
          this.event = null; this.roll = 0; this.plan = Math.random() < 0.5 ? 'dive' : 'pass';
          this.diveAfter = this.pos.clone().sub(this._focus || this.pos).dot(this.dir) + 14; this.speed = SPEED;
        }
      }
      this.depth = -B.h;
    } else if (this.event === 'dive') {
      // arch down, the tail rises out of the water dripping, then slides under
      const T = [0, 1.6, 3.2, 4.8, 6.5, 8];
      this.pitch = key(t, T, [0, -0.6, -1.25, -1.4, -1.45, -1.45]);
      this.depth = key(t, T, [DEPTH, 2.7, 4.9, 6.4, 8.1, 9.3]);
      this.speed = SPEED * key(t, T, [1, 0.8, 0.45, 0.3, 0.2, 0.2]);
      this.uni.uCurl.value = key(t, T, [0, -0.5, -1.5, -1.6, -1.2, 0]);
      if (t > 0.5 && t < 6) this._diveBubbles(dt);
      if (t > 0.8 && t < 5.5) this._waterline(2, 0.7);
      const tail = this._flukePoint(-7.4, 0);
      if (tail.y > base - 0.2) {
        if (!fx.ring) { fx.ring = 1; this.ocean.addRipple(tail.x, tail.z, 1); this.on?.('splash', 0.5, this); }
        // water pours off the flukes' trailing edge
        if ((fx.drip = (fx.drip || 0) - dt) <= 0) {
          fx.drip = 0.03;
          const e = this._flukePoint(-8.0 - Math.random() * 0.4, (Math.random() - 0.5) * 6.4);
          if (e.y > base) this.foam.add(e.x, e.y, e.z, 0.14 + Math.random() * 0.12, 1.4, (Math.random() - 0.5) * 0.3, -0.5, (Math.random() - 0.5) * 0.3);
          if (Math.random() < 0.3) this.foam.add(tail.x + (Math.random() - 0.5) * 2, base, tail.z + (Math.random() - 0.5) * 2, 0.3 + Math.random() * 0.3, 2.4);
        }
      } else if (fx.ring && !fx.gone) { fx.gone = 1; this.ocean.addRipple(tail.x, tail.z, 0.8); this.prints.add(tail.x, tail.z, this.heading, 3.6 * this.size, 2.4 * this.size, base); }
      if (t > 8) { this.event = 'done'; this.uni.uCurl.value = 0; }
    }
  }

  // trails of bubbles streaming from the blowhole and the flukes as it goes down
  _diveBubbles(dt) {
    if ((this._dbT = (this._dbT || 0) - dt) > 0) return;
    this._dbT = 0.06;
    const base = this.ocean.base, bh = this._point(4.2, 1.0, 0), fl = this._flukePoint(-7.0, (Math.random() - 0.5) * 3);
    if (bh.y < base - 0.3) this.bubbles.emit(bh.x, bh.y, bh.z, 2, 0.35);
    if (fl.y < base - 0.3) this.bubbles.emit(fl.x, fl.y, fl.z, 1, 0.5);
  }

  /** White water where it bursts out or crashes back: a crown of spray, a pool of foam, rings. */
  _splash(at, size, kind) {
    const base = this.ocean.base;
    this.on?.('splash', size, this);
    for (let i = 0; i < 4; i++) this.ocean.addRipple(at.x + (Math.random() - 0.5) * 3, at.z + (Math.random() - 0.5) * 3, 1);
    const n = Math.round(48 * size);
    for (let i = 0; i < n; i++) {                       // the crown: spray thrown up and out
      const a = Math.random() * 6.283, r = (1.5 + Math.random() * 2) * size, sp = (2 + Math.random() * 3) * size;
      this.foam.add(at.x + Math.cos(a) * r, base + 0.2, at.z + Math.sin(a) * r, (0.25 + Math.random() * 0.4) * size, 2 + Math.random() * 1.5,
        Math.cos(a) * sp, (kind === 'in' ? 6 : 4.5) + Math.random() * 5 * size, Math.sin(a) * sp);
    }
    if (kind === 'in') for (let i = 0; i < 34 * size; i++) {   // a ring of white water rushing outward
      const a = i / (34 * size) * 6.283 + Math.random() * 0.1, r = 1.6 * size, sp = 3.2 + Math.random() * 1.4;
      this.foam.add(at.x + Math.cos(a) * r, base, at.z + Math.sin(a) * r, (0.35 + Math.random() * 0.3) * size, 1.8 + Math.random() * 0.6, Math.cos(a) * sp, 0, Math.sin(a) * sp, 1.6, -a);
    }
    for (let i = 0; i < 26 * size; i++) {               // the pool of foam left behind
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 4 * size;
      this.foam.add(at.x + Math.cos(a) * r, base, at.z + Math.sin(a) * r, (0.45 + Math.random() * 0.7) * size, 2.4 + Math.random() * 2.2, Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    }
  }
}
