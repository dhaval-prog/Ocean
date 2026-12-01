// Who is in the ocean right now. Demo data for the letter UI; this will come
// from the backend once chat is built.
//   photo:      optional profile picture URL (falls back to the coloured initials)
//   unread:     letters from them you have not read yet (number at the top right)
//   online:     on the ocean right now (a green boat sailing round their circle)
//   tz, lat/lon: where they are - their circle shows their local time of day and weather
//   status:     shown as a message in a bottle floating in their circle
//   lastLetter: the first line of their last letter (long-press to peek)
//   lastWrote:  days since you last wrote to them
//   streak:     days in a row you've written to each other (shown when you long-press to peek)
//   writes:     how often you write to them (night constellations join the closest)
//   birthday:   'MM-DD' (or 'today' for the demo): confetti when you pick them
// The two demo photos are illustrations, not real people.
export const ME = { id: 'me', name: 'Dhaval', city: 'Mumbai', initials: 'DD', color: '#ef8f73', ring: '#c9684e', lat: 19.08, lon: 72.88 };

export const FRIENDS = [
  { id: 'aarav', name: 'Aarav', city: 'Mumbai', initials: 'AA', color: '#9cc0ec', unread: 2, online: true,
    tz: 'Asia/Kolkata', lat: 19.08, lon: 72.88, status: 'Off to the beach 🌊', lastLetter: 'Did you see the sunset tonight?', lastWrote: 1, streak: 5, writes: 42 },
  { id: 'demo1', name: 'Demo1', city: 'Mumbai', initials: 'D1', color: '#c2aeea', unread: 1,
    tz: 'Asia/Kolkata', lat: 19.08, lon: 72.88, lastLetter: 'Happy to hear from you!', lastWrote: 6, streak: 0, writes: 9, birthday: 'today' },
  { id: 'willa', name: 'Willa', city: 'Lisbon', initials: 'WW', color: '#d6e8a6', unread: 14, online: true, photo: '/avatars/willa.svg',
    tz: 'Europe/Lisbon', lat: 38.72, lon: -9.14, status: 'Learning to surf', lastLetter: 'The waves here are huge today', lastWrote: 3, streak: 12, writes: 31 },
  { id: 'kenji', name: 'Kenji', city: 'Osaka', initials: 'KS', color: '#f4cd93', photo: '/avatars/kenji.svg',
    tz: 'Asia/Tokyo', lat: 34.69, lon: 135.5, status: 'Cherry blossoms soon', lastLetter: 'Sending you a photo of the river', lastWrote: 14, streak: 2, writes: 18 },
];

export const NOTIFICATIONS = 12; // shown as "9+"
export const INBOX = 17;

// Everyone else in the app (not friends yet) — demo data for the map.
export const OTHERS = [
  { id: 'maya', name: 'Maya', city: 'Mumbai', initials: 'MA', color: '#f2b8c6', online: true, tz: 'Asia/Kolkata', lat: 19.12, lon: 72.84, lastSeen: 0 },
  { id: 'rohan', name: 'Rohan', city: 'Pune', initials: 'RO', color: '#b8e0c8', tz: 'Asia/Kolkata', lat: 18.52, lon: 73.86, lastSeen: 2 },
  { id: 'sara', name: 'Sara', city: 'Dubai', initials: 'SA', color: '#f4d58d', online: true, tz: 'Asia/Dubai', lat: 25.2, lon: 55.27, lastSeen: 0 },
  { id: 'leo', name: 'Leo', city: 'Paris', initials: 'LE', color: '#a9c8f0', tz: 'Europe/Paris', lat: 48.86, lon: 2.35, lastSeen: 5 },
  { id: 'aiko', name: 'Aiko', city: 'Tokyo', initials: 'AI', color: '#d7c2f0', tz: 'Asia/Tokyo', lat: 35.68, lon: 139.69, lastSeen: 1 },
];

// Friends you've added on this device (accepted requests), kept between visits; they join FRIENDS
// (and leave OTHERS) as the app loads. (No server yet.)
const ADDED_KEY = 'ocean.added';
function moveToFriends(p) {
  if (!FRIENDS.some(f => f.id === p.id)) FRIENDS.push(p);
  const k = OTHERS.findIndex(o => o.id === p.id); if (k >= 0) OTHERS.splice(k, 1);
}
try { for (const p of JSON.parse(localStorage.getItem(ADDED_KEY) || '[]')) moveToFriends(p); } catch {}

/** A new friend (a request accepted either way): into FRIENDS for good. */
export function addFriend(p) {
  moveToFriends(p);
  try {
    const list = JSON.parse(localStorage.getItem(ADDED_KEY) || '[]').filter(x => x.id !== p.id);
    const { id, name, city, initials, color, photo, online, tz, lat, lon, since, isNew } = p;
    list.push({ id, name, city, initials, color, photo, online, tz, lat, lon, since, isNew });
    localStorage.setItem(ADDED_KEY, JSON.stringify(list));
  } catch {}
}
