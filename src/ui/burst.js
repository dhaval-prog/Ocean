// A button bursts like a bubble: a ring of droplets flies out and the button pops, then `then` runs.
// Used by every bottom button (ocean, letter, chats). Reduced motion: straight to `then`.
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function burst(btn, then, { delay = 200 } = {}) {
  if (REDUCED || !btn) { then?.(); return; }
  const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let k = 0; k < 12; k++) {
    const d = document.createElement('i'), a = k / 12 * Math.PI * 2, dist = r.width * 0.6 + 16;
    d.className = 'burst-drop'; d.style.left = cx + 'px'; d.style.top = cy + 'px';
    d.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px'); d.style.setProperty('--dy', (Math.sin(a) * dist).toFixed(1) + 'px');
    document.body.appendChild(d); setTimeout(() => d.remove(), 600);
  }
  btn.classList.remove('bursting'); void btn.offsetWidth; btn.classList.add('bursting');
  setTimeout(() => btn.classList.remove('bursting'), delay + 400);
  try { navigator.vibrate?.(8); } catch {}
  setTimeout(() => then?.(), delay);
}
