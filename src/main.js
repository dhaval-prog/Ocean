import * as THREE from 'three';
import { Ocean } from './ocean/Ocean.js';
import { Particles } from './fx/Particles.js';
import { WindStreaks } from './fx/WindStreaks.js';
import { Post } from './fx/Post.js';
import { Ambience } from './audio/Ambience.js';
import { AutoQuality } from './core/AutoQuality.js';
import { TopDownControls } from './core/TopDownControls.js';
import { todFromClock, clockLabel, CYCLE_RATE, cycleWeather, cycleStyle, suitedStyle } from './core/Clock.js';
import { Boat } from './boat/Boat.js';
import { Marker } from './boat/Marker.js';
import { Smoke } from './boat/Smoke.js';
import { SinkSequence } from './boat/SinkSequence.js';
import { Letter } from './social/Letter.js';
import { Chats } from './social/Chats.js';
import { FRIENDS, OTHERS, ME } from './social/people.js';
import { MapView } from './social/MapView.js';
import { Notifications } from './ui/Notifications.js';
import { burst } from './ui/burst.js';
import { Compose } from './social/Compose.js';
import { createControls } from './ui/controls.js';
import { Weather, PRESETS } from './weather/Weather.js';
import { Rain } from './weather/Rain.js';
import { Spray } from './weather/Spray.js';
import { Lightning } from './weather/Lightning.js';
import { Hail } from './weather/Hail.js';
import { Waterspout } from './weather/Waterspout.js';
import { Clouds } from './weather/Clouds.js';
import { FindPeople } from './find/FindPeople.js';
import { Whale, UNDER_LAYER } from './whale/Whale.js';
import { Helm } from './ui/Helm.js';
import './styles.css';

const app = document.getElementById('app');
const isTouch = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);

// --- renderer ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
// Same sharpness on phones as on desktop: up to 2x (a 3x phone screen gains
// almost nothing visible above 2x, but would cost over twice the pixels).
// Graphics setting: 'high' (default) or 'saver' (battery saver: lower 3D resolution, no MSAA,
// 30 fps while nothing moves fast). The letter, buttons and circles are HTML, so they stay sharp.
// Phones start in battery saver (cooler, smoother); tablets and computers start in high quality.
// Once someone flips the switch, their choice is kept.
const isPhone = isTouch && Math.min(screen.width, screen.height) < 600;
let hqGraphics = (() => { try { const g = localStorage.getItem('ocean.graphics'); return g ? g !== 'saver' : !isPhone; } catch { return !isPhone; } })();
const SAVER_DPR = 1.25;
const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
let pixelRatio = hqGraphics ? maxDpr : Math.min(maxDpr, SAVER_DPR);
let calmSince = 0, stillFrameAt = 0, needFrame = false, ringsAt = 0, chatsAt = 0;   // battery saver's still picture (see the loop)
renderer.setPixelRatio(pixelRatio);
renderer.domElement.className = 'scene';
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);

// Tilted view: drag to pan, pinch / scroll to zoom.
// looking down at 60° from the horizon; bound keeps the far edge of the ocean out of view
// the view you start in on the boat screen: tilted at 60°, zoomed out so the boat sits small in plenty of sea
const START_VIEW = { height: isTouch ? 44 : 50, pitch: 60 };
const controls = new TopDownControls(camera, renderer.domElement, { height: START_VIEW.height, pitch: START_VIEW.pitch, bound: 40 });
// entering the boat screen (leaving the chats) always starts from that view, centred on the boat
function resetBoatView() {
  setChase(false);                                   // (only ever called once the app has started)
  controls.height = START_VIEW.height; controls.pitch = START_VIEW.pitch;
  if (boat.ready) { controls.center.x = boat.position.x; controls.center.z = boat.position.y; }
  controls.velocity.set(0, 0);
  setFollow(true);
}
controls.update(0);

// --- lights (scaled by time of day) ----------------------------------------
const lights = [
  [new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 1.0), null],
  [new THREE.DirectionalLight(0xffffff, 2.2), [4, 7, 5]],
  [new THREE.DirectionalLight(0xfff4e6, 0.5), [-5, 3, -4]],
].map(([l, p]) => { if (p) l.position.set(...p); l.userData.base = l.intensity; scene.add(l); return l; });

// --- world ------------------------------------------------------------------
const ocean = new Ocean({ size: 500, segments: 340 }); // big enough that the tilted view never reaches its edge
const particles = new Particles();
const streaks = new WindStreaks(7);
const rain = new Rain();
const spray = new Spray();
scene.add(ocean.mesh, particles.points, streaks.mesh, rain.points, spray.points);
const weather = new Weather();
const lightning = new Lightning();
const hail = new Hail();
const spout = new Waterspout();
const clouds = new Clouds();
scene.add(clouds.mesh);
const sparkles = new Spray('#fff2b8', 1.3);          // magic sparkles (rainbow, sunbeams)
scene.add(lightning.group, hail.points, spout.mesh, sparkles.points);
// lightning lights up the sky behind the sea too
const flashEl = document.createElement('div'); flashEl.className = 'flash'; flashEl.setAttribute('aria-hidden', 'true');

// the tugboat: tap the sea to sail it there
const boat = new Boat(ocean);
const marker = new Marker();
const smoke = new Smoke();
scene.add(boat.group, marker.group, smoke.points);
const funnelPos = new THREE.Vector3();

// click the boat: it sinks, a paper flies up and onto the screen; flick it back to get the boat back
const seqHint = document.getElementById('seq-hint');
let chats = null, letterNav = null, compose = null;
const sunTint = new THREE.Color(), white = new THREE.Color(1, 1, 1);   // the chats screen and the letter's boat / chat buttons (created below)
const seq = new SinkSequence({
  scene, camera, dom: renderer.domElement, boat, ocean,
  getWind: () => ({ dir: weather.windDir, strength: weather.cur.wind }),   // the paper drifts with the wind
  onDrip: p => spray.drip(p),                                                // water dripping off the wet paper
  onChange: mode => {
    controls.enabled = mode === 'idle';                // the camera holds still during the sequence
    if (mode !== 'idle') marker.hide();
    letter?.onMode(mode);                              // writing overlay, people row, guide text
    if (chats) chats.btn.hidden = mode !== 'idle' || chats.isOpen;   // the chat button only on the calm ocean
    if (letterNav) { letterNav.hidden = !['card', 'held', 'shaping'].includes(mode); letterNav.querySelector('.ln-bottle').hidden = mode !== 'card'; }   // boat + chat buttons while writing, and while it's folded / rolled; a bottle (switch to the camera) on the flat letter (its place: the hint's)
  },
});
// the letter on the paper + who it's for (people row at the top)
const letter = new Letter({ root: app, seq, hint: seqHint });
// chats (round button, bottom right): people, groups, add a friend; "Letter" writes to them on the ocean
chats = new Chats({
  root: app, friends: FRIENDS,
  onOpenChange: open => { if (!open) { chats.btn.hidden = seq.mode !== 'idle'; if (seq.mode === 'idle') resetBoatView(); } },   // the chat button only on the calm ocean; back on the boat screen: the starting view
  onBoat: () => { if (seq.putAway()) letter.keepDraft = true; },                 // back to the boat (a letter in progress waits as a draft)
  onLetter: () => { if (seq.mode === 'idle') compose.open(); },                   // choose a paper plane or a bottle (or back to the letter being written)
  onRead: id => {                                                  // read in a chat: the count leaves their circle too
    const i = letter.recipients.findIndex(p => p.id === id);
    letter.people[i]?.querySelector('.badge.unread')?.remove();
  },
  onWrite: id => {
    const i = letter.recipients.findIndex(p => p.id === id);
    if (i >= 0) letter.select(i);
    if (seq.mode === 'idle') seq.start();
  },
});
// Find people (the Golden Hour button beside All chats): meet new people; Say hi sends them a friend request
const findPeople = new FindPeople({
  onSayHi: p => { chats.request(p, 'find'); chats.toast(`Request sent to ${p.name}`); },
});
chats.onFind = () => findPeople.open();
if (params.get('invite')) chats.receiveInvite(params.get('invite'));   // opened from a friend's invite link
else if (params.get('chats') !== '0') chats.openAtStart();   // the app starts on the chat bubbles, from the very first frame

