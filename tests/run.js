// node tests/run.js: quick tests of answer checking, the memory model and backups.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ localStorage: {}, structuredClone });
for (const f of [
  'memory',
  'storage',
  'i18n',
  'answers',
  'help',
  'lesson',
  'icons',
  'report',
  'print',
  'prompts',
  'contact',
  'courses',
  'tables',
  'verbs',
  'example',
])
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx);
const run = (code) => vm.runInContext(code, ctx);
// every script can be read by a browser, or the app would not start
for (const f of fs.readdirSync(path.join(root, 'js')))
  new vm.Script(fs.readFileSync(path.join(root, 'js', f), 'utf8'), { filename: f });
const content = JSON.parse(fs.readFileSync(path.join(root, 'content.json'), 'utf8'));
ctx.content = content;
const check = (typed, id) => {
  ctx.typed = typed;
  ctx.id = id;
  return run('checkAnswer(typed, content.words.find((w) => w.id === id), content.synonyms)');
};

assert.equal(check('Borrow', 'borrow'), 'right');
assert.equal(check('to borrow', 'borrow'), 'right');
for (const typed of [
  'borrow. ',
  ' borrow',
  '"borrow"',
  '- borrow!',
  '  to  borrow ...',
  '“Borrow”,',
  '1) borrow',
  'borrow\u00a0',
])
  assert.equal(check(typed, 'borrow'), 'right', typed);
assert.equal(check(' wake   up. ', 'wake up'), 'right');
assert.equal(check('...', 'borrow'), 'wrong');
assert.equal(run(`cleanTyped('finger. ')`), 'finger');
assert.notEqual(run(`cleanTyped('fingers.')`), 'finger');
assert.equal(check('borow', 'borrow'), 'almost');
assert.equal(check('woke up', 'wake up'), 'right');
assert.equal(check('neighbour', 'neighbor'), 'right');
assert.equal(check('sick', 'ill'), 'synonym');
assert.equal(check('table', 'borrow'), 'wrong');
assert.equal(check('', 'borrow'), 'wrong');
for (const w of content.words) assert.equal(check(w.word, w.id), 'right', w.id);

// a known word comes back later each time, a forgotten one tomorrow
const first = run('step(null, 3, 100, 0.5)');
ctx.first = first;
const second = run('step(first, 3, first.due, 0.5)');
assert(second.due - first.due > first.due - 100);
assert.equal(run('step(first, 1, first.due, 0.5)').due, first.due + 1);

// the plant of a word: grows with the memory, a forgotten word loses two stages at most, and grows again
assert.equal(run('[1, 6.9, 7, 14, 20.9, 21, 300].map((s) => plant({ s })).join()'), '1,1,2,3,3,4,4');
assert.equal(run('plant(step(null, 3, 100, 0.5))'), 1);
assert.equal(run('plant(step({ s: 60, d: 5, last: 40, n: 6, l: 0, row: 6, at: 1 }, 1, 100, 0.5))'), 2);
assert.equal(run('plant(step(step({ s: 60, d: 5, last: 40, n: 6, l: 0, at: 1 }, 1, 100, 0.5), 1, 100, 0.5))'), 2);
assert.equal(run('plant(step(step({ s: 60, d: 5, last: 40, n: 6, l: 0, at: 1 }, 1, 100, 0.5), 1, 101, 0.5))'), 1);
assert.equal(run('GROWTH.length'), 5);
assert(run('[...GROWTH, ...SPROUTING, ...Object.values(STATUS)].every((x) => ICONS[x])'));

// words known before: checked once, always or never, a few a day
ctx.many = Array.from({ length: 12 }, (_, i) => [
  'w' + i,
  { known: true, n: 1, last: 80, due: 100 - i, s: 16, row: 1 },
]);
// The next day with reviews, as the card on Today shows it
const next = (words, mode = 'once') => run(`JSON.stringify(nextReview(${JSON.stringify(words)}, '${mode}', 100))`);
assert.equal(next([]), undefined);
assert.equal(
  next([
    ['a', { due: 103 }],
    ['b', { due: 102 }],
    ['c', { due: 102 }],
  ]),
  '{"day":102,"n":2}',
);
const sixKnown = [1, 2, 3, 4, 5, 6].map((x) => ['k' + x, { due: 99, known: 1, n: 1 }]);
assert.equal(next([...sixKnown, ['a', { due: 101 }]]), '{"day":101,"n":6}'); // five known words and one more
assert.equal(next(sixKnown, 'never'), undefined);
const ask = (mode, day = 100) => run(`knownToday(many, '${mode}', ${day}).join()`);
assert.equal(ask('once'), 'w11,w10,w9,w8,w7');
assert.equal(ask('never'), '');
assert.equal(ask('once', 80), '');
ctx.many[11][1] = run('step(many[11][1], 3, 100, 0.5)'); // remembered
ctx.many[10][1] = { ...run('step(many[10][1], 1, 100, 0.5)'), known: false }; // forgotten: learned like the others
assert.equal(ask('once'), 'w9,w8,w7');
assert.equal(run(`knownDone(many[11][1], 'once')`), true);
assert.equal(run(`knownDone(many[11][1], 'review')`), false);
assert.equal(run(`knownDone(many[10][1], 'never')`), false);
assert(!ask('once', 5000).includes('w11'));
assert(run(`knownDone({ ...many[11][1], again: 1 }, 'once')`) === false);
assert.equal(run('step({ ...many[11][1], again: 1 }, 3, 101, 0.5).again'), undefined);

