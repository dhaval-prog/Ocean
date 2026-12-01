import * as THREE from 'three';
import { PEOPLE } from './people.js';
import { faceBubble, emptyBubble, actionBubble, portrait } from './bubbleArt.js';

// Find people: a Golden Hour screen with a 3D cloud of soap bubbles, each
// holding a person. Drag sideways to turn the cloud, drag up (or pinch /
// scroll) to fly into it, tap a face to dive into that bubble and meet them.

const LABELS = ['MEET', 'SAY HI', 'NEARBY'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export class FindPeople {
  /** @param {{ onSayHi?: (person) => void, onOpenChange?: (open: boolean) => void }} o */
  constructor({ onSayHi, onOpenChange } = {}) {
    this.onSayHi = onSayHi;
    this.onOpenChange = onOpenChange;
    this.isOpen = false;
    this.built = false;

    const el = this.el = document.createElement('section');
    el.className = 'find-page';
    el.hidden = true;
    el.setAttribute('aria-label', 'Find people');
    el.innerHTML = `
      <div class="find-stage"></div>
      <button type="button" class="find-back" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <header class="find-head">
        <div class="find-kicker">Real people · real moments</div>
        <h1>Meet people,<br><i>no filters</i></h1>
        <p>Everyone here is just as they are. Drag through the bubbles and say hi.</p>
      </header>
      <div class="find-rim" aria-hidden="true"></div>
      <div class="find-actions">
        <button type="button" class="find-btn light" data-act="hi">Say hi</button>
        <button type="button" class="find-btn dark" data-act="nearby">Show me who's nearby</button>
      </div>
      <div class="find-fine">Drag to look around · tap a face to meet them</div>
      <div class="find-card" hidden role="dialog" aria-label="Person">
        <div class="find-card-pic"></div>
        <div class="find-card-name"></div>
        <div class="find-card-city"></div>
        <div class="find-card-row">
          <button type="button" class="find-btn dark" data-act="more">Keep looking</button>
          <button type="button" class="find-btn light" data-act="say">Say hi</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.stage = el.querySelector('.find-stage');
    this.head = el.querySelector('.find-head');
    this.actions = el.querySelector('.find-actions');
    this.fine = el.querySelector('.find-fine');
    this.rim = el.querySelector('.find-rim');
    this.card = el.querySelector('.find-card');

    el.querySelector('.find-back').addEventListener('click', () => this.close());
    el.querySelector('[data-act="hi"]').addEventListener('click', () => this.diveInto(this._nearestToCentre()));
    el.querySelector('[data-act="nearby"]').addEventListener('click', () => { this.flyTarget = 0.8; });
    el.querySelector('[data-act="more"]').addEventListener('click', () => this._leaveBubble());
    el.querySelector('[data-act="say"]').addEventListener('click', () => {
      const p = this.focused; this.close(); if (p) this.onSayHi?.(p);
    });
    // Esc closes (or leaves a bubble); handled before the rest of the app sees it
    window.addEventListener('keydown', e => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (this.dive) this._leaveBubble(); else this.close(); return; }
      if (!e.target.closest?.('input, textarea')) e.stopImmediatePropagation();   // keep arrow keys etc. away from the boat
    }, { capture: true });
    window.addEventListener('resize', () => this.isOpen && this._resize());
  }

  // ---------------------------------------------------------------- open / close
  open() {
    if (this.isOpen) return;
    if (!this.built) this._build();
    this.isOpen = true;
    this.el.hidden = false;
    requestAnimationFrame(() => this.el.classList.add('shown'));
    this.fly = 0.6; this.flyTarget = 0;          // swoop out of the cloud as it opens
    this.dive = null; this.focused = null; this.card.hidden = true; this.rim.classList.remove('on');
    this._resize();
    this._last = performance.now();
    this.renderer.setAnimationLoop(() => this._frame());
    this.onOpenChange?.(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('shown');
    this.renderer.setAnimationLoop(null);
    setTimeout(() => { if (!this.isOpen) this.el.hidden = true; }, 260);
    this.onOpenChange?.(false);
  }

  // ---------------------------------------------------------------- scene
  _build() {
    this.built = true;
    const isTouch = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 2 : 2));
    this.renderer.setClearColor(0x000000, 0);
    this.stage.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.02, 50);
    this.t = 0;
    this.cloud = new THREE.Group();
    this.scene.add(this.cloud);

    // bubbles in a loose ball, a bit taller than wide; ~1 in 5 is an empty bubble
    let seed = 21; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.items = [];
    const add = (art, person, size) => {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, rr = Math.cbrt(r());
      const pos = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th) * rr * 0.78, u * rr * 0.9, Math.sqrt(1 - u * u) * Math.sin(th) * rr * 0.78);
      const sharp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(art.sharp), transparent: true, depthWrite: false }));
      const soft = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(art.soft), transparent: true, depthWrite: false }));
      sharp.scale.setScalar(size); soft.scale.setScalar(size * 1.06);
      sharp.position.copy(pos); soft.position.copy(pos);
      this.cloud.add(soft, sharp);
      const it = { sharp, soft, base: pos, size, person, phase: r() * 6.28 };
      sharp.userData.item = it;
      this.items.push(it);
    };
    PEOPLE.forEach(p => add(faceBubble(p.face), p, 0.13 + r() * 0.12));
    for (let i = 0; i < 14; i++) add(emptyBubble(i), null, 0.05 + r() * 0.07);

    // the frosted action bubble stays in front of the cloud's centre
    this.actionCanvas = document.createElement('canvas'); this.actionCanvas.width = this.actionCanvas.height = 256;
    this.labelIndex = 0; actionBubble(this.actionCanvas, LABELS[0]);
    this.actionTex = tex(this.actionCanvas);
    this.action = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.actionTex, transparent: true, depthWrite: false }));
    this.action.scale.setScalar(0.32);
    this.action.renderOrder = 10;
    this.scene.add(this.action);
    this.nextLabel = 3.2;

    this.rot = 0; this.rotVel = 0; this.fly = 0; this.flyTarget = 0;
    this._bindInput();
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    // keep the whole cloud in view on narrow phones; it sits in the lower half
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // fit the cloud's width and keep its height to ~half the screen (between the title and the buttons)
    this.d0 = Math.max(3.4, 0.98 / (t * this.camera.aspect), 0.95 / (t * 0.5));
    this.camY0 = 0.1 * this.d0 * t;                // cloud a little below the middle, clear of the buttons
  }

  // ---------------------------------------------------------------- input
  _bindInput() {
    const dom = this.renderer.domElement, pts = new Map();
    let last = null, moved = 0, downAt = 0;
    const gest = () => { const p = [...pts.values()]; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, n: p.length }; };
    dom.addEventListener('pointerdown', e => {
      if (this.dive) return;
      dom.setPointerCapture?.(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      last = gest(); moved = 0; downAt = performance.now();
    });
    dom.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const gg = gest();
      if (last && gg.n === last.n) {
        const dx = gg.x - last.x, dy = gg.y - last.y; moved += Math.hypot(dx, dy);
        this.rotVel = dx * 0.006;  this.rot += dx * 0.006;                       // turn the cloud
        this.flyTarget = THREE.MathUtils.clamp(this.flyTarget - dy * 0.0028, 0, 1);  // drag up = fly in
        if (gg.n > 1 && last.d > 0) this.flyTarget = THREE.MathUtils.clamp(this.flyTarget + (gg.d - last.d) * 0.004, 0, 1);
      }
      last = gg;
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); last = pts.size ? gest() : null;
      if (!pts.size && moved < 8 && performance.now() - downAt < 450) this._tap(e);
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', e => { e.preventDefault(); if (!this.dive) this.flyTarget = THREE.MathUtils.clamp(this.flyTarget - e.deltaY * 0.0012, 0, 1); }, { passive: false });
  }

  _tap(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster(); ray.camera = this.camera;
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hits = ray.intersectObjects(this.items.filter(i => i.person && i.sharp.material.opacity > 0.3).map(i => i.sharp), false);
    if (hits.length) this.diveInto(hits[0].object.userData.item);
  }

  _nearestToCentre() {
    // the biggest face close to the middle of the screen
    let best = null, score = -1; const v = new THREE.Vector3();
    for (const it of this.items) {
      if (!it.person) continue;
      it.sharp.getWorldPosition(v); const d = v.distanceTo(this.camera.position); v.project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8) continue;
      const s = it.size / d - Math.hypot(v.x, v.y) * 0.05;
      if (s > score) { score = s; best = it; }
    }
    return best;
  }

  // ---------------------------------------------------------------- dive into a bubble
  diveInto(item) {
    if (!item || this.dive) return;
    const target = item.sharp.getWorldPosition(new THREE.Vector3());
    const from = this.camera.position.clone();
    const dir = from.clone().sub(target).normalize();
    this.dive = { item, from, to: target.clone().addScaledVector(dir, item.size * 0.55), look: target, t: 0, back: false };
    this.focused = item.person;
    this.rotVel = 0;
  }

  _leaveBubble() {
    if (!this.dive) return;
    this.card.hidden = true; this.rim.classList.remove('on');
    this.dive.back = true; this.dive.t = 0;
  }

  _showCard(p) {
    this.card.querySelector('.find-card-pic').replaceChildren(portrait(p.face, 192));
    this.card.querySelector('.find-card-name').textContent = p.name;
    this.card.querySelector('.find-card-city').textContent = p.city;
    this.card.querySelector('[data-act="say"]').textContent = `Say hi to ${p.name}`;
    this.card.hidden = false;
  }

  // ---------------------------------------------------------------- frame
  _frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    const t = (this.t += dt);
    const cam = this.camera;

    // cloud: slow drift + drag spin with inertia; bubbles bob gently
    if (!this.dive) { this.rot += 0.08 * dt + this.rotVel; this.rotVel *= Math.exp(-dt * 3.5); }
    this.cloud.rotation.y = this.rot;
    for (const it of this.items) {
      const b = it.base, ph = it.phase;
      it.sharp.position.set(b.x + Math.sin(t * 0.6 + ph) * 0.02, b.y + Math.sin(t * 0.8 + ph * 1.3) * 0.03, b.z + Math.cos(t * 0.5 + ph) * 0.02);
      it.soft.position.copy(it.sharp.position);
    }

    // camera: fly along the axis into (and through) the cloud
    this.fly += (this.flyTarget - this.fly) * Math.min(1, dt * 5);
    const k = ease(Math.min(1, this.fly));
    const restPos = new THREE.Vector3(0, THREE.MathUtils.lerp(this.camY0, 0, k), THREE.MathUtils.lerp(this.d0, -0.4, this.fly));
    if (this.dive) {
      const D = this.dive;
      D.t = Math.min(1, D.t + dt / (D.back ? 0.7 : 0.9));
      const e2 = ease(D.t);
      if (!D.back) {
        cam.position.lerpVectors(D.from, D.to, e2); cam.lookAt(D.look);
        if (D.t > 0.55 && !this.rim.classList.contains('on')) this.rim.classList.add('on');
        if (D.t >= 1 && this.card.hidden && !D.shown) { D.shown = true; this._showCard(D.item.person); }
      } else {
        cam.position.lerpVectors(D.to, restPos, e2);
        const look = D.look.clone().lerp(restPos.clone().add(new THREE.Vector3(0, 0, -1)), e2); cam.lookAt(look);
        if (D.t >= 1) { this.dive = null; this.focused = null; }
      }
    } else {
      cam.position.copy(restPos);
      cam.lookAt(restPos.x, restPos.y, restPos.z - 1);
    }

    // depth of field: crossfade sharp → blurred away from the focus distance
    const focus = this.dive ? this.dive.look.distanceTo(cam.position) : THREE.MathUtils.lerp(this.d0, 0.9, Math.min(1, this.fly * 1.4));
    const sharpness = this.dive ? 2.2 : THREE.MathUtils.lerp(0.45, 1.6, this.fly);
    const w = new THREE.Vector3();
    for (const it of this.items) {
      it.sharp.getWorldPosition(w);
      const d = w.distanceTo(cam.position);
      const blur = THREE.MathUtils.clamp(Math.abs(d - focus) * sharpness - 0.15, 0, 1);
      const near = THREE.MathUtils.smoothstep(d, it.size * 0.6, it.size * 2.2);     // fade bubbles we pass through
      const behind = w.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) > 0 ? 1 : 0;
      // while diving, others dim; the bubble you're entering fades as its rim takes over the screen
      const focusFade = !this.dive ? 1 : it !== this.dive.item ? 0.5 : (this.dive.back ? ease(this.dive.t) : 1 - THREE.MathUtils.smoothstep(this.dive.t, 0.5, 0.9));
      it.sharp.material.opacity = (1 - blur) * near * behind * focusFade;
      it.soft.material.opacity = blur * near * behind * focusFade;
    }

    // action bubble: in front of the cloud centre, word changes every few seconds
    this.action.position.set(0.04, -0.02, 0.62);
    const ad = this.action.position.distanceTo(cam.position);
    this.action.material.opacity = THREE.MathUtils.smoothstep(ad, 0.35, 1.1) * (1 - THREE.MathUtils.smoothstep(this.fly, 0.1, 0.35)) * (this.dive ? 0 : 1);
    if ((this.nextLabel -= dt) <= 0) {
      this.nextLabel = 3.2; this.labelIndex = (this.labelIndex + 1) % LABELS.length;
      actionBubble(this.actionCanvas, LABELS[this.labelIndex]); this.actionTex.needsUpdate = true; this.pulse = 0;
    }
    this.pulse = (this.pulse ?? 1) + dt * 3;
    const pz = this.pulse < 1 ? 1 + Math.sin(this.pulse * Math.PI) * 0.12 : 1;
    this.action.scale.setScalar(0.32 * pz);

    // the title and buttons go soft as you fly in, like a lens focusing past them
    const soft = Math.min(1, this.fly * 1.3 + (this.dive ? 1 : 0));
    const f = `blur(${(soft * 8).toFixed(1)}px)`;
    this.head.style.filter = f; this.head.style.opacity = 1 - soft * 0.5;
    this.actions.style.filter = f; this.actions.style.opacity = 1 - soft * 0.6;
    this.actions.style.pointerEvents = soft > 0.5 ? 'none' : '';
    this.fine.style.opacity = 0.65 * (1 - soft);

    this.renderer.render(this.scene, cam);
  }
}
