// Keeps the whole app on the device, so it works without the internet. scripts/build.py writes VERSION and FILES.
// A new version is loaded in the background and is used the next time the app is opened.
const VERSION = '54e95d45';
const FILES = [
  'index.html?v=6cc840b5',
  'content.json?v=c96bb934',
  'style.css?v=0e223c42',
  'js/memory.js?v=bc929750',
  'js/storage.js?v=9c4931e5',
  'js/i18n.js?v=cfa4da46',
  'js/answers.js?v=9680f261',
  'js/icons.js?v=9ba88685',
  'js/lesson.js?v=2b6940c6',
  'js/database.js?v=eb3abaeb',
  'js/courses.js?v=d6add548',
  'js/tables.js?v=699597ef',
  'js/help.js?v=6a80c3b1',
  'js/report.js?v=33d66a9e',
  'js/backup.js?v=1dde667f',
  'js/app.js?v=3f2b68b5',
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
