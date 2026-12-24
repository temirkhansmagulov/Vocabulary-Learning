// A year of invented study, to see how the app looks for somebody who has used it for a long time.
// It lives in its own storage, see EXAMPLE in js/storage.js, so the learner's real data is never touched.
// Pure functions, covered by tests/run.js.

// The same numbers every time, or a mistake could not be found again
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// words: [{ id, example }] in the order of learning, verbs: their names, today: a day number,
// timeOf(day): the time in milliseconds when that day begins. Nothing is done today, so there are words to review.
function exampleYear({ words, verbs = [], today, timeOf, plan = 6, days = 365, rand = seededRandom(7) }) {
  const p = {},
    log = {},
    answers = [],
    used = {},
    diary = [],
    drills = [],
    recent = [],
    chance = (x) => rand() < x,
    away = (ago) => (ago > 118 && ago < 131) || (ago > 243 && ago < 250), // two holidays
    most = Math.floor(words.length * 0.7); // some words stay new
  let next = 0;
  for (let ago = days - 1; ago > 0; ago--) {
    if (ago !== days - 1 && ago !== 1 && (away(ago) || !chance(0.8))) continue;
    const day = today - ago,
      x = (log[day] = { n: 0, r: 0, ok: 0 });
    let time = timeOf(day) + 19 * 36e5;
    const answer = (w, k, ok) => answers.push({ t: (time += 7000 + Math.floor(rand() * 9000)), w, k, ok: +ok }),
      review = (id, g) => {
        answer(id, reviewKind(p[id].n), g > 1);
        x.r++;
        if (g > 1) {
          x.ok++;
          x.rw = (x.rw || 0) + 1;
        }
        recent.push(g > 1 ? 1 : 0);
        p[id] = { ...step(p[id], g, day, rand()), ...(g === 1 && { known: false }) };
      };
    // On the first day some words turn out to be known
    if (ago === days - 1)
      for (; next < Math.min(20, most); next++) p[words[next].id] = { ...step(null, 4, day, rand()), known: true };
    const waiting = Object.keys(p).filter((id) => p[id].due <= day && !knownDone(p[id], KNOWN_MODES[0]));
    waiting.sort((a, b) => p[a].due - p[b].due);
    for (const id of waiting.slice(0, 70)) {
      if (chance(R(day - p[id].last, p[id].s))) review(id, chance(0.1) ? 4 : chance(0.15) ? 2 : 3);
      else {
        review(id, 1);
        review(id, 3);
      }
    }
    if (waiting.length) x.gr = 1;
    if (waiting.length < 45)
      for (let i = 0; i < plan && next < most; i++, next++) {
        const { id } = words[next],
          mistakes = chance(0.6) ? 0 : chance(0.7) ? 1 : 2;
        for (let m = 0; m < mistakes; m++) answer(id, 'build', false);
        answer(id, 'meaning', true);
        answer(id, 'build', true);
        const h = mistakes >= LESSON_MISTAKES;
        p[id] = { ...step(null, h ? 2 : 3, day, rand()), ...(h && { h: 1 }) };
        x.n++;
        x.gn = 1;
      }
    if (chance(0.4)) {
      x.gs = 1 + Math.floor(rand() * 3);
      x.sb = Math.round(8 + (1 - ago / days) * 30 * rand());
    }
    if (chance(0.15)) Object.assign(x, { gh: 1, h: 1, hw: HARD_SIZE, r: x.r + HARD_SIZE, ok: x.ok + HARD_SIZE - 2 });
    if (chance(0.2)) drills.push({ d: day, ok: 5 + Math.floor(rand() * 6), of: 10 });
    if (chance(0.15) && next > 40) {
      const some = [0, 1].map(() => words[Math.floor(rand() * next)]);
      diary.push({
        id: time + 6e4,
        t: some.map((w) => w.example.replace(/[[\]]/g, '')).join(' '),
        w: some.map((w) => w.id),
      });
      for (const w of some) used[w.id] ??= day;
    }
    if (x.h || x.n >= plan || x.r + x.n >= STUDY_DAY) x.c = 1;
  }
  return {
    p,
    log,
    used,
    diary,
    drills,
    answers,
    recent: recent.slice(-40),
    begun: Object.fromEntries(words.slice(next, next + 3).map((w, i) => [w.id, { k: 1 + (i % 2), m: 0 }])),
    verbs: Object.fromEntries(verbs.map((v, i) => [v, { s: i % 6, d: today + (i % 9) - 2 }])),
  };
}