// the map (the Map bubble): the ocean zoomed out with everyone on it
const mapView = new MapView({
  root: app, camera, dom: renderer.domElement, controls, me: ME, friends: FRIENDS, others: OTHERS,
  getHome: () => ({ x: boat.position.x, z: boat.position.y }),
  onThrow: id => {                                                   // write them a letter
    const i = letter.recipients.findIndex(p => p.id === id);
    const go = () => { if (i >= 0) letter.select(i); };
    const when = () => { if (seq.mode === 'idle') { seq.openNow(); go(); } else if (seq.mode === 'reform') setTimeout(when, 100); else go(); };   // (after the boat is back up)
    when();
  },
  onChat: id => {                                                    // their chat (a locked one asks for its code)
    chats.open('list');
    if (chats.data.locks[id]) chats._challenge(id, { getBoundingClientRect: () => ({ left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }) }, () => chats.go('thread', id));
    else chats.go('thread', id);
  },
  onAddFriend: p => chats.request(p, 'map'),
  onOpenChange: open => {
    setFollow(!open);                                                  // the camera is the map's while it is open
    chats.btn.hidden = open || seq.mode !== 'idle';
    if (!open && (seq.mode === 'idle' || seq.mode === 'reform') && !chats.isOpen && mapView._back) chats.openAtStart();   // back: to the bubbles
    mapView._back = false;
  },
});
// a picture of your boat for the map: the 3D boat drawn once on its own, from above, like on the sea
function boatPicture() {
  if (!boat.ready) return null;
  const S = 200, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(S, S, false); r.setClearColor(0x000000, 0);
  const sc = new THREE.Scene(), body = boat.body.clone(true);
  body.position.set(0, 0, 0); body.rotation.set(0, 0.6, 0);
  sc.add(body, new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 1.0));
  const d1 = new THREE.DirectionalLight(0xffffff, 2.2); d1.position.set(4, 7, 5); sc.add(d1);
  body.updateMatrixWorld(true);
  const box = new THREE.Box3();                                         // frame the hull only (not lights, cones or markers)
  body.traverse(o => { if (o.isMesh && o.material?.isMeshToonMaterial) box.expandByObject(o); else if (o.isMesh || o.isLight || o.isSprite || o.isPoints) o.visible = !!o.material?.isMeshBasicMaterial && o.material.side === THREE.BackSide; });
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100), p = THREE.MathUtils.degToRad(60), dist = size * 1.55;   // the boat fills the picture
  cam.position.set(c.x, c.y + dist * Math.sin(p), c.z + dist * Math.cos(p)); cam.lookAt(c);
  r.render(sc, cam);
  const url = r.domElement.toDataURL('image/png');
  r.dispose(); r.forceContextLoss?.();
  return url;
}
mapView.boatModel = boat.group;
// compose (tapping the boat): a paper plane (the letter) or a bottle (the camera), no sinking
compose = new Compose({
  root: app, letter,
  audio: { whoosh: () => ambience.whoosh(), rustle: () => ambience.rustle(), cork: () => ambience.cork(), fizz: () => ambience.fizz() },
  saver: () => !hqGraphics,
  light: () => ({ color: sunTint.copy(skyNow).lerp(white, 0.55), light: ocean.light }),
  onPlane: () => { const go = () => { if (seq.mode === 'idle') seq.openNow(); else if (seq.mode === 'reform') setTimeout(go, 100); }; go(); },   // (after the boat is back up, if it was just put away)
  onChats: (x, y) => chats.openFrom(x, y),
  onOpenChange: open => { chats.btn.hidden = open || seq.mode !== 'idle'; },
  onBottleSent: ({ to, photo, video, caption }) => {
    for (const r of to) chats.logLetter(r.id, 'bottle', caption, { photo, video });   // one bottle each
    ocean.addRipple(boat.position.x, boat.position.y, 1); ambience.plop(5);
    const names = to.map(r => r.id === 'me' ? 'yourself' : r.name);
    const who = names.length <= 2 ? names.join(' & ') : `${names[0]} & ${names.length - 1} others`;
    const t = document.createElement('div'); t.className = 'cp-toast'; t.textContent = to.length > 1 ? `Bottles on their way to ${who}` : (to[0].id === 'me' ? 'Bottle kept for yourself' : `Bottle on its way to ${who}`);
    app.appendChild(t); setTimeout(() => t.remove(), 2400);
  },
});
chats.onMap = () => {
  if (['card', 'held', 'shaping'].includes(seq.mode)) { if (seq.putAway()) letter.keepDraft = true; }   // from the letter: it's put away first
  if (!mapView.boatImg) mapView.boatImg = boatPicture();
  mapView._back = true; mapView.open();
};

// notifications (the bell next to the account button)
const notes = new Notifications({
  button: document.getElementById('notify'), root: app,
  onOpenItem: n => {
    if (n.kind === 'request') { chats.open('add', { highlight: n.id }); return; }   // a request to you: its card, on top and highlighted
    if (FRIENDS.some(f => f.id === n.id)) { chats.open('list'); chats.go('thread', n.id); }
    else { mapView._back = false; mapView.open(n.id); }
  },
});
letter.onArrive = p => { notes.add({ kind: Math.random() < 0.7 ? 'plane' : 'bottle', who: p.name, id: p.id }); if (mapView.isOpen) mapView.ripple(p.id); };   // (a ripple on their marker if the map is open)
// a new friend (they accepted, or you did): their circle joins the letter's row with a splash
// from a chat: send them a bottle (the camera), or see them on the map
chats.onBottle = id => { const i = letter.recipients.findIndex(r => r.id === id); if (i >= 0) letter.select(i); compose.cam.open(letter.recipient); };
chats.onMapPerson = id => { if (!mapView.boatImg) mapView.boatImg = boatPicture(); mapView._back = false; mapView.open(id); };
chats.onFriendAdded = (p, how) => { letter.addFriend(p); if (how === 'accepted') notes.add({ kind: 'accepted', who: p.name, id: p.id }); };

// on the letter: a boat button (bottom left: put the letter away, back to the boat) and a chat button
// (bottom right: the bubbles, over the letter), both like the chat button on the ocean
letterNav = document.createElement('div');
letterNav.className = 'letter-nav'; letterNav.hidden = true;
letterNav.innerHTML = `<button type="button" class="ln-btn" data-nav="boat" aria-label="Back to the boat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14.5h18l-2.6 4.5H5.6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M7 14.5V10h7v4.5M9.5 10V7.5h2.5V10M16.5 14.5V8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><path d="M2.5 21.5c2-.9 3.5-.9 5.5 0s3.5.9 5.5 0 3.5-.9 5.5 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
  <button type="button" class="ln-bottle" data-nav="bottle" aria-label="Send a bottle instead"><svg viewBox="0 0 48 64" aria-hidden="true"><g class="lb-cork"><rect x="17" y="3" width="14" height="10" rx="3" fill="#c28447" stroke="#1d2f6b" stroke-width="2.6"/></g><path d="M18 13h12v7c0 2 9 6 9 14v20a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V34c0-8 9-12 9-14z" fill="rgba(159,230,214,.75)" stroke="#1d2f6b" stroke-width="3" stroke-linejoin="round"/><rect x="17" y="31" width="14" height="22" rx="5" fill="#fff1cf" stroke="#1d2f6b" stroke-width="2"/><path d="M17 42h14" stroke="#d04f3a" stroke-width="2.6"/><path d="M14 30v16" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/></svg></button>
  <button type="button" class="ln-btn" data-nav="chats" aria-label="Chats"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5a7.5 7 0 0 1 15 0 7.5 7 0 0 1-10.6 6.4L4 19.5l1.4-3.7A6.8 6.8 0 0 1 4 11.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.6 11.5h.01M11.5 11.5h.01M14.4 11.5h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>`;
app.appendChild(letterNav);
for (const t of ['pointerdown', 'pointerup']) letterNav.addEventListener(t, e => e.stopPropagation());
letterNav.addEventListener('click', e => {
  const b = e.target.closest('[data-nav]'); if (!b) return;
  e.stopPropagation(); letter.text.blur();
  if (b.dataset.nav === 'bottle') {
    if (seq.putAway()) letter.keepDraft = true;                     // the letter waits as a draft
    compose.cam.open(letter.recipient);
    return;
  }
  const r = b.getBoundingClientRect();
  burst(b, () => {
    if (b.dataset.nav === 'boat') { if (seq.putAway()) letter.keepDraft = true; }
    else chats.openFrom(r.left + r.width / 2, r.top + r.height / 2);
  });
});

// the iPhone keyboard tries to scroll the page to the text: keep it put (the letter and chats handle the keyboard)
addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }, { passive: true });
boat.load().catch(err => console.warn('Boat failed to load', err));

