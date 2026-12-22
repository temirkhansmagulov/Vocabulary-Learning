// Everything the learner's progress needs: localStorage keys and saving.
// Progress is linked to a word's permanent `id` from data/words.csv, never to its text or position.

const STORE = 'words_';
// p: progress per word id, log: totals per day, used: day a word was first used by the learner,
// recent: last answers, tests: weekly tests, sents: own sentences, opt: settings,
// checked: sets already quick-checked, miles: milestones reached, drills: results of sound practice,
// begun: new words whose lesson isn't finished: { k: finished steps, m: mistakes }
const KEYS = ['p', 'log', 'used', 'recent', 'tests', 'sents', 'opt', 'checked', 'miles', 'drills', 'begun'];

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
