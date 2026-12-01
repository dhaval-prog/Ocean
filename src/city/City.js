import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TopDownControls } from '../core/TopDownControls.js';

// The City: a second world next to the sea. A miniature city seen from above at the same 60° angle:
// a grid of streets with crossings, traffic lights, street lamps and trees, Kenney's CC0 buildings
// and cars (public/models/city), traffic that keeps to its lane, stops at red lights and turns at
// corners, and a yellow taxi you send anywhere with a tap (it plans a route along the streets).
// Golden-hour look: low warm sun, long soft shadows, contact shading, bloom, a tilt-shift lens and a
// warm grade; it follows the app's time of day (windows and street lamps light up at night).

const PITCH = 50;            // distance between parallel roads
const ROAD = 11;             // road width (kerb to kerb)
const LANE = 2.7;            // lane centre from the road centre
const K = 4;                 // roads from -K..K in each direction
const EDGE = K * PITCH;      // traffic wraps around past this
const MODEL = '/models/city/';
const CARS = ['police_car', 'ambulance', 'sedan', 'sedan_sports', 'suv', 'hatchback_sports', 'van', 'delivery_van', 'truck', 'garbage_truck', 'sedan', 'suv'];
const BUILDINGS = ['building_a', 'building_b', 'building_c', 'building_d', 'building_e', 'building_f', 'building_g', 'building_h'];
const TOWERS = ['skyscraper_a', 'skyscraper_b', 'skyscraper_c'];
const TREES = ['tree_oak', 'tree_fat', 'tree_pine'];

// time-of-day looks, matching the sea's five: dawn, day, sunset, dusk, night
const LOOKS = [
  { sun: '#ffc09a', si: 3.4, el: 22, sky: '#e2c4ec', gnd: '#7a5a5a', hi: 1.0, bg: '#efc2c2', exp: 1.0, night: 0.1 },
  { sun: '#fff0d4', si: 3.8, el: 48, sky: '#cfe4f6', gnd: '#7a7060', hi: 1.15, bg: '#cfe4f4', exp: 0.95, night: 0 },
  { sun: '#ffb066', si: 4.2, el: 26, sky: '#f2c6a8', gnd: '#7a5040', hi: 0.95, bg: '#f2b48a', exp: 1.0, night: 0.05 },
  { sun: '#c09cff', si: 1.4, el: 14, sky: '#8a78d0', gnd: '#3a2838', hi: 0.8, bg: '#7c6aa8', exp: 1.0, night: 0.6 },
  { sun: '#9aaaff', si: 0.9, el: 40, sky: '#5a64b8', gnd: '#1c1830', hi: 0.8, bg: '#171c3e', exp: 1.0, night: 1 },
];

