// The helm: a wooden ship's wheel rising from the bottom of the screen (only its top half
// shows) and a brass throttle lever beside it.
//
//   Drag the wheel to turn (the further round, the harder the boat turns), flick it to spin
//   it; let go and it springs back to the middle with a little wobble. A spoke passing the
//   top gives a soft tick (sound + a light buzz where the phone allows). A quick tap on the
//   wheel calls onTap (the app switches to the chase camera).
//   The throttle is a single lever: push it forward to go ahead (further = faster), pull it
//   back to go astern; it clicks into neutral in the middle.
//
//   const helm = new Helm(root, { onTap, onTick, onUse });
//   helm.update(dt)          // every frame: spring / spin
//   helm.turn                // −1 (hard right) … 1 (hard left), like boat.input.turn
//   helm.throttle            // −1 (full astern) … 0 (neutral) … 1 (full ahead)
//   helm.stop()              // lever back to neutral (tap-to-sail takes over)
//   helm.setHidden(bool), helm.setChase(bool)

const MAX = 150;                  // degrees the wheel turns each way
const LEVER = 38;                 // degrees the throttle lever tilts each way

function wheelSVG() {
  const R = 100, rimIn = 80, spokes = 8, parts = [];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * 360;
    parts.push(`<g transform="rotate(${a})">
      <path d="M-4.5 -24 L-3.6 -${R - 4} L3.6 -${R - 4} L4.5 -24 Z" class="w-spoke"/>
      <path d="M-3.4 -${R + 6} C-7.5 -${R + 12} -7.5 -${R + 20} -4 -${R + 25} C-8 -${R + 31} -6 -${R + 38} 0 -${R + 39} C6 -${R + 38} 8 -${R + 31} 4 -${R + 25} C7.5 -${R + 20} 7.5 -${R + 12} 3.4 -${R + 6} Z" class="w-handle"/>
      <path d="M-1.4 -${R + 9} C-3.4 -${R + 15} -3.2 -${R + 21} -1.2 -${R + 25} C-3.6 -${R + 30} -2.4 -${R + 35} 0 -${R + 36}" class="w-shine"/>
    </g>`);
  }
  return `<svg class="helm-wheel" viewBox="-150 -150 300 300" aria-hidden="true">
    <defs>
      <linearGradient id="hw-rim" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#eef1f4"/><stop offset="1" stop-color="#c9d0d8"/></linearGradient>
      <linearGradient id="hw-spoke" x1="-1" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d6dce3"/><stop offset="0.45" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd6de"/></linearGradient>
      <radialGradient id="hw-handle" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#eef1f5"/><stop offset="1" stop-color="#bfc7d1"/></radialGradient>
      <radialGradient id="hw-hub" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#e5e9ee"/><stop offset="1" stop-color="#b8c1cc"/></radialGradient>
      <radialGradient id="hw-chrome" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#cfd8e2"/><stop offset="0.7" stop-color="#7d8a99"/><stop offset="1" stop-color="#4d5866"/></radialGradient>
    </defs>
    <g class="w-rot">
      ${parts.join('')}
      <circle r="${(R + rimIn) / 2}" class="w-rim-shadow"/>
      <circle r="${(R + rimIn) / 2}" class="w-rim"/>
      <circle r="${(R + rimIn) / 2 + 4}" class="w-rim-hi"/>
      <circle r="27" class="w-hub"/>
      <circle r="15" class="w-cap"/>
      <circle r="5" cx="-4" cy="-5" class="w-cap-hi"/>
    </g>
  </svg>`;
}

// a single throttle lever seen from the side: a chrome housing, a white arm on a pivot, a
// round knob; it tilts forward (ahead) and back (astern)
function leverSVG() {
  return `<svg class="helm-lever-svg" viewBox="-60 -110 120 130" aria-hidden="true">
    <defs>
      <linearGradient id="hl-box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5f7fa"/><stop offset="1" stop-color="#b9c2cc"/></linearGradient>
      <radialGradient id="hl-knob" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e9edf2"/><stop offset="1" stop-color="#aeb8c4"/></radialGradient>
    </defs>
    <path d="M-44 -8 A46 46 0 0 1 44 -8" class="l-arc"/>
    <text x="-44" y="-20" class="l-mark">−</text><text x="38" y="-20" class="l-mark">+</text>
    <g class="l-arm">
      <rect x="-5" y="-86" width="10" height="84" rx="5" class="l-shaft"/>
      <circle cy="-92" r="15" class="l-knob"/>
      <ellipse cx="-4" cy="-97" rx="5" ry="3.5" class="l-knob-hi"/>
    </g>
    <path d="M-34 -2 Q0 -18 34 -2 L38 16 H-38 Z" class="l-box"/>
    <circle r="5" cy="-2" class="l-pivot"/>
  </svg>`;
}

