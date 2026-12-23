// Everything the learner's progress needs: localStorage keys and saving.
// Progress is linked to permanent ids, 'course/word', never to a word's text or position.

const STORE = 'words_';
// p: progress per word id, log: totals per day, used: day a word was first used in the diary,
// recent: last answers, diary: diary entries, opt: settings,
// checked: sets already quick-checked, miles: milestones reached, drills: results of sound practice,
// begun: new words whose lesson isn't finished: { k: finished steps, m: mistakes },
// fixes: corrected questions of sound practice, verbs: practice of irregular verbs, see js/verbs.js,
// apart: pairs of identical words the learner has unlinked, names: names of courses, for progress whose course is gone
const KEYS = [
  'p',
  'log',
  'used',
  'recent',
  'diary',
  'opt',
  'checked',
  'miles',
  'drills',
  'begun',
  'apart',
  'names',
  'fixes',
  'verbs',
];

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
