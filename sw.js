// Keeps the whole app on the device, so it works without the internet. scripts/build.py writes VERSION and FILES.
// A new version is loaded in the background. Then js/app.js offers a button that opens it.
const VERSION = '3a4ba7c8';
const FILES = [
  'index.html?v=b0583b76',
  'content.json?v=1d389645',
  'icon.svg?v=bce5439b',
  'icon-192.png?v=d2835571',
  'apple-touch-icon.png?v=932af29c',
  'style.css?v=48b0fa2e',
  'js/memory.js?v=c33432f8',
  'js/storage.js?v=96bda183',
  'js/i18n.js?v=e23c6ba4',
  'js/answers.js?v=9680f261',
  'js/icons.js?v=83fe90e7',
  'js/lesson.js?v=8ec58e82',
  'js/database.js?v=072d50c2',
  'js/courses.js?v=131f3147',
  'js/tables.js?v=8e42ba35',
  'js/verbs.js?v=e7014e4f',
  'js/effects.js?v=8e104f02',
  'js/prompts.js?v=e8562ffb',
  'js/contact.js?v=f9e35ec3',
  'js/help.js?v=cc936013',
  'js/report.js?v=be25a4cc',
  'js/print.js?v=f39fb44b',
  'js/backup.js?v=1dde667f',
  'js/example.js?v=3ab74da2',
  'js/app.js?v=963d4699',
];
const CACHE = 'english-words-' + VERSION;
const HOME = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        FILES.map(async (file) => {
          const answer = await fetch(file, { cache: 'reload' });
          if (!answer.ok) throw new Error(file);
          // the page and the words are asked for without ?v=
          const key = file.startsWith('index.html') ? './' : file.startsWith('content.json') ? 'content.json' : file;
          await cache.put(key, answer);
        }),
      );
      await self.skipWaiting(); // an open page already has all its files
    })(),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('english-words-') && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split('#')[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME)) return;
  const page = e.request.mode === 'navigate';
  if (page && ![HOME, HOME + 'index.html'].includes(url.split('?')[0])) return;
  e.respondWith(
    (async () => (await (await caches.open(CACHE)).match(page ? HOME : e.request)) || fetch(e.request))(),
  );
});
