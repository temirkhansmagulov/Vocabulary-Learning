// When to show a word again: the FSRS-5 memory model with its published default weights.
// step(progress, grade, day, seed) returns new progress. Grades: 1 missed, 2 hard, 3 good, 4 easy.
// s: days until recall falls to 90%, d: difficulty 1-10, last/due: day numbers, n: reviews, l: times forgotten,
// row: right answers in a row on different days, f: how grown the plant was before the word was forgotten. Forgetting or remembering twice in one day counts once.
// h: many mistakes in its lesson, until the first right review.
const W = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605,
  2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];
const cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  R = (t, s) => Math.pow(1 + ((19 / 81) * t) / s, -0.5),
  D0 = (g) => cl(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
// The plant of a word: 1 sprout, 2 stem, 3 bud, 4 flower. It shows how many days the word should stay in memory.
// A forgotten word loses two stages at most: it is learned again faster than a new one.
const PLANT_DAYS = [7, 14, 21];
const LEARNED_DAYS = PLANT_DAYS[2]; // a flower is a learned word
const STUDY_DAY = 10; // so many answers make a study day
const plant = (p) => Math.max(1, (p.f || 0) - 2, 1 + PLANT_DAYS.filter((n) => p.s >= n).length);
function step(p, g, d0, k) {
  let s,
    d,
    l = p?.l || 0,
    row = p?.row || 0;
  const newDay = p?.last !== d0;
  if (!p) {
    s = W[g - 1];
    d = D0(g);
  } else {
    const r = R(Math.max(0, d0 - p.last), p.s);
    s =
      g === 1
        ? Math.min(p.s, W[11] * Math.pow(p.d, -W[12]) * (Math.pow(p.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)))
        : p.s *
          (1 +
            Math.exp(W[8]) *
              (11 - p.d) *
              Math.pow(p.s, -W[9]) *
              (Math.exp(W[10] * (1 - r)) - 1) *
              (g === 2 ? W[15] : g === 4 ? W[16] : 1));
    d = cl(W[7] * D0(4) + (1 - W[7]) * (p.d - (W[6] * (g - 3) * (10 - p.d)) / 9), 1, 10);
    if (g === 1 && newDay) l++;
  }
  if (g === 1) row = 0;
  else if (newDay) row++;
  s = cl(s, 0.1, 3650);
  return {
    s,
    d,
    last: d0,
    due: d0 + (g === 1 ? 1 : cl(Math.round(s * (s >= 7 ? 0.95 + 0.1 * k : 1)), 1, 365)),
    n: (p?.n || 0) + 1,
    l,
    row,
    at: p?.at ?? d0,
    known: p?.known,
    f: p && g === 1 && newDay ? plant(p) : p?.f,
    h: g > 1 && newDay ? undefined : p?.h,
  };
}

// Words marked as known before learning (p.known). The learner decides what happens to them:
// once: they are asked one time, review: like other words, never: not at all.
// again: a mistake in the speed round brings the word back for one more check. A mistake in a review ends p.known.
const KNOWN_MODES = ['once', 'review', 'never'];
const CHECK_SIZE = 20; // words in one quick check: about two minutes, more is tiring for a first visit
const KNOWN_A_DAY = 5; // many words are marked in one evening, they must not all come back together
const knownDone = (p, mode) => !!p.known && (mode === 'never' || (mode === 'once' && p.n > 1 && !p.again));
// words: [[id, progress]] of all words. Returns the ids of the known ones to ask today.
function knownToday(words, mode, today) {
  const asked = words.filter(([, p]) => p.last === today && p.n > 1 && (p.known || (p.known === false && !p.row)));
  return words
    .filter(([, p]) => p.known && p.due <= today && !knownDone(p, mode))
    .sort(([, x], [, y]) => !!y.again - !!x.again || x.due - y.due)
    .slice(0, Math.max(0, KNOWN_A_DAY - asked.length))
    .map(([id]) => id);
}

// The next day with reviews, when nothing is left for today: { day, n } or nothing if no word is waiting.
// More known words than KNOWN_A_DAY go on to the day after.
function nextReview(words, mode, today) {
  const list = words
    .filter(([, p]) => !knownDone(p, mode))
    .map(([, p]) => ({ day: Math.max(p.due, today + 1), known: !!p.known }));
  if (!list.length) return;
  const day = Math.min(...list.map((x) => x.day)),
    on = list.filter((x) => x.day === day),
    known = on.filter((x) => x.known).length;
  return { day, n: on.length - known + Math.min(known, KNOWN_A_DAY) };
}

// A difficult word had many mistakes in its lesson, and the first right review takes it off the list,
// or it was forgotten at least twice, and then it needs three right reviews in a row.
const LESSON_MISTAKES = 2;
const isHard = (p) => !!p && (!!p.h || (p.l >= 2 && !(p.row >= 3)));
// Words learned before lesson mistakes were saved with the word (p.h). They are found by the saved answers.
// words: [[id, progress]] not reviewed yet, answers: [{ w, ok, k }], same: ids of the same word in other courses
function hardLessons(words, answers, same = (id) => [id]) {
  const wrong = {};
  for (const x of answers) if (!x.ok && ['meaning', 'build'].includes(x.k)) wrong[x.w] = (wrong[x.w] || 0) + 1;
  return words
    .filter(([, p]) => p.n === 1 && !p.known && p.s < W[2]) // the lesson gave it a short break
    .filter(([id]) => same(id).reduce((sum, x) => sum + (wrong[x] || 0), 0) >= LESSON_MISTAKES)
    .map(([id]) => id);
}

// How well words stay in memory: answers in reviews to words that were not seen for three weeks or longer.
// answers: [{ t, w, ok, k }], same: gives one id to a word that is in several courses, since: only answers after this time.
const LONG_BREAK = 21;
const LONG_NEEDS = 10; // with fewer answers the number would jump too much
const REVIEW_KINDS = ['listen', 'type', 'flip'];
function longMemory(answers, same = (id) => id, since = 0) {
  const last = new Map();
  let n = 0,
    ok = 0;
  for (const x of [...answers].sort((a, b) => a.t - b.t)) {
    const id = same(x.w),
      before = last.get(id);
    last.set(id, x.t);
    // Half a day less, because nobody studies at the same minute
    if (before === undefined || x.t - before < (LONG_BREAK - 0.5) * 864e5) continue;
    if (x.t < since || !REVIEW_KINDS.includes(x.k)) continue;
    n++;
    ok += x.ok ? 1 : 0;
  }
  return { n, ok };
}

// One day of the history made of two: the numbers are added up. c, h: signs of a study day, sb: the best score
function addDays(a = {}, b = {}) {
  const sum = { ...a };
  for (const k in b) sum[k] = 'ch'.includes(k) ? 1 : k === 'sb' ? Math.max(sum[k] || 0, b[k]) : (sum[k] || 0) + b[k];
  return sum;
}

// Study days in a row until today. A day that is not over yet doesn't end the streak.
function streak(log, today, counted) {
  let day = counted(log[today]) ? today : today - 1,
    n = 0;
  for (; counted(log[day]); day--) n++;
  return n;
}

// Is the number of new words a day right? Returns { plan, why, rate } or nothing if it is fine or too early to say.
// log: { day: { n: new, r: reviewed, ok } }, waiting: words waiting for review now
function planAdvice({ plan, log, today, waiting }) {
  const days = Array.from({ length: 14 }, (_, i) => log[today - i]).filter((x) => x && x.n + x.r > 0),
    r = days.reduce((sum, x) => sum + x.r, 0),
    ok = days.reduce((sum, x) => sum + x.ok, 0),
    rate = Math.round((ok / r) * 100);
  if (!plan || days.length < 7 || r < 60) return;
  const late = waiting > Math.max(40, plan * 8);
  if (rate < 75 || late) {
    const less = Math.max(2, plan - Math.max(2, Math.round(plan * 0.3)));
    return less < plan ? { plan: less, why: rate < 75 ? 'forget' : 'late', rate } : undefined;
  }
  const full = days.filter((x) => x.n >= plan).length;
  if (rate >= 90 && full >= 7 && waiting <= plan * 4 && plan < 20)
    return { plan: Math.min(20, plan + Math.max(2, Math.round(plan * 0.25))), why: 'easy', rate };
}
