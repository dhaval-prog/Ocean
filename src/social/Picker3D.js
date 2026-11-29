// The compose choice as two cartoon objects floating over the (still, blurred) sea: a folded paper
// plane hovering on the air and a message-in-a-bottle tumbling about. Its own small three.js scene
// (the main scene doesn't draw while compose is open). Toon shading with ink outlines, like the boat.
//   - plane: folded paper, wing tips flexing, banking in a gust, a faint dotted trail now and then
//   - bottle: cartoon glass with a rolled note tied with string and a crooked cork; it rolls and turns
//     about at random (faster while you hold it), now and then a bubble pops out
//   - light follows the time of day
// Layout: a carousel on one straight line, like the friends row — slide it sideways (it snaps to an
// item, which comes forward a little; more kinds can be added to the list later). Press one → it
// lifts toward you; tap (or drag up) to choose. Choosing goes straight on (no launch).
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const BASE = 0.6;                                                    // resting size (they're 'inactive' until pressed)
const INK = 0x1d2f6b;                                                // outline colour (the app's navy)
const lerp = (a, b, k) => a + (b - a) * k;

/** Three hard steps of light: the cartoon look. */
function toonRamp() {
  const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
/** The paper plane's sheet: a grid folded into a dart, with wing-tip flex. */
const PH = 1.3, NX = 16, NY = 20;
function planeShape(geo, flex) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), x = (u - 0.5) * 2, s = Math.abs(x), sg = Math.sign(x) || 1, t = v;   // t: 0 tail … 1 nose
    let fx, fz; const fy = (v - 0.5) * PH * 0.95, hw = 0.48 * (1 - t) + 0.02;
    if (s < 0.22) { fx = sg * 0.012; fz = -(0.22 - s) / 0.22 * 0.26 * (1 - t * 0.75); }
    else { const w = (s - 0.22) / 0.78; fx = sg * (0.012 + w * hw); fz = 0.05 * w + (w > 0.7 ? flex * (w - 0.7) / 0.3 : 0); }
    pos.setXYZ(i, fx, fy, fz);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
}

export class Picker3D {
  /** container: where its canvas goes (full screen); opts: { saver, reduce, onTick(kind) } */
  constructor(container, { saver = false, reduce = false, onTick } = {}) {
    this.saver = saver; this.reduce = reduce; this.onTick = onTick;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement; this.canvas.className = 'cp-3d';
    container.prepend(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(0, 2.2, 9); this.camera.lookAt(0, -0.6, 0);
    this.ramp = toonRamp();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8fb4dc, 1.2);
    this.sun = new THREE.DirectionalLight(0xffffff, 2); this.sun.position.set(3, 5, 4);
    this.scene.add(this.hemi, this.sun);
    this.lines = [];                                                    // fat outline materials (need the screen size)
    this.items = { plane: this._makePlane(), bottle: this._makeBottle() };
    this.scene.add(this.items.plane.g, this.items.bottle.g);
    this.list = ['plane', 'bottle'];                                    // left to right along the line
    this.pos = (this.list.length - 1) / 2;                              // carousel position (in items); starts between them: none chosen yet
    this.aim = this.pos; this.vel = 0;
    this.fx = [];
    this._resize(); this._onResize = () => this._resize(); addEventListener('resize', this._onResize);
    this.t = 0; this.pressed = null;
    this._bindPointer();
  }

