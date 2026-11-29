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
import { ME, OTHERS, addFriend } from './people.js';
import { burst } from '../ui/burst.js';
import { ART_DEFS, scallop, star, spiral, conch, dollar, coral, wash, oysterLid, pearl, conchIcon, seagrass } from './shellArt.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'ocean.chats', CODE_KEY = 'ocean.inviteCode';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O, 1/I/L: easy to read aloud
const DAY = 86400000;
const LOOKALIKE = /[01OIL]/;                               // never in a code: flagged when typed
// (demo) who a typed / scanned code belongs to — there is no server yet
const CODE_PEOPLE = [['Noah', 'Lisbon', '#a9d6f0'], ['Lina', 'Cairo', '#f5c6a5'], ['Ravi', 'Delhi', '#c6e5a5'], ['Mei', 'Taipei', '#e4c0ef'], ['Omar', 'Muscat', '#f3dd95'], ['Zoe', 'Sydney', '#a5e0d6'], ['Ana', 'Porto', '#f2b8c6'], ['Kai', 'Honolulu', '#b8e0c8']];
const VIA = { map: 'Found you on the map', code: 'Has your invite code', link: 'Opened your invite link' };
const km = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

const SIC = {
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 18.5h2v1.5h-2zM18 14h2v2h-2z" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 15a7 7 0 0 1-9.5-9.5A7.5 7.5 0 1 0 19 15z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2M3 16c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4zM15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  face: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3M9 9.5v1M15 9.5v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  addp: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="9" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M18 8v6M15 11h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  msg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
};
const GEMOJI = ['🏖️', '🌊', '🐢', '⛵', '🐚', '🌴', '☀️'], GCOLOR = ['#f4b980', '#8fd3e8', '#a8dcc3', '#f2b8c6', '#c8b8ef'], GCOLNAME = ['Sand', 'Lagoon', 'Seagrass', 'Coral', 'Twilight'];
const GNAMES = ['Beach crew', 'Weekend sailors', 'Tide pool', 'Sunset club', 'Wave riders', 'Shell seekers'];
const SHELL_HEAD = () => `<svg viewBox="0 0 390 200" preserveAspectRatio="xMidYMin slice">${ART_DEFS}
  <rect width="390" height="200" fill="#fbf7ef"/>
  ${wash(70, 60, 160, 80, '#cdeee8', 0.5)}${wash(330, 100, 130, 90, '#fde3ea', 0.45)}${wash(200, 180, 220, 50, '#f6e4c8', 0.55)}
  <g class="sh-i" style="--d:5.0s;--dl:-0.0s">${star(338, 40, 0.5, 14, '#f7a991', '#e2735a', '#fff0ea')}</g>
  <g class="sh-i" style="--d:5.7s;--dl:-0.9s">${scallop(370, 112, 0.42, -18, '#d7ecfb', '#7fb2e0', '#3d7fc4')}</g>
  <g class="sh-i" style="--d:6.4s;--dl:-1.8s">${conch(306, 110, 0.4, -30, '#d7f0fb', '#6fb2dc', '#3c77a6')}</g>
  <g class="sh-i" style="--d:7.1s;--dl:-2.7s">${spiral(20, 26, 0.32, 0, '#fde8ef', '#f2a7bf', '#d86b90')}</g>
  <g class="sh-i" style="--d:5.2s;--dl:-3.6s">${scallop(150, 20, 0.3, 24, '#fff1dc', '#f2b06e', '#cf8440')}</g>
  <g class="sh-i" style="--d:5.9s;--dl:-4.5s">${star(250, 22, 0.28, -12, '#9fd7ef', '#4b9fd1', '#e7f8ff')}</g>
  <g class="sh-i" style="--d:6.6s;--dl:-0.4s">${dollar(36, 166, 0.34, 0, '#e7f6f0', '#a8dcc3', '#6fae96')}</g>
  <g class="sh-i" style="--d:7.3s;--dl:-1.3s">${scallop(100, 170, 0.36, -10, '#fde0e7', '#ee86a6', '#d65f86')}</g>
  <g class="sh-i" style="--d:5.4s;--dl:-2.2s">${star(160, 166, 0.3, 22, '#f7a991', '#e2735a', '#fff0ea')}</g>
  <g class="sh-i" style="--d:6.1s;--dl:-3.1s">${spiral(220, 170, 0.34, 10, '#d7ecfb', '#7fb2e0', '#3d7fc4')}</g>
  <g class="sh-i" style="--d:6.8s;--dl:-4.0s">${conch(284, 168, 0.32, -80, '#fbe3c8', '#e7a66a', '#b8743f')}</g>
  <g class="sh-i" style="--d:7.5s;--dl:-4.9s">${scallop(346, 170, 0.36, 8, '#efe4f8', '#b99be0', '#8f6cc4')}</g>
  <g class="sh-i" style="--d:6.6s;--dl:-2.2s"><g transform="translate(372 52)">${pearl(8)}</g></g>
</svg>`;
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
  save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5h3v13H8zM13 5.5h3v13h-3z" fill="currentColor"/></svg>',
  write: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19.5 7.5a2.1 2.1 0 0 0-3-3L5 16z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  reply: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6L4 12l6 6M4.5 12H14a6 6 0 0 1 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h6l-1 5.5 3.5 3.5v1.5h-11V12.5L10 9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 14v6.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  unpin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h6l-1 5.5 3.5 3.5v1.5h-11V12.5L10 9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 14v6.5M4 4l16 16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  unlock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  bellOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 9.6-4.8M18 11v5.5l1.5 1.5H8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0M4 4l16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  anchor: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.6" r="2.1" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 6.7V21M7.5 10h9" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M4 13.5c.4 4.2 3.8 7.5 8 7.5s7.6-3.3 8-7.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M2.6 15.4L4 13.2l2.1 1.6M21.4 15.4L20 13.2l-2.1 1.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  buoy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h8l-1.5-9h-5z" fill="#ff8f70" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.2 14.5h5.6" stroke="#fff" stroke-width="2"/><path d="M12 11V4M12 4l4 2-4 2" fill="#ffd36b" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  zz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M13 4h5l-5 6h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shellIc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5L3.6 9.4A9.6 9.6 0 0 1 12 3.5a9.6 9.6 0 0 1 8.4 5.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 20.5V3.6M12 20.5L7.4 4.6M12 20.5l4.6-15.9M12 20.5L4.4 7.4M12 20.5l7.6-13.1" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  starIc: '<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0 -44 L10 -14 L42 -14 L16 6 L26 38 L0 18 L-26 38 L-16 6 L-42 -14 L-10 -14 Z" fill="#f7a991" stroke="#e2735a" stroke-width="5" stroke-linejoin="round"/><circle r="4" fill="#fff" opacity=".7"/><circle cx="0" cy="-24" r="3" fill="#fff" opacity=".7"/><circle cx="22" cy="-7" r="3" fill="#fff" opacity=".7"/><circle cx="-22" cy="-7" r="3" fill="#fff" opacity=".7"/><circle cx="14" cy="20" r="3" fill="#fff" opacity=".7"/><circle cx="-14" cy="20" r="3" fill="#fff" opacity=".7"/></svg>',
  flip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  torch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  image: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  contacts: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="3" width="15" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="10" r="2.8" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M7.5 17.5a4.5 4.5 0 0 1 9 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  bottleIc: '<svg viewBox="0 0 24 32" aria-hidden="true"><rect x="8.5" y="1.5" width="7" height="5" rx="1.6" fill="#c28447" stroke="currentColor" stroke-width="1.6"/><path d="M9 6.5h6v3.5c0 1 4.5 3 4.5 7v9.5a3.5 3.5 0 0 1-3.5 3.5H8a3.5 3.5 0 0 1-3.5-3.5V17c0-4 4.5-6 4.5-7z" fill="rgba(159,230,214,.6)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8.5" y="15.5" width="7" height="10" rx="2.5" fill="#fff1cf" stroke="currentColor" stroke-width="1.2"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.5H15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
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

