// Watercolour sea things as SVG strings (scallops, starfish, spiral shells, conchs, sand dollars, an
// oyster with its pearl, branching coral, soft colour washes) for the Add a friend page. Hand-drawn
// look: a displacement filter wobbles the edges, a grain filter speckles the pigment.
let n = 0;
const id = p => `${p}${++n}`;
const f = v => v.toFixed(1);

/** Filters and the pearl gradient; put once in any SVG that uses the pieces (ids are shared). */
export const ART_DEFS = `<defs>
<filter id="sa-wc" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="7" result="d"/>
 <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -.9 1.05" result="ga"/>
 <feComposite in="d" in2="ga" operator="arithmetic" k1="0" k2="1" k3="-.18" k4="0" result="gr"/><feGaussianBlur in="gr" stdDeviation=".5"/></filter>
<filter id="sa-wc2" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="8" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="5"/><feGaussianBlur stdDeviation=".4"/></filter>
<filter id="sa-wash" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="2" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="40"/><feGaussianBlur stdDeviation="6"/></filter>
<radialGradient id="sa-pearl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#f6d2d8"/><stop offset="1" stop-color="#d89aa8"/></radialGradient>
</defs>`;

const grad = (c1, c2, linear = false, cx = 0.5, cy = 0.9) => {
  const g = id('sag');
  return [g, linear
    ? `<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`
    : `<radialGradient id="${g}" cx="${cx}" cy="${cy}" r="1"><stop offset="0" stop-color="${c1}"/><stop offset=".85" stop-color="${c2}"/></radialGradient>`];
};
const at = (x, y, s, r) => `translate(${x} ${y}) rotate(${r}) scale(${s})`;

export function scallop(x, y, s, rot, c1, c2, rib) {
  const [g, gd] = grad(c1, c2), k = 13, edge = [];
  for (let i = 0; i <= k; i++) { const a = (200 + i * 140 / k) * Math.PI / 180, r = 42 + (i % 2 ? 3 : 0); edge.push([r * Math.cos(a), r * Math.sin(a) - 2]); }
  const d = 'M -9 34 ' + edge.map(([a, b]) => `L ${f(a)} ${f(b)}`).join(' ') + ' L 9 34 Z';
  const ribs = edge.map(([a, b], i) => `<path d="M0 34 Q ${f(a * 0.5)} ${f(b * 0.3)} ${f(a)} ${f(b)}" stroke="${rib}" stroke-width="${i % 2 ? 1.2 : 2.2}" opacity=".7" fill="none"/>`).join('');
  return `<g class="sa-item" transform="${at(x, y, s, rot)}" filter="url(#sa-wc)">${gd}<path d="M -9 34 L -22 26 L -20 40 Z M 9 34 L 22 26 L 20 40 Z" fill="${c2}"/><path d="${d}" fill="url(#${g})"/>${ribs}<path d="${d}" fill="none" stroke="${rib}" stroke-width="1.5" opacity=".5"/></g>`;
}

export function star(x, y, s, rot, c1, c2, dots = '#fff') {
  const [g, gd] = grad(c1, c2, false, 0.5, 0.5), pts = [];
  for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * Math.PI / 180, r = i % 2 ? 17 : 44; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
  const d = 'M' + pts.map(([a, b]) => `${f(a)} ${f(b)}`).join(' L') + 'Z';
  let dd = '';
  for (let i = 0; i < 5; i++) for (const r of [10, 20, 30]) { const a = (-90 + i * 72) * Math.PI / 180; dd += `<circle cx="${f(r * Math.cos(a))}" cy="${f(r * Math.sin(a))}" r="${r > 10 ? 2.2 : 3}" fill="${dots}" opacity=".7"/>`; }
  return `<g class="sa-item" transform="${at(x, y, s, rot)}" filter="url(#sa-wc)">${gd}<path d="${d}" fill="url(#${g})" stroke="${c2}" stroke-width="5" stroke-linejoin="round"/>${dd}<circle r="5" fill="${dots}" opacity=".6"/></g>`;
}

export function spiral(x, y, s, rot, c1, c2, line) {
  const [g, gd] = grad(c1, c2, false, 0.35, 0.35);
  let sp = 'M 0 0'; for (let i = 1; i < 62; i++) { const t = i * 0.25; sp += ` L ${f(Math.cos(t) * t * 2.6)} ${f(Math.sin(t) * t * 2.6)}`; }
  return `<g class="sa-item" transform="${at(x, y, s, rot)}" filter="url(#sa-wc)">${gd}<ellipse rx="42" ry="40" fill="url(#${g})"/><path d="${sp}" stroke="${line}" stroke-width="3" fill="none" opacity=".75"/></g>`;
}

