// The compose choice as two real objects floating on the (still, blurred) sea: a folded paper plane
// hovering on the air and a glass message-in-a-bottle half under the water. Its own small three.js
// scene over the frozen sea (the main scene doesn't draw while compose is open).
//   - plane: folded paper with grain and creases, wing tips a little see-through, a shadow on the water
//     that stretches with its height, a faint dotted trail now and then; it glides, banks, and its
//     wing tips flex
//   - bottle: clear glass that bends the sea behind it (refraction; a still picture in battery saver),
//     a rolled note tied with string, a crooked cork, half under the water (darker, wavier below), a
//     foam ring; it bobs and rolls, light sliding over the glass; now and then a bubble rises
//   - light follows the time of day
// Interaction: press one → it lifts toward you, its shadow spreads, the other dims and sinks; drag it
// up (or tap) to choose; drag sideways to swap them (the other passes behind). Choosing launches it:
// the plane swoops to the middle and unfolds into the flat letter; the bottle swings upright, its cork
// twists and pops (droplets), the note slides out and unrolls into the camera.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const BASE = 0.6;                                                    // resting size (they're 'inactive' until pressed)
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

function paperTexture(lines = true) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 14; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n - 2; }
  g.putImageData(img, 0, 0);
  if (lines) {                                                       // the creases: keel and wing folds
    g.strokeStyle = 'rgba(120, 110, 90, 0.35)'; g.lineWidth = 2;
    for (const u of [0.5, 0.39, 0.61]) { g.beginPath(); g.moveTo(u * 256, 0); g.lineTo(u * 256, 256); g.stroke(); }
    g.strokeStyle = 'rgba(120, 110, 90, 0.18)';
    g.beginPath(); g.moveTo(0, 60); g.lineTo(128, 0); g.lineTo(256, 60); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function radialTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** The paper plane's sheet: a grid that can be folded (k = 0) or flat (k = 1), with wing-tip flex. */
const PW = 1.0, PH = 1.3, NX = 16, NY = 20;
function planeShape(geo, k, flex) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), x = (u - 0.5) * 2, s = Math.abs(x), sg = Math.sign(x) || 1, t = v;   // t: 0 tail … 1 nose
    // folded dart: a keel down the middle, wings tapering to the nose, a little dihedral; tips flex
    let fx, fy = (v - 0.5) * PH * 0.95, fz;
    const hw = 0.48 * (1 - t) + 0.02;
    if (s < 0.22) { fx = sg * 0.012; fz = -(0.22 - s) / 0.22 * 0.26 * (1 - t * 0.75); }
    else { const w = (s - 0.22) / 0.78; fx = sg * (0.012 + w * hw); fz = 0.05 * w + (w > 0.7 ? flex * (w - 0.7) / 0.3 : 0); }
    const px = x * PW * 0.5, py = (v - 0.5) * PH, pz = 0;       // flat: the sheet of paper
    pos.setXYZ(i, lerp(fx, px, k), lerp(fy, py, k), lerp(fz, pz, k));
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
}

