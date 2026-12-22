// Courses: sets of words to learn. The built-in one comes from content.json, the learner's own ones stay on this device.
// A course knows nothing about the learner, and the learner's progress (js/storage.js) only names ids from courses.
// The top part is pure and covered by tests/run.js.

const MAIN = 'english'; // the built-in course
const MAIN_NAME = { en: 'English A1–B2', ru: 'Английский A1–B2' };
const COURSE_FORMAT = 1;
const WORD_FIELDS = ['level', 'word', 'pos', 'ipa', 'russian', 'definition', 'example', 'exampleRu', 'note', 'picture'];
const LONGEST = { level: 20, word: 60, pos: 5, ipa: 80, russian: 200, picture: 16, name: 60 }; // the rest: 500

// Files can come from anyone, so everything is made plain and short before it is used
const tidy = (s, max = 500) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, max);
const isId = (s) => typeof s === 'string' && /^[\w.-][\w. -]{0,79}$/.test(s);
const PARTS = {
  n: /^(n|noun|сущ|существительное)$/,
  v: /^(v|verb|гл|глагол)$/,
  adj: /^(adj|adjective|прил|прилагательное)$/,
  adv: /^(adv|adverb|нареч|наречие)$/,
  conj: /^(conj|conjunction|союз)$/,
  prep: /^(prep|preposition|предл|предлог)$/,
  pron: /^(pron|pronoun|мест|местоимение)$/,
  phr: /^(phr|phrasal verb|phrase|фраз|фразовый глагол|фраза)$/,
};
const partOf = (s) => {
  const x = tidy(s, 30).toLowerCase().replace(/\.$/, '');
  return Object.keys(PARTS).find((k) => PARTS[k].test(x)) || '';
};

// Puts [brackets] round the word in its example, because lessons hide that part. Without the word the example is only read.
function markExample(word, example) {
  if (/\[.+?\]/.test(example)) return example;
  const w = word
      .toLowerCase()
      .replace(/^(to|a|an|the) /, '')
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    m = example.match(new RegExp(`(^|[^a-z])(${w}(?:s|es|d|ed|ing)?)(?![a-z])`, 'i'));
  if (!m) return example;
  const at = m.index + m[1].length;
  return `${example.slice(0, at)}[${m[2]}]${example.slice(at + m[2].length)}`;
}

