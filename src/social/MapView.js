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
    this.el.querySelector('input').addEventListener('input', e => { this.query = e.target.value.trim().toLowerCase(); this._renderLists(); });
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

  _filtered() {
    let L = this.list;
    if (this.tab === 'live') L = L.filter(q => q.you || q.p.online);
    if (this.tab === 'near') L = L.filter(q => q.you || q.d < 60);
    if (this.query) L = L.filter(q => (q.p.name + ' ' + (q.p.city || '')).toLowerCase().includes(this.query));
    return L;
  }

  /** Open the map (optionally with someone chosen). Your boat on the sea hides; your boat is a tag. */
  open(id) {
    this.list = this._spread(this._people());
    this.sel = this.list.find(q => q.p.id === id) || this.list[0];
    this.boatModel && (this._boatVis = this.boatModel.visible, this.boatModel.visible = false);
    this._saved = { h: this.controls.height, max: this.controls.maxHeight, bound: this.controls.bound };
    this.controls.maxHeight = 90; this.controls.bound = 60;
    this.targetH = 86;
    this.el.hidden = false; document.body.classList.add('map-open');
    this._renderLists();
    this.onOpenChange?.(true);
  }

  close() {
    this.el.hidden = true; document.body.classList.remove('map-open');
    if (this.boatModel && this._boatVis != null) { this.boatModel.visible = this._boatVis; this._boatVis = null; }
    if (this._saved) { this.controls.maxHeight = this._saved.max; this.controls.bound = this._saved.bound; this.targetH = this._saved.h; this._easeBack = true; }
    this.onOpenChange?.(false);
  }

  _renderLists() {
    const L = this.list, live = L.filter(q => !q.you && q.p.online).length, near = L.filter(q => !q.you && q.d < 60).length;
    this.el.querySelector('.mv-tabs').innerHTML = [['all', 'All', L.length - 1], ['live', 'Live', live], ['near', 'Nearby', near]]
      .map(([id, n, c]) => `<button type="button" role="tab" data-tab="${id}" class="${this.tab === id ? 'on' : ''}" aria-selected="${this.tab === id}">${n} ${c}</button>`).join('');
    const F = this._filtered();
    if (!F.includes(this.sel)) this.sel = F[0] || this.sel;
    this.el.querySelector('.mv-strip').innerHTML = F.map(q => `<button type="button" role="option" class="mv-pick${q === this.sel ? ' on' : ''}${q.p.online && !q.you ? ' live' : ''}${q.you ? ' you' : ''}" data-id="${q.p.id}" aria-label="${q.you ? 'Your boat' : esc(q.p.name)}" aria-selected="${q === this.sel}">${q.you ? this._boatTag() : avatar(q.p)}</button>`).join('')
      || '<p class="mv-none">No one matches</p>';
    this.el.querySelector('.mv-marks').innerHTML = F.map(q => `<button type="button" class="mv-mark${q === this.sel ? ' on' : ''}${q.you ? ' you' : ''}" data-id="${q.p.id}" aria-label="${q.you ? 'Your boat' : esc(q.p.name)}">${q.you ? this._boatTag() : avatar(q.p)}</button>`).join('');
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
    c.innerHTML = q.you ? `<b>Your boat</b><span>${esc(city)}</span><div class="mv-acts"></div>`
      : `<b>${esc(q.p.name)}</b><span>${[esc(city), seen, dist].filter(Boolean).join(' · ')}</span><div class="mv-acts">${actions}</div>`;
  }

  _select(id) {
    const q = this.list.find(x => x.p.id === id); if (!q) return;
    this.sel = q; this._renderLists();
    this.el.querySelector(`.mv-pick[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  _click(e) {
    const tab = e.target.closest('[data-tab]'), pick = e.target.closest('.mv-pick, .mv-mark'), act = e.target.closest('[data-mv]');
    if (tab) { this.tab = tab.dataset.tab; this._renderLists(); return; }
    if (pick) { this._select(pick.dataset.id); return; }
    if (!act) return;
    const q = this.sel, a = act.dataset.mv;
    if (a === 'close') { this._back = true; this.close(); }
    else if (a === 'throw') { this._back = false; this.close(); this.onThrow?.(q.p.id); }
    else if (a === 'chat') { this._back = false; this.close(); this.onChat?.(q.p.id); }
    else if (a === 'add') { this.requested.add(q.p.id); this.onAddFriend?.(q.p); this.onRequested?.(q.p); this._renderCard(); }
  }

  /** Every frame: glide the camera out and over the chosen person; keep the name tags on their spots. */
  update(dt) {
    const C = this.controls, k = Math.min(1, dt * 2.2);
    if (this._easeBack) {                                  // closing: back to the usual height
      C.height += (this.targetH - C.height) * k;
      if (Math.abs(this.targetH - C.height) < 0.2) { C.height = this.targetH; this._easeBack = false; }
    }
    if (!this.isOpen) return;
    C.height += (this.targetH - C.height) * k;
    // the view stays on your boat, leaning a little toward the chosen person, and sits a little low so
    // everyone floats above the card at the bottom
    const H0 = this.list[0];
    if (this.sel && H0) { const tx = H0.x + (this.sel.x - H0.x) * 0.3, tz = H0.z + (this.sel.z - H0.z) * 0.3 + 9; C.center.x += (tx - C.center.x) * k; C.center.z += (tz - C.center.z) * k; }
    const r = this.dom.getBoundingClientRect(), pts = [];
    for (const m of this.el.querySelectorAll('.mv-mark')) {
      const q = this.list.find(x => x.p.id === m.dataset.id); if (!q) continue;
      this._v.set(q.x, C.ground + 0.4, q.z).project(this.camera);
      pts.push({ m, q, x: (this._v.x + 1) / 2 * r.width, y: (1 - this._v.y) / 2 * r.height, z: this._v.z });
    }
    // tags (avatar + name, ~60 × 68 px) never overlap: push apart on screen; the chosen one and you stay put
    for (let it = 0; it < 24; it++) { for (const P of pts) P.x = Math.max(30, Math.min(r.width - 30, P.x));   // edges first, so the push respects them
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, ox = 54 - Math.abs(dx), oy = 54 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      const fa = a.q === this.sel || a.q.you ? 0 : 1, fb = b.q === this.sel || b.q.you ? 0 : 1, t = fa + fb || 1;   // only the chosen one stays put
      if (ox < oy * 1.4) { const s = (dx >= 0 ? 1 : -1) * ox; a.x -= s * fa / t; b.x += s * fb / t; }
      else { const s = (dy >= 0 ? 1 : -1) * oy; a.y -= s * fa / t; b.y += s * fb / t; }
    } }
    for (const P of pts) {                                            // keep tags inside the screen edges
      P.x = Math.max(30, Math.min(r.width - 30, P.x));
      P.m.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px)`;
      P.m.style.visibility = P.z < 1 && P.x > -60 && P.x < r.width + 60 && P.y > -60 && P.y < r.height + 60 ? '' : 'hidden';
    }
  }
}