export function conch(x, y, s, rot, c1, c2, line, inner = '#fbd1c0') {
  const [g, gd] = grad(c1, c2, true);
  const body = 'M -6 -58 L 8 -40 L 20 -20 Q 34 6 30 30 Q 22 54 0 60 Q -20 52 -26 30 Q -30 6 -18 -20 L -12 -40 Z';
  let bands = ''; for (let k = 0; k < 5; k++) bands += `<path d="M ${-24 + k * 1.5} ${-28 + k * 14} Q 0 ${-20 + k * 14} ${28 - k * 1.2} ${-28 + k * 14}" stroke="${line}" stroke-width="2" fill="none" opacity=".55"/>`;
  return `<g class="sa-item" transform="${at(x, y, s, rot)}" filter="url(#sa-wc)">${gd}<path d="${body}" fill="url(#${g})"/>${bands}<path d="M 2 -4 Q 22 10 16 44 Q 4 50 -4 40 Q 4 14 2 -4" fill="${inner}" opacity=".85"/><path d="${body}" fill="none" stroke="${line}" stroke-width="1.5" opacity=".45"/></g>`;
}

export function dollar(x, y, s, rot, c1, c2, line) {
  const [g, gd] = grad(c1, c2, false, 0.5, 0.4);
  let p = ''; for (let k = 0; k < 5; k++) p += `<ellipse cy="-15" rx="5" ry="13" transform="rotate(${k * 72})" fill="none" stroke="${line}" stroke-width="2.2" opacity=".75"/>`;
  return `<g class="sa-item" transform="${at(x, y, s, rot)}" filter="url(#sa-wc2)">${gd}<circle r="44" fill="url(#${g})"/><circle r="44" fill="none" stroke="${line}" stroke-width="1.5" opacity=".35"/>${p}<circle r="3" fill="${line}" opacity=".5"/></g>`;
}

/** The oyster's top shell (the lid that opens above your QR). */
export function oysterLid() {
  let ribs = ''; for (let k = 0; k < 11; k++) { const a = (200 + k * 14) * Math.PI / 180; ribs += `<path d="M0 4 L ${f(Math.cos(a) * 62)} ${f(Math.sin(a) * 56 - 2)}" stroke="#cfd3df" stroke-width="1.6"/>`; }
  return `<g filter="url(#sa-wc2)"><path d="M -66 10 Q -64 -58 0 -60 Q 64 -58 66 10 Q 30 2 0 4 Q -30 2 -66 10 Z" fill="#f6f6fa" stroke="#d3d6e2" stroke-width="2"/>${ribs}</g>`;
}

export const pearl = r => `<circle r="${r}" fill="url(#sa-pearl)"/><circle cx="${f(-r * 0.32)}" cy="${f(-r * 0.36)}" r="${f(r * 0.3)}" fill="#fff" opacity=".85"/>`;

/** Branching coral, the same shape for the same seed. */
export function coral(x, y, s, col, seed, depth = 5) {
  let st = seed * 9301 + 49297; const rnd = (a, b) => { st = (st * 9301 + 49297) % 233280; return a + (st / 233280) * (b - a); };
  const out = [];
  const br = (x0, y0, a, l, w, d) => {
    if (!d || l < 6) return;
    const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l, cx = (x0 + x1) / 2 + rnd(-6, 6), cy = (y0 + y1) / 2;
    out.push(`<path d="M${f(x0)} ${f(y0)} Q${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" fill="none"/>`);
    for (let k = 0; k < (d > 1 ? 2 : 1); k++) br(x1, y1, a + rnd(-0.65, 0.65) + (k ? 0.35 : -0.35), l * rnd(0.62, 0.8), w * 0.72, d - 1);
  };
  br(0, 0, -Math.PI / 2, 60, 16, depth);
  return `<g class="sa-coral" transform="translate(${x} ${y}) scale(${s})" filter="url(#sa-wc2)" opacity=".95">${out.join('')}</g>`;
}

export const wash = (x, y, rx, ry, col, op = 0.5) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${col}" opacity="${op}" filter="url(#sa-wash)"/>`;

/** A small standalone conch icon (the Waiting lane). */
export const conchIcon = () => `<svg viewBox="-34 -64 68 128" aria-hidden="true">${ART_DEFS}${conch(0, 0, 1, 0, '#fbe3c8', '#e7a66a', '#b8743f')}</svg>`;
