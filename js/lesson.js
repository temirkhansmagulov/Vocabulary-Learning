// How a new word is taught: the order of the steps, which word comes next and the answer options.
// Pure functions, covered by tests/run.js. The screens are in js/app.js, «new words».

// A word goes through these steps in this order. The number of finished steps is saved for each word.
// Listening and writing come in the reviews, see reviewKind.
const LESSON_STEPS = ['meet', 'meaning', 'build'];
// Difficult words get harder tasks
const HARD_STEPS = ['meet', 'hear', 'type'];
// How a word is asked in a review. n: how many times it was reviewed, 1 after the lesson.
// First listening and choosing the meaning, then writing, with a card to recall every third time.
const reviewKind = (n, canHear = true) => (n === 1 ? (canHear ? 'listen' : 'type') : n % 3 === 0 ? 'flip' : 'type');
const HARD_SIZE = 6;
const GROUP_SIZE = 3;
// After so many mistakes in one lesson a word is put aside: more tries don't help today, a night of sleep does.
// So a lesson always ends. The word is taught again from its card on another day.
const ENOUGH = 3;

// The speed round needs some started words. With the timer it goes on until the lives or the words are gone, and the time for a word
// gets shorter: half a second less after every «step» right answers. Without the timer it has a fixed number of words.
const SPEED = { seconds: 5, fastest: 3, step: 15, lives: 3, words: 30, needs: 20 };
const speedTime = (ok) => Math.max(SPEED.fastest, SPEED.seconds - Math.floor(ok / SPEED.step) / 2);

const shuffled = (list, rand = Math.random) =>
  list
    .map((x) => [rand(), x])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);

// New words are met in small groups: 7 words -> 3, 2 and 2, so nobody is left alone if it can be avoided
function groupWords(ids, size = GROUP_SIZE) {
  const count = Math.ceil(ids.length / size),
    groups = [];
  for (let i = 0, from = 0; i < count; i++) {
    const n = Math.ceil((ids.length - from) / (count - i));
    groups.push(ids.slice(from, from + n));
    from += n;
  }
  return groups;
}

// The next word to practise. Never the same word twice in a row while there are others,
// a missed word waits for two other questions if it can, and words that are behind come first.
function nextWord(ids, stepOf, asked, missed, rand = Math.random) {
  const without = (list, skip) => {
    const rest = list.filter((id) => !skip.includes(id));
    return rest.length ? rest : list;
  };
  let list = without(ids, asked.slice(-1));
  if (missed && asked.slice(-2).includes(missed)) list = without(list, [missed]);
  const lowest = Math.min(...list.map(stepOf));
  return shuffled(
    list.filter((id) => stepOf(id) <= lowest + 1),
    rand,
  )[0];
}

// 'испуганный; (be afraid) бояться' -> ['испуганный', 'бояться']
const meanings = (card) =>
  card.russian
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\([^)]*\)/g, '')
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);

// Two cards that could both be the right answer must never be in one question
function tooClose(a, b, synonyms = []) {
  const [x, y] = [a.word.toLowerCase(), b.word.toLowerCase()];
  return (
    x === y || meanings(a).some((m) => meanings(b).includes(m)) || synonyms.some((g) => g.includes(x) && g.includes(y))
  );
}

const sameSound = (a, b) => !!a.ipa && a.ipa === b.ipa;

// The right card and three others in random order. score: how good a card is as a wrong option
function withWrong(card, words, synonyms, score, rand) {
  const wrong = [];
  // the best ones come first, so only a few of them have to be compared
  const list = words.map((x) => [score(x) + rand(), x]).sort((a, b) => b[0] - a[0]);
  for (const [, x] of list) {
    if (wrong.length === 3) break;
    if (!tooClose(card, x, synonyms) && !wrong.some((w) => tooClose(w, x) || sameSound(w, x))) wrong.push(x);
  }
  return shuffled([card, ...wrong], rand).map((x) => x.id);
}

// Wrong meanings: the same part of speech, and words the learner has met, so a new word isn't obvious
const meaningOptions = (card, words, met, synonyms = [], rand = Math.random) =>
  withWrong(card, words, synonyms, (x) => (x.pos === card.pos) * 2 + met(x) * 0.5 + (x.set === card.set) * 0.3, rand);

// Wrong words that look or sound a little like the right one. Words that sound the same are left out.
function wordOptions(card, words, synonyms = [], rand = Math.random) {
  const letters = [...new Set(card.word)];
  const like = (x) =>
    (letters.filter((l) => x.word.includes(l)).length / Math.max(letters.length, new Set(x.word).size)) * 3 +
    (x.word[0] === card.word[0]) -
    Math.abs(x.word.length - card.word.length) * 0.3;
  return withWrong(
    card,
    words.filter((x) => !sameSound(x, card)),
    synonyms,
    like,
    rand,
  );
}

const isLetter = (x) => /\p{L}/u.test(x);

// Letters to tap. Short words get two extra ones, or there would be nothing to think about.
function letterTiles(word, rand = Math.random) {
  const letters = [...word].filter(isLetter),
    extra =
      letters.length > 5
        ? []
        : shuffled(
            [...'aeiourstnlmdp'].filter((x) => !word.includes(x)),
            rand,
          ).slice(0, 2);
  let tiles;
  do tiles = shuffled([...letters, ...extra], rand);
  while (tiles.join('').startsWith(letters.join('')) && new Set(tiles).size > 1);
  return tiles;
}

// A long phrase is built from its words: make yourself at home. Two small words are extra.
// In most fonts a capital I and a small l look the same, so in a built word one may stand for the other
const looksLike = (a, b) => a.replace(/I/g, 'l') === b.replace(/I/g, 'l');

const isLong = (word) => word.trim().split(/\s+/).length > 2;
function wordTiles(phrase, rand = Math.random) {
  const words = phrase.trim().split(/\s+/),
    lower = words.map((x) => x.toLowerCase()),
    extra = shuffled(
      ['to', 'of', 'a', 'up', 'in', 'it', 'for', 'on', 'the', 'my', 'be'].filter((x) => !lower.includes(x)),
      rand,
    ).slice(0, 2);
  let tiles;
  do tiles = shuffled([...words, ...extra], rand);
  while (tiles.join(' ').startsWith(words.join(' ')));
  return tiles;
}

// Words of a speed round in random order, in both directions. Every word comes once: when there are no more, the round is over.
const speedPlan = (ids, most = Infinity, rand = Math.random) =>
  shuffled(ids, rand)
    .slice(0, most)
    .map((id) => ({ id, back: rand() < 0.5 }));
