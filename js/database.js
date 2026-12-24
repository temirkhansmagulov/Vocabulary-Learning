// The browser's own database, for everything too big for localStorage:
// courses:  { id, base, mask, edited, exported } js/courses.js explains base and mask
// answers:  { t: time, w: card id, k: kind of question, ok: 1 or 0, x: the wrong option that was chosen }
// trash:    { kind, name, data, at } things deleted in the last 30 days
// Everything returns a promise. A private window may refuse, so callers must cope with a rejection.
const DATABASE = 'english-words';
const database = {
  name: DATABASE + (EXAMPLE ? '-example' : ''),
  open() {
    return (this.db ??= new Promise((done, failed) => {
      const r = indexedDB.open(this.name, 2);
      r.onupgradeneeded = () => {
        const has = r.result.objectStoreNames;
        if (!has.contains('courses')) r.result.createObjectStore('courses', { keyPath: 'id' });
        if (!has.contains('answers'))
          r.result.createObjectStore('answers', { autoIncrement: true }).createIndex('w', 'w');
        if (!has.contains('trash')) r.result.createObjectStore('trash', { keyPath: 'key', autoIncrement: true });
      };
      r.onsuccess = () => {
        r.result.onversionchange = () => r.result.close(); // lets a newer version in another tab start
        done(r.result);
      };
      r.onerror = () => failed(r.error);
    }));
  },
  async run(store, way, job) {
    const db = await this.open();
    return new Promise((done, failed) => {
      const t = db.transaction(store, way),
        r = job(t.objectStore(store));
      t.oncomplete = () => done(r?.result);
      t.onerror = t.onabort = () => failed(t.error);
    });
  },
  all(store) {
    return this.run(store, 'readonly', (s) => s.getAll());
  },
  put(store, x) {
    return this.run(store, 'readwrite', (s) => s.put(x));
  },
  remove(store, key) {
    return this.run(store, 'readwrite', (s) => s.delete(key));
  },
  // Replaces everything in a store
  fill(store, list) {
    return this.run(store, 'readwrite', (s) => {
      s.clear();
      for (const x of list) s.put(x);
    });
  },
  answersTo(id) {
    return this.run('answers', 'readonly', (s) => s.index('w').getAll(id));
  },
};