  // --- the objects ---------------------------------------------------------------------------
  _makePlane() {
    const g = new THREE.Group(), body = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1, 1, NX, NY);
    planeShape(geo, 0);
    this.planeMat = new THREE.MeshToonMaterial({ color: 0xfdfbf4, gradientMap: this.ramp, side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const mesh = new THREE.Mesh(geo, this.planeMat);
    // ink lines: round the edge of the sheet and down the keel
    const idx = (ix, iy) => iy * (NX + 1) + ix, edge = [], keel = [];
    for (let ix = 0; ix <= NX; ix++) edge.push(idx(ix, 0));
    for (let iy = 1; iy <= NY; iy++) edge.push(idx(NX, iy));
    for (let ix = NX - 1; ix >= 0; ix--) edge.push(idx(ix, NY));
    for (let iy = NY - 1; iy >= 0; iy--) edge.push(idx(0, iy));
    for (let iy = 0; iy <= NY; iy++) keel.push(idx(NX / 2, iy));
    const mkLine = (ids, w) => {
      const lm = new LineMaterial({ color: INK, linewidth: w, transparent: true });
      this.lines.push(lm); const l = new Line2(new LineGeometry(), lm); l.userData.ids = ids; this._fillLine(l, geo); return l;
    };
    const lines = [mkLine(edge, 2.6), mkLine(keel, 1.8)];
    const sheet = new THREE.Group(); sheet.rotation.x = -Math.PI / 2 + 0.35;   // nose away, tipped toward you
    sheet.add(mesh, ...lines); body.add(sheet);
    // a letter draft tucked under the wing
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), new THREE.MeshToonMaterial({ color: 0xffe9b8, gradientMap: this.ramp, side: THREE.DoubleSide }));
    note.position.set(0.22, -0.05, 0.1); note.rotation.set(-1.1, 0.2, 0.3); note.visible = false; body.add(note);
    g.add(body);
    return { g, body, geo, lines, note, kind: 'plane', lift: 0, dim: 0, scale: BASE, x: 0, z: 0 };
  }
  _fillLine(l, geo) {
    const p = geo.attributes.position, a = [];
    for (const i of l.userData.ids) a.push(p.getX(i), p.getY(i), p.getZ(i) + 0.002);
    l.geometry.setPositions(a);
  }

  _makeBottle() {
    const g = new THREE.Group(), body = new THREE.Group();
    // chubby cartoon proportions: a round belly and a short neck
    const prof = [[0, -0.6], [0.3, -0.58], [0.34, -0.46], [0.34, 0.16], [0.3, 0.3], [0.15, 0.42], [0.12, 0.56], [0.145, 0.6], [0.12, 0.64]].map(([x, y]) => new THREE.Vector2(x, y));
    const glassGeo = new THREE.LatheGeometry(prof, 36);
    this.glassMat = new THREE.MeshToonMaterial({ color: 0x9fe6d6, gradientMap: this.ramp, transparent: true, opacity: 0.55, depthWrite: false });
    const glass = new THREE.Mesh(glassGeo, this.glassMat); glass.renderOrder = 3;
    const glassInk = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); glassInk.scale.setScalar(1.06);
    // a shine stripe down the glass
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.62), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    shine.position.set(-0.17, -0.1, 0.29); shine.rotation.y = -0.5; shine.renderOrder = 4;
    // the rolled note, tied with string
    this.noteMat = new THREE.MeshToonMaterial({ color: 0xfff1cf, gradientMap: this.ramp });
    const note = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 18), this.noteMat); note.position.y = -0.12;
    const string = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 6, 20), new THREE.MeshToonMaterial({ color: 0xd04f3a, gradientMap: this.ramp }));
    string.rotation.x = Math.PI / 2; string.position.y = -0.12;
    const noteG = new THREE.Group(); noteG.add(note, string);
    // the cork: chunky, pushed in a little crooked, with an ink edge
    const corkGeo = new THREE.CylinderGeometry(0.13, 0.11, 0.2, 16);
    const cork = new THREE.Mesh(corkGeo, new THREE.MeshToonMaterial({ color: 0xc28447, gradientMap: this.ramp }));
    const corkInk = new THREE.Mesh(corkGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); corkInk.scale.setScalar(1.14);
    const corkG = new THREE.Group(); corkG.add(cork, corkInk); corkG.position.set(0.006, 0.7, 0); corkG.rotation.z = 0.1;
    body.add(glassInk, noteG, glass, shine, corkG);
    g.add(body);
    return { g, body, note: noteG, cork: corkG, kind: 'bottle', lift: 0, dim: 0, scale: BASE, x: 0, z: 0,
      rot: new THREE.Euler(0.2, 0.3, Math.PI / 2 - 0.25), aim: new THREE.Euler(0.2, 0.3, Math.PI / 2 - 0.25), next: 0 };
  }

  // --- set-up from outside -----------------------------------------------------------------
  /** Light colour and strength for the time of day (0 night … 1 day). */
  setLight(color, light) {
    this.sun.color.set(color); this.sun.intensity = 0.8 + 1.4 * light; this.hemi.intensity = 0.7 + 0.6 * light;
  }
  /** Drafts show on the objects: a note under the wing; the photo instead of the note in the bottle. */
  setDrafts({ letter = false, photo = null } = {}) {
    this.items.plane.note.visible = letter;
    if (photo) new THREE.TextureLoader().load(photo, t => { t.colorSpace = THREE.SRGBColorSpace; this.noteMat.map = t; this.noteMat.color.set(0xffffff); this.noteMat.needsUpdate = true; });
    else if (this.noteMat.map) { this.noteMat.map = null; this.noteMat.color.set(0xfff1cf); this.noteMat.needsUpdate = true; }
  }
  setSaver(on) { if (on !== this.saver) { this.saver = on; this._resize(); } }

  _resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1) * (this.saver ? 0.7 : 1);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    for (const m of this.lines) m.resolution.set(w, h);
    // the line: 72% down the screen; neighbours ~40% of the width apart
    const ndcY = 1 - 2 * 0.72, a = this._worldAt(0, ndcY), b = this._worldAt(0.8, ndcY);
    this.line = a; this.gap = Math.min(b.x - a.x, 2.4);
    this.pxPerItem = innerWidth * 0.4;
  }
  /** A point on the plane y = -1.55 under a screen point (NDC). */
  _worldAt(nx, ny) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const p = new THREE.Vector3(); r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.55), p); return p;
  }
  /** Screen point (CSS px) just under an object (for its hidden button). */
  labelAt(kind) {
    const it = this.items[kind], v = it.g.position.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight + 40 };
  }

  // --- pointer: press to lift, tap / drag up to choose, drag sideways to swap --------------------------
  _hit(e) {
    const r = new THREE.Raycaster(), n = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    r.setFromCamera(n, this.camera);
    let best = null, bd = 1e9;
    for (const it of Object.values(this.items)) {                       // a generous sphere round each
      const d = r.ray.distanceToPoint(it.g.position);
      if (d < 0.75 * Math.max(1, it.scale / BASE) && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  /** Screen y (CSS px) of the carousel line. */
  lineY() { const v = this.line.clone().project(this.camera); return (1 - v.y) / 2 * innerHeight; }
  _bindPointer() {
    let p = null;
    this.canvas.addEventListener('pointerdown', e => {
      const it = this._hit(e);
      if (!it && Math.abs(e.clientY - this.lineY()) > 90) return;      // above / below the line: not ours (the compose screen takes it)
      e.stopPropagation(); p = { id: e.pointerId, it, x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), slide: false, pos0: this.pos };
      this.vel = 0; this.dragging = true;
      if (it) { this.pressed = it; it.next = 0; this.onTick?.('lift'); }
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (!p.slide && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { p.slide = true; this.pressed = null; }
      if (p.slide) {                                                     // slide the carousel (a little give past the ends)
        const now = performance.now(), n = this.list.length - 1;
        let v = p.pos0 - dx / this.pxPerItem;
        if (v < 0) v *= 0.35; else if (v > n) v = n + (v - n) * 0.35;
        this.vel = -(e.clientX - p.lx) / this.pxPerItem / Math.max(0.008, (now - p.lt) / 1000); p.lx = e.clientX; p.lt = now;
        this.pos = this.aim = v;
      } else if (p.it) p.it.drag = { x: 0, y: dy };
    });
    const up = e => {
      if (!p || e.pointerId !== p.id) return;
      const dy = e.clientY - p.y, dx = e.clientX - p.x, it = p.it, slide = p.slide;
      if (it) it.drag = null; p = null; this.pressed = null; this.dragging = false;
      if (slide) {                                                       // flick: carry on a bit, then snap to an item
        const n = this.list.length - 1, to = Math.round(Math.max(0, Math.min(n, this.pos + this.vel * 0.18)));
        if (to !== Math.round(this.aim) || Math.abs(this.pos - to) > 0.05) this.onTick?.('snap');
        this.aim = to; return;
      }
      if (it && (dy < -50 || Math.hypot(dx, dy) < 14)) this.choose?.(it.kind);   // a tap, or dragged up: chosen
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', () => { if (p) { if (p.it) p.it.drag = null; p = null; this.pressed = null; this.dragging = false; this.aim = Math.round(Math.max(0, Math.min(this.list.length - 1, this.pos))); } });
  }
  /** Back to the start (between the items, none chosen). */
  reset() { this.pos = this.aim = (this.list.length - 1) / 2; this.vel = 0; }

  // --- every frame ------------------------------------------------------------------------------------
  start() { if (this._raf) return; let last = performance.now(); const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.update(dt); this._raf = requestAnimationFrame(loop); }; this._raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this._raf); this._raf = 0; }

  _spawn(pos, vel, life, size, color) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.copy(pos); m.renderOrder = 8; this.scene.add(m); this.fx.push({ m, vel, life, age: 0 });
  }

  update(dt) {
    const sp = this.reduce ? 0 : this.saver ? 0.55 : 1;
    this.t += dt * sp; const t = this.t;
    if (!this.dragging) this.pos = lerp(this.pos, this.aim, Math.min(1, dt * 9));
    const P = this.items.plane, B = this.items.bottle;
    this.list.forEach((k, i) => {
      const it = this.items[k], d = i - this.pos, near = Math.max(0, 1 - Math.abs(d));   // near: 1 at the centre
      const pressed = this.pressed === it, other = this.pressed && this.pressed !== it;
      it.lift = lerp(it.lift, pressed ? 1 : 0, Math.min(1, dt * 10)); it.dim = lerp(it.dim, other ? 1 : 0, Math.min(1, dt * 10));
      it.x = d * this.gap; it.z = this.line.z + it.lift * 0.6;
      it.scale = lerp(it.scale, (BASE + near * 0.14) * (1 + it.lift * 0.3) - it.dim * 0.06, Math.min(1, dt * 10));
      it.fade = Math.max(0, 1 - Math.max(0, Math.abs(d) - 1.2) / 0.8);  // ones far off the screen fade out
    });
    const lineY = this.line.y;
    // the plane glides on the line: banking in a gust, wing tips flexing
    P.g.position.set(P.x, lineY + (P.drag ? -P.drag.y * 0.003 : 0), P.z); P.body.position.y = 0;
    P.body.rotation.set(Math.sin(t * 0.7) * 0.06, 0.35 + Math.sin(t * 0.33) * 0.15, Math.sin(t * 0.55) * 0.18 + Math.max(0, Math.sin(t * 0.4) - 0.92) * 3);
    if (sp) { planeShape(P.geo, Math.sin(t * 3.1) * 0.04); for (const l of P.lines) this._fillLine(l, P.geo); }
    P.g.scale.setScalar(P.scale);
    const pOp = (1 - P.dim * 0.45) * P.fade; this.planeMat.opacity = pOp; for (const l of P.lines) l.material.opacity = pOp;
    if (sp && Math.random() < dt * 0.6) this._spawn(P.body.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.15, -0.05, 0.25)), new THREE.Vector3(-0.3, 0, 0.3), 1.4, 0.025, 0xffffff);
    // the bottle tumbles about at random: a new way up every couple of seconds (quicker while held)
    if (sp) {
      B.next -= dt * (this.pressed === B ? 3 : 1);
      if (B.next <= 0) {
        B.next = 1.4 + Math.random() * 1.6;
        B.aim.set((Math.random() - 0.5) * 0.7, 0.3 + (Math.random() - 0.5) * 1.0, Math.PI / 2 + (Math.random() - 0.5) * 1.9);   // always side-on enough to read as a bottle
        if (this.pressed === B) this.onTick?.('roll');
      }
      const k = Math.min(1, dt * (this.pressed === B ? 5 : 2));
      B.rot.set(lerp(B.rot.x, B.aim.x, k), lerp(B.rot.y, B.aim.y, k), lerp(B.rot.z, B.aim.z, k));
    }
    B.g.position.set(B.x, lineY + (B.drag ? -B.drag.y * 0.003 : 0), B.z);
    B.body.rotation.copy(B.rot);
    B.cork.rotation.y = Math.max(0, Math.sin(t * 1.7) - 0.9) * 4;
    B.g.scale.setScalar(B.scale);
    this.glassMat.opacity = (0.55 - B.dim * 0.2) * B.fade; B.g.visible = B.fade > 0.01; P.g.visible = P.fade > 0.01;
    if (sp && Math.random() < dt * 0.5) this._spawn(B.g.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, 0.2)), new THREE.Vector3(0, 0.6, 0), 1.1, 0.03, 0xe8fbff);
    this.onFrame?.();
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.age += dt; f.m.position.addScaledVector(f.vel, dt);
      f.m.material.opacity = 0.9 * (1 - f.age / f.life);
      if (f.age >= f.life) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); this.fx.splice(i, 1); }
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() { this.stop(); removeEventListener('resize', this._onResize); this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.canvas.remove(); }
}
