// The map: the ocean zoomed out with everyone in the app on it — friends or not, online or not.
// Each person floats where they are relative to you (direction by their real location, distance on a
// gentle log scale; people in your city scattered close by). At the top: search and All / Live /
// Nearby; at the bottom: the chosen person (city, last seen, distance) with Throw + Chat for friends or
// Add friend for everyone else, and a strip of everyone to pick from. Opened from the Map bubble.
import * as THREE from 'three';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = Math.PI / 180;
const BOAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14.5h18l-2.6 4.5H5.6z" fill="currentColor"/><path d="M7 14.5V10h7v4.5M9.5 10V7.5h2.5V10M16.5 14.5V8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>';

function km(a, b) {                                     // distance on the globe
  const dLat = (b.lat - a.lat) * R, dLon = (b.lon - a.lon) * R;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function seed(id) { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 10000) / 10000; }

function avatar(p, cls = '') {
  return `<span class="mv-av ${cls}" style="--av:${esc(p.color || '#cfd6c0')}">${p.photo ? `<img src="${esc(p.photo)}" alt="" draggable="false">` : esc(p.initials || p.name.slice(0, 2))}</span>`;
}

export class MapView {
  /**
   * root: the app element; camera, controls: the sea camera; me, friends, others: people;
   * getHome(): {x, z} where you are (the boat); onThrow(id), onChat(id), onAddFriend(person), onOpenChange(open).
   */
  constructor({ root, camera, dom, controls, me, friends, others, getHome, onThrow, onChat, onAddFriend, onOpenChange }) {
    Object.assign(this, { camera, dom, controls, me, friends, others, getHome, onThrow, onChat, onAddFriend, onOpenChange });
    this.friendIds = new Set(friends.map(f => f.id));
    this.requested = new Set();
    this.tab = 'all'; this.query = '';
    this.el = document.createElement('section');
    this.el.className = 'mapview'; this.el.hidden = true;
    this.el.innerHTML = `
      <div class="mv-top">
        <label class="mv-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input type="search" placeholder="Search people or places" autocomplete="off" aria-label="Search people or places"></label>
      </div>
      <div class="mv-tabs" role="tablist"></div>
      <div class="mv-marks" aria-hidden="true"></div>
      <div class="mv-bottom"><button type="button" class="mv-back" data-mv="close" aria-label="Close the map"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="mv-card"></div><div class="mv-strip" role="listbox" aria-label="People"></div></div>`;
    root.appendChild(this.el);
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) this.el.querySelector('.mv-top').addEventListener(t, e => e.stopPropagation(), { passive: true });
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'touchstart']) this.el.querySelector('.mv-bottom').addEventListener(t, e => e.stopPropagation(), { passive: true });
    this.el.addEventListener('click', e => this._click(e));
    // search: the matches light up, everyone else dims, and the camera glides to the first match (a person or a place)
    this.el.querySelector('input').addEventListener('input', e => {
      this.query = e.target.value.trim().toLowerCase(); this._renderLists();
      clearTimeout(this._qT);
      this._qT = setTimeout(() => { const m = this.query && this.list.find(q => !q.you && this._inTab(q) && this._matches(q)); if (m) this._select(m.p.id); }, 350);
    });
    // swiping the strip moves the map to whoever lands in the middle
    const strip = this.el.querySelector('.mv-strip');
    strip.addEventListener('scroll', () => {
      if (performance.now() < (this._stripLock || 0)) return;
      clearTimeout(this._sT);
      this._sT = setTimeout(() => {
        const r = strip.getBoundingClientRect(), mid = r.left + r.width / 2;
        let best = null, bd = 1e9;
        for (const b of strip.querySelectorAll('.mv-pick')) { const q = b.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - mid); if (d < bd) { bd = d; best = b; } }
        if (best) this._select(best.dataset.id, true);
      }, 140);
    }, { passive: true });
    this._v = new THREE.Vector3();
  }

  get isOpen() { return !this.el.hidden; }

  /** Everyone, each with a spot on the sea around you. */
  _people() {
    const all = [this.me, ...this.friends, ...this.others], home = this.getHome();
    return all.map(p => {
      const d = p === this.me || p.lat == null || this.me.lat == null ? 0 : km(this.me, p);
      let ang, rad;
      if (p === this.me) { ang = 0; rad = 0; }
      else if (d < 60) { ang = seed(p.id) * Math.PI * 2; rad = 5 + seed(p.id + 'r') * 4; }   // same city: close by
      else { ang = Math.atan2(p.lat - this.me.lat, p.lon - this.me.lon); rad = Math.min(19, 8 + 2.8 * Math.log10(1 + d)); }   // everyone fits on screen
      return { p, d, x: home.x + Math.cos(ang) * rad, z: home.z - Math.sin(ang) * rad * 0.8, friend: this.friendIds.has(p.id), you: p === this.me };
    });
  }

  /** Nudge the spots apart so no two markers sit on top of each other (you stay put). */
  _spread(list) {
    for (let it = 0; it < 80; it++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, min = 5.2;
      if (d < min) { const nx = dx / d, nz = dz / d, wa = a.you ? 0 : b.you ? 2 : 1, wb = b.you ? 0 : a.you ? 2 : 1, push = (min - d) / 2;
        a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * wb; b.z += nz * push * wb; }
    }
    return list;
  }

  /** Who the current tab shows (search doesn't hide anyone on the map: it dims the rest). */
  _inTab(q) { return q.you || this.tab === 'all' || (this.tab === 'live' && q.p.online) || (this.tab === 'near' && q.d < 60); }
  _matches(q) { return !this.query || (q.p.name + ' ' + (q.p.city || '')).toLowerCase().includes(this.query); }
  _filtered() { return this.list.filter(q => this._inTab(q) && this._matches(q)); }

  /** Open the map (optionally with someone chosen). Your boat on the sea hides; your boat is a tag. */
  open(id) {
    this.list = this._spread(this._people());
    this.sel = this.list.find(q => q.p.id === id) || this.list[0];
    this.boatModel && (this._boatVis = this.boatModel.visible, this.boatModel.visible = false);
    this._saved = { h: this.controls.height, max: this.controls.maxHeight, bound: this.controls.bound };
    this.controls.maxHeight = 90; this.controls.bound = 60;
    this.targetH = 86;
    // dive out: the camera rises from your boat in one smooth arc (~1.3 s)
    this._dive = { t: 0, h0: this.controls.height, x0: this.controls.center.x, z0: this.controls.center.z };
    this.expanded = new Set(); this.clusters = new Map();
    this.el.hidden = false; document.body.classList.add('map-open');
    this._buildMarks();
    this._renderLists();
    this.onOpenChange?.(true);
  }

  close() {
    this.el.hidden = true; document.body.classList.remove('map-open');
    if (this.boatModel && this._boatVis != null) { this.boatModel.visible = this._boatVis; this._boatVis = null; }
    if (this._saved) { this.controls.maxHeight = this._saved.max; this.controls.bound = this._saved.bound; this.targetH = this._saved.h; this._easeBack = true; }
    this.onOpenChange?.(false);
  }

  /** The markers, made once per opening: they pop up out of the water, nearest first, with a splash. */
  _buildMarks() {
    const order = [...this.list].sort((a, b) => a.d - b.d);
    this.el.querySelector('.mv-marks').innerHTML = this.list.map(q => {
      const delay = 0.35 + order.indexOf(q) * 0.07, bob = (seed(q.p.id + 'b') * 3).toFixed(2);
      const live = q.p.online && !q.you, waiting = this.friendIds.has(q.p.id) && q.p.unread;
      return `<button type="button" class="mv-mark pop${q.you ? ' you' : ''}${live ? ' live' : ''}${waiting ? ' pulse' : ''}" data-id="${q.p.id}" aria-label="${q.you ? 'Your boat' : esc(q.p.name)}" style="--pd:${delay.toFixed(2)}s;--bd:-${bob}s">
        <i class="mv-ring" aria-hidden="true"></i>${live ? '<i class="mv-wake" aria-hidden="true"></i>' : ''}
        <span class="mv-bob">${q.you ? this._boatTag() : avatar(q.p)}</span></button>`;
    }).join('') + '<i class="mv-radius" aria-hidden="true"></i>';
    this.marks = new Map([...this.el.querySelectorAll('.mv-mark')].map(m => [m.dataset.id, m]));
    setTimeout(() => this.marks.forEach(m => m.classList.remove('pop')), 1800);
  }

  _renderLists() {
    const L = this.list, live = L.filter(q => !q.you && q.p.online).length, near = L.filter(q => !q.you && q.d < 60).length;
    this.el.querySelector('.mv-tabs').innerHTML = [['all', 'All', L.length - 1], ['live', 'Live', live], ['near', 'Nearby', near]]
      .map(([id, n, c]) => `<button type="button" role="tab" data-tab="${id}" class="${this.tab === id ? 'on' : ''}" aria-selected="${this.tab === id}">${n} ${c}</button>`).join('');
    const F = this._filtered();
    if (!F.includes(this.sel)) this.sel = F.find(q => !q.you) || F[0] || this.sel;
    this.el.querySelector('.mv-strip').innerHTML = F.map(q => `<button type="button" role="option" class="mv-pick${q === this.sel ? ' on' : ''}${q.p.online && !q.you ? ' live' : ''}${q.you ? ' you' : ''}" data-id="${q.p.id}" aria-label="${q.you ? 'Your boat' : esc(q.p.name)}" aria-selected="${q === this.sel}">${q.you ? this._boatTag() : avatar(q.p)}</button>`).join('')
      || '<p class="mv-none">No one matches</p>';
    // markers: the tab fades out who doesn't belong (and drops back in who returns); search dims the rest
    for (const q of L) {
      const m = this.marks?.get(q.p.id); if (!m) continue;
      const out = !this._inTab(q), was = m.classList.contains('out');
      m.classList.toggle('out', out);
      if (was && !out) { m.classList.remove('drop'); void m.offsetWidth; m.classList.add('drop'); }
      m.classList.toggle('dim', !!this.query && !this._matches(q));
      m.classList.toggle('hit', !!this.query && this._matches(q) && !q.you);
      m.classList.toggle('on', q === this.sel);
    }
    this.el.querySelector('.mv-radius')?.classList.toggle('show', this.tab === 'near');
    this._renderCard();
  }

  /** You on the map: a picture of your own boat (made from the 3D boat), or a boat icon until it's ready. */
  _boatTag() { return this.boatImg ? `<span class="mv-av mv-boat img"><img src="${this.boatImg}" alt="" draggable="false"></span>` : `<span class="mv-av mv-boat">${BOAT}</span>`; }

  _renderCard() {
    const q = this.sel, c = this.el.querySelector('.mv-card');
    if (!q) { c.innerHTML = ''; return; }
    // (city and distance will come from where each person signs up; for now the demo data's, or made-up ones)
    const seen = q.you ? '' : q.p.online ? `<i class="mv-online" title="Online now" aria-label="online">${BOAT}</i>` : `${q.p.lastSeen ?? q.p.lastWrote ?? 1}d ago`;
    const d = q.d || 2 + seed(q.p.id + 'km') * 40, city = q.p.city || ['Mumbai', 'Goa', 'Kochi', 'Chennai'][Math.floor(seed(q.p.id) * 4)];
    const dist = q.you ? '' : `${d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString()} km`;
    const actions = q.you ? '' : q.friend
      ? `<button type="button" class="mv-act blue" data-mv="throw">Throw</button><button type="button" class="mv-act" data-mv="chat">Chat</button>`
      : this.requested.has(q.p.id) ? `<span class="mv-act muted">Request sent</span>` : `<button type="button" class="mv-act blue" data-mv="add">Add friend</button>`;
    if (this._cardFor !== q) { this._cardFor = q; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); }
    c.innerHTML = q.you ? `<b>Your boat</b><span>${esc(city)}</span><div class="mv-acts"></div>`
      : `<b>${esc(q.p.name)}</b><span>${[esc(city), seen, dist].filter(Boolean).join(' · ')}</span><div class="mv-acts">${actions}</div>`;
  }

  _select(id, fromStrip = false) {
    const q = this.list.find(x => x.p.id === id); if (!q || q === this.sel) return;
    this.sel = q; this._renderLists(); this.ripple(id);
    try { navigator.vibrate?.(6); } catch {}
    if (!fromStrip) { this._stripLock = performance.now() + 700; this.el.querySelector(`.mv-pick[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }
  }

  /** A ripple spreads under someone's marker (chosen, or they just sent you something). */
  ripple(id) {
    const ring = this.marks?.get(id)?.querySelector('.mv-ring'); if (!ring) return;
    ring.classList.remove('go'); void ring.offsetWidth; ring.classList.add('go');
  }

  _click(e) {
    const tab = e.target.closest('[data-tab]'), pick = e.target.closest('.mv-pick, .mv-mark'), act = e.target.closest('[data-mv]');
    if (tab) { this.tab = tab.dataset.tab; this._renderLists(); return; }
    const cl = e.target.closest('.mv-cluster');
    if (cl) { cl.dataset.ids.split(',').forEach(id => this.expanded.add(id)); cl.classList.add('split'); try { navigator.vibrate?.(8); } catch {} return; }
    if (pick) { this._select(pick.dataset.id); return; }
    if (!act) return;
    const q = this.sel, a = act.dataset.mv;
    if (a === 'close') { this._back = true; this.close(); }
    else if (a === 'throw') { this._back = false; this.close(); this.onThrow?.(q.p.id); }
    else if (a === 'chat') { this._back = false; this.close(); this.onChat?.(q.p.id); }
    else if (a === 'add') { this.requested.add(q.p.id); this.onAddFriend?.(q.p); this.onRequested?.(q.p); this._renderCard(); }
  }

  /** Every frame: the camera (dive out, then glide toward the chosen person), the markers on their spots,
   *  crowded spots merged into a "+N" bubble, the Nearby circle. */
  update(dt) {
    const C = this.controls, k = Math.min(1, dt * 2.2);
    if (this._easeBack) {                                  // closing: back to the usual height
      C.height += (this.targetH - C.height) * k;
      if (Math.abs(this.targetH - C.height) < 0.2) { C.height = this.targetH; this._easeBack = false; }
    }
    if (!this.isOpen) return;
    const H0 = this.list[0];
    const tx = H0.x + (this.sel.x - H0.x) * 0.3, tz = H0.z + (this.sel.z - H0.z) * 0.3 + 9;
    if (this._dive) {                                       // one smooth arc up and out
      const D = this._dive; D.t += dt; const u = Math.min(1, D.t / 1.3), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      C.height = D.h0 + (this.targetH - D.h0) * e;
      C.center.x = D.x0 + (tx - D.x0) * e; C.center.z = D.z0 + (tz - D.z0) * e;
      if (u >= 1) this._dive = null;
    } else {                                               // a gentle glide toward whoever is chosen
      C.height += (this.targetH - C.height) * k;
      C.center.x += (tx - C.center.x) * k * 0.8; C.center.z += (tz - C.center.z) * k * 0.8;
    }
    const r = this.dom.getBoundingClientRect(), proj = (x, z) => { this._v.set(x, C.ground + 0.4, z).project(this.camera); return { x: (this._v.x + 1) / 2 * r.width, y: (1 - this._v.y) / 2 * r.height, z: this._v.z }; };
    const pts = [];
    for (const q of this.list) {
      const m = this.marks.get(q.p.id); if (!m || m.classList.contains('out')) { m && (m.style.visibility = 'hidden'); continue; }
      const P = proj(q.x, q.z); pts.push({ m, q, ...P, x0: P.x, y0: P.y });
    }
    // crowded spots (3 or more close together, not you or the chosen one) merge into one "+N" bubble until tapped
    const free = pts.filter(P => !P.q.you && P.q !== this.sel && !this.expanded.has(P.q.p.id)), groups = [], used = new Set();
    for (const P of free) {
      if (used.has(P)) continue;
      const g = free.filter(Q => !used.has(Q) && Math.hypot(Q.x0 - P.x0, Q.y0 - P.y0) < 46);
      if (g.length >= 3) { g.forEach(Q => used.add(Q)); groups.push(g); }
    }
    const keys = new Set();
    for (const g of groups) {
      const key = g.map(P => P.q.p.id).sort().join(','); keys.add(key);
      let el = this.clusters.get(key);
      if (!el) {
        el = document.createElement('button'); el.type = 'button'; el.className = 'mv-cluster'; el.dataset.ids = key;
        el.innerHTML = `<span class="mv-bob">${g.slice(0, 2).map(P => avatar(P.q.p)).join('')}<b>+${g.length}</b></span>`;
        el.setAttribute('aria-label', `${g.length} people here — tap to spread them out`);
        this.el.querySelector('.mv-marks').appendChild(el); this.clusters.set(key, el);
      }
      const cx = g.reduce((s, P) => s + P.x0, 0) / g.length, cy = g.reduce((s, P) => s + P.y0, 0) / g.length;
      el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
    }
    for (const [key, el] of this.clusters) if (!keys.has(key)) { el.remove(); this.clusters.delete(key); }
    const shown = pts.filter(P => !used.has(P));
    used.forEach(P => { P.m.style.visibility = 'hidden'; });
    // markers never overlap: push apart on screen; the chosen one and you stay put
    for (let it = 0; it < 24; it++) { for (const P of shown) P.x = Math.max(30, Math.min(r.width - 30, P.x));
      for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
        const a = shown[i], b = shown[j], dx = b.x - a.x, dy = b.y - a.y, ox = 54 - Math.abs(dx), oy = 54 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const fa = a.q === this.sel || a.q.you ? 0 : 1, fb = b.q === this.sel || b.q.you ? 0 : 1, t = fa + fb || 1;
        if (ox < oy * 1.4) { const s = (dx >= 0 ? 1 : -1) * ox; a.x -= s * fa / t; b.x += s * fb / t; }
        else { const s = (dy >= 0 ? 1 : -1) * oy; a.y -= s * fa / t; b.y += s * fb / t; }
      } }
    for (const P of shown) {
      P.x = Math.max(30, Math.min(r.width - 30, P.x));
      P.m.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px)`;
      P.m.style.visibility = P.z < 1 && P.y > -60 && P.y < r.height + 60 ? '' : 'hidden';
    }
    // Nearby: a soft circle round your boat showing how far "nearby" reaches
    const ring = this.el.querySelector('.mv-radius');
    if (ring && this.tab === 'near') {
      const c = proj(H0.x, H0.z), ex = proj(H0.x + 10, H0.z), ez = proj(H0.x, H0.z + 10);
      ring.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`;
      ring.style.width = (2 * Math.abs(ex.x - c.x)).toFixed(0) + 'px'; ring.style.height = (2 * Math.abs(ez.y - c.y)).toFixed(0) + 'px';
    }
  }
}