const post = new Post(renderer, scene, camera);
post.setUninked(seq.paper);   // no ink outlines on the letter paper
const ambience = new Ambience();
// a giant humpback that now and then glides past under the boat (tap it and it calls back)
// "Fewer surprises" (Settings): no screen shake, no spray on the screen, no buzz, quieter whales.
// On by default for people who ask their device for reduced motion.
let fewerSurprises = (() => { try { const v = localStorage.getItem('ocean.calmer'); return v ? v === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
function setFewerSurprises(on) {
  fewerSurprises = on; ambience.whaleVol = on ? 0.45 : 1;
  try { localStorage.setItem('ocean.calmer', on ? '1' : '0'); } catch {}
}
setFewerSurprises(fewerSurprises);
// where a whale is, left to right on screen (for its sounds)
const panTmp = new THREE.Vector3();
const panOf = w => { if (!w?.active) return 0; panTmp.copy(w._centre()).project(camera); return THREE.MathUtils.clamp(panTmp.x * 0.85, -1, 1); };
const whaleEvents = (kind, info, w) => {
  const pan = panOf(w);
  if (kind === 'call') ambience.whaleCall(info ?? 1, pan);
  else if (kind === 'splash') ambience.splash(info, pan);
  else if (kind === 'blow') ambience.blowSound(info ?? 1, pan);
  else if (kind === 'slap') ambience.slap(info ?? 1, pan);
  else if (kind === 'ping') ambience.sonar(pan);              // a faint ping: one is coming
  else if (kind === 'song') ambience.whaleSong((Math.random() - 0.5) * 1.2);   // calm nights: its song from far away
  else if (kind === 'crash') whaleCrash(info);                // it hit the water hard nearby
  else if (kind === 'under') { if (boat.ready) boat.rock(info.x, info.z, 0.3); ambience.whaleCall(0.35, pan); }   // a whale gliding under the boat
  else if (kind === 'meet') whaleToast(info);
};
const whale = new Whale(scene, ocean, { camera, on: whaleEvents });
// company for some visits: a calf at its mother's side, or two more whales passing far off as a pod
const calf = new Whale(scene, ocean, { camera, on: whaleEvents, follower: true });
const pod = [0, 1].map(() => new Whale(scene, ocean, { camera, on: whaleEvents, follower: true }));
whale.companions = { calf, pod };
const whales = [whale, calf, ...pod];
// tapping a whale for the first time each visit tells you who it is
let whaleToastEl = null, whaleToastT = 0;
function whaleToast({ name, seen, white, glow, calf: isCalf }) {
  if (!whaleToastEl) { whaleToastEl = document.createElement('div'); whaleToastEl.className = 'whale-toast'; whaleToastEl.setAttribute('role', 'status'); app.appendChild(whaleToastEl); }
  const what = isCalf ? name : white ? `${name}, the rare white whale` : glow ? `${name} is glowing tonight` : name;
  const when = isCalf ? 'swimming with mum' : seen <= 1 ? 'first sighting' : `seen ${seen} times`;
  whaleToastEl.innerHTML = `<b></b><span></span>`; whaleToastEl.querySelector('b').textContent = what; whaleToastEl.querySelector('span').textContent = when;
  whaleToastEl.classList.add('on'); clearTimeout(whaleToastT); whaleToastT = setTimeout(() => whaleToastEl.classList.remove('on'), 3200);
}
// a whale crashing down nearby rocks the boat, throws spray onto the screen and buzzes the phone
function whaleCrash({ x, z, size }) {
  const db = boat.ready ? Math.hypot(x - boat.position.x, z - boat.position.y) : 99;
  if (db < 26) boat.rock(x, z, THREE.MathUtils.clamp(1.25 - db / 22, 0.25, 1) * Math.min(1, size));
  const dv = Math.hypot(x - controls.center.x, z - controls.center.z);
  if (fewerSurprises) return;
  if (dv < 22) lensSpray(THREE.MathUtils.clamp(1.2 - dv / 22, 0.3, 1));
  if (dv < 30) try { navigator.vibrate?.([30, 40, 90]); } catch {}
  if (dv < 26) camShake = Math.max(camShake, 0.32 * THREE.MathUtils.clamp(1.2 - dv / 22, 0.3, 1) * size);   // Android; iPhones have no vibration API for web pages
}
let lensEl = null;
function lensSpray(k) {
  if (!lensEl) { lensEl = document.createElement('div'); lensEl.className = 'lens-spray'; lensEl.setAttribute('aria-hidden', 'true'); app.appendChild(lensEl); }
  const n = Math.round(10 + 16 * k);
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i'), s = 7 + Math.random() * 20 * (0.6 + k);
    d.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 90}%;width:${s}px;height:${s * (1.05 + Math.random() * 0.35)}px;` +
      `--d:${(1.4 + Math.random() * 1.4).toFixed(2)}s;--fall:${(20 + Math.random() * 70).toFixed(0)}px;animation-delay:${(Math.random() * 0.25).toFixed(2)}s`;
    d.addEventListener('animationend', () => d.remove());
    lensEl.appendChild(d);
  }
}
const whaleBoat = new THREE.Vector3();
// the part of the whale under the surface is drawn into this picture, which the water lays in under its foam and glints
const whaleRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
ocean.uniforms.uWhaleTex.value = whaleRT.texture;
const whaleClear = new THREE.Color();
function renderWhaleUnder() {
  const on = whales.some(w => w.ready && (w.active || w.bubbles.alive));
  ocean.uniforms.uWhaleOn.value = on ? 1 : 0;
  if (!on) return;
  const main = post.composer.renderTarget1, q = hqGraphics ? 1 : 0.75, w = Math.max(2, Math.round(main.width * q)), h = Math.max(2, Math.round(main.height * q));
  if (whaleRT.width !== w || whaleRT.height !== h) whaleRT.setSize(w, h);
  ocean.uniforms.uWhaleRes.value.set(main.width, main.height);
  const bg = scene.background, fog = scene.fog, mask = camera.layers.mask, ca = renderer.getClearAlpha();
  renderer.getClearColor(whaleClear);
  camera.layers.set(UNDER_LAYER); scene.background = null; scene.fog = null;
  renderer.setRenderTarget(whaleRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.setClearColor(whaleClear, ca);
  camera.layers.mask = mask; scene.background = bg; scene.fog = fog;
}
let camShake = 0;
letter.audio = ambience;                                  // writing sounds, plops, mood music
chats.audio = ambience;                                   // a plop as each chat bubble lands
seq.reopenAfterPlane = true;                              // after a paper plane: straight back to a fresh letter
seq.planeTarget = () => letter.targetPoint();             // the paper plane flies into the chosen contact's circle
seq.onSent = kind => {
  letter.caught(kind);
  chats.logLetter(letter.recipient.id, kind, letter.text.value.trim());   // it shows up in their chat as a plane / bottle
};                 // …which catches it with a splash
seq.onSplash = p => { spray.burst(p.x, p.z, ocean.base, 36, 0.9); ambience.plop(5); };   // the bottle hits the sea

const root = document.documentElement;
const glintColor = new THREE.Color();
const stormGrey = new THREE.Color('#7d8a8c'), cloudGrey = new THREE.Color('#aab4ba'), fogWhite = new THREE.Color('#dde4e8');
const skyNow = new THREE.Color(), skyTopNow = new THREE.Color(), fogNow = new THREE.Color(), seaNow = new THREE.Color();
const themeMeta = document.querySelector('meta[name="theme-color"]');
const cssCache = {};
const setCss = (k, v) => { if (cssCache[k] !== v) { cssCache[k] = v; k.startsWith('--') ? root.style.setProperty(k, v) : (root.dataset.dark = v); } };
// Sky, fog colour and lights from the time of day + weather. Cheap enough to
// run every frame (CSS is only touched when a colour actually changes).
function applyLook() {
  const W = weather.cur;
  const g = ocean.storm * ocean.storm * 0.55;                       // storms grey the sky to match the sea
  skyNow.copy(ocean.skyColor).lerp(stormGrey, g).lerp(cloudGrey, W.clouds * 0.3);
  skyTopNow.copy(ocean.skyTopColor).lerp(stormGrey, g * 1.1).lerp(cloudGrey, W.clouds * 0.35);
  fogNow.copy(ocean.fogTint).multiplyScalar(0.35 + 0.65 * ocean.light).lerp(skyNow, 0.25);   // fog glows with the light: peach dawn, gold sunset, blue-silver night
  skyNow.lerp(fogNow, W.fog * 0.6); skyTopNow.lerp(fogNow, W.fog * 0.7);
  ocean.uniforms.uFogCol.value.copy(fogNow);
  setCss('--sky', '#' + skyNow.getHexString());
  setCss('--sky-top', '#' + skyTopNow.getHexString());
  setCss('dark', ocean.light < 0.6 ? '1' : '0');
  const dim = 1 - W.clouds * 0.22 - W.rain * 0.08;
  for (const l of lights) l.intensity = l.userData.base * (ocean.light * dim + weather.flash * 0.4);
  const theme = '#' + ocean.uniforms.uPalB.value[1].getHexString();
  if (cssCache.theme !== theme) { cssCache.theme = theme; themeMeta?.setAttribute('content', theme); }
  // the page background (shown only in any strip the sea doesn't reach) follows the sea's
  // current look: the near-water colour, greyed by storms / clouds / fog like the sky
  seaNow.copy(ocean.uniforms.uPalB.value[1]).lerp(ocean.uniforms.uPalB.value[2], 0.4).lerp(stormGrey, g * 1.2).lerp(cloudGrey, W.clouds * 0.4).lerp(fogNow, W.fog * 0.6);
  setCss('--sea', '#' + seaNow.getHexString());
}

// --- UI -----------------------------------------------------------------------
// Time of day: 'realtime' (default, follows the device clock), 'cycle' (a full
// day every hour) or 'manual' (a time the user picked). The choice is remembered.
const MODE_KEY = 'ocean.todMode', TOD_KEY = 'ocean.tod';
// Ocean colour: one you picked, or Auto (follows the time and weather; the 2-hour cycle walks
// through every colour with every weather). Choosing Real time or the 2-hour cycle turns Auto on.
const state = { mode: 'realtime', tod: todFromClock(), style: 'deep', styleAuto: null };
try {
  const st = localStorage.getItem('ocean.style');
  if (['deep', 'tropical', 'nordic', 'pastel'].includes(st)) state.style = st;
  const m = localStorage.getItem(MODE_KEY);
  if (m === 'cycle' || m === 'manual') state.mode = m;
  const t = parseFloat(localStorage.getItem(TOD_KEY));
  if (state.mode !== 'realtime' && Number.isFinite(t)) state.tod = t;
  const a = localStorage.getItem('ocean.styleAuto');
  if (a === '1' || a === '0') state.styleAuto = a === '1';
} catch {}
if (state.styleAuto === null) state.styleAuto = state.mode !== 'manual';
if (params.has('tod')) { state.tod = +params.get('tod'); state.mode = 'manual'; } // e.g. ?tod=4 for night
// Weather: 'auto' (default, changes by itself), 'local' (real weather near you)
// or 'manual' (a preset, fine-tuned with the sliders). Remembered.
const WX_KEY = 'ocean.weather';
try {
  const w = JSON.parse(localStorage.getItem(WX_KEY) || 'null');
  if (w?.mode === 'manual') {
    if (PRESETS[w.preset]) weather.setPreset(w.preset);
    else if (w.custom) { weather.setPreset('clear'); Object.assign(weather.target, w.custom); weather.preset = 'custom'; weather.name = 'Custom'; }
  } else if (w?.mode === 'local') weather.setMode('local');
  else if (w?.mode === 'cycle' || (!w && state.mode === 'cycle')) weather.mode = 'cycle';
} catch {}
if (weather.mode === 'cycle' && state.mode !== 'cycle') weather.mode = 'auto';
if (weather.mode === 'cycle') { weather.setMode('cycle'); weather.followCycle(cycleWeather(state.tod)); }
if (params.has('weather') && PRESETS[params.get('weather')]) weather.setPreset(params.get('weather')); // e.g. ?weather=storm
if (weather.mode === 'auto') weather.setMode('auto');
Object.assign(weather.cur, weather.target);                      // start in the chosen weather, no glide
const saveWeather = () => {
  try { localStorage.setItem(WX_KEY, JSON.stringify({ mode: weather.mode, preset: weather.preset, custom: weather.preset === 'custom' ? Object.fromEntries(['storm', 'foam', 'clouds', 'rain', 'fog', 'thunder', 'wind'].map(k => [k, +weather.target[k].toFixed(3)])) : null })); } catch {}
};
// A strike: a bolt comes down into the sea. Close ones land in view (never on
// the boat), distant ones far off toward the top of the screen. The water
// lights up most around the hit, rings spread from it and spray flies up.
weather.onThunder = (delay, strength, near) => {
  ambience.thunder(delay, strength, near);
  // (a bolt rises up the screen from where it hits, so close hits land in the
  // lower / middle part of the view to keep most of the bolt on screen)
  let x, z;
  const sc = near ? clouds.stormCloudNear(camera.position.x, camera.position.z - (camera.position.y - 6) / Math.tan(THREE.MathUtils.degToRad(controls.pitch))) : null;
  if (sc) {
    // straight down out of a storm cloud: hit the sea just below it (a little toward the viewer so the bolt shows)
    x = sc.x + (Math.random() - 0.5) * sc.r * 0.6; z = sc.z + 1 + Math.random() * 3;
  } else if (near) {
    const halfW = controls.worldPerPixel() * app.clientWidth / 2;        // visible half-width (narrow on phones)
    x = controls.center.x + (Math.random() - 0.5) * 1.5 * halfW; z = controls.center.z - 2 + Math.random() * 10;
  }
  else { const a = (Math.random() - 0.5) * 1.6; x = controls.center.x + Math.sin(a) * 50; z = controls.center.z - Math.cos(a) * (35 + Math.random() * 35); }
  const bx = boat.position.x, bz = boat.position.y, d = Math.hypot(x - bx, z - bz);
  if (d < 5) { const k = 5 / Math.max(d, 0.01); x = bx + (x - bx) * k; z = bz + (z - bz) * k; }   // never on the boat
  ocean.uniforms.uFlashPos.value.set(x, z);
  lightning.strike(x, ocean.base, z, near, near ? clouds.boltSource(x, z) : null);   // out of the storm cloud above
  if (near) {
    ocean.addRipple(x, z, 1); setTimeout(() => ocean.addRipple(x + 0.3, z - 0.2, 0.8), 180);
    spray.burst(x, z, ocean.base, 45, 1.1);
    // close to the boat: it jolts, rocks hard and its lights flicker
    const db = Math.hypot(x - boat.position.x, z - boat.position.y);
    if (db < 14 && boat.ready && !boat.frozen) boat.jolt(x, z, THREE.MathUtils.clamp(1.3 - db / 14, 0.35, 1));
  }
};

// --- weather moments -----------------------------------------------------------
// Sunbeams: patches of sunlight breaking through gaps in the clouds (cloudy
// days, clearing showers, and sunset light breaking into a storm). Sail into
// one and the water glows gold round the boat.
const beams = [null, null, null];
let beamTimer = 4, beamChimeAt = 0, boatGlow = 0;
function spawnBeam(big = false) {
  const slot = beams.findIndex(b => !b); if (slot < 0) return;
  const halfW = controls.worldPerPixel() * app.clientWidth / 2;
  const wd = weather.windDir;
  if (big) {   // the sun breaking through after a shower: a big patch sweeping across the view
    beams[slot] = { x: controls.center.x - wd[0] * 22, z: controls.center.z - wd[1] * 22, r: 13, vx: wd[0] * 1.3, vz: wd[1] * 1.3, age: 0, life: 32 };
  } else {
    beams[slot] = { x: controls.center.x + (Math.random() - 0.5) * 2 * halfW, z: controls.center.z - 6 + Math.random() * 14, r: 4 + Math.random() * 5,
      vx: wd[0] * (0.3 + weather.cur.wind * 0.8), vz: wd[1] * (0.3 + weather.cur.wind * 0.8), age: 0, life: 20 + Math.random() * 20 };
  }
}
weather.onSunbreak = () => { if (ocean.light > 0.45) spawnBeam(true); };
function updateBeams(dt) {
  const W = weather.cur, U = ocean.uniforms.uBeams.value;
  const sky = W.clouds > 0.35 && ocean.light > 0.45 && W.fog < 0.5;
  const rate = W.thunder > 0.3 ? (ocean.light < 0.9 ? 0.06 : 0.02) : 0.07;   // storms: mostly sunset light breaking through
  if (sky && (beamTimer -= dt) <= 0) { beamTimer = 1 / rate * (0.6 + Math.random() * 0.8); spawnBeam(); }
  let inBeam = 0;
  beams.forEach((b, i) => {
    if (!b) { U[i].w = 0; return; }
    b.age += dt; b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.age > b.life) { beams[i] = null; U[i].w = 0; return; }
    if (!sky && b.r < 10) b.life = Math.min(b.life, b.age + 4);        // clouds closed / night fell: fade out
    const fade = Math.max(0, Math.min(1, b.age / 4, (b.life - b.age) / 4));
    U[i].set(b.x, b.z, b.r, fade);
    if (boat.ready && Math.hypot(boat.position.x - b.x, boat.position.y - b.z) < b.r * 0.7) inBeam = Math.max(inBeam, fade);
  });
  boatGlow += (inBeam - boatGlow) * Math.min(1, dt * 1.5);
  ocean.uniforms.uBoatGlow.value = boatGlow;
  if (inBeam > 0.6 && elapsed > beamChimeAt) {          // sailed into the sunlight
    beamChimeAt = elapsed + 12; ambience.chime('sun');
    sparkles.burst(boat.position.x, boat.position.y, ocean.base + 0.3, 24, 0.6);
  }
}

// Rainbow: anchored in the world where it appears; sail under its arc for a sparkle and a chime.
let bowAnchored = false, bowChimeAt = 0;
function updateRainbow() {
  const U = ocean.uniforms;
  if (U.uRainbow.value > 0.01 && !bowAnchored) {
    const camH = Math.max(camera.position.y - ocean.base, 1);
    U.uRainbowPos.value.set(camera.position.x, camera.position.z - 0.15 * camH);   // where the view-relative arc used to sit
    U.uRainbowS.value = camH;
    bowAnchored = true;
  } else if (U.uRainbow.value <= 0.005 && weather.rainbow < 0.01) bowAnchored = false;
  if (!bowAnchored || !boat.ready || U.uRainbow.value < 0.25) return;
  const S = U.uRainbowS.value, bx = boat.position.x - U.uRainbowPos.value.x, bz = boat.position.y - U.uRainbowPos.value.y;
  const r = Math.hypot(bx, bz) / S, al = -bz / S;
  if (r > 0.93 && r < 1.12 && al > -0.1 && elapsed > bowChimeAt) {
    bowChimeAt = elapsed + 6; ambience.chime('rainbow');
    sparkles.burst(boat.position.x, boat.position.y, ocean.base + 0.6, 50, 1.0);
  }
}

// Waterspout: rare in a thunderstorm, far off, drifting slowly across.
let spoutCheck = 25, spoutDrop = 0;
function updateSpout(dt) {
  const W = weather.cur;
  if (!spout.active && W.thunder > 0.5 && (spoutCheck -= dt) <= 0) {
    spoutCheck = 60 + Math.random() * 60;
    if (Math.random() < 0.4) spawnSpout();
  }
  const base = spout.update(dt, elapsed, { light: ocean.light, tint: ocean.fogTint });
  if (base && (spoutDrop -= dt) <= 0) {              // a whirl of spray and rings where it touches the sea
    spoutDrop = 0.25;
    ocean.addRipple(base.x + (Math.random() - 0.5), base.y + (Math.random() - 0.5), 0.8);
    spray.burst(base.x, base.y, ocean.base, 6, 0.8);
  }
}
function spawnSpout() {
  // far off, near the top of the view (how far that is depends on the screen shape)
  const side = Math.random() < 0.5 ? -1 : 1, camH = Math.max(camera.position.y - ocean.base, 1);
  const dTop = camH / Math.tan(THREE.MathUtils.degToRad(controls.pitch - camera.fov / 2));
  const halfW = controls.worldPerPixel() * app.clientWidth / 2;
  spout.spawn(controls.center.x - side * halfW * (0.3 + Math.random() * 0.4), camera.position.z - dTop * (0.72 + Math.random() * 0.08),
    side * (0.35 + Math.random() * 0.35), 0.05, ocean.base, 40 + Math.random() * 20);
}

// Foghorn: in fog the boat sounds it now and then (and the horn key gives a foghorn)
let foghornIn = 6;
const saveTod = () => { try { localStorage.setItem(MODE_KEY, state.mode); localStorage.setItem(TOD_KEY, String(state.tod % 5)); } catch {} };
let todLabelAt = 0;
function showTod() {
  const name = state.mode === 'realtime' ? `${ocean.timeName} · ${clockLabel()}` : ocean.timeName;
  ui.setTimeOfDay(ocean.timeOfDay, name);
}
const ui = createControls(document.getElementById('panel'), {
  initial: { tod: state.tod, mode: state.mode, style: state.style, styleAuto: state.styleAuto, storm: weather.cur.storm, foam: weather.cur.foam, clouds: weather.cur.clouds, glitter: ocean.glitter, reef: ocean.reef, graphics: hqGraphics, calmer: fewerSurprises, sound: (() => { try { return localStorage.getItem('ocean.muted') !== '1'; } catch { return true; } })() },
  onTimeOfDay: v => { state.tod = v; state.mode = 'manual'; if (weather.mode === 'cycle') weather.setMode('auto'); ocean.setTimeOfDay(v); applyLook(); saveTod(); },
  onMode: m => {
    state.mode = m;
    if (m === 'realtime') state.tod = todFromClock();
    // the 2-hour cycle brings its own weather (each time of day: clear, cloudy, rain, storm, fog in turn);
    // real time follows the real weather near you; both turn the automatic ocean colour on
    if (m === 'cycle') weather.setMode('cycle');
    else if (m === 'realtime') weather.setMode('local');
    else if (weather.mode === 'cycle') weather.setMode('auto');
    if (m !== 'manual') setStyleAuto(true);
    ocean.setTimeOfDay(state.tod); applyLook(); showTod(); saveTod();
  },
  onStyle: id => {
    if (id === 'auto') { setStyleAuto(true); return; }
    state.styleAuto = false; state.style = id; ocean.setStyle(id, 0.8); applyLook(); ui.setStyle(id, false);
    try { localStorage.setItem('ocean.style', id); localStorage.setItem('ocean.styleAuto', '0'); } catch {}
  },
  onWeatherMode: m => weather.setMode(m),
  onPreset: id => weather.setPreset(id),
  onStorm: v => weather.tweak('storm', v),
  onFoam: v => weather.tweak('foam', v),
  onClouds: v => weather.tweak('clouds', v),
  onGlitter: v => { ocean.glitter = v; },
  onReef: v => { ocean.reef = v; },
  onGraphics: hq => setGraphics(hq),
  onSound: on => setSound(on),
  onCalmer: on => setFewerSurprises(on),
});
/** The ocean colour Auto wants right now. */
const autoStyle = () => state.mode === 'cycle' ? cycleStyle(state.tod) : suitedStyle(weather.kind, state.tod);
let autoStyleAt = 0;
function setStyleAuto(on) {
  state.styleAuto = on;
  try { localStorage.setItem('ocean.styleAuto', on ? '1' : '0'); } catch {}
  if (on) { const s = autoStyle(); ocean.setStyle(s, 2); state.style = s; }
  ui.setStyle(ocean.style, on);
}
ocean.style = state.styleAuto ? autoStyle() : state.style;
ui.setStyle(ocean.style, state.styleAuto);
ocean.setTimeOfDay(state.tod);
showTod();
weather.onChange = () => { ui.setWeather(weather); saveWeather(); };
ui.setWeather(weather);
app.appendChild(flashEl);

// Account button (next to sound) opens / closes the settings. A tap outside
// the panel or Esc closes it.
const accountBtn = document.getElementById('account'), panelEl = document.getElementById('panel');
ui.onOpenChange(open => accountBtn.setAttribute('aria-expanded', String(open)));
accountBtn.addEventListener('click', e => { e.stopPropagation(); ui.setOpen(!ui.open); });
window.addEventListener('pointerdown', e => {
  if (ui.open && !panelEl.contains(e.target) && !accountBtn.contains(e.target)) ui.setOpen(false);
}, { capture: true });
window.addEventListener('keydown', e => { if (e.code === 'Escape' && ui.open) { ui.setOpen(false); accountBtn.focus(); } });
applyLook();

// Sound: starts on the first tap (browsers block audio before that).
let muted = false;
try { muted = localStorage.getItem('ocean.muted') === '1'; } catch {}
ambience.muted = muted;
function setSound(on) {                                             // the Sound switch in account settings
  muted = !on;
  try { localStorage.setItem('ocean.muted', muted ? '1' : '0'); } catch {}
  if (!muted) ambience.start();
  ambience.setMuted(muted);
}
chats.onSound = on => setSound(on);                                // Settings → Sounds & haptics
const firstGesture = () => { if (!muted) ambience.start(); };
window.addEventListener('pointerdown', firstGesture, { once: true });
window.addEventListener('keydown', firstGesture, { once: true });

// --- touching the water makes ripples (foam by day, glow by night) ---------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ocean.base);
function waterPoint(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(waterPlane, hit) && hit.distanceTo(camera.position) < 90 ? hit : null;
}
function rippleAt(e, strength) {
  const p = waterPoint(e);
  if (p) ocean.addRipple(p.x, p.z, strength);
}
let pressed = false, lastTrail = 0, down = null;

// --- steering: press on (or right next to) the boat and drag -------------------
// The boat follows your finger while you hold; let go and it carries on to that
// spot. A quick tap on the boat sounds the horn. This gesture runs before the
// camera's, so the view does not pan while you steer.
let steer = null;
function honk() {
  if (weather.cur.fog > 0.5) ambience.foghorn(); else ambience.horn();
  smoke.burst(boat.funnelWorld(), boat.heading, 3);
}
app.addEventListener('pointerdown', e => {
  if (e.target !== renderer.domElement || !boat.ready || !e.isPrimary || seq.active) return;
  const s = boat.screenInfo(camera, renderer.domElement);
  if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > Math.max(38, s.radius * 1.25)) return;
  steer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, last: null };
  controls.enabled = false;            // this gesture belongs to the boat
}, { capture: true });
window.addEventListener('pointermove', e => {
  if (!steer || e.pointerId !== steer.id) return;
  steer.moved = Math.max(steer.moved, Math.hypot(e.clientX - steer.x, e.clientY - steer.y));
  if (steer.moved < 8) return;
  const p = waterPoint(e);
  if (p) { helm.stop(); boat.sailTo(p.x, p.z); steer.last = { x: p.x, z: p.z }; marker.hide(); setFollow(true); }
});
function endSteer(e) {
  if (!steer || e.pointerId !== steer.id) return;
  if (steer.moved < 8) compose.open();         // a tap on the boat: choose a paper plane or a bottle (no sinking)
  else if (steer.last) marker.place(steer.last.x, steer.last.z, ocean.base);
  steer = null;
  controls.enabled = !seq.active && !chase.on;
}
window.addEventListener('pointerup', endSteer);
window.addEventListener('pointercancel', endSteer);

renderer.domElement.addEventListener('pointerdown', e => {
  if (steer || seq.active) return;
  pressed = true; rippleAt(e, 1);
  if (e.isPrimary && e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() };
});
window.addEventListener('pointerup', e => {
  pressed = false;
  // a quick tap on the water (not a drag or pinch) sends the boat there
  if (down && e.isPrimary && performance.now() - down.t < 400 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) {
    const p = waterPoint(e);
    const hitW = p && whales.find(w => w.hit(p.x, p.z));
    if (hitW) hitW.poke();                          // a tap on a whale: it calls back (the boat stays put)
    else if (chase.on) setChase(false);             // in the helm view, a tap on the sea goes back to the usual view
    else if (p) { helm.stop(); boat.sailTo(p.x, p.z); marker.place(p.x, p.z, ocean.base); setFollow(true); }
  }
  down = null;
});
renderer.domElement.addEventListener('pointermove', e => {
  if (steer || !pressed || performance.now() - lastTrail < 140) return;
  lastTrail = performance.now(); rippleAt(e, 0.5);
});

// --- keyboard (desktop): arrows / WASD to drive, Space for the horn ----------
const keys = new Set();
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const keyIn = { throttle: 0, turn: 0 };
function applyKeys() {
  keyIn.throttle = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
  keyIn.turn = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0);
  if (keyIn.throttle || keyIn.turn) helm.stop();
}
window.addEventListener('keydown', e => {
  if (e.target.closest?.('input, button, textarea, select')) return;   // let sliders keep their arrow keys
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) honk(); return; }
  if (e.code === 'Escape' && seq.active) { seq.throwBack(); return; }
  if (seq.active) return;
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  keys.add(k); applyKeys();
  marker.hide(); setFollow(true);
});
window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) { keys.delete(k); applyKeys(); } });
window.addEventListener('blur', () => { keys.clear(); applyKeys(); });

// --- follow mode: the camera keeps the boat in view ---------------------------
// On by default and whenever you send the boat somewhere; dragging the view
// turns it off; the button toggles it.
const followBtn = document.getElementById('follow') || document.createElement('button');   // (no button now: always follows)
let follow = true;
function setFollow(on) {
  follow = on;
  followBtn.classList.toggle('on', on);
  followBtn.setAttribute('aria-pressed', String(on));
  followBtn.setAttribute('aria-label', on ? 'Stop following the boat' : 'Follow the boat');
}
setFollow(true);
followBtn.addEventListener('click', e => { e.stopPropagation(); setFollow(!follow); });
controls.onPan = () => setFollow(false);
function followBoat(dt) {
  if (!follow || !boat.ready) return;
  // look a little ahead of the boat when it is moving
  const lead = boat.speed * 0.9;
  let tx = boat.position.x + Math.cos(boat.heading) * lead, tz = boat.position.y - Math.sin(boat.heading) * lead;
  if (whaleCam.p > 0.001 && whale.active) {          // a whale passing: frame the boat and the whale together
    const w = whale.viewCentre(), k = 0.5 * whaleCam.p;
    tx += (w.x - tx) * k; tz += (w.z - tz) * k;
  }
  const k = Math.min(1, dt * 2.5);
  controls.center.x += (tx - controls.center.x) * k;
  controls.center.z += (tz - controls.center.z) * k;
  controls.velocity.set(0, 0);
}

// --- the helm: a ship's wheel + throttle lever at the bottom of the screen ---------
const helm = new Helm(app, {
  onTap: () => setChase(!chase.on),                 // tap the wheel: the helm view (tap the sea to come back)
  onTick: kind => { ambience.helmTick(kind); if (!fewerSurprises) try { navigator.vibrate?.(kind === 'lever' ? 14 : 6); } catch {} },
  onUse: () => { boat.target = null; marker.hide(); setFollow(true); },   // taking the wheel cancels a tap destination
});
// --- the helm view (chase camera): low behind the boat, looking ahead to the horizon.
// It leans into turns and drifts out a little, pulls back with the edges blurring at full
// speed, and swings toward a whale breaching nearby.
const chase = { on: false, k: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), heading: 0, turn: 0, sp: 0, swing: 0, init: false };
const speedBlur = document.createElement('div'); speedBlur.className = 'speed-blur'; speedBlur.setAttribute('aria-hidden', 'true'); app.appendChild(speedBlur);
function setChase(on) {
  if (on === chase.on) return;
  chase.on = on; helm.setChase(on); controls.enabled = !on && !seq.active;
  document.body.classList.toggle('helm-view', on);
  if (on) { chase.init = false; chase.lastH = undefined; setFollow(true); }
}
// a sky for the low view: the same colours as the page's sky (horizon → top), a soft glow
// where the sun or moon is, and the sea fading into a hazy horizon
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, transparent: true, fog: false,
  uniforms: { uLow: { value: skyNow }, uTop: { value: skyTopNow }, uSun: { value: new THREE.Vector3(0.2, 0.25, -1).normalize() }, uSunCol: { value: ocean.uniforms.uLightCol.value }, uA: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 uLow; uniform vec3 uTop; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uA; varying vec3 vD;
    void main(){ float h = clamp(vD.y, 0.0, 1.0);
      vec3 c = mix(uLow, uTop, smoothstep(0.0, 0.3, h));
      c = mix(c, uTop * vec3(0.72, 0.84, 1.0), smoothstep(0.25, 0.9, h));   // deeper overhead
      float s = max(dot(vD, uSun), 0.0);
      c += uSunCol * (pow(s, 80.0) * 0.35 + pow(s, 10.0) * 0.05);
      c = mix(c, uLow * 1.04, smoothstep(0.06, 0.0, abs(vD.y)) * 0.6);   // a hazy band along the horizon
      gl_FragColor = vec4(c, uA); }`,
}));
skyDome.renderOrder = -10; skyDome.frustumCulled = false; skyDome.visible = false;
scene.add(skyDome);
const chTmp = new THREE.Vector3(), chQ = new THREE.Quaternion(), chMapQ = new THREE.Quaternion(), chMapP = new THREE.Vector3(), chUp = new THREE.Vector3(0, 1, 0);
const chM = new THREE.Matrix4(), baseFov = camera.fov, chLean = new THREE.Quaternion(), chZ = new THREE.Vector3(0, 0, 1);
function chaseCamera(dt) {
  if (chase.on) { controls.enabled = false; follow || setFollow(true); }   // in the helm view the camera belongs to the boat
  const target = chase.on && !seq.active ? 1 : 0;
  chase.k += (target - chase.k) * Math.min(1, dt / 0.32);     // ≈0.8 s swoop
  if (Math.abs(chase.k - target) < 0.002) chase.k = target;
  if (chase.k <= 0 || !boat.ready) {
    if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); }
    speedBlur.style.opacity = '0'; ocean.uniforms.uViewDir.value.set(0, -1); skyDome.visible = false;
    return;
  }
  const e = chase.k * chase.k * (3 - 2 * chase.k);
  const bx = boat.position.x, bz = boat.position.y, h = boat.heading;
  // smooth the follow so the boat's bobbing doesn't shake the view
  if (!chase.init) { chase.heading = h; chase.init = true; }
  // stay right behind the boat: follow its heading closely, and lean / drift by how fast it is actually turning
  // (wheel, keys or a tap-to-sail course change alike)
  const dh = Math.atan2(Math.sin(h - chase.heading), Math.cos(h - chase.heading));
  chase.heading += dh * Math.min(1, dt * 4);
  const turnRate = THREE.MathUtils.clamp(Math.atan2(Math.sin(h - (chase.lastH ?? h)), Math.cos(h - (chase.lastH ?? h))) / Math.max(dt, 1e-3) / 1.2, -1, 1);
  chase.lastH = h;
  chase.turn += (turnRate - chase.turn) * Math.min(1, dt * 2);
  chase.sp += (Math.max(0, boat.speed) / boat.maxSpeed - chase.sp) * Math.min(1, dt * 1.5);
  const ch = chase.heading, fx = Math.cos(ch), fz = -Math.sin(ch), rx = Math.sin(ch), rz = Math.cos(ch);
  const D = 21 + 4 * chase.sp, H = 8.6 + 1.2 * chase.sp, drift = chase.turn * 1.2;   // well back and up; pulls back more at speed; drifts out of a turn
  chase.pos.set(bx - fx * D + rx * drift, ocean.base + H, bz - fz * D + rz * drift);
  chase.look.set(bx + fx * 4, ocean.base + 0.4, bz + fz * 4);   // aimed just ahead of the boat, so it stays framed
  // a whale breaching nearby: a short swing toward it
  const bw = whales.find(w => w.active && (w.event === 'breach' || w.event === 'bubble' && w.eventT > 7) && w._centre().distanceTo(boat.group.position) < 34);
  chase.swing += ((bw ? 0.55 : 0) - chase.swing) * Math.min(1, dt * (bw ? 1.6 : 0.8));
  if (chase.swing > 0.01) { const c = (bw || whale)._centre(); chTmp.set(c.x, Math.max(ocean.base + 1, c.y), c.z); chase.look.lerp(chTmp, chase.swing); }
  // blend from the usual view along a little arc
  chMapP.copy(camera.position); chMapQ.copy(camera.quaternion);
  chM.lookAt(chase.pos, chase.look, chUp); chQ.setFromRotationMatrix(chM);
  chQ.multiply(chLean.setFromAxisAngle(chZ, chase.turn * 0.07));   // lean into the turn
  camera.position.lerpVectors(chMapP, chase.pos, e); camera.position.y += Math.sin(Math.PI * e) * 3;
  camera.quaternion.slerpQuaternions(chMapQ, chQ, e);
  const fov = baseFov + (6 + 9 * chase.sp) * e;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  ocean.uniforms.uViewDir.value.set(fx * e, -1 + (fz + 1) * e).normalize();
  skyDome.visible = true; skyDome.position.copy(camera.position); skyDome.material.uniforms.uA.value = e;
  const ld = ocean.uniforms.uLightDir.value; skyDome.material.uniforms.uSun.value.set(ld.x, 0.22, ld.y).normalize();
  speedBlur.style.opacity = fewerSurprises ? '0' : (e * THREE.MathUtils.smoothstep(chase.sp, 0.55, 1)).toFixed(3);
}

