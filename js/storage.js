// Everything the learner's progress needs: localStorage keys, saving, and upgrades of old data.
// Progress is linked to a word's permanent `id` from data/words.csv, never to its text or position.

const STORE = 'words_';
// p: progress per word id, log: totals per day, used: day a word was first used by the learner,
// recent: last answers, tests: weekly tests, sents: own sentences, opt: settings,
// checked: sets already quick-checked, miles: milestones reached, sounds: finished pronunciation lessons
const KEYS = ['p', 'log', 'used', 'recent', 'tests', 'sents', 'opt', 'checked', 'miles', 'sounds'];

function load(key, fallback) {
  try {
    return JSON.parse(localStorage[STORE + key]) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage[STORE + key] = JSON.stringify(value);
    return true;
  } catch {
    return false;
  }
}

// Before 22 Dec 2026 sets were saved by number. The order of this list must never change.
const OLD_SET_NUMBERS = [
  'daily-life',
  'thoughts',
  'home',
  'food',
  'city',
  'people',
  'health',
  'main-verbs',
  'time',
  'descriptions',
  'study',
  'work',
  'nature',
  'feelings',
  'useful-verbs',
  'technology',
  'culture',
  'society',
  'phrasal-verbs',
  'concepts',
];

// Safe to run any number of times, also on a restored backup.
function upgradeOldData() {
  const checked = load('checked', {});
  const fresh = {};
  for (const key in checked) fresh[OLD_SET_NUMBERS[key] ?? key] = checked[key];
  if (Object.keys(checked).some((key) => key in OLD_SET_NUMBERS)) save('checked', fresh);
  const opt = load('opt', {});
  if (typeof opt.first === 'number') save('opt', { ...opt, first: OLD_SET_NUMBERS[opt.first] });
}
