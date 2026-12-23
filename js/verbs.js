// Irregular verbs: their forms, the practice, and the -ed spelling rules. The verbs are in data/verbs.csv.
// Pure functions, covered by tests/run.js. The pages are in js/app.js, «verbs».

const VERB_ROUND = 10;
// Days until a verb comes back, by the number of right answers in a row
const VERB_DAYS = [1, 2, 4, 8, 16, 30];
// After so many right answers the form is written, not chosen
const VERB_WRITE = 2;

const formOf = (v, form) => (form ? v.participle : v.past);
const showForm = (form) => form.replace('|', ' / ');
// «read» is written the same in all three forms, but the last two sound like «red»
const sayForms = (v) =>
  [v.verb, v.past, v.participle].map((x, i) => (v.verb === 'read' && i ? 'red' : x.replace(/[|/]/g, ', '))).join(', ');

// The irregular verb of a card. A phrasal verb has the forms of its first word: come back -> come.
function verbOf(card, verbs) {
  if (!['v', 'phr'].includes(card.pos)) return;
  const word = card.word.toLowerCase().replace(/^to /, '');
  return verbs.find((v) => (v.card ? word === v.card.replace(/-v$/, '') : v.verb === word.split(' ')[0]));
}

function verbPattern({ verb, past, participle }) {
  if (past === participle) return past === verb ? 'same' : 'two';
  return participle === verb ? 'back' : 'three';
}

// A wrong form that learners often write: go -> goed, cut -> cutted
function regularForm(verb) {
  if (verb.endsWith('e')) return verb + 'd';
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0, -1) + 'ied';
  return verb + (/(^|[^aeiou])[aeiou][^aeiouwxy]$/.test(verb) ? verb.at(-1) : '') + 'ed';
}

function ingForm(verb) {
  if (verb.endsWith('ie')) return verb.slice(0, -2) + 'ying';
  if (/[^eo]e$/.test(verb) && verb !== 'be') return verb.slice(0, -1) + 'ing';
  return (/[ey]$/.test(verb) ? verb : regularForm(verb).slice(0, -2)) + 'ing';
}

// The question about one verb. form: 0 is the past, 1 the form after «have»
function verbQuestion(v, right, rand = Math.random) {
  const form = right % 2,
    [example, translation] = v.examples[form],
    answer = example.match(/\[(.+?)\]/)[1],
    accepted = [answer, ...(v.verb === 'be' ? [] : formOf(v, form).split('|'))],
    others = [v.past, v.participle, v.verb, regularForm(v.verb), ingForm(v.verb)]
      .flatMap((x) => x.split(/\||\/| /))
      .filter((x) => x && !accepted.includes(x));
  return {
    verb: v.verb,
    form,
    example,
    translation,
    answer,
    accepted,
    write: right >= VERB_WRITE,
    options: shuffled([answer, ...new Set(others)].slice(0, 4), rand),
  };
}

// Which verbs come now: first the ones whose day has come, then new ones, then the ones that wait the longest.
// state: { verb: { s: right answers in a row, d: the day it comes back } }, known: verbs the learner has started as words
function verbRound(verbs, state, today, known = () => false, size = VERB_ROUND) {
  const byDay = (a, b) => state[a.verb].d - state[b.verb].d,
    seen = verbs.filter((v) => state[v.verb]),
    fresh = verbs.filter((v) => !state[v.verb]);
  return [
    ...seen.filter((v) => state[v.verb].d <= today).sort(byDay),
    ...fresh.filter(known),
    ...fresh.filter((v) => !known(v)),
    ...seen.filter((v) => state[v.verb].d > today).sort(byDay),
  ].slice(0, size);
}

function verbStep(old, ok, today) {
  const s = ok ? (old?.s || 0) + 1 : Math.max(0, Math.min(old?.s || 0, VERB_WRITE + 1) - 2);
  return { s, d: today + (ok ? VERB_DAYS[Math.min(s, VERB_DAYS.length) - 1] : 1) };
}

// [title, explanation, examples]
const ED_RULES = {
  en: [
    ['Most verbs: add -ed', '', 'work – worked, play – played, help – helped'],
    ['The verb ends in -e: add only -d', '', 'live – lived, like – liked, decide – decided'],
    [
      'A consonant and -y: change y to -ied',
      'After a vowel nothing changes: play – played, enjoy – enjoyed.',
      'study – studied, try – tried, carry – carried',
    ],
    [
      'One vowel and one consonant at the end: double the last letter',
      'Only if the last part of the word is stressed: open – opened, visit – visited. The letters w, x and y are never doubled: fix – fixed.',
      'stop – stopped, plan – planned, prefer – preferred',
    ],
  ],
  ru: [
    ['Большинство глаголов: добавьте -ed', '', 'work – worked, play – played, help – helped'],
    ['Глагол заканчивается на -e: добавьте только -d', '', 'live – lived, like – liked, decide – decided'],
    [
      'Согласная и -y: вместо y пишите -ied',
      'После гласной ничего не меняется: play – played, enjoy – enjoyed.',
      'study – studied, try – tried, carry – carried',
    ],
    [
      'В конце одна гласная и одна согласная: последняя буква удваивается',
      'Только если ударение на последнем слоге: open – opened, visit – visited. Буквы w, x и y не удваиваются никогда: fix – fixed.',
      'stop – stopped, plan – planned, prefer – preferred',
    ],
  ],
};