// --- whale camera: while a whale passes close, the view rises and tilts to take it in whole.
// Touching the view hands it straight back to you (and the tilt eases back once the whale has gone).
const whaleCam = { p: 0, h: 0, base: null, user: false, visit: 0 };
function whaleCamera(dt) {
  if (whale.visits !== whaleCam.visit) { whaleCam.visit = whale.visits; whaleCam.user = false; }
  const want = seq.active || !follow || chase.on ? 0 : whale.cameraWant;
  const k = Math.min(1, dt * 0.7);
  whaleCam.p += (want - whaleCam.p) * k;
  whaleCam.h += ((whaleCam.user ? 0 : want) - whaleCam.h) * k;
  if (want === 0 && whaleCam.p < 0.002 && whaleCam.h < 0.002) {
    if (whaleCam.base) { controls.pitch = whaleCam.base.p; if (!whaleCam.user) controls.height = whaleCam.base.h; whaleCam.base = null; }
    return;
  }
  if (!whaleCam.base) whaleCam.base = { p: controls.pitch, h: controls.height };
  const B = whaleCam.base, tall = camera.aspect < 1 ? 30 : B.h;     // phones rise a little to fit it; wide screens just tilt
  controls.pitch = B.p + (70 - B.p) * whaleCam.p;
  if (!whaleCam.user) controls.height = B.h + (Math.max(B.h, tall) - B.h) * whaleCam.h;
}

