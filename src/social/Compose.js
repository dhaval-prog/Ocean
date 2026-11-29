// Compose: what tapping the boat opens now (no sinking). The sea stills and blurs, the friends row
// comes in at the top, and a carousel just above the bottom buttons offers a paper plane or a message
// in a bottle — both resting (outlined, a little faded) until you tap one:
//   - paper plane → it unfolds into the letter (the letter screen)
//   - bottle     → the cork pops and the camera opens, like Snapchat: tap for a photo, hold for a short
//                  video (up to 10 s), flip / flash / pick from the gallery; then an optional caption on
//                  the photo, and "Roll into bottle" rolls it up, corks it and drops it into the sea
// The boat button (or a swipe down) closes it; the chat button opens the bubbles over it.
import { burst } from '../ui/burst.js';
import { Picker3D } from './Picker3D.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MAX_VIDEO = 10;

const PLANE = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M58 8L6 28l18 7z" fill="#fff" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M58 8L30 56l-6-21z" fill="#e8eefc" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 35l34-27" stroke="currentColor" stroke-width="2"/></svg>`;
const BOTTLE = `<svg viewBox="0 0 64 64" aria-hidden="true"><g class="cb-cork"><rect x="27" y="5" width="10" height="8" rx="2" fill="#b07a45" stroke="currentColor" stroke-width="2"/></g>
  <path d="M27 13h10v7l5 7v26a5 5 0 0 1-5 5H27a5 5 0 0 1-5-5V27l5-7z" fill="rgba(190,235,245,.55)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
  <rect x="27" y="30" width="10" height="18" rx="4" fill="#fff7e3" stroke="#c9a46a" stroke-width="1.4"/><path d="M26 23l2-2" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const IC = {
  boat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14.5h18l-2.6 4.5H5.6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M7 14.5V10h7v4.5M9.5 10V7.5h2.5V10M16.5 14.5V8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><path d="M2.5 21.5c2-.9 3.5-.9 5.5 0s3.5.9 5.5 0 3.5-.9 5.5 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5a7.5 7 0 0 1 15 0 7.5 7 0 0 1-10.6 6.4L4 19.5l1.4-3.7A6.8 6.8 0 0 1 4 11.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.6 11.5h.01M11.5 11.5h.01M14.4 11.5h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  flip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  retake: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4.5H9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export class Compose {
  /**
   * root: the app element; letter: the Letter (its friends row and recipient); onPlane(): open the letter;
   * onBottleSent({ id, name, photo, video, caption }); onChats(x, y): open the bubbles from a point;
   * onOpenChange(open).
   */
  constructor({ root, letter, onPlane, onBottleSent, onChats, onOpenChange, audio, saver, light }) {
    // audio: the Ambience (rustle / cork); saver(): battery saver on; light(): { color, light } for the time of day
    Object.assign(this, { letter, onPlane, onBottleSent, onChats, onOpenChange, audio, saver, light });
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.el = document.createElement('section');
    this.el.className = 'compose'; this.el.hidden = true;
    this.el.innerHTML = `
      <p class="cp-hint">Throw a paper plane or a message in a bottle</p>
      <div class="cp-who" aria-live="polite"><button type="button" class="cw-arr" data-who="-1" aria-label="Previous friend">‹</button><span class="cw-name"></span><button type="button" class="cw-arr" data-who="1" aria-label="Next friend">›</button></div>
      <div class="cp-carousel" role="listbox" aria-label="What to send">
        <button type="button" class="cp-item" data-kind="plane" role="option" aria-label="Paper plane"><span class="cp-ic plane">${PLANE}<i class="cp-trail"></i></span><b>Paper plane</b><i class="cp-dot" hidden></i></button>
        <button type="button" class="cp-item" data-kind="bottle" role="option" aria-label="Bottle"><span class="cp-ic bottle">${BOTTLE}<i class="cp-wave"></i></span><b>Bottle</b><i class="cp-dot" hidden></i></button>
      </div>
      <button type="button" class="cp-sq left" data-cp="boat" aria-label="Back to the boat">${IC.boat}</button>
      <button type="button" class="cp-sq right" data-cp="chats" aria-label="Chats">${IC.chat}</button>`;
    root.appendChild(this.el);
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) this.el.addEventListener(t, e => e.stopPropagation(), { passive: true });
    this.el.addEventListener('click', e => this._click(e));
    // a swipe down on the empty sea closes it
    // …and a flick left / right (under the friends row, above the plane and bottle) picks the next / previous friend
    let s0 = null;
    this.el.addEventListener('pointerdown', e => { s0 = !e.target.closest('button') || e.target.closest('.cp-who') ? { x: e.clientX, y: e.clientY } : null; });
    this.el.addEventListener('pointerup', e => {
      if (!s0) return;
      const dx = e.clientX - s0.x, dy = e.clientY - s0.y; s0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) this._flickFriend(dx < 0 ? 1 : -1);
      else if (dy > 80) this.close(true);
    });
    this._who = this.el.querySelector('.cp-who');
    this.cam = new BottleCam({ root, people: () => this.letter.recipients, onClose: () => this._afterCam(), onSend: (d, to) => this._sendBottle(d, to), reduce: this.reduce });
  }

  /** The two real objects (a small 3D scene of their own); the SVG carousel stays if WebGL can't start. */
  _ensurePicker() {
    if (this.picker !== undefined) return this.picker;
    try {
      this.picker = new Picker3D(this.el, { saver: !!this.saver?.(), reduce: this.reduce, onTick: k => { try { navigator.vibrate?.(k === 'swap' ? 6 : 4); } catch {} } });
      this.picker.choose = kind => this._choose(this.el.querySelector(`.cp-item[data-kind=${kind}]`));
      this.picker.onFrame = () => this._placeLabels();
      this.el.classList.add('three');
    } catch (err) { console.warn('3D picker unavailable', err); this.picker = null; }
    return this.picker;
  }
  /** Labels sit just under each object; the pressed one rises with a tiny wave under it. */
  /** The next / previous friend (a flick under the row): the row follows, the name swaps over. */
  _flickFriend(dir) {
    const L = this.letter, i = L.index + dir;
    if (i < 0 || i >= L.recipients.length) { this._who.classList.remove('bump'); void this._who.offsetWidth; this._who.classList.add('bump'); return; }
    L.select(i);
    try { navigator.vibrate?.(5); } catch {}
    this._who.dataset.dir = dir > 0 ? 'l' : 'r';
  }
  /** Keep the "to …" line in step with the row (it can also change by tapping a circle) and just under it. */
  _syncWho() {
    const r = this.letter.recipient, w = this._who; if (!r) return;
    if (w._id !== r.id) {
      w._id = r.id; const n = w.querySelector('.cw-name');
      n.textContent = r.id === 'me' ? 'to myself' : `to ${r.name}`;
      n.classList.remove('swap'); void n.offsetWidth; n.classList.add('swap');
      w.querySelector('[data-who="-1"]').disabled = this.letter.index <= 0;
      w.querySelector('[data-who="1"]').disabled = this.letter.index >= this.letter.recipients.length - 1;
    }
    const row = this.letter.row?.getBoundingClientRect();
    if (row && row.height) w.style.top = Math.round(row.bottom + 10) + 'px';
  }

  _placeLabels() {
    this._syncWho();
    const P = this.picker;
    for (const b of this.el.querySelectorAll('.cp-item')) {
      const k = b.dataset.kind, p = P.labelAt(k), it = P.items[k];
      const y = Math.min(innerHeight - 150, p.y + 6 - it.lift * 10);
      b.style.transform = `translate(${(p.x - 60).toFixed(1)}px, ${y.toFixed(1)}px)`;
      b.classList.toggle('lift', P.pressed === it); b.classList.toggle('dim', !!P.pressed && P.pressed !== it);
    }
  }
  _pickerOn() {
    const P = this._ensurePicker(); if (!P) return;
    P.setSaver(!!this.saver?.());
    const l = this.light?.(); if (l) P.setLight(l.color, l.light);
    P.setDrafts({ letter: this.letter.hasContent(), photo: this.cam.draft?.photo || null });
    P.reset(); P.canvas.hidden = false; P.start();
  }
  _pickerOff() { if (this.picker) { this.picker.stop(); } }

  get isOpen() { return !this.el.hidden || this.cam.isOpen; }

  open() {
    if (!this.el.hidden) return;
    this.el.hidden = false; this.el.classList.remove('leaving');
    this.el.querySelectorAll('.cp-item').forEach(b => b.classList.remove('active', 'go'));
    this.el.querySelector('[data-kind=plane] .cp-dot').hidden = !this.letter.hasContent();
    this.el.querySelector('[data-kind=bottle] .cp-dot').hidden = !this.cam.draft;
    this.letter.peekRow(true);
    document.body.classList.add('composing');
    this.onOpenChange?.(true);
    this._pickerOn();
    this._who._id = null; requestAnimationFrame(() => this._syncWho());
  }

  /** Close (back to the boat): the sea un-blurs. keepRow: the letter is taking over. */
  close(toBoat = true, keepRow = false) {
    if (this.el.hidden) return;
    const done = () => { this.el.hidden = true; this.el.classList.remove('leaving'); this._pickerOff(); };
    if (this.reduce) done(); else { this.el.classList.add('leaving'); setTimeout(done, 260); }
    if (!keepRow) this.letter.peekRow(false);
    document.body.classList.remove('composing');
    if (toBoat) this.onOpenChange?.(false);
  }

  _click(e) {
    const w = e.target.closest('[data-who]'); if (w) { this._flickFriend(+w.dataset.who); return; }
    const item = e.target.closest('.cp-item'), b = e.target.closest('[data-cp]');
    if (item) { this._choose(item); return; }
    if (!b) return;
    if (b.dataset.cp === 'boat') burst(b, () => this.close(true));
    else burst(b, () => { const r = b.getBoundingClientRect(); this.onChats?.(r.left + r.width / 2, r.top + r.height / 2); });
  }

  /** Choose one: straight on — the plane opens the letter, the bottle opens the camera. */
  _choose(item) {
    if (this._busy || !item) return;
    const kind = item.dataset.kind;
    try { navigator.vibrate?.(10); } catch {}
    if (kind === 'plane') { this.audio?.rustle?.(); this.close(false, true); this.onPlane?.(); }
    else { this.audio?.cork?.(); this.el.hidden = true; this._pickerOff(); this.cam.open(this.letter.recipient); }
  }

  /** Back from the camera (closed without sending): the choice again. */
  _afterCam() {
    this.el.hidden = true; this.open();
    this.el.querySelectorAll('.cp-item').forEach(b => b.classList.remove('active', 'go'));
    this.el.querySelector('[data-kind=bottle] .cp-dot').hidden = !this.cam.draft;
  }

  /** Sent: back to the choice (with a little toast). */
  _sendBottle(d, to) {
    this.onBottleSent?.({ to: to.map(r => ({ id: r.id, name: r.name })), ...d });
    this._afterCam();
  }
}

/** The bottle's camera: Snapchat-like — tap for a photo, hold for a short video. */
class BottleCam {
  constructor({ root, people, onClose, onSend, reduce }) {
    Object.assign(this, { people, onClose, onSend, reduce });
    this.facing = 'environment'; this.draft = null;
    this.el = document.createElement('section');
    this.el.className = 'bcam'; this.el.hidden = true;
    this.el.innerHTML = `
      <div class="bc-view"><video playsinline muted autoplay></video><div class="bc-glass" aria-hidden="true"></div><p class="bc-msg" hidden></p></div>
      <div class="bc-top"><button type="button" class="bc-btn" data-bc="close" aria-label="Close the camera">${IC.close}</button><span class="bc-to"></span>
        <button type="button" class="bc-btn" data-bc="flash" aria-label="Flash" hidden>${IC.flash}</button><button type="button" class="bc-btn" data-bc="flip" aria-label="Switch camera">${IC.flip}</button></div>
      <div class="bc-bottom"><button type="button" class="bc-btn" data-bc="gallery" aria-label="Pick from your photos">${IC.gallery}</button>
        <button type="button" class="bc-shutter" aria-label="Tap for a photo, hold for a video"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="trk"/><circle cx="50" cy="50" r="46" class="arc"/></svg><i></i></button>
        <span class="bc-spacer"></span></div>
      <div class="bc-review" hidden>
        <img class="bc-full" alt=""><video class="bc-full" playsinline loop muted></video>
        <input class="bc-cap" type="text" maxlength="80" placeholder="Add a caption" aria-label="Caption (optional)">
        <button type="button" class="bc-btn bc-rl" data-bc="retake" aria-label="Retake">${IC.retake}</button>
        <button type="button" class="bc-btn bc-rr" data-bc="discard" aria-label="Discard">${IC.close}</button>
        <div class="bc-pick" hidden>
          <p class="bp-title">Send to</p>
          <div class="bp-list" role="group" aria-label="Who gets the bottle"></div>
        </div>
        <button type="button" class="bc-sendic" data-bc="send" aria-label="Send">${IC.send}<b class="bp-count" hidden></b></button>
      </div>
      <input type="file" accept="image/*,video/*" hidden>`;
    root.appendChild(this.el);
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) this.el.addEventListener(t, e => e.stopPropagation(), { passive: true });
    this.video = this.el.querySelector('.bc-view video');
    // a swipe down on the viewfinder goes back to the choice
    let sy = null;
    this.el.addEventListener('pointerdown', e => { sy = e.target.closest('.bc-view, .bc-glass') || e.target === this.el ? e.clientY : null; }, true);
    this.el.addEventListener('pointerup', e => { if (sy != null && e.clientY - sy > 90 && this.el.querySelector('.bc-review').hidden) this.close(); sy = null; }, true);
    this.el.addEventListener('click', e => this._click(e));
    this.file = this.el.querySelector('input[type=file]');
    this.file.addEventListener('change', () => { const f = this.file.files?.[0]; this.file.value = ''; if (f) this._loadFile(f); });
    // the shutter: tap = photo, hold = video (a ring fills like water)
    const sh = this.el.querySelector('.bc-shutter');
    let downAt = 0, holdT = 0;
    sh.addEventListener('pointerdown', e => { e.preventDefault(); downAt = performance.now(); sh.classList.add('press'); holdT = setTimeout(() => this._startVideo(), 320); });
    const up = () => { if (!downAt) return; sh.classList.remove('press'); clearTimeout(holdT); if (this._rec) this._stopVideo(); else this._photo(); downAt = 0; };
    sh.addEventListener('pointerup', up); sh.addEventListener('pointercancel', up); sh.addEventListener('pointerleave', () => { if (!this._rec) { clearTimeout(holdT); sh.classList.remove('press'); downAt = 0; } });
  }

  get isOpen() { return !this.el.hidden; }

  async open(to) {
    this.to = to;
    this.el.querySelector('.bc-to').textContent = to?.id === 'me' ? 'to myself' : `to ${to?.name || ''}`;
    this.el.hidden = false; this.el.classList.remove('leaving'); this.el.classList.add('in');
    setTimeout(() => this.el.classList.remove('in'), 450);
    this._pick(false);
    if (this.draft) { this._review(this.draft); return; }
    this.el.querySelector('.bc-review').hidden = true;
    await this._startCamera();
  }

  close() {
    this._stopCamera();
    this.el.classList.add('leaving');
    setTimeout(() => { this.el.hidden = true; this.el.classList.remove('leaving'); }, this.reduce ? 0 : 240);
    this.onClose?.();
  }

  async _startCamera() {
    const msg = this.el.querySelector('.bc-msg');
    msg.hidden = true; this.el.classList.remove('nocam');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      this.video.srcObject = this.stream; await this.video.play().catch(() => {});
      const track = this.stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {};
      this.el.querySelector('[data-bc=flash]').hidden = !caps.torch;
      this.el.classList.toggle('mirror', this.facing === 'user');
    } catch {
      // no camera (or no permission): pick a photo instead — never a dead end
      this.el.classList.add('nocam');
      msg.innerHTML = `No camera here — <button type="button" data-bc="gallery">pick a photo or video</button>`; msg.hidden = false;
    }
  }
  _stopCamera() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this._torch = false; }

  _click(e) {
    const b = e.target.closest('[data-bc]'); if (!b) return;
    const a = b.dataset.bc;
    if (a === 'close') this.close();
    else if (a === 'flip') { this.facing = this.facing === 'user' ? 'environment' : 'user'; this._stopCamera(); this._startCamera(); }
    else if (a === 'flash') { const t = this.stream?.getVideoTracks()[0]; this._torch = !this._torch; t?.applyConstraints({ advanced: [{ torch: this._torch }] }).catch(() => {}); b.classList.toggle('on', this._torch); }
    else if (a === 'gallery') this.file.click();
    else if (a === 'retake' && this._picking) this._pick(false);
    else if (a === 'retake') { this.draft = null; this.el.querySelector('.bc-review').hidden = true; this._startCamera(); }
    else if (a === 'person') this._toggle(b);
    else if (a === 'discard') { this._pick(false); this.draft = null; this.el.querySelector('.bc-review').hidden = true; this.close(); }
    else if (a === 'send') { if (this._picking) this._send(); else this._pick(true); }
  }

  /** Tap: a photo (square-ish, kept small so it can travel). */
  _photo() {
    const v = this.video; if (!v.videoWidth) return;
    const S = Math.min(v.videoWidth, v.videoHeight), max = 900, k = Math.min(1, max / S);
    const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    const g = c.getContext('2d');
    if (this.facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0, c.width, c.height);
    this._flashFx();
    this._review({ photo: c.toDataURL('image/jpeg', 0.78) });
  }

  /** Hold: a video, up to 10 s; the ring fills as it records. */
  _startVideo() {
    if (!this.stream || !window.MediaRecorder) return;
    const chunks = [], rec = new MediaRecorder(this.stream);
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' }); this._review({ video: URL.createObjectURL(blob) }); };
    rec.start(); this._rec = rec;
    const sh = this.el.querySelector('.bc-shutter'); sh.classList.add('rec');
    const t0 = performance.now(), arc = sh.querySelector('.arc');
    const tick = () => { if (this._rec !== rec) return; const f = Math.min(1, (performance.now() - t0) / 1000 / MAX_VIDEO); arc.style.strokeDashoffset = (289 * (1 - f)).toFixed(1); if (f >= 1) this._stopVideo(); else requestAnimationFrame(tick); };
    tick();
  }
  _stopVideo() { const rec = this._rec; this._rec = null; const sh = this.el.querySelector('.bc-shutter'); sh.classList.remove('rec'); sh.querySelector('.arc').style.strokeDashoffset = '289'; rec?.state === 'recording' && rec.stop(); }

  _loadFile(f) {
    if (f.type.startsWith('video/')) { this._review({ video: URL.createObjectURL(f) }); return; }
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      this._review({ photo: c.toDataURL('image/jpeg', 0.8) }); URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  }

  _flashFx() { const f = document.createElement('i'); f.className = 'bc-flashfx'; this.el.appendChild(f); setTimeout(() => f.remove(), 350); }

  /** The shot appears like a print curling slightly; a caption can go on it. */
  _review(d) {
    this.draft = d;
    this._stopCamera();
    const R = this.el.querySelector('.bc-review'), img = R.querySelector('img.bc-full'), vid = R.querySelector('video.bc-full'), cap = R.querySelector('.bc-cap');
    img.hidden = !d.photo; vid.hidden = !d.video;
    if (d.photo) img.src = d.photo;
    if (d.video) { vid.src = d.video; vid.play().catch(() => {}); }
    cap.value = d.caption || '';
    cap.oninput = () => { d.caption = cap.value; };
    R.hidden = false; R.classList.remove('in'); void R.offsetWidth; R.classList.add('in');
  }

  /** Send (first tap): choose who gets it — one or several friends (whoever it was for is ticked already). */
  _pick(on) {
    const S = this.el.querySelector('.bc-pick'), rl = this.el.querySelector('.bc-rl');
    this._picking = on; S.hidden = !on;
    rl.innerHTML = on ? IC.back : IC.retake; rl.setAttribute('aria-label', on ? 'Back' : 'Retake');
    this.el.querySelector('.bc-cap').hidden = on;
    if (!on) { this._count(); return; }
    const list = S.querySelector('.bp-list');
    this._sel = new Set(this.to?.id ? [this.to.id] : []);
    list.innerHTML = (this.people?.() || []).map(p => `<button type="button" class="bp-p" data-bc="person" data-id="${esc(p.id)}" aria-pressed="false">
        <span class="bp-av" style="background:${esc(p.color || '#9cc0ec')}">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(p.initials || p.name[0])}<i class="bp-tick">✓</i></span>
        <span class="bp-n">${p.id === 'me' ? 'Myself' : esc(p.name)}</span></button>`).join('');
    list.querySelectorAll('.bp-p').forEach(b => b.setAttribute('aria-pressed', String(this._sel.has(b.dataset.id))));
    S.classList.remove('in'); void S.offsetWidth; S.classList.add('in');
    this._count();
  }
  _toggle(b) {
    const id = b.dataset.id;
    if (this._sel.has(id)) this._sel.delete(id); else this._sel.add(id);
    b.setAttribute('aria-pressed', String(this._sel.has(id)));
    try { navigator.vibrate?.(5); } catch {}
    this._count();
  }
  /** The send button shows how many it's going to (and can't send to nobody). */
  _count() {
    const btn = this.el.querySelector('.bc-sendic'), c = btn.querySelector('.bp-count'), n = this._picking ? this._sel.size : 0;
    c.hidden = !n; c.textContent = n; btn.disabled = this._picking && !n;
  }

  /** Send (second tap): into the bottle and off to sea for each one chosen; back to the choice. */
  _send() {
    const d = this.draft; if (!d) return;
    const all = this.people?.() || [], to = all.filter(p => this._sel?.has(p.id));
    if (!to.length) return;
    this._pick(false);
    d.caption = this.el.querySelector('.bc-cap').value.trim();
    try { navigator.vibrate?.([10, 60, 20]); } catch {}
    this.draft = null; this._stopCamera();
    this.el.querySelector('.bc-review').hidden = true; this.el.hidden = true;
    this.el.querySelector('.bc-review video.bc-full').pause();
    this.onSend?.(d, to);
  }
}

export { esc };