// One word in the app's own form, or { problem }
function cleanWord(raw) {
  const w = {};
  for (const k of WORD_FIELDS) w[k] = tidy(raw?.[k], LONGEST[k]);
  if (!w.word) return { problem: 'noWord' };
  if (!w.russian) return { problem: 'noTranslation' };
  if (!/[a-z]/i.test(w.word) || /[а-яё]/i.test(w.word)) return { problem: 'notEnglish' };
  w.pos = partOf(w.pos);
  w.ipa = w.ipa.replace(/^[/[]|[/\]]$/g, '');
  w.level = w.level.replace(/[<>&"'`]/g, '');
  if (!/\p{Extended_Pictographic}/u.test(w.picture) || /[<>&"'\w\s]/.test(w.picture)) w.picture = '';
  w.example = markExample(w.word, w.example);
  const also = (Array.isArray(raw.alsoAccept) ? raw.alsoAccept : []).map((x) => tidy(x, 60)).filter(Boolean);
  if (also.length) w.alsoAccept = also.slice(0, 10);
  return w;
}

const slug = (s, other = 'word') =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || other;
function freeId(wanted, taken) {
  let id = wanted;
  for (let n = 2; taken.has(id); n++) id = `${wanted}-${n}`;
  taken.add(id);
  return id;
}
const newCourseId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const cleanName = (x) =>
  x && typeof x === 'object' ? { en: tidy(x.en, 60), ru: tidy(x.ru || x.en, 60) } : tidy(x, LONGEST.name);

// A whole course from a file. Throws if it isn't one; bad words are left out and counted.
function cleanCourse(raw) {
  if (!raw || !Array.isArray(raw.words)) throw new Error('not a course');
  const course = {
      id: isId(raw.id) ? raw.id : newCourseId(),
      name: cleanName(raw.name) || 'Course',
      language: tidy(raw.language, 5) || 'en',
      edited: Number.isFinite(raw.edited) ? raw.edited : 0,
      levels: [],
      sets: [],
      words: [],
    },
    ids = new Set(),
    problems = [];
  for (const l of Array.isArray(raw.levels) ? raw.levels : []) {
    const id = tidy(l?.id, 20).replace(/[<>&"'`]/g, '');
    if (!id || course.levels.some((x) => x.id === id)) continue;
    const level = { id, choose: l.choose !== false };
    if (l.with) level.with = tidy(l.with, 20);
    if (l.start) level.start = true;
    if (l.text) level.text = cleanName(l.text);
    course.levels.push(level);
  }
  for (const s of Array.isArray(raw.sets) ? raw.sets : [])
    if (isId(s?.id) && !course.sets.some((x) => x.id === s.id)) {
      const icon = tidy(s.icon, 16);
      course.sets.push({ id: s.id, name: cleanName(s.name), icon: /[<>&"'\w]/.test(icon) ? '' : icon });
    }
  for (const x of raw.words) {
    const w = cleanWord(x);
    if (w.problem) {
      problems.push({ word: tidy(x?.word, 60), problem: w.problem });
      continue;
    }
    w.id = freeId(isId(x.id) ? x.id : slug(w.word), ids);
    w.set = isId(x.set) ? x.set : 'words';
    course.words.push(w);
  }
  return { course: complete(course), problems };
}
// Every word has a topic and a level that the course knows. A topic without a name shows the name of the course.
function complete(course) {
  const used = new Set(course.words.map((w) => w.set));
  for (const id of used)
    if (!course.sets.some((s) => s.id === id))
      course.sets.push({ id, name: id === 'words' ? '' : id.replace(/-/g, ' '), icon: '' });
  course.sets = course.sets.filter((s) => used.has(s.id));
  for (const w of course.words)
    if (w.level && !course.levels.some((l) => l.id === w.level)) course.levels.push({ id: w.level, choose: true });
  course.levels = course.levels.filter((l) => course.words.some((w) => w.level === l.id));
  // a level that is taught with a missing one can be chosen by itself
  for (const l of course.levels) if (!l.choose && !course.levels.some((x) => x.id === l.with)) l.choose = true;
  return course;
}

const sameWord = (s) =>
  s
    .toLowerCase()
    .replace(/^(to|a|an|the) /, '')
    .trim();
// The same word with the same meaning. Topics and levels don't matter.
function identical(a, b) {
  return (
    sameWord(a.word) === sameWord(b.word) &&
    (!a.pos || !b.pos || a.pos === b.pos) &&
    meanings(a).some((m) => meanings(b).includes(m))
  );
}

function groupBy(list, key) {
  const groups = new Map();
  for (const x of list) {
    const k = key(x);
    if (groups.has(k)) groups.get(k).push(x);
    else groups.set(k, [x]);
  }
  return groups;
}
// How many of these words are in other courses too
function countShared(words, cards) {
  const byWord = groupBy(cards, (c) => sameWord(c.word));
  return words.filter((w) => (byWord.get(sameWord(w.word)) || []).some((c) => identical(c, w))).length;
}

// Adds words to a course. rows: words in the app's form, with set as a topic name.
// update: change the words that are already there. Returns { course, added, updated, same }
function addWords(course, rows, update = true) {
  const next = structuredClone(course),
    ids = new Set(next.words.map((w) => w.id)),
    count = { added: 0, updated: 0, same: 0 },
    byId = new Map(next.words.map((w) => [w.id, w])),
    byWord = groupBy(next.words, (w) => sameWord(w.word));
  const setId = (name) => {
    if (!name) return next.sets.length === 1 ? next.sets[0].id : 'words';
    const known = next.sets.find((s) => s.id === name || (typeof s.name === 'string' && s.name === name));
    if (known) return known.id;
    const id = freeId(slug(name, 'topic'), new Set(next.sets.map((s) => s.id)));
    next.sets.push({ id, name, icon: '' });
    return id;
  };
  for (const { id, set, ...w } of rows) {
    const old = byId.get(id) || (byWord.get(sameWord(w.word)) || []).find((x) => identical(x, w));
    if (!old) {
      next.words.push({ ...w, id: freeId(isId(id) ? id : slug(w.word), ids), set: setId(set) });
      count.added++;
    } else {
      const change = Object.entries(w).filter(([k, v]) => v && String(v) !== String(old[k] ?? ''));
      if (set) {
        const to = setId(set);
        if (to !== old.set) change.push(['set', to]);
      }
      if (change.length && update) {
        Object.assign(old, Object.fromEntries(change));
        count.updated++;
      } else count.same++;
    }
  }
  return { course: complete(next), ...count };
}

// A newer version of the same course. Started words that are no longer in it stay, so no progress is lost.
function newerCourse(old, incoming, isStarted) {
  const next = structuredClone(incoming),
    ids = new Set(next.words.map((w) => w.id)),
    kept = old.words.filter((w) => !ids.has(w.id) && isStarted(w.id));
  next.words.push(...structuredClone(kept));
  for (const s of old.sets)
    if (kept.some((w) => w.set === s.id) && !next.sets.some((x) => x.id === s.id)) next.sets.push(s);
  return { course: complete(next), kept: kept.length };
}

// The words of a course as cards: ids become unique among all courses, 'english/borrow'
const placed = (course) => ({
  sets: course.sets.map((s) => ({ ...s, id: `${course.id}/${s.id}`, course: course.id })),
  words: course.words.map((w, n) => ({
    ...w,
    id: `${course.id}/${w.id}`,
    set: `${course.id}/${w.set}`,
    course: course.id,
    n,
  })),
});

const pairKey = (a, b) => [a, b].sort().join('|');
// Identical words of different courses share progress. Returns Map: card id -> [ids], only for linked cards.
// apart: pairs the learner has unlinked
function linkCards(cards, apart = []) {
  const byWord = new Map(),
    links = new Map(),
    no = new Set(apart);
  for (const c of cards) {
    const key = sameWord(c.word);
    if (!byWord.has(key)) byWord.set(key, []);
    const groups = byWord.get(key),
      mine = groups.find(
        (g) => g.every((x) => x.course !== c.course && !no.has(pairKey(x.id, c.id))) && g.some((x) => identical(x, c)),
      );
    if (mine) mine.push(c);
    else groups.push([c]);
  }
  for (const groups of byWord.values())
    for (const g of groups)
      if (g.length > 1) {
        const ids = g.map((c) => c.id);
        for (const id of ids) links.set(id, ids);
      }
  return links;
}

// Takes from each list in turn: [1, 2, 3], [a] -> 1, a, 2, 3
function inTurn(lists) {
  const all = [];
  for (let i = 0; lists.some((l) => l.length > i); i++) for (const l of lists) if (l.length > i) all.push(l[i]);
  return all;
}

const courseFile = ({ id, name, language, edited, levels, sets, words }) => ({
  app: 'english-words',
  kind: 'course',
  format: COURSE_FORMAT,
  course: { id, name, language, edited, levels, sets, words },
});

// ---------- the learner's own courses on this device: { id, course, exported }. localStorage would be too small for them.
const courseStore = {
  open() {
    return (this.db ??= new Promise((done, failed) => {
      const r = indexedDB.open('english-words', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('courses', { keyPath: 'id' });
      r.onsuccess = () => done(r.result);
      r.onerror = () => failed(r.error);
    }));
  },
  async run(way, job) {
    const db = await this.open();
    return new Promise((done, failed) => {
      const t = db.transaction('courses', way),
        r = job(t.objectStore('courses'));
      t.oncomplete = () => done(r.result);
      t.onerror = t.onabort = () => failed(t.error);
    });
  },
  all() {
    return this.run('readonly', (s) => s.getAll());
  },
  put(record) {
    return this.run('readwrite', (s) => s.put(record));
  },
  remove(id) {
    return this.run('readwrite', (s) => s.delete(id));
  },
};
