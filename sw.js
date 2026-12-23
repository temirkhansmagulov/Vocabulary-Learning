// Keeps the whole app on the device, so it works without the internet. scripts/build.py writes VERSION and FILES.
// A new version is loaded in the background. Then js/app.js offers a button that opens it.
const VERSION = '72cd1d93';
const FILES = [
  'index.html?v=d753d54f',
  'content.json?v=8f3fd789',
  'style.css?v=7725b520',
  'js/memory.js?v=d5d02674',
  'js/storage.js?v=b2bc3a07',
  'js/i18n.js?v=34ac5969',
  'js/answers.js?v=9680f261',
  'js/icons.js?v=cee6d2a2',
  'js/lesson.js?v=c5b3e977',
  'js/database.js?v=eb3abaeb',
  'js/courses.js?v=131f3147',
  'js/tables.js?v=e2673645',
  'js/verbs.js?v=e7014e4f',
  'js/effects.js?v=8e104f02',
  'js/help.js?v=a879a496',
  'js/report.js?v=47d0dbc5',
  'js/print.js?v=f39fb44b',
  'js/backup.js?v=1dde667f',
  'js/app.js?v=1a3e98ab',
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
