// Checks what the learner typed. Pure functions, covered by tests/run.js.

// Ignores capitals, extra spaces and anything that is not a letter before or after the answer: ' "Finger". ' -> 'finger'
const cleanTyped = (s) =>
  s
    .toLowerCase()
    .normalize('NFD') // café -> cafe
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[^a-z]+|[^a-z]+$/g, '');

const hasLetters = (s) => /\p{L}/u.test(s);

const normalize = (s) =>
  cleanTyped(
    cleanTyped(s)
      .replace(/[^a-z' -]/g, '')
      .replace(/^(to|a|an|the) /, ''),
  );

// The word as it appears in the example: "I [woke up] early" -> "woke up"
// Words from a learner's own list may have no example.
const formInExample = (card) => card.example.match(/\[(.+?)\]/)?.[1] || card.word;

function letterDistance(a, b) {
  const row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] !== b[j - 1]));
      diagonal = above;
    }
  }
  return row[b.length];
}

// Returns 'right', 'almost' (one letter off), 'synonym' or 'wrong'
function checkAnswer(typed, card, synonyms = []) {
  const answer = normalize(typed);
  const accepted = [card.word, formInExample(card), ...(card.alsoAccept || [])].map(normalize);
  if (!answer) return 'wrong';
  if (accepted.includes(answer)) return 'right';
  const word = normalize(card.word);
  if (synonyms.some((group) => group.includes(word) && group.includes(answer))) return 'synonym';
  if (answer.length > 3 && accepted.some((a) => letterDistance(a, answer) === 1)) return 'almost';
  return 'wrong';
}

const usedInText = (text, card) =>
  [card.word, formInExample(card)].some((w) => new RegExp('\\b' + w.replace(/[^a-z -]/gi, '') + '\\b', 'i').test(text));