// a drawing for every step and status
assert.equal(run('[1, 2, 3, 4, 5, 6].map((n) => reviewKind(n)).join()'), 'listen,type,flip,type,type,flip');
assert.equal(run('reviewKind(1, false)'), 'type');
assert.equal(run('Object.keys(STATUS).join()'), run('Object.keys(TEXT.en.stage).join()'));

// new words: groups, the order of questions, answer options and letters
const words = content.words;
ctx.ids = (n) => Array.from({ length: n }, (_, i) => 'w' + i);
for (const [n, sizes] of [
  [0, ''],
  [1, '1'],
  [3, '3'],
  [4, '2,2'],
  [5, '3,2'],
  [6, '3,3'],
  [7, '3,2,2'],
])
  assert.equal(run(`groupWords(ids(${n})).map((g) => g.length).join()`), sizes, `${n} words`);
for (let i = 0; i < 200; i++) {
  assert.notEqual(run(`nextWord(['a', 'b', 'c'], () => 1, ['c', 'a'])`), 'a');
  assert.equal(run(`nextWord(['a', 'b', 'c'], () => 1, ['a', 'b'], 'a')`), 'c');
}
assert.equal(run(`nextWord(['a'], () => 1, ['a'], 'a')`), 'a');
// the other ready-made courses: every answer is accepted, and the options have one right answer
for (const c of content.courses) {
  ctx.words = c.words;
  ctx.syn = content.synonyms;
  for (const w of c.words) {
    ctx.w = w;
    const right = run('checkAnswer');
    assert.equal(right(w.word, w, content.synonyms), 'right', w.id);
    assert.equal(right(run('formInExample(w)'), w, content.synonyms), 'right', w.id);
    assert(run(`isId(${JSON.stringify(w.id)})`), w.id);
    const list = run('meaningOptions(w, words, () => false, syn)').map((id) => c.words.find((x) => x.id === id));
    assert.equal(new Set(list.map((x) => x.russian)).size, 4, w.id);
    for (const x of list) {
      ctx.x = x;
      if (x !== w) assert(!run('tooClose(w, x, syn)'), `${w.id} and ${x.id} are both right`);
    }
  }
}
for (const w of content.words) assert(run(`isId(${JSON.stringify(w.id)})`), w.id);
ctx.words = words;
ctx.syn = content.synonyms;
for (const w of words) {
  ctx.w = w;
  for (const kind of ['meaningOptions(w, words, () => false, syn)', 'wordOptions(w, words, syn)']) {
    const list = run(kind).map((id) => words.find((x) => x.id === id));
    assert.equal(new Set(list.map((x) => (kind[0] === 'm' ? x.russian : x.word))).size, 4, `${w.id}: ${kind}`);
    assert.equal(list.filter((x) => x.id === w.id).length, 1);
    for (const x of list) {
      ctx.x = x;
      if (x !== w) assert(!run('tooClose(w, x, syn)'), `${w.id} and ${x.id} are both right`);
      if (x !== w && kind[0] === 'w') assert.notEqual(x.ipa, w.ipa);
    }
  }
  const tiles = [...run('letterTiles(w.word)')];
  for (const l of w.word.replace(/[^a-z]/gi, '')) {
    assert(tiles.includes(l), `${w.id}: no letter ${l}`);
    tiles.splice(tiles.indexOf(l), 1);
  }
  assert(tiles.length <= 2);
}

