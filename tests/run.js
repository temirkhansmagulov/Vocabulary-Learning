// node tests/run.js: quick tests of answer checking, the memory model and old-data upgrades.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ localStorage: {} });
for (const f of ['memory', 'storage', 'i18n', 'answers', 'help']) vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx);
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

// progress saved before sets had names
run(`localStorage.words_checked = '{"0":1,"2":1}'; localStorage.words_opt = '{"day":6,"first":18}'; upgradeOldData(); upgradeOldData();`);
assert.equal(run('localStorage.words_checked'), '{"daily-life":1,"home":1}');
assert.equal(run('load("opt", {}).first'), 'phrasal-verbs');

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

// backups: a zip can be read again, also when another program packed it
Object.assign(ctx, { Blob, File, Response, DecompressionStream, TextEncoder, TextDecoder });
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'backup.js'), 'utf8'), ctx);
(async () => {
  const good = { app: 'english-words', at: 5, p: { weather: { n: 2 } }, sents: [{ d: 1, t: 'Привет' }] };
  ctx.good = JSON.stringify(good);
  const open = (code) => run(`(async () => JSON.stringify(await readBackup(${code})))()`);
  assert.deepEqual(JSON.parse(await open(`new File([good], 'a.json')`)), good);
  assert.deepEqual(JSON.parse(await open(`new File([makeZip([['a.json', good], ['a.html', '<p>x']])], 'a.zip')`)), good);
  assert.deepEqual(JSON.parse(await open(`new File([makeZip([['x/notes.json', '{}'], ['x/a.json', good]])], 'no name')`)), good);
  for (const bad of [`['<p>page</p>'], 'a.html'`, `['{}'], 'a.json'`, `[makeZip([['a.html', 'x']])], 'a.zip'`, `[''], 'a.json'`])
    await assert.rejects(open(`new File(${bad})`), undefined, bad);
  console.log('backup tests passed');
})();

console.log(`tests passed, ${content.words.length} words checked`);
