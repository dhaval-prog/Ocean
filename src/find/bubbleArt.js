// Canvas artwork for the Find people page: soap bubbles with a face inside,
// a thin iridescent rim and highlights. Each bubble also gets a blurred copy
// (for depth of field), made by down- and up-scaling so it works everywhere.

const SKINS = ['#f1c6a6', '#d9a27e', '#a86f4c', '#7b4a2f', '#f5d6c0', '#c98c63', '#8d5a3b'];
const HAIRS = ['#1d130e', '#4a2a18', '#0e0e0e', '#b07a3e', '#d9b46a', '#6b2525', '#2a2030'];
const BG = [28, 200, 45, 330, 160, 15];

/** Painted placeholder face (seeded, so the same person always looks the same). */
export function paintFace(ctx, x, y, R, seed) {
  let s = seed * 991 + 7; const q = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.clip();
  const bgH = BG[seed % BG.length];
  let gr = ctx.createRadialGradient(x, y - R * 0.3, 0, x, y, R * 1.2);
  gr.addColorStop(0, `hsl(${bgH},70%,78%)`); gr.addColorStop(1, `hsl(${bgH + 20},55%,48%)`);
  ctx.fillStyle = gr; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
  const skin = SKINS[Math.floor(q() * SKINS.length)], hair = HAIRS[Math.floor(q() * HAIRS.length)];
  const long = q() < 0.45, tilt = (q() - 0.5) * 0.35, glasses = q() < 0.25, smile = q();
  ctx.translate(x, y); ctx.rotate(tilt);
  if (long) { ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(0, R * 0.08, R * 0.5, R * 0.62, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = `hsl(${q() * 360},45%,${35 + q() * 30}%)`; ctx.beginPath(); ctx.ellipse(0, R * 1.0, R * 0.8, R * 0.52, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = skin; ctx.fillRect(-R * 0.13, R * 0.2, R * 0.26, R * 0.3);
  ctx.beginPath(); ctx.ellipse(0, -R * 0.02, R * 0.34, R * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  gr = ctx.createRadialGradient(-R * 0.12, -R * 0.15, 0, 0, 0, R * 0.5); gr.addColorStop(0, '#ffffff33'); gr.addColorStop(1, '#00000022');
  ctx.fillStyle = gr; ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.ellipse(0, -R * 0.3, R * 0.37, R * 0.22, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-R * 0.06, -R * 0.34, R * 0.34, R * 0.13, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1712';
  for (const ex of [-0.13, 0.13]) { ctx.beginPath(); ctx.ellipse(ex * R, -R * 0.05, R * 0.035, R * 0.03, 0, 0, Math.PI * 2); ctx.fill(); }
  if (glasses) { ctx.strokeStyle = '#111'; ctx.lineWidth = R * 0.03; for (const ex of [-0.13, 0.13]) { ctx.beginPath(); ctx.ellipse(ex * R, -R * 0.05, R * 0.1, R * 0.07, 0, 0, Math.PI * 2); ctx.stroke(); } }
  const mh = R * (smile > 0.5 ? 0.08 : 0.05);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, R * 0.16, R * 0.14, mh, 0, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = '#8a3b2e'; ctx.lineWidth = R * 0.025; ctx.stroke();
  ctx.restore();
}

/** Thin rainbow film around a bubble + glossy highlights. */
function film(ctx, x, y, R, hueShift, strength = 1) {
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2, a1 = ((i + 1.3) / steps) * Math.PI * 2, h = ((i / steps) * 360 + hueShift) % 360;
    ctx.strokeStyle = `hsla(${h},100%,76%,${0.85 * strength})`; ctx.lineWidth = R * 0.085;
    ctx.beginPath(); ctx.arc(x, y, R * 0.955, a0, a1); ctx.stroke();
  }
  const fl = ctx.createRadialGradient(x, y, R * 0.78, x, y, R);
  fl.addColorStop(0, 'rgba(255,255,255,0)'); fl.addColorStop(1, `rgba(255,240,255,${0.38 * strength})`);
  ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${0.8 * strength})`; ctx.beginPath(); ctx.ellipse(x - R * 0.42, y - R * 0.5, R * 0.16, R * 0.07, -0.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${0.38 * strength})`; ctx.beginPath(); ctx.ellipse(x + R * 0.5, y + R * 0.48, R * 0.08, R * 0.04, -0.7, 0, Math.PI * 2); ctx.fill();
}

function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }

// soft (out of focus) copy: a real blur where canvas filters work, otherwise
// halve the size a few times and scale back up smoothly
const FILTER_OK = (() => { try { const g = canvas(2).getContext('2d'); g.filter = 'blur(2px)'; return g.filter === 'blur(2px)'; } catch { return false; } })();
function blurred(src) {
  const out = canvas(src.width), og = out.getContext('2d');
  if (FILTER_OK) { og.filter = `blur(${Math.round(src.width * 0.045)}px)`; og.drawImage(src, 0, 0); return out; }
  let cur = src;
  for (const s of [src.width / 2, src.width / 4, src.width / 8]) { const c = canvas(s), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, s, s); cur = c; }
  og.imageSmoothingQuality = 'high'; og.drawImage(cur, 0, 0, out.width, out.height);
  return out;
}

/** A face bubble: { sharp, soft } canvases. */
export function faceBubble(seed, size = 256) {
  const c = canvas(size), g = c.getContext('2d'), R = size / 2 - 2;
  paintFace(g, size / 2, size / 2, R * 0.9, seed);
  film(g, size / 2, size / 2, R, seed * 40);
  return { sharp: c, soft: blurred(c) };
}

/** A small empty bubble drifting between the faces. */
export function emptyBubble(seed, size = 96) {
  const c = canvas(size), g = c.getContext('2d'), R = size / 2 - 2;
  g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.arc(size / 2, size / 2, R, 0, Math.PI * 2); g.fill();
  film(g, size / 2, size / 2, R, seed * 53, 0.6);
  return { sharp: c, soft: blurred(c) };
}

/** The frosted action bubble in the middle of the cloud, with its word. */
export function actionBubble(c, label) {
  const size = c.width, g = c.getContext('2d'), R = size / 2 - 2;
  g.clearRect(0, 0, size, size);
  const gr = g.createRadialGradient(size / 2, size / 2 - R * 0.4, 0, size / 2, size / 2, R);
  gr.addColorStop(0, 'rgba(120,60,70,0.78)'); gr.addColorStop(1, 'rgba(60,20,40,0.88)');
  g.fillStyle = gr; g.beginPath(); g.arc(size / 2, size / 2, R, 0, Math.PI * 2); g.fill();
  film(g, size / 2, size / 2, R, 200, 0.9);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${R * (label.length > 4 ? 0.24 : 0.28)}px -apple-system, system-ui, sans-serif`;
  g.fillText(label, size / 2, size / 2 + 2);
}

/** Small round picture of a person (for the card). */
export function portrait(seed, size = 160) {
  const c = canvas(size), g = c.getContext('2d');
  paintFace(g, size / 2, size / 2, size / 2, seed);
  return c;
}
