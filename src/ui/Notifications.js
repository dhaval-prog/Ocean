// Notifications (the bell next to the account button on the ocean): paper planes and bottles thrown
// to you, friend requests received and accepted. A count shows what you haven't seen; opening the
// list marks it all seen. Demo items to start with; the app adds more as things happen (add()).
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'ocean.notifications', MIN = 60000;
const ICON = {
  plane: '<svg viewBox="0 0 24 24"><path d="M21.5 3L3 10.6l6.6 2.6L21.5 3zm0 0L13 20.5l-3.4-7.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  bottle: '<svg viewBox="0 0 24 24"><path d="M10 2.5h4v3l1.4 2.4V19a2.5 2.5 0 0 1-2.5 2.5h-1.8A2.5 2.5 0 0 1 8.6 19V7.9L10 5.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.6 1.8h4.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  request: '<svg viewBox="0 0 24 24"><circle cx="10" cy="8.5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  accepted: '<svg viewBox="0 0 24 24"><circle cx="10" cy="8.5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M16 11.5l2 2 4-4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const TEXT = {
  plane: n => `<b>${n}</b> threw you a paper plane`,
  bottle: n => `<b>${n}</b> sent you a message in a bottle`,
  request: n => `<b>${n}</b> wants to be friends`,
  accepted: n => `<b>${n}</b> accepted your friend request`,
};
function ago(t) { const d = Date.now() - t; return d < MIN ? 'now' : d < 60 * MIN ? Math.floor(d / MIN) + 'm' : d < 1440 * MIN ? Math.floor(d / 60 / MIN) + 'h' : Math.floor(d / 1440 / MIN) + 'd'; }

export class Notifications {
  constructor({ button, root, onOpenItem }) {
    this.btn = button; this.onOpenItem = onOpenItem;
    try { this.items = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    if (!Array.isArray(this.items)) this.items = [
      { kind: 'plane', who: 'Willa', id: 'willa', at: Date.now() - 25 * MIN, seen: false },
      { kind: 'request', who: 'Sara', id: 'sara', at: Date.now() - 3 * 60 * MIN, seen: false },
      { kind: 'bottle', who: 'Kenji', id: 'kenji', at: Date.now() - 20 * 60 * MIN, seen: false },
      { kind: 'accepted', who: 'Aarav', id: 'aarav', at: Date.now() - 2 * 1440 * MIN, seen: true },
    ];
    this.el = document.createElement('aside');
    this.el.className = 'notes'; this.el.hidden = true; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Notifications');
    root.appendChild(this.el);
    this.btn.addEventListener('click', e => { e.stopPropagation(); this.toggle(); });
    this.el.addEventListener('click', e => {
      e.stopPropagation();
      const it = e.target.closest('[data-n]'); if (!it) return;
      const n = this.items[+it.dataset.n]; this.toggle(false); this.onOpenItem?.(n);
    });
    window.addEventListener('pointerdown', e => { if (!this.el.hidden && !this.el.contains(e.target) && !this.btn.contains(e.target)) this.toggle(false); }, true);
    this._render();
  }

  get unseen() { return this.items.filter(n => !n.seen).length; }

  /** Something happened: { kind: 'plane' | 'bottle' | 'request' | 'accepted', who, id }. */
  add(n) { this.items.unshift({ ...n, at: Date.now(), seen: false }); this.items = this.items.slice(0, 40); this._save(); this._render(); this.btn.classList.remove('ring'); void this.btn.offsetWidth; this.btn.classList.add('ring'); }

  toggle(open = this.el.hidden) {
    this.el.hidden = !open; this.btn.setAttribute('aria-expanded', String(open));
    if (open) { this._render(); this.items.forEach(n => (n.seen = true)); this._save(); }
    this._badge();
  }

  _save() { try { localStorage.setItem(KEY, JSON.stringify(this.items)); } catch {} }
  _badge() { const b = this.btn.querySelector('.nbadge'), n = this.unseen; b.hidden = !n; b.textContent = n > 9 ? '9+' : n; }
  _render() {
    this.el.innerHTML = `<h2>Notifications</h2>${this.items.length ? `<ul>${this.items.map((n, i) => `
      <li><button type="button" data-n="${i}" class="${n.seen ? '' : 'new'}"><span class="ni ${n.kind}">${ICON[n.kind]}</span>
        <span class="nt">${TEXT[n.kind](esc(n.who))}</span><span class="nw">${ago(n.at)}</span></button></li>`).join('')}</ul>` : '<p class="nnone">Nothing yet</p>'}`;
    this._badge();
  }
}