export class Helm {
  constructor(root, { onTap, onTick, onUse } = {}) {
    Object.assign(this, { onTap, onTick, onUse });
    this.angle = 0; this.vel = 0; this.held = false;
    const el = this.el = document.createElement('div');
    el.className = 'helm';
    el.innerHTML = `
      <div class="helm-glow" aria-hidden="true"></div>
      <div class="helm-wheel-wrap" role="slider" aria-label="Ship's wheel: drag to steer, tap for the helm view" aria-valuemin="-${MAX}" aria-valuemax="${MAX}" aria-valuenow="0" tabindex="0">${wheelSVG()}</div>
      <div class="helm-lever" role="slider" tabindex="0" aria-label="Throttle: push forward to go ahead, pull back to go astern" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">${leverSVG()}</div>`;
    root.appendChild(el);
    this.wrap = el.querySelector('.helm-wheel-wrap');
    this.rot = el.querySelector('.w-rot');
    this.lever = el.querySelector('.helm-lever'); this.arm = el.querySelector('.l-arm');
    this.thr = 0;
    this._bindWheel(); this._bindLever();
    this._render();
  }

  get turn() { return -this.angle / MAX; }
  get throttle() { return this.thr; }

  stop() { this.setThrottle(0, true); }
  setThrottle(v, quiet = false) {
    v = Math.max(-1, Math.min(1, v));
    if (Math.abs(v) < 0.12) v = 0;                               // the neutral detent
    const was = this.thr; this.thr = v;
    if (!quiet && (was === 0) !== (v === 0)) this.onTick?.('lever');   // a clunk going in / out of neutral
    if (!quiet && v !== was) this.onUse?.();
    this.arm.setAttribute('transform', `rotate(${(v * LEVER).toFixed(1)} 0 -2)`);
    this.lever.setAttribute('aria-valuenow', String(Math.round(v * 100)));
  }
  setHidden(h) { if (h !== this._hidden) { this._hidden = h; this.el.classList.toggle('hidden', h); } }
  setChase(on) { this.el.classList.toggle('chase', on); }

  _wheelCentre() {
    const r = this.wrap.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  _bindWheel() {
    const w = this.wrap; let last = null, start = null;
    const ang = e => { const c = this._wheelCentre(); return Math.atan2(e.clientY - c.y, e.clientX - c.x) * 180 / Math.PI; };
    w.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      w.setPointerCapture(e.pointerId);
      this.held = true; this.vel = 0;
      last = { a: ang(e), t: performance.now() }; start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      this.el.classList.add('held');
    });
    w.addEventListener('pointermove', e => {
      if (!this.held || !last) return;
      const a = ang(e), now = performance.now();
      let d = a - last.a; if (d > 180) d -= 360; if (d < -180) d += 360;
      start.moved = Math.max(start.moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
      if (start.moved > 6) {
        this._setAngle(this.angle + d);
        const dt = Math.max(1, now - last.t) / 1000;
        this.vel = this.vel * 0.5 + (d / dt) * 0.5;               // for the flick
        if (!this._used) { this._used = true; this.onUse?.(); }
      }
      last = { a, t: now };
    });
    const up = e => {
      if (!this.held) return;
      this.held = false; this._used = false; this.el.classList.remove('held');
      if (start && start.moved <= 6 && performance.now() - start.t < 350) { this.vel = 0; this.onTap?.(); }
      else this.vel = Math.max(-900, Math.min(900, this.vel));      // a flick keeps it spinning a moment
      last = start = null;
    };
    w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    w.addEventListener('keydown', e => {                            // keyboard: arrows nudge the wheel, Enter = helm view
      if (e.key === 'ArrowLeft') { this._setAngle(this.angle - 30); this.onUse?.(); }
      else if (e.key === 'ArrowRight') { this._setAngle(this.angle + 30); this.onUse?.(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onTap?.(); }
    });
  }
  _bindLever() {
    const lv = this.lever; let drag = null;
    // drag up / forward to go ahead, down / back to go astern
    lv.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); lv.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, x: e.clientX, v: this.thr }; lv.classList.add('held');
    });
    lv.addEventListener('pointermove', e => {
      if (!drag) return;
      const d = (drag.y - e.clientY) + (e.clientX - drag.x) * 0.6;
      this.setThrottle(drag.v + d / 70);
    });
    const end = () => { drag = null; lv.classList.remove('held'); };
    lv.addEventListener('pointerup', end); lv.addEventListener('pointercancel', end);
    lv.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); this.setThrottle(this.thr + 0.25); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); this.setThrottle(this.thr - 0.25); }
    });
  }

  _setAngle(a) {
    const before = this.angle;
    this.angle = Math.max(-MAX, Math.min(MAX, a));
    // a spoke passing the top: tick
    if (Math.floor((before + 22.5) / 45) !== Math.floor((this.angle + 22.5) / 45)) this.onTick?.('spoke');
  }

  update(dt) {
    if (!this.held) {
      if (Math.abs(this.vel) > 40) {                                 // spinning on from a flick, slowing
        this._setAngle(this.angle + this.vel * dt);
        this.vel *= Math.pow(0.04, dt);
        if (Math.abs(this.angle) >= MAX) this.vel = 0;
      } else {
        // spring back to the middle, slightly under-damped: a little wobble as it settles
        const acc = -this.angle * 38 - this.vel * 6.5;
        this.vel += acc * dt;
        if (Math.abs(this.angle) < 0.05 && Math.abs(this.vel) < 0.5) { this.angle = 0; this.vel = 0; }
        else this._setAngle(this.angle + this.vel * dt);
      }
    }
    this._render();
  }
  _render() {
    if (this._drawn === this.angle) return;
    this._drawn = this.angle;
    this.rot.setAttribute('transform', `rotate(${this.angle.toFixed(2)})`);
    this.wrap.setAttribute('aria-valuenow', String(Math.round(this.angle)));
  }
}
