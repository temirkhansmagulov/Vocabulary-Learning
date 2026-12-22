// When to show a word again: the FSRS-5 memory model with its published default weights.
// step(progress, grade, day, seed) returns new progress. Grades: 1 missed, 2 hard, 3 good, 4 easy.
// s: days until recall falls to 90%, d: difficulty 1-10, last/due: day numbers, n: reviews, l: times forgotten,
// row: right answers in a row on different days. Forgetting or remembering twice in one day counts once.
const W = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605,
  2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];
const cl = (x, a, b) => Math.min(b, Math.max(a, x)),
  R = (t, s) => Math.pow(1 + ((19 / 81) * t) / s, -0.5),
  D0 = (g) => cl(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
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
  };
}

// A difficult word was forgotten at least twice. Three right revisions in a row take it off the list.
const isHard = (p) => !!p && p.l >= 2 && !(p.row >= 3);