/** Add a friend, tide pool: a soft aqua wash with shells and starfish at the edges (behind the page)… */
const TIDE_BG = () => `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">${ART_DEFS}
  ${wash(80, 140, 140, 90, '#bfe8e6', 0.6)}${wash(330, 430, 120, 160, '#c9e6f7', 0.55)}${wash(120, 760, 180, 90, '#cdeee3', 0.6)}${wash(360, 80, 80, 60, '#fde3ea', 0.5)}
</svg>`;
/** …and a sandy floor with coral and shells at the very bottom of the page. */
const TIDE_FLOOR = () => `<svg viewBox="0 0 390 150" preserveAspectRatio="xMidYMax meet">${ART_DEFS}
  <path d="M0 150 V58 Q60 34 130 50 Q210 70 280 44 Q340 24 390 46 V150 Z" fill="#e3efe0" filter="url(#sa-wc2)" opacity=".95"/>
  ${coral(26, 76, 0.95, '#f49a7e', 3)}${coral(70, 86, 0.62, '#f7c3a8', 8, 4)}${coral(330, 76, 1.0, '#ee86a6', 6)}${coral(372, 90, 0.66, '#f9b7c8', 12, 4)}
  ${scallop(124, 106, 0.5, -12, '#fde0e7', '#ee86a6', '#d65f86')}${star(200, 118, 0.5, 20, '#9fd7ef', '#4b9fd1', '#e7f8ff')}${spiral(266, 112, 0.42, 0, '#fff1dc', '#f2b06e', '#cf8440')}
  ${conch(160, 76, 0.42, -70, '#d7f0fb', '#6fb2dc', '#3c77a6')}${dollar(236, 76, 0.34, 0, '#f3f7ee', '#c3dcc2', '#7fa88a')}</svg>`;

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
  setSaver(on) { this.saver = on; this.btn.classList.toggle('saver', on); this.el?.classList.toggle('saver', on); }

  /** Every frame from the app: tiny bubbles rise now and then; a new letter sends up a burst. */
  update(dt) {
    if (this.isOpen && this.stack.at(-1)?.page === 'all' && (this._allAt = (this._allAt || 0) - dt) <= 0) {
      this._allAt = 0.5;                                                  // a letter arrived while the list is open: that row glides to the top
      const now = this._unreadMap(), prev = this._allUnread || now, grew = Object.keys(now).filter(id => now[id] > (prev[id] || 0));
      this._allUnread = now;
      if (grew.length) { grew.forEach(id => { const f = this.friends.find(x => x.id === id); if (f) f._arrivedAt = Date.now(); }); this._allRefresh(grew); this._badge(); }
    }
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
    if (page === 'group' && this.stack.at(-1)?.page !== 'groupname') this._gDraft = null;   // a fresh start each time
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
    const fromScan = this.stack.at(-1)?.page === 'scan';
    if (fromScan) this._stopScan();
    if (this.stack.length <= 1) { this.close(); return; }
    this.stack.pop();
    if (fromScan && this.stack.at(-1)?.page === 'add') { this._surface(); return; }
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
    setTimeout(() => this._submitCode(code), this.reduce ? 0 : 700);
  }

  // --- data -----------------------------------------------------------------------------
  _load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    d = d && typeof d === 'object' ? d : {};
    d.groups ||= []; d.messages ||= {}; d.locks ||= {};   // locks: chat id → { level, salt, hash } (the code itself is never stored)
    // a demo request waiting for an answer, so the dashed card has something to show
    d.requests ||= [{ name: 'Maya', code: 'MYA4K2', at: Date.now() - 2 * DAY, via: 'code', color: '#f2b8c6', initials: 'MA' }];
    // requests to you (demo): from people on the map / with your link
    { const seen = new Set(); d.requests = d.requests.filter(r => { const k = (r.name || '').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); }   // (older versions could ask the same person twice)
    d.incoming ||= [{ id: 'sara', via: 'map', at: Date.now() - 3 * 3600000, mutual: ['aarav', 'willa'] }, { id: 'leo', via: 'link', at: Date.now() - DAY, mutual: [] }];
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

  _unreadMap() { const m = {}; for (const f of this.friends) m[f.id] = f.unread || 0; return m; }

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
      rows.push({ id: g.id, kind: 'group', who, name: g.name, g, at: last ? last.at : g.at,
        line: last ? (last.from === 'me' ? 'You: ' : '') + last.text : `Group created · ${who.length + 1} people` });
    }
    return rows.sort((a, b) => b.at - a.at);
  }

  // --- pages ----------------------------------------------------------------------------
  /** forward: true slides in from the right, false from the left, null redraws in place. */
  _render(forward) {
    const { page, arg } = this.stack.at(-1);
    let html = { list: () => this._list(), all: () => this._all(), settings: () => this._settings(), groupname: () => this._groupName(), groupmade: () => this._groupMade(arg), privacy: () => this._privacy(), notif: () => this._notif(), letters: () => this._lettersPage(), lockpick: () => this._lockPick(),
      locklevel: () => this._lockLevel(), lockcode: () => this._lockCode(arg), group: () => this._group(), add: () => this._add(arg), thread: () => this._thread(arg), scan: () => this._scan() }[page]();
    const anim = forward == null ? '' : forward ? 'in-fwd' : 'in-back';
    // the list and the threads sit in a frosted glass sheet over the live ocean (tap the sea above it,
    // or drag the handle down, to close; drag it up for the full height); the rest are full pages
    const sheet = page === 'thread';
    this.el.className = 'chats page-' + page + (sheet ? ' sheet-mode' : '') + (this.saver ? ' saver' : '');
    this.el.innerHTML = sheet
      ? `<div class="c-sky" data-act="back" aria-hidden="true"></div>
         <div class="c-sheet full${forward === true && !this._noRise ? ' rise' : ''}">
           <div class="c-page ${anim}">${html}</div></div>`
      : `<div class="c-page ${anim}">${html}</div>`;
    if (page === 'add') { this._drawQR(); this._wireAdd(arg); }
    if (page === 'add' || page === 'all') this._wireLane();
    if (page === 'all') { this._wireAll(); this._allUnread = this._unreadMap(); }
    if (page === 'lockcode') this._wireLockCode();
    if (['settings', 'privacy', 'notif', 'letters'].includes(page)) this._wireSettings();
    if (['group', 'groupname', 'groupmade'].includes(page)) this._wireGroup();
    if (page === 'list' && this._freshG) setTimeout(() => { this._freshG = null; }, 2500);
    if (page === 'locklevel') this._wirePreviews();
    if (page === 'list') requestAnimationFrame(() => this._layoutBubbles()); else this._bubs = null;
    if (page === 'scan') this._startScan();
    if (page === 'thread') { const m = this.el.querySelector('.c-msgs'); if (m) m.scrollTop = m.scrollHeight; this._wireThread(); }
  }

  /** The bubbles screen: every chat a glass bubble drifting on the sea (bigger = more waiting),
   *  plus two bubbles for "New group" and "Add friend"; "All chats" opens the full list. */
  _list() {
    const chats = this._chats();
    const wander = () => `--wd:${(5 + Math.random() * 3).toFixed(2)}s;--wx:${(Math.random() * 10 - 5).toFixed(1)}px;--wy:${(4 + Math.random() * 4).toFixed(1)}px;--wdl:${(-Math.random() * 6).toFixed(2)}s`;
    const bub = c => {
      const n = c.unread || 0, r = Math.round(Math.min(66, c.kind === 'group' ? 38 : 30 + 9 * Math.sqrt(n)));
      const inner = c.kind === 'group' ? (c.g?.photo ? `<span class="c-gbub" style="--gc:${esc(c.g.color || '#8fd3e8')}"><img src="${c.g.photo}" alt=""></span>` : c.g?.emoji ? `<span class="c-gbub" style="--gc:${esc(c.g.color || '#8fd3e8')}">${c.g.emoji}</span>` : `<span class="c-bgroup">${IC.group}</span>`) : avatar(c.who[0]);
      return `<button type="button" class="c-bub${n ? ' waiting' : ''}${c.id === this._freshG ? ' fresh' : ''}${this.data.locks[c.id] ? ' frost' : ''}" data-chat="${c.id}" data-r="${r}" style="--r:${r}px;${wander()}" aria-label="${esc(c.name)}${n ? `, ${n} waiting` : ''}">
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
  // --- settings -------------------------------------------------------------------------
  /** Saved preferences (on this device, with the chats). */
  get S() {
    const d = { readReceipts: true, findMe: 'fof', showMap: true, showOnline: true, lockLevel: 'medium', nLetters: true, nRequests: true, nChats: 'friends', quietOn: true, qFrom: 22, qTo: 7, sendKind: 'plane', status: 'Off to the beach 🌊', sign: '' };
    return (this.data.settings = { ...d, ...(this.data.settings || {}) });
  }
  _setS(k, v) { this.S; this.data.settings[k] = v; this._save(); }
  _soundOn() { try { return localStorage.getItem('ocean.muted') !== '1'; } catch { return true; } }
  _hourTxt(h) { const m = Math.round((h % 1) * 60), H = Math.floor(h) % 24, h12 = H % 12 || 12; return `${h12}${m ? ':' + String(m).padStart(2, '0') : ''} ${H < 12 ? 'AM' : 'PM'}`; }
  _quietTxt() { const S = this.S; return S.quietOn ? `Quiet ${this._hourTxt(S.qFrom)} – ${this._hourTxt(S.qTo)}` : 'Quiet tide off'; }

  /** One settings row: a switch (the whole row toggles), a link to a page (›), or a value. */
  _stRow(o) {
    const ic = o.icon ? `<span class="st-ic" style="--ic:${o.color}">${o.icon}</span>` : '';
    const tx = `<span class="st-tx"><b>${o.label}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span>`;
    const k = esc(((o.k || '') + ' ' + o.label + ' ' + (o.sub || '')).toLowerCase());
    if (o.sw != null) return `<button type="button" class="st-it" role="switch" aria-checked="${!!o.sw}" data-act="stsw" data-key="${o.key}" data-k="${k}">${ic}${tx}<span class="st-sw" aria-hidden="true"><i></i></span></button>`;
    return `<button type="button" class="st-it" data-act="${o.act || 'stgo'}" ${o.page ? `data-page="${o.page}"` : ''} data-k="${k}">${ic}${tx}${o.val != null ? `<span class="st-val">${o.val}</span>` : ''}<span class="st-ch" aria-hidden="true">›</span></button>`;
  }

  /** Settings home: you at the top, then Privacy · Letters & notifications · The ocean, as glass
   *  cards; each row shows what it's set to; search filters the rows. */
  _settings() {
    const S = this.S, nLocked = Object.keys(this.data.locks).length, find = { everyone: 'Everyone', fof: 'Friends of friends', code: 'Code only' }[S.findMe];
    const I = SIC;
    return `
      <div class="c-tide" aria-hidden="true">${TIDE_BG()}</div>
      <div class="c-scroll pad st">
        <h1 class="c-title st-title">Settings</h1>
        <label class="st-search">${IC.search}<input type="search" placeholder="Search settings" aria-label="Search settings" autocomplete="off" enterkeyhint="search"></label>
        <div class="st-prof">${avatar(ME)}
          <span class="st-pn"><b>${esc(ME.name)}</b><small>${esc(this.handle)} · ${esc(ME.city || '')}</small>
            <button type="button" class="st-status" data-act="ststatus" aria-label="Your status: ${esc(S.status || 'none')}. Tap to change">${esc(S.status || 'Add a status')}</button></span>
          <button type="button" class="st-qr" data-act="stmycode" aria-label="My code">${I.qr}</button></div>
        <div class="st-groups">
          <section class="st-g"><p class="st-sec">Privacy</p><div class="st-card">
            ${this._stRow({ icon: IC.lock, color: '#0f3a54', label: 'Bubble lock', sub: nLocked ? `${nLocked} chat${nLocked > 1 ? 's' : ''} locked` : 'No chats locked', page: 'privacy', k: 'lock code face id fingerprint level' })}
            ${this._stRow({ icon: I.pin, color: '#3d7fc4', label: 'Who can find me', sub: `${find} · ${S.showMap ? 'city only on the map' : 'hidden from the map'}`, page: 'privacy', k: 'map online location blocked find discover' })}
            ${this._stRow({ icon: IC.check, color: '#2a8a68', label: 'Read receipts', sub: 'Let friends see when you\'ve read', sw: S.readReceipts, key: 'readReceipts', k: 'seen read' })}
          </div></section>
          <section class="st-g"><p class="st-sec">Letters &amp; notifications</p><div class="st-card">
            ${this._stRow({ icon: IC.planeIc, color: '#e07a5f', label: 'Letters &amp; bottles', val: S.sendKind === 'bottle' ? 'Bottle' : 'Paper plane', page: 'letters', k: 'plane bottle signature sign send' })}
            ${this._stRow({ icon: I.moon, color: '#7a6bd0', label: 'Notifications', sub: this._quietTxt(), page: 'notif', k: 'quiet hours tide alerts muted requests messages' })}
          </div></section>
          <section class="st-g"><p class="st-sec">The ocean</p><div class="st-card">
            ${this._stRow({ icon: I.wave, color: '#4bb3c8', label: 'Calm mode', sub: 'Fewer shells, gentler motion', sw: !!this._calmOn(), key: 'calm', k: 'motion shells coral reduce' })}
            ${this._stRow({ icon: I.sound, color: '#d6a43a', label: 'Sounds &amp; haptics', sub: 'Plops, waves and little buzzes', sw: this._soundOn(), key: 'sound', k: 'audio music vibrate haptics' })}
          </div></section>
          <p class="st-none" hidden>No settings match.</p>
        </div>
      </div>
      <button type="button" class="c-round st-dock" data-act="back" aria-label="Back">${IC.back}</button>`;
  }
  _calmOn() { if (this._calm == null) { let v = null; try { v = localStorage.getItem('ocean.calm'); } catch {} this._calm = v == null ? this.reduce : v === '1'; } return this._calm; }

  _stHead(title) {
    return `<div class="c-tide" aria-hidden="true">${TIDE_BG()}</div>
      <div class="st-hd"><button type="button" class="st-back" data-act="back" aria-label="Back">${IC.back}</button><h1>${title}</h1></div>`;
  }

  /** Privacy: lock a chat right on its bubble (tap → it frosts over; tap a locked one to take the lock
   *  off), how hard new locks are, Face ID, who can find you, the map and the online dot. */
  _privacy() {
    const S = this.S, chats = this._chats().slice(0, 7);
    const spots = [[4, 10, 74], [28, 82, 58], [50, 12, 66], [74, 78, 58], [7, 128, 54], [52, 150, 52], [79, 168, 46]];
    const L = [['easy', 'Gentle', '8 letters · 4 numbers', 4], ['medium', 'Deep', '13 letters · 6 numbers', 6], ['hard', 'Abyss', 'every letter and number', 8]];
    const lockB = (c, k) => { const [x, y, d] = spots[k], lk = !!this.data.locks[c.id];
      return `<button type="button" class="st-bb${lk ? ' locked' : ''}" data-act="stlock" data-id="${esc(c.id)}" style="left:${x}%;top:${y}px;--d:${d}px;--k:${k}" aria-label="${esc(c.name)}: ${lk ? 'locked. Tap to remove the lock' : 'tap to lock'}">
        ${c.kind === 'group' ? (c.g?.emoji ? this._gFace(c.g) : `<span class="c-av"><b>${esc(c.name.slice(0, 2).toUpperCase())}</b></span>`) : avatar(c.who[0])}<i class="st-frost" aria-hidden="true"></i><em class="st-lk" aria-hidden="true">${IC.lock}</em><small>${esc(c.name)}</small></button>`; };
    return `${this._stHead('Privacy')}
      <div class="c-scroll pad st st-sub">
        <p class="st-sec">Bubble lock</p>
        <div class="st-sea" style="height:${chats.length > 4 ? 236 : 176}px">${chats.map(lockB).join('')}</div>
        <p class="st-hint">Tap a bubble to lock it — tap a locked one to take the lock off.</p>
        <div class="st-lv" role="radiogroup" aria-label="How hard new locks are">${L.map(([id, n, d, dots]) => `<button type="button" role="radio" aria-checked="${S.lockLevel === id}" class="${S.lockLevel === id ? 'on' : ''}" data-act="stlevel" data-level="${id}"><span class="st-dots">${'<i></i>'.repeat(dots)}</span><b>${n}</b><small>${d}</small></button>`).join('')}</div>
        <div class="st-card c-bio" hidden style="margin-top:10px"><button type="button" class="st-it" role="switch" aria-checked="${!!this.data.bio}" data-act="stbio"><span class="st-ic" style="--ic:#0f3a54">${SIC.face}</span><span class="st-tx"><b>Unlock with Face ID</b><small>The bubbles stay as the backup</small></span><span class="st-sw" aria-hidden="true"><i></i></span></button></div>
        <p class="st-sec">Who can find me</p>
        <div class="st-seg" role="radiogroup" aria-label="Who can find me">${[['everyone', 'Everyone'], ['fof', 'Friends of friends'], ['code', 'Code only']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${S.findMe === v}" data-act="stfind" data-v="${v}">${n}</button>`).join('')}</div>
        <p class="st-hint">${S.findMe === 'code' ? 'Only people with your invite code can add you.' : 'Others see your city — never your exact spot.'}</p>
        <div class="st-card" style="margin-top:12px">
          ${this._stRow({ label: 'Show me on the map', sw: S.showMap, key: 'showMap' })}
          ${this._stRow({ label: 'Show when I\'m online', sub: 'The green dot on your bubble', sw: S.showOnline, key: 'showOnline' })}
          ${this._stRow({ label: 'Blocked people', val: 'None', act: 'stblocked' })}
        </div>
      </div>`;
  }

  /** Notifications: the quiet tide (drag 🌙 and ☀️ round a 24-hour ring), what you hear about, muted
   *  chats (unmute from here), and a preview of how one will look. */
  _notif() {
    const S = this.S, muted = (this.data.mutes || []).map(id => this._chats().find(c => c.id === id)).filter(Boolean);
    return `${this._stHead('Notifications')}
      <div class="c-scroll pad st st-sub">
        <div class="st-secrow"><p class="st-sec">Quiet tide</p><button type="button" class="st-mini" role="switch" aria-checked="${S.quietOn}" data-act="stsw" data-key="quietOn" aria-label="Quiet tide"><span class="st-sw" aria-hidden="true"><i></i></span></button></div>
        <div class="st-dial${S.quietOn ? '' : ' off'}">${this._dialSVG()}<div class="st-dc" aria-live="polite"></div></div>
        <p class="st-sec">Tell me about</p>
        <div class="st-card">
          ${this._stRow({ icon: IC.planeIc, color: '#e07a5f', label: 'New letters &amp; bottles', sw: S.nLetters, key: 'nLetters' })}
          ${this._stRow({ icon: SIC.addp, color: '#3d7fc4', label: 'Friend requests', sw: S.nRequests, key: 'nRequests' })}
          ${this._stRow({ icon: SIC.msg, color: '#4bb3c8', label: 'Chat messages', val: { all: 'Everyone', friends: 'Friends', off: 'Off' }[S.nChats], act: 'stchats' })}
          ${this._stRow({ icon: IC.bellOff, color: '#8a97a3', label: 'Muted chats', val: String(muted.length), act: 'stmuted' })}
          <div class="st-muted" hidden>${muted.length ? muted.map(c => `<div class="st-mrow">${c.kind === 'group' ? '' : avatar(c.who[0], 'sm')}<span>${esc(c.name)}</span><button type="button" data-act="stunmute" data-id="${esc(c.id)}">Unmute</button></div>`).join('') : '<p class="st-hint">No muted chats.</p>'}</div>
        </div>
        <div class="st-prev" aria-live="polite"></div>
      </div>`;
  }
  _dialSVG() {
    return `<svg viewBox="-24 -24 298 298" role="group" aria-label="Quiet hours">
      <defs><linearGradient id="st-nt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b4fa6"/><stop offset="1" stop-color="#0f3a54"/></linearGradient></defs>
      <circle cx="125" cy="125" r="100" fill="none" stroke="rgba(15,58,84,.09)" stroke-width="22"/>
      ${Array.from({ length: 24 }, (_, h) => { const a = h / 24 * Math.PI * 2, r1 = 84, r2 = h % 6 ? 80 : 76; return `<line x1="${(125 + r1 * Math.sin(a)).toFixed(1)}" y1="${(125 - r1 * Math.cos(a)).toFixed(1)}" x2="${(125 + r2 * Math.sin(a)).toFixed(1)}" y2="${(125 - r2 * Math.cos(a)).toFixed(1)}" stroke="rgba(15,58,84,.18)" stroke-width="1.5"/>`; }).join('')}
      <path class="st-arc" fill="none" stroke="url(#st-nt)" stroke-width="22" stroke-linecap="round"/>
      <g font-family="Figtree, system-ui" font-size="12" font-weight="700" fill="#6a8394" text-anchor="middle"><text x="125" y="-8">12 AM</text><text x="255" y="129">6 AM</text><text x="125" y="268">12 PM</text><text x="-5" y="129">6 PM</text></g>
      <g class="st-h" data-h="qFrom" tabindex="0" role="slider" aria-label="Quiet from" aria-valuemin="0" aria-valuemax="23.5"><circle r="17" fill="#fff" stroke="#0f3a54" stroke-width="2"/><text y="5.5" text-anchor="middle" font-size="15">🌙</text></g>
      <g class="st-h" data-h="qTo" tabindex="0" role="slider" aria-label="Quiet until" aria-valuemin="0" aria-valuemax="23.5"><circle r="17" fill="#fff" stroke="#0f3a54" stroke-width="2"/><text y="5.5" text-anchor="middle" font-size="15">☀️</text></g>
    </svg>`;
  }
  _drawDial() {
    const box = this.el.querySelector('.st-dial'); if (!box) return;
    const S = this.S, P = h => { const a = h / 24 * Math.PI * 2; return [125 + 100 * Math.sin(a), 125 - 100 * Math.cos(a)]; };
    const [x1, y1] = P(S.qFrom), [x2, y2] = P(S.qTo), span = ((S.qTo - S.qFrom) % 24 + 24) % 24;
    box.querySelector('.st-arc').setAttribute('d', span ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} A 100 100 0 ${span > 12 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}` : '');
    for (const g of box.querySelectorAll('.st-h')) { const [x, y] = P(S[g.dataset.h]); g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); g.setAttribute('aria-valuenow', S[g.dataset.h]); g.setAttribute('aria-valuetext', this._hourTxt(S[g.dataset.h])); }
    const hrs = span % 1 ? `${Math.floor(span)}½` : span;
    box.querySelector('.st-dc').innerHTML = S.quietOn ? `<div><b>${hrs} h</b><small>${this._hourTxt(S.qFrom)} – ${this._hourTxt(S.qTo)}<br>letters wait quietly</small></div>` : `<div><b>Off</b><small>You'll hear about<br>letters any time</small></div>`;
    this._drawPreview();
  }
  _inQuiet(d = new Date()) { const S = this.S; if (!S.quietOn) return false; const h = d.getHours() + d.getMinutes() / 60; return S.qFrom < S.qTo ? h >= S.qFrom && h < S.qTo : h >= S.qFrom || h < S.qTo; }
  _drawPreview() {
    const p = this.el.querySelector('.st-prev'); if (!p) return;
    const S = this.S, f = this.friends[0]?.name || 'Willa';
    p.innerHTML = !S.nLetters ? `<span class="st-pe">🔕</span><span>Preview<small>New letters arrive silently</small></span>`
      : this._inQuiet() ? `<span class="st-pe">🌙</span><span>Preview · quiet tide now<small>“${esc(f)} sent you a bottle” waits until ${this._hourTxt(S.qTo)}</small></span>`
      : `<span class="st-pe">🍾</span><span>Preview<small>“${esc(f)} sent you a bottle 🌊”</small></span>`;
  }
  _wireDial() {
    const box = this.el.querySelector('.st-dial'); if (!box) return;
    const svg = box.querySelector('svg'); let drag = null;
    const hourAt = e => { const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let a = Math.atan2(e.clientX - cx, cy - e.clientY); if (a < 0) a += Math.PI * 2; return (Math.round(a / (Math.PI * 2) * 48) % 48) / 2; };
    const set = (k, h) => { if (this.S[k] === h) return; this.data.settings[k] = h; this._drawDial(); try { navigator.vibrate?.(3); } catch {} };
    for (const g of box.querySelectorAll('.st-h')) {
      g.addEventListener('pointerdown', e => { if (!this.S.quietOn) return; e.preventDefault(); drag = g.dataset.h; g.classList.add('drag'); svg.setPointerCapture?.(e.pointerId); });
      g.addEventListener('keydown', e => { const d = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key]; if (d == null) return; e.preventDefault(); set(g.dataset.h, ((this.S[g.dataset.h] + d) % 24 + 24) % 24); this._save(); });
    }
    svg.addEventListener('pointermove', e => { if (drag) set(drag, hourAt(e)); });
    const up = () => { if (!drag) return; box.querySelector('.st-h.drag')?.classList.remove('drag'); drag = null; this._save(); this.audio?.plop?.(1); };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    this._drawDial();
  }

  /** Letters & bottles: what you start with, and how you sign. */
  _lettersPage() {
    const S = this.S;
    return `${this._stHead('Letters &amp; bottles')}
      <div class="c-scroll pad st st-sub">
        <p class="st-sec">Put first in the picker</p>
        <div class="st-kinds" role="radiogroup" aria-label="Put first in the picker">
          ${[['plane', 'Paper plane', 'Flies to one friend', IC.planeIc], ['bottle', 'Bottle', 'Drifts to one or more', IC.bottleIc]].map(([v, n, d, ic]) => `<button type="button" role="radio" aria-checked="${S.sendKind === v}" data-act="stkind" data-v="${v}"><span class="st-kic">${ic}</span><b>${n}</b><small>${d}</small></button>`).join('')}
        </div>
        <p class="st-sec">Sign my letters</p>
        <label class="st-card st-sign"><span class="st-signp">— </span><input type="text" maxlength="40" value="${esc(S.sign || '')}" placeholder="${esc(ME.name)}" aria-label="Sign your letters as"></label>
        <p class="st-hint">Shown at the bottom of every letter you write.</p>
      </div>`;
  }

  /** Search: rows that match stay, the rest (and empty groups) fold away. */
  _wireSettings() {
    const inp = this.el.querySelector('.st-search input');
    inp?.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase(); let any = false;
      for (const g of this.el.querySelectorAll('.st-g')) {
        let n = 0; for (const r of g.querySelectorAll('.st-it')) { const on = !q || r.dataset.k.includes(q); r.hidden = !on; n += on; }
        g.hidden = !n; any ||= !!n;
      }
      this.el.querySelector('.st-none').hidden = any;
    });
    const sign = this.el.querySelector('.st-sign input');
    sign?.addEventListener('change', () => { this._setS('sign', sign.value.trim()); this._pillToast(`${IC.check}<span>Saved</span>`); });
    if (this.stack.at(-1)?.page === 'privacy') this._wireBio();
    this._wireDial();
  }

  /** A switch flipped: it saves straight away (a plop and a little buzz), no Save button. */
  _stToggle(btn) {
    const k = btn.dataset.key, on = btn.getAttribute('aria-checked') !== 'true';
    btn.setAttribute('aria-checked', String(on));
    if (k === 'calm') { this._calm = on; try { localStorage.setItem('ocean.calm', on ? '1' : '0'); } catch {} this.el.classList.toggle('calm', on); }
    else if (k === 'sound') { this.onSound?.(on); try { localStorage.setItem('ocean.muted', on ? '0' : '1'); } catch {} }
    else this._setS(k, on);
    if (k === 'quietOn') { this.el.querySelector('.st-dial')?.classList.toggle('off', !on); this._drawDial(); }
    if (k === 'nLetters') this._drawPreview();
    if (k !== 'sound' || on) this.audio?.plop?.(on ? 2 : 0);
    try { navigator.vibrate?.(on ? 6 : 4); } catch {}
  }

  /** Status on your profile card: tap to type a new one. */
  _editStatus(btn) {
    const inp = document.createElement('input'); inp.className = 'st-statusin'; inp.maxLength = 40; inp.value = this.S.status || ''; inp.placeholder = 'What are you up to?'; inp.setAttribute('aria-label', 'Your status');
    btn.replaceWith(inp); inp.focus(); inp.select();
    let fin = false; const done = () => { if (fin || !inp.isConnected) return; fin = true; this._setS('status', inp.value.trim()); const b = document.createElement('button'); b.type = 'button'; b.className = 'st-status'; b.dataset.act = 'ststatus'; b.textContent = this.S.status || 'Add a status'; inp.replaceWith(b); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { inp.value = this.S.status; done(); } });
    inp.addEventListener('blur', done);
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
    const sw = row.querySelector('input'); if (!sw) return;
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
        setTimeout(() => { this.stack = [{ page: 'list' }, { page: 'settings' }, { page: 'privacy' }]; this._render(false); this._pillToast(`${IC.lock}<span>Locked</span>`); }, 700);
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
      b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && i === 0 && this._onCodeEmpty) { e.preventDefault(); this._onCodeEmpty(); return; } if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); check(); } });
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
  /** All chats — simple and calm: the turtle bay at the top, then a soft sheet with "New letters" (an
   *  envelope per friend who's written) and "Conversations"; a bottom dock (back · search · write).
   *  Tap an envelope (or hold a row) for the letter view: Write back · Chat · Pin · Mute · Lock. */
  _all() {
    this._allFilter ||= 'all';
    const tab = (k, l) => `<button type="button" class="al-tab${this._allFilter === k ? ' on' : ''}" role="tab" aria-selected="${this._allFilter === k}" data-act="allfilter" data-f="${k}">${l}</button>`;
    return `
      <svg class="c-artdefs" width="0" height="0" aria-hidden="true">${ART_DEFS}</svg>
      <div class="c-bay" aria-hidden="true"><div class="cb-img"></div><div class="cb-caus a"></div><div class="cb-caus b"></div>
        ${[[22, 0, 46, 0], [62, 1, 58, -21], [40, 2, 52, -38]].map(([x, k, d, dl]) => `<div class="cb-t" style="left:${x}%;--d:${d}s;--dl:${dl}s"><img class="sh" src="/sea/turtle${k}.png" alt=""><img src="/sea/turtle${k}.png" alt=""></div>`).join('')}</div>
      <div class="al-scrim" aria-hidden="true"></div>
      <header class="al-hd"><h1>All chats</h1><p class="al-sum">${this._allSummary()}</p></header>
      <div class="al-sheet c-allsc">
        <div class="al-grab" aria-hidden="true"></div>
        <div class="al-tabs" role="tablist" aria-label="Show">${tab('all', 'All')}${tab('unread', 'Unread')}${tab('groups', 'Groups')}${tab('locked', 'Locked')}</div>
        <div class="al-body">${this._allBody(true)}</div>
      </div>
      <div class="al-dock">
        <button type="button" class="al-db" data-act="back" aria-label="Back">${IC.back}</button>
        <label class="al-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 15.5L20 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <input type="search" placeholder="Search" aria-label="Search chats" autocomplete="off" value="${esc(this._allQuery || '')}"></label>
        <button type="button" class="al-db w" data-act="letter" aria-label="Write a letter">${IC.write}</button>
      </div>`;
  }

  _allSummary() {
    const n = this.friends.reduce((s, f) => s + (f.unread || 0), 0), w = this.data.requests.length;
    return `${n ? `${n} new letter${n > 1 ? 's' : ''}` : 'All caught up'}${w ? ` · <button type="button" class="al-wait" data-act="waitall">${w} waiting</button>` : ''}`;
  }

  _allChats() {
    const pins = this.data.pins ||= [], mutes = this.data.mutes ||= [];
    return this._chats().map(c => ({ ...c, at: Math.max(c.at, c.who[0]?._arrivedAt || 0), locked: !!this.data.locks[c.id], pinned: pins.includes(c.id), muted: mutes.includes(c.id) }));
  }

  /** The sheet's content for the current tab / search. */
  _allBody(arrive = false) {
    const q = (this._allQuery || '').trim().toLowerCase(), F = this._allFilter || 'all';
    const all = this._allChats(), sort = L => L.sort((a, b) => (b.pinned - a.pinned) || (b.at - a.at));
    const empty = (t, add) => `<div class="al-empty"><p>${t}</p>${add ? '<button type="button" class="al-pill" data-act="add">Add a friend</button>' : ''}</div>`;
    if (q) {
      const hits = sort(all.filter(c => c.name.toLowerCase().includes(q) || (!c.locked && c.line.toLowerCase().includes(q))));
      return hits.length ? `<div class="al-list">${hits.map((c, i) => this._allRow(c, i, arrive, q)).join('')}</div>` : empty('No one by that name', true);
    }
    const shelfOn = F === 'all' || F === 'unread';
    const letters = all.filter(c => c.kind === 'friend' && c.unread && !c.locked).sort((a, b) => b.at - a.at);
    let list = all.filter(c => !(shelfOn && letters.includes(c)));
    if (F === 'unread') list = list.filter(c => c.unread); else if (F === 'groups') list = list.filter(c => c.kind === 'group'); else if (F === 'locked') list = list.filter(c => c.locked);
    sort(list);
    let html = '';
    if (shelfOn && letters.length) html += `<p class="al-lbl">New letters</p><div class="al-shelf">${letters.map((c, i) => this._allEnv(c, i, arrive)).join('')}</div>`;
    if (list.length) html += `<p class="al-lbl">${F === 'groups' ? 'Groups' : F === 'locked' ? 'Locked' : 'Conversations'}</p><div class="al-list">${list.map((c, i) => this._allRow(c, i, arrive)).join('')}</div>`;
    return html || empty(F === 'unread' ? 'All caught up' : F === 'groups' ? 'No groups yet' : F === 'locked' ? 'No locked chats' : 'Nothing here yet');
  }

  /** A new letter: a soft envelope — a folded flap, a single coral dot, their face, name and count. */
  _allEnv(c, i, arrive) {
    const f = c.who[0], n = c.unread;
    return `<button type="button" class="al-env${n > 1 ? ' many' : ''}${arrive ? ' arrive' : ''}" data-letter-of="${c.id}" style="--i:${i}" aria-label="${esc(f.name)}, ${n} new letter${n > 1 ? 's' : ''}${f.online ? ', on the ocean now' : ''}">
      <i class="al-under" aria-hidden="true"></i><span class="al-eb"><i class="al-fl" aria-hidden="true"></i><i class="al-dot" aria-hidden="true"></i>
      <span class="al-who">${avatar(f, 'sm')}<b>${esc(f.name)}</b><small>${n} letter${n > 1 ? 's' : ''}</small></span></span></button>`;
  }

  /** A conversation: photo (green dot when they're on the ocean), name, last line, date. Swipe for
   *  pin / lock / mute; hold for the letter view. Quiet ones (read, 3+ days) grow a little ocean grass. */
  _allRow(c, i, arrive, q = '') {
    const f = c.kind === 'friend' ? c.who[0] : null, msgs = this.data.messages[c.id] || [];
    const hl = name => { if (!q) return esc(name); const k = name.toLowerCase().indexOf(q); return k < 0 ? esc(name) : esc(name.slice(0, k)) + `<mark>${esc(name.slice(k, k + q.length))}</mark>` + esc(name.slice(k + q.length)); };
    const line = c.locked ? 'Locked' : c.unread && !msgs.length ? `${c.unread} new letter${c.unread > 1 ? 's' : ''}` : !msgs.length && f ? (f.lastLetter ? f.lastLetter : 'You threw a letter') : c.line;
    const av = c.kind === 'group' && c.g?.emoji ? `<span class="al-avw">${this._gFace(c.g)}</span>` : c.kind === 'group' ? `<span class="c-stack">${c.who.slice(0, 2).map(p => avatar(p, 'sm')).join('')}</span>` : `<span class="al-avw">${avatar(f)}${f.online ? '<i class="al-on" aria-hidden="true"></i>' : ''}</span>`;
    const quiet = !c.unread && Date.now() - c.at > 3 * DAY;
    const label = `${c.name}${c.unread ? `, ${c.unread} unread` : ''}${f?.online ? ', on the ocean now' : ''}${c.locked ? ', locked' : ''}${c.pinned ? ', pinned' : ''}${c.muted ? ', muted' : ''}`;
    return `<div class="al-row${arrive ? ' arrive' : ''}" data-row="${c.id}" style="--i:${i}">
      <div class="al-acts" aria-hidden="true">
        <button type="button" data-act="pin" data-id="${c.id}" tabindex="-1" aria-label="${c.pinned ? 'Unpin' : 'Pin'}">${c.pinned ? IC.unpin : IC.pin}</button>
        <button type="button" data-act="lockchat" data-id="${c.id}" tabindex="-1" aria-label="${c.locked ? 'Unlock' : 'Lock'}">${c.locked ? IC.unlock : IC.lock}</button>
        <button type="button" data-act="mute" data-id="${c.id}" tabindex="-1" aria-label="${c.muted ? 'Unmute' : 'Mute'}">${c.muted ? IC.bell : IC.bellOff}</button></div>
      <button type="button" class="al-r${c.unread ? ' unread' : ''}${c.locked ? ' locked' : ''}" data-chat="${c.id}" aria-label="${esc(label)}">
        ${quiet ? seagrass([...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0)) : ''}${av}
        <span class="al-m"><span class="al-t"><b>${hl(c.name)}</b>${c.pinned ? `<i class="al-tag">${IC.pin}</i>` : ''}${c.muted ? `<i class="al-tag">${IC.bellOff}</i>` : ''}<span class="al-when">${ago(c.at)}</span></span>
          <small>${c.locked ? `<i class="al-tag">${IC.lock}</i>` : ''}${esc(line)}</small></span>${c.unread ? '<i class="al-udot" aria-hidden="true"></i>' : ''}</button></div>`;
  }

  /** Re-draw the sheet (a tab, a search, a pin, a letter read or arrived). */
  _allRefresh(changed) {
    const body = this.el.querySelector('.al-body'); if (!body) return;
    body.innerHTML = this._allBody(false);
    const sum = this.el.querySelector('.al-sum'); if (sum) sum.innerHTML = this._allSummary();
    this._wireAll();
    if (changed && !this.reduce) for (const id of changed) this.el.querySelector(`.al-env[data-letter-of="${CSS.escape(id)}"]`)?.classList.add('arrive');
  }

  /** Search in the dock; swipe a row for pin / lock / mute; hold a row for the letter view. */
  _wireAll() {
    const sc = this.el.querySelector('.al-sheet'); if (!sc) return;
    const inp = this.el.querySelector('.al-search input');
    if (inp && !inp._wired) { inp._wired = true; inp.addEventListener('input', () => { this._allQuery = inp.value; this._allRefresh(); }); }
    for (const w of sc.querySelectorAll('.al-row')) {
      if (w._wired) continue; w._wired = true;
      const row = w.querySelector('.al-r'); let d = null, holdT = 0;
      row.addEventListener('pointerdown', e => {
        d = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: w._open ? -168 : 0, moved: false };
        clearTimeout(holdT); holdT = setTimeout(() => { if (d && !d.moved) { d = null; this._suppress = performance.now(); this._letterView(w.dataset.row, row); } }, 480);
      });
      row.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) > 8) { clearTimeout(holdT); if (Math.abs(dx) > Math.abs(dy)) { d.moved = true; w.classList.add('swiping'); row.setPointerCapture?.(e.pointerId); row.style.transition = 'none'; } else { d = null; return; } }
        if (d.moved) row.style.transform = `translateX(${Math.max(-184, Math.min(0, d.x0 + dx))}px)`;
      });
      const close = o => { o._open = false; o.querySelector('.al-r').style.transform = ''; setTimeout(() => { if (!o._open) o.classList.remove('swiping'); }, 260); };
      const up = e => {
        clearTimeout(holdT);
        if (!d || e.pointerId !== d.id) return;
        const moved = d.moved, x = d.x0 + (e.clientX - d.x); d = null; row.style.transition = '';
        if (!moved) { if (w._open) { this._suppress = performance.now(); close(w); } return; }
        this._suppress = performance.now();
        for (const o of sc.querySelectorAll('.al-row')) if (o !== w && o._open) close(o);
        if (x < -60) { w._open = true; row.style.transform = 'translateX(-168px)'; } else close(w);
      };
      row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
      row.addEventListener('contextmenu', e => { e.preventDefault(); this._letterView(w.dataset.row, row); });
    }
  }

  /** Tap an envelope: its flap folds back, then the letter opens out of it. */
  _openEnvelope(el) {
    if (this.reduce) { this._letterView(el.dataset.letterOf, el); return; }
    el.classList.add('opening'); this.audio?.rustle?.(); try { navigator.vibrate?.(6); } catch {}
    setTimeout(() => this._letterView(el.dataset.letterOf, el), 240);
  }

  /** The letter view: one card in a reading serif, the friend's face, where and when; Write back, and
   *  Chat · Pin · Mute · Lock underneath. Closing marks their letters read. */
  _letterView(id, fromEl) {
    this.el.querySelector('.al-lv')?.remove();
    const f = this.friends.find(x => x.id === id), g = this.data.groups.find(x => x.id === id), msgs = this.data.messages[id] || [];
    const theirs = msgs.filter(m => m.letter && m.from !== 'me').map(m => m.text).filter(Boolean);
    const pages = f ? [...(f.lastLetter ? [f.lastLetter] : []), ...theirs] : [msgs.at(-1)?.text || `${g?.name} — ${(g?.members.length || 0) + 1} people`];
    if (!pages.length) pages.push(msgs.at(-1)?.text || 'A letter on the waves');
    const name = f?.name || g?.name || '', more = f && f.unread > pages.length ? f.unread - pages.length : 0;
    const when = f ? (f.unread ? `${f.city || ''}${f.city ? ' · ' : ''}${ago(Date.now() - (f.lastWrote || 1) * DAY)} ago` : `${f.city || ''}`) : `${(g?.members.length || 0) + 1} people`;
    const r = fromEl?.getBoundingClientRect(), pinned = (this.data.pins || []).includes(id), muted = (this.data.mutes || []).includes(id), locked = !!this.data.locks[id];
    const v = document.createElement('div');
    v.className = 'al-lv'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', `Letter from ${name}`); v.dataset.id = id; v._page = 0; v._pages = pages; v._wasUnread = !!f?.unread;
    v.innerHTML = `<div class="al-veil" data-act="lvclose"></div>
      <div class="al-lvtop"><button type="button" class="al-x" data-act="lvclose" aria-label="Close">${IC.close}</button>
        ${pages.length > 1 ? `<span class="al-dots" aria-hidden="true">${pages.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</span>` : ''}</div>
      <div class="al-card"${r ? ` style="--fx:${(r.left + r.width / 2 - innerWidth / 2).toFixed(0)}px;--fy:${(r.top + r.height / 2 - innerHeight * 0.34).toFixed(0)}px;--fs:${Math.min(0.6, r.width / (innerWidth - 48)).toFixed(2)}"` : ''}>
        <div class="al-lh">${f ? `<span class="al-avw">${avatar(f)}${f.online ? '<i class="al-on"></i>' : ''}</span>` : `<span class="c-stack">${(g?.members || []).slice(0, 2).map(m => avatar(this.friends.find(x => x.id === m) || { name: m }, 'sm')).join('')}</span>`}
          <span><b>${esc(name)}</b><small>${esc(when)}</small></span><i class="al-pinmark"${pinned ? '' : ' hidden'}>${IC.pin}</i></div>
        <p class="al-text">${esc(pages[0])}</p>${f ? `<p class="al-sig">${esc(f.name)}</p>` : ''}</div>
      ${more ? `<p class="al-more">${more} more in your chat with ${esc(f.name)}</p>` : pages.length > 1 ? '<p class="al-more">Swipe for the next one</p>' : ''}
      <div class="al-bar">
        ${f ? `<button type="button" class="al-wb" data-act="write" data-id="${esc(id)}">${IC.reply}<span>Write back</span></button>` : ''}
        <div class="al-ic">
          <button type="button" data-act="lvchat">${IC.chat}<em>Chat</em></button>
          <button type="button" data-act="lvpin" aria-pressed="${pinned}">${pinned ? IC.unpin : IC.pin}<em>${pinned ? 'Unpin' : 'Pin'}</em></button>
          <button type="button" data-act="lvmute" aria-pressed="${muted}">${muted ? IC.bell : IC.bellOff}<em>${muted ? 'Unmute' : 'Mute'}</em></button>
          <button type="button" data-act="lvlock">${locked ? IC.unlock : IC.lock}<em>${locked ? 'Unlock' : 'Lock'}</em></button></div></div>`;
    this.el.appendChild(v);
    if (r && !this.reduce) v.classList.add('from');
    // swipe between their letters
    const card = v.querySelector('.al-card'); let sx = null;
    card.addEventListener('pointerdown', e => { sx = e.clientX; });
    card.addEventListener('pointerup', e => {
      if (sx == null) return; const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) < 50 || v._pages.length < 2) return;
      const n = Math.max(0, Math.min(v._pages.length - 1, v._page + (dx < 0 ? 1 : -1))); if (n === v._page) return;
      v._page = n; card.classList.remove('next', 'prev'); void card.offsetWidth; card.classList.add(dx < 0 ? 'next' : 'prev');
      card.querySelector('.al-text').textContent = v._pages[n];
      v.querySelectorAll('.al-dots i').forEach((d, k) => d.classList.toggle('on', k === n));
    });
    v.querySelector('.al-x')?.focus({ preventScroll: true });
  }

  _lvClose(after) {
    const v = this.el.querySelector('.al-lv'); if (!v) { after?.(); return; }
    const id = v.dataset.id, wasUnread = v._wasUnread;
    v.classList.add('out');
    setTimeout(() => { v.remove(); if (wasUnread) { this._markRead(id); this._allRefresh(); if (this.stack.at(-1)?.page === 'thread') this._threadRedraw(); } after?.(); }, this.reduce ? 0 : 220);
  }

  /** A small pill at the top: "Pinned · Undo". */
  _pillToast(html, undo) {
    this.el.querySelector('.al-ptoast')?.remove();
    const t = document.createElement('div'); t.className = 'al-ptoast'; t.setAttribute('role', 'status');
    t.innerHTML = html + (undo ? '<button type="button">Undo</button>' : '');
    if (undo) t.querySelector('button').addEventListener('click', e => { e.stopPropagation(); undo(); t.remove(); });
    this.el.appendChild(t); setTimeout(() => t.classList.add('out'), 2200); setTimeout(() => t.remove(), 2500);
  }

  /** Pin / Mute / Lock from the letter view. */
  _lvAction(kind) {
    const v = this.el.querySelector('.al-lv'); if (!v) return;
    const id = v.dataset.id, name = v.querySelector('.al-lh b')?.textContent || '';
    if (kind === 'pin') {
      const L = this.data.pins ||= [], on = !L.includes(id);
      const set = val => { const k = L.indexOf(id); if (val && k < 0) L.push(id); if (!val && k >= 0) L.splice(k, 1); this._save(); this._allRefresh();
        const b = v.querySelector('[data-act=lvpin]'); if (b) { b.innerHTML = `${val ? IC.unpin : IC.pin}<em>${val ? 'Unpin' : 'Pin'}</em>`; b.setAttribute('aria-pressed', String(val)); }
        v.querySelector('.al-pinmark')?.toggleAttribute('hidden', !val); };
      set(on); this.audio?.plop?.(1);
      this._pillToast(`${IC.pin}<span>${on ? 'Pinned' : 'Unpinned'}</span>`, () => set(!on));
      return;
    }
    if (kind === 'mute') {
      const L = this.data.mutes ||= [];
      if (L.includes(id)) { L.splice(L.indexOf(id), 1); delete (this.data.muteUntil ||= {})[id]; this._save(); this._allRefresh(); this._pillToast(`${IC.bell}<span>Unmuted</span>`); this._lvRefreshBtn('lvmute', false); return; }
      this._lvSheet(`<p class="al-st">${IC.bellOff}Mute ${esc(name)}</p><p class="al-ss">Letters still arrive quietly</p>
        <div class="al-ch">${[['1h', '1 hour'], ['8h', '8 hours'], ['1w', '1 week'], ['always', 'Always']].map(([k, l]) => `<button type="button" data-mute="${k}">${l}</button>`).join('')}</div>`, e => {
        const b = e.target.closest('[data-mute]'); if (!b) return false;
        const H = 3600000, until = { '1h': H, '8h': 8 * H, '1w': 7 * 24 * H }[b.dataset.mute];
        L.push(id); (this.data.muteUntil ||= {})[id] = until ? Date.now() + until : null; this._save(); this._allRefresh();
        this._pillToast(`${IC.bellOff}<span>Muted${until ? ` for ${b.textContent}` : ''}</span>`); this._lvRefreshBtn('lvmute', true); return true;
      });
      return;
    }
    if (kind === 'lock') {
      const locked = !!this.data.locks[id];
      this._lvSheet(`<p class="al-st">${locked ? IC.unlock : IC.lock}${locked ? 'Remove the lock' : 'Lock this chat'}</p><p class="al-ss">${locked ? "You'll need its code to remove it" : 'It will need your code or Face ID'}</p>
        <div class="al-two"><button type="button" data-lock="no">Cancel</button><button type="button" class="p" data-lock="yes">${locked ? 'Enter the code' : 'Choose a code'}</button></div>`, e => {
        const b = e.target.closest('[data-lock]'); if (!b) return false;
        if (b.dataset.lock === 'yes') this._lvClose(() => { if (locked) this.go('lockcode', 'remove:' + id); else { this._lockDraft = { ids: [id] }; this.go('locklevel'); } });
        return true;
      });
    }
  }
  _lvRefreshBtn(act, on) { const b = this.el.querySelector(`.al-lv [data-act=${act}]`); if (b) { b.innerHTML = `${on ? IC.bell : IC.bellOff}<em>${on ? 'Unmute' : 'Mute'}</em>`; b.setAttribute('aria-pressed', String(on)); } }
  /** A small sheet over the letter view; pick(e) returns true once it's done. */
  _lvSheet(html, pick) {
    const v = this.el.querySelector('.al-lv'); if (!v) return;
    v.querySelector('.al-sheet2')?.remove();
    const s = document.createElement('div'); s.className = 'al-sheet2'; s.innerHTML = `<div class="al-grab"></div>${html}`;
    const shut = () => { s.classList.add('out'); setTimeout(() => s.remove(), this.reduce ? 0 : 220); };
    s.addEventListener('click', e => { e.stopPropagation(); if (pick(e)) shut(); });
    v.appendChild(s); v.addEventListener('pointerdown', function off(e) { if (!s.contains(e.target)) { shut(); v.removeEventListener('pointerdown', off, true); } }, true);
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

  // --- new group: who's in → name & look → made -----------------------------------------
  _gFace(g, cls = '') { return `<span class="c-av c-gface ${cls}" style="--av:${esc(g.color || '#8fd3e8')}">${g.photo ? `<img src="${g.photo}" alt="">` : g.emoji || '🌊'}</span>`; }
  get _gd() { return (this._gDraft ||= { ids: [], emoji: GEMOJI[0], color: GCOLOR[0], name: '', hello: true }); }

  /** Sets of friends who belong together: groups you already have, friends in the same city, who's on now. */
  _gSuggest() {
    const out = [], seen = new Set(), add = (label, ids) => { ids = ids.filter(id => this.friends.some(f => f.id === id)); const k = [...ids].sort().join(); if (ids.length < 2 || seen.has(k)) return; seen.add(k); out.push({ label, ids }); };
    for (const g of this.data.groups) add(g.name, g.members);
    const byCity = {}; for (const f of this.friends) if (f.city) (byCity[f.city] ||= []).push(f.id);
    for (const [city, ids] of Object.entries(byCity)) add(`${city} friends`, ids);
    add('On the ocean now', this.friends.filter(f => f.online).map(f => f.id));
    const two = this.friends.slice(0, 2); if (two.length === 2) add(`${two[0].name} & ${two[1].name}`, two.map(f => f.id));
    return out.slice(0, 3);
  }

  /** The turtle bay behind New group: the picture as it is, with light rippling over the water. */
  _gScene(cls = '') {
    return `<div class="c-bay gx-bay ${cls}" aria-hidden="true"><div class="cb-img gx-img"></div><div class="cb-caus a"></div><div class="cb-caus b"></div></div>`;
  }

  /** Step 1 — who's in (the All chats look): the group's bubble forms on the water as you tick friends. */
  _group() {
    const D = this._gd, sug = this._gSuggest(), tab = this._gTab ||= 'all';
    const city = ME.city, tabs = [['all', 'All'], ['online', 'Online'], ...(city && this.friends.some(f => f.city === city) ? [['city', city]] : []), ['chosen', `Chosen${D.ids.length ? ' ' + D.ids.length : ''}`]];
    return `
      ${this._gScene()}<div class="al-scrim" aria-hidden="true"></div>
      <header class="al-hd gx-hd"><h1>New group</h1><p class="al-sum gx-sum">${this._gSumTxt()}</p></header>
      <div class="gr-raft gx-raft" aria-live="polite">${this._raftHTML()}</div>
      <div class="al-sheet gx-sheet">
        <div class="al-grab" aria-hidden="true"></div>
        <div class="al-tabs" role="tablist" aria-label="Show">${tabs.map(([k, l]) => `<button type="button" class="al-tab${tab === k ? ' on' : ''}" role="tab" aria-selected="${tab === k}" data-act="gtab" data-t="${k}">${esc(l)}</button>`).join('')}</div>
        ${sug.length ? `<p class="al-lbl">Often together</p><div class="gx-envs">${sug.map((x, k) => `<button type="button" class="gx-env${x.ids.every(id => D.ids.includes(id)) ? ' on' : ''}" data-act="gsug" data-k="${k}"><span class="gx-stk">${x.ids.slice(0, 3).map(id => avatar(this.friends.find(f => f.id === id), 'sm')).join('')}</span><b>${esc(x.label)}</b><small>${x.ids.length} people</small></button>`).join('')}</div>` : ''}
        <p class="al-lbl">Friends</p>
        <div class="gx-list">${this.friends.map(f => `<button type="button" class="gx-r gr-row" role="checkbox" aria-checked="${D.ids.includes(f.id)}" data-act="gpick" data-id="${esc(f.id)}" data-k="${esc((f.name + ' ' + (f.city || '')).toLowerCase())}" data-on="${f.online ? 1 : 0}" data-city="${esc(f.city || '')}">
          <span class="al-avw">${avatar(f)}${f.online ? '<i class="al-on" aria-hidden="true"></i>' : ''}</span><span class="gx-tx"><b>${esc(f.name)}</b>${f.city ? `<small>${esc(f.city)}</small>` : ''}</span><span class="gr-ck" aria-hidden="true">${IC.check}</span></button>`).join('')}</div>
        <p class="gx-none" hidden>No one here yet.</p>
      </div>
      <div class="al-dock">
        <button type="button" class="al-db" data-act="back" aria-label="Back">${IC.back}</button>
        <label class="al-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 15.5L20 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <input type="search" class="gr-q" placeholder="Search" aria-label="Search friends" autocomplete="off"></label>
        <button type="button" class="al-db w gx-next" data-act="gnext" aria-label="Next" ${D.ids.length ? '' : 'disabled'}>${SIC.next}</button>
      </div>`;
  }
  _gSumTxt() { const n = this._gd.ids.length; return n ? `Pick who's in · ${n} chosen` : "Pick who's in"; }
  _gNextTxt() { return SIC.next; }
  /** Tabs + search together decide which rows show. */
  _gFilter() {
    const q = (this.el.querySelector('.gr-q')?.value || '').trim().toLowerCase(), t = this._gTab || 'all', D = this._gd; let n = 0;
    this.el.querySelectorAll('.gx-r').forEach(r => {
      const on = (!q || r.dataset.k.includes(q)) && (t === 'all' || (t === 'online' && r.dataset.on === '1') || (t === 'city' && r.dataset.city === ME.city) || (t === 'chosen' && D.ids.includes(r.dataset.id)));
      r.hidden = !on; n += on;
    });
    const none = this.el.querySelector('.gx-none'); if (none) { none.hidden = !!n; none.textContent = t === 'chosen' && !q ? 'Tick friends to add them.' : 'No friends match.'; }
  }
  /** The forming bubble: the chosen ones packed inside. */
  _raftHTML() {
    const D = this._gd, ids = D.ids, n = ids.length, R = n <= 1 ? 0 : n <= 3 ? 24 : 30;
    const pos = k => n === 1 ? [0, 0] : [Math.cos(k / Math.min(n, 6) * Math.PI * 2 - Math.PI / 2) * R, Math.sin(k / Math.min(n, 6) * Math.PI * 2 - Math.PI / 2) * R];
    const sz = n <= 1 ? 58 : n <= 3 ? 46 : 38;
    return `<div class="gr-gb${n ? ' on' : ''}">${ids.slice(0, 6).map((id, k) => { const f = this.friends.find(x => x.id === id), [x, y] = pos(k); return f ? `<span class="gr-in" data-id="${esc(id)}" style="--x:${x.toFixed(0)}px;--y:${y.toFixed(0)}px;--s:${sz}px">${avatar(f)}</span>` : ''; }).join('')}${n > 6 ? `<span class="gr-more">+${n - 6}</span>` : ''}</div>`;
  }
  _gToggle(id, fromEl) {
    const D = this._gd, on = !D.ids.includes(id);
    if (on) D.ids.push(id); else D.ids.splice(D.ids.indexOf(id), 1);
    this._gRefresh(on ? id : null, fromEl);
    this.audio?.plop?.(on ? 2 : 0); try { navigator.vibrate?.(on ? 6 : 3); } catch {}
  }
  _gRefresh(flyId, fromEl) {
    const D = this._gd;
    this.el.querySelectorAll('.gx-r').forEach(r => r.setAttribute('aria-checked', String(D.ids.includes(r.dataset.id))));
    const sug = this._gSuggest(); this.el.querySelectorAll('.gx-env').forEach(e => e.classList.toggle('on', !!sug[+e.dataset.k]?.ids.every(id => D.ids.includes(id))));
    const ct = this.el.querySelector('[data-t=chosen]'); if (ct) ct.textContent = `Chosen${D.ids.length ? ' ' + D.ids.length : ''}`;
    const sum = this.el.querySelector('.gx-sum'); if (sum) sum.textContent = this._gSumTxt();
    const raft = this.el.querySelector('.gr-raft'); raft.innerHTML = this._raftHTML();
    const go = this.el.querySelector('.gx-next'); if (go) go.disabled = !D.ids.length;
    if (this._gTab === 'chosen') this._gFilter();
    if (!flyId || !fromEl || this.reduce) return;
    const dest = raft.querySelector(`.gr-in[data-id="${CSS.escape(flyId)}"]`), src = fromEl.querySelector('.c-av'); if (!dest || !src) return;
    const a = src.getBoundingClientRect(), b = dest.getBoundingClientRect(), c = src.cloneNode(true);
    c.className += ' gr-fly'; Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    c.style.setProperty('--tx', (b.left + b.width / 2 - a.left - a.width / 2).toFixed(0) + 'px'); c.style.setProperty('--ty', (b.top + b.height / 2 - a.top - a.height / 2).toFixed(0) + 'px'); c.style.setProperty('--sc', (b.width / a.width).toFixed(2));
    dest.style.opacity = '0'; this.el.appendChild(c);
    setTimeout(() => { c.remove(); dest.style.opacity = ''; dest.classList.add('land'); }, 520);
  }
  _wireGroup() {
    const q = this.el.querySelector('.gr-q');
    q?.addEventListener('input', () => this._gFilter());
    if (this.stack.at(-1)?.page === 'group') this._gFilter();
    const name = this.el.querySelector('.gr-name');
    if (name) {
      name.addEventListener('input', () => { this._gd.name = name.value; });
      name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } });
    }
    for (const inp of this.el.querySelectorAll('.gx-file')) inp.addEventListener('change', () => { const f = inp.files?.[0]; inp.value = ''; if (f) this._gPhotoFile(f); });
    if (this.stack.at(-1)?.page === 'groupmade') this._gMadeFx();
  }

  /** Name ideas: the city you share, everyone's names, and a couple of sea-ish ones. */
  _gNames() {
    const who = this._gd.ids.map(id => this.friends.find(f => f.id === id)).filter(Boolean), out = [];
    const cities = new Set([ME.city, ...who.map(f => f.city)]); if (cities.size === 1 && ME.city) out.push(`${ME.city} crew`);
    const names = who.map(f => f.name); out.push(names.length <= 3 ? names.join(names.length === 2 ? ' & ' : ', ').replace(/, ([^,]*)$/, ' & $1') : `${names.slice(0, 2).join(', ')} & ${names.length - 2} more`);
    const h = names.join('').length; out.push(GNAMES[h % GNAMES.length]); if (out.length < 3) out.push(GNAMES[(h + 3) % GNAMES.length]);
    return [...new Set(out)].slice(0, 3);
  }
  _gDefaultName() { const n = this._gNames(); return n.find(x => !GNAMES.includes(x) && !/crew$/.test(x)) || n[0]; }
  _gMembersLine() { const who = this._gd.ids.map(id => this.friends.find(f => f.id === id)).filter(Boolean), n = ['You', ...who.map(f => f.name)]; return n.length > 2 ? `${n.slice(0, -1).join(', ')} & ${n.at(-1)}` : n.join(' & '); }
  _gBigInner(D = this._gd) { return D.photo ? `<img src="${D.photo}" alt="">` : `<span class="gr-emo">${D.emoji}</span>`; }

  /** Step 2 — name & look: the name is the title; the group's bubble floats on the water; below, a photo
   *  (camera or library) or a sea emoji, a colour, name ideas, members and the hello bottle. */
  _groupName() {
    const D = this._gd, tab = this._gTab2 ||= 'look', who = D.ids.map(id => this.friends.find(f => f.id === id)).filter(Boolean);
    return `
      ${this._gScene('s2')}<div class="al-scrim" aria-hidden="true"></div>
      <header class="al-hd gx-hd"><h1><input class="gr-name gx-title" type="text" maxlength="40" value="${esc(D.name)}" placeholder="${esc(this._gDefaultName())}" aria-label="Group name" autocomplete="off" enterkeyhint="done"></h1><p class="al-sum gx-mline">${esc(this._gMembersLine())}</p></header>
      <button type="button" class="gr-big gx-big${D.photo ? ' photo' : ''}" style="--gc:${D.color}" data-act="gphoto" aria-label="Group picture: take a photo, choose one or pick an emoji">${this._gBigInner()}<span class="gx-cam" aria-hidden="true">${IC.camera}</span></button>
      <input class="gx-file" type="file" accept="image/*" capture="environment" hidden data-src="camera"><input class="gx-file gx-lib" type="file" accept="image/*" hidden data-src="library">
      <div class="al-sheet gx-sheet s2">
        <div class="al-grab" aria-hidden="true"></div>
        <div class="al-tabs" role="tablist" aria-label="Show">${[['look', 'Look'], ['members', `Members ${who.length}`]].map(([k, l]) => `<button type="button" class="al-tab${tab === k ? ' on' : ''}" role="tab" aria-selected="${tab === k}" data-act="gtab2" data-t="${k}">${l}</button>`).join('')}</div>
        <div class="gx-pane" data-pane="look" ${tab === 'look' ? '' : 'hidden'}>
          <p class="al-lbl">Picture</p>
          <div class="gx-pics">
            <button type="button" data-act="gcam">${IC.camera}<span>Camera</span></button>
            <button type="button" data-act="glib">${IC.image}<span>Photos</span></button>
            ${D.photo ? `<button type="button" class="gx-rm" data-act="gphotorm">${IC.close}<span>Remove</span></button>` : ''}
          </div>
          <p class="al-lbl">Or an icon</p>
          <div class="gr-emos gx-emos" role="radiogroup" aria-label="Group emoji">${GEMOJI.map(e => `<button type="button" role="radio" aria-checked="${!D.photo && e === D.emoji}" data-act="gemoji" data-v="${e}">${e}</button>`).join('')}</div>
          <div class="gr-cols gx-cols" role="radiogroup" aria-label="Group colour">${GCOLOR.map((c, k) => `<button type="button" role="radio" aria-checked="${c === D.color}" data-act="gcolor" data-v="${c}" style="--c:${c}" aria-label="${GCOLNAME[k]}"></button>`).join('')}</div>
          <p class="al-lbl">Name ideas</p>
          <div class="gr-sugs gx-sugs">${this._gNames().map(n => `<button type="button" data-act="gname" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
          <p class="al-lbl">Members</p>
          <div class="gx-mem gx-mem-s">${avatar(ME, 'sm')}${who.map(f => `<button type="button" class="gr-mb" data-act="gremove" data-id="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">${avatar(f, 'sm')}<i aria-hidden="true">${IC.close}</i><small>${esc(f.name)}</small></button>`).join('')}</div>
          <button type="button" class="gx-tg" role="switch" aria-checked="${D.hello}" data-act="ghello"><span class="gr-hb" aria-hidden="true">🍾</span><span class="gx-tx"><b>Hello bottle to everyone</b><small>“Welcome aboard 🌊” opens the chat</small></span><span class="st-sw" aria-hidden="true"><i></i></span></button>
        </div>
        <div class="gx-pane" data-pane="members" ${tab === 'members' ? '' : 'hidden'}>
          <div class="gx-mem"><div>${avatar(ME)}<small>You</small></div>${who.map(f => `<button type="button" class="gr-mb" data-act="gremove" data-id="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">${avatar(f)}<i aria-hidden="true">${IC.close}</i><small>${esc(f.name)}</small></button>`).join('')}</div>
          <p class="gx-hint">Tap someone to take them out. Back adds more.</p>
        </div>
      </div>
      <div class="al-dock">
        <button type="button" class="al-db" data-act="back" aria-label="Back">${IC.back}</button>
        <button type="button" class="gx-wide" data-act="create">Create group <em>· ${who.length + 1} people</em></button>
      </div>`;
  }
  /** A photo for the group: cropped square and kept small. */
  _gPhotoFile(file) {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const S = 320, c = document.createElement('canvas'); c.width = c.height = S;
      const k = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - k) / 2, sy = (img.naturalHeight - k) / 2;
      c.getContext('2d').drawImage(img, sx, sy, k, k, 0, 0, S, S); URL.revokeObjectURL(url);
      this._gd.photo = c.toDataURL('image/jpeg', 0.85); this._gLook(); this.audio?.plop?.(3);
    };
    img.onerror = () => { URL.revokeObjectURL(url); this._toast("Couldn't open that picture"); };
    img.src = url;
  }
  /** Redraw the bubble and the picture row after a change. */
  _gLook() {
    const D = this._gd, big = this.el.querySelector('.gx-big'); if (!big) return;
    big.style.setProperty('--gc', D.color); big.classList.toggle('photo', !!D.photo);
    big.innerHTML = this._gBigInner() + `<span class="gx-cam" aria-hidden="true">${IC.camera}</span>`;
    if (!this.reduce) { big.classList.remove('wob'); void big.offsetWidth; big.classList.add('wob'); }
    const pics = this.el.querySelector('.gx-pics'); const rm = pics?.querySelector('.gx-rm');
    if (D.photo && !rm) pics.insertAdjacentHTML('beforeend', `<button type="button" class="gx-rm" data-act="gphotorm">${IC.close}<span>Remove</span></button>`); else if (!D.photo && rm) rm.remove();
    this.el.querySelectorAll('.gx-emos button').forEach(b => b.setAttribute('aria-checked', String(!D.photo && b.dataset.v === D.emoji)));
  }
  /** Tap the bubble: Camera, Photos or (with a photo) Remove. */
  _gPhotoSheet() {
    this.el.querySelector('.gx-ps')?.remove();
    const D = this._gd, sh = document.createElement('div'); sh.className = 'gx-ps'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Group picture');
    sh.innerHTML = `<div class="gx-psb" data-act="gpsclose"></div><div class="gx-psp"><div class="al-grab" aria-hidden="true"></div><h3>Group picture</h3>
      <button type="button" data-act="gcam">${IC.camera}<span>Take a photo</span></button><button type="button" data-act="glib">${IC.image}<span>Choose from photos</span></button>
      ${D.photo ? `<button type="button" class="no" data-act="gphotorm">${IC.close}<span>Remove photo</span></button>` : ''}<button type="button" class="cx" data-act="gpsclose"><span>Cancel</span></button></div>`;
    this.el.appendChild(sh);
  }
  _gPsClose() { const sh = this.el.querySelector('.gx-ps'); if (!sh) return; sh.classList.add('out'); setTimeout(() => sh.remove(), this.reduce ? 0 : 220); }

  _createGroup() {
    const D = this._gd; if (!D.ids.length) return;
    const name = (this.el.querySelector('.gr-name')?.value || D.name || '').trim() || this._gDefaultName();
    const g = { id: 'g' + Date.now().toString(36), name, members: [...D.ids], at: Date.now(), emoji: D.emoji, color: D.color, ...(D.photo ? { photo: D.photo } : {}) };
    this.data.groups.push(g);
    if (D.hello) (this.data.messages[g.id] ||= []).push({ from: 'me', letter: true, kind: 'bottle', text: 'Welcome aboard 🌊', at: Date.now() });
    this._save(); this._gDraft = null; this._gTab = this._gTab2 = null; this._freshG = g.id;
    this.stack = [{ page: 'list' }, { page: 'groupmade', arg: { id: g.id, hello: D.hello } }];
    this._render(true);
  }

  /** Made: everyone's bubbles drift in and merge into the group's bubble on the water. */
  _groupMade(arg) {
    const g = this.data.groups.find(x => x.id === arg?.id); if (!g) return this._list();
    const who = g.members.map(id => this.friends.find(f => f.id === id)).filter(Boolean);
    const names = ['You', ...who.map(f => f.name)], line = names.length > 2 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}` : names.join(' & ');
    const pinned = (this.data.pins || []).includes(g.id);
    return `
      ${this._gScene('s3')}<div class="al-scrim" aria-hidden="true"></div>
      <p class="gx-made-k">Group made</p>
      <div class="gr-burst gx-burst" aria-hidden="true"><i class="gr-ring"></i><i class="gr-ring r2"></i>
        ${[ME, ...who].slice(0, 7).map((p, k, a) => { const an = k / a.length * Math.PI * 2 - Math.PI / 2; return `<span class="gr-orb" style="--ox:${(Math.cos(an) * 120).toFixed(0)}px;--oy:${(Math.sin(an) * 100).toFixed(0)}px;--k:${k}">${avatar(p)}</span>`; }).join('')}
        <span class="gr-gbig${g.photo ? ' photo' : ''}" style="--gc:${esc(g.color || '#8fd3e8')}">${g.photo ? `<img src="${g.photo}" alt="">` : g.emoji || '🌊'}</span></div>
      <div class="al-sheet gx-sheet s3">
        <div class="al-grab" aria-hidden="true"></div>
        <h2 class="gx-mt">${esc(g.name)}</h2>
        <p class="gx-ml">${esc(line)}${arg.hello ? ' · 🍾 hello bottle thrown' : ''}</p>
        <div class="gx-qa">
          <button type="button" class="gx-r" data-act="gopen" data-id="${esc(g.id)}"><span class="gx-qi pri">👋</span><span class="gx-tx"><b>Open the chat</b><small>Say hi to ${esc(g.name)}</small></span><span class="gx-ch">›</span></button>
          <button type="button" class="gx-r" data-act="ginvite" data-id="${esc(g.id)}"><span class="gx-qi">➕</span><span class="gx-tx"><b>Invite more</b><small>Share a link to join</small></span><span class="gx-ch">›</span></button>
          <button type="button" class="gx-r" data-act="gpin" data-id="${esc(g.id)}" aria-pressed="${pinned}"><span class="gx-qi">📌</span><span class="gx-tx"><b>${pinned ? 'Pinned to the top' : 'Pin to the top'}</b><small>Keep it first in All chats</small></span><span class="gx-ch">${pinned ? '✓' : '›'}</span></button>
        </div>
      </div>
      <div class="al-dock">
        <button type="button" class="al-db" data-act="back" aria-label="Back to your bubbles">${IC.back}</button>
        <button type="button" class="gx-wide" data-act="gopen" data-id="${esc(g.id)}">Open the chat</button>
      </div>`;
  }
  _gMadeFx() {
    if (this.reduce) return;
    this.audio?.cork?.(); setTimeout(() => this.audio?.plop?.(3), 650);
    setTimeout(() => { const b = this.el.querySelector('.gr-gbig'); if (b) this._fizz(b, 18); try { navigator.vibrate?.([10, 40, 18]); } catch {} }, 700);
  }
  async _gInvite(id) {
    const g = this.data.groups.find(x => x.id === id); if (!g) return;
    const text = `Join ${g.name} ${g.emoji || ''} on Ocean — add me with my code ${this.code.slice(0, 3)}·${this.code.slice(3)}`;
    if (navigator.share) { try { await navigator.share({ title: g.name, text, url: this.inviteUrl }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${this.inviteUrl}`); this._pillToast(`${IC.link}<span>Invite link copied</span>`); } catch { this._toast(this.inviteUrl); }
  }

  /** Add a friend — one job per tab. Find a friend (opens here): one smart field (@name, their code or a
   *  pasted link; scan inside it), requests to you, your sent bottles as one quiet row, people you may
   *  know, contacts. My code: your QR on a clean card, the code split for reading aloud, Copy / Share
   *  link / New code. A found person gets a confirm card (who, where, friends in common, a note). */
  _add(arg) {
    if (this._calm == null) { let v = null; try { v = localStorage.getItem('ocean.calm'); } catch {} this._calm = v == null ? this.reduce : v === '1'; }
    if (arg?.highlight || arg?.tab === 'find') this._addTab = 'find'; else if (arg?.tab === 'mine') this._addTab = 'mine';
    const tab = this._addTab || 'find', c = this.code, inc = this._incoming(arg?.highlight).filter(r => !this._later?.has(r.id)), near = this._nearby();
    return `
      <div class="af2-bg" aria-hidden="true">${SHELL_HEAD()}</div>
      <header class="al-hd af2-hd"><h1>Add a friend</h1><p class="al-sum af2-sum">${this._afSum(inc.length)}</p></header>
      <div class="al-sheet c-scroll add af af2-sheet${this._calm ? ' calm' : ''}">
        <div class="al-grab" aria-hidden="true"></div>
        <div class="al-tabs af2-tabs" role="tablist" aria-label="Add a friend">
          <button type="button" class="al-tab${tab === 'find' ? ' on' : ''}" role="tab" data-act="aftab" data-tab="find" aria-selected="${tab === 'find'}" aria-controls="af-find">Find a friend</button>
          <button type="button" class="al-tab${tab === 'mine' ? ' on' : ''}" role="tab" data-act="aftab" data-tab="mine" aria-selected="${tab === 'mine'}" aria-controls="af-mine">My code</button>
        </div>
        <section class="af-pane af-find" id="af-find" role="tabpanel" ${tab === 'find' ? '' : 'hidden'}>
          <div class="af-codewrap" hidden>
            <p class="al-lbl">Their invite code</p>
            <div class="c-code six" role="group" aria-label="Their six-character code">
              ${Array.from({ length: 6 }, (_, i) => `${i === 3 ? '<span class="af-dot" aria-hidden="true">·</span>' : ''}<span class="c-box" style="--i:${i}"><i class="c-water" aria-hidden="true"></i><input inputmode="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="1" enterkeyhint="go" aria-label="Character ${i + 1} of 6" data-i="${i}"></span>`).join('')}
              <svg class="c-link6" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M4 10 Q 16 2 28 10 T 52 10 T 76 10 T 100 10 T 124 10 T 148 10 T 172 10 T 196 10 T 220 10 T 244 10 T 268 10 T 296 10"/></svg>
            </div>
            <div class="af-codebar"><p class="c-codehint" role="status" aria-live="polite">Type the six characters they sent you.</p><button type="button" class="af-x" data-act="afclear" aria-label="Clear the code">${IC.close}</button></div>
          </div>
          <div class="af-results" role="listbox" aria-label="People"></div>
          <div class="af-confirm"></div>
          <div class="af-rest">
            ${inc.length ? `<section class="af-inc" aria-label="Friend requests"><p class="al-lbl">Wants to be friends</p>
              <div class="af-rqs">${inc.map(r => this._afReqRow(r, arg?.highlight)).join('')}</div></section>` : ''}
            <div class="c-lanewrap af-dw">${this._driftHTML()}</div>
            ${near.length ? `<section class="af-know" aria-label="People you may know"><p class="al-lbl af2-lbl">People you may know ${near.length > 3 ? '<button type="button" class="af-all" data-act="afall">See all</button>' : ''}</p>
              <div class="af-pp">${near.map((p, k) => this._afPersonCard(p, k)).join('')}</div></section>` : ''}
            <p class="al-lbl">More ways</p>
            <button type="button" class="af2-row" data-act="invite"><span class="af2-ri">${IC.contacts}</span><span class="gx-tx"><b>Invite from contacts</b><small>They get a link with your code filled in</small></span><i aria-hidden="true">›</i></button>
            <button type="button" class="af2-row" data-act="scan"><span class="af2-ri">${IC.scan}</span><span class="gx-tx"><b>Scan their code</b><small>Point your camera at their QR</small></span><i aria-hidden="true">›</i></button>
          </div>
        </section>
        <section class="af-pane af-mine" id="af-mine" role="tabpanel" ${tab === 'mine' ? '' : 'hidden'}>
          <div class="af-oy">
            <div class="c-qr" data-act="bright" role="button" tabindex="0" aria-label="Show your QR code full-screen"><canvas width="240" height="240" aria-label="Your invite QR code"></canvas>
              <button type="button" class="c-qr-logo pearl" data-act="copy" aria-label="Copy your code"><svg viewBox="-20 -20 40 40" aria-hidden="true">${ART_DEFS}${pearl(15)}</svg></button></div>
            <button type="button" class="af-me" data-act="copyname" aria-label="Copy your Ocean name ${esc(this.handle)}">${avatar(ME, 'sm')}<b>${esc(this.handle)}</b></button>
            <p class="c-mycode" aria-label="Your invite code ${c.split('').join(' ')}"><span>${c.slice(0, 3)}</span><i>·</i><span>${c.slice(3)}</span></p>
            <p class="af-tip">Let them scan it, or read the code out loud.</p>
          </div>
          <div class="af2-rows">
            <button type="button" class="af2-row" data-act="copy"><span class="af2-ri">${IC.copy}</span><span class="gx-tx"><b>Copy code</b><small>${c.slice(0, 3)}·${c.slice(3)}</small></span><i aria-hidden="true">›</i></button>
            <button type="button" class="af2-row" data-act="bright"><span class="af2-ri">${SIC.qr}</span><span class="gx-tx"><b>Show full-screen</b><small>Big and bright for scanning</small></span><i aria-hidden="true">›</i></button>
            <button type="button" class="af2-row" data-act="newcode"><span class="af2-ri">${IC.refresh}</span><span class="gx-tx"><b>New code</b><small>The old one stops working</small></span><i aria-hidden="true">›</i></button>
          </div>
        </section>
      </div>
      <div class="al-dock af2-dock">
        <button type="button" class="al-db" data-act="back" aria-label="Back">${IC.back}</button>
        <label class="al-search af-field">${IC.search}<input class="af-in" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" placeholder="@name or invite code" aria-label="Their @name or invite code"></label>
        <button type="button" class="al-db w af-scan" data-act="scan" aria-label="Scan their code">${IC.scan}</button>
        <button type="button" class="gx-wide af2-share" data-act="share"><span class="c-shic">${IC.share}</span><span>Share my link</span></button>
      </div>`;
  }
  _afSum(n) { const w = this.data.requests.length; const bits = [n ? `${n} want${n > 1 ? '' : 's'} to be friends` : '', w ? `${w} drifting` : ''].filter(Boolean); return bits.length ? bits.join(' · ') : 'Find someone, or share your code'; }

  /** A request to you: Accept (they join your friends, their chat opens) or Later. */
  _afReqRow(r, hl) {
    const p = r.p, mut = (r.mutual || []).map(id => this.friends.find(f => f.id === id)).filter(Boolean);
    const via = mut.length ? `via ${esc(mut[0].name)}` : ({ map: 'saw you on the map', code: 'has your code', link: 'opened your link' }[r.via] || '');
    return `<div class="af-rq${r.id === hl ? ' hl' : ''}" data-rq="${esc(r.id)}">${avatar(p)}
      <span class="af-nm"><b>${esc(p.name)}</b><small>${[esc(p.city || ''), via, ago(r.at)].filter(Boolean).join(' · ')}</small></span>
      <button type="button" class="af-later" data-act="later" data-id="${esc(r.id)}">Later</button><button type="button" class="af-ok" data-act="accept" data-id="${esc(r.id)}">Accept</button></div>`;
  }

  /** Bottles you sent that nobody's answered: one quiet row ("2 bottles still drifting · See"). */
  _driftHTML() {
    const R = this.data.requests; if (!R.length) return '';
    return `<button type="button" class="af-drift" data-act="waitall" aria-label="${R.length} request${R.length > 1 ? 's' : ''} waiting — see them">
      <span class="af-stk">${R.slice(0, 3).map((r, k) => `<span class="c-wst" data-req="${esc(this._rkey(r))}" style="--k:${k}">${avatar(r.person || r, 'sm')}</span>`).join('')}</span>
      <span class="af-anc">${IC.anchor}</span><span class="af-dt"><b class="c-wn">${R.length}</b> bottle${R.length > 1 ? 's' : ''} still drifting</span><em>See</em></button>`;
  }

  /** Why you might know someone: a friend in common, or how far away they are. */
  _afReason(p) {
    const h = [...String(p.id)].reduce((a, ch) => a + ch.charCodeAt(0), 0), f = this.friends.length ? this.friends[h % this.friends.length] : null;
    const mut = f && h % 3 !== 1 ? [f, ...(h % 3 === 0 && this.friends.length > 1 ? [this.friends[(h + 1) % this.friends.length]] : [])] : [];
    const kmv = p.km ?? (p.lat != null ? km(ME, p) : null);
    return { mut, text: mut.length > 1 ? `${mut.length} friends in common` : mut.length ? `friend of ${mut[0].name}` : kmv != null ? `${kmv < 1 ? '< 1' : Math.round(kmv).toLocaleString()} km away` : 'new on Ocean' };
  }
  _afPersonCard(p, k) {
    const why = this._afReason(p);
    return `<div class="af-pc" data-act="afperson" data-id="${esc(p.id)}" role="button" tabindex="0" style="--k:${k}" aria-label="${esc(p.name)}, ${esc(why.text)}">${avatar(p)}
      <b>${esc(p.name)}</b><small>${esc(why.text)}</small>
      <button type="button" class="af-plus" data-act="nearadd" data-id="${esc(p.id)}" aria-label="Send ${esc(p.name)} a friend bottle"><span>+</span></button></div>`;
  }
  _handleOf(p) { return '@' + String(p.handle || p.name).toLowerCase().replace(/^@/, '').replace(/[^a-z0-9.]/g, '') + (p.handle ? '' : '.sea'); }

  /** Everyone you could find by @name (people on the map, people with codes). */
  _afPeople() {
    const seen = new Set(), out = [];
    for (const p of [...OTHERS, ...this.friends, ...CODE_PEOPLE.map(([name, city, color]) => ({ id: 'n-' + name.toLowerCase(), name, city, color, initials: name.slice(0, 2).toUpperCase() }))]) {
      const k = p.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(p);
    }
    return out;
  }

  /** The smart field: "@…" searches names; a pasted link fills the code; anything else becomes the six
   *  water boxes (the first characters drop straight in). */
  _wireFind() {
    const pane = this.el.querySelector('.af-find'); if (!pane) return;
    const inp = this.el.querySelector('.af-in'), field = this.el.querySelector('.af-field'), cw = pane.querySelector('.af-codewrap'), res = pane.querySelector('.af-results');
    const fillCode = this._fillCode;
    this._afMode = (m, focus = true) => {
      const code = m === 'code';
      cw.hidden = !code; res.innerHTML = ''; pane.classList.toggle('coding', code);
      if (code) { if (!this.reduce) { cw.classList.remove('rise'); void cw.offsetWidth; cw.classList.add('rise'); } if (focus) setTimeout(() => (cw.querySelector('.c-box:not(.filled) input') || cw.querySelector('input'))?.focus({ preventScroll: true }), 30); }
      else { cw.querySelectorAll('input').forEach(i => { i.value = ''; }); cw.querySelectorAll('.c-box').forEach(b => b.classList.remove('filled', 'drop', 'sink', 'odd')); cw.querySelector('.c-code')?.classList.remove('bad'); const h = cw.querySelector('.c-codehint'); h.textContent = 'Type the six characters they sent you.'; h.className = 'c-codehint'; inp.value = ''; if (focus) inp.focus({ preventScroll: true }); }
    };
    if (fillCode) this._fillCode = v => { if (this._addTab !== 'find') this._afTab('find'); this._afConfirmClose(); this._afMode('code', false); fillCode(v); };
    const search = q => {
      q = q.replace(/^@/, '').toLowerCase().trim();
      if (!q) { res.innerHTML = ''; return; }
      const hits = this._afPeople().filter(p => p.name.toLowerCase().startsWith(q) || this._handleOf(p).slice(1).startsWith(q)).slice(0, 5);
      res.innerHTML = hits.length ? hits.map((p, k) => { const fr = this.friends.some(f => f.id === p.id), asked = this.data.requests.some(r => r.id === p.id || r.name.toLowerCase() === p.name.toLowerCase());
        return `<button type="button" class="af-hit" role="option" style="--k:${k}" data-act="${fr ? 'afopen' : 'afperson'}" data-id="${esc(p.id)}">${avatar(p, 'sm')}<span class="af-nm"><b>${esc(p.name)}</b><small>${esc(this._handleOf(p))}${p.city ? ' · ' + esc(p.city) : ''}</small></span><em>${fr ? 'Friend · Chat' : asked ? 'Waiting' : 'Add'}</em></button>`; }).join('')
        : `<p class="af-none">No one called <b>@${esc(q)}</b> yet — try their invite code.</p>`;
    };
    inp.addEventListener('input', () => {
      const v = inp.value, link = /[?&]invite=([A-Za-z0-9]{6})/.exec(v);
      if (link) { inp.value = ''; this._afMode('code', false); fillCode?.(this._clean(link[1])); return; }
      if (!v || v.startsWith('@') || /\s/.test(v)) { search(v); return; }
      const ch = this._clean(v); if (!ch) { search(v); return; }
      inp.value = ''; this._afMode('code', false); fillCode?.(ch);         // the first characters drop into the boxes
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = res.querySelector('.af-hit'); if (b) { e.preventDefault(); b.click(); } } });
    this._onCodeEmpty = () => this._afMode('find');                     // backspace past the first box: back to the field
    this._onCodeType = v => {                                           // typed a name without the @? offer it
      const h = cw.querySelector('.c-codehint'); if (!h || h.classList.contains('bad') || h.classList.contains('ok')) return;
      const q = v.toLowerCase(), p = v.length >= 2 ? this._afPeople().find(x => x.name.toLowerCase().startsWith(q)) : null;
      h.innerHTML = p ? `Looking for a name? <button type="button" class="af-try" data-act="afname" data-q="${esc(p.name.toLowerCase())}">Try @${esc(p.name.toLowerCase())}</button>` : 'Type the six characters they sent you.';
    };
    // pull-free: Later keeps a request out of the way until next time
    this._later ||= new Set();
  }

  /** Switch tabs: the pill slides like a wave; My code stamps its QR again. */
  _afTab(tab) {
    if (this._addTab === tab && this.el.querySelector(`.af-${tab === 'mine' ? 'mine' : 'find'}:not([hidden])`)) return;
    this._addTab = tab;
    const tabs = this.el.querySelectorAll('[data-act=aftab]'); if (!tabs.length) return;
    tabs.forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    this.el.classList.toggle('af2-mine', tab === 'mine');
    const show = this.el.querySelector(tab === 'mine' ? '.af-mine' : '.af-find'), hide = this.el.querySelector(tab === 'mine' ? '.af-find' : '.af-mine');
    hide.hidden = true; show.hidden = false;
    if (!this.reduce) { show.classList.remove('in-l', 'in-r'); void show.offsetWidth; show.classList.add(tab === 'mine' ? 'in-r' : 'in-l'); }
    this.el.classList.toggle('af-lit', tab === 'mine');
    if (tab === 'mine') { const oy = this.el.querySelector('.af-oy'); if (!this.reduce) { oy.classList.remove('open'); void oy.offsetWidth; oy.classList.add('open'); } this._drawQR(true); }
    this.audio?.plop?.(tab === 'mine' ? 2 : 1); try { navigator.vibrate?.(4); } catch {}
  }

  /** Found someone (by code, @name or a card): who they are, where and what time it is there, friends in
   *  common, an optional note — then Send a friend bottle. */
  _afConfirm(p, code, via, fromEl) {
    const box = this.el.querySelector('.af-confirm'); if (!box) { this._sendRequest(p, code, via, fromEl); return; }
    if (this.data.requests.some(r => r.id === p.id || r.name.toLowerCase() === p.name.toLowerCase())) { this._toast(`You've already asked ${p.name} — they're drifting below`); return; }
    if (this.friends.some(f => f.id === p.id)) { this.go('thread', p.id); return; }
    const why = this._afReason(p);
    let there = '';
    if (p.tz) { try { there = ` · ${new Date().toLocaleTimeString([], { timeZone: p.tz, hour: 'numeric', minute: '2-digit' })} there`; } catch {} }
    this._afP = { p, code, via };
    box.innerHTML = `<div class="af-card" role="dialog" aria-label="Add ${esc(p.name)}?">
      <div class="af-cav">${avatar(p)}</div>
      <h3>${esc(p.name)}</h3><p class="af-who">${esc(this._handleOf(p))}${p.city ? ' · ' + esc(p.city) : ''}${there}</p>
      ${why.mut.length ? `<p class="af-mut"><span class="af-mstk">${why.mut.map(m => avatar(m, 'sm')).join('')}</span>${why.mut.length > 1 ? `${esc(why.mut[0].name)} and ${esc(why.mut[1].name)} are friends` : `Friends with ${esc(why.mut[0].name)}`}</p>` : `<p class="af-mut">${esc(why.text)}</p>`}
      <textarea class="af-note" rows="2" maxlength="140" placeholder="Add a note (optional)" aria-label="A note with your request"></textarea>
      <button type="button" class="af-send" data-act="afsend">${IC.bottleIc}<span>Send a friend bottle</span></button>
      <button type="button" class="af-not" data-act="afcancel">Not now</button></div>`;
    this.el.querySelector('.af-find')?.classList.add('confirming');
    this.el.querySelector('.af-results').innerHTML = '';
    const card = box.firstElementChild;
    if (!this.reduce) card.classList.add('rise');
    setTimeout(() => card.scrollIntoView?.({ block: 'nearest', behavior: this.reduce ? 'auto' : 'smooth' }), 60);
    this.audio?.ready?.();
  }
  _afConfirmClose() {
    const box = this.el.querySelector('.af-confirm'); if (!box) return;
    box.innerHTML = ''; this._afP = null; this.el.querySelector('.af-find')?.classList.remove('confirming');
  }
  /** Send: the card rolls up into a bottle that drifts down into "still drifting" (Undo for a moment). */
  _afSend() {
    const o = this._afP; if (!o) return;
    const card = this.el.querySelector('.af-card'), note = card?.querySelector('.af-note')?.value.trim();
    const go = () => {
      this._afConfirmClose(); this._afMode?.('find', false);
      this._sendRequest(o.p, o.code, o.via || 'code', this.el.querySelector('.af-field') || null, null);
      const r = this.data.requests[0]; if (r && note) { r.note = note; this._save(); }
      const key = r ? this._rkey(r) : null;
      this._pillToast(`${IC.check}<span>Bottle on its way to ${esc(o.p.name)}</span>`, key ? () => this._cancelReq(key) : null);
    };
    if (card && !this.reduce) { card.classList.add('rolling'); setTimeout(go, 420); } else go();
  }

  /** New code: the old one stops working (Undo brings it back). */
  _newCode() {
    const old = this.code, set = c => {
      this.code = c; try { localStorage.setItem(CODE_KEY, c); } catch {}
      const m = this.el.querySelector('.c-mycode'); if (m) { m.innerHTML = `<span>${c.slice(0, 3)}</span><i>·</i><span>${c.slice(3)}</span>`; m.setAttribute('aria-label', 'Your invite code ' + c.split('').join(' ')); m.classList.remove('shine'); void m.offsetWidth; m.classList.add('shine'); }
      this._drawQR(true);
    };
    const r = crypto.getRandomValues(new Uint8Array(6)); set([...r].map(v => ALPHA[v % ALPHA.length]).join(''));
    this._pillToast(`${IC.refresh}<span>New code — the old one won't work</span>`, () => set(old));
  }

  /** Nearby people as little bubbles bobbing in the tide pool — closer ones bigger. */
  _poolHTML(near) {
    const spots = [[18, 30], [62, 18], [40, 64], [82, 56], [10, 78], [70, 86], [30, 10], [90, 22]];
    const max = Math.max(...near.map(p => p.km)), min = Math.min(...near.map(p => p.km));
    return near.map((p, i) => {
      const k = max === min ? 1 : 1 - (Math.log(p.km + 1) - Math.log(min + 1)) / (Math.log(max + 1) - Math.log(min + 1));
      const sz = Math.round(44 + 26 * k), [x, y] = spots[i % spots.length];
      return `<button type="button" class="c-pb" data-act="nearadd" data-id="${esc(p.id)}" style="left:${x}%;top:${y}%;--sz:${sz}px;--bd:${(3 + (i * 0.7) % 2.5).toFixed(2)}s;--bdl:-${(i * 0.9).toFixed(1)}s" aria-label="Add ${esc(p.name)}, ${p.km < 1 ? 'under 1' : Math.round(p.km)} km away">
        ${avatar(p)}<b>${esc(p.name)}</b><small>${p.km < 1 ? '< 1' : Math.round(p.km).toLocaleString()} km</small><i class="c-pbsent">Sent ✓</i></button>`;
    }).join('');
  }

  get handle() { return '@' + ME.name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.sea'; }

  /** Requests to you, the highlighted one (from the bell) first. */
  _incoming(hl) {
    const list = (this.data.incoming || []).map(r => ({ ...r, p: OTHERS.find(o => o.id === r.id) || this.friends.find(f => f.id === r.id) })).filter(r => r.p && !this.friends.some(f => f.id === r.id));
    if (hl) list.sort((a, b) => (b.id === hl) - (a.id === hl));
    return list;
  }
  _reqCard(r, k, hl) {
    const p = r.p, mut = (r.mutual || []).map(id => this.friends.find(f => f.id === id)).filter(Boolean);
    return `<div class="c-rq${r.id === hl ? ' hl' : ''}" data-rq="${esc(r.id)}" style="--k:${k}" ${k ? 'aria-hidden="true"' : ''}>
      <i class="c-rqwave" aria-hidden="true"></i><i class="c-rqtide" aria-hidden="true"></i>
      <svg class="c-rqshell" viewBox="-50 -50 100 100" aria-hidden="true">${ART_DEFS}${scallop(0, 0, 0.95, 0, '#fde0e7', '#ee86a6', '#d65f86')}</svg>
      <div class="c-rqtop">${avatar(p)}<span class="c-mid"><span class="c-name">${esc(p.name)}</span><span class="c-line">${esc(p.city || '')} · ${ago(r.at)}</span></span></div>
      <p class="c-rqvia">${esc(VIA[r.via] || '')}</p>
      ${mut.length ? `<p class="c-rqmut"><span class="c-stack">${mut.slice(0, 3).map(m => avatar(m, 'sm')).join('')}</span>${mut.length === 1 ? `Friends with ${esc(mut[0].name)}` : `${mut.length} friends in common: ${mut.map(m => esc(m.name)).join(', ')}`}</p>` : '<p class="c-rqmut">No friends in common yet</p>'}
      <div class="c-rqbtns"><button type="button" class="c-rqno" data-act="decline" data-id="${esc(r.id)}">Decline</button><button type="button" class="c-rqyes" data-act="accept" data-id="${esc(r.id)}">Accept</button></div>
      <span class="c-rqswipe" aria-hidden="true">Swipe → accept · ← decline</span>
    </div>`;
  }

  /** People near you on the map who aren't friends (or asked) yet. */
  _nearby() {
    const asked = new Set([...this.data.requests.map(r => r.id), ...(this.data.incoming || []).map(r => r.id)]), askedNames = new Set(this.data.requests.map(r => r.name.toLowerCase()));
    return OTHERS.filter(p => !asked.has(p.id) && !askedNames.has(p.name.toLowerCase()) && !this.friends.some(f => f.id === p.id) && p.lat != null)
      .map(p => ({ ...p, km: km(ME, p) })).sort((a, b) => a.km - b.km).slice(0, 8);
  }

  /** Requests you sent: one compact card — their faces in a little stack, who hasn't answered yet, how
   *  many went out today — with See all (a sheet with each one) and Nudge all. */
  _laneHTML() {
    const R = this.data.requests; if (!R.length) return '';
    const today = R.filter(r => Date.now() - r.at < DAY).length, oldest = Math.min(...R.map(r => r.at)), names = R.slice(0, 3).map(r => `<b>${esc(r.name)}</b>`);
    const line = R.length === 1 ? `${names[0]} hasn't answered yet` : R.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} haven't answered yet` : `${names.join(', ')} and ${R.length - 3} more haven't answered yet`;
    const oldTxt = ago(oldest) === 'now' ? 'just now' : `${ago(oldest)} ago`;
    return `<section class="c-wait" aria-label="Waiting for them to accept"><p class="c-sec">Waiting <b class="c-wn">${R.length}</b></p>
      <div class="c-wcard">
        <div class="c-wstack">${R.slice(0, 6).map((r, k) => `<span class="c-wst" data-req="${esc(this._rkey(r))}" style="--k:${k}">${avatar(r.person || r)}</span>`).join('')}${R.length > 6 ? `<span class="c-wst more" style="--k:6">+${R.length - 6}</span>` : ''}
          <span class="c-wconch" role="button" tabindex="0" aria-label="Hold to hear the sea">${conchIcon()}</span></div>
        <p class="c-wline">${line}</p>
        <div class="c-wmeter" role="img" aria-label="${today} of ${R.length} sent today"><i style="width:${Math.round(today / R.length * 100)}%"></i></div>
        <p class="c-wsub">${today} sent today · oldest ${oldTxt}</p>
        <div class="c-wbtns"><button type="button" data-act="waitall">See all</button><button type="button" class="pri" data-act="nudgeall">Nudge all</button></div>
      </div></section>`;
  }
  /** One row of the See all sheet: swipe left for Nudge / Cancel; the ring fills over a week of waiting. */
  _waitRow(r) {
    const k = this._rkey(r), t = ago(r.at) === 'now' ? 'sent just now' : `sent ${ago(r.at)} ago`, pct = Math.min(100, (Date.now() - r.at) / (7 * DAY) * 100);
    return `<div class="c-wrow" data-req="${esc(k)}">
      <div class="c-wacts"><button type="button" data-act="resend" data-req="${esc(k)}">Nudge</button><button type="button" class="no" data-act="cancelreq" data-req="${esc(k)}">Cancel</button></div>
      <div class="c-wfront" tabindex="0" aria-label="${esc(r.name)}, ${t}. Swipe left to nudge or cancel">${avatar(r.person || r)}
        <span class="c-mid"><span class="c-name">${esc(r.name)}</span><span class="c-line">${t}${r.nudged ? ` · nudged ${ago(r.nudged) === 'now' ? 'just now' : ago(r.nudged) + ' ago'}` : r.via ? ' · ' + (r.via === 'map' ? 'from the map' : 'by code') : ''}</span></span>
        <span class="c-wring" style="--p:${pct.toFixed(1)}" title="Waiting ${Math.round(pct / 100 * 7)} of 7 days"></span></div></div>`;
  }
  /** See all: a sheet rises with everyone you're waiting on. */
  _waitSheet(open = true) {
    let sh = this.el.querySelector('.c-wsheet');
    if (!open) { if (sh) { sh.classList.add('out'); setTimeout(() => sh.remove(), this.reduce ? 0 : 260); } return; }
    const R = this.data.requests;
    if (!R.length) { this._waitSheet(false); return; }
    if (!sh) {
      sh = document.createElement('div'); sh.className = 'c-wsheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Waiting for them to accept');
      sh.innerHTML = `<div class="c-wsback" data-act="waitclose"></div><div class="c-wspanel"><div class="c-wsgrab" aria-hidden="true"></div><h3>Waiting <b></b></h3><p class="c-wshint">Swipe left on someone to nudge or cancel</p><div class="c-wslist"></div></div>`;
      this.el.appendChild(sh);
      // drag the panel down to close
      const panel = sh.querySelector('.c-wspanel'); let d = null;
      panel.addEventListener('pointerdown', e => { if (e.target.closest('.c-wrow, button')) return; d = { id: e.pointerId, y: e.clientY }; panel.style.transition = 'none'; });
      panel.addEventListener('pointermove', e => { if (d && e.pointerId === d.id) panel.style.transform = `translateY(${Math.max(0, e.clientY - d.y)}px)`; });
      const up = e => { if (!d || e.pointerId !== d.id) return; const dy = e.clientY - d.y; d = null; panel.style.transition = ''; panel.style.transform = ''; if (dy > 80) this._waitSheet(false); };
      panel.addEventListener('pointerup', up); panel.addEventListener('pointercancel', up);
    }
    sh.querySelector('h3 b').textContent = R.length;
    sh.querySelector('.c-wslist').innerHTML = R.map(r => this._waitRow(r)).join('');
    this._wireLane();
  }

  _rkey(r) { return r.key || r.id || r.code || r.name; }

  /** A chat — calm and readable: a light header (their face, where and what time it is there, Write a
   *  letter, ⋯), letters as cards (Read letter opens the letter view), grouped bubbles with day
   *  separators, Seen, reactions and replies; a message box with + (Letter · Bottle · Photo · Voice). */
  _thread(id) {
    const f = this.friends.find(x => x.id === id), g = this.data.groups.find(x => x.id === id);
    const who = f ? [f] : (g?.members || []).map(m => this.friends.find(x => x.id === m)).filter(Boolean);
    const name = f ? f.name : g?.name || 'Chat';
    const msgs = this.data.messages[id] || [];
    const letters = f?.isNew ? [{ sys: true, text: `You and ${name} are friends now 🎉`, at: f.since || Date.now() }] : f ? [
      ...(f.lastLetter ? [{ from: f.id, letter: true, kind: f.id === 'kenji' ? 'bottle' : 'plane', text: f.lastLetter, at: Date.now() - (f.lastWrote || 1) * DAY - 3 * 3600000, demo: true }] : []),
      { from: 'me', letter: true, kind: 'plane', text: 'A letter on the waves', at: Date.now() - (f.lastWrote || 1) * DAY, demo: true },
    ] : [{ sys: true, text: `${name} was created`, at: g?.at || Date.now() }];
    const all = [...letters, ...msgs.map((m, mi) => ({ ...m, mi }))].sort((a, b) => a.at - b.at);
    this._threadLetters = all.filter(m => m.letter); this._threadWho = name;
    const person = id2 => this.friends.find(x => x.id === id2);
    const hm = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const dayOf = t => { const d = new Date(t), n = new Date(), k = Math.round((new Date(n.toDateString()) - new Date(d.toDateString())) / DAY);
      return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : k < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
    let there = '';
    if (f?.tz) { try { const t = new Date(), h = +t.toLocaleString('en-US', { timeZone: f.tz, hour: 'numeric', hour12: false }) % 24; there = `${h >= 6 && h < 19 ? '☀️' : '🌙'} ${t.toLocaleTimeString([], { timeZone: f.tz, hour: 'numeric', minute: '2-digit' })} there`; } catch {} }
    const sub = f ? [f.city, there].filter(Boolean).join(' · ') : `You, ${who.map(p => p.name).join(', ')}`;
    // items, with day separators and runs of bubbles from the same person
    let out = '', lastDay = '', lastMine = -1;
    all.forEach((m, k) => { if (!m.sys && !m.letter && m.from === 'me') lastMine = k; });
    all.forEach((m, k) => {
      const day = dayOf(m.at); if (day !== lastDay) { out += `<p class="th-day">${day}</p>`; lastDay = day; }
      if (m.sys) { out += `<p class="th-sys">${esc(m.text)}</p>`; return; }
      const mine = m.from === 'me';
      if (m.letter) {
        const bottle = m.kind === 'bottle', li = this._threadLetters.indexOf(m), media = m.photo ? `<img class="th-lmedia" src="${m.photo}" alt="">` : '';
        if (!mine) { const fresh = f?.unread && m.demo;
          out += `<div class="th-lt in"><button type="button" class="th-lc${fresh ? ' fresh' : ''}" ${f ? `data-lv="${esc(f.id)}"` : `data-letter="${li}"`}><i class="th-fl" aria-hidden="true"></i>${fresh ? '<i class="th-ldot" aria-hidden="true"></i>' : ''}
            <span class="th-lb"><small>${bottle ? 'Bottle' : 'Letter'}${person(m.from) && !f ? ` from ${esc(person(m.from).name)}` : ''} · ${ago(m.at) === 'now' ? 'just now' : ago(m.at) + ' ago'}</small>${media}${m.text ? `<p>“${esc(m.text.length > 90 ? m.text.slice(0, 88) + '…' : m.text)}”</p>` : ''}<span class="th-rd">Read ${bottle ? 'bottle' : 'letter'}</span></span></button></div>`; }
        else out += `<div class="th-lt out"><button type="button" class="th-lc mine" data-letter="${li}"><span class="th-lb"><small>${bottle ? IC.bottle : IC.planeIc}${bottle ? 'You sent a bottle' : 'You threw a paper plane'} · ${ago(m.at) === 'now' ? 'just now' : ago(m.at) + ' ago'}</small>${media}${m.text ? `<p>“${esc(m.text)}”</p>` : ''}
          <span class="th-st">${IC.check}${f && (f.online || m.demo) && this.S.readReceipts ? `Read by ${esc(f.name)}` : 'Delivered'}</span></span></button></div>`;
        return;
      }
      const prev = all[k - 1], next = all[k + 1], same = o => o && !o.sys && !o.letter && o.from === m.from && Math.abs(o.at - m.at) < 5 * 60000 && dayOf(o.at) === day;
      const pos = same(prev) ? (same(next) ? 'mid' : 'last') : (same(next) ? 'first' : 'solo');
      const from = !f && !mine && (pos === 'first' || pos === 'solo') ? `<span class="th-from">${esc(person(m.from)?.name || '')}</span>` : '';
      const body = m.voice ? `<span class="th-voice"><button type="button" class="th-play" data-act="thplay" data-mi="${m.mi}" aria-label="Play the voice note">${IC.play}</button><span class="th-wave" aria-hidden="true">${Array.from({ length: 18 }, (_, j) => `<i style="height:${(5 + Math.abs(Math.sin(j * 1.7 + (m.dur || 3))) * 14).toFixed(0)}px"></i>`).join('')}</span><em>${Math.max(1, Math.round(m.dur || 1))}s</em></span>`
        : m.photo ? `<img class="th-photo" src="${m.photo}" alt="Photo">${m.text ? `<span class="th-text">${esc(m.text)}</span>` : ''}` : `<span class="th-text">${esc(m.text)}</span>`;
      out += `<div class="th-m ${mine ? 'me' : 'them'} ${pos}${m.photo ? ' media' : ''}${k === lastMine && this._riseLast ? ' rise' : ''}" ${m.mi != null ? `data-mi="${m.mi}"` : ''} tabindex="0" aria-label="${esc((mine ? 'You' : person(m.from)?.name || name) + ', ' + hm(m.at) + ': ' + (m.voice ? 'voice note' : m.photo ? 'photo' : m.text))}">
        ${from}${m.reply ? `<span class="th-rq"><b>${esc(m.reply.who)}</b>${esc(m.reply.text)}</span>` : ''}${body}<span class="th-time">${hm(m.at)}</span>${m.react ? `<span class="th-rx">${m.react}</span>` : ''}</div>`;
      if (k === lastMine && f) out += `<p class="th-seen">${f.online && this.S.readReceipts ? `Seen ${hm(m.at + 60000)}` : 'Delivered'}</p>`;
    });
    this._riseLast = false;
    const pinned = (this.data.pins || []).includes(id);
    return `
      <div class="th">
        <div class="th-bg" aria-hidden="true"><div class="th-bay"></div><div class="th-veil"></div></div>
        <header class="th-hd c-thead">
          <button type="button" class="th-hb" data-act="back" aria-label="Back">${IC.back}</button>
          ${f ? `<span class="al-avw">${avatar(f)}${f.online ? '<i class="al-on" aria-hidden="true"></i>' : ''}</span>` : this.data.groups.find(x => x.id === id)?.emoji ? `<span class="al-avw">${this._gFace(this.data.groups.find(x => x.id === id))}</span>` : `<span class="c-stack">${who.slice(0, 2).map(p => avatar(p, 'sm')).join('')}</span>`}
          <span class="th-ht"><b>${esc(name)}${pinned ? `<i class="al-tag">${IC.pin}</i>` : ''}</b><small>${esc(sub)}</small></span>
          ${f ? `<button type="button" class="th-hb ghost" data-act="write" data-id="${esc(f.id)}" aria-label="Write a letter to ${esc(f.name)}">${IC.planeIc}</button>` : ''}
          <button type="button" class="th-hb ghost" data-act="thmore" aria-label="More">${IC.more}</button>
        </header>
        <div class="th-msgs c-msgs" role="log" aria-label="Messages">${out}<div class="th-typing" hidden aria-label="${esc(name)} is typing"><i></i><i></i><i></i></div></div>
        ${f?.isNew && !msgs.length ? `<button type="button" class="c-sayhi" data-act="sayhi" data-id="${esc(f.id)}">Say hi 👋</button>` : ''}
        <div class="th-tray" hidden>
          ${f ? `<button type="button" data-act="write" data-id="${esc(f.id)}"><span class="pri">${IC.planeIc}</span><b>Letter</b></button><button type="button" data-act="thbottle"><span>${IC.bottle}</span><b>Bottle</b></button>` : ''}
          <button type="button" data-act="thphoto"><span>${IC.camera}</span><b>Photo</b></button><button type="button" data-act="thmic"><span>${IC.mic}</span><b>Voice</b></button></div>
        <div class="th-quote" hidden><i></i><span><b></b><small></small></span><button type="button" data-act="thnoreply" aria-label="Cancel the reply">${IC.close}</button></div>
        <form class="c-compose th-cp" data-thread="${esc(id)}">
          <button type="button" class="th-plus" data-act="thplus" aria-label="More ways to send" aria-expanded="false">${IC.plus}</button>
          <input class="c-input" name="t" type="text" maxlength="500" placeholder="Message ${esc(f ? f.name : 'the group')}" autocomplete="off" aria-label="Message">
          <button type="button" class="th-mic" data-act="thmic" aria-label="Record a voice note">${IC.mic}</button>
          <button type="submit" class="th-send" aria-label="Send" hidden>${IC.up}</button>
        </form>
        <input class="th-file" type="file" accept="image/*" hidden>
      </div>`;
  }

  /** Thread gestures: tap a bubble for its time, swipe it right to reply, hold it for reactions. */
  _wireThread() {
    const th = this.el.querySelector('.th'); if (!th) return;
    const id = th.querySelector('.th-cp').dataset.thread, inp = th.querySelector('.c-input'), send = th.querySelector('.th-send'), mic = th.querySelector('.th-mic');
    const sync = () => { const on = !!inp.value.trim(); send.hidden = !on; mic.hidden = on; };
    inp.addEventListener('input', sync); sync();
    if (this._reply) this._showReply();
    th.querySelector('.th-file').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) this._sendPhoto(id, f); });
    for (const b of th.querySelectorAll('.th-m')) {
      let d = null, holdT = 0;
      b.addEventListener('pointerdown', e => { d = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, t: performance.now() }; holdT = setTimeout(() => { if (d && !d.moved) { d = null; this._bubbleFocus(b); } }, 450); });
      b.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) > 8) { clearTimeout(holdT); if (dx > 0 && Math.abs(dx) > Math.abs(dy)) { d.moved = true; b.setPointerCapture?.(e.pointerId); b.style.transition = 'none'; } else { d = null; return; } }
        if (d.moved) { const x = Math.min(70, dx * 0.6); b.style.transform = `translateX(${x}px)`; b.classList.toggle('replying', x > 40); }
      });
      const up = e => {
        clearTimeout(holdT); if (!d || e.pointerId !== d.id) return;
        const moved = d.moved, quick = performance.now() - d.t < 400, dx = e.clientX - d.x; d = null;
        b.style.transition = ''; b.style.transform = ''; b.classList.remove('replying');
        if (moved) { if (dx * 0.6 > 40) this._replyTo(b); return; }
        if (quick && !e.target.closest('.th-photo')) b.classList.toggle('showtime');
      };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', () => { clearTimeout(holdT); d = null; b.style.transform = ''; b.classList.remove('replying'); });
      b.addEventListener('contextmenu', e => { e.preventDefault(); this._bubbleFocus(b); });
      b.addEventListener('keydown', e => { if (e.key === 'Enter') this._bubbleFocus(b); });
    }
  }

  _threadMsg(b) { const th = this.el.querySelector('.th'), id = th?.querySelector('.th-cp').dataset.thread, mi = b?.dataset.mi; return mi == null ? null : { id, m: (this.data.messages[id] || [])[+mi] }; }

  /** Reply: a "Replying to …" strip over the message box. */
  _replyTo(b) {
    const mine = b.classList.contains('me'), text = b.querySelector('.th-text')?.textContent || (b.querySelector('.th-voice') ? 'Voice note' : 'Photo');
    this._reply = { who: mine ? 'You' : (this.el.querySelector('.th-ht b')?.textContent || ''), text: text.slice(0, 80) };
    this._showReply(); this.el.querySelector('.c-input')?.focus(); try { navigator.vibrate?.(6); } catch {}
  }
  _showReply() {
    const q = this.el.querySelector('.th-quote'); if (!q) return;
    q.hidden = !this._reply; if (!this._reply) return;
    q.querySelector('b').textContent = `Replying to ${this._reply.who}`; q.querySelector('small').textContent = this._reply.text;
  }

  /** Hold a bubble: it lifts out, the rest blurs; ocean reactions above, Reply / Copy / Answer with a letter below. */
  _bubbleFocus(b) {
    const th = this.el.querySelector('.th'); if (!th || th.querySelector('.th-focus')) return;
    const r = b.getBoundingClientRect(), hr = th.getBoundingClientRect(), mine = b.classList.contains('me'), info = this._threadMsg(b);
    const o = document.createElement('div'); o.className = 'th-focus'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Message options');
    const top = Math.max(150, Math.min(hr.height - 300, r.top - hr.top));
    o.innerHTML = `<div class="th-fback" data-act="thfclose"></div>
      <div class="th-fwrap ${mine ? 'me' : 'them'}" style="top:${top.toFixed(0)}px">
        ${info?.m ? `<div class="th-react">${['🐚', '🌊', '❤️', '😂', '🐢'].map(e => `<button type="button" data-act="threact" data-e="${e}" aria-label="React ${e}"${info.m.react === e ? ' class="on"' : ''}>${e}</button>`).join('')}</div>` : ''}
        <div class="th-fclone">${b.outerHTML}</div>
        <div class="th-menu"><button type="button" data-act="threply">${IC.reply}<span>Reply</span></button><button type="button" data-act="thcopy">${IC.copy}<span>Copy</span></button>
          ${this.friends.some(f => f.id === th.querySelector('.th-cp').dataset.thread) ? `<button type="button" data-act="thletter">${IC.planeIc}<span>Answer with a letter</span></button>` : ''}</div></div>`;
    o._src = b; th.appendChild(o); th.classList.add('focusing');
    try { navigator.vibrate?.(10); } catch {}
  }
  _bubbleFocusClose() { const th = this.el.querySelector('.th'), o = th?.querySelector('.th-focus'); if (!o) return; th.classList.remove('focusing'); o.classList.add('out'); setTimeout(() => o.remove(), this.reduce ? 0 : 180); return o._src; }

  /** Re-draw the thread in place (a reaction, a sent photo / voice note), keeping where you'd scrolled. */
  _threadRedraw(toEnd) {
    const m = this.el.querySelector('.th-msgs'), y = m?.scrollTop;
    this._render(null);
    const n = this.el.querySelector('.th-msgs'); if (n) n.scrollTop = toEnd ? n.scrollHeight : y;
  }

  async _sendPhoto(id, file) {
    const img = new Image(); img.src = URL.createObjectURL(file);
    try { await img.decode(); } catch { this._toast("Couldn't open that picture"); return; }
    const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
    (this.data.messages[id] ||= []).push({ from: 'me', photo: c.toDataURL('image/jpeg', 0.78), text: '', at: Date.now() });
    this._save(); this._riseLast = true; this._threadRedraw(true); this.audio?.plop?.(2);
  }

  /** Tap the microphone to record a voice note; tap again to send it. */
  async _voice(id, btn) {
    if (this._rec) { this._rec.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { this._toast('Voice notes need a microphone'); return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { this._toast('Microphone permission was not given'); return; }
    const rec = new MediaRecorder(stream), chunks = [], t0 = performance.now(); this._rec = rec;
    const cp = this.el.querySelector('.th-cp'); cp?.classList.add('recording');
    const lab = document.createElement('span'); lab.className = 'th-recl'; cp?.appendChild(lab);
    const tick = () => { if (this._rec !== rec) return; lab.textContent = `● ${Math.floor((performance.now() - t0) / 1000)}s · tap to send`; if (performance.now() - t0 > 30000) rec.stop(); else requestAnimationFrame(tick); }; tick();
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); this._rec = null; cp?.classList.remove('recording'); lab.remove();
      const dur = (performance.now() - t0) / 1000; if (dur < 0.6) return;
      const fr = new FileReader(); fr.onload = () => { (this.data.messages[id] ||= []).push({ from: 'me', voice: fr.result, dur, at: Date.now() }); this._save(); this._riseLast = true; this._threadRedraw(true); this.audio?.plop?.(1); };
      fr.readAsDataURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
    };
    rec.start();
  }

  /** (for later, from a server) Show or hide "… is typing" — three little air bubbles. */
  typing(id, on) { const th = this.el.querySelector(`.th-cp[data-thread="${CSS.escape(id)}"]`)?.closest('.th'), t = th?.querySelector('.th-typing'); if (!t) return; t.hidden = !on; if (on) { const m = th.querySelector('.th-msgs'); m.scrollTop = m.scrollHeight; } }

  /** ⋯ in the header: Pin · Mute · Lock · Map. */
  _threadMore(btn) {
    const th = this.el.querySelector('.th'), id = th.querySelector('.th-cp').dataset.thread; th.querySelector('.th-pop')?.remove();
    const pinned = (this.data.pins || []).includes(id), muted = (this.data.mutes || []).includes(id), locked = !!this.data.locks[id], f = this.friends.find(x => x.id === id);
    const p = document.createElement('div'); p.className = 'th-pop'; p.setAttribute('role', 'menu');
    p.innerHTML = `<button type="button" data-act="thpin">${pinned ? IC.unpin : IC.pin}<span>${pinned ? 'Unpin' : 'Pin to top'}</span></button>
      <button type="button" data-act="thmute">${muted ? IC.bell : IC.bellOff}<span>${muted ? 'Unmute' : 'Mute'}</span></button>
      <button type="button" data-act="thlock">${locked ? IC.unlock : IC.lock}<span>${locked ? 'Remove the lock' : 'Lock chat'}</span></button>
      ${f ? `<button type="button" data-act="thmap">${IC.map}<span>See on the map</span></button>` : ''}`;
    th.appendChild(p);
    setTimeout(() => addEventListener('pointerdown', function off(e) { if (!p.contains(e.target)) { p.remove(); removeEventListener('pointerdown', off, true); } }, true), 0);
  }

  /** Full screen photo / video: opens out of the picture you tapped; pinch or double-tap to zoom, drag to
   *  look around, swipe down (or ✕ / Esc) to close; save it from the top-right. */
  _mediaView(el, o = {}) {
    const src = o.src || el?.currentSrc || el?.src; if (!src) return;
    const video = o.video ?? el?.tagName === 'VIDEO', from = o.from || el;
    const bubble = el?.closest('.th-m'), letter = el?.closest('.th-lc, .c-lview');
    const title = o.title || (bubble ? `${bubble.classList.contains('me') ? 'You' : this._threadWho || ''}` : this._threadWho || '');
    const caption = o.caption ?? (bubble?.querySelector('.th-text')?.textContent || letter?.querySelector('p')?.textContent?.replace(/^“|”$/g, '') || '');
    this.el.querySelector('.c-lview')?.remove();
    const v = document.createElement('div'); v.className = 'mv-full'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', video ? 'Video' : 'Photo');
    v.innerHTML = `<div class="mv-bg"></div>
      <div class="mv-stage">${video ? `<video class="mv-img" src="${src}" controls autoplay playsinline loop></video>` : `<img class="mv-img" src="${src}" alt="${esc(caption || 'Photo')}" draggable="false">`}</div>
      <div class="mv-top"><button type="button" class="mv-b" data-mv="close" aria-label="Close">${IC.close}</button><span class="mv-title">${esc(title)}</span>
        <a class="mv-b" href="${src}" download="ocean-${Date.now()}.${video ? 'webm' : 'jpg'}" aria-label="Save">${IC.save}</a></div>
      ${caption ? `<p class="mv-cap">${esc(caption)}</p>` : ''}`;
    this.el.appendChild(v);
    const img = v.querySelector('.mv-img'), bg = v.querySelector('.mv-bg');
    // open out of the thumbnail
    const r0 = from?.getBoundingClientRect?.();
    if (r0 && r0.width && !this.reduce) {
      const go = () => { const r1 = img.getBoundingClientRect(); if (!r1.width) return;
        img.style.transition = 'none'; img.style.transform = `translate(${r0.left + r0.width / 2 - (r1.left + r1.width / 2)}px, ${r0.top + r0.height / 2 - (r1.top + r1.height / 2)}px) scale(${r0.width / r1.width})`;
        requestAnimationFrame(() => requestAnimationFrame(() => { img.style.transition = 'transform 0.32s cubic-bezier(.2, .8, .2, 1)'; img.style.transform = ''; })); };
      if (video || img.complete) go(); else img.addEventListener('load', go, { once: true });
    }
    // zoom / pan / swipe down
    let z = 1, tx = 0, ty = 0; const pts = new Map(); let pinch = null, drag = null, lastTap = 0;
    const apply = (anim) => { img.style.transition = anim ? 'transform 0.25s ease-out' : 'none'; img.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`; };
    const close = () => {
      if (v._closing) return; v._closing = true; removeEventListener('keydown', key);
      v.classList.add('out'); if (!this.reduce) { img.style.transition = 'transform 0.22s ease-in, opacity 0.22s'; img.style.transform = `translate(${tx}px, ${ty + 60}px) scale(${Math.max(0.85, z * 0.9)})`; img.style.opacity = '0'; }
      setTimeout(() => v.remove(), this.reduce ? 0 : 220);
    };
    const key = e => { if (e.key === 'Escape') close(); }; addEventListener('keydown', key);
    v.querySelector('[data-mv=close]').addEventListener('click', e => { e.stopPropagation(); close(); });
    v.querySelector('a.mv-b').addEventListener('click', e => e.stopPropagation());
    if (video) return;
    const stage = v.querySelector('.mv-stage');
    stage.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, e); stage.setPointerCapture?.(e.pointerId);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z }; drag = null; }
      else drag = { x: e.clientX, y: e.clientY, tx, ty, t: performance.now() };
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; z = Math.max(1, Math.min(5, pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d)); apply(); return; }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (z > 1) { tx = drag.tx + dx; ty = drag.ty + dy; apply(); }
      else { ty = Math.max(0, dy); tx = dx * 0.3; apply(); bg.style.opacity = String(Math.max(0.2, 1 - ty / 400)); }      // swipe down to close
    });
    const up = e => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (!drag || pts.size) return;
      const dy = e.clientY - drag.y, dx = e.clientX - drag.x, quick = performance.now() - drag.t < 250 && Math.hypot(dx, dy) < 10; drag = null;
      if (z <= 1) { if (ty > 110) { close(); return; } tx = 0; ty = 0; apply(true); bg.style.opacity = ''; }
      if (quick) {
        if (performance.now() - lastTap < 300) {                       // double-tap: zoom in to where you tapped, or back out
          if (z > 1) { z = 1; tx = 0; ty = 0; } else { const r = img.getBoundingClientRect(); z = 2.5; tx = (r.left + r.width / 2 - e.clientX) * 1.5; ty = (r.top + r.height / 2 - e.clientY) * 1.5; }
          apply(true); lastTap = 0;
        } else lastTap = performance.now();
      }
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); z = Math.max(1, Math.min(5, z * (e.deltaY < 0 ? 1.12 : 0.9))); if (z === 1) { tx = 0; ty = 0; } apply(); }, { passive: false });
  }

  /** Open a letter from the thread: the paper, handwritten, with who sent it and how. */
  _showLetter(i, from) {
    const m = this._threadLetters?.[i]; if (!m) return;
    if (m.photo || m.video) { this._mediaView(null, { src: m.photo || m.video, video: !m.photo, caption: m.text, title: `${m.from === 'me' ? `You → ${this._threadWho}` : `From ${this.friends.find(x => x.id === m.from)?.name || this._threadWho}`} · ${ago(m.at)}`, from }); return; }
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

  /** The scanner: you look through a diving mask under the sea (camera inside the mask), or swipe to
   *  "My code" to show yours full screen. */
  _scan() {
    const c = this.code;
    return `
      <div class="c-scan mode-scan${this.saver ? ' saver' : ''}">
        <div class="c-sview">
          <video playsinline muted></video><canvas hidden></canvas>
          <div class="c-rays" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="c-fog" aria-hidden="true"></div>
          <svg class="c-mask" aria-hidden="true"><path class="m-out"/><path class="m-strap"/><path class="m-rim"/><path class="m-rim2"/><path class="m-glare"/></svg>
          <div class="c-mbub" aria-hidden="true">${Array.from({ length: 10 }, (_, k) => `<i style="--x:${k < 5 ? 4 + k * 2 : 86 + (k - 5) * 2}%;--d:${(3 + (k * 0.73) % 3).toFixed(2)}s;--dl:-${(k * 0.61).toFixed(2)}s;--s:${4 + (k * 3) % 8}px"></i>`).join('')}</div>
          <div class="c-track" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <i class="c-ping" aria-hidden="true"></i>
          <div class="c-burst" aria-hidden="true"></div>
          <p class="c-scan-msg" aria-live="polite">Look through the mask at your friend's code</p>
          <div class="c-dark" hidden><span>It's dark down here</span><button type="button" class="c-pill" data-act="torch">${IC.torch}<span>Torch</span></button></div>
          <div class="c-zslide" aria-label="Zoom"><svg viewBox="0 0 24 200" preserveAspectRatio="none" aria-hidden="true"><path d="M12 4 Q 20 29 12 54 T 12 104 T 12 154 T 12 196"/></svg>
            <input type="range" min="1" max="3" step="0.05" value="1" aria-label="Zoom" aria-valuetext="1×"><b>1×</b></div>
        </div>
        <div class="c-mine" aria-hidden="true">
          <div class="c-mine-card"><canvas width="300" height="300" aria-label="Your invite QR code"></canvas><span class="c-qr-logo">${IC.wave}</span></div>
          <p class="c-mine-code">${c.slice(0, 3)} · ${c.slice(3)}</p>
          <p class="c-mine-tip">Hold steady — let them scan it</p>
        </div>
        <div class="c-modes" role="tablist"><button type="button" role="tab" data-act="mode" data-mode="scan" aria-selected="true">Scan</button><button type="button" role="tab" data-act="mode" data-mode="mine" aria-selected="false">My code</button><i></i></div>
        <button type="button" class="c-round light c-scclose" data-act="back" aria-label="Close the scanner">${IC.close}</button>
        <p class="c-sentn" hidden></p>
        <div class="c-scanbar">
          <button type="button" class="c-sb" data-act="upload" aria-label="Upload a screenshot of their code">${IC.image}<small>Upload</small></button>
          <button type="button" class="c-sb big" data-act="mode" data-mode="toggle" aria-label="Show my code">${IC.scan}<small>My code</small></button>
          <button type="button" class="c-sb" data-act="torch" aria-label="Torch" aria-pressed="false" disabled>${IC.torch}<small>Torch</small></button>
        </div>
        <div class="c-confirm" hidden role="dialog" aria-label="Add this friend?"></div>
        <div class="c-nocam" hidden>
          <svg viewBox="0 0 200 120" aria-hidden="true"><path d="M30 30 Q 30 14 50 14 Q 100 22 150 14 Q 170 14 170 30 L 170 80 Q 170 96 150 96 L 118 96 Q 100 70 82 96 L 50 96 Q 30 96 30 80 Z" fill="#cfe6ee" stroke="#173247" stroke-width="9"/><path d="M45 40h110M45 55h110M45 70h110" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/><circle cx="160" cy="24" r="5" fill="#fff"/></svg>
          <h2>The mask is fogged up</h2>
          <p class="c-nocam-why">We can't use the camera here.</p>
          <button type="button" class="c-primary lime" data-act="upload">${IC.image}<span>Upload a screenshot</span></button>
          <button type="button" class="c-primary c-invite" data-act="typecode">Type the code instead</button>
          <p class="c-tip">To use the camera: allow camera access for this site in your browser's settings (the "aA" or lock icon next to the address), then come back.</p>
        </div>
        <input type="file" accept="image/*" hidden>
      </div>`;
  }

  // --- interaction ----------------------------------------------------------------------
  _click(e) {
    const media = e.target.closest('.th-photo, .th-lmedia, .c-lmedia img, .c-lmedia video');
    if (media) { e.preventDefault(); const lc = media.closest('.th-lc[data-letter]'); if (lc) this._showLetter(+lc.dataset.letter, media); else this._mediaView(media); return; }
    const lvb = e.target.closest('[data-lv]');
    if (lvb) { this._letterView(lvb.dataset.lv, lvb); return; }
    const env = e.target.closest('[data-letter-of]');
    if (env) { this._openEnvelope(env); return; }
    const lt = e.target.closest('[data-letter]');
    if (lt) { this._showLetter(+lt.dataset.letter, lt.querySelector('.th-lmedia') || lt); return; }
    if (this._suppress && performance.now() - this._suppress < 400 && e.target.closest('.al-r')) return;   // (a swipe / a hold, not a tap)
    const sa = e.target.closest('.c-carddeco .sa-item, .c-floor .sa-item');
    if (sa) { this._wiggle(sa); return; }                               // a shell / starfish: it wiggles (just for fun)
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
    else if (act === 'scan') this._dive();
    else if (act === 'calm') this._toggleCalm(a);
    else if (act === 'copy') this._copy(a, this.code, 'Code copied');
    else if (act === 'copylink') this._copy(a, this.inviteUrl, 'Link copied');
    else if (act === 'copyname') this._copy(a, this.handle, 'Name copied');
    else if (act === 'share') this._share(a);
    else if (act === 'invite') this._share();
    else if (act === 'bright') this._brighten();
    else if (act === 'flip') this._flip();
    else if (act === 'accept' || act === 'decline') this._answer(a.dataset.id, act === 'accept');
    else if (act === 'nearadd') this._nearAdd(a);
    else if (act === 'aftab') this._afTab(a.dataset.tab);
    else if (act === 'afclear') this._afMode?.('find');
    else if (act === 'afperson') { const p = OTHERS.find(o => o.id === a.dataset.id) || this._afPeople().find(o => o.id === a.dataset.id); if (p) this._afConfirm(p.lat != null ? { ...p, km: km(ME, p) } : p, '', a.classList.contains('af-hit') ? 'code' : 'map', a); }
    else if (act === 'afopen') this.go('thread', a.dataset.id);
    else if (act === 'afsend') this._afSend();
    else if (act === 'afcancel') { const c = this.el.querySelector('.af-card'); if (c && !this.reduce) { c.classList.add('away'); setTimeout(() => { this._afConfirmClose(); this._afMode?.('find', false); }, 220); } else { this._afConfirmClose(); this._afMode?.('find', false); } }
    else if (act === 'afall') { const pp = this.el.querySelector('.af-pp'); const on = pp.classList.toggle('all'); a.textContent = on ? 'Less' : 'See all'; }
    else if (act === 'afname') { this._afMode('find'); const i = this.el.querySelector('.af-in'); i.value = '@' + a.dataset.q; i.dispatchEvent(new Event('input')); }
    else if (act === 'later') { const id = a.dataset.id; (this._later ||= new Set()).add(id); const row = a.closest('.af-rq'); const done = () => { row?.remove(); const sec = this.el.querySelector('.af-inc'); if (sec && !sec.querySelector('.af-rq')) sec.remove(); }; if (row && !this.reduce) { row.classList.add('later'); setTimeout(done, 320); } else done(); this._pillToast(`<span>We'll keep it for later</span>`); }
    else if (act === 'newcode') this._newCode();
    else if (act === 'stgo') this.go(a.dataset.page);
    else if (act === 'gpick') this._gToggle(a.dataset.id, a);
    else if (act === 'gsug') { const x = this._gSuggest()[+a.dataset.k]; if (x) { const D = this._gd, all = x.ids.every(id => D.ids.includes(id)); if (all) D.ids = D.ids.filter(id => !x.ids.includes(id)); else x.ids.forEach(id => { if (!D.ids.includes(id)) D.ids.push(id); }); this._gRefresh(); this.audio?.plop?.(2); try { navigator.vibrate?.(6); } catch {} } }
    else if (act === 'gnext') { if (this._gd.ids.length) this.go('groupname'); }
    else if (act === 'gremove') { const D = this._gd; D.ids = D.ids.filter(id => id !== a.dataset.id); if (!D.ids.length) { this.back(); return; } a.classList.add('gone'); setTimeout(() => { a.remove(); const s = this.el.querySelector('.gr-sugs'); if (s) s.innerHTML = this._gNames().map(n => `<button type="button" data-act="gname" data-v="${esc(n)}">${esc(n)}</button>`).join(''); const i = this.el.querySelector('.gr-name'); if (i) i.placeholder = this._gDefaultName(); const ml = this.el.querySelector('.gx-mline'); if (ml) ml.textContent = this._gMembersLine(); const t = this.el.querySelector('[data-t=members]'); if (t) t.textContent = `Members ${D.ids.length}`; const w = this.el.querySelector('.gx-wide em'); if (w) w.textContent = `· ${D.ids.length + 1} people`; }, this.reduce ? 0 : 220); }
    else if (act === 'gtab') { this._gTab = a.dataset.t; a.parentNode.querySelectorAll('.al-tab').forEach(b => { const on = b === a; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }); this._gFilter(); }
    else if (act === 'gtab2') { this._gTab2 = a.dataset.t; a.parentNode.querySelectorAll('.al-tab').forEach(b => { const on = b === a; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }); this.el.querySelectorAll('.gx-pane').forEach(p => { p.hidden = p.dataset.pane !== a.dataset.t; }); }
    else if (act === 'gphoto') this._gPhotoSheet();
    else if (act === 'gpsclose') this._gPsClose();
    else if (act === 'gcam' || act === 'glib') { this._gPsClose(); this.el.querySelector(act === 'gcam' ? '.gx-file:not(.gx-lib)' : '.gx-lib')?.click(); }
    else if (act === 'gphotorm') { this._gPsClose(); delete this._gd.photo; this._gLook(); }
    else if (act === 'gpin') { const id = a.dataset.id, P = this.data.pins ||= []; const on = !P.includes(id); if (on) P.push(id); else P.splice(P.indexOf(id), 1); this._save(); a.setAttribute('aria-pressed', String(on)); a.querySelector('b').textContent = on ? 'Pinned to the top' : 'Pin to the top'; a.querySelector('.gx-ch').textContent = on ? '✓' : '›'; this._pillToast(`${IC.pin}<span>${on ? 'Pinned' : 'Unpinned'}</span>`); }
    else if (act === 'gemoji' || act === 'gcolor') { const D = this._gd; if (act === 'gemoji') { D.emoji = a.dataset.v; delete D.photo; } else D.color = a.dataset.v; if (act === 'gcolor') a.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === a))); this._gLook(); this.audio?.plop?.(1); }
    else if (act === 'gname') { const i = this.el.querySelector('.gr-name'); i.value = a.dataset.v; i.dispatchEvent(new Event('input')); i.focus(); }
    else if (act === 'ghello') { const on = a.getAttribute('aria-checked') !== 'true'; a.setAttribute('aria-checked', String(on)); this._gd.hello = on; this.audio?.plop?.(on ? 2 : 0); }
    else if (act === 'gopen') { const id = a.dataset.id; this.stack = [{ page: 'list' }]; this.go('thread', id); }
    else if (act === 'ginvite') this._gInvite(a.dataset.id);
    else if (act === 'stbio') { if (a.getAttribute('aria-checked') !== 'true') this._bioSetup().then(() => { a.setAttribute('aria-checked', 'true'); this._toast('Face ID / fingerprint is on'); }).catch(() => this._toast("Couldn't set it up")); else { delete this.data.bio; this._save(); a.setAttribute('aria-checked', 'false'); } }
    else if (act === 'stsw') this._stToggle(a);
    else if (act === 'ststatus') this._editStatus(a);
    else if (act === 'stmycode') this.go('add', { tab: 'mine' });
    else if (act === 'stlevel') { this._setS('lockLevel', a.dataset.level); a.parentNode.querySelectorAll('button').forEach(b => { const on = b === a; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); this.audio?.plop?.(1); }
    else if (act === 'stlock') { const id = a.dataset.id; if (this.data.locks[id]) this.go('lockcode', 'remove:' + id); else { a.classList.add('freezing'); try { navigator.vibrate?.(8); } catch {} setTimeout(() => { this._lockDraft = { ids: [id], level: this.S.lockLevel, first: null }; this.go('lockcode', 'set'); }, this.reduce ? 0 : 380); } }
    else if (act === 'stfind') { this._setS('findMe', a.dataset.v); a.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === a))); const h = this.el.querySelector('.st-sub .st-seg + .st-hint'); if (h) h.textContent = a.dataset.v === 'code' ? 'Only people with your invite code can add you.' : 'Others see your city — never your exact spot.'; this.audio?.plop?.(1); }
    else if (act === 'stblocked') this._toast("You haven't blocked anyone");
    else if (act === 'stchats') { const o = ['all', 'friends', 'off'], v = o[(o.indexOf(this.S.nChats) + 1) % 3]; this._setS('nChats', v); a.querySelector('.st-val').textContent = { all: 'Everyone', friends: 'Friends', off: 'Off' }[v]; this.audio?.plop?.(1); }
    else if (act === 'stmuted') { const m = this.el.querySelector('.st-muted'); m.hidden = !m.hidden; a.classList.toggle('open', !m.hidden); }
    else if (act === 'stunmute') { const id = a.dataset.id, L = this.data.mutes || []; if (L.includes(id)) L.splice(L.indexOf(id), 1); delete (this.data.muteUntil || {})[id]; this._save(); const row = a.closest('.st-mrow'); row.classList.add('gone'); setTimeout(() => { row.remove(); const v = this.el.querySelector('[data-act=stmuted] .st-val'); if (v) v.textContent = String(L.length); }, this.reduce ? 0 : 250); this._pillToast(`${IC.bell}<span>Unmuted</span>`); }
    else if (act === 'stkind') { this._setS('sendKind', a.dataset.v); a.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === a))); this.audio?.plop?.(1); }
    else if (act === 'cancelreq') this._cancelReq(a.dataset.req);
    else if (act === 'waitall') this._waitSheet(true);
    else if (act === 'allfilter') { this._allFilter = a.dataset.f; this.el.querySelectorAll('.al-tab').forEach(c => { c.classList.toggle('on', c === a); c.setAttribute('aria-selected', String(c === a)); }); this._allRefresh(); }
    else if (act === 'pin' || act === 'mute') { const k = act === 'pin' ? 'pins' : 'mutes', L = this.data[k] ||= [], id = a.dataset.id, i = L.indexOf(id); if (i < 0) L.push(id); else L.splice(i, 1); this._save(); this.audio?.plop?.(1); this._toast(act === 'pin' ? (i < 0 ? 'Pinned to the top' : 'Unpinned') : (i < 0 ? 'Muted' : 'Unmuted')); this._allRefresh(); }
    else if (act === 'lockchat') { const id = a.dataset.id; if (this.data.locks[id]) this.go('lockcode', 'remove:' + id); else { this._lockDraft = { ids: [id] }; this.go('locklevel'); } }
    else if (act === 'lvclose') this._lvClose();
    else if (act === 'thplus') { const t = this.el.querySelector('.th-tray'); t.hidden = !t.hidden; a.setAttribute('aria-expanded', String(!t.hidden)); a.classList.toggle('open', !t.hidden); }
    else if (act === 'thphoto') { this.el.querySelector('.th-tray').hidden = true; this.el.querySelector('.th-file').click(); }
    else if (act === 'thmic') { const t = this.el.querySelector('.th-tray'); if (t) t.hidden = true; this._voice(this.el.querySelector('.th-cp').dataset.thread, a); }
    else if (act === 'thbottle') { const id = this.el.querySelector('.th-cp').dataset.thread; this.close(); this.onBottle?.(id); }
    else if (act === 'thplay') { const th = this.el.querySelector('.th'), id = th.querySelector('.th-cp').dataset.thread, m = (this.data.messages[id] || [])[+a.dataset.mi]; if (!m?.voice) return;
      if (this._audioEl && this._audioBtn === a) { this._audioEl.pause(); this._audioEl = null; a.innerHTML = IC.play; return; }
      this._audioEl?.pause(); if (this._audioBtn) this._audioBtn.innerHTML = IC.play; const au = new Audio(m.voice); this._audioEl = au; this._audioBtn = a; a.innerHTML = IC.pause; au.onended = () => { a.innerHTML = IC.play; this._audioEl = null; }; au.play().catch(() => {}); }
    else if (act === 'thnoreply') { this._reply = null; this._showReply(); }
    else if (act === 'thfclose') this._bubbleFocusClose();
    else if (act === 'threply') { const b = this._bubbleFocusClose(); if (b) this._replyTo(b); }
    else if (act === 'thcopy') { const b = this._bubbleFocusClose(); const t = b?.querySelector('.th-text')?.textContent || ''; if (t) navigator.clipboard?.writeText(t).then(() => this._pillToast(`${IC.copy}<span>Copied</span>`)).catch(() => {}); }
    else if (act === 'thletter') { this._bubbleFocusClose(); const id = this.el.querySelector('.th-cp').dataset.thread; this.close(); this.onWrite?.(id); }
    else if (act === 'threact') { const b = this._bubbleFocusClose(), info = this._threadMsg(b); if (info?.m) { info.m.react = info.m.react === a.dataset.e ? undefined : a.dataset.e; this._save(); this._threadRedraw(); try { navigator.vibrate?.(6); } catch {} } }
    else if (act === 'thmore') this._threadMore(a);
    else if (act === 'thpin' || act === 'thmute') { const id = this.el.querySelector('.th-cp').dataset.thread, k = act === 'thpin' ? 'pins' : 'mutes', L = this.data[k] ||= [], i = L.indexOf(id); if (i < 0) L.push(id); else L.splice(i, 1); this._save(); this.el.querySelector('.th-pop')?.remove();
      this._pillToast(act === 'thpin' ? `${IC.pin}<span>${i < 0 ? 'Pinned to the top' : 'Unpinned'}</span>` : `${i < 0 ? IC.bellOff : IC.bell}<span>${i < 0 ? 'Muted' : 'Unmuted'}</span>`); if (act === 'thpin') this._threadRedraw(); }
    else if (act === 'thlock') { const id = this.el.querySelector('.th-cp').dataset.thread; this.el.querySelector('.th-pop')?.remove(); if (this.data.locks[id]) this.go('lockcode', 'remove:' + id); else { this._lockDraft = { ids: [id] }; this.go('locklevel'); } }
    else if (act === 'thmap') { const id = this.el.querySelector('.th-cp').dataset.thread; this.close(); this.onMapPerson?.(id); }
    else if (act === 'lvchat') { const id = this.el.querySelector('.al-lv')?.dataset.id; this._lvClose(() => { if (this.data.locks[id]) this._challenge(id, a, () => this.go('thread', id)); else this.go('thread', id); }); }
    else if (act === 'lvpin' || act === 'lvmute' || act === 'lvlock') this._lvAction(act.slice(2));
    else if (act === 'peekclose' || act === 'peekopen') { const o = this.el.querySelector('.c-peekov'); o?.classList.add('out'); setTimeout(() => o?.remove(), this.reduce ? 0 : 220); if (act === 'peekopen') { const id = a.dataset.id; if (this.data.locks[id]) this._challenge(id, a, () => this.go('thread', id)); else this.go('thread', id); } }
    else if (act === 'waitclose') this._waitSheet(false);
    else if (act === 'nudgeall') this._nudgeAll();
    else if (act === 'resend') this._resend(a.dataset.req);
    else if (act === 'sayhi') { const id = a.dataset.id; (this.data.messages[id] ||= []).push({ from: 'me', text: 'Hi 👋', at: Date.now() }); this._save(); this._render(null); }
    else if (act === 'torch') this._torch();
    else if (act === 'upload') this.el.querySelector('.c-scan input[type=file]')?.click();
    else if (act === 'mode') this._scanMode(a.dataset.mode);
    else if (act === 'scansend') this._scanSend(false);
    else if (act === 'scanmore') this._scanSend(true);
    else if (act === 'notthem') this._scanResume(false);
    else if (act === 'typecode') { this.back(); setTimeout(() => { this._afTab?.('find'); if (this._afMode) this._afMode('code'); else this.el.querySelector('.c-code.six input')?.focus(); }, 350); }
    else if (act === 'create') this._createGroup();
    else if (act === 'write') { const id = a.dataset.id; if (this.el.querySelector('.al-lv')) this._markRead(id); this.close(); this.onWrite?.(id); }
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

  /** Tap a shell or a starfish: it wiggles, with a soft clack. */
  _wiggle(g) {
    if (this.reduce) return;
    g.classList.remove('wig'); void g.getBBox?.(); requestAnimationFrame(() => g.classList.add('wig'));
    setTimeout(() => g.classList.remove('wig'), 700);
    this.audio?.plop?.(Math.floor(Math.random() * 3)); try { navigator.vibrate?.(4); } catch {}
  }

  /** Calm mode: hide the shells and coral (remembered; on by default with reduced motion). */
  _toggleCalm(btn) {
    this._calm = !this._calm; try { localStorage.setItem('ocean.calm', this._calm ? '1' : '0'); } catch {}
    this.el.querySelector('.c-scroll.add')?.classList.toggle('calm', this._calm); this.el.classList.toggle('calm', this._calm);
    btn.setAttribute('aria-pressed', String(this._calm));
    this._toast(this._calm ? 'Calm mode — shells tucked away' : 'Shells are back');
  }

  /** Scan their code: the page sinks under the water (blurs, goes deep blue) and the mask fades in. */
  _dive() {
    if (this.reduce || this.stack.at(-1)?.page !== 'add') { this.go('scan'); return; }
    this.el.classList.add('diving'); this.audio?.whoosh?.();
    setTimeout(() => { this.el.classList.remove('diving'); this.stack.push({ page: 'scan' }); this._render(null); this.el.classList.add('mask-in'); setTimeout(() => this.el.classList.remove('mask-in'), 600); }, 340);
  }
  /** Out of the scanner: back up to the surface (the page un-blurs from deep blue). */
  _surface() {
    this.stack.at(-1).arg = { ...(this.stack.at(-1).arg || {}), surface: true };
    this._render(null);
    this.stack.at(-1).arg = { ...this.stack.at(-1).arg, surface: false };
    if (this.reduce) return;
    this.el.classList.add('surfacing'); setTimeout(() => this.el.classList.remove('surfacing'), 650);
  }

  /** Copy: a shine wipes across, the icon turns into a tick, a "Copied" bubble floats up and pops. */
  async _copy(btn, text, msg) {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { ok = false; }
    if (!ok) { this._toast(text); return; }
    try { navigator.vibrate?.(6); } catch {}
    this.audio?.plop?.(1);
    const shine = btn?.closest('.c-mycode, .c-linkrow') || (btn?.classList.contains('pearl') ? this.el.querySelector('.c-mycode') : btn);
    shine?.classList.remove('shine'); void shine?.offsetWidth; shine?.classList.add('shine');
    btn?.classList.add('done'); setTimeout(() => btn?.classList.remove('done'), 1500);
    if (!btn || this.reduce) { this._toast(msg); return; }
    const r = btn.getBoundingClientRect(), b = document.createElement('span');
    b.className = 'c-copied'; b.textContent = 'Copied'; b.setAttribute('role', 'status');
    b.style.left = (r.left + r.width / 2) + 'px'; b.style.top = r.top + 'px';
    this.el.appendChild(b); setTimeout(() => b.remove(), 1300);
  }

  /** Share: the icon folds into a little paper plane that flies off, then the share sheet. */
  async _share(btn) {
    if (btn && !this.reduce) {
      const ic = btn.querySelector('.c-shic');
      if (ic) { ic.innerHTML = IC.bottleIc; btn.classList.remove('flying'); void btn.offsetWidth; btn.classList.add('flying'); }
      await new Promise(r => setTimeout(r, 480));
      setTimeout(() => { if (ic) ic.innerHTML = IC.share; btn.classList.remove('flying'); }, 300);
    }
    const text = `Add me on Ocean — my code is ${this.code.slice(0, 3)}·${this.code.slice(3)}`;
    if (navigator.share) { try { await navigator.share({ title: 'Ocean', text, url: this.inviteUrl }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${this.inviteUrl}`); this._toast('Invite link copied'); } catch { this._toast(this.inviteUrl); }
  }

  /** Tap the QR: it fills the width on white so it scans easily; tap again to put it back. */
  _brighten() {
    const cv = this.el.querySelector('.c-qr canvas'); if (!cv) return;
    const o = document.createElement('div'); o.className = 'c-bright'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Your QR code, big');
    o.innerHTML = `<div class="c-bright-card"><img alt="Your invite QR code" src="${cv.toDataURL()}"><span class="c-qr-logo">${IC.wave}</span></div><p>Hold steady — let them scan it</p><small>Tap anywhere to close</small>`;
    o.addEventListener('click', e => { e.stopPropagation(); o.classList.add('out'); setTimeout(() => o.remove(), this.reduce ? 0 : 220); });
    this.el.appendChild(o);
    try { navigator.vibrate?.(5); } catch {}
  }

  /** Tap the card: it flips over to show your link and what they'll see. */
  _flip() {
    const f = this.el.querySelector('.c-flip'); if (!f || this._flipping) return;
    const on = !f.classList.contains('flipped'), lid = f.querySelector('.c-lid');
    const turn = () => {
      f.classList.toggle('flipped', on);
      f.querySelector('.front').setAttribute('aria-hidden', String(on)); f.querySelector('.back').setAttribute('aria-hidden', String(!on));
    };
    this.audio?.crease?.(1);
    if (this.reduce || !lid) { turn(); return; }
    this._flipping = true; lid.classList.remove('shut'); void lid.getBBox?.(); lid.classList.add('shut');   // the lid closes over it…
    setTimeout(turn, 260);                                                // …it turns over inside…
    setTimeout(() => { lid.classList.remove('shut'); this._flipping = false; }, 820);   // …and opens again
  }


  /** Your QR stamps itself onto the card like a ripple: squares appear from the middle outward, the
   *  wave logo lands in the centre last, and the card then floats (rocks gently). */
  async _drawQR(again) {
    const cv = this.el.querySelector('.c-qr canvas'); if (!cv) return;
    const qr = QRCode.create(this.inviteUrl, { errorCorrectionLevel: 'H' });   // H: the logo in the middle doesn't hurt it
    const n = qr.modules.size, data = qr.modules.data, q = 2, cell = cv.width / (n + q * 2);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    const mid = (n - 1) / 2, holeS = cell * Math.round(n * 0.26), hx = (cv.width - holeS) / 2;
    const items = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (data[r * n + c] && !finder(r, c)) items.push({ d: Math.hypot(r - mid, c - mid), r, c });
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) items.push({ d: Math.hypot(r + 3 - mid, c + 3 - mid), r, c, f: true });
    items.sort((a, b) => a.d - b.d);
    const drawOne = it => {
      g.fillStyle = '#121a0c';
      if (!it.f) { g.fillRect((it.c + q) * cell, (it.r + q) * cell, cell + 0.4, cell + 0.4); return; }
      const x = (it.c + q) * cell, y = (it.r + q) * cell, S = 7 * cell;              // rounded finder squares
      g.beginPath(); g.roundRect(x, y, S, S, cell * 1.6); g.roundRect(x + cell, y + cell, S - 2 * cell, S - 2 * cell, cell); g.fill('evenodd');
      g.beginPath(); g.roundRect(x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, cell * 0.8); g.fill();
    };
    const hole = () => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(hx, hx, holeS, holeS, cell * 2); g.fill(); };
    const card = this.el.querySelector('.c-flip, .af-oy'), logo = this.el.querySelector('.c-qr-logo');
    if (!again) this._wireCode();
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    if (this.reduce) { items.forEach(drawOne); hole(); card?.classList.add('stamped'); return; }
    logo?.classList.add('waiting');
    const t0 = performance.now(), dur = 700, maxD = items.at(-1).d;
    let k = 0;
    const step = now => {
      if (!cv.isConnected) return;
      const reach = Math.min(1, (now - t0) / dur) * maxD;
      while (k < items.length && items[k].d <= reach) drawOne(items[k++]);
      hole();
      if (k < items.length) requestAnimationFrame(step);
      else { logo?.classList.remove('waiting'); logo?.classList.add('land'); card?.classList.add('stamped'); setTimeout(() => this.audio?.plop?.(3), 120); }
    };
    if (again) logo?.classList.remove('land');
    setTimeout(() => requestAnimationFrame(step), again ? 120 : this.el.querySelector('.c-tidein') ? 700 : 260);   // (after the tide's gone out and the card has risen)
  }

  /** Their code: six boxes that fill with a little water as you type; the next one glows. Paste a code
   *  or an invite link and all six fill in a quick ripple. Tap anywhere on the row to type. */
  _wireCode() {
    const wrap = this.el.querySelector('.c-code.six'); if (!wrap) return;
    const boxes = [...wrap.querySelectorAll('input')];
    const value = () => boxes.map(b => b.value).join('');
    const sync = () => {
      const k = boxes.findIndex(b => !b.value);
      boxes.forEach((b, i) => { const s = b.parentNode; s.classList.toggle('filled', !!b.value); s.classList.toggle('next', i === k); s.classList.toggle('odd', LOOKALIKE.test(b.value)); s.classList.remove('sink'); });
      wrap.classList.remove('bad');
      this._onCodeType?.(boxes.map(b => b.value).join(''));
    };
    const check = () => { sync(); const v = value(); if (v.length === 6) this._checkCode(v); };
    const fill = (str, from = 0) => {                                  // a paste: a quick left-to-right ripple
      const ch = [...str].slice(0, 6 - from);
      ch.forEach((c, j) => setTimeout(() => {
        const b = boxes[from + j]; b.value = c; b.parentNode.classList.remove('drop'); void b.offsetWidth; b.parentNode.classList.add('drop'); this.audio?.plop?.(j % 3); sync();
        if (j === ch.length - 1) { (boxes[Math.min(5, from + ch.length)]).focus({ preventScroll: true }); check(); }
      }, this.reduce ? 0 : j * 60));
    };
    const fromText = t => { const m = /[?&]invite=([A-Za-z0-9]{6})/.exec(t || ''); return this._clean(m ? m[1] : t); };
    this._fillCode = v => { boxes.forEach(b => { b.value = ''; }); sync(); fill(v, 0); };
    boxes.forEach((b, i) => {
      b.addEventListener('input', () => {
        const v = this._clean(b.value);
        if (v.length > 1) { b.value = ''; fill(v, i); return; }          // (autofill / a fast paste)
        b.value = v;
        if (v) { this.audio?.plop?.(i % 3); try { navigator.vibrate?.(3); } catch {} if (boxes[i + 1]) boxes[i + 1].focus({ preventScroll: true }); }
        check();
      });
      b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); sync(); } });
      b.addEventListener('paste', e => { const v = fromText(e.clipboardData?.getData('text')); if (v) { e.preventDefault(); fill(v, 0); } });
    });
    // typing: keep the boxes and the hint just above the keyboard, and let the shells fade back
    const sc = this.el.querySelector('.c-scroll.add'), hint = this.el.querySelector('.c-codehint');
    wrap.addEventListener('focusin', () => {
      sc?.classList.add('typing');
      const fit = () => hint?.scrollIntoView({ block: 'end', behavior: this.reduce ? 'auto' : 'smooth' });
      setTimeout(fit, 300); window.visualViewport?.addEventListener('resize', fit, { once: true });
    });
    wrap.addEventListener('focusout', () => setTimeout(() => { if (!wrap.contains(document.activeElement)) sc?.classList.remove('typing'); }, 50));
    // a big hit area: tapping anywhere on the row types into the next empty box
    wrap.addEventListener('pointerdown', e => { if (e.target.tagName === 'INPUT') return; e.preventDefault(); (boxes.find(b => !b.value) || boxes[5]).focus(); });
    sync();
  }

  /** All six in: the boxes link up with a wave while it checks. Right → their bubble rises above the
   *  boxes; wrong → the boxes wobble, the wrong characters sink, and the hint says why. */
  _checkCode(code, how = 'code') {
    const wrap = this.el.querySelector('.c-code.six'), hint = this.el.querySelector('.c-codehint');
    const say = (msg, kind) => { if (!hint) { this._toast(msg); return; } hint.textContent = msg; hint.className = 'c-codehint ' + (kind || ''); hint.setAttribute('role', kind === 'bad' ? 'alert' : 'status'); };
    if (!wrap) {                                                        // (not on the page: just send it)
      if (code === this.code || LOOKALIKE.test(code) || this.data.requests.some(r => r.code === code)) { this._toast(code === this.code ? "That's your own code" : "That code didn't work"); return; }
      this._sendRequest(this._personFor(code), code, 'code'); this._toast('Request sent!'); return;
    }
    if (this._checking) return; this._checking = true;
    wrap.classList.add('checking'); say('Checking…');
    setTimeout(() => {
      this._checking = false; wrap.classList.remove('checking');
      const boxes = [...wrap.querySelectorAll('.c-box')];
      const odd = [...code].map((c, i) => LOOKALIKE.test(c) ? i : -1).filter(i => i >= 0);
      let err = null, sink = [];
      if (code === this.code) { err = "That's your own code — send it to a friend instead."; sink = [0, 1, 2, 3, 4, 5]; }
      else if (odd.length) { err = `Ocean codes never use O, 0, I, 1 or L — check character ${odd.map(i => i + 1).join(' and ')}.`; sink = odd; }
      else if (this.data.requests.some(r => r.code === code)) { err = "You've already asked them — they're drifting below."; sink = [0, 1, 2, 3, 4, 5]; }
      else if (this.friends.some(f => f.code === code)) { err = "You're already friends."; sink = [0, 1, 2, 3, 4, 5]; }
      if (err) {
        wrap.classList.remove('bad'); void wrap.offsetWidth; wrap.classList.add('bad');
        sink.forEach(i => boxes[i].classList.add('sink'));                // the water drains out of them, with a gurgle
        [0, 120, 260].forEach((t, k) => setTimeout(() => this.audio?.plop?.(k), t));
        say(err, 'bad'); try { navigator.vibrate?.([20, 40, 20]); } catch {}
        return;
      }
      const p = this._personFor(code);
      this.audio?.ready?.(); try { navigator.vibrate?.(12); } catch {}
      say(`Found ${p.name} in ${p.city}!`, 'ok');
      if (this.el.querySelector('.af-confirm')) { this._fizz(wrap, 10); this._afConfirm(p, code, how, wrap); return; }
      const f = this.el.querySelector('.c-found');
      if (!f) { this._sendRequest(p, code, how, wrap); return; }
      f.innerHTML = `${avatar(p)}<b>${esc(p.name)}</b>`; f.classList.remove('up'); void f.offsetWidth; f.classList.add('up');
      this._fizz(wrap, 10);                                               // up out of the water, with a splash
      setTimeout(() => this._sendRequest(p, code, how, f), this.reduce ? 200 : 900);
    }, this.reduce ? 100 : 650);
  }

  /** (demo) Who a code belongs to: always the same person for the same code. */
  _personFor(code) {
    const h = [...code].reduce((a, c) => a + c.charCodeAt(0) * 7, 0), [name, city, color] = CODE_PEOPLE[h % CODE_PEOPLE.length];
    return { id: 'c-' + code.toLowerCase(), name, city, color, initials: name.slice(0, 2).toUpperCase(), code };
  }

  /** (kept for the invite link) */
  _submitCode(code) { if (this.stack.at(-1)?.page === 'add' && this._fillCode) this._fillCode(code); else this._checkCode(code); }

  /** Send a request: it rolls into a little bottle that bobs down into the Waiting lane. */
  _sendRequest(p, code, via, fromEl, flyHtml) {
    if (this.data.requests.some(r => r.id === p.id || r.name.toLowerCase() === p.name.toLowerCase())) return;
    const r = { key: p.id, id: p.id, name: p.name, code, via, at: Date.now(), color: p.color, initials: p.initials, city: p.city, person: p };
    this.data.requests.unshift(r); this._save();
    const start = fromEl?.getBoundingClientRect();
    this._refreshLane();
    const row = this.el.querySelector(`.c-wst[data-req="${CSS.escape(r.key)}"]`);
    if (row && start && !this.reduce) {                                  // it flies from where it started to the front of the stack
      row.closest('.c-wcard, .af-drift')?.scrollIntoView?.({ block: 'center' });
      const end = row.getBoundingClientRect(), b = document.createElement('span');
      b.className = 'c-flybottle' + (flyHtml ? ' bub' : ''); b.innerHTML = flyHtml || (this.el.querySelector('.af-drift') ? IC.bottleIc : conchIcon());
      b.style.left = (start.left + start.width / 2) + 'px'; b.style.top = (start.top + start.height / 2) + 'px';
      b.style.setProperty('--tx', (end.left + end.width / 2 - start.left - start.width / 2).toFixed(0) + 'px');
      b.style.setProperty('--ty', (end.top + end.height / 2 - start.top - start.height / 2).toFixed(0) + 'px');
      row.classList.add('arriving'); this.el.appendChild(b);
      setTimeout(() => { b.remove(); row.classList.remove('arriving'); row.classList.add('landed'); }, 900);
    }
    this.audio?.plop?.(4);
    const hint = this.el.querySelector('.c-codehint');
    if (hint && via !== 'map') { hint.textContent = `Request sent to ${p.name}! The chat opens when they accept.`; hint.className = 'c-codehint ok'; }
    if (via !== 'map') setTimeout(() => { const w = this.el.querySelector('.c-code.six'); if (w) { w.querySelectorAll('input').forEach(i => { i.value = ''; }); w.querySelectorAll('.c-box').forEach(x => x.classList.remove('filled', 'drop')); w.querySelector('.c-box')?.classList.add('next'); } this.el.querySelector('.c-found')?.classList.remove('up'); }, 600);
    this.onRequested?.(p, via);
    // (demo) they accept a little later
    clearTimeout(this._acceptT?.[r.key]); (this._acceptT ||= {})[r.key] = setTimeout(() => this._theyAccepted(r.key), via === 'map' ? 20000 : 12000);
  }

  /** From the map's Add friend (or the Nearby strip). */
  request(p, via = 'map', fromEl) { this._sendRequest({ id: p.id, name: p.name, city: p.city, color: p.color, initials: p.initials, photo: p.photo, online: p.online, tz: p.tz, lat: p.lat, lon: p.lon }, '', via, fromEl); }

  _refreshLane() {
    const w = this.el.querySelector('.c-lanewrap');
    if (w) w.innerHTML = w.classList.contains('af-dw') ? this._driftHTML() : this._laneHTML();
    else if (this.stack.at(-1)?.page === 'all') { const open = !!this.el.querySelector('.c-wsheet'); this._render(null); if (open) this._waitSheet(); return; }
    if (this.el.querySelector('.c-wsheet')) this._waitSheet();
    this._wireLane();
  }

  /** Held the conch: the sea in your ear, and a Nudge all. */
  _conchTip(card) {
    if (!card) return;
    this.el.querySelector('.c-wtip')?.remove();
    const n = this.data.requests.length, t = document.createElement('div'); t.className = 'c-wtip'; t.setAttribute('role', 'status');
    t.innerHTML = `<span>${n} waiting · nudge them all?</span><button type="button" data-act="nudgeall">Nudge all</button>`;
    card.appendChild(t); card.classList.add('held');
    this.audio?.whoosh?.(); try { navigator.vibrate?.(8); } catch {}
    const off = e => { if (e && t.contains(e.target)) return; t.remove(); card.classList.remove('held'); removeEventListener('pointerdown', off, true); };
    setTimeout(() => addEventListener('pointerdown', off, true), 0); setTimeout(off, 4000);
  }

  _cancelReq(key) {
    const row = this.el.querySelector(`.c-wsheet .c-wrow[data-req="${CSS.escape(key)}"]`), st = this.el.querySelector(`.c-wst[data-req="${CSS.escape(key)}"]`);
    clearTimeout(this._acceptT?.[key]);
    const done = () => { this.data.requests = this.data.requests.filter(r => this._rkey(r) !== key); this._save(); this._refreshLane(); };
    if (!this.reduce) { row?.classList.add('sinking'); st?.classList.add('sinking'); setTimeout(done, 380); } else done();
    try { navigator.vibrate?.(8); } catch {}
  }
  _hop(keys) {
    if (this.reduce) return;
    keys.forEach((k, i) => setTimeout(() => { const e = this.el.querySelector(`.c-wst[data-req="${CSS.escape(k)}"]`); if (e) { e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); } }, i * 90));
  }
  _resend(key) {
    const r = this.data.requests.find(x => this._rkey(x) === key); if (!r) return;
    r.nudged = Date.now(); this._save(); this._refreshLane(); this._hop([key]);
    this._toast(`Nudged ${r.name} again`); this.audio?.plop?.(2);
  }
  /** Nudge all: everyone gets a fresh nudge; the faces hop one after another. */
  _nudgeAll() {
    const R = this.data.requests; if (!R.length) return;
    R.forEach(r => { r.nudged = Date.now(); }); this._save(); this._refreshLane(); this._hop(R.map(r => this._rkey(r)));
    this.audio?.whoosh?.(); try { navigator.vibrate?.([8, 40, 8]); } catch {}
    this._toast(R.length === 1 ? `Nudged ${R[0].name}` : `Nudged ${R.length} friends`);
  }

  /** (demo) Someone you asked said yes: their bottle uncorks with a fizz of bubbles, their circle joins
   *  your friends row with a splash, and (if you're here) their chat opens with "Say hi 👋" ready. */
  _theyAccepted(key) {
    const r = this.data.requests.find(x => this._rkey(x) === key); if (!r) return;
    const base = r.person || OTHERS.find(o => o.id === r.id) || { id: r.id || 'c-' + (r.code || r.name).toLowerCase(), name: r.name, color: r.color, initials: r.initials, city: r.city };
    const p = { ...base, isNew: true, since: Date.now(), code: r.code || undefined };
    const st = this.el.querySelector(`.c-wst[data-req="${CSS.escape(key)}"]`), here = this.isOpen && !!this.el.querySelector('.c-wcard, .af-drift');
    const finish = () => {
      this.data.requests = this.data.requests.filter(x => this._rkey(x) !== key); this._save();
      this._befriend(p, 'accepted');
      if (here && ['add', 'all'].includes(this.stack.at(-1)?.page)) { this._waitSheet(false); this.go('thread', p.id); } else if (this.isOpen) this._refreshLane();
    };
    this.audio?.cork?.();
    if (st && !this.reduce) {                                             // their face pops out of the stack with a splash; the count ticks down
      st.classList.add('popout'); this._fizz(st, 16); try { navigator.vibrate?.([10, 40, 20]); } catch {}
      const n = this.el.querySelector('.c-wn'); if (n) { n.textContent = Math.max(0, this.data.requests.length - 1); n.classList.remove('tick'); void n.offsetWidth; n.classList.add('tick'); }
      setTimeout(finish, 1000);
    } else finish();
  }

  /** A burst of little bubbles out of an element (an uncorked bottle, an accepted card). */
  _fizz(el, n = 14) {
    if (!el || this.reduce) return;
    const r = el.getBoundingClientRect();
    for (let k = 0; k < n; k++) {
      const d = document.createElement('i'); d.className = 'c-fizz';
      d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height * 0.2) + 'px';
      d.style.setProperty('--dx', ((Math.random() - 0.5) * 120).toFixed(0) + 'px'); d.style.setProperty('--dy', (-50 - Math.random() * 90).toFixed(0) + 'px');
      d.style.setProperty('--s', (4 + Math.random() * 9).toFixed(0) + 'px'); d.style.animationDelay = (Math.random() * 0.2).toFixed(2) + 's';
      d.style.background = ['#9fe6d6', '#ffd36b', '#f2b8c6', '#a9d6f0', '#fff'][k % 5];
      this.el.appendChild(d); setTimeout(() => d.remove(), 1200);
    }
  }

  /** Friends now: kept on this device, into the chats and the letter's row (the app does the row). */
  _befriend(p, how) {
    if (this.friends.some(f => f.id === p.id)) return;
    addFriend({ ...p, isNew: true, since: p.since || Date.now() });
    this.data.incoming = (this.data.incoming || []).filter(x => x.id !== p.id); this._save();
    this.onFriendAdded?.(this.friends.find(f => f.id === p.id) || p, how);
  }

  /** A request to you: accept (a green wave, then a splash into your row) or decline (it sinks away). */
  _answer(id, yes) {
    const card = this.el.querySelector(`[data-rq="${CSS.escape(id)}"]`);
    const r = (this.data.incoming || []).find(x => x.id === id); if (!r) return;
    const p = OTHERS.find(o => o.id === id);
    const done = () => {
      if (yes && p) this._befriend({ ...p, since: Date.now() }, 'accepted-by-me');
      else { this.data.incoming = this.data.incoming.filter(x => x.id !== id); this._save(); }
      if (yes && p) { this.go('thread', p.id); return; }
      this._render(null);
    };
    try { navigator.vibrate?.(yes ? [10, 40, 18] : 8); } catch {}
    if (yes) { this.audio?.cork?.(); this._fizz(card); } else this.audio?.plop?.(0);
    if (card && !this.reduce) { card.classList.add(yes ? 'yes' : 'no'); setTimeout(done, yes ? 650 : 450); } else done();
  }

  /** Nearby on the ocean: Add → "Sent ✓" with a little wake behind it. */
  _nearAdd(btn) {
    const p = OTHERS.find(o => o.id === btn.dataset.id); if (!p || btn.disabled) return;
    if (btn.classList.contains('af-plus')) {
      btn.innerHTML = IC.check; btn.disabled = true; btn.classList.add('sent'); btn.setAttribute('aria-label', `Request sent to ${p.name}`); btn.closest('.af-pc')?.classList.add('sent');
      this.request(p, 'map', btn);
      const r = this.data.requests.find(x => x.id === p.id), key = r && this._rkey(r);
      this._pillToast(`${IC.check}<span>Bottle on its way to ${esc(p.name)}</span>`, key ? () => { this._cancelReq(key); btn.disabled = false; btn.classList.remove('sent'); btn.innerHTML = '<span>+</span>'; btn.closest('.af-pc')?.classList.remove('sent'); } : null);
      return;
    }
    if (btn.classList.contains('c-pb')) { btn.classList.add('sent'); btn.disabled = true; btn.setAttribute('aria-label', `Request sent to ${p.name}`); }
    else { btn.textContent = 'Sent ✓'; btn.disabled = true; btn.classList.add('sent'); }
    this.request(p, 'map', btn);
  }

  /** Swipe gestures on this page: request cards (right accept / left decline), the flip card, and
   *  the bell's highlighted request scrolled into view. */
  _wireAdd(arg) {
    const top = () => this.el.querySelector('.c-rq');
    let d = null;
    const sc = this.el.querySelector('.c-scroll.add'); if (!sc) return;
    sc.addEventListener('pointerdown', e => {
      const c = e.target.closest('.c-rq'); if (!c || c !== top() || e.target.closest('button')) return;
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, c, moved: false };
    });
    sc.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { d.moved = true; d.c.setPointerCapture?.(e.pointerId); d.c.style.transition = 'none'; }
      if (d.moved) { d.c.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; d.c.style.setProperty('--sw', Math.max(-1, Math.min(1, dx / 120)).toFixed(2)); }
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, c = d.c, moved = d.moved; d = null;
      c.style.transition = ''; c.style.transform = ''; c.style.removeProperty('--sw');
      if (moved && Math.abs(dx) > 100) this._answer(c.dataset.rq, dx > 0);
    };
    sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
    if (arg?.highlight) setTimeout(() => this.el.querySelector('.c-rq.hl')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400);
    this.el.querySelector('.c-qr')?.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('c-qr')) { e.preventDefault(); this._brighten(); } });
    if (this._calm) this.el.classList.add('calm');
    this._wireFind();
    this.el.classList.toggle('af-lit', (this._addTab || 'find') === 'mine');
    this.el.classList.toggle('af2-mine', (this._addTab || 'find') === 'mine');
    this.el.querySelectorAll('.af-pc').forEach(c => c.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); c.click(); } }));
    if (arg?.highlight) setTimeout(() => this.el.querySelector('.af-rq.hl')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400);
  }

  /** Waiting lane: swipe a row left to show Cancel / Resend. */
  _wireLane() {
    for (const f of this.el.querySelectorAll('.c-wfront')) {
      if (f._wired) continue; f._wired = true;
      let d = null;
      f.addEventListener('pointerdown', e => { d = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: f._open ? -150 : 0, moved: false }; });
      f.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x;
        if (!d.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y)) { d.moved = true; f.setPointerCapture?.(e.pointerId); f.style.transition = 'none'; }
        if (d.moved) f.style.transform = `translateX(${Math.max(-170, Math.min(0, d.x0 + dx))}px)`;
      });
      const up = e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x, moved = d.moved, x = d.x0 + dx; d = null; f.style.transition = '';
        if (!moved) { f._open = !f._open; f.style.transform = f._open ? 'translateX(-150px)' : ''; return; }   // (a tap opens it too)
        f._open = x < -60; f.style.transform = f._open ? 'translateX(-150px)' : '';
      };
      f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
      f.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'Enter') { f._open = !f._open; f.style.transform = f._open ? 'translateX(-150px)' : ''; } });
    }
    const conch = this.el.querySelector('.c-wconch');                 // hold the card's conch: hear the sea, and Nudge all
    if (conch && !conch._wired) {
      conch._wired = true; let holdT = 0;
      conch.addEventListener('pointerdown', () => { clearTimeout(holdT); holdT = setTimeout(() => this._conchTip(conch.closest('.c-wcard')), 480); });
      const cancel = () => clearTimeout(holdT); conch.addEventListener('pointerup', cancel); conch.addEventListener('pointerleave', cancel);
      conch.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._conchTip(conch.closest('.c-wcard')); } });
    }
  }


  // --- the scanner: a diving mask (BarcodeDetector where there is one; jsQR otherwise, e.g. iPhone) ----
  async _startScan() {
    const root = this.el.querySelector('.c-scan'), video = root.querySelector('video'), msg = root.querySelector('.c-scan-msg');
    const file = root.querySelector('input[type=file]');
    file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) this._scanImage(f); });
    this._sc = { zoom: 1, seen: null, hits: 0, sent: 0, lastBad: 0, since: performance.now(), paused: false, torch: false, skip: new Map() };
    this._layoutMask(); this._onScanResize ||= () => this._layoutMask(); addEventListener('resize', this._onScanResize);
    this._bindScanGestures(root);
    this._drawMine();
    const noCam = why => { root.classList.add('nocam'); root.querySelector('.c-nocam').hidden = false; root.querySelector('.c-nocam-why').textContent = why; msg.textContent = ''; };
    if (!navigator.mediaDevices?.getUserMedia) { noCam("This browser can't use a camera here."); return; }
    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    } catch (e) { noCam(e?.name === 'NotAllowedError' ? 'Camera permission was not given.' : 'No camera was found.'); return; }
    if (this.stack.at(-1)?.page !== 'scan') { this._stopScan(); return; }
    video.srcObject = this._stream; await video.play().catch(() => {});
    const track = this._stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {};
    this._sc.track = track; this._sc.zoomCaps = caps.zoom || null; this._sc.canTorch = !!caps.torch;
    this._sc.canFocus = (caps.focusMode || []).includes('single-shot') || (caps.focusMode || []).includes('manual');
    root.querySelectorAll('[data-act=torch]').forEach(b => { b.disabled = !caps.torch; });
    const det = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const jsQR = det ? null : (await import('jsqr')).default;
    const cv = root.querySelector('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    let lumAt = 0;
    const tick = async () => {
      if (!this._stream) return;
      const S = this._sc;
      if (!S.paused && !root.classList.contains('mode-mine') && video.readyState >= 2 && video.videoWidth) {
        // look at the middle of the picture (smaller when zoomed in without a camera zoom)
        const z = S.zoomCaps ? 1 : S.zoom, vw = video.videoWidth, vh = video.videoHeight, cw = vw / z, ch = vh / z, x0 = (vw - cw) / 2, y0 = (vh - ch) / 2;
        const w = 420, h = Math.round(w * ch / cw);
        cv.width = w; cv.height = h; g.drawImage(video, x0, y0, cw, ch, 0, 0, w, h);
        let text = null, pts = null;
        if (det) { try { const r = (await det.detect(cv))[0]; if (r) { text = r.rawValue; pts = r.cornerPoints; } } catch {} }
        else { const r = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (r) { text = r.data; const L = r.location; pts = [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner]; } }
        // where it is on screen: canvas → video → the (cover-fitted, maybe CSS-zoomed) video element
        const box = pts ? this._toScreen(pts.map(p => ({ x: x0 + p.x * cw / w, y: y0 + p.y * ch / h })), video) : null;
        this._onScanFrame(text, box);
        if (performance.now() - lumAt > 900) { lumAt = performance.now(); this._checkDark(g, w, h); }
      }
      this._scanT = setTimeout(tick, this.saver ? 320 : 160);
    };
    tick();
  }

  /** Video pixels → screen points (object-fit: cover, plus any CSS zoom). Returns a box. */
  _toScreen(pts, video) {
    const r = video.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight;
    const z = this._sc.zoomCaps ? 1 : this._sc.zoom, W = r.width / z, H = r.height / z;  // (getBoundingClientRect includes the CSS scale)
    const s = Math.max(W / vw, H / vh) * z, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const P = pts.map(p => ({ x: cx + (p.x - vw / 2) * s, y: cy + (p.y - vh / 2) * s }));
    const xs = P.map(p => p.x), ys = P.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  /** Every look: track the code with the frame, hint at distance, and lock on after two steady reads. */
  _onScanFrame(text, box) {
    const S = this._sc, root = this.el.querySelector('.c-scan'), msg = root.querySelector('.c-scan-msg'), tr = root.querySelector('.c-track');
    if (!text || !box) {
      S.hits = 0;
      if (S.seen && performance.now() - S.seenAt > 700) { S.seen = null; tr.classList.remove('on', 'bad', 'me'); }
      if (!S.seen && performance.now() - S.since > 6000 && !S.hinted) { S.hinted = true; msg.textContent = 'Move closer — fill the mask with their code'; }
      return;
    }
    // the frame glides onto the code
    const pad = 10; Object.assign(tr.style, { transform: `translate(${(box.x - pad).toFixed(1)}px, ${(box.y - pad).toFixed(1)}px)`, width: (box.w + pad * 2).toFixed(1) + 'px', height: (box.h + pad * 2).toFixed(1) + 'px' });
    if (!tr.classList.contains('on')) { tr.classList.add('on'); this.audio?.plop?.(1); try { navigator.vibrate?.(4); } catch {} }   // a light tick: seen
    const fresh = S.seen !== text; S.seen = text; S.seenAt = performance.now();
    const m = /[?&]invite=([A-Za-z0-9]{6})/.exec(text), code = this._clean(m ? m[1] : text);
    if (code.length !== 6 || (!m && text.length > 6)) {                  // not an Ocean code: orange, one shake, keep looking
      if (fresh || performance.now() - S.lastBad > 2500) { S.lastBad = performance.now(); tr.classList.remove('bad'); void tr.offsetWidth; tr.classList.add('bad'); msg.textContent = "That's a different kind of code"; try { navigator.vibrate?.([15, 30, 15]); } catch {} }
      return;
    }
    if (code === this.code) {                                            // your own: a wave hello
      if (fresh || performance.now() - S.lastBad > 2500) { S.lastBad = performance.now(); tr.classList.remove('me'); void tr.offsetWidth; tr.classList.add('me'); msg.textContent = "That's you! 👋"; }
      return;
    }
    tr.classList.remove('bad', 'me');
    const skip = S.skip.get(code);                                       // just sent (or "not them"): don't ask again
    if (skip && (skip === 'sent' || performance.now() < skip)) { msg.textContent = skip === 'sent' ? 'Sent ✓ — point at the next one' : "Look through the mask at your friend's code"; return; }
    const vw = this.el.querySelector('.c-sview').clientWidth, k = box.w / vw;
    msg.textContent = k < 0.16 ? 'Move closer' : k > 0.8 ? 'A bit further' : 'Hold still…';
    S.hits = fresh ? 1 : S.hits + 1;
    if (S.hits >= 2) this._scanLock(code, box);
  }

  /** Locked on: bubbles burst, the fog clears, a sonar ping spreads from the code, two firm buzzes, and
   *  the card asks: send them a request? */
  _scanLock(code, box) {
    const S = this._sc, root = this.el.querySelector('.c-scan'); if (S.paused) return;
    S.paused = true; S.code = code;
    const tr = root.querySelector('.c-track'); tr.classList.add('lock');
    root.classList.add('found');
    if (box) {
      const ping = root.querySelector('.c-ping'); ping.style.left = (box.x + box.w / 2) + 'px'; ping.style.top = (box.y + box.h / 2) + 'px';
      ping.classList.remove('go'); void ping.offsetWidth; ping.classList.add('go');
      if (!this.reduce && !this.saver) this._bubbleBurst(box.x + box.w / 2, box.y + box.h / 2);
    }
    try { navigator.vibrate?.([14, 50, 14]); } catch {}
    this.audio?.fizz?.();
    root.querySelector('.c-scan-msg').textContent = '';
    const p = this._personFor(code), dup = this.data.requests.some(r => r.code === code), f = this.friends.some(x => x.code === code);
    const C = root.querySelector('.c-confirm');
    C.innerHTML = `<div class="c-cfav">${avatar(p)}</div><h3>${esc(p.name)}</h3><p>${esc(p.city)}${dup ? ' · you already asked them' : f ? ' · already a friend' : ' · new on your ocean'}</p>
      <div class="c-cfbtns"><button type="button" class="c-rqno" data-act="notthem">Not them</button><button type="button" class="c-rqyes" data-act="scansend" ${dup || f ? 'disabled' : ''}>Send request</button></div>
      <button type="button" class="c-link" data-act="scanmore" ${dup || f ? 'disabled' : ''}>Send &amp; scan another</button>`;
    C.hidden = false; C.classList.remove('in'); void C.offsetWidth; C.classList.add('in');
    C.querySelector('.c-rqyes')?.focus({ preventScroll: true });
  }

  /** Not them: back to looking. */
  _scanResume(sent) {
    const S = this._sc, root = this.el.querySelector('.c-scan'); if (!S || !root) return;
    if (S.code) S.skip.set(S.code, sent ? 'sent' : performance.now() + 4000);
    root.querySelector('.c-confirm').hidden = true; root.classList.remove('found');
    root.querySelector('.c-track').classList.remove('lock', 'on');
    S.paused = false; S.seen = null; S.hits = 0; S.since = performance.now(); S.hinted = false;
    root.querySelector('.c-scan-msg').textContent = "Look through the mask at your friend's code";
  }

  /** Send: their bubble flies back into the Add a friend page, into the Waiting lane — or (scan another)
   *  it drops into the counter and the mask keeps looking. */
  _scanSend(more) {
    const S = this._sc, root = this.el.querySelector('.c-scan'); if (!S?.code) return;
    const p = this._personFor(S.code), av = root.querySelector('.c-cfav').getBoundingClientRect();
    this.audio?.whoosh?.();
    if (more) {
      this._sendRequest(p, S.code, 'code');
      S.sent++; const n = root.querySelector('.c-sentn'); n.hidden = false; n.textContent = `${S.sent} request${S.sent > 1 ? 's' : ''} sent`;
      n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
      this._scanResume(true); return;
    }
    this._stopScan(); this.stack.pop(); this._surface();
    const ghost = document.createElement('i'); ghost.style.cssText = `position:fixed;left:${innerWidth / 2 - 28}px;top:-60px;width:56px;height:56px`;
    this.el.appendChild(ghost);
    setTimeout(() => {
      this._sendRequest(p, S.code, 'code', ghost, avatar(p)); ghost.remove();
      setTimeout(() => this._fizz(this.el.querySelector(`.c-wst[data-req="${CSS.escape(p.id)}"]`), 12), 900);   // splash
    }, this.reduce ? 0 : 520);
  }

  _bubbleBurst(x, y) {
    const b = this.el.querySelector('.c-burst'); if (!b) return;
    for (let k = 0; k < 18; k++) {
      const i = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 120;
      i.style.left = x + 'px'; i.style.top = y + 'px'; i.style.setProperty('--dx', (Math.cos(a) * d).toFixed(0) + 'px'); i.style.setProperty('--dy', (Math.sin(a) * d - 80).toFixed(0) + 'px');
      i.style.setProperty('--s', (5 + Math.random() * 14).toFixed(0) + 'px'); i.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
      b.appendChild(i); setTimeout(() => i.remove(), 1300);
    }
  }

  /** Too dark to read: a bubble offers the torch (or asks for light). */
  _checkDark(g, w, h) {
    const d = g.getImageData(w / 4, h / 4, w / 2, h / 2).data; let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 64) { sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; }
    const dark = sum / n < 42, el = this.el.querySelector('.c-dark'); if (!el) return;
    if (this._sc.torch) { el.hidden = true; return; }
    el.hidden = !dark;
    el.querySelector('span').textContent = this._sc.canTorch ? "It's dark down here" : "It's dark down here — find some light";
    el.querySelector('button').hidden = !this._sc.canTorch;
  }

  async _torch() {
    const S = this._sc, t = S?.track; if (!t || !S.canTorch) return;
    const on = !S.torch;
    try { await t.applyConstraints({ advanced: [{ torch: on }] }); S.torch = on; } catch { return; }
    this.el.querySelectorAll('.c-scan [data-act=torch]').forEach(b => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
    if (on) this.el.querySelector('.c-dark').hidden = true;
  }

  /** Zoom (the slider, a pinch or the wheel): the camera's own zoom where it has one. Ticks at 1×, 2×, 3×. */
  _setZoom(z) {
    const S = this._sc; if (!S) return;
    z = Math.max(1, Math.min(3, z));
    if (Math.floor(z) !== Math.floor(S.zoom) || (z === 3) !== (S.zoom === 3)) { try { navigator.vibrate?.(3); } catch {} }
    S.zoom = z;
    const zc = S.zoomCaps, video = this.el.querySelector('.c-scan video');
    if (zc && S.track) S.track.applyConstraints({ advanced: [{ zoom: Math.min(zc.max, Math.max(zc.min, zc.min + (z - 1) / 2 * (Math.min(zc.max, zc.min * 4) - zc.min))) }] }).catch(() => {});
    else if (video) video.style.transform = `scale(${z})`;
    const sl = this.el.querySelector('.c-zslide');
    if (sl) { const inp = sl.querySelector('input'); inp.value = z; const t = z.toFixed(1).replace('.0', '') + '×'; sl.querySelector('b').textContent = t; inp.setAttribute('aria-valuetext', t); sl.style.setProperty('--zf', ((z - 1) / 2).toFixed(3)); }
  }

  /** Scan ↔ My code (the tabs, the big button, or a swipe). */
  _scanMode(m) {
    const root = this.el.querySelector('.c-scan'); if (!root) return;
    const mine = m === 'toggle' ? !root.classList.contains('mode-mine') : m === 'mine';
    root.classList.toggle('mode-mine', mine); root.classList.toggle('mode-scan', !mine);
    root.querySelectorAll('.c-modes button').forEach(b => b.setAttribute('aria-selected', String((b.dataset.mode === 'mine') === mine)));
    root.querySelector('.c-mine').setAttribute('aria-hidden', String(!mine));
    const big = root.querySelector('.c-sb.big'); big.innerHTML = mine ? `${IC.scan}<small>Scan</small>` : `${IC.scan}<small>My code</small>`; big.setAttribute('aria-label', mine ? 'Back to scanning' : 'Show my code');
    try { navigator.vibrate?.(5); } catch {}
  }

  _drawMine() {
    const cv = this.el.querySelector('.c-mine canvas'); if (!cv) return;
    const qr = QRCode.create(this.inviteUrl, { errorCorrectionLevel: 'H' }), n = qr.modules.size, q = 2, cell = cv.width / (n + q * 2), g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#0d2236';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.data[r * n + c]) g.fillRect((c + q) * cell, (r + q) * cell, cell + 0.4, cell + 0.4);
    const hs = cell * Math.round(n * 0.26), hx = (cv.width - hs) / 2; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(hx, hx, hs, hs, cell * 2); g.fill();
  }

  /** The mask's shape (two lenses joined over the nose), fitted to the screen. */
  _layoutMask() {
    const root = this.el.querySelector('.c-scan'), svg = root?.querySelector('.c-mask'); if (!svg) return;
    const W = root.clientWidth, H = root.clientHeight, cx = W / 2, cy = H * 0.42, mw = Math.min(W * 0.92, 420), mh = mw * 0.64;
    const x0 = cx - mw / 2, x1 = cx + mw / 2, y0 = cy - mh / 2, y1 = cy + mh / 2, r = mh * 0.36;
    const shape = `M${x0},${y0 + r} Q${x0},${y0} ${x0 + r},${y0} Q${cx},${y0 + mh * 0.12} ${x1 - r},${y0} Q${x1},${y0} ${x1},${y0 + r} L${x1},${y1 - r * 0.8} Q${x1},${y1} ${x1 - r},${y1}
      L${cx + mw * 0.12},${y1} Q${cx + mw * 0.04},${y0 + mh * 0.76} ${cx},${y0 + mh * 0.76} Q${cx - mw * 0.04},${y0 + mh * 0.76} ${cx - mw * 0.12},${y1} L${x0 + r},${y1} Q${x0},${y1} ${x0},${y1 - r * 0.8} Z`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.querySelector('.m-out').setAttribute('d', `M0,0 H${W} V${H} H0 Z ${shape}`);
    svg.querySelector('.m-rim').setAttribute('d', shape); svg.querySelector('.m-rim2').setAttribute('d', shape);
    svg.querySelector('.m-strap').setAttribute('d', `M0,${cy - 18} H${x0} V${cy + 18} H0 Z M${x1},${cy - 18} H${W} V${cy + 18} H${x1} Z`);
    svg.querySelector('.m-glare').setAttribute('d', `M${x0 + mw * 0.08},${y0 + mh * 0.42} Q${x0 + mw * 0.1},${y0 + mh * 0.14} ${x0 + mw * 0.3},${y0 + mh * 0.1}`);
    const fog = root.querySelector('.c-fog'); Object.assign(fog.style, { left: x0 + 'px', top: y0 + 'px', width: mw + 'px', height: mh + 'px' });
    root.style.setProperty('--my', y1 + 'px'); root.style.setProperty('--mt', y0 + 'px');
  }

  /** Gestures on the scanner: tap to focus (a ripple), pinch to zoom, swipe sideways for Scan / My code. */
  _bindScanGestures(root) {
    const pts = new Map(); let d0 = 0, z0 = 1, start = null;
    root.querySelector('.c-zslide input').addEventListener('input', e => this._setZoom(+e.target.value));
    root.addEventListener('pointerdown', e => {
      if (e.target.closest('button, input, .c-confirm, .c-nocam')) return;
      pts.set(e.pointerId, e);
      if (pts.size === 1) start = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); z0 = this._sc?.zoom || 1; start = null; }
    });
    root.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2 && d0) { const [a, b] = [...pts.values()]; this._setZoom(z0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / d0); } });
    const end = e => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) d0 = 0;
      if (!start || pts.size) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y, s0 = start; start = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) { this._scanMode(dx < 0 ? 'mine' : 'scan'); return; }
      if (Math.hypot(dx, dy) < 10 && performance.now() - s0.t < 400 && root.classList.contains('mode-scan')) this._focusAt(e.clientX, e.clientY);
    };
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', e => { pts.delete(e.pointerId); start = null; d0 = 0; });
    root.addEventListener('wheel', e => { e.preventDefault(); this._setZoom((this._sc?.zoom || 1) * (e.deltaY < 0 ? 1.08 : 0.93)); }, { passive: false });
  }

  /** Tap to focus: a little ripple where you tapped (and the camera focuses there, where it can). */
  _focusAt(x, y) {
    const v = this.el.querySelector('.c-sview'); if (!v) return;
    const r = document.createElement('i'); r.className = 'c-tapfocus'; r.style.left = x + 'px'; r.style.top = y + 'px';
    v.appendChild(r); setTimeout(() => r.remove(), 900);
    const S = this._sc; if (!S?.track || !S.canFocus) return;
    const b = v.getBoundingClientRect();
    S.track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x: (x - b.left) / b.width, y: (y - b.top) / b.height }], focusMode: 'single-shot' }] }).catch(() => {});
  }

  /** Upload a screenshot of their code (no camera, or it's on your phone already). */
  async _scanImage(f) {
    const msg = this.el.querySelector('.c-scan-msg');
    if (msg) msg.textContent = 'Looking for a code…';
    const img = new Image(); img.src = URL.createObjectURL(f);
    try { await img.decode(); } catch { if (msg) msg.textContent = "Couldn't open that picture"; return; }
    const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
    let text = null;
    if ('BarcodeDetector' in window) { try { text = (await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(c))[0]?.rawValue || null; } catch {} }
    if (!text) { const jsQR = (await import('jsqr')).default; text = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || null; }
    const m = /[?&]invite=([A-Za-z0-9]{6})/.exec(text || ''), code = this._clean(m ? m[1] : text);
    const nocam = this.el.querySelector('.c-scan.nocam');
    if (!text) { if (msg) msg.textContent = "Couldn't find a code in that picture"; if (nocam) this._toast("Couldn't find a code in that picture"); return; }
    if (code.length !== 6 || (!m && text.length > 6)) { if (msg) msg.textContent = "That's a different kind of code"; if (nocam) this._toast("That's a different kind of code"); return; }
    if (code === this.code) { if (msg) msg.textContent = "That's you! 👋"; if (nocam) this._toast("That's you! 👋"); return; }
    if (nocam) { nocam.querySelector('.c-nocam').hidden = true; nocam.classList.remove('nocam'); }
    if (!this._sc) this._sc = { zoom: 1, sent: 0, skip: new Map() };
    this._sc.paused = false;
    this._scanLock(code, null);
  }

  _stopScan() {
    clearTimeout(this._scanT);
    if (this._onScanResize) removeEventListener('resize', this._onScanResize);
    this._stream?.getTracks().forEach(t => t.stop()); this._stream = null;
  }
}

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
  (chats.data.messages[id] ||= []).push({ from: 'me', text: t, at: Date.now(), ...(chats._reply ? { reply: chats._reply } : {}) });
  chats._reply = null; chats._riseLast = true;
  chats._save(); chats._render(null); chats.el.querySelector('.c-compose input')?.focus({ preventScroll: true }); chats.audio?.plop?.(2);
});