export class Picker3D {
  /** container: where its canvas goes (full screen); opts: { saver, reduce, onTick() } */
  constructor(container, { saver = false, reduce = false, onTick } = {}) {
    this.saver = saver; this.reduce = reduce; this.onTick = onTick;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement; this.canvas.className = 'cp-3d';
    container.prepend(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(0, 2.2, 9); this.camera.lookAt(0, -0.6, 0);
    // light: sky + sun (tinted by the time of day) + a rim from behind
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x5a7fa8, 1.1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.8); this.sun.position.set(3, 5, 4);
    this.rim = new THREE.DirectionalLight(0xbfe6ff, 1.2); this.rim.position.set(-2, 2, -5);
    this.scene.add(this.hemi, this.sun, this.rim);
    // the still, blurred sea behind (for the glass to bend); drawn where it already shows, so it's invisible
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }));
    this.backdrop.visible = false; this.scene.add(this.backdrop);
    // a hint of water surface under them (the bottle's lower half shows through it)
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ color: 0x1f6fa8, transparent: true, opacity: 0.32, depthWrite: false }));
    this.water.rotation.x = -Math.PI / 2; this.water.position.y = -1.55; this.water.renderOrder = 5; this.scene.add(this.water);
    this.items = { plane: this._makePlane(), bottle: this._makeBottle() };
    this.scene.add(this.items.plane.g, this.items.bottle.g);
    this.order = ['plane', 'bottle'];                                   // left, right
    this.fx = [];                                                       // little particles (trail, bubbles, droplets)
    this._resize(); addEventListener('resize', () => this._resize());
    this.t = 0; this.pressed = null; this.active = null; this.launching = null;
    this._bindPointer();
  }

  // --- the objects ---------------------------------------------------------------------------
  _makePlane() {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1, 1, NX, NY);
    // wing tips a little see-through: lighter vertex colours toward the edges
    const col = new Float32Array(geo.attributes.position.count * 3), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const s = Math.abs(uv.getX(i) - 0.5) * 2, c = 1 - 0.1 * s; col.set([c, c, c * 0.99], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    planeShape(geo, 0, 0);
    this.planeMat = new THREE.MeshStandardMaterial({ map: paperTexture(), vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, transparent: true });
    const mesh = new THREE.Mesh(geo, this.planeMat);
    mesh.rotation.x = -Math.PI / 2 + 0.35;                              // nose away, tipped toward you
    const body = new THREE.Group(); body.add(mesh);
    // a letter draft tucked under the wing
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshStandardMaterial({ map: paperTexture(false), color: 0xfff3d6, side: THREE.DoubleSide }));
    note.position.set(0.22, -0.05, 0.1); note.rotation.set(-1.1, 0.2, 0.3); note.visible = false; body.add(note);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,20,50,0.55)', 'rgba(0,20,50,0)'), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 6;
    g.add(body, shadow);
    return { g, body, mesh, geo, shadow, note, kind: 'plane', lift: 0, dim: 0, scale: BASE, x: 0, z: 0 };
  }

  _makeBottle() {
    const g = new THREE.Group(), body = new THREE.Group();
    const prof = [[0, -0.62], [0.27, -0.6], [0.3, -0.52], [0.3, 0.22], [0.27, 0.32], [0.13, 0.44], [0.1, 0.56], [0.12, 0.6], [0.1, 0.64]].map(([x, y]) => new THREE.Vector2(x, y));
    this.glassMat = new THREE.MeshPhysicalMaterial({ color: 0xd8f4ee, roughness: 0.05, metalness: 0, transmission: this.saver ? 0 : 1, thickness: 0.35, ior: 1.45,
      transparent: true, opacity: this.saver ? 0.42 : 1, clearcoat: 1, clearcoatRoughness: 0.05, attenuationColor: new THREE.Color(0xb9e6d6), attenuationDistance: 3, side: THREE.DoubleSide });
    const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), this.glassMat); glass.renderOrder = 3;
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 32), new THREE.MeshPhysicalMaterial({ color: 0x9fd8c8, roughness: 0.1, transmission: this.saver ? 0 : 0.8, transparent: true, opacity: 0.8 }));
    bottom.position.y = -0.58;
    // the rolled note, tied with string
    this.noteMat = new THREE.MeshStandardMaterial({ map: paperTexture(false), color: 0xfff6e4, roughness: 0.9 });
    const note = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 20, 1, false), this.noteMat); note.position.y = -0.1;
    const string = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 20), new THREE.MeshStandardMaterial({ color: 0xb2874f })); string.rotation.x = Math.PI / 2; string.position.y = -0.1;
    const noteG = new THREE.Group(); noteG.add(note, string);
    // the cork: wood, pushed in a little crooked
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.16, 18), new THREE.MeshStandardMaterial({ color: 0xa8743f, roughness: 0.85 }));
    cork.position.set(0.006, 0.66, 0); cork.rotation.z = 0.08;
    body.add(noteG, glass, bottom, cork);
    // foam where it meets the water
    const foam = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }));
    foam.rotation.x = -Math.PI / 2; foam.scale.set(1.5, 1, 1);
    g.add(body, foam);
    return { g, body, glass, note: noteG, noteMesh: note, cork, foam, kind: 'bottle', lift: 0, dim: 0, scale: BASE, x: 0, z: 0 };
  }

  // --- set-up from outside -----------------------------------------------------------------
  /** The sea behind (a canvas, already blurred like the compose screen's glass), for the glass to bend. */
  setBackdrop(canvas) {
    if (!canvas || this.saver) return;
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace;
    this.backdrop.material.map?.dispose(); this.backdrop.material.map = t; this.backdrop.material.needsUpdate = true; this.backdrop.visible = true; this._fitBackdrop();
  }
  clearBackdrop() { this.backdrop.visible = false; }
  /** Light colour and strength for the time of day (0 night … 1 day). */
  setLight(color, light) {
    this.sun.color.set(color); this.sun.intensity = 0.5 + 1.6 * light; this.hemi.intensity = 0.45 + 0.75 * light;
    this.rim.intensity = 0.6 + (1 - light) * 1.2;                          // a cool rim stands out at night
  }
  /** Drafts show on the objects: a note under the wing; the photo instead of the note in the bottle. */
  setDrafts({ letter = false, photo = null } = {}) {
    this.items.plane.note.visible = letter;
    if (photo) new THREE.TextureLoader().load(photo, t => { t.colorSpace = THREE.SRGBColorSpace; this.noteMat.map = t; this.noteMat.color.set(0xffffff); this.noteMat.needsUpdate = true; });
    else if (this.noteMat.color.getHex() === 0xffffff) { this.noteMat.map = paperTexture(false); this.noteMat.color.set(0xfff6e4); this.noteMat.needsUpdate = true; }
  }
  setSaver(on) { this.saver = on; this.glassMat.transmission = on ? 0 : 1; this.glassMat.opacity = on ? 0.42 : 1; this.glassMat.needsUpdate = true; if (on) this.backdrop.visible = false; }

  _resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1) * (this.saver ? 0.7 : 1);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    // where the two float: 72% down the screen, a third of the width apart
    const ndcY = 1 - 2 * 0.74, sideX = Math.min(0.5, 0.24 / this.camera.aspect);
    this.home = { plane: this._worldAt(-sideX, ndcY), bottle: this._worldAt(sideX, ndcY) };
    this._fitBackdrop();
  }
  /** A point on the water plane (y = -1.55) under a screen point (NDC). */
  _worldAt(nx, ny) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const p = new THREE.Vector3(); r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.55), p); return p;
  }
  _fitBackdrop() {                                                      // a screen-filling plane far behind
    const d = 30, h = 2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.backdrop.position.copy(this.camera.position).addScaledVector(dir, d); this.backdrop.quaternion.copy(this.camera.quaternion);
    this.backdrop.scale.set(h * this.camera.aspect, h, 1);
  }

  /** Screen point (CSS px) just under an object, for its label. */
  labelAt(kind) {
    const it = this.items[kind], v = new THREE.Vector3(it.g.position.x, -1.55, it.g.position.z).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight + 34 };
  }

  // --- pointer: press to lift, drag up / tap to choose, drag sideways to swap --------------------------
  _hit(e) {
    const r = new THREE.Raycaster(), n = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    r.setFromCamera(n, this.camera);
    let best = null, bd = 1e9;
    for (const it of Object.values(this.items)) {                       // a generous sphere round each
      const c = it.g.position.clone().add(new THREE.Vector3(0, it.kind === 'plane' ? 0.45 : 0.05, 0)), d = r.ray.distanceToPoint(c);
      if (d < 0.75 * Math.max(1, it.scale / BASE) && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  _bindPointer() {
    let p = null;
    this.canvas.addEventListener('pointerdown', e => {
      if (this.launching) return;
      const it = this._hit(e); if (!it) return;
      e.stopPropagation(); p = { id: e.pointerId, it, x: e.clientX, y: e.clientY, swapped: false };
      this.pressed = it; this.onTick?.('lift');
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.it.drag = { x: dx, y: dy };
      if (!p.swapped && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { p.swapped = true; this.swap(); this.onTick?.('swap'); }
    });
    const up = e => {
      if (!p || e.pointerId !== p.id) return;
      const dy = e.clientY - p.y, dx = e.clientX - p.x, it = p.it; it.drag = null; p = null; this.pressed = null;
      if (dy < -50 || (Math.hypot(dx, dy) < 12)) this.choose?.(it.kind);   // dragged up, or a tap: chosen
    };
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', e => { if (p) { p.it.drag = null; p = null; this.pressed = null; } });
  }
  swap() { this.order.reverse(); this._swapT = 0; }

  // --- launches ----------------------------------------------------------------------------------------
  /** Play a launch ('plane' | 'bottle'), then call done. */
  launch(kind, done) {
    if (this.reduce) { done(); return; }
    this.launching = { kind, t: 0, done, x0: this.items[kind].g.position.clone() };
  }
  /** Back to the choice (e.g. the camera swiped away): the note rolls back into the bottle. */
  returnFrom(kind) { this.launching = null; this._ret = { kind, t: 0 }; this.active = null; }

  // --- every frame ------------------------------------------------------------------------------------
  start() { if (this._raf) return; let last = performance.now(); const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.update(dt); this._raf = requestAnimationFrame(loop); }; this._raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this._raf); this._raf = 0; }

  _spawn(kind, pos, vel, life, size, color) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.copy(pos); m.renderOrder = 8; this.scene.add(m); this.fx.push({ m, vel, life, age: 0, kind });
  }

  update(dt) {
    const sp = this.reduce ? 0 : this.saver ? 0.55 : 1;
    this.t += dt * sp; const t = this.t;
    if (this._swapT != null) { this._swapT = Math.min(1, this._swapT + dt * 3); if (this._swapT >= 1) this._swapT = null; }
    const P = this.items.plane, B = this.items.bottle;
    for (const it of [P, B]) {
      const slot = this.order.indexOf(it.kind) === 0 ? this.home.plane : this.home.bottle;
      const pressed = this.pressed === it, other = (this.pressed && this.pressed !== it) || (this.launching && this.launching.kind !== it.kind);
      it.lift = lerp(it.lift, pressed ? 1 : 0, Math.min(1, dt * 10)); it.dim = lerp(it.dim, other ? 1 : 0, Math.min(1, dt * 10));
      const passBehind = this._swapT != null && this.order.indexOf(it.kind) === 1 ? Math.sin(this._swapT * Math.PI) * 0.9 : 0;   // the one moving right passes behind
      it.x = lerp(it.x, slot.x + (it.drag ? it.drag.x * 0.004 : 0), Math.min(1, dt * 8)); it.z = lerp(it.z, slot.z - passBehind + it.lift * 0.6, Math.min(1, dt * 8));
      if (!(this.launching && this.launching.kind === it.kind)) it.scale = lerp(it.scale, this.launching ? 0.001 : BASE + it.lift * 0.2 - it.dim * 0.08, Math.min(1, dt * (this.launching ? 5 : 10)));   // the other one sinks away during a launch
    }
    // the plane glides on the air: rising and dipping, banking in a gust, wing tips flexing
    if (!this.launching || this.launching.kind !== 'plane') {
      const h = 0.9 + Math.sin(t * 0.9) * 0.12 + P.lift * 0.35 - P.dim * 0.25 + (P.drag ? -P.drag.y * 0.003 : 0);
      P.g.position.set(P.x, -1.55, P.z); P.body.position.y = h;
      P.body.rotation.set(Math.sin(t * 0.7) * 0.06, 0.35 + Math.sin(t * 0.33) * 0.15, Math.sin(t * 0.55) * 0.18 + Math.max(0, Math.sin(t * 0.4) - 0.92) * 3);
      planeShape(P.geo, 0, Math.sin(t * 3.1) * 0.04 * sp);
      P.g.scale.setScalar(P.scale);
      P.shadow.position.set(0.1, 0.01, 0.1); const ss = 0.7 + h * 0.5; P.shadow.scale.set(ss, ss, ss); P.shadow.material.opacity = 0.9 - h * 0.45;
      this.planeMat.opacity = 1 - P.dim * 0.45 - (this.active ? 0 : 0.12);
      if (sp && Math.random() < dt * 0.6) this._spawn('trail', P.body.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.15, -0.05, 0.25)), new THREE.Vector3(-0.3, 0, 0.3), 1.4, 0.025, 0xffffff);
    }
    // the bottle bobs and rolls; the cork wiggles now and then; a bubble rises
    if (!this.launching || this.launching.kind !== 'bottle') {
      B.g.position.set(B.x, -1.55 + Math.sin(t * 1.3) * 0.04 + B.lift * 0.3 - B.dim * 0.12 + (B.drag ? -B.drag.y * 0.003 : 0), B.z);
      B.body.rotation.set(0.2 + Math.sin(t * 0.9) * 0.08, 0.3, Math.PI / 2 - 0.25 + Math.sin(t * 0.8) * 0.2 - B.lift * 0.3);   // lying on the water, rolling
      B.cork.rotation.y = Math.max(0, Math.sin(t * 1.7) - 0.9) * 4;
      B.g.scale.setScalar(B.scale);
      B.foam.scale.set(1.5 + Math.sin(t * 2) * 0.05, 1, 1); B.foam.material.opacity = 0.75 - B.lift * 0.6;
      this.glassMat.opacity = this.saver ? 0.42 - B.dim * 0.15 : 1 - B.dim * 0.3;
      if (sp && Math.random() < dt * 0.5) this._spawn('bubble', B.g.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.2, 0.2)), new THREE.Vector3(0, 0.6, 0), 1.1, 0.03, 0xe8fbff);
    }
    if (this.launching) this._launchStep(dt);
    this.onFrame?.();
    if (this._ret) { this._ret.t += dt; const k = smooth(this._ret.t / 0.5); B.note.position.y = lerp(0.9, 0, k); B.note.scale.setScalar(lerp(0.4, 1, k)); B.cork.position.y = lerp(1.3, 0.66, k); B.cork.material.opacity = 1; if (k >= 1) this._ret = null; }
    // particles
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.age += dt; f.m.position.addScaledVector(f.vel, dt); if (f.kind === 'drop') f.vel.y -= 6 * dt;
      f.m.material.opacity = 0.9 * (1 - f.age / f.life);
      if (f.age >= f.life) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); this.fx.splice(i, 1); }
    }
    this.renderer.render(this.scene, this.camera);
  }

  _launchStep(dt) {
    const L = this.launching; L.t += dt;
    if (L.kind === 'plane') {
      // tilts back, swoops in a curve to the middle, growing, and unfolds into the flat sheet
      const P = this.items.plane, k = Math.min(1, L.t / 0.95), e = smooth(k);
      const c = new THREE.Vector3(0, 0.6, 3.4), mid = new THREE.Vector3(L.x0.x * 0.3 + 0.8, 1.6, 1.5);
      const a = L.x0, q = 1 - e, pos = new THREE.Vector3().addScaledVector(a, q * q).addScaledVector(mid, 2 * q * e).addScaledVector(c, e * e);
      P.g.position.copy(pos); P.body.position.y = lerp(0.9, 0, e); P.shadow.material.opacity = 0.5 * (1 - e);
      P.body.rotation.set(lerp(0, -0.6, smooth(k * 2)) + lerp(0, 1.2, smooth((k - 0.45) / 0.55)), lerp(0.35, 0, e), Math.sin(k * Math.PI) * 0.5);
      P.g.scale.setScalar(lerp(P.scale, 1.9, e));
      planeShape(P.geo, smooth((k - 0.4) / 0.6), 0);                   // the creases flatten one after another
      this.planeMat.opacity = 1 - smooth((k - 0.85) / 0.15);
      if (k >= 1) { const d = L.done; this.launching = null; this.active = 'plane'; d(); }
    } else {
      // swings upright, the cork twists and pops (droplets), the note slides out and unrolls
      const B = this.items.bottle, k = Math.min(1, L.t / 1.15);
      const up = smooth(k / 0.3);
      B.g.position.set(lerp(L.x0.x, 0, up), lerp(L.x0.y, -0.9, up), lerp(L.x0.z, 1.5, up)); B.g.scale.setScalar(lerp(B.scale, 1.25, up));
      B.body.rotation.set(0, 0, lerp(Math.PI / 2 - 0.25, 0, up)); B.foam.material.opacity = 0.75 * (1 - up);
      const tw = smooth((k - 0.3) / 0.15), pop = smooth((k - 0.45) / 0.2);
      B.cork.rotation.y = tw * 4; B.cork.position.y = 0.66 + pop * 1.4; B.cork.material.transparent = true; B.cork.material.opacity = 1 - pop;
      if (k > 0.45 && !L.popped) { L.popped = true; const wp = B.cork.getWorldPosition(new THREE.Vector3()); for (let i = 0; i < 14; i++) { const a = Math.random() * TAU; this._spawn('drop', wp.clone(), new THREE.Vector3(Math.cos(a) * 1.4, 2 + Math.random() * 1.5, Math.sin(a) * 0.6), 0.8, 0.035, 0xdff6ff); } }
      const out = smooth((k - 0.55) / 0.3), grow = smooth((k - 0.8) / 0.2);
      B.note.position.y = lerp(0, 0.95, out); B.note.scale.set(lerp(1, 6, grow), lerp(1, 4.5, grow), lerp(1, 0.2, grow));
      if (k >= 1) { const d = L.done; this.launching = null; this.active = 'bottle'; d(); }
    }
  }

  dispose() { this.stop(); this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.canvas.remove(); }
}