// --- slow drift when idle: the view floats in a lazy circle -----------------
let idle = 0, interacting = false, driftT = 0;
const anchor = new THREE.Vector2();
controls.onStart = () => { interacting = true; idle = 0; whaleCam.user = true; };
controls.onEnd = () => { interacting = false; idle = 0; };
function drift(dt) {
  if (interacting || follow || seq.active) { idle = 0; return; }
  if (idle === 0) { driftT = 0; anchor.set(controls.center.x, controls.center.z); }
  idle += dt;
  const w = THREE.MathUtils.smoothstep(idle, 4, 8);
  if (w <= 0) return;
  driftT += dt * w;
  const a = driftT * 0.06, R = 4;
  controls.center.x += (anchor.x + Math.sin(a) * R - controls.center.x) * Math.min(1, dt * 0.5 * w);
  controls.center.z += (anchor.y + (Math.cos(a) - 1) * R - controls.center.z) * Math.min(1, dt * 0.5 * w);
}

// --- sizing & adaptive quality ---------------------------------------------
let W = 1, H = 1;
function applySize() {
  needFrame = true;                                     // a new size (rotation, the keyboard): redraw the still picture
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W, H, false);
  post.setSize(W, H, pixelRatio);
  streaks.setSize(W * pixelRatio, H * pixelRatio);
  smoke.setScale(H * pixelRatio, camera.fov);
  spray.setScale(H * pixelRatio, camera.fov);
  sparkles.setScale(H * pixelRatio, camera.fov);
}
function resize() {
  const cv = renderer.domElement;                 // the canvas can be taller than #app (it reaches under the toolbar)
  W = cv.clientWidth || app.clientWidth || 1; H = cv.clientHeight || app.clientHeight || 1;
  camera.aspect = W / H;
  camera.fov = W < H ? 62 : 40; // portrait phones need a wider view to see enough sea
  camera.updateProjectionMatrix();
  applySize();
}
const ro = new ResizeObserver(resize); ro.observe(app); ro.observe(renderer.domElement);
resize();

