// Everything the learner's progress needs: localStorage keys and saving.
// Progress is linked to a word's permanent `id` from data/words.csv, never to its text or position.

const STORE = 'words_';
// p: progress per word id, log: totals per day, used: day a word was first used in the diary,
// recent: last answers, diary: diary entries, opt: settings,
// checked: sets already quick-checked, miles: milestones reached, drills: results of sound practice,
// begun: new words whose lesson isn't finished: { k: finished steps, m: mistakes }
const KEYS = ['p', 'log', 'used', 'recent', 'diary', 'opt', 'checked', 'miles', 'drills', 'begun'];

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