// every text the pages ask for exists, and none is written twice
for (const block of fs.readFileSync(path.join(root, 'js', 'i18n.js'), 'utf8').split(/^  (?=\w+: \{$)/m)) {
  const keys = [...block.matchAll(/^    (\w+):/gm)].map((m) => m[1]);
  assert.equal(keys.filter((k, i) => keys.indexOf(k) !== i).join(), '', 'js/i18n.js: written twice');
}
const pages = ['app', 'report'].map((f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')).join('');
// The order of learning has every word once, and a lesson has words from different topics
for (const c of [content, ...content.courses]) {
  const by = new Map(c.words.map((w) => [w.id, w]));
  assert.equal(new Set(c.order).size, c.order.length);
  assert(c.order.length > c.words.length * 0.9 && c.order.every((id) => by.has(id)), 'run scripts/order.py');
  for (const { id } of c.levels) {
    const first = c.order.map((x) => by.get(x)).filter((w) => w.level === id);
    for (let i = 0; i < Math.min(40, first.length / 2); i += 5)
      assert(new Set(first.slice(i, i + 5).map((w) => w.set)).size >= 4);
  }
}

assert(run("looksLike('ldIike', 'Idlike')") && !run("looksLike('Idilke', 'Idlike')"));

// two buttons with one name: the second would quietly replace the first
{
  const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8'),
    from = app.indexOf('  const act = {'),
    names = [...app.slice(from, app.indexOf('\n  };\n', from)).matchAll(/^    (?:async )?(\w+)(?=\(|:|,)/gm)].map(
      (m) => m[1],
    );
  assert(names.length > 50);
  assert.equal(names.filter((k, i) => names.indexOf(k) !== i).join(), '', 'js/app.js: two actions with one name');
}
{
  const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8'),
    names = [...app.matchAll(/^  (?:async )?function (\w+)/gm)].map((m) => m[1]);
  assert(names.length > 100);
  assert.equal(names.filter((k, i) => names.indexOf(k) !== i).join(), '', 'js/app.js: two functions with one name');
}
const texts = run('Object.keys(TEXT.en)');
for (const [, key] of pages.matchAll(/\b(?:tr|lab)\('(\w+)'/g))
  assert(texts.includes(key), `js/i18n.js: no text "${key}"`);

// forgetting twice in one day counts once, and three right days in a row end a difficult word
ctx.p = null;
const go = (grade, day) => (ctx.p = run(`step(p, ${grade}, ${day}, 0.5)`));
go(3, 1);
go(1, 5);
go(1, 5);
assert.equal(ctx.p.l, 1);
assert(!run('isHard(p)'));
go(3, 5);
go(1, 6);
assert(run('isHard(p)'));
go(3, 7);
go(3, 7);
go(3, 9);
assert(run('isHard(p)'));
go(3, 12);
assert(!run('isHard(p)'));

assert.equal(
  run('JSON.stringify(addDays({ n: 3, r: 1, ok: 1 }, { n: 2, r: 0, ok: 0, h: 1 }))'),
  '{"n":5,"r":1,"ok":1,"h":1}',
);

assert.equal(run('addDays({ sb: 24, gs: 1 }, { sb: 9, gs: 2 }).sb'), 24);

ctx.days = { 7: 1, 9: 1, 10: 1, 11: 1 };
assert.equal(run('[streak(days, 11, Boolean), streak(days, 12, Boolean), streak(days, 13, Boolean)].join()'), '3,3,0');

// example data: plausible, and the same rules as in the app
ctx.sample = run(
  `exampleProgress({ words: Array.from({ length: 1500 }, (_, i) => ({ id: 'w' + i, example: 'A [word].' })), today: 20000, timeOf: (d) => d * 864e5 })`,
);
{
  const { p, log, answers, begun } = ctx.sample,
    all = Object.values(p);
  assert(Object.keys(log).length > 120 && !log[20000]);
  assert(all.length > 500 && all.length <= 1050);
  assert(all.every((x) => x.s > 0 && x.due > x.last && x.last < 20000));
  assert(all.some((x) => x.due <= 20000) && all.some((x) => run('isHard').call(null, x)));
  assert(Object.keys(begun).every((id) => !p[id]));
  assert(answers.every((x, i) => !i || x.t > answers[i - 1].t));
}

// mistakes in a lesson make a word difficult until the first right review on another day
ctx.p = { ...run('step(null, 2, 1, 0.5)'), h: 1 };
assert(run('isHard(p)'));
go(3, 1);
assert(run('isHard(p)'));
go(1, 2);
assert(run('isHard(p)'));
go(3, 3);
assert(!run('isHard(p)'));
const lessonWord = { n: 1, s: 1.18 };
ctx.lessonWords = [
  ['a/x', lessonWord],
  ['b/x', lessonWord],
  ['a/y', lessonWord],
  ['a/z', { n: 2, s: 1.18 }],
  ['a/k', { ...lessonWord, known: 1 }],
];
ctx.lessonAnswers = ['a/x', 'a/x', 'a/z', 'a/z', 'a/k', 'a/k', 'a/y'].map((w) => ({ w, ok: 0, k: 'build' }));
ctx.lessonAnswers.push({ w: 'a/y', ok: 0, k: 'speed-word' }, { w: 'a/y', ok: 1, k: 'meaning' });
ctx.twins = (id) => (/x/.test(id) ? ['a/x', 'b/x'] : [id]);
assert.equal(run('hardLessons(lessonWords, lessonAnswers, twins).join()'), 'a/x,b/x');

// a speed round: every word once, without the timer 30 words at most
for (const [n, most, size] of [
  [20, 30, 20],
  [300, 30, 30],
  [300, Infinity, 300],
]) {
  const plan = run(`speedPlan(ids(${n}), ${most})`);
  assert.equal(plan.length, size);
  assert.equal(new Set(plan.map((x) => x.id)).size, size);
}

// less and less time for a word, but never under three seconds
assert.equal(run('[0, 14, 15, 30, 45, 60, 500].map(speedTime).join()'), '5,5,4.5,4,3.5,3,3');

// irregular verbs: every question has one right answer among the options, and practice gets harder
ctx.verbs = content.verbs;
ctx.words = content.words;
for (const v of content.verbs) {
  ctx.v = v;
  for (const right of [0, 1, 2, 3]) {
    const q = run(`verbQuestion(v, ${right})`);
    assert(q.options.length >= 3 && new Set(q.options).size === q.options.length, `${v.verb}: ${q.options}`);
    assert.equal(q.options.filter((x) => q.accepted.includes(x)).length, 1, `${v.verb}: ${q.options}`);
    assert.equal(q.write, right > 1);
    assert.equal(run('checkAnswer')(q.answer, { word: q.answer, example: '' }), 'right');
  }
}
assert.equal(
  run("['go', 'cut', 'eat', 'write', 'fly', 'read', 'begin'].map(regularForm).join()"),
  'goed,cutted,eated,writed,flied,readed,beginned',
);
assert.equal(
  run("['go', 'cut', 'eat', 'write', 'fly', 'be', 'see'].map(ingForm).join()"),
  'going,cutting,eating,writing,flying,being,seeing',
);
const formsFor = (id) => run(`verbOf(words.find((x) => x.id === '${id}'), verbs)?.past`);
assert.deepEqual(['come back', 'lie', 'lie down', 'wake up', 'light', 'light-v'].map(formsFor), [
  'came',
  undefined,
  'lay',
  'woke',
  undefined,
  'lit',
]);
ctx.state = { be: { s: 1, d: 5 }, have: { s: 1, d: 99 } };
assert.equal(
  run("verbRound(verbs, state, 10, (v) => v.verb === 'quit', 4).map((v) => v.verb).join()"),
  'be,quit,do,go',
);
assert.deepEqual({ ...run('verbStep(undefined, true, 10)') }, { s: 1, d: 11 });
assert.deepEqual({ ...run('verbStep({ s: 7 }, true, 10)') }, { s: 8, d: 40 });
assert.deepEqual({ ...run('verbStep({ s: 5 }, false, 10)') }, { s: 1, d: 11 });
assert.equal(run('ED_RULES.ru.length'), run('ED_RULES.en.length'));

// long phrases are built from words, with two extra ones
const phrase = [...run("wordTiles('make yourself at home')")];
assert.equal(phrase.length, 6);
for (const w of ['make', 'yourself', 'at', 'home']) assert(phrase.includes(w));

// long-term memory: only reviews after three weeks without the word count
const D = 864e5;
ctx.answers = [
  { t: 0, w: 'a', k: 'build', ok: 1 },
  { t: 5 * D, w: 'a', k: 'type', ok: 1 },
  { t: 30 * D, w: 'a', k: 'type', ok: 1 }, // counts
  { t: 60 * D, w: 'copy', k: 'flip', ok: 0 }, // the same word in another course, counts
  { t: 60 * D + 60000, w: 'a', k: 'flip', ok: 1 },
  { t: 90 * D, w: 'a', k: 'speed-word', ok: 1 },
  { t: 100 * D, w: 'b', k: 'type', ok: 1 },
];
assert.deepEqual({ ...run("longMemory(answers, (id) => (id === 'copy' ? 'a' : id))") }, { n: 2, ok: 1 });
assert.deepEqual({ ...run(`longMemory(answers, (id) => (id === 'copy' ? 'a' : id), ${40 * D})`) }, { n: 1, ok: 0 });

// advice about the plan
const advice = (days, day, plan = 6, waiting = 0) => {
  ctx.x = {
    plan,
    today: 100,
    waiting,
    log: Object.fromEntries(Array.from({ length: days }, (_, i) => [100 - i, day])),
  };
  const a = run('planAdvice(x)');
  return a && a.why + a.plan;
};
assert.equal(advice(10, { n: 6, r: 20, ok: 19 }), 'easy8');
assert.equal(advice(10, { n: 2, r: 20, ok: 19 }), undefined); // the plan is not even full
assert.equal(advice(10, { n: 6, r: 20, ok: 17 }), undefined);
assert.equal(advice(10, { n: 6, r: 20, ok: 13 }), 'forget4');
assert.equal(advice(10, { n: 6, r: 20, ok: 19 }, 6, 60), 'late4');
assert.equal(advice(5, { n: 6, r: 20, ok: 19 }), undefined); // too early
assert.equal(advice(10, { n: 2, r: 20, ok: 10 }, 2), undefined); // can't be less
assert.equal(advice(10, { n: 20, r: 90, ok: 89 }, 20), undefined);

// diary pages in the report: every line fits, no word is lost, no page is empty
ctx.entries = [
  { date: 'today', text: 'one two three '.repeat(300) + '\n\nnew paragraph' },
  { date: 'before', text: 'x'.repeat(400) },
];
const diaryPages = run('diaryLines(entries, (s) => s.length * 10)');
for (const page of diaryPages) {
  assert(page.length <= run('DIARY_ROWS') && page.some((r) => r.line || r.date));
  for (const r of page) assert((r.line || '').length * 10 <= 1080);
}
const lines = diaryPages.flat().map((r) => r.line || '');
assert.equal(lines.join(' ').match(/one|two|three/g).length, 900);
assert.equal(lines.join('').replace(/[^x]/g, '').length, 400);

// ideas for the diary: both languages, no repeats soon, the next kind is a different one
const ideasNow = run('PROMPTS');
assert(ideasNow.length > 80);
assert.equal(new Set(ideasNow.map((p) => p.en)).size, ideasNow.length);
for (const p of ideasNow) assert(p.en && /[а-я]/i.test(p.ru) && run('PROMPT_ICONS')[p.k], p.en);
ctx.seenIdeas = [];
for (let i = 0; i < 300; i++) {
  const p = run("choosePrompt(['day', 'list', 'words'], seenIdeas)");
  assert.notEqual(p.k, ctx.seenIdeas.at(-1)?.replace(/\d+$/, ''));
  ctx.seenIdeas.push(p.id);
}
assert.notEqual(run("choosePrompt(['words'], ['words1'])").id, 'words1');
assert(
  run("diaryLines([{ date: 'd', text: 'note', task: 'the task' }], (s) => s.length)")[0].some(
    (r) => r.task && r.line === 'the task',
  ),
);

// messages to the author: a card with all its texts, no brackets, and a link that Telegram understands
ctx.aCard = content.words.find((w) => w.example && w.definition);
const mistake = run("mistakeText(aCard, 'Course', TEXT.ru.contact, 'abc')");
for (const x of [ctx.aCard.word, ctx.aCard.russian, ctx.aCard.exampleRu, 'версия abc']) assert(mistake.includes(x), x);
assert(!/[\[\]]|undefined/.test(mistake) && mistake.endsWith('Что не так: '));
assert(!/undefined/.test(run("mistakeText({ word: 'a', russian: 'б' }, 'C', TEXT.en.contact, '1')")));
const sent = new URL(run("contactLink('a & b #1\\nя')"));
assert.equal(sent.host + sent.searchParams.get('text'), 't.me' + 'a & b #1\nя');
assert.equal(
  run("deviceName('Mozilla/5.0 (Linux; Android 13; X) AppleWebKit/537.36 Chrome/120.0 Mobile')"),
  'Linux; Android 13; X, Chrome 120',
);

// lists of words for paper: nothing leaves the page or overlaps, every word is there, no heading is alone at the bottom
ctx.listed = content.words
  .slice(0, 400)
  .map((w, i) => ({ ...w, group: 'Topic ' + Math.floor(i / 7) }))
  .concat({ word: 'x'.repeat(200), ipa: '', russian: 'я '.repeat(300) });
for (const o of ['{}', '{ examples: true }', '{ blank: true }', '{ examples: true, blank: true }']) {
  const sheets = run(`wordListPages(listed, ${o}, (s, size) => s.length * size * 0.55)`);
  assert.equal(sheets.flat().filter((r) => r.n).length, 401);
  for (const page of sheets) {
    assert(page.length && !page.at(-1).group, o);
    for (const side of [0, 1]) {
      const column = page.filter((r) => r.side === side);
      assert(column.length || (side && page === sheets.at(-1)), o);
      column.forEach((r, i) => assert(!i || r.y >= column[i - 1].y + column[i - 1].height));
      if (column.length) assert(!column.at(-1).group, o);
      if (column.length > 1) assert(column.at(-1).y + column.at(-1).height <= run('LIST_BOTTOM'));
    }
  }
}
assert.equal(run(`wrapText('a bb ccc', 4, (s) => s.length).join('|')`), 'a bb|ccc');

// every interface language has every text, topic name and sound tip
const base = run('Object.keys(TEXT.en).join()');
for (const l of run('Object.keys(LANGUAGES)')) {
  ctx.l = l;
  assert.equal(run('Object.keys(TEXT[l]).join()'), base, `js/i18n.js: texts differ in ${l}`);
  const helpIds = (x) => run(`JSON.stringify(HELP.${x}.map(([, list]) => list.map(([id, , , go]) => [id, go])))`);
  assert.equal(helpIds(l), helpIds('en'), `js/help.js: ${l}`);
  for (const c of content.courses) {
    assert(c.name[l], `course ${c.id} has no name in ${l}`);
    for (const v of c.levels) assert(v.text[l], `${c.id}: ${v.id} has no text in ${l}`);
    for (const x of c.sets) assert(x.name[l], `${c.id}: ${x.id} has no name in ${l}`);
  }
  for (const v of content.levels) assert(v.text[l], `levels.json: ${v.id} has no text in ${l}`);
  for (const s of content.sets) assert(s.name[l], `sets.json: ${s.id} has no name in ${l}`);
  const { chart, pages } = content.sounds;
  for (const g of chart) {
    assert(g.name[l], `sounds.json: ${g.id} has no name in ${l}`);
    for (const s of g.sounds) assert(s.tip[l], `sounds.json: ${s.id} has no tip in ${l}`);
  }
  for (const p of pages) {
    assert(p.name[l] && p.text[l], `sounds.json: page ${p.id} has no name or text in ${l}`);
    for (const x of p.rules) {
      assert(x.title[l] && x.tip[l], `sounds.json: ${x.id} has no title or tip in ${l}`);
      for (const r of x.rules) assert(!r.name || r.name[l], `sounds.json: ${x.id} has a rule without a name in ${l}`);
    }
  }
}

// lists of words: separators, headers, order of columns, mistakes
const table = (text) => {
  ctx.text = text;
  return run('tableToWords(parseTable(text))');
};
const pairs = (text) =>
  table(text)
    .words.map((w) => w.word + '=' + w.russian)
    .join('|');
assert.equal(
  pairs('apple – яблоко\nto give up - бросать\nbig — большой, крупный'),
  'apple=яблоко|to give up=бросать|big=большой, крупный',
);
assert.equal(pairs('яблоко\tapple\nгруша\tpear'), 'apple=яблоко|pear=груша');
assert.equal(pairs('apple,яблоко\n"red, green",цвета'), 'apple=яблоко|red, green=цвета');
assert.equal(pairs('Topic;Word;Перевод\nFood;apple;"яблоко; плод"'), 'apple=яблоко; плод');
assert.equal(table('word;translation;example\nborrow;брать;Can I borrow it?').words[0].example, 'Can I [borrow] it?');
const mixedList = table('apple;яблоко\n;груша\nслово;x\nplum;\nApple;яблоко\npear;груша');
assert.equal(mixedList.words.length, 2);
assert.equal(mixedList.repeats, 1);
assert.equal(mixedList.problems.map((x) => x.line + x.problem).join(), '2noWord,3notEnglish,4noTranslation');

// courses: nothing dangerous gets in from a file, ids stay unique
ctx.raw = {
  id: '"><b>',
  name: 'Test',
  levels: [{ id: '<b>L1' }],
  sets: [{ id: 'a', name: 'A', icon: '<img>' }],
  words: [
    { id: 'x', set: 'a', level: '<b>L1', word: 'run', pos: 'verb', russian: 'бежать', picture: '<i>🏃' },
    { id: 'x', set: "b'", word: 'jump', russian: 'прыгать', picture: '🤸' },
    { word: 'нет' },
  ],
};
const cleaned = run('cleanCourse(raw)');
assert.equal(cleaned.problems.length, 1);
assert(
  !/[<>"]/.test(
    cleaned.course.id + cleaned.course.levels[0].id + cleaned.course.sets[0].icon + cleaned.course.words[0].picture,
  ),
);
assert.equal(cleaned.course.words.map((w) => w.id).join(), 'x,x-2');
assert.equal(cleaned.course.words[0].pos, 'v');
assert.throws(() => run('cleanCourse({})'));

// importing again changes words and never their ids; a started word stays in a newer version
ctx.c1 = cleaned.course;
ctx.rows = table('word;translation;topic\nrun;бежать, бегать;New topic\nswim;плавать;A').words;
const again = run('addWords(c1, rows)');
assert.equal([again.added, again.updated, again.same].join(), '1,1,0');
assert.equal(again.course.words.find((w) => w.id === 'x').russian, 'бежать, бегать');
assert.equal(again.course.sets.map((s) => s.name).join(), 'A,,New topic');
assert.equal(run('addWords(c1, rows, false)').updated, 0);
// the original and the learner's changes
ctx.c2 = again.course;
const mask = run('makeMask(c1, c2)');
assert.equal(Object.keys(mask).join(), 'edited,added,newSets');
assert.equal(Object.keys(mask.edited.x).join(), 'russian,set'); // only the changed fields
ctx.mask = mask;
assert.equal(run('JSON.stringify(applyMask(c1, mask).words)'), JSON.stringify(ctx.c2.words));
assert.equal(run('hasChanges(makeMask(c1, applyMask(c1, {})))'), false);
ctx.mine = {
  edited: { x: { russian: 'моё' } },
  deleted: ['x-2'],
  added: [{ id: 'own', set: 'a', word: 'own', russian: 'свой' }],
};
ctx.site = {
  ...ctx.c1,
  words: [
    { ...ctx.c1.words[0], russian: 'новое', note: 'новая заметка' },
    ctx.c1.words[1],
    { id: 'new', set: 'a', word: 'new', russian: 'новый' },
    { id: 'own', set: 'a', word: 'own', russian: 'собственный' },
  ],
};
const newer = (site, started) => {
  ctx.site2 = site;
  return run(
    `(() => { const r = newerBase({ base: c1, mask: mine }, site2, (id) => ${started}); return applyMask(r.base, r.mask); })()`,
  );
};
const updated = newer(ctx.site, 'false').words;
assert.equal(updated.map((w) => w.word).join(), 'run,new,own'); // deleted stays deleted, new arrives
assert.equal(updated[0].russian + '|' + updated[0].note, 'моё|новая заметка'); // by field, mine wins
assert.equal(updated[2].russian, 'свой');
assert.equal(
  newer({ ...ctx.site, words: ctx.site.words.slice(2) }, "id === 'x'")
    .words.map((w) => w.word + w.russian)
    .join(),
  'newновый,ownсвой,runмоё',
);

// a deleted topic comes back with its original name, other right answers can be added and removed
ctx.c3 = {
  ...ctx.c1,
  words: ctx.c1.words.map((w) => ({ ...w, alsoAccept: ['jog'], set: 'new' })),
  sets: [{ id: 'new', name: 'New', icon: '' }],
};
ctx.m3 = run('makeMask(c1, c3)');
const c3 = run('applyMask(c1, m3)');
assert.equal(c3.sets.map((s) => s.name).join(), 'New');
assert.ok(c3.words.every((w) => w.alsoAccept[0] === 'jog'));
assert.equal(run('hasChanges(makeMask(c1, { ...applyMask(c1, m3), ...c1 }))'), false);

// an answer of an AI: text round the table, borders, numbers, bold, empty places
ctx.ai = `Here is your table:

| word | translation | part of speech | transcription | definition | example | example translation | topic | level | emoji | note |
|---|:---:|---|---|---|---|---|---|---|---|---|
| deadline | крайний срок | n | ˈdedlaɪn | the last day to finish something | The [deadline] is Friday. | Крайний срок – пятница. | work | B1 | ⏰ |  |
| **to give up** | сдаваться, бросать | phr | | to stop trying | Don't **give up**! | Не сдавайся! | life | B1 | | give up smoking |

I hope this helps!`;
const ai = run('tableToWords(parseTable(ai))');
assert.equal(ai.problems.length, 0);
assert.equal(
  ai.words.map((w) => [w.word, w.example, w.set, w.level, w.picture, w.note].join('/')).join('|'),
  "deadline/The [deadline] is Friday./work/B1/⏰/|to give up/Don't [give up]!/life/B1//give up smoking",
);
ctx.ai =
  '1. deadline | крайний срок | n | ˈdedlaɪn | the last day | The [deadline] is Friday. | Срок – пятница. | work | B1 | ⏰ |\n2. unit | единица | n | | | | | | | | ';
assert.equal(
  run('tableToWords(parseTable(ai)).words')
    .map((w) => w.word + w.set + w.example.length)
    .join(),
  'deadlinework25,unit0',
);
ctx.ai = '1. apple – яблоко\n2) pear – груша\n• plum – слива';
assert.equal(
  run('tableToWords(parseTable(ai)).words')
    .map((w) => w.word + '=' + w.russian)
    .join(),
  'apple=яблоко,pear=груша,plum=слива',
);
const prompt = run(`aiPrompt(' deadline\\nunit ', 'A2')`);
assert.match(prompt, /that A2 learners/);
assert.match(prompt, /My words:\ndeadline\nunit$/);
assert.ok(run('readHeader(Object.values(AI_COLUMNS))').every((k, i) => k === run('Object.keys(AI_COLUMNS)')[i]));

// a table saved by the app comes back the same
ctx.site3 = {
  id: 'x',
  name: 'X',
  levels: [],
  sets: [
    { id: 'work', name: { en: 'Work', ru: 'Работа' } },
    { id: 't', name: 'My "topic", one' },
  ],
  words: [
    {
      id: 'a',
      set: 'work',
      level: 'A2',
      word: 'to run',
      pos: 'v',
      ipa: 'rʌn',
      russian: 'бежать, бегать',
      definition: 'say "hi"',
      example: 'I [run].',
      exampleRu: 'Я бегу.',
      note: '',
      picture: '🏃',
      alsoAccept: ['jog', 'race'],
    },
    {
      id: 'b',
      set: 't',
      level: '',
      word: 'unit',
      pos: '',
      ipa: '',
      russian: 'единица',
      definition: '',
      example: '',
      exampleRu: '',
      note: '',
      picture: '',
    },
  ],
};
assert.equal(
  run('courseToCsv(site3).split("\\r\\n")[0].slice(1)'),
  fs
    .readFileSync(path.join(root, 'data', 'words.csv'), 'utf8')
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)[0],
);
// a table that a phone pasted as one line, with \[brackets\] and a divider that is too short
const cells = [
  [
    'deadline',
    'крайний срок, дедлайн',
    'n',
    'ˈdɛdˌlaɪn',
    'The last time to finish something.',
    'I must finish before the \\[deadline\\].',
    'Я должен закончить до срока.',
    'Work',
    'B1',
    '⏳',
    '',
  ],
  [
    'give up',
    'сдаваться, бросать',
    'phr',
    'ɡɪv ʌp',
    'To stop trying to do something.',
    "Don't \\[give up\\] now.",
    'Не сдавайся сейчас.',
    'Actions',
    'A2',
    '🏳️',
    'пишется отдельно',
  ],
  [
    'cat',
    'кошка, кот',
    'n',
    'kæt',
    'A small animal.',
    'My \\[cat\\] likes to sleep.',
    'Моя кошка любит спать.',
    'Animals',
    'A1',
    '🐈',
    '',
  ],
];
const names = [
  'word',
  'translation',
  'part of speech',
  'transcription',
  'definition',
  'example',
  'example translation',
  'topic',
  'level',
  'emoji',
  'note',
];
const piped = (r) => `| ${r.join(' | ')} |`,
  divider = '|---|---|---|---|---|---|---|---|---|---|';
const short = cells.map((r, i) => (i === 1 ? r.slice(0, 10) : r)); // one row without the last cell
for (const [name, t] of Object.entries({
  'one line': [piped(names), divider, ...cells.map(piped)].join(' '),
  'no divider': [piped(names), ...cells.map(piped)].join(' '),
  'no header': cells.map(piped).join(' '),
  'no edges': [names, ...cells].map((r) => r.join(' | ')).join(' '),
  'no edges, no header': cells.map((r) => r.join(' | ')).join(' '),
  'usual lines': [piped(names), divider, ...cells.map(piped)].join('\n'),
  'text before': 'Here is your table:\n\n' + [piped(names), divider, ...cells.map(piped)].join(' '),
  'a cell is missing': [piped(names), divider, ...short.map(piped)].join(' '),
  'code block': '```\n' + [names, ...cells].map((r) => r.join(' | ')).join('\n') + '\n```',
})) {
  ctx.text = t;
  const { words: w, problems } = run('tableToWords(parseTable(text))');
  assert.equal(w.map((x) => x.word).join(), 'deadline,give up,cat', name);
  assert.equal(problems.length, 0, name);
  assert.equal(w[1].russian, 'сдаваться, бросать', name);
  assert.equal(w[1].example, "Don't [give up] now.", name);
  assert.equal(w.map((x) => x.level).join(), 'B1,A2,A1', name);
  if (name !== 'a cell is missing') assert.equal(w[1].note, 'пишется отдельно', name);
}
ctx.text = '| apple | яблоко | | dog | собака | | cat | кот | | pen | ручка | | cup | чашка | | sun | солнце |';
assert.equal(
  run('tableToWords(parseTable(text)).words.map((x) => x.word + x.russian).join()'),
  'appleяблоко,dogсобака,catкот,penручка,cupчашка,sunсолнце',
);

const again3 = run('addWords(site3, tableToWords(parseTable(courseToCsv(site3))).words, true)');
assert.equal([again3.added, again3.updated, again3.same].join(), '0,0,2');

// filling only what is empty
ctx.rows3 = [
  { word: 'unit', russian: 'единица', example: 'One [unit].', set: 'new topic' },
  { word: 'run', russian: 'бегать', example: 'No.', definition: 'no' },
];
const filled = run("addWords(site3, rows3, 'fill')");
assert.equal(
  filled.course.words.map((w) => w.example + w.definition + w.set).join('|'),
  'I [run].say "hi"work|One [unit].t',
);
assert.equal(
  run(
    "(() => { const w = [{ word: 'run', russian: 'бежать', example: 'Run!' }]; return fillFrom(w, site3.words) + w[0].ipa + w[0].example + (w[0].exampleRu || '') })()",
  ),
  '1rʌnRun!',
);

// every icon that the app, the page or the data ask for exists
const wanted = [
  ...fs
    .readFileSync(path.join(root, 'js', 'app.js'), 'utf8')
    .matchAll(/(?:icon|badge)\('([\w-]+)'\)|kind\('\w+', '([\w-]+)'/g),
  ...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/data-icon="([\w-]+)"/g),
].map((m) => m[1] || m[2]);
assert.ok(wanted.length > 40);
const appText = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
wanted.push(...[...appText.match(/const BUTTONS = \{([^}]+)\}/)[1].matchAll(/: '(\w+)'/g)].map((m) => m[1]));
for (const name of [
  ...wanted,
  ...[content, ...content.courses].flatMap((c) => c.sets.map((s) => s.icon)),
  ...content.sounds.pages.map((p) => p.icon),
])
  assert.ok(run(`Object.hasOwn(ICONS, '${name}')`), 'no icon ' + name);
assert.ok(run('Object.keys(TOPIC_ICONS).every((k) => ICONS[k])'));

// the verb «live» is not the adjective, and single letters are not practised: a voice may read them as words
assert.equal(content.words.find((w) => w.id === 'live').ipa, 'lɪv');
assert.ok(content.sounds.practice.hear.every((g) => g.length === 4 && g.every(([w]) => w.length > 1)));

// offline: sw.js keeps every file that the page asks for
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
  worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'),
  asked = [...page.matchAll(/(?:href|src)="([^"]+\?v=\w+)"/g)].map((m) => m[1]);
assert.ok(asked.length > 10);
for (const f of asked) assert.ok(worker.includes(`'${f}'`), f + ' is not in sw.js, run scripts/build.py');

// identical words of two courses share progress, different meanings and unlinked words don't
ctx.k = (course, id, word, russian, pos = '') => ({ course, id: course + '/' + id, word, russian, pos });
ctx.cards = run(
  `[k('a','1','right','правильный','adj'), k('a','2','right','право','n'), k('b','1','right','верный, правильный'), k('b','2','Right','направо'), k('c','1','to run','бежать'), k('a','3','run','бежать','v')]`,
);
const links = (apart = '[]') =>
  [...new Set(run(`[...linkCards(cards, ${apart}).values()]`))].map((x) => x.join('+')).join();
assert.equal(links(), 'a/1+b/1,c/1+a/3');
assert.equal(links(`['a/1|b/1']`), 'c/1+a/3');
assert.equal(run('inTurn([[1, 2, 3], ["a"], []]).join()'), '1,a,2,3');

// backups: only this app's own progress is accepted, and a course file is told apart
Object.assign(ctx, { File });
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'backup.js'), 'utf8'), ctx);
(async () => {
  const good = {
    app: 'english-words',
    kind: 'progress',
    format: 3,
    at: 5,
    user: { p: { 'english/weather': { n: 2 } } },
  };
  ctx.good = JSON.stringify(good);
  const open = (code) => run(`(async () => JSON.stringify(await readBackup(${code})))()`);
  assert.deepEqual(JSON.parse(await open(`new File([good], 'a.json')`)), good);
  assert.equal(
    JSON.parse(await open(`new File(['{"app":"english-words","kind":"course"}'], 'a.json')`)).kind,
    'course',
  );
  for (const bad of [
    `['{}'], 'a.json'`,
    `['PK broken'], 'a.zip'`,
    `['null'], 'a.json'`,
    `['{"app":"english-words","p":{}}'], 'a.json'`,
    `[''], 'a.json'`,
  ])
    await assert.rejects(open(`new File(${bad})`), undefined, bad);
  await assert.rejects(open(`new File(['{"app":"english-words","format":9}'], 'a.json')`), /newer/);

  // Excel: a small file with shared texts, an empty cell and a second sheet
  const xlsx = path.join(root, 'tests', 'words.xlsx');
  const b = fs.readFileSync(xlsx);
  Object.assign(ctx, {
    Blob,
    Response,
    DecompressionStream,
    TextDecoder,
    buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
  });
  ctx.rows = await run('readXlsx(buffer)');
  assert.equal(ctx.rows.length, 5);
  assert.equal(
    run('tableToWords(rows).words.map((w) => w.word + "=" + w.russian).join("|")'),
    'deadline=крайний срок|café=кафе & бар|borrow=брать взаймы',
  );
  console.log('backup and Excel tests passed');
})();

// DEFINITIONS.md says the same as the code
const numbers = fs.readFileSync(path.join(root, 'DEFINITIONS.md'), 'utf8').split('## Numbers')[1],
  source = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
const rowsOf = [...numbers.matchAll(/^\| `([\w.]+)` \| ([\d, ]+) \|$/gm)];
assert(rowsOf.length >= 13);
for (const [, name, value] of rowsOf) {
  const here = source.match(new RegExp(`\\b${name} = (\\d+)`))?.[1];
  assert.equal(value, here ?? String([].concat(run(name)).join(', ')), `DEFINITIONS.md: ${name}`);
}

console.log(`tests passed, ${[content, ...content.courses].reduce((n, c) => n + c.words.length, 0)} words checked`);