const quality = new AutoQuality({
  min: Math.min(1, maxDpr), max: maxDpr, start: pixelRatio, enabled: params.get('quality') !== 'fixed',
  onChange: v => { pixelRatio = v; applySize(); },
});
function setGraphics(hq) {
  hqGraphics = hq;
  try { localStorage.setItem('ocean.graphics', hq ? 'high' : 'saver'); } catch {}
  post.setSamples(hq ? 4 : 0);                                    // edge smoothing (MSAA) only in high quality
  quality.max = hq ? maxDpr : Math.min(maxDpr, SAVER_DPR);        // battery saver: a fixed, lower 3D resolution
  quality.enabled = hq && params.get('quality') !== 'fixed';
  quality.capped = false; quality.set(quality.max);
  letter.ringInterval = hq ? 0 : 0.1;
  chats?.setSaver(!hq); document.body.classList.toggle('saver-gfx', !hq);                                            // the chat bubble keeps only its drift                             // friends' water rings at ~10 fps in battery saver
  needFrame = true;
}
setGraphics(hqGraphics);
// battery saver: 30 fps while nothing moves fast (calm sea, writing, reading); 60 while a finger
// is down or anything is flying, folding, sinking or sailing
let fingers = 0, touchedAt = 0;
addEventListener('pointerdown', () => { fingers++; touchedAt = performance.now(); }, true);
addEventListener('pointerup', () => { fingers = Math.max(0, fingers - 1); touchedAt = performance.now(); }, true);
addEventListener('pointercancel', () => { fingers = Math.max(0, fingers - 1); }, true);
const calm = now => fingers === 0 && now - touchedAt > 600 && !controls.dragging && !boat.target
  && (seq.mode === 'idle' || seq.mode === 'card' || (seq.mode === 'shaping' && seq._shapeTarget == null));
