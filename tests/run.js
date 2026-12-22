// node tests/run.js: quick tests of answer checking, the memory model and backups.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ localStorage: {} });
for (const f of ['memory', 'storage', 'i18n', 'answers', 'help', 'lesson', 'icons', 'report']) vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx);
const run = (code) => vm.runInContext(code, ctx);
const content = JSON.parse(fs.readFileSync(path.join(root, 'content.json'), 'utf8'));
ctx.content = content;
const check = (typed, id) => {
  ctx.typed = typed;
  ctx.id = id;
  return run('checkAnswer(typed, content.words.find((w) => w.id === id), content.synonyms)');
};

assert.equal(check('Borrow', 'borrow'), 'right');
assert.equal(check('to borrow', 'borrow'), 'right');
for (const typed of ['borrow. ', ' borrow', '"borrow"', '- borrow!', '  to  borrow ...', '“Borrow”,', '1) borrow', 'borrow\u00a0'])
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

// a drawing for every step and status
assert.equal(run('GROWTH.length'), run('LESSON_STEPS.length'));
assert.equal(run('Object.keys(STATUS).join()'), run('Object.keys(TEXT.en.stage).join()'));

// new words: groups, the order of questions, answer options and letters
const words = content.words;
ctx.ids = (n) => Array.from({ length: n }, (_, i) => 'w' + i);
for (const [n, sizes] of [[0, ''], [1, '1'], [3, '3'], [4, '2,2'], [5, '3,2'], [6, '3,3'], [7, '3,2,2']])
  assert.equal(run(`groupWords(ids(${n})).map((g) => g.length).join()`), sizes, `${n} words`);
for (let i = 0; i < 200; i++) {
  assert.notEqual(run(`nextWord(['a', 'b', 'c'], () => 1, ['c', 'a'])`), 'a');
  assert.equal(run(`nextWord(['a', 'b', 'c'], () => 1, ['a', 'b'], 'a')`), 'c');
}
assert.equal(run(`nextWord(['a'], () => 1, ['a'], 'a')`), 'a');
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
const texts = run('Object.keys(TEXT.en)');
for (const [, key] of pages.matchAll(/\b(?:tr|lab)\('(\w+)'/g)) assert(texts.includes(key), `js/i18n.js: no text "${key}"`);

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

// a speed round: as many questions as planned, no question twice
for (const [n, size] of [[20, 30], [10, 20], [300, 30]]) {
  const plan = run(`speedPlan(ids(${n}))`);
  assert.equal(plan.length, size);
  assert.equal(new Set(plan.map((x) => x.id + x.back)).size, size);
}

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

// every interface language has every text, topic name and sound tip
const base = run('Object.keys(TEXT.en).join()');
for (const l of run('Object.keys(LANGUAGES)')) {
  ctx.l = l;
  assert.equal(run('Object.keys(TEXT[l]).join()'), base, `js/i18n.js: texts differ in ${l}`);
  assert.equal(run('HELP[l].length'), run('HELP.en.length'), `js/help.js: ${l}`);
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

// backups: only this app's own file is accepted
Object.assign(ctx, { File });
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'backup.js'), 'utf8'), ctx);
(async () => {
  const good = { app: 'english-words', at: 5, p: { weather: { n: 2 } }, sents: [{ d: 1, t: 'Привет' }] };
  ctx.good = JSON.stringify(good);
  const open = (code) => run(`(async () => JSON.stringify(await readBackup(${code})))()`);
  assert.deepEqual(JSON.parse(await open(`new File([good], 'a.json')`)), good);
  for (const bad of [`['<p>page</p>'], 'a.html'`, `['{}'], 'a.json'`, `['PK broken'], 'a.zip'`, `['null'], 'a.json'`, `['{"app":"english-words","p":[]}'], 'a.json'`, `[''], 'a.json'`])
    await assert.rejects(open(`new File(${bad})`), undefined, bad);
  console.log('backup tests passed');
})();

console.log(`tests passed, ${content.words.length} words checked`);
