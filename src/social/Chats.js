// Chats: the list of people and groups you write to, a group maker, an "add a friend" page with
// your invite code (QR + six characters), a camera scanner for theirs, and a simple thread view.
// Opened from the round chat button at the bottom right of the ocean.
//   - Chats: "In the air" (groups, and friends with letters flying to you), then each chat with its
//     last letter / message and how long ago; requests you sent wait in a dashed card until accepted
//   - Groups → New group: name it, pick who's in, create
//   - + (top right) → Add a friend: share / copy your code, type theirs, or scan it
//   - a chat → its thread: letters and messages; "Write a letter" opens the letter on the ocean
// There is no server yet: friends are the demo people, and groups, requests and messages are
// kept on this device (localStorage).
import QRCode from 'qrcode';
import { ME } from './people.js';
import { burst } from '../ui/burst.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'ocean.chats', CODE_KEY = 'ocean.inviteCode';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O, 1/I/L: easy to read aloud
const DAY = 86400000;

const IC = {
  plane: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M30 2L13 9.5l5 2.6L30 2zm0 0l-9.6 13.5-2.4-3.4" fill="currentColor"/><path d="M2 20c3-1 5-2 7-3.5M7 21c2-.6 3.5-1.3 5-2.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="0.5 3.5"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5a7.5 7 0 0 1 15 0 7.5 7 0 0 1-10.6 6.4L4 19.5l1.4-3.7A6.8 6.8 0 0 1 4 11.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.6 11.5h.01M11.5 11.5h.01M14.4 11.5h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  newChat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.5a8 7.5 0 0 1 16 0 8 7.5 0 0 1-11.3 6.8L3.5 20l1.5-3.9a7.3 7.3 0 0 1-1.5-4.6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M11.5 8v7M8 11.5h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  group: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 19a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 6M17.5 14.2A6 6 0 0 1 21 19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 5.5V5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M4 12h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14c2.2-2.4 4.4-2.4 6.6 0s4.4 2.4 6.6 0 3.3-2 4.8-1.2M3 9.5c2.2-2.4 4.4-2.4 6.6 0s4.4 2.4 6.6 0 3.3-2 4.8-1.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  planeIc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 3L3 10.6l6.6 2.6L21.5 3zm0 0L13 20.5l-3.4-7.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  bottle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2.5h4v3l1.4 2.4V19a2.5 2.5 0 0 1-2.5 2.5h-1.8A2.5 2.5 0 0 1 8.6 19V7.9L10 5.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.6 1.8h4.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M10.6 11.5h2.8v5.5h-2.8z" fill="currentColor" opacity=".55"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5l5.5-2.5 6 2.5 5.5-2.5v13.5l-5.5 2.5-6-2.5-5.5 2.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 4v13.5M15 6.5V20" stroke="currentColor" stroke-width="1.8"/></svg>',
  boat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14.5h18l-2.6 4.5H5.6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M7 14.5V10h7v4.5M9.5 10V7.5h2.5V10M16.5 14.5V8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><path d="M2.5 21.5c2-.9 3.5-.9 5.5 0s3.5.9 5.5 0 3.5-.9 5.5 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.4-.9-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4.9 2-3.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="4.5" cy="6.5" r="1.4" fill="currentColor"/><circle cx="4.5" cy="12" r="1.4" fill="currentColor"/><circle cx="4.5" cy="17.5" r="1.4" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

/** "17d", "3h", "now" */
function ago(t) {
  const d = Date.now() - t;
  if (d < 60000) return 'now';
  if (d < 3600000) return Math.floor(d / 60000) + 'm';
  if (d < DAY) return Math.floor(d / 3600000) + 'h';
  if (d < 7 * DAY * 52) return Math.floor(d / DAY) + 'd';
  return Math.floor(d / (DAY * 365)) + 'y';
}

function avatar(p, size = '') {
  const inner = p.photo ? `<img src="${esc(p.photo)}" alt="" draggable="false">` : esc(p.initials || p.name.slice(0, 2).toUpperCase());
  return `<span class="c-av ${size}" style="--av:${esc(p.color || '#cfd6c0')}">${inner}</span>`;
}

export class Chats {
  /**
   * root: the app element; friends: the demo people; onWrite(id): write a letter to that friend
   * on the ocean; onOpenChange(open): the chats screen opened / closed.
   */
  constructor({ root, friends, onWrite, onOpenChange, onRead, onBoat, onLetter }) {
    this.friends = friends; this.onWrite = onWrite; this.onOpenChange = onOpenChange; this.onRead = onRead;
    this.onBoat = onBoat; this.onLetter = onLetter; this.onMap = null;
    this.data = this._load();
    this.code = this._myCode();

    // the chat button, bottom right of the ocean: solid dark blue with a white chat icon; a new letter
    // makes it bounce and pops the count; a tap pops it and the chats swarm out of it
    this.btn = document.createElement('button');
    this.btn.type = 'button'; this.btn.className = 'chats-btn';
    this.btn.setAttribute('aria-label', 'Chats');
    this.btn.innerHTML = `<span class="cb-solid">${IC.chat}</span><span class="badge" hidden></span>`;   // a solid dark-blue button, white icon
    this.btn.addEventListener('click', e => { e.stopPropagation(); this._popOpen(); });
    root.appendChild(this.btn);
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.saver = false; this._riseIn = 1; this._unreadAt = 0; this._unread = null;

    this.el = document.createElement('section');
    this.el.className = 'chats'; this.el.hidden = true;
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Chats');
    root.appendChild(this.el); this.el._owner = this;
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart']) this.el.addEventListener(t, e => e.stopPropagation(), { passive: true });
    this.el.addEventListener('click', e => this._click(e));
    this._bindSheetDrag();
    window.addEventListener('resize', () => { if (this.isOpen && this._bubs) this._layoutBubbles(); });
    this.el.addEventListener('keydown', e => { if (e.key === 'Escape') this.back(); });
    this.stack = [];
    this._badge();
  }

  get isOpen() { return !this.el.hidden; }

  /** Night: the rim, shine and rising bubbles glow softly in the sea's foam colour. */
  setColors(hi, mid, deep, foam, light) {
    this.btn.classList.toggle('night', light < 0.45);
    this.btn.style.setProperty('--gb-glow', `rgb(${foam.join(',')})`);
  }

  /** Battery saver: only the drift and an occasional rising bubble keep going. */
  setSaver(on) { this.saver = on; this.btn.classList.toggle('saver', on); }

  /** Every frame from the app: tiny bubbles rise now and then; a new letter sends up a burst. */
  update(dt) {
    if (this.isOpen) { if (this._bubs && !this.reduce && !this.saver && this.stack.at(-1)?.page === 'list') { this._bubStep(Math.min(dt, 0.05)); this._bubPlace(); } return; }
    if (this.btn.hidden || this.reduce) return;
    if ((this._unreadAt -= dt) <= 0) {
      this._unreadAt = 0.5;
      const n = this.friends.reduce((s, f) => s + (f.unread || 0), 0);
      if (this._unread != null && n > this._unread) this._newLetter();
      if (n !== this._unread) { this._unread = n; this._badge(); }
    }
  }

  /** A new letter: a burst of bubbles, a bigger wobble, the count pops. */
  _newLetter() {
    const body = this.btn.querySelector('.cb-solid'); body.classList.remove('boing'); void body.offsetWidth; body.classList.add('boing');
    const b = this.btn.querySelector('.badge'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }

  /** Tap: the bubble pops in a ring of droplets and the chats open from there. */
  /** Tap the chat button: it pops, and a swarm of little bubbles flies out of it to become the chats. */
  _popOpen() {
    if (this.reduce) { this.open(); this.el.classList.add('fade-in'); setTimeout(() => this.el.classList.remove('fade-in'), 300); return; }
    if (this.btn.classList.contains('popping')) return;
    this.btn.classList.add('popping');
    burst(this.btn, null);
    const r = this.btn.getBoundingClientRect();
    setTimeout(() => { this.btn.classList.remove('popping'); this.openFrom(r.left + r.width / 2, r.top + r.height / 2); }, 150);
  }

  /** Open the bubbles swarming out of a point (a chat button); × or a tap on the sea sends them back there. */
  openFrom(x, y) {
    this._btnAt = { x, y };
    this._swarmFrom = this._btnAt;                                     // _layoutBubbles sends the bubbles out from here
    this.el.classList.add('swarming');
    this.open();
    setTimeout(() => this.el.classList.remove('swarming'), 1100);
  }

  /** The app starts here: the bubbles are on screen from the first frame (no boat screen first). */
  openAtStart() {
    const r = this.btn.getBoundingClientRect();
    this.openFrom(r.left + r.width / 2 || innerWidth - 48, r.top + r.height / 2 || innerHeight - 52);
  }

  /** × on the bubbles: they drift back into the corner and the chat button re-forms. */
  _swarmClose() {
    const B = this._bubs, at = this._btnAt;
    if (!B || !at || this.reduce || this._closing) { this.close(); return; }
    this._closing = true;
    const fr = this.el.querySelector('.c-bfield').getBoundingClientRect(), fast = this.saver;
    B.items.forEach((b, k) => {
      b.el.style.setProperty('--fx', (at.x - (fr.left + b.x)).toFixed(1) + 'px'); b.el.style.setProperty('--fy', (at.y - (fr.top + b.y)).toFixed(1) + 'px');
      b.el.style.setProperty('--sd', (k * (fast ? 0.015 : 0.035)).toFixed(3) + 's');
    });
    this.el.classList.add('unswarming');
    setTimeout(() => { this._closing = false; this.el.classList.remove('unswarming'); this.close(); }, fast ? 380 : 620);
  }

  /** The chats fill the visible area: when the keyboard opens, the message box sits right on top of it. */
  _fitViewport() {
    const vv = window.visualViewport; if (!vv || this.el.hidden) return;
    Object.assign(this.el.style, { top: vv.offsetTop + 'px', height: vv.height + 'px', bottom: 'auto' });
    const kb = window.innerHeight - vv.height > 120;
    this.el.classList.toggle('kb', kb);
    if (kb) { const m = this.el.querySelector('.c-msgs'); if (m) m.scrollTop = m.scrollHeight; }
  }

  open(page = 'list', arg) {
    if (!this._vvBound && window.visualViewport) {
      this._vvBound = true; const fit = () => this._fitViewport();
      visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit);
    }
    this.el.hidden = false; this.btn.hidden = true;
    requestAnimationFrame(() => this._fitViewport());
    document.body.classList.add('chats-open');
    this.stack = []; this.sheetFull = false;
    this.go(page, arg, true);
    this.onOpenChange?.(true);
  }

  close() {
    this._stopScan();
    this.el.hidden = true; this.btn.hidden = false;
    if (!this.reduce) { const body = this.btn.querySelector('.cb-solid'); body.classList.remove('reform'); void body.offsetWidth; body.classList.add('reform'); }   // a fresh bubble forms
    document.body.classList.remove('chats-open');
    this.stack = [];
    this.onOpenChange?.(false);
  }

  /** Show a page (list, group, add, thread, scan) on top of the current one. */
  go(page, arg, replace = false) {
    if (replace) this.stack = [];
    if (page === 'thread') this._markRead(arg);
    this.stack.push({ page, arg });
    this._render(true);
  }

  /** Opening a chat reads its letters: the count goes, and its bubble will be small. */
  _markRead(id) {
    const f = this.friends.find(x => x.id === id);
    if (f?.unread) { f.unread = 0; this._unread = null; this._badge(); this.onRead?.(id); }
  }

  back() {
    const cur = this.stack.at(-1), prev = this.stack.at(-2);
    // a chat opened from its bubble shrinks back into that spot and turns into its (now small) bubble again
    if (cur?.page === 'thread' && prev?.page === 'list' && this._origin?.id === cur.arg && !this.reduce) { this._shrinkBack(); return; }
    if (this.stack.at(-1)?.page === 'scan') this._stopScan();
    if (this.stack.length <= 1) { this.close(); return; }
    this.stack.pop();
    this._render(false);
  }

  /** Drag the sheet by its handle (or the list's title bar): up for the full height, down to close. */
  _bindSheetDrag() {
    let d = null;
    this.el.addEventListener('pointerdown', e => {
      const h = e.target.closest('.c-grab, .c-thead'); if (!h || e.target.closest('button')) return;
      const sh = this.el.querySelector('.c-sheet'); if (!sh) return;
      d = { id: e.pointerId, y: e.clientY, sh, h: sh.getBoundingClientRect().height };
      sh.style.transition = 'none';
    });
    window.addEventListener('pointermove', e => {                     // (capture: the chats layer stops moves from bubbling)
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y;
      d.sh.style.transform = `translateY(${dy > 0 ? dy : dy * 0.35}px)`;   // upward pull gives a little resistance
    }, true);
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y, sh = d.sh; d = null;
      sh.style.transition = ''; sh.style.transform = '';
      if (dy > 60) this.back();                                        // a thread: drag it down to go back
    };
    window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  }

  /** Someone opened the app through your friend's invite link (…/?invite=CODE). */
  receiveInvite(code) {
    code = this._clean(code);
    if (code.length !== 6) return;
    this.open('add');
    this._submitCode(code);
  }

  // --- data -----------------------------------------------------------------------------
  _load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    d = d && typeof d === 'object' ? d : {};
    d.groups ||= []; d.messages ||= {}; d.locks ||= {};   // locks: chat id → { level, salt, hash } (the code itself is never stored)
    // a demo request waiting for an answer, so the dashed card has something to show
    d.requests ||= [{ name: 'Maya', code: 'MYA4K2', at: Date.now() - 2 * DAY }];
    return d;
  }
  _save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} this._badge(); }

  _myCode() {
    let c = null;
    try { c = localStorage.getItem(CODE_KEY); } catch {}
    if (!c || c.length !== 6) {
      const r = crypto.getRandomValues(new Uint8Array(6));
      c = [...r].map(v => ALPHA[v % ALPHA.length]).join('');
      try { localStorage.setItem(CODE_KEY, c); } catch {}
    }
    return c;
  }
  _clean(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }
  get inviteUrl() { return `${location.origin}${location.pathname}?invite=${this.code}`; }

  _badge() {
    const n = this.friends.reduce((s, f) => s + (f.unread || 0), 0);
    const b = this.btn.querySelector('.badge');
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  }

  /** All chats, newest first: friends and groups with their last line. */
  _chats() {
    const rows = this.friends.map(f => {
      const msgs = this.data.messages[f.id] || [], last = msgs.at(-1);
      const at = last ? last.at : Date.now() - (f.lastWrote || 1) * DAY;
      const line = last ? (last.from === 'me' ? 'You: ' : '') + last.text
        : f.unread ? `Sent you ${f.unread > 1 ? f.unread + ' letters' : 'a letter'} ✈` : 'You threw a letter ✈';
      return { id: f.id, kind: 'friend', who: [f], name: f.name, line, at, unread: !last && f.unread };
    });
    for (const g of this.data.groups) {
      const msgs = this.data.messages[g.id] || [], last = msgs.at(-1);
      const who = g.members.map(id => this.friends.find(f => f.id === id)).filter(Boolean);
      rows.push({ id: g.id, kind: 'group', who, name: g.name, at: last ? last.at : g.at,
        line: last ? (last.from === 'me' ? 'You: ' : '') + last.text : `Group created · ${who.length + 1} people` });
    }
    return rows.sort((a, b) => b.at - a.at);
  }

  // --- pages ----------------------------------------------------------------------------
  /** forward: true slides in from the right, false from the left, null redraws in place. */
  _render(forward) {
    const { page, arg } = this.stack.at(-1);
    let html = { list: () => this._list(), all: () => this._all(), settings: () => this._settings(), lockpick: () => this._lockPick(),
      locklevel: () => this._lockLevel(), lockcode: () => this._lockCode(arg), group: () => this._group(), add: () => this._add(), thread: () => this._thread(arg), scan: () => this._scan() }[page]();
    const anim = forward == null ? '' : forward ? 'in-fwd' : 'in-back';
    // the list and the threads sit in a frosted glass sheet over the live ocean (tap the sea above it,
    // or drag the handle down, to close; drag it up for the full height); the rest are full pages
    const sheet = page === 'thread';
    this.el.className = 'chats page-' + page + (sheet ? ' sheet-mode' : '');
    this.el.innerHTML = sheet
      ? `<div class="c-sky" data-act="back" aria-hidden="true"></div>
         <div class="c-sheet full${forward === true && !this._noRise ? ' rise' : ''}">
           <div class="c-page ${anim}">${html}</div></div>`
      : `<div class="c-page ${anim}">${html}</div>`;
    if (page === 'add') this._drawQR();
    if (page === 'lockcode') this._wireLockCode();
    if (page === 'settings') this._wireBio();
    if (page === 'locklevel') this._wirePreviews();
    if (page === 'list') requestAnimationFrame(() => this._layoutBubbles()); else this._bubs = null;
    if (page === 'scan') this._startScan();
    if (page === 'thread') { const m = this.el.querySelector('.c-msgs'); if (m) m.scrollTop = m.scrollHeight; }
  }

  /** The bubbles screen: every chat a glass bubble drifting on the sea (bigger = more waiting),
   *  plus two bubbles for "New group" and "Add friend"; "All chats" opens the full list. */
  _list() {
    const chats = this._chats();
    const wander = () => `--wd:${(5 + Math.random() * 3).toFixed(2)}s;--wx:${(Math.random() * 10 - 5).toFixed(1)}px;--wy:${(4 + Math.random() * 4).toFixed(1)}px;--wdl:${(-Math.random() * 6).toFixed(2)}s`;
    const bub = c => {
      const n = c.unread || 0, r = Math.round(Math.min(66, c.kind === 'group' ? 38 : 30 + 9 * Math.sqrt(n)));
      const inner = c.kind === 'group' ? `<span class="c-bgroup">${IC.group}</span>` : avatar(c.who[0]);
      return `<button type="button" class="c-bub${n ? ' waiting' : ''}${this.data.locks[c.id] ? ' frost' : ''}" data-chat="${c.id}" data-r="${r}" style="--r:${r}px;${wander()}" aria-label="${esc(c.name)}${n ? `, ${n} waiting` : ''}">
        <span class="c-swarm"><span class="c-wander"><span class="c-bglass">${inner}</span>${n ? `<span class="c-dot">${n > 99 ? '99+' : n}</span>` : ''}
        <span class="c-blabel">${esc(c.name)}<small>${ago(c.at)}</small></span></span></span></button>`;
    };
    const act = (a, icon, label) => `<button type="button" class="c-bub action" data-act="${a}" data-r="30" style="--r:30px;${wander()}" aria-label="${label}">
        <span class="c-swarm"><span class="c-wander"><span class="c-bglass"><span class="c-bgroup">${icon}</span></span><span class="c-blabel">${label}</span></span></span></button>`;
    return `
      <div class="c-sea"><div class="c-blur" aria-hidden="true"></div>
        <button type="button" class="c-round c-close" data-act="dismiss" aria-label="Close chats">${IC.close}</button>
        <div class="c-btitle"><b>Chats</b><small>Bigger bubbles have more waiting</small></div>
        <div class="c-bfield">${chats.map(bub).join('')}${act('group', IC.group, 'New group')}${act('add', IC.newChat, 'Add friend')}${act('map', IC.map, 'Map')}${act('settings', IC.gear, 'Settings')}</div>
        <div class="c-botrow">
          <button type="button" class="c-sq left" data-act="boat" aria-label="Back to the boat">${IC.boat}</button>
          <button type="button" class="c-sq mid" data-act="all" aria-label="All chats">${IC.list}<i>${chats.length}</i></button>
          <button type="button" class="c-sq right" data-act="letter" aria-label="Write a letter">${IC.planeIc}</button>
        </div>
      </div>`;
  }

  // --- bubble chat settings: bubble locks -------------------------------------------------------
  _settings() {
    const locked = this._chats().filter(c => this.data.locks[c.id]);
    return `
      <div class="c-scroll pad">
        <div class="c-bar"><button type="button" class="c-round dark" data-act="back" aria-label="Back">${IC.back}</button></div>
        <h1 class="c-title">Settings</h1>
        <p class="c-sub">Lock a bubble with a 4-character code. To open it, you pick the right bubbles from the ones that float out.</p>
        <button type="button" class="c-primary" data-act="setlock">${IC.lock}<span>Set bubble lock</span></button>
        <label class="c-row c-bio" hidden><span class="c-mid"><span class="c-name">Unlock with Face ID / fingerprint</span><span class="c-line">The bubbles stay as the fallback</span></span><input type="checkbox" switch data-bio ${this.data.bio ? 'checked' : ''}></label>
        ${locked.length ? `<p class="c-label">Locked bubbles</p><div class="c-pick">${locked.map(c => `
          <div class="c-row">${c.kind === 'group' ? `<span class="c-av c-lock">${IC.group}</span>` : avatar(c.who[0])}
            <span class="c-mid"><span class="c-name">${esc(c.name)}</span><span class="c-line">${this.data.locks[c.id].level[0].toUpperCase() + this.data.locks[c.id].level.slice(1)} lock</span></span>
            <button type="button" class="c-pill" data-act="unlockrm" data-id="${c.id}">Remove</button></div>`).join('')}</div>` : ''}
      </div>`;
  }

  _lockPick() {
    const chats = this._chats();
    return `
      <div class="c-scroll pad">
        <div class="c-bar"><button type="button" class="c-round dark" data-act="back" aria-label="Back">${IC.back}</button></div>
        <h1 class="c-title">Set bubble lock</h1>
        <p class="c-sub">Pick one bubble, or several, to lock with the same code.</p>
        <div class="c-pick">
          ${chats.map(c => `<label class="c-row pick">${c.kind === 'group' ? `<span class="c-av c-lock">${IC.group}</span>` : avatar(c.who[0])}<span class="c-mid"><span class="c-name">${esc(c.name)}</span>${this.data.locks[c.id] ? '<span class="c-line">Locked now — this replaces it</span>' : ''}</span><input type="checkbox" value="${c.id}"><span class="c-radio">${IC.check}</span></label>`).join('')}
        </div>
        <button type="button" class="c-primary" data-act="pickdone" disabled>Next</button>
      </div>`;
  }

  async _wireBio() {
    const row = this.el.querySelector('.c-bio'); if (!row || !(await this._bioAvailable())) return;
    row.hidden = false;
    const sw = row.querySelector('input');
    sw.addEventListener('change', async () => {
      if (sw.checked) { try { await this._bioSetup(); this._toast('Face ID / fingerprint is on'); } catch { sw.checked = false; this._toast("Couldn't set it up"); } }
      else { delete this.data.bio; this._save(); }
    });
  }

  /** Each level shows a few of its bubbles drifting, at that level's sizes and pace. */
  _wirePreviews() {
    const P = { easy: [30, 7], medium: [24, 6], hard: [21, 4.5] }, T = [1.55, 1.2, 0.95, 0.72], ch = 'AB3K7Q';
    for (const lv of this.el.querySelectorAll('.c-level')) {
      const [base, dur] = P[lv.dataset.level], box = document.createElement('span'); box.className = 'c-prev'; box.setAttribute('aria-hidden', 'true');
      box.innerHTML = [...ch].map((c, k) => { const r = base * T[k % 4] * 0.6; return `<i style="width:${(r * 2).toFixed(0)}px;height:${(r * 2).toFixed(0)}px;left:${[2, 30, 58, 12, 44, 70][k]}%;top:${[4, 30, 8, 52, 58, 36][k]}%;font-size:${(r * 0.85).toFixed(0)}px;--d:${dur}s;--dl:-${(k * 0.7).toFixed(1)}s">${c}</i>`; }).join('');
      lv.appendChild(box);
    }
  }

  _lockLevel() {
    const L = [['easy', 'Easy', '8 letters and 4 numbers float out'], ['medium', 'Medium', '13 letters and 6 numbers float out'], ['hard', 'Hard', 'All 26 letters and all 10 numbers float out']];
    return `
      <div class="c-scroll pad">
        <div class="c-bar"><button type="button" class="c-round dark" data-act="back" aria-label="Back">${IC.back}</button></div>
        <h1 class="c-title">How hard?</h1>
        <p class="c-sub">When you open a locked bubble, letter and number bubbles float out of it. Your code is among them — pick its 4 bubbles in order.</p>
        <div class="c-levels">${L.map(([id, name, d]) => `<button type="button" class="c-level" data-act="level" data-level="${id}"><b>${name}</b><span>${d}</span></button>`).join('')}</div>
      </div>`;
  }

  /** Enter a code: 'set' (set it, then again to confirm) or 'remove:<id>' (to take a lock off). */
  _lockCode(mode = 'set') {
    const confirm = mode === 'set' && this._lockDraft?.first;
    const title = mode === 'set' ? (confirm ? 'Enter it again' : 'Choose your code') : 'Enter the code to remove the lock';
    return `
      <div class="c-scroll pad">
        <div class="c-bar"><button type="button" class="c-round dark" data-act="back" aria-label="Back">${IC.back}</button></div>
        <h1 class="c-title">${title}</h1>
        <p class="c-sub">4 characters: letters A–Z, numbers 0–9, or a mix.</p>
        <div class="c-code four" role="group" aria-label="Code" data-mode="${esc(mode)}">
          ${Array.from({ length: 4 }, (_, i) => `<input inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="1" aria-label="Character ${i + 1}" data-i="${i}">`).join('')}
        </div>
        <p class="c-codehint" aria-live="polite">${mode === 'set' ? (confirm ? 'Type the same 4 characters to confirm.' : `Locking ${this._lockDraft.ids.length} bubble${this._lockDraft.ids.length > 1 ? 's' : ''} · ${this._lockDraft.level}`) : 'Type the code you set.'}</p>
      </div>`;
  }

  _wireLockCode() {
    const wrap = this.el.querySelector('.c-code.four'); if (!wrap) return;
    const boxes = [...wrap.querySelectorAll('input')], mode = wrap.dataset.mode, hint = this.el.querySelector('.c-codehint');
    const say = (m, k) => { hint.textContent = m; hint.className = 'c-codehint ' + (k || ''); };
    const done = async v => {
      if (mode === 'set') {
        const D = this._lockDraft;
        if (!D.first) { D.first = v; this.stack.pop(); this.go('lockcode', 'set'); return; }
        if (v !== D.first) { say("That didn't match — start again.", 'bad'); D.first = null; setTimeout(() => { this.stack.pop(); this.go('lockcode', 'set'); }, 900); return; }
        // chars: which characters appear (sorted, so the order — and so the code — isn't kept); every set of floating bubbles includes them
        const chars = [...new Set(v)].sort().join('');
        for (const id of D.ids) { const salt = Math.random().toString(36).slice(2, 10); this.data.locks[id] = { level: D.level, salt, hash: await this._hash(salt, v), chars }; }
        this._save(); this._lockDraft = null;
        boxes.forEach((b, k) => setTimeout(() => b.classList.add('sealed'), k * 70)); this.audio?.ready?.(); try { navigator.vibrate?.([10, 30, 18]); } catch {}
        say('Sealed and locked!', 'ok');
        setTimeout(() => { this.stack = [{ page: 'list' }, { page: 'settings' }]; this._render(false); }, 700);
      } else {
        const id = mode.slice(7), L = this.data.locks[id];
        if (L && await this._hash(L.salt, v) === L.hash) { delete this.data.locks[id]; this._save(); say('Lock removed', 'ok'); setTimeout(() => this.back(), 600); }
        else { say("That's not the code.", 'bad'); boxes.forEach(b => (b.value = '')); boxes[0].focus(); }
      }
    };
    const check = () => {
      boxes.forEach(b => { const f = !!b.value; if (f && !b.classList.contains('filled')) { b.classList.remove('drop'); void b.offsetWidth; b.classList.add('drop'); } b.classList.toggle('filled', f); });
      const v = boxes.map(b => b.value).join(''); if (v.length === 4) done(v);
    };
    boxes.forEach((b, i) => {
      b.addEventListener('input', () => { const v = this._clean(b.value).slice(-1); b.value = v; if (v && boxes[i + 1]) boxes[i + 1].focus(); check(); });
      b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); check(); } });
    });
    setTimeout(() => boxes[0].focus({ preventScroll: true }), 300);
  }

  async _hash(salt, code) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + code.toUpperCase()));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Open a locked bubble: letter and number bubbles float out of it and drift about (easy 8 + 4 big ones,
   * medium 13 + 6, hard all 26 + all 10 small ones; the code's characters are always among them).
   * Tap the code's 4 in order: each tapped bubble bursts and a fresh one with the same character floats
   * in elsewhere (so doubles, triples work — and nothing hints which ones are in the code). A wrong
   * code steps up a level (easy → medium → hard; hard stays hard).
   */
  async _challenge(id, fromEl, onPass) {
    const L = this.data.locks[id]; if (!L || this._chEl) return;
    const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIG = '0123456789';
    // sizes: always a mix of extra large, large, medium and small (smaller overall, and a little quicker, the harder the level)
    const SPEC = { easy: { n: [8, 4], base: 30, speed: 16 }, medium: { n: [13, 6], base: 24, speed: 22 }, hard: { n: [26, 10], base: 21, speed: 28 } };
    const TIERS = [1.55, 1.2, 0.95, 0.72];
    const NEXT = { easy: 'medium', medium: 'hard', hard: 'hard' }, TRIES = 3, COOL = 30000;
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    this._cool ||= {};
    const bioOk = !!this.data.bio?.id && await this._bioAvailable();
    const ov = document.createElement('div'); ov.className = 'c-ch'; this._chEl = ov;
    ov.innerHTML = `<div class="c-ch-top"><span class="c-ch-title"></span><button type="button" class="c-round" data-ch="x" aria-label="Cancel">${IC.close}</button></div>
      <div class="c-ch-slots">${'<i></i>'.repeat(4)}</div><p class="c-ch-hint">Pick your 4 code bubbles in order</p>
      <div class="c-ch-field"></div><span class="c-ch-lvl" aria-live="polite"></span>
      <div class="c-ch-cool" hidden><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="trk"/><circle cx="50" cy="50" r="44" class="arc"/></svg><b></b><span>Too many tries — have a breather</span></div>
      <div class="c-ch-foot">${bioOk ? `<button type="button" class="c-ch-link" data-ch="bio">Use Face ID / fingerprint</button>` : ''}<button type="button" class="c-ch-link" data-ch="keys">Use keypad instead</button></div>
      <div class="c-ch-keys" hidden><div class="c-code four">${Array.from({ length: 4 }, (_, i) => `<input inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="1" aria-label="Character ${i + 1}">`).join('')}</div></div>`;
    this.el.appendChild(ov);
    const field = ov.querySelector('.c-ch-field'), title = ov.querySelector('.c-ch-title'), slots = [...ov.querySelectorAll('.c-ch-slots i')], lvlTag = ov.querySelector('.c-ch-lvl');
    const W = field.clientWidth, H = field.clientHeight, fr = field.getBoundingClientRect();
    let level = L.level, items = [], entered = '', busy = false, raf = 0, last = performance.now(), wrongHard = 0, tierN = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const still = this.reduce;                                         // reduced motion: a loose, still grid
    // a bubble rises from below the water like real air, wobbling as it slows (rise: from the bottom; else out of a spot)
    const add = (ch, fromX, fromY, delay = 0) => {
      const r = SPEC[level].base * TIERS[tierN++ % 4] * rnd(0.94, 1.06);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'c-chb'; b.dataset.c = ch; b.setAttribute('aria-label', ch);
      b.style.width = b.style.height = r * 2 + 'px';
      b.innerHTML = `<span class="c-chi rise" style="font-size:${Math.round(r * 0.8)}px">${ch}</span>`;
      const it = { b, ch, r, x: rnd(r + 4, W - r - 4), y: rnd(r + 4, H - r - 4), vx: rnd(-10, 10), vy: rnd(-10, 10), ph: Math.random() * 9 };
      const inner = b.firstChild;
      inner.style.setProperty('--fx', (fromX == null ? rnd(-12, 12) : fromX - (fr.left + it.x)).toFixed(1) + 'px');
      inner.style.setProperty('--fy', (fromY == null ? H - it.y + r + rnd(20, 90) : fromY - (fr.top + it.y)).toFixed(1) + 'px');
      inner.style.animationDelay = delay.toFixed(3) + 's';
      b.addEventListener('pointerdown', () => b.classList.add('press'));
      b.addEventListener('pointerleave', () => b.classList.remove('press'));
      field.appendChild(b); items.push(it);
      return it;
    };
    const step = (dt, relax = false) => {
      const max = SPEC[level].speed;
      for (const it of items) {
        if (!relax && !still) {
          it.ph += dt; it.vx += Math.sin(it.ph * 0.8) * 10 * dt; it.vy += Math.cos(it.ph * 0.6) * 10 * dt;
          const sp = Math.hypot(it.vx, it.vy); if (sp > max) { it.vx *= max / sp; it.vy *= max / sp; }   // the same for every bubble: nothing gives the code away
          it.x += it.vx * dt; it.y += it.vy * dt;
        }
        if (it.x < it.r + 2) { it.x = it.r + 2; it.vx = Math.abs(it.vx); } if (it.x > W - it.r - 2) { it.x = W - it.r - 2; it.vx = -Math.abs(it.vx); }
        if (it.y < it.r + 2) { it.y = it.r + 2; it.vy = Math.abs(it.vy); } if (it.y > H - it.r - 2) { it.y = H - it.r - 2; it.vy = -Math.abs(it.vy); }
      }
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], c = items[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + c.r + 6;
        if (d < min) { const nx = dx / d, ny = dy / d, push = (min - d) / 2; a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
          if (!relax) { a.vx -= nx * 8; a.vy -= ny * 8; c.vx += nx * 8; c.vy += ny * 8; } }
      }
    };
    const place = () => { for (const it of items) it.b.style.transform = `translate(${(it.x - it.r).toFixed(1)}px, ${(it.y - it.r).toFixed(1)}px)`; };
    const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); place(); raf = requestAnimationFrame(loop); };
    const grid = () => {                                               // reduced motion: tidy rows, slightly offset
      const n = items.length, cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols), cw = W / cols, chh = H / rows;
      items.forEach((it, k) => { it.x = (k % cols) * cw + cw / 2 + ((Math.floor(k / cols) % 2) ? cw * 0.15 : -cw * 0.15); it.y = Math.floor(k / cols) * chh + chh / 2; it.r = Math.min(it.r, Math.min(cw, chh) / 2 - 4); it.b.style.width = it.b.style.height = it.r * 2 + 'px'; });
    };
    const build = () => {
      field.innerHTML = ''; items = []; tierN = 0;
      title.innerHTML = `${IC.lock} ${level[0].toUpperCase() + level.slice(1)} bubble lock`;
      ov.dataset.level = level;
      const [nl, nd] = SPEC[level].n;
      let chars = [...shuffle([...LET]).slice(0, nl), ...shuffle([...DIG]).slice(0, nd)];
      for (const ch of L.chars || '') if (!chars.includes(ch)) {      // the code's characters are always there
        const pool = DIG.includes(ch) ? DIG : LET, k = chars.findIndex(c => pool.includes(c) && !(L.chars || '').includes(c)); if (k >= 0) chars[k] = ch;
      }
      shuffle(chars).forEach((ch, k) => add(ch, null, null, k * (chars.length > 20 ? 0.025 : 0.05)));
      if (still) grid(); else for (let k = 0; k < 140; k++) step(0, true);
      place();
    };
    const shut = () => { cancelAnimationFrame(raf); clearInterval(this._coolT); ov.classList.add('out'); setTimeout(() => { ov.remove(); this._chEl = null; }, 260); };
    const drops = (x, y, rr, n = 10) => {
      for (let k = 0; k < n; k++) { const d = document.createElement('i'), a = k / n * Math.PI * 2; d.className = 'c-drop'; d.style.left = x + 'px'; d.style.top = y + 'px';
        d.style.setProperty('--dx', (Math.cos(a) * (rr + 14)).toFixed(1) + 'px'); d.style.setProperty('--dy', (Math.sin(a) * (rr + 14)).toFixed(1) + 'px'); ov.appendChild(d); setTimeout(() => d.remove(), 600); }
    };
    const resetSlots = () => { entered = ''; slots.forEach(s => s.classList.remove('on', 'fill')); };
    const pass = () => {                                               // the slots join into one bubble that pops; the rest burst outward
      busy = true; ov.classList.add('ok'); try { navigator.vibrate?.(12); } catch {}
      fromEl.classList?.remove('frost');                               // its frost melts away
      const cx = fr.left + W / 2, cy = fr.top + H / 2;
      items.forEach(it => { const dx = it.x - W / 2, dy = it.y - H / 2, d = Math.hypot(dx, dy) || 1; it.b.style.setProperty('--sx', (dx / d * 160).toFixed(0) + 'px'); it.b.style.setProperty('--sy', (dy / d * 160).toFixed(0) + 'px'); it.b.classList.add('scatter'); });
      setTimeout(() => { const sr = ov.querySelector('.c-ch-slots').getBoundingClientRect(); drops(sr.left + sr.width / 2, sr.top + sr.height / 2, 30, 14); this.audio?.ready?.(); }, 380);
      setTimeout(() => { shut(); onPass(); }, 620);
    };
    // too many wrong codes on Hard: the bubbles rest for 30 s, with a countdown ring
    const cooldown = until => {
      const box = ov.querySelector('.c-ch-cool'), arc = box.querySelector('.arc'), num = box.querySelector('b');
      box.hidden = false; ov.classList.add('cool');
      const tick = () => {
        const left = until - Date.now();
        if (left <= 0) { clearInterval(this._coolT); box.hidden = true; ov.classList.remove('cool'); wrongHard = 0; return; }
        num.textContent = Math.ceil(left / 1000); arc.style.strokeDashoffset = (276.5 * (1 - left / COOL)).toFixed(1);
      };
      tick(); clearInterval(this._coolT); this._coolT = setInterval(tick, 250);
    };
    const check = async () => {
      busy = true;
      if (await this._hash(L.salt, entered) === L.hash) { pass(); return; }
      ov.classList.add('bad'); try { navigator.vibrate?.([30, 40, 30]); } catch {}
      if (level === 'hard' && ++wrongHard >= TRIES) { this._cool[id] = Date.now() + COOL; }
      setTimeout(() => {                                              // the water drains; the bubbles sink, and a new set rises
        ov.classList.remove('bad'); resetSlots();
        const was = level; level = NEXT[level];
        if (level !== was) { lvlTag.textContent = level[0].toUpperCase() + level.slice(1); lvlTag.classList.remove('show'); void lvlTag.offsetWidth; lvlTag.classList.add('show'); }
        items.forEach(it => it.b.classList.add('sink'));
        setTimeout(() => { build(); busy = false; if (this._cool[id] > Date.now()) cooldown(this._cool[id]); }, 420);
        const k = ov.querySelectorAll('.c-ch-keys input'); k.forEach(x => (x.value = '')); k[0]?.focus({ preventScroll: true });
      }, 650);
    };
    // the character flies from its bubble into the next slot, which fills with water
    const toSlot = (ch, x, y) => {
      const i = entered.length, slot = slots[i]; entered += ch; slot.classList.add('on');
      if (x != null) {
        const sr = slot.getBoundingClientRect(), f = document.createElement('i'); f.className = 'c-fly'; f.textContent = ch;
        f.style.left = x + 'px'; f.style.top = y + 'px'; ov.appendChild(f);
        requestAnimationFrame(() => { f.style.transform = `translate(${(sr.left + sr.width / 2 - x).toFixed(1)}px, ${(sr.top + sr.height / 2 - y).toFixed(1)}px) scale(0.35)`; f.style.opacity = '0.2'; });
        setTimeout(() => { f.remove(); slot.classList.add('fill'); }, 330);
      } else slot.classList.add('fill');
      this.audio?.plop?.(entered.length + 3);
    };
    build();
    if (!still) raf = requestAnimationFrame(loop);
    if (this._cool[id] > Date.now()) { level = 'hard'; build(); cooldown(this._cool[id]); }
    ov.addEventListener('click', async e => {
      e.stopPropagation();
      const x = e.target.closest('[data-ch]');
      if (x?.dataset.ch === 'x') { shut(); return; }
      if (x?.dataset.ch === 'keys') { ov.classList.toggle('keys'); const k = ov.querySelector('.c-ch-keys'); k.hidden = !k.hidden; x.textContent = k.hidden ? 'Use keypad instead' : 'Use bubbles instead'; if (!k.hidden) k.querySelector('input').focus({ preventScroll: true }); return; }
      if (x?.dataset.ch === 'bio') { if (await this._bioCheck()) pass(); return; }
      if (busy || ov.classList.contains('cool') || entered.length >= 4) return;
      const b = e.target.closest('.c-chb');
      if (!b) {                                                        // a tap on the water between bubbles: a ripple
        if (e.target.closest('.c-ch-field')) { const rp = document.createElement('i'); rp.className = 'c-ripple'; rp.style.left = e.clientX + 'px'; rp.style.top = e.clientY + 'px'; ov.appendChild(rp); setTimeout(() => rp.remove(), 700); }
        return;
      }
      const it = items.find(q => q.b === b); if (!it) return;
      const cx = fr.left + it.x, cy = fr.top + it.y;                   // it pops (droplets) and a fresh one rises in its place
      drops(cx, cy, it.r); b.classList.add('gone'); items = items.filter(q => q !== it); setTimeout(() => b.remove(), 260);
      setTimeout(() => { if (this._chEl === ov && !busy) { const n = add(it.ch, null, null); if (still) { grid(); place(); } } }, 380);
      try { navigator.vibrate?.(6); } catch {}
      toSlot(it.ch, cx, cy);
      if (entered.length === 4) setTimeout(check, 340);
    });
    // the keypad: four boxes, same rules
    const keys = [...ov.querySelectorAll('.c-ch-keys input')];
    keys.forEach((k, i) => {
      k.addEventListener('input', () => {
        const v = this._clean(k.value).slice(-1); k.value = v;
        if (!v || busy || ov.classList.contains('cool')) return;
        toSlot(v, null, null); if (keys[i + 1]) keys[i + 1].focus({ preventScroll: true });
        if (entered.length === 4) check();
      });
      k.addEventListener('keydown', e => { if (e.key === 'Backspace' && !k.value && keys[i - 1] && !busy) { keys[i - 1].value = ''; keys[i - 1].focus(); entered = entered.slice(0, -1); slots[entered.length].classList.remove('on', 'fill'); } });
    });
  }

  // --- Face ID / fingerprint (the phone's own passkey check; the bubbles stay as the fallback) ----------
  async _bioAvailable() {
    try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
  }
  async _bioSetup() {
    const rnd = n => crypto.getRandomValues(new Uint8Array(n));
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'Ocean' }, user: { id: rnd(16), name: 'ocean', displayName: 'Ocean' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    this.data.bio = { id: btoa(String.fromCharCode(...new Uint8Array(cred.rawId))) }; this._save();
  }
  async _bioCheck() {
    try {
      const id = Uint8Array.from(atob(this.data.bio.id), c => c.charCodeAt(0));
      // (no server: this checks that your face / finger unlocked the passkey made on this phone)
      const a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id }], userVerification: 'required', timeout: 60000 } });
      return !!a;
    } catch { return false; }
  }

  /** All chats: the full list on a solid cream page. */
  _all() {
    const req = this.data.requests, chats = this._chats();
    return `
      <header class="c-top">
        <h1>All chats</h1>
      </header>
      <div class="c-scroll">
        <div class="c-list">
          ${chats.map((c, i) => `
            <button type="button" class="c-row" data-chat="${c.id}" style="--i:${i}">
              ${c.kind === 'group' ? `<span class="c-stack">${c.who.slice(0, 2).map(p => avatar(p, 'sm')).join('')}</span>` : avatar(c.who[0])}
              <span class="c-mid"><span class="c-name">${esc(c.name)}</span><span class="c-line${c.unread ? ' new' : ''}">${esc(c.line)}</span></span>
              <span class="c-end"><span class="c-when">${ago(c.at)}</span>${c.unread ? `<span class="c-dot">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}</span>
            </button>`).join('')}
          ${req.map(r => `
            <div class="c-row pending"><span class="c-av c-lock">${IC.lock}</span>
              <span class="c-mid"><span class="c-line"><b>${esc(r.name)}</b> — chat opens when they accept your request.</span></span></div>`).join('')}
        </div>
      </div>
      <button type="button" class="c-sq c-sqback" data-act="back" aria-label="Back">${IC.back}</button>`;
  }

  // --- the bubbles drift slowly, nudging each other, inside the sea above the panel -----------
  _layoutBubbles() {
    const field = this.el.querySelector('.c-bfield'); if (!field) { this._bubs = null; return; }
    const W = field.clientWidth, H = field.clientHeight;
    const els = [...field.querySelectorAll('.c-bub')];
    // biggest first, spread out on a loose spiral, then relaxed so none overlap
    const items = els.map(el => ({ el, r: +el.dataset.r })).sort((a, b) => b.r - a.r);
    items.forEach((b, k) => {
      const a = k * 2.4, d = 26 * Math.sqrt(k) + (k ? 30 : 0);
      b.x = W / 2 + Math.cos(a) * d * 1.25; b.y = H * 0.46 + Math.sin(a) * d;
      const sp = 5 + Math.random() * 5, th = Math.random() * Math.PI * 2;
      b.vx = Math.cos(th) * sp; b.vy = Math.sin(th) * sp; b.ph = Math.random() * 10;
    });
    const F = this._focus; this._focus = null;
    const fb = F && items.find(b => b.el.dataset.chat === F.id);
    if (fb) {
      const fr = field.getBoundingClientRect();
      fb.x = F.x - fr.left; fb.y = F.y - fr.top; fb.pinned = true;
    }
    this._bubs = { items, W, H };
    for (let k = 0; k < 120; k++) this._bubStep(0, true);
    if (fb) { fb.pinned = false; fb.el.classList.add('reform'); setTimeout(() => fb.el.classList.remove('reform'), 700); }
    this._bubPlace();
    if (this._swarmFrom) this._swarm(this._swarmFrom, field);
    this._swarmFrom = null;
  }

  /** Each bubble flies out from the chat button to its place, nearest first, the actions last; a plop as each lands. */
  _swarm(from, field) {
    const fr = field.getBoundingClientRect(), fast = this.saver;
    const order = [...this._bubs.items].sort((a, b) => (a.el.classList.contains('action') - b.el.classList.contains('action'))
      || (Math.hypot(fr.left + a.x - from.x, fr.top + a.y - from.y) - Math.hypot(fr.left + b.x - from.x, fr.top + b.y - from.y)));
    order.forEach((b, k) => {
      const delay = k * (fast ? 0.025 : 0.06) + (b.el.classList.contains('action') ? (fast ? 0.03 : 0.08) : 0);
      b.el.style.setProperty('--fx', (from.x - (fr.left + b.x)).toFixed(1) + 'px'); b.el.style.setProperty('--fy', (from.y - (fr.top + b.y)).toFixed(1) + 'px');
      b.el.style.setProperty('--sd', delay.toFixed(3) + 's');
      b.el.classList.add('swarm');
      setTimeout(() => this.audio?.plop?.(k + 2), (delay + (fast ? 0.3 : 0.5)) * 1000);
      setTimeout(() => b.el.classList.remove('swarm'), (delay + 1) * 1000);
    });
  }

  _bubStep(dt, relax = false) {
    const B = this._bubs; if (!B) return;
    const { items, W, H } = B, pad = 6, labelH = 30;
    for (const b of items) {
      if (!relax) {
        b.ph += dt;
        b.vx += Math.sin(b.ph * 0.7) * 2.4 * dt; b.vy += Math.cos(b.ph * 0.53) * 2.4 * dt;   // a slow wandering current
        const sp = Math.hypot(b.vx, b.vy), max = 11;
        if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
        b.x += b.vx * dt; b.y += b.vy * dt;
      }
      // soft walls (leave room for the name under each bubble)
      if (b.x < b.r + pad) { b.x = b.r + pad; b.vx = Math.abs(b.vx); }
      if (b.x > W - b.r - pad) { b.x = W - b.r - pad; b.vx = -Math.abs(b.vx); }
      if (b.y < b.r + pad) { b.y = b.r + pad; b.vy = Math.abs(b.vy); }
      if (b.y > H - b.r - labelH) { b.y = H - b.r - labelH; b.vy = -Math.abs(b.vy); }
    }
    // they nudge each other apart, gently swapping a little of their drift
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j], dx = b.x - a.x, dy = (b.y - a.y) * 0.8, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r + 40;   // each bubble and its name below count as one tall shape
      if (d < min) {
        const nx = dx / d, ny = dy / d, wa = a.pinned ? 0 : b.pinned ? 2 : 1, wb = b.pinned ? 0 : a.pinned ? 2 : 1, push = (min - d) / 2;
        a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * wb; b.y += ny * push * wb;   // a pinned bubble stays put
        if (!relax) { const k = 0.5; a.vx -= nx * k * 6; a.vy -= ny * k * 6; b.vx += nx * k * 6; b.vy += ny * k * 6; }
      }
    }
  }

  _bubPlace() {
    for (const b of this._bubs?.items || []) b.el.style.transform = `translate(${(b.x - b.r).toFixed(1)}px, ${(b.y - b.r).toFixed(1)}px)`;
  }

  _group() {
    return `
      <div class="c-scroll pad">
        <h1 class="c-title">New group</h1>
        <p class="c-sub">Name it, then pick who's in.</p>
        <label class="c-label" for="c-gname">Group name</label>
        <input id="c-gname" class="c-input" type="text" maxlength="40" placeholder="e.g. Weekend trip" autocomplete="off">
        <p class="c-label">Members to add</p>
        <div class="c-pick">
          ${this.friends.map(f => `<label class="c-row pick">${avatar(f)}<span class="c-mid"><span class="c-name">${esc(f.name)}</span></span><input type="checkbox" value="${f.id}"><span class="c-radio">${IC.check}</span></label>`).join('')}
        </div>
        <button type="button" class="c-primary" data-act="create" disabled>Create group</button>
      </div>
      <button type="button" class="c-fab-back" data-act="back" aria-label="Back">${IC.back}</button>`;
  }

  _add() {
    const c = this.code;
    return `
      <div class="c-scroll pad add">
        <div class="c-bar"><button type="button" class="c-round" data-act="back" aria-label="Back">${IC.back}</button>
          <button type="button" class="c-pill" data-act="share">${IC.share}<span>Share</span></button></div>
        <h1 class="c-title">Add a friend</h1>
        <p class="c-sub">Let them scan your code, or type in the six characters they send you.</p>
        <div class="c-card">
          <span class="c-tag">Scan me</span>
          <div class="c-qr"><canvas width="240" height="240" aria-label="Your invite QR code"></canvas><span class="c-qr-logo">${IC.wave}</span><i class="c-qr-sweep"></i></div>
          <p class="c-card-label">Your invite code</p>
          <p class="c-mycode"><span>${c.slice(0, 3)}</span><i>·</i><span>${c.slice(3)}</span>
            <button type="button" class="c-copy" data-act="copy" aria-label="Copy your code">${IC.copy}</button></p>
        </div>
        <div class="c-or"><span>or add theirs</span></div>
        <div class="c-code" role="group" aria-label="Their six-character code">
          ${Array.from({ length: 6 }, (_, i) => `<input inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="1" aria-label="Character ${i + 1}" data-i="${i}">`).join('')}
        </div>
        <p class="c-codehint" aria-live="polite">Type the six characters your friend sent you.</p>
        <div class="c-grow"></div>
        <button type="button" class="c-primary lime" data-act="scan">${IC.scan}<span>Scan their code</span></button>
        <button type="button" class="c-link" data-act="home">Go to my space →</button>
      </div>`;
  }

  _thread(id) {
    const f = this.friends.find(x => x.id === id), g = this.data.groups.find(x => x.id === id);
    const who = f ? [f] : (g?.members || []).map(m => this.friends.find(x => x.id === m)).filter(Boolean);
    const name = f ? f.name : g?.name || 'Chat';
    const sub = f ? (f.city || '') + (f.online ? ' · on the ocean now' : '') : `You, ${who.map(p => p.name).join(', ')}`;
    const msgs = this.data.messages[id] || [];
    // a friend's thread starts with the letters you've swapped (demo): paper planes, and a bottle from Kenji
    const letters = f ? [
      ...(f.lastLetter ? [{ from: f.id, letter: true, kind: f.id === 'kenji' ? 'bottle' : 'plane', text: f.lastLetter, at: Date.now() - (f.lastWrote || 1) * DAY - 3 * 3600000 }] : []),
      { from: 'me', letter: true, kind: 'plane', text: 'A letter on the waves', at: Date.now() - (f.lastWrote || 1) * DAY },
    ] : [{ sys: true, text: `${esc(name)} was created`, at: g?.at || Date.now() }];
    const all = [...letters, ...msgs].sort((a, b) => a.at - b.at);
    this._threadLetters = all.filter(m => m.letter); this._threadWho = name;
    const person = id2 => this.friends.find(x => x.id === id2);
    return `
      <header class="c-thead">
        ${f ? avatar(f) : `<span class="c-stack">${who.slice(0, 2).map(p => avatar(p, 'sm')).join('')}</span>`}
        <span class="c-mid"><span class="c-name">${esc(name)}</span><span class="c-line">${esc(sub)}</span></span>
      </header>
      <div class="c-msgs">
        ${all.map(m => {
          if (m.sys) return `<p class="c-sys">${m.text}</p>`;
          const mine = m.from === 'me', from = !f && !mine ? `<span class="c-from">${esc(person(m.from)?.name || '')}</span>` : '';
          if (m.letter) {                                               // a letter: a paper plane or a bottle; tap to read it
            const bottle = m.kind === 'bottle';
            return `<button type="button" class="c-msg ${mine ? 'me' : 'them'} c-lmsg" data-letter="${this._threadLetters.indexOf(m)}">${from}
              <span class="c-lic">${bottle ? IC.bottle : IC.planeIc}</span>
              <span class="c-ltxt"><b>${bottle ? (mine ? 'You sent a bottle' : 'A bottle for you') : (mine ? 'You threw a paper plane' : 'A paper plane for you')}</b><small>Tap to read</small></span>
              <span class="c-at">${ago(m.at)}</span></button>`;
          }
          return `<div class="c-msg ${mine ? 'me' : 'them'}">${from}<span class="c-text">${esc(m.text)}</span><span class="c-at">${ago(m.at)}</span></div>`;
        }).join('')}
      </div>
      <div class="c-tools">
        <button type="button" class="c-round" data-act="back" aria-label="Back">${IC.back}</button>
        ${f ? `<button type="button" class="c-round" data-act="write" data-id="${f.id}" aria-label="Write a letter to ${esc(f.name)}">${IC.planeIc}</button>` : ''}
      </div>
      <form class="c-compose" data-thread="${esc(id)}">
        <input class="c-input" name="t" type="text" maxlength="500" placeholder="Message${f ? '' : ' the group'}…" autocomplete="off" aria-label="Message">
        <button type="submit" class="c-send" aria-label="Send">${IC.send}</button>
      </form>`;
  }

  /** Open a letter from the thread: the paper, handwritten, with who sent it and how. */
  _showLetter(i) {
    const m = this._threadLetters?.[i]; if (!m) return;
    const mine = m.from === 'me', who = mine ? 'You' : (this.friends.find(x => x.id === m.from)?.name || this._threadWho);
    const v = document.createElement('div'); v.className = 'c-lview'; v.setAttribute('role', 'dialog');
    v.innerHTML = `<div class="c-lpaper"><span class="c-ltag">${m.kind === 'bottle' ? IC.bottle : IC.planeIc} ${mine ? `You → ${esc(this._threadWho)}` : `From ${esc(who)}`} · ${ago(m.at)}</span>
      ${m.photo ? `<div class="c-lmedia"><img src="${m.photo}" alt="">${m.text ? `<span>${esc(m.text)}</span>` : ''}</div>` : m.video ? `<div class="c-lmedia"><video src="${m.video}" playsinline controls autoplay loop></video>${m.text ? `<span>${esc(m.text)}</span>` : ''}</div>` : `<p>${esc(m.text)}</p>`}<button type="button" class="c-round dark" data-act="close-letter" aria-label="Close the letter">${IC.close}</button></div>`;
    v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-act=close-letter]')) { e.stopPropagation(); v.classList.add('out'); setTimeout(() => v.remove(), 200); } });
    this.el.appendChild(v);
  }

  /** A letter sent from the ocean shows up in that friend's chat (plane or bottle). */
  logLetter(id, kind, text, media = {}) {
    if (!this.friends.some(f => f.id === id)) return;
    // a bottle's photo travels with it (small JPEG); a video only lasts this visit (too big to keep)
    (this.data.messages[id] ||= []).push({ from: 'me', letter: true, kind, text: text || (media.photo || media.video ? '' : 'A letter with drawings and stickers'), photo: media.photo, video: media.video, at: Date.now() });
    this._save();
  }

  _scan() {
    return `
      <div class="c-scan">
        <video playsinline muted></video><canvas hidden></canvas>
        <div class="c-scan-frame"><i></i></div>
        <p class="c-scan-msg" aria-live="polite">Point the camera at your friend's code</p>
        <button type="button" class="c-round light" data-act="back" aria-label="Close the scanner">${IC.close}</button>
      </div>`;
  }

  // --- interaction ----------------------------------------------------------------------
  _click(e) {
    const lt = e.target.closest('[data-letter]');
    if (lt) { this._showLetter(+lt.dataset.letter); return; }
    const a = e.target.closest('[data-act]'), chat = e.target.closest('[data-chat]'), bub = e.target.closest('.c-bub');
    if (bub) {                                                          // a bubble bursts, and its screen grows out of it
      const page = chat ? 'thread' : bub.dataset.act;
      if (page === 'map') this._burst(bub, () => { this.close(); this.onMap?.(); });   // the ocean, zoomed out, with everyone on it
      else if (chat && this.data.locks[chat.dataset.chat]) {            // a locked bubble freezes for a moment (shiver, frost), then the code bubbles come
        bub.classList.add('freeze'); try { navigator.vibrate?.(10); } catch {}
        setTimeout(() => { bub.classList.remove('freeze'); this._challenge(chat.dataset.chat, bub, () => this._burst(bub, () => this.go('thread', chat.dataset.chat))); }, 380);
      }
      else this._burst(bub, () => this.go(page, chat?.dataset.chat));
      return;
    }
    // a tap on the blurred sea itself (not on a bubble or a button): back to where you were
    if (this.stack.at(-1)?.page === 'list' && e.target.matches('.c-sea, .c-blur, .c-bfield, .c-btitle, .c-btitle *, .c-botrow')) { this._swarmClose(); return; }
    if (chat) {
      if (this.data.locks[chat.dataset.chat]) this._challenge(chat.dataset.chat, chat, () => this.go('thread', chat.dataset.chat));
      else this.go('thread', chat.dataset.chat);
      return;
    }
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'dismiss') { if (this.stack.at(-1)?.page === 'list') this._swarmClose(); else this.close(); }
    else if (act === 'back') this.back();
    else if (act === 'home') this.close();
    else if (act === 'add') this.go('add');
    else if (act === 'all') { if (a.classList.contains('c-sq')) this._popButton(a, () => this.go('all')); else this.go('all'); }
    else if (act === 'setlock') { this._lockDraft = { ids: [] }; this.go('lockpick'); }
    else if (act === 'pickdone') { const ids = [...this.el.querySelectorAll('.c-pick input:checked')].map(i => i.value); if (ids.length) { this._lockDraft.ids = ids; this.go('locklevel'); } }
    else if (act === 'level') { this._lockDraft.level = a.dataset.level; this._lockDraft.first = null; this.go('lockcode', 'set'); }
    else if (act === 'unlockrm') this.go('lockcode', 'remove:' + a.dataset.id);
    else if (act === 'boat') this._popButton(a, () => { this.close(); this.onBoat?.(); });
    else if (act === 'letter') this._popButton(a, () => { this.close(); this.onLetter?.(); });
    else if (act === 'group') this.go('group');
    else if (act === 'scan') this.go('scan');
    else if (act === 'copy') this._copy();
    else if (act === 'share') this._share();
    else if (act === 'create') this._createGroup();
    else if (act === 'write') { const id = a.dataset.id; this.close(); this.onWrite?.(id); }
  }

  _shrinkBack() {
    if (this._shrinking) return;
    const sh = this.el.querySelector('.c-sheet'), o = this._origin;
    if (!sh) { this.stack.pop(); this._render(false); return; }
    this._shrinking = true;
    const r = sh.getBoundingClientRect();
    sh.style.transformOrigin = `${o.cx - r.left}px ${o.cy - r.top}px`;
    sh.classList.remove('grow', 'rise'); sh.classList.add('shrink');
    this.el.querySelector('.c-sky')?.classList.add('fade');
    setTimeout(() => {
      this._shrinking = false;
      this.stack.pop();
      this._focus = { id: o.id, x: o.cx, y: o.cy };                    // its bubble re-forms where the chat went
      this._render(null);
    }, 360);
  }

  /** A button bursts like a bubble (droplets), then `then` runs. */
  _popButton(btn, then) {
    if (this.reduce) { then(); return; }
    const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    btn.classList.add('popping');
    for (let k = 0; k < 12; k++) {
      const d = document.createElement('i'), a = k / 12 * Math.PI * 2, dist = r.width * 0.6 + 16;
      d.className = 'c-drop'; d.style.left = cx + 'px'; d.style.top = cy + 'px';
      d.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px'); d.style.setProperty('--dy', (Math.sin(a) * dist).toFixed(1) + 'px');
      this.el.appendChild(d); setTimeout(() => d.remove(), 600);
    }
    try { navigator.vibrate?.(8); } catch {}
    setTimeout(then, 200);
  }

  /** Pop a bubble: it swells and bursts into droplets, then the next screen grows from that spot. */
  _burst(bub, then) {
    if (this._bursting) return;
    const r = bub.querySelector('.c-bglass').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    this._origin = bub.dataset.chat ? { id: bub.dataset.chat, cx, cy } : null;
    if (this.reduce) { then(); return; }
    this._bursting = true;
    bub.classList.add('burst');
    for (let k = 0; k < 12; k++) {
      const d = document.createElement('i'), a = k / 12 * Math.PI * 2, dist = r.width * 0.55 + 18;
      d.className = 'c-drop'; d.style.left = cx + 'px'; d.style.top = cy + 'px';
      d.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px'); d.style.setProperty('--dy', (Math.sin(a) * dist).toFixed(1) + 'px');
      this.el.appendChild(d); setTimeout(() => d.remove(), 600);
    }
    try { navigator.vibrate?.(8); } catch {}
    setTimeout(() => {
      this._bursting = false;
      this._noRise = true; then(); this._noRise = false;
      const sh = this.el.querySelector('.c-sheet');
      if (sh) {                                                         // a chat: the glass sheet grows out of the bubble
        const b = sh.getBoundingClientRect();
        sh.style.transformOrigin = `${cx - b.left}px ${cy - b.top}px`;
        sh.classList.add('grow'); setTimeout(() => sh.classList.remove('grow'), 460);
      } else {                                                          // New group / Add friend: the page opens out of it
        this.el.style.setProperty('--ox', cx + 'px'); this.el.style.setProperty('--oy', cy + 'px');
        this.el.classList.add('from-bubble'); setTimeout(() => this.el.classList.remove('from-bubble'), 420);
      }
    }, 200);
  }

  _toast(msg) {
    this.el.querySelector('.c-toast')?.remove();
    const t = document.createElement('div'); t.className = 'c-toast'; t.textContent = msg;
    this.el.appendChild(t); setTimeout(() => t.remove(), 2200);
  }

  async _copy() {
    try { await navigator.clipboard.writeText(this.code); this._toast('Code copied'); }
    catch { this._toast(`Your code: ${this.code}`); }
  }

  async _share() {
    const text = `Add me on Ocean — my code is ${this.code.slice(0, 3)}·${this.code.slice(3)}`;
    if (navigator.share) { try { await navigator.share({ title: 'Ocean', text, url: this.inviteUrl }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${this.inviteUrl}`); this._toast('Invite link copied'); } catch { this._toast(this.inviteUrl); }
  }

  async _drawQR() {
    const cv = this.el.querySelector('.c-qr canvas'); if (!cv) return;
    const qr = QRCode.create(this.inviteUrl, { errorCorrectionLevel: 'H' });   // H: the logo in the middle doesn't hurt it
    const n = qr.modules.size, data = qr.modules.data, q = 2, cell = cv.width / (n + q * 2);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#121a0c';
    const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!data[r * n + c] || finder(r, c)) continue;
      g.fillRect((c + q) * cell, (r + q) * cell, cell + 0.4, cell + 0.4);
    }
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {             // rounded finder squares
      const x = (c + q) * cell, y = (r + q) * cell, s = 7 * cell;
      g.beginPath(); g.roundRect(x, y, s, s, cell * 1.6); g.roundRect(x + cell, y + cell, s - 2 * cell, s - 2 * cell, cell); g.fill('evenodd');
      g.beginPath(); g.roundRect(x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, cell * 0.8); g.fill();
    }
    const holeS = cell * Math.round(n * 0.26), hx = (cv.width - holeS) / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(hx, hx, holeS, holeS, cell * 2); g.fill();
    this._wireCode();
  }

  _wireCode() {
    const boxes = [...this.el.querySelectorAll('.c-code input')];
    const value = () => boxes.map(b => b.value).join('');
    const check = () => { boxes.forEach(b => b.classList.toggle('filled', !!b.value)); const v = value(); if (v.length === 6) this._submitCode(v); };
    boxes.forEach((b, i) => {
      b.addEventListener('input', () => {
        const v = this._clean(b.value);
        if (v.length > 1) { [...v].forEach((ch, k) => { if (boxes[i + k]) boxes[i + k].value = ch; }); boxes[Math.min(5, i + v.length)].focus(); }
        else { b.value = v; if (v && boxes[i + 1]) boxes[i + 1].focus(); }
        check();
      });
      b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); check(); } });
      b.addEventListener('paste', e => { const v = this._clean(e.clipboardData?.getData('text')); if (v) { e.preventDefault(); [...v].forEach((ch, k) => { if (boxes[k]) boxes[k].value = ch; }); boxes[Math.min(5, v.length)].focus(); check(); } });
    });
  }

  _submitCode(code) {
    const hint = this.el.querySelector('.c-codehint');
    const say = (msg, kind) => { if (hint) { hint.textContent = msg; hint.className = 'c-codehint ' + kind; } else this._toast(msg); };
    if (code === this.code) { say("That's your own code — send it to a friend instead.", 'bad'); return; }
    if (this.data.requests.some(r => r.code === code)) { say('You already asked them — waiting for them to accept.', 'bad'); return; }
    this.data.requests.push({ name: `${code.slice(0, 3)}·${code.slice(3)}`, code, at: Date.now() });
    this._save();
    say('Request sent! The chat opens when they accept.', 'ok');
    setTimeout(() => { if (this.isOpen && this.stack.at(-1)?.page === 'add') { this.stack = [{ page: 'list' }]; this._render(false); } }, 1500);
  }

  _createGroup() {
    const name = this.el.querySelector('#c-gname').value.trim();
    const members = [...this.el.querySelectorAll('.c-pick input:checked')].map(i => i.value);
    if (!name || !members.length) return;
    const g = { id: 'g' + Date.now().toString(36), name, members, at: Date.now() };
    this.data.groups.push(g); this._save();
    this.stack = [{ page: 'list' }, { page: 'thread', arg: g.id }];
    this._render(true);
  }

  // --- camera scanner (BarcodeDetector where there is one; jsQR otherwise, e.g. iPhone) --------
  async _startScan() {
    const video = this.el.querySelector('.c-scan video'), msg = this.el.querySelector('.c-scan-msg');
    if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'No camera here — type their code instead.'; return; }
    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch { msg.textContent = 'Camera permission was not given — type their code instead.'; return; }
    if (this.stack.at(-1)?.page !== 'scan') { this._stopScan(); return; }
    video.srcObject = this._stream; await video.play().catch(() => {});
    const det = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const jsQR = det ? null : (await import('jsqr')).default;
    const cv = this.el.querySelector('.c-scan canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (!this._stream) return;
      let text = null;
      if (video.readyState >= 2) {
        if (det) { try { text = (await det.detect(video))[0]?.rawValue || null; } catch {} }
        else {
          const w = 360, h = Math.round(w * video.videoHeight / video.videoWidth) || 360;
          cv.width = w; cv.height = h; g.drawImage(video, 0, 0, w, h);
          text = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data || null;
        }
      }
      if (text) {
        const m = /[?&]invite=([A-Za-z0-9]{6})/.exec(text), code = this._clean(m ? m[1] : text);
        if (code.length === 6) { this._stopScan(); this.stack.pop(); this._render(false); this._submitCode(code); return; }
        msg.textContent = "That isn't an Ocean code";
      }
      this._scanT = setTimeout(tick, 180);
    };
    tick();
  }

  _stopScan() {
    clearTimeout(this._scanT);
    this._stream?.getTracks().forEach(t => t.stop()); this._stream = null;
  }
}