let lastFrameAt = 0;
// battery saver, writing or reading the letter: the scene is drawn once and then holds still as a
// picture (no 3D rendering at all); only the friends row keeps moving, at ~10 fps. Nothing done on the
// letter wakes it; it comes back to life when the letter is folded, rolled, sent or closed. (A single
// frame is redrawn only if the paper itself changes or the screen size changes, e.g. the keyboard.)
const paintPaper = seq.paint.bind(seq);
seq.paint = (...a) => { needFrame = true; return paintPaper(...a); };   // the paper changed: draw it

// --- loop -----------------------------------------------------------------------
const timer = new THREE.Timer();
timer.connect(document); // pauses cleanly while the tab is hidden
let elapsed = 0, glowTimer = 0, dropTimer = 1, wxSyncAt = 0, ringColAt = 0;
const ringTmp = new THREE.Color();
const lookWx = { glints: 0, petals: 0, specks: 0 }, windVec = [0, 0], bowPos = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  if (findPeople.isOpen) return;                     // the Find page covers the screen: pause the ocean
  const nowMs = performance.now(), isCalm = calm(nowMs);
  // battery saver, letter open and flat: the sea stays frozen whatever you do on the letter (typing,
  // tapping, stickers, drawing, voice, choosing a friend); only folding / rolling / sending wakes it
  const still = (!hqGraphics && seq.mode === 'card' && letter.visible) || !!chats?.isOpen || !!compose?.isOpen;   // the chats always sit on a still (blurred) picture — the sea, or the letter behind them
  calmSince = still ? (calmSince || nowMs) : 0;
  if (still && nowMs - calmSince > 500) {
    if (!needFrame) {
      if (nowMs - ringsAt >= 100 && !chats?.isOpen) { letter.update(Math.min(0.25, (nowMs - (ringsAt || nowMs)) / 1000)); ringsAt = nowMs; }
      if (chats?.isOpen) { chats.update(Math.min(0.05, (nowMs - (chatsAt || nowMs)) / 1000)); chatsAt = nowMs; }   // the bubbles keep drifting
      timer.update();                                    // time keeps moving, so nothing jumps when it wakes up
      return;
    }
    needFrame = false; stillFrameAt = nowMs;            // the paper or the screen size changed: one frame, then still again
  } else if (!hqGraphics && isCalm && nowMs - lastFrameAt < 1000 / 30 - 3) return;   // battery saver: 30 fps while calm
  lastFrameAt = nowMs;
  lastFrameAt = nowMs;
  timer.update();
  const dt = Math.min(0.1, timer.getDelta());
  elapsed += dt;
  if (state.mode !== 'manual') {
    if (state.mode === 'cycle') state.tod = (state.tod + dt * CYCLE_RATE) % 5;
    else state.tod = todFromClock();
    ocean.setTimeOfDay(state.tod);
    if ((todLabelAt -= dt) <= 0) { todLabelAt = 1; showTod(); if (state.mode === 'cycle') saveTod(); }
  }
  if (weather.mode === 'cycle') weather.followCycle(cycleWeather(state.tod));   // 2-hour cycle: weather in step with the time of day
  if (state.styleAuto && (autoStyleAt -= dt) <= 0) {                // automatic ocean colour: a slow fade when it changes
    autoStyleAt = 1;
    const s = autoStyle();
    if (s !== ocean.style) { ocean.setStyle(s, 8); state.style = s; ui.setStyle(s, true); }
  }
  weather.update(dt);
  ocean.setWeather(weather, dt);
  applyLook();
  flashEl.style.opacity = weather.flash > 0.01 ? (weather.flash * 0.16).toFixed(3) : '0';
  if (weather.flash > 0.01) { const fc = ocean.uniforms.uFlashCol.value, m = Math.max(fc.r, fc.g, fc.b, 0.001); flashEl.style.background = `rgb(${[fc.r, fc.g, fc.b].map(v => Math.round(255 * Math.min(1, 0.35 + 0.65 * v / m))).join(',')})`; }
  if ((wxSyncAt -= dt) <= 0) { wxSyncAt = 0.5; ui.setWeatherValues(weather.cur); }
  const W = weather.cur;
  // ambient particles: no petals or rising glints in the rain
  const L = ocean.look;
  lookWx.glints = L.glints * (1 - W.rain * 0.8); lookWx.petals = L.petals * (1 - W.rain); lookWx.specks = L.specks * (1 - W.rain);

  // now and then something drops into the sea somewhere in view
  if ((dropTimer -= dt) <= 0) {
    dropTimer = 1.2 + Math.random() * 2.3;
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 12;
    ocean.addRipple(controls.center.x + Math.cos(a) * r, controls.center.z + Math.sin(a) * r * 0.7, 0.5 + Math.random() * 0.5);
  }

  // at night the sea glows by itself in random patches near the view
  if (L.night > 0.3 && (glowTimer -= dt) <= 0) {
    glowTimer = 0.5 + Math.random() * 0.8;
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 13;
    ocean.addRipple(controls.center.x + Math.cos(a) * r, controls.center.z + Math.sin(a) * r * 0.7, 0.35 * L.night);
  }

  drift(dt);
  followBoat(dt);
  whaleCamera(dt);
  controls.update(dt);
  helm.update(dt);
  // the boat's controls: the keyboard wins while keys are down, otherwise the wheel and the lever
  if (keyIn.throttle || keyIn.turn) { boat.input.throttle = keyIn.throttle; boat.input.turn = keyIn.turn; }
  else { boat.input.throttle = helm.throttle; boat.input.turn = helm.turn; }
  helm.setHidden(!!(seq.active || chats?.isOpen || compose?.isOpen || findPeople.isOpen || mapView?.isOpen));
  chaseCamera(dt);
  if (camShake > 0.002) {                                   // a whale crashing down nearby shakes the view a little
    camera.position.x += (Math.random() - 0.5) * camShake; camera.position.z += (Math.random() - 0.5) * camShake;
    camShake *= 1 - Math.min(1, dt * 5);
  }
  ocean.update(dt, elapsed);
  seq.update(dt, performance.now());
  // the avatars' water rings take the sea's colours for the time of day (blended like the sea)
  if ((ringColAt -= dt) <= 0) {
    ringColAt = 0.25;
    const U = ocean.uniforms, k = U.uMix.value, rgb = i => { const c = ringTmp.copy(U.uPalA.value[i]).lerp(U.uPalB.value[i], k); return c.getHexString().match(/../g).map(h => parseInt(h, 16)); };
    chats.setColors(rgb(4), rgb(3), rgb(1), rgb(5), ocean.light);   // the chat bubble is water too
    if (letter.visible) {
      letter.setLook({ tod: ocean.timeOfDay, rain: W.rain, light: ocean.light });   // stationery + ink follow the time and weather
      letter.circles.myPrecip = W.rain > 0.3 ? 'rain' : null;                       // my own circle shows my weather
      letter.water.setColors(rgb(4), rgb(3), rgb(1), rgb(5));   // bright, shallow, deep, foam
    }
  }
  chats.update(dt, hqGraphics ? 1 / 30 : 1 / 12);
  mapView.update(dt);              // the water chat bubble (slower in battery saver)
  letter.update(dt);
  boat.update(dt, elapsed);
  if (boat.ready) whaleBoat.set(boat.position.x, 0, boat.position.y);
  const whaleEnv = {
    focus: controls.center, boat: whaleBoat, boatSpeed: boat.speed, allowed: !seq.active,
    light: ocean.light, night: ocean.look?.night || 0, rain: W.rain, calm: W.wind < 0.45 && W.rain < 0.25,
    windX: windVec[0] * 0.6, windZ: windVec[1] * 0.6,
  };
  for (const w of whales) w.update(dt, whaleEnv);            // the leader first: its calf / pod copy it
  if (marker.show && !boat.target) marker.hide();   // arrived
  marker.update(dt, elapsed);
  smoke.setLight(ocean.light);
  const ws = 0.3 + W.wind * 1.6;
  windVec[0] = weather.windDir[0] * ws; windVec[1] = weather.windDir[1] * ws;
  smoke.update(dt, { funnel: boat.frozen ? null : boat.funnelWorld(funnelPos), heading: boat.heading, speed01: boat.throttle01, wind: windVec });
  // sea spray off the bow in rough water
  const live = boat.ready && !boat.frozen && boat.group.visible;
  if (live) bowPos.set(boat.position.x + Math.cos(boat.heading) * 2.2, 0, boat.position.y - Math.sin(boat.heading) * 2.2);
  lightning.setColor(ocean.uniforms.uFlashCol.value);
  lightning.update(camera, Math.min(1, weather.flash / 0.6));
  spray.setLight(ocean.light, ocean.uniforms.uRainCol.value);
  sparkles.update(dt, { bow: null, heading: 0, speed01: 0, rough: 0, water: ocean.base });
  hail.update(elapsed, { center: controls.center, hail: weather.hail, windDir: weather.windDir, wind: W.wind, pixelRatio, light: ocean.light });
  updateBeams(dt); updateRainbow(); updateSpout(dt);
  clouds.update(dt, { center: controls.center, halfW: controls.worldPerPixel() * renderer.domElement.clientWidth / 2, cover: W.clouds, storm: W.thunder, fog: W.fog,
    windDir: weather.windDir, wind: W.wind, light: ocean.light, sky: skyNow, camera, pitch: controls.pitch,
    boat: boat.ready && boat.group.visible ? { x: boat.position.x, y: ocean.base + 0.8, z: boat.position.y } : null });
  clouds.shadows(ocean.uniforms.uCloudBlobs.value);
  // the boat in the weather: wind, window lights, searchlight, foghorn
  boat.setWind(weather.windDir, W.wind);
  const gloom = Math.max(W.fog, W.thunder, W.rain * W.clouds * 0.8);
  boat.setSearchlight(Math.max(W.fog, W.thunder) > 0.4 ? 1 : 0);
  if (boat.spot) ocean.uniforms.uSpot.value.set(boat.spot.x, boat.spot.z, boat.spot.r, boat.ready && !boat.frozen ? boat.spot.i * (1 - Math.min(1, ocean.light) * 0.6) : 0);   // stands out more the darker it is
  if (W.fog > 0.55 && live && (foghornIn -= dt) <= 0) { foghornIn = 28 + Math.random() * 20; ambience.foghorn(); }
  spray.update(dt, { bow: live ? bowPos : null, heading: boat.heading, speed01: Math.max(0, boat.speed) / boat.maxSpeed, rough: ocean.storm, water: ocean.base });
  rain.update(elapsed, { center: controls.center, rain: W.rain, wind: W.wind, windDir: weather.windDir, pixelRatio, light: ocean.light, tint: ocean.uniforms.uRainCol.value });
  ambience.setEngine(boat.throttle01);
  boat.setNight(Math.max(L.night, gloom * 0.9));      // windows light up at night and in storms / fog
  glintColor.copy(ocean.uniforms.uPalB.value[5]).lerp(ocean.uniforms.uPalA.value[8], 0.5);
  particles.update(elapsed, { center: controls.center, look: lookWx, storm: ocean.storm, pixelRatio, glintColor });
  streaks.update(elapsed, ocean.storm, ocean.light, weather.windDir, W.wind, (1 - W.rain * 0.9) * (1 - W.fog * 0.85));   // anime wind lines give way to rain and fog
  post.update(L.night, ocean.storm);
  ambience.update(ocean.storm, L.night, W.rain, W.wind, weather.hail);

  renderWhaleUnder();
  post.render(dt);
  quality.tick(dt);
});

// Exposed for upcoming game / chat layers and for debugging in the console.
// e.g. ?whale=pecslap, ?whale=spyhop&whalegroup=calf, ?whale=pass&whalekind=white
if (params.has('whale')) {
  const ev = params.get('whale'), EV = ['breach', 'bubble', 'dive', 'pass', 'pecslap', 'taillob', 'spyhop', 'log', 'under'];
  whale.visit({ event: EV.includes(ev) ? ev : undefined, group: params.get('whalegroup') || undefined, kind: params.get('whalekind') || undefined });
}
window.oceanApp = { helm, chase, setChase, get chats() { return chats; }, whale, whales, calf, pod, whaleCam, setFewerSurprises, pace: () => ({ fingers, sinceTouch: Math.round(performance.now() - touchedAt), dragging: controls.dragging, sailing: !!boat.target, mode: seq.mode, calm: calm(performance.now()), still: !!calmSince && performance.now() - calmSince > 500 }), THREE, scene, camera, controls, renderer, ocean, weather, rain, spray, lightning, hail, spout, sparkles, clouds, spawnSpout, spawnBeam, beams, boat, marker, smoke, seq, letter, findPeople, particles, post, ambience, quality, get compose() { return compose; } };
