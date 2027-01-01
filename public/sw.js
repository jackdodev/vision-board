// Keeps a copy of the site so it opens without internet. Online, the newest version always wins.
const CACHE = 'vision-board';
const SITE = ['./', 'app.css', 'board.css', 'art.js', 'templates.js', 'render.js', 'app.js', 'manifest.webmanifest', 'icon-192.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SITE.map(url => new Request(url, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function fromNetwork(request, cache) {
  const r = await fetch(request);
  if (r.ok) await cache.put(request.url, r.clone()).catch(() => {}); // a full disk must not break the page
  return r;
}
async function answer(request, url, e) {
  const cache = await caches.open(CACHE), copy = await cache.match(request.url, { ignoreVary: true });
  if (copy && url.hostname === 'fonts.gstatic.com') return copy; // font files never change
  const fresh = fromNetwork(request, cache);
  if (!copy) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  const slow = new Promise(ok => setTimeout(ok, 4000, copy));
  return Promise.race([fresh.then(r => r.ok ? r : copy, () => copy), slow]);
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), font = FONT_HOSTS.includes(url.hostname);
  if (e.request.method !== 'GET' || (url.origin !== location.origin && !font)) return;
  // Fonts are asked for openly (cors), so that the image export can read the same copy.
  const request = font ? new Request(url, { mode: 'cors', credentials: 'omit' }) : e.request;
  e.respondWith(answer(request, url, e));
});