/** Group form: enable Create once there's a name and at least one member. */
document.addEventListener('input', e => {
  const page = e.target.closest?.('.chats.page-group'); if (!page) return;
  const ok = page.querySelector('#c-gname').value.trim() && page.querySelector('.c-pick input:checked');
  page.querySelector('[data-act=create]').disabled = !ok;
});
document.addEventListener('change', e => {
  const page = e.target.closest?.('.chats.page-group'); if (!page) return;
  const ok = page.querySelector('#c-gname').value.trim() && page.querySelector('.c-pick input:checked');
  page.querySelector('[data-act=create]').disabled = !ok;
});
/** Set bubble lock: Next wakes up once at least one bubble is picked. */
document.addEventListener('change', e => {
  const page = e.target.closest?.('.chats.page-lockpick'); if (!page) return;
  page.querySelector('[data-act=pickdone]').disabled = !page.querySelector('.c-pick input:checked');
});
/** Thread: send a message (kept on this device). */
document.addEventListener('submit', e => {
  const f = e.target.closest?.('.c-compose'); if (!f) return;
  e.preventDefault();
  const chats = f.closest('.chats')?._owner; const t = f.t.value.trim(); if (!t || !chats) return;
  const id = f.dataset.thread;
  (chats.data.messages[id] ||= []).push({ from: 'me', text: t, at: Date.now() });
  chats._save(); chats._render(null); chats.el.querySelector('.c-compose input')?.focus({ preventScroll: true });
});