// a round, soft-edged alpha mask for light pools on the pavement
let _disc;
const softDisc = () => _disc ||= (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#666'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const fwd = h => new THREE.Vector3(Math.cos(h), 0, -Math.sin(h));        // heading 0 = +x, π/2 = −z (up the screen)
const right = h => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
const snapRoad = v => Math.round(v / PITCH) * PITCH;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// lane line for heading h on the road through (rx, rz): the perpendicular coordinate
const laneOf = (h, rx, rz) => (Math.abs(Math.cos(h)) > 0.5 ? rz + LANE * right(h).z : rx + LANE * right(h).x);

export class City {
  /**
   * @param {{ root: HTMLElement, isTouch?: boolean, onTick?: (dt:number) => ({tod:number, light:number}),
   *           isPaused?: () => boolean, onHonk?: () => void }} o
   */
  constructor({ root, isTouch = false, onTick, isPaused, onHonk }) {
    Object.assign(this, { root, isTouch, onTick, isPaused, onHonk });
    this.active = false;
    this.ready = false;
    this._loading = null;
  }

  /** Show the city (loads it the first time). */
  async show() {
    this.active = true;
    if (!this._loading) this._loading = this._build();
    await this._loading;
    if (!this.active) return;
    this.canvas.hidden = false; this.eta.hidden = !this.route;
    this._resize();
    this._last = performance.now();
    this.renderer.setAnimationLoop(() => this._frame());
  }

  hide() {
    this.active = false;
    if (!this.ready) return;
    this.renderer.setAnimationLoop(null);
    this.canvas.hidden = true; this.eta.hidden = true;
  }

  // ------------------------------------------------------------------------------- build
  async _build() {
    const touch = this.isTouch;
    this.renderer = new THREE.WebGLRenderer({ antialias: !touch, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.canvas = this.renderer.domElement; this.canvas.className = 'city-scene'; this.canvas.hidden = true;
    this.root.querySelector('canvas.scene')?.after(this.canvas) ?? this.root.prepend(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#efa77c', 120, 260);
    this.camera = new THREE.PerspectiveCamera(36, 1, 1, 600);
    this.controls = new TopDownControls(this.camera, this.canvas, { height: touch ? 118 : 104, minHeight: 34, maxHeight: 220, pitch: 58, bound: EDGE - 30, ground: 0 });
    this.controls.onPan = () => { this.follow = false; };

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 0.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sm = touch ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.radius = 5; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    Object.assign(this.sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 320 });
    this.scene.add(this.sun, this.sun.target);
    this.uNight = { value: 0 };

    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const names = [...new Set(['taxi', ...CARS, ...BUILDINGS, ...TOWERS, ...TREES])];
    const models = {};
    await Promise.all(names.map(async n => { models[n] = this._prepare((await loader.loadAsync(MODEL + n + '.glb')).scene, n); }));
    this.models = models;

    this._ground();
    this._blocks();
    this._streetFurniture();
    this._traffic();
    this._taxi();
    this._post();
    this._bindInput();

    this.eta = document.createElement('div'); this.eta.className = 'city-eta'; this.eta.hidden = true;
    this.root.appendChild(this.eta);
    window.addEventListener('resize', () => this.active && this._resize());
    this.follow = true;
    this.ready = true;
  }

  /** Merge a model into one geometry per material, normalised: on the ground, centred, facing +x. */
  _prepare(obj, name) {
    obj.updateMatrixWorld(true);
    const byMat = new Map();
    obj.traverse(o => {
      if (!o.isMesh) return;
      // plain float attributes (the files are quantized), keeping the model's own normals
      const src = o.geometry, g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) {
        const a = src.getAttribute(k); if (!a) continue;
        const f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
      }
      if (src.index) g.setIndex(src.index.clone());
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(o.matrixWorld);
      const key = o.material.uuid;
      if (!byMat.has(key)) byMat.set(key, { mat: o.material, geos: [] });
      byMat.get(key).geos.push(g.index ? g.toNonIndexed() : g);
    });
    const parts = [...byMat.values()].map(({ mat, geos }) => ({ mat, geo: mergeGeometries(geos) }));
    const box = new THREE.Box3(); parts.forEach(p => { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); });
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const vehicle = name === 'taxi' || CARS.includes(name);
    // vehicles: ~4.4 long; buildings/towers/trees: scaled into this city
    const scale = vehicle ? 4.4 / size.z : TOWERS.includes(name) ? 15 / size.x : BUILDINGS.includes(name) ? 15 / Math.max(size.x, size.z) : 6.5 / size.y;
    const m = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);
    m.premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    if (vehicle) m.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));     // the Car Kit faces +z
    parts.forEach(p => { p.geo.applyMatrix4(m); p.geo.normalizeNormals(); });
    const isBuilding = BUILDINGS.includes(name) || TOWERS.includes(name);
    parts.forEach(p => {
      const old = p.mat;
      const mat = new THREE.MeshStandardMaterial({ map: old.map || null, color: old.color?.clone() || new THREE.Color('#fff'), roughness: vehicle ? 0.42 : 0.82, metalness: vehicle ? 0.15 : 0 });
      if (old.map) old.map.colorSpace = THREE.SRGBColorSpace;
      if (isBuilding) this._windowGlow(mat);
      if (vehicle) this._vehicleLights(mat);
      p.mat = mat;
    });
    return { parts, size: size.clone().multiplyScalar(scale) };
  }

  /** Night: the blue window panes of the Kenney buildings glow warm (some lit, some dark). */
  _windowGlow(mat) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uNight = this.uNight;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCityPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_INSTANCING\n vCityPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n vCityPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vCityPos;\nfloat cityHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float pane = smoothstep(0.15, 0.3, diffuseColor.b - diffuseColor.r) * step(0.4, diffuseColor.b) * step(diffuseColor.r, 0.45);
          float lit = step(0.42, cityHash(floor(vCityPos * vec3(0.55, 0.42, 0.55))));
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * pane * lit * uNight * 0.75;`);
    };
  }

  /** Night: headlights (white-yellow texels at the front) and tail lights (red texels) glow. */
  _vehicleLights(mat) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uNight = this.uNight;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 dc = diffuseColor.rgb;
          float red = step(0.55, dc.r) * step(dc.g, 0.22) * step(dc.b, 0.22);
          totalEmissiveRadiance += vec3(1.0, 0.15, 0.1) * red * (0.4 + uNight * 2.2);`);
    };
  }

  // instanced copies of a prepared model, one InstancedMesh per material, sized exactly
  _instances(name, matrices) {
    for (const p of this.models[name].parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, matrices.length); im.castShadow = im.receiveShadow = true;
      matrices.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
      this.scene.add(im);
    }
  }

  // ------------------------------------------------------------------------------- ground
  _ground() {
    const S = 2 * EDGE + PITCH * 4;
    const asphalt = new THREE.MeshStandardMaterial({ color: '#8b8090', roughness: 0.93 });
    (() => {                                         // fine grain so the road is not flat
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), img = g.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) { const v = 205 + Math.random() * 50; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      g.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(S / 8, S / 8); t.colorSpace = THREE.SRGBColorSpace; asphalt.map = t;
    })();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), asphalt); ground.receiveShadow = true; this.scene.add(ground);

    // pavements with rounded corners, grass verges and lawns: merged into a few meshes
    const B = PITCH - ROAD, rc = 4.5;
    const slab = (size, r, h, y) => {
      const s = new THREE.Shape(), a = size / 2;
      s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.absarc(a - r, -a + r, r, -Math.PI / 2, 0); s.lineTo(a, a - r); s.absarc(a - r, a - r, r, 0, Math.PI / 2);
      s.lineTo(-a + r, a); s.absarc(-a + r, a - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -a + r); s.absarc(-a + r, -a + r, r, Math.PI, Math.PI * 1.5);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 6 });
      g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g;
    };
    const walks = [], verges = [], lawns = [];
    this.blocks = [];
    for (let i = -K; i < K; i++) for (let j = -K; j < K; j++) {
      const cx = (i + 0.5) * PITCH, cz = (j + 0.5) * PITCH;
      walks.push(slab(B, rc, 0.32, 0).translate(cx, 0, cz));
      verges.push(slab(B - 4.2, rc - 1.5, 0.1, 0.32).translate(cx, 0, cz));
      lawns.push(slab(B - 7.4, rc - 2.5, 0.12, 0.33).translate(cx, 0, cz));
      this.blocks.push({ i, j, cx, cz });
    }
    const mk = (geos, col) => { const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })); m.receiveShadow = true; m.castShadow = false; this.scene.add(m); return m; };
    mk(walks, '#d9cfc2'); mk(verges, '#a7b134'); mk(lawns, '#d2c8ba');

    // road markings: centre dashes, crossings and stop lines (instanced boxes)
    const paint = new THREE.MeshStandardMaterial({ color: '#f2ede2', roughness: 0.75 });
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.04, 1), paint, 6000); dash.receiveShadow = true; dash.count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const put = (x, z, w, d) => { m.compose(p.set(x, 0.03, z), q, sc.set(w, 1, d)); dash.setMatrixAt(dash.count++, m); };
    for (let k = -K; k <= K; k++) {
      const c = k * PITCH;
      for (let s = -EDGE - PITCH; s < EDGE + PITCH; s += 4.5) {
        const near = Math.abs(((s % PITCH) + PITCH) % PITCH - 0) < ROAD / 2 + 4 || Math.abs(((s % PITCH) + PITCH) % PITCH - PITCH) < ROAD / 2 + 4;
        if (near) continue;
        put(c, s, 0.28, 2.2); put(s, c, 2.2, 0.28);
      }
    }
    for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) {
      const x = a * PITCH, z = b * PITCH, o = ROAD / 2 + 1.7;
      for (let s = -4; s <= 4; s++) { put(x + s * 1.2, z - o, 0.65, 2.8); put(x + s * 1.2, z + o, 0.65, 2.8); put(x - o, z + s * 1.2, 2.8, 0.65); put(x + o, z + s * 1.2, 2.8, 0.65); }
      put(x + LANE, z + o + 2.1, ROAD / 2, 0.35); put(x - LANE, z - o - 2.1, ROAD / 2, 0.35); put(x - o - 2.1, z + LANE, 0.35, ROAD / 2); put(x + o + 2.1, z - LANE, 0.35, ROAD / 2);
    }
    dash.instanceMatrix.needsUpdate = true; this.scene.add(dash);
  }

  // ------------------------------------------------------------------------------- blocks
  _blocks() {
    let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lists = {};
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const place = (n, x, z, rot, s = 1) => (lists[n] ||= []).push(new THREE.Matrix4().compose(p.set(x, 0.42, z), q.setFromAxisAngle(up, rot), s1.set(s, s, s)));
    const B = PITCH - ROAD, lot = B / 2 - 5.2;
    for (const bl of this.blocks) {
      const centre = Math.abs(bl.i + 0.5) < 1.6 && Math.abs(bl.j + 0.5) < 1.6;
      const park = (bl.i === -1 && bl.j === 1) || (bl.i === 2 && bl.j === -2) || (bl.i === -3 && bl.j === -1);
      if (park) {
        for (let t = 0; t < 12; t++) place(TREES[Math.floor(rnd() * 3)], bl.cx + (rnd() - 0.5) * (B - 14), bl.cz + (rnd() - 0.5) * (B - 14), rnd() * 6.28, 0.8 + rnd() * 0.5);
        continue;
      }
      for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = bl.cx + qx * lot * 0.55, z = bl.cz + qz * lot * 0.55;
        const face = Math.abs(qx) > 0 ? (rnd() < 0.5 ? (qx > 0 ? -Math.PI / 2 : Math.PI / 2) : (qz > 0 ? 0 : Math.PI)) : 0;   // front towards a street
        const n = centre && rnd() < 0.7 ? TOWERS[Math.floor(rnd() * 3)] : BUILDINGS[Math.floor(rnd() * BUILDINGS.length)];
        place(n, x, z, face, 0.85 + rnd() * 0.12);
      }
      // street trees along the verge
      for (const side of [-1, 1]) for (let t = -1; t <= 1; t++) {
        if (rnd() < 0.35) continue;
        place(TREES[rnd() < 0.75 ? 0 : 1], bl.cx + t * 12 + (rnd() - 0.5) * 2, bl.cz + side * (B / 2 - 2.6), rnd() * 6.28, 0.75 + rnd() * 0.25);
        if (rnd() < 0.6) place(TREES[rnd() < 0.75 ? 0 : 1], bl.cx + side * (B / 2 - 2.6), bl.cz + t * 12 + (rnd() - 0.5) * 2, rnd() * 6.28, 0.75 + rnd() * 0.25);
      }
    }
    for (const [n, list] of Object.entries(lists)) this._instances(n, list);
  }

  // ------------------------------------------------------------------------------- lamps & signals
  _streetFurniture() {
    const yellow = new THREE.MeshStandardMaterial({ color: '#e8b52a', roughness: 0.5, metalness: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2a33', roughness: 0.6, metalness: 0.3 });
    // street lamp: pole + arm + head, merged and instanced at every block corner
    const pole = new THREE.CylinderGeometry(0.13, 0.17, 7, 8).translate(0, 3.5, 0);
    const arm = new THREE.BoxGeometry(2.2, 0.14, 0.14).translate(1.05, 6.9, 0);
    const head = new THREE.BoxGeometry(1, 0.26, 0.5).translate(2.1, 6.8, 0);
    const lampGeo = mergeGeometries([pole, arm, head]);
    const corners = [];
    for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) for (const [sx, sz] of [[1, 1], [-1, -1]]) corners.push([a * PITCH + sx * (ROAD / 2 + 1.2), b * PITCH + sz * (ROAD / 2 + 6), sx > 0 ? Math.PI : 0]);
    const lamps = new THREE.InstancedMesh(lampGeo, yellow, corners.length); lamps.castShadow = true;
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#fff3d0', toneMapped: false });
    const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.06, 0.34).translate(2.1, 6.65, 0), this.bulbMat, corners.length);
    this.poolMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a', alphaMap: softDisc(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(5.5, 28).rotateX(-Math.PI / 2).translate(2.6, 0.24, 0), this.poolMat, corners.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    corners.forEach(([x, z, r], i) => { m.compose(p.set(x, 0.32, z), q.setFromAxisAngle(up, r), one); lamps.setMatrixAt(i, m); bulbs.setMatrixAt(i, m); pools.setMatrixAt(i, m); });
    this.scene.add(lamps, bulbs, pools);

    // traffic lights: one signal per approach at every crossing (instanced lamps recoloured by phase)
    const sigPole = mergeGeometries([new THREE.CylinderGeometry(0.12, 0.14, 5.4, 8).translate(0, 2.7, 0), new THREE.BoxGeometry(3.4, 0.14, 0.14).translate(1.7, 5.3, 0), new THREE.BoxGeometry(0.55, 1.5, 0.5).translate(3.3, 4.7, 0)]);
    const sigs = [];
    for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) {
      const x = a * PITCH, z = b * PITCH, o = ROAD / 2 + 1.2;
      // [x, z, rotation, axis it controls (0 = traffic along x, 1 = along z), intersection]
      sigs.push([x + o, z + o, -Math.PI / 2, 1, a, b], [x - o, z - o, Math.PI / 2, 1, a, b], [x - o, z + o, Math.PI, 0, a, b], [x + o, z - o, 0, 0, a, b]);
    }
    const poles = new THREE.InstancedMesh(sigPole, yellow, sigs.length); poles.castShadow = true;
    const lampMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.sigLamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), lampMat, sigs.length * 3);
    const off = new THREE.Color('#2a2a2a');
    sigs.forEach(([x, z, r], i) => {
      m.compose(p.set(x, 0.32, z), q.setFromAxisAngle(up, r), one); poles.setMatrixAt(i, m);
      for (let k = 0; k < 3; k++) {
        const lm = new THREE.Matrix4().makeTranslation(3.3, 5.15 - k * 0.45, 0.27); lm.premultiply(m);
        this.sigLamps.setMatrixAt(i * 3 + k, lm); this.sigLamps.setColorAt(i * 3 + k, off);
      }
    });
    this.signals = sigs;
    this.scene.add(poles, this.sigLamps);
    this._phaseKey = '';
  }

  /** Light for traffic along `axis` at crossing (a, b): 'g' | 'a' | 'r'. */
  light(axis, a, b) {
    const T = 18, t = ((this.t + ((a + b) & 1) * 9) % T + T) % T;     // neighbours offset, so traffic flows in waves
    const ns = t < 7.5 ? 'g' : t < 9 ? 'a' : 'r', ew = t >= 9 && t < 16.5 ? 'g' : t >= 16.5 ? 'a' : 'r';
    return axis === 1 ? ns : ew;
  }

  _updateSignals() {
    const key = Math.floor(this.t * 2);
    if (key === this._phaseKey) return; this._phaseKey = key;
    const C = { r: new THREE.Color(3, 0.2, 0.15), a: new THREE.Color(3, 1.6, 0.1), g: new THREE.Color(0.2, 2.6, 0.7) }, off = new THREE.Color('#2a2a2a');
    this.signals.forEach(([, , , axis, a, b], i) => {
      const s = this.light(axis, a, b);
      this.sigLamps.setColorAt(i * 3, s === 'r' ? C.r : off); this.sigLamps.setColorAt(i * 3 + 1, s === 'a' ? C.a : off); this.sigLamps.setColorAt(i * 3 + 2, s === 'g' ? C.g : off);
    });
    this.sigLamps.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------------------- vehicles
  _vehicleMesh(name) {
    const g = new THREE.Group();
    for (const p of this.models[name].parts) { const mm = new THREE.Mesh(p.geo, p.mat); mm.castShadow = mm.receiveShadow = true; g.add(mm); }
    // headlight beams for the night
    const beam = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2), this.beamMat ||= new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.scale.set(1.5, 1, 0.7); beam.position.set(6.6, 0.07, 0); g.add(beam);
    this.scene.add(g);
    return g;
  }

  _traffic() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = this.isTouch ? 18 : 28;
    this.cars = [];
    for (let i = 0; i < n; i++) {
      const alongX = rnd() < 0.5, dir = rnd() < 0.5 ? 1 : -1;
      const h = alongX ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      const road = (Math.floor(rnd() * (2 * K - 1)) - (K - 1)) * PITCH;
      const along = (rnd() - 0.5) * 2 * (EDGE - 20);
      const pos = alongX ? new THREE.Vector3(along, 0, laneOf(h, 0, road)) : new THREE.Vector3(laneOf(h, road, 0), 0, along);
      const name = CARS[i % CARS.length];
      this.cars.push({ name, mesh: this._vehicleMesh(name), pos, h, v: 0, vmax: 8 + rnd() * 3, turn: null, decided: null });
    }
  }

  /** Distance to the nearest vehicle ahead in roughly the same lane (Infinity if none). */
  _gapAhead(me, list) {
    const f = fwd(me.h), r = right(me.h); let best = Infinity;
    for (const o of list) {
      if (o === me) continue;
      const d = o.pos.clone().sub(me.pos), along = d.dot(f), side = Math.abs(d.dot(r));
      if (along > 0 && along < 16 && side < 1.6) best = Math.min(best, along);
    }
    return best;
  }

  _driveCar(c, dt, all) {
    const f = fwd(c.h);
    if (c.turn) {                                               // following a right-turn arc
      const T = c.turn; T.phi = Math.min(Math.PI / 2, T.phi + (c.v * dt) / T.R);
      const h = T.h0 - T.phi;
      c.pos.copy(T.C).addScaledVector(right(h), -T.R); c.h = h;
      if (T.phi >= Math.PI / 2) { c.h = T.h0 - Math.PI / 2; c.turn = null; }
      c.v += (c.vmax * 0.6 - c.v) * Math.min(1, dt * 2);
    } else {
      const alongX = Math.abs(f.x) > 0.5, s = alongX ? c.pos.x : c.pos.z, dir = alongX ? Math.sign(f.x) : Math.sign(f.z);
      // the crossing ahead (its road coordinate along our direction)
      let cross = Math.round(s / PITCH) * PITCH; if ((cross - s) * dir < ROAD / 2 - 1) cross += dir * PITCH;
      const stopAt = cross - dir * (ROAD / 2 + 3.2), toStop = (stopAt - s) * dir;
      const a = Math.round((alongX ? cross : snapRoad(c.pos.x)) / PITCH), b = Math.round((alongX ? snapRoad(c.pos.z) : cross) / PITCH);
      const sig = this.light(alongX ? 0 : 1, a, b);
      let target = c.vmax;
      if (sig !== 'g' && toStop > -0.5 && toStop < 22) target = Math.min(target, Math.max(0, (toStop - 0.6) * 0.9));
      const gap = this._gapAhead(c, all);
      if (gap < 14) target = Math.min(target, Math.max(0, (gap - 6.5) * 1.2));
      c.v += (target - c.v) * Math.min(1, dt * (target < c.v ? 4 : 1.4));
      c.pos.addScaledVector(f, c.v * dt);
      // decide at each crossing whether to turn right
      if (c.decided !== cross && toStop < 2) {
        c.decided = cross;
        if (Math.random() < 0.28 && sig === 'g') {
          const h1 = c.h - Math.PI / 2, rx = alongX ? cross : snapRoad(c.pos.x), rz = alongX ? snapRoad(c.pos.z) : cross;
          const line = laneOf(h1, rx, rz), R = 3.6;
          c.pendingTurn = { at: line - dir * R, R, h0: c.h };
        }
      }
      if (c.pendingTurn) {
        const s2 = alongX ? c.pos.x : c.pos.z;
        if ((s2 - c.pendingTurn.at) * dir >= 0) {
          const P = c.pendingTurn; c.pendingTurn = null;
          c.turn = { C: c.pos.clone().addScaledVector(right(c.h), P.R), R: P.R, h0: P.h0, phi: 0 };
        }
      }
      // wrap round the edge of the city
      const lim = EDGE + 10;
      if (c.pos.x > lim) c.pos.x -= 2 * lim; if (c.pos.x < -lim) c.pos.x += 2 * lim;
      if (c.pos.z > lim) c.pos.z -= 2 * lim; if (c.pos.z < -lim) c.pos.z += 2 * lim;
    }
    c.mesh.position.copy(c.pos); c.mesh.rotation.y = c.h;
  }

  // ------------------------------------------------------------------------------- taxi
  _taxi() {
    const h = Math.PI / 2;
    this.taxi = { name: 'taxi', mesh: this._vehicleMesh('taxi'), pos: new THREE.Vector3(laneOf(h, 0, 0), 0, 18), h, v: 0, vmax: 11 };
    // roof sign glow
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.55), this.signMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), toneMapped: false }));
    sign.position.set(-0.2, this.models.taxi.size.y + 0.15, 0); this.taxi.mesh.add(sign);
    this.routeDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, toneMapped: false }), 600);
    this.routeDots.count = 0; this.routeDots.frustumCulled = false; this.scene.add(this.routeDots);
    this.pin = new THREE.Group(); this.pin.visible = false; this.scene.add(this.pin);
    const pinMat = new THREE.MeshStandardMaterial({ color: '#ff4f6e', roughness: 0.35, emissive: '#ff2a4a', emissiveIntensity: 0.35 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 18), pinMat); ball.position.y = 5; ball.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3, 18), pinMat); tip.rotation.x = Math.PI; tip.position.y = 3; tip.castShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4f6e', transparent: true, opacity: 0.7 })); ring.position.y = 0.08;
    this.pin.add(ball, tip, ring); this.pinRing = ring;
    this.route = null;
    this.taxi.mesh.position.copy(this.taxi.pos); this.taxi.mesh.rotation.y = h;
  }

  /** Plan a route along the streets from the taxi to the road point nearest (x, z). */
  routeTo(x, z) {
    const T = this.taxi, f = fwd(T.h), alongX = Math.abs(f.x) > 0.5;
    // destination: the nearest road line, clamped inside the city
    const dx = Math.abs(x - snapRoad(x)), dz = Math.abs(z - snapRoad(z));
    const lim = EDGE - 6;
    x = THREE.MathUtils.clamp(x, -lim, lim); z = THREE.MathUtils.clamp(z, -lim, lim);
    const destOnX = dz < dx;                                    // on a road running along x (fixed z)
    const dRoad = destOnX ? snapRoad(z) : snapRoad(x), dAlong = destOnX ? x : z;
    // grid nodes are crossings (a, b); taxi starts heading to the next crossing ahead
    const s = alongX ? T.pos.x : T.pos.z, dir = alongX ? Math.sign(f.x) : Math.sign(f.z);
    let cross = Math.round(s / PITCH) * PITCH; if ((cross - s) * dir < ROAD / 2) cross += dir * PITCH;
    const start = alongX ? [cross / PITCH, snapRoad(T.pos.z) / PITCH] : [snapRoad(T.pos.x) / PITCH, cross / PITCH];
    const back = alongX ? [start[0] - dir, start[1]] : [start[0], start[1] - dir];
    // destination segment endpoints
    const seg = destOnX
      ? [[Math.floor(dAlong / PITCH), dRoad / PITCH], [Math.floor(dAlong / PITCH) + 1, dRoad / PITCH]]
      : [[dRoad / PITCH, Math.floor(dAlong / PITCH)], [dRoad / PITCH, Math.floor(dAlong / PITCH) + 1]];
    const inG = ([a, b]) => Math.abs(a) <= K && Math.abs(b) <= K;
    // breadth-first search over crossings (no U-turn right at the start)
    const key = n => n[0] + ',' + n[1], prev = new Map([[key(start), null]]), q = [start];
    while (q.length) {
      const n = q.shift();
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const m = [n[0] + d[0], n[1] + d[1]];
        if (!inG(m) || prev.has(key(m)) || (n === start && key(m) === key(back))) continue;
        prev.set(key(m), n); q.push(m);
      }
    }
    const pathTo = t => { const out = []; let k = key(t); if (!prev.has(k)) return null; let n = t; while (n) { out.unshift(n); n = prev.get(key(n)); } return out; };
    const cands = seg.filter(inG).map(e => ({ e, p: pathTo(e) })).filter(o => o.p);
    if (!cands.length) return;
    // prefer the end whose approach then drives toward the destination point
    const cost = o => o.p.length * PITCH + Math.abs(dAlong - (destOnX ? o.e[0] : o.e[1]) * PITCH);
    cands.sort((a, b) => cost(a) - cost(b));
    const nodes = cands[0].p.map(([a, b]) => new THREE.Vector2(a * PITCH, b * PITCH));
    const destCentre = destOnX ? new THREE.Vector2(dAlong, dRoad) : new THREE.Vector2(dRoad, dAlong);
    // centre-line waypoints → lane-offset polyline with rounded corners
    const centre = [new THREE.Vector2(T.pos.x, T.pos.z), ...nodes, destCentre];
    // drop the last node if the destination lies back along the final segment toward the previous one
    const pts = [];
    const headingOf = (a, b) => Math.atan2(-(b.y - a.y), b.x - a.x);
    for (let i = 0; i < centre.length - 1; i++) {
      const a = centre[i], b = centre[i + 1], h = headingOf(a, b), r = right(h);
      if (a.distanceTo(b) < 0.01) continue;
      const off = i === 0 ? new THREE.Vector2(0, 0) : new THREE.Vector2(r.x * LANE, r.z * LANE);
      pts.push({ a: a.clone().add(off), b: b.clone().add(new THREE.Vector2(r.x * LANE, r.z * LANE)), h });
    }
    // corners: intersect consecutive lane lines and round them
    const path = [];
    pts.forEach((s1, i) => {
      if (i === 0) path.push(s1.a);
      const s2 = pts[i + 1];
      if (!s2) { path.push(s1.b); return; }
      const corner = Math.abs(Math.cos(s1.h)) > 0.5 ? new THREE.Vector2(s2.a.x, s1.a.y) : new THREE.Vector2(s1.a.x, s2.a.y);
      const turn = Math.abs(Math.atan2(Math.sin(s2.h - s1.h), Math.cos(s2.h - s1.h))) > 0.1;
      if (!turn) { path.push(corner); return; }
      const R = 4.5, d1 = new THREE.Vector2(Math.cos(s1.h), -Math.sin(s1.h)), d2 = new THREE.Vector2(Math.cos(s2.h), -Math.sin(s2.h));
      const p0 = corner.clone().addScaledVector(d1, -R), p2 = corner.clone().addScaledVector(d2, R);
      for (let k = 0; k <= 8; k++) { const t = k / 8; path.push(new THREE.Vector2().addScaledVector(p0, (1 - t) * (1 - t)).addScaledVector(corner, 2 * (1 - t) * t).addScaledVector(p2, t * t)); }
    });
    // resample evenly
    const even = [path[0].clone()]; let need = 0.8;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], L = a.distanceTo(b); let t = 0;
      while (L - t >= need) { t += need; even.push(a.clone().lerp(b, t / L)); need = 0.8; }
      need -= L - t;
    }
    even.push(path.at(-1).clone());
    this.route = { pts: even, i: 0, dest: even.at(-1) };
    this.pin.position.set(this.route.dest.x, 0.3, this.route.dest.y); this.pin.visible = true; this.pin.scale.setScalar(0.01); this._pinT = 0;
    this.follow = true;
    this._drawRoute();
  }

  _drawRoute() {
    const R = this.route, m = new THREE.Matrix4(); let n = 0;
    if (R) for (let i = R.i; i < R.pts.length && n < 600; i += 2) { m.makeTranslation(R.pts[i].x, 0.08, R.pts[i].y); this.routeDots.setMatrixAt(n++, m); }
    this.routeDots.count = n; this.routeDots.instanceMatrix.needsUpdate = true;
  }

  _driveTaxi(dt) {
    const T = this.taxi, R = this.route;
    if (!R) { T.v += (0 - T.v) * Math.min(1, dt * 3); }
    else {
      // look ahead along the route
      let i = R.i; while (i < R.pts.length - 1 && R.pts[i].distanceTo(new THREE.Vector2(T.pos.x, T.pos.z)) < 1.6) i++;
      R.i = i;
      const tgt = R.pts[Math.min(R.pts.length - 1, i + 3)];
      const want = Math.atan2(-(tgt.y - T.pos.z), tgt.x - T.pos.x);
      const remain = (R.pts.length - i) * 0.8;
      const sharp = Math.abs(Math.atan2(Math.sin(want - T.h), Math.cos(want - T.h)));
      let target = Math.min(T.vmax, remain * 0.8) * (sharp > 0.4 ? 0.55 : 1);
      const gap = this._gapAhead(T, this.cars);
      if (gap < 14) target = Math.min(target, Math.max(0, (gap - 6.5) * 1.2));
      T.v += (target - T.v) * Math.min(1, dt * (target < T.v ? 4 : 1.5));
      T.h = lerpAngle(T.h, want, Math.min(1, dt * 6));
      T.pos.addScaledVector(fwd(T.h), T.v * dt);
      if (remain < 1.5 && T.v < 0.6) { this.route = null; this._pinHideAt = this.t; }
      if ((this._dotsAt = (this._dotsAt || 0) - dt) <= 0) { this._dotsAt = 0.25; this._drawRoute(); }
    }
    T.mesh.position.copy(T.pos); T.mesh.rotation.y = T.h;
    T.mesh.rotation.z = THREE.MathUtils.clamp(-(T._lastV ?? 0) + T.v, -0.6, 0.6) * 0.02;    // nose dips when braking
    T._lastV = T.v;
    if (!this.route) { this.routeDots.count = 0; }
  }

  // ------------------------------------------------------------------------------- post
  _post() {
    const touch = this.isTouch;
    const off = new Set((new URLSearchParams(location.search).get('cityfx-off') || '').split(','));   // debugging: ?cityfx-off=bloom,lens,ao
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (!touch && !off.has('ao')) { this.ao = new GTAOPass(this.scene, this.camera, 2, 2); this.ao.blendIntensity = 0.9; this.ao.updateGtaoMaterial({ radius: 2, distanceExponent: 1.2, thickness: 2, scale: 1 }); this.composer.addPass(this.ao); }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.4, 0.5, 0.95);
    if (touch) { const set = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => set(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
    if (!off.has('bloom')) this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    const taps = touch ? 2 : 3;
    this.lens = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(2, 2) }, uWarm: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uWarm; varying vec2 vUv;
        void main(){
          float band = smoothstep(0.22, 0.5, abs(vUv.y - 0.52));           // tilt-shift: sharp across the middle
          vec3 c = vec3(0.0); float tot = 0.0;
          for (int i = -${taps}; i <= ${taps}; i++) for (int j = -${taps}; j <= ${taps}; j++) {
            float w = 1.0 - length(vec2(i, j)) / ${(taps + 1.5).toFixed(1)}; if (w <= 0.0) continue;
            c += texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * band * ${(6.6 / taps).toFixed(2)} / uRes).rgb * w; tot += w; }
          c /= tot;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, c * vec3(1.05, 0.98, 0.92) + vec3(0.02, 0.0, 0.035) * (1.0 - l), uWarm);
          c = mix(vec3(l), c, 1.18); c = (c - 0.5) * 1.1 + 0.5;
          float v = smoothstep(0.95, 0.35, length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0)));
          gl_FragColor = vec4(c * mix(0.74, 1.0, v), 1.0);
        }`,
    });
    if (!off.has('lens')) this.composer.addPass(this.lens);
  }

  _resize() {
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 46 : 36; this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(this.pixelRatio); this.composer.setSize(w, h);
    this.lens.uniforms.uRes.value.set(w * this.pixelRatio, h * this.pixelRatio);
  }

  // ------------------------------------------------------------------------------- input
  _bindInput() {
    const dom = this.canvas, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let down = null;
    dom.addEventListener('pointerdown', e => { if (e.isPrimary) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    dom.addEventListener('pointerup', e => {
      if (!down || !e.isPrimary) return;
      const quick = performance.now() - down.t < 400 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10; down = null;
      if (!quick) return;
      const r = dom.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      // a tap on the taxi honks; anywhere else sends it there
      const hit = ray.intersectObject(this.taxi.mesh, true)[0];
      if (hit) { this.onHonk?.(); this._flash = 0.6; return; }
      const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (p) this.routeTo(p.x, p.z);
    });
  }

  // ------------------------------------------------------------------------------- look
  _applyLook(look) {
    const n = LOOKS.length, f = (((look?.tod ?? 2) % n) + n) % n, i = Math.floor(f), j = (i + 1) % n, k = f - i, e = k * k * (3 - 2 * k);
    const A = LOOKS[i], B = LOOKS[j], lerp = (a, b) => a + (b - a) * e, col = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), e);
    const el = THREE.MathUtils.degToRad(lerp(A.el, B.el)), az = THREE.MathUtils.degToRad(-35);
    const tgt = this.controls.center;
    this.sun.position.set(tgt.x + Math.cos(az) * Math.cos(el) * 160, Math.sin(el) * 160, tgt.z + Math.sin(az) * Math.cos(el) * 160);
    this.sun.target.position.copy(tgt);
    this.sun.color.copy(col(A.sun, B.sun)); this.sun.intensity = lerp(A.si, B.si);
    this.hemi.color.copy(col(A.sky, B.sky)); this.hemi.groundColor.copy(col(A.gnd, B.gnd)); this.hemi.intensity = lerp(A.hi, B.hi);
    const bg = col(A.bg, B.bg); this.scene.background = bg; this.scene.fog.color.copy(bg);
    this.renderer.toneMappingExposure = lerp(A.exp, B.exp);
    const night = lerp(A.night, B.night);
    this.uNight.value = night;
    this.poolMat.opacity = 0.4 * night; this.beamMat.opacity = 0.1 * night;
    this.bulbMat.color.setRGB(1 + 2.2 * night, 0.9 + 1.6 * night, 0.7 + 0.8 * night);
    this.signMat.color.setRGB(1.1 + 1.2 * night, 0.9 + 0.9 * night, 0.35 + 0.3 * night);
    this.bloom.strength = 0.35 + night * 0.55;
    this.lens.uniforms.uWarm.value = 1 - night * 0.8;
  }

  // ------------------------------------------------------------------------------- frame
  _frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    if (this.isPaused?.()) return;                             // a sheet covers the city: keep the last frame
    this.t = (this.t || 0) + dt;
    const look = this.onTick?.(dt);
    this._applyLook(look);
    this._updateSignals();
    for (const c of this.cars) this._driveCar(c, dt, [...this.cars, this.taxi]);
    this._driveTaxi(dt);
    // the pin pops in, bobs, and pops away on arrival
    if (this.pin.visible) {
      this._pinT += dt;
      const k = this.route ? Math.min(1, this._pinT / 0.35) : Math.max(0, 1 - (this.t - this._pinHideAt) / 0.3), c = 1.7;
      const s = this.route ? 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) : k;
      this.pin.scale.setScalar(Math.max(0.01, s)); this.pin.children[0].position.y = 5 + Math.sin(this.t * 3) * 0.3;
      this.pinRing.scale.setScalar(1 + (this.t * 0.8 % 1) * 0.6); this.pinRing.material.opacity = 0.7 * (1 - (this.t * 0.8 % 1));
      if (!this.route && k <= 0) this.pin.visible = false;
    }
    // follow the taxi while it drives
    if (this.follow && this.route && !this.controls.dragging) {
      const T = this.taxi, ahead = fwd(T.h).multiplyScalar(T.v * 0.8);
      this.controls.center.x += (T.pos.x + ahead.x - this.controls.center.x) * Math.min(1, dt * 2);
      this.controls.center.z += (T.pos.z + ahead.z - this.controls.center.z) * Math.min(1, dt * 2);
    }
    this.controls.update(dt);
    this.sun.shadow.camera.updateProjectionMatrix();
    this.composer.render(dt);
    // ETA bubble above the taxi
    if (this.route) {
      const remain = (this.route.pts.length - this.route.i) * 0.8, mins = Math.max(1, Math.round(remain / 9 / 60 * 6));
      const p = this.taxi.pos.clone().setY(this.models.taxi.size.y + 2.2).project(this.camera), r = this.canvas.getBoundingClientRect();
      this.eta.innerHTML = `${mins} min<small>· ${(remain / 1000 * 1.6).toFixed(1)} km</small>`;
      this.eta.style.left = (r.left + (p.x + 1) / 2 * r.width) + 'px'; this.eta.style.top = (r.top + (1 - p.y) / 2 * r.height) + 'px';
      this.eta.hidden = false;
    } else this.eta.hidden = true;
  }
}
