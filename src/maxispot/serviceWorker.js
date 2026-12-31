// Keeps the files of one build on the device, so the app opens without a connection.
// vite.config.ts fills in the version and the files, and publishes this as sw.js.
// Only the app's own files: requests to Google and the banks are never touched or kept.
const CACHE = 'maxispot-__VERSION__';
const FILES = ['__FILES__'];
/** In a gym the connection may hang rather than fail: after this, open the kept page. */
const PATIENCE_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

// Runs once no page uses the previous version any more.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('maxispot-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const openPage = async (request) => {
  const kept = await (await caches.open(CACHE)).match('index.html');
  const live = fetch(request);
  if (!kept) return live;
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, kept));
  return Promise.race([live.catch(() => kept), patience]);
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // Vary can be ignored: a file's name changes with its content.
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else event.respondWith(caches.match(request, { ignoreVary: true }).then((kept) => kept ?? fetch(request)));
});
