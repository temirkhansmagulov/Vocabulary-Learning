// The app itself: screens, sessions and buttons. Content comes from content.json (see README).
{
  let SETS = [],
    WORDS = [],
    SOUNDS = [],
    SYNONYMS = [],
    BY = new Map(),
    PREVIOUS = new Map(); // card id -> the earlier card with the same spelling

  const $ = (i) => document.getElementById(i),
    esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const get = load,
    put = (k, v) => {
      if (!save(k, v)) toast(tr('cantSave'));
    };
  const T = () => {
      const d = new Date();
      return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5);
    },
    wk = (d) => Math.floor((d + 3) / 7);
  let P, L, used, recent, tests, sents, opt, checked, miles;
  function read() {
    upgradeOldData();
    P = get('p', {});
    L = get('log', {});
    used = get('used', {});
    recent = get('recent', []);
    tests = get('tests', []);
    sents = get('sents', []);
    opt = { day: 6, ...get('opt', {}) };
    checked = get('checked', {});
    miles = get('miles', {});
    soundsDone = get('sounds', {});
  }
  const mixd = (w) => {
    let h = 7;
    for (const k of w) h = (h * 31 + k.charCodeAt(0)) % 9973;
    return h;
  };
  const setOf = (id) => SETS.find((s) => s.id === id),
    topicName = (s) => s.name[language] ?? s.name.en,
    setName = (id) => `${topicName(setOf(id))} (${setOf(id).level})`;
  const queue = () => {
    const o = SETS.map((s) => s.id);
    if (o.includes(opt.first)) o.unshift(...o.splice(o.indexOf(opt.first), 1));
    return o;
  };
  // A second meaning waits until the previous card with the same spelling is known or a week old.
  const tooEarly = (c) => {
    const before = PREVIOUS.get(c.id);
    if (!before) return false;
    const p = P[before.id];
    return !p || (!p.known && T() - p.at < 7);
  };
  const freshAll = () => {
    const o = queue();
    return WORDS.filter((c) => !P[c.id] && !tooEarly(c)).sort(
      (a, b) => o.indexOf(a.set) - o.indexOf(b.set) || (setOf(a.set).shuffle !== false ? mixd(a.id) - mixd(b.id) : 0),
    );
  };
  const day = () => (L[T()] ??= { n: 0, r: 0, ok: 0 }),
    weekNew = () =>
      Object.entries(L)
        .filter(([d]) => wk(+d) === wk(T()))
        .reduce((a, [, x]) => a + x.n, 0);
  let view = 'today',
    q = [],
    done = 0,
    shown = null,
    sess = [],
    mode = 'study',
    undo = null,
    extra = 0,
    deck = null,
    soundsDone = {},
    drill = null,
    slow = false;
  const learn = () => WORDS.filter((c) => P[c.id]),
    due = () =>
      learn()
        .filter((c) => P[c.id].due <= T())
        .sort((a, b) => R(T() - P[a.id].last, P[a.id].s) - R(T() - P[b.id].last, P[b.id].s));
  const stage = (c) => {
    const p = P[c.id];
    return !p ? 'new' : used[c.id] ? 'active' : p.s >= 21 || p.known ? 'learned' : 'learning';
  };
  let tt;
  function toast(m) {
    $('toast').textContent = m;
    $('toast').hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => ($('toast').hidden = true), 4500);
  }

  // ---------- озвучка
  function speak(t, rate = 0.95) {
    const S = window.speechSynthesis;
    if (!S) return toast(tr('noVoice'));
    const vs = S.getVoices(),
      v =
        vs.find((v) => /en[-_]US/i.test(v.lang) && /samantha|google|natural|aria|jenny/i.test(v.name)) ||
        vs.find((v) => /en[-_]US/i.test(v.lang)) ||
        vs.find((v) => /^en/i.test(v.lang)),
      u = new SpeechSynthesisUtterance(t);
    u.lang = 'en-US';
    if (v) u.voice = v;
    u.rate = rate;
    S.cancel();
    S.speak(u);
  }
  try {
    speechSynthesis.getVoices();
  } catch {}
  const plain = (c) => c.example.replace(/[\[\]]/g, '');
  const snd = (c) =>
    `<div class="row"><button data-say="${esc(c.word)}">${lab('listen')}</button><button data-say="${esc(c.word)}" data-slow="1">${lab('slower')}</button><button data-say="${esc(plain(c))}">${lab('example')}</button></div>`;

  // Emoji that show what a button does. Screen readers skip them.
  const EMOJI = {
    listen: '🔊',
    slower: '🐢',
    example: '📝',
    showTranslation: '👁️',
    hideTranslation: '🙈',
    showEnglish: '🔄',
    dontKnowIt: '❌',
    knowIt: '✅',
    forgot: '😕',
    remembered: '😊',
    tooEasy: '😎',
    hint: '💡',
    giveUp: '🤷',
    alreadyKnow: '✅',
    quickCheck: '🤔',
    openCards: '🃏',
    cardsShort: '🃏',
    learnTopic: '📌',
    hideAll: '🙈',
    showAll: '👁️',
    talk: '💬',
    test: '📝',
    moreWords: '➕',
    revise: '🔁',
    saveCheck: '💾',
    saveBackup: '⬇️',
    restore: '⬆️',
    slowSpeed: '🐢',
    normalSpeed: '🐇',
    markDone: '✅',
    practiseAgain: '🔁',
    startPractice: '▶️',
    myReport: '📄',
    savePdf: '📤',
    print: '🖨️',
    sendText: '✉️',
    allWords: '🔍',
    undo: '↩️',
  };
  const lab = (key, ...a) => `<span class="em" aria-hidden="true">${EMOJI[key]}</span> ${tr(key, ...a)}`,
    ARROW = ' <span class="arr" aria-hidden="true">→</span>',
    STAGE_ICON = { new: '✨', learning: '🌱', learned: '🌳', active: '💬', hard: '🔥' },
    chip = (k) => `<span class="chip s-${k}"><span aria-hidden="true">${STAGE_ICON[k]}</span> ${tr('stage')[k]}</span>`,
    kind = (color, icon, text) => `<p class="kind k-${color}"><span aria-hidden="true">${icon}</span> ${text}</p>`,
    tip = (text) => `<p class="tip"><span aria-hidden="true">👆</span> ${text}</p>`;

  // ---------- части карточки
  const pic = (c) => (c.picture ? `<div class="pic" aria-hidden="true">${c.picture}</div>` : ''),
    en = (c) =>
      `<div lang="en"><p class="big">${esc(c.word)}</p><p class="ipa">/${esc(c.ipa)}/ <span class="small" lang="ru">${tr('pos')[c.pos]}</span></p></div>`;
  const cz = (c, open) =>
    esc(c.example).replace(/\[(.+?)\]/, (_, w) =>
      open ? `<u>${w}</u>` : `<span class="gap" role="img" aria-label="${tr('gap')}"></span>`,
    );
  const front = (c) =>
    `${pic(c)}${en(c)}<p lang="en">${esc(c.definition)}</p><p class="sent" lang="en">${cz(c, 1)}</p>`;
  // Other cards with the same spelling. In lessons only meanings the learner has already started, as plain text;
  // while browsing all of them, as buttons.
  const siblings = (c) => WORDS.filter((x) => x.id !== c.id && x.word.toLowerCase() === c.word.toLowerCase());
  const otherMeanings = (c, browsing) => {
    const list = siblings(c).filter((x) => browsing || P[x.id]);
    if (!list.length) return '';
    const sound = (x) => (x.ipa === c.ipa ? '' : tr('soundsDifferent', esc(x.ipa)));
    const line = (x) =>
      `<b lang="en">${esc(x.word)}</b> <span class="mut">${tr('pos')[x.pos]}</span> ${esc(x.russian)}${sound(x)}`;
    return `<div class="other small"><p class="mut">${tr('otherMeaning', list.length)}</p>${list
      .map((x) =>
        browsing
          ? `<button data-go="word/${esc(encodeURIComponent(x.id))}">${line(x)}</button>`
          : `<p>${line(x)}. <i lang="en">${esc(plain(x))}</i></p>`,
      )
      .join('')}</div>`;
  };
  const back = (c) => `${pic(c)}<p class="ru">${esc(c.russian)}</p><p class="sent">${esc(c.exampleRu)}</p>`;
  const full = (c) =>
    `${pic(c)}${en(c)}<p class="ru">${esc(c.russian)}</p><p lang="en">${esc(c.definition)}</p><div><p class="sent" lang="en">${cz(c, 1)}</p><p class="mut">${esc(c.exampleRu)}</p></div><p class="note small">${esc(c.note)}</p>${otherMeanings(c)}`;

  // ---------- задачи дня, неделя, достижения
  const counted = (x) => !!x && (x.c || x.r + x.n >= 10),
    talked = () => {
      try {
        const d = new Date();
        return (
          (JSON.parse(localStorage.talk_used || '{}')[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()] ||
            0) >= 300
        );
      } catch {
        return false;
      }
    };
  const solid = () => learn().filter((c) => P[c.id].s >= 21 && !P[c.id].known).length;
  const weeks = () => {
    const w = {};
    for (const d in L) if (counted(L[d])) w[wk(+d)] = (w[wk(+d)] || 0) + 1;
    return w;
  };
  function tasks() {
    const x = L[T()] || { n: 0, r: 0 },
      n = due().length,
      can = Math.max(0, Math.min(opt.day - x.n, opt.day * 5 - weekNew(), freshAll().length)),
      hold = paused() && x.n < opt.day;
    return [
      [n === 0, n ? tr('taskRevise', n) : x.r ? tr('taskRevised') : tr('taskNothing')],
      [
        hold || can === 0,
        hold ? tr('taskPaused') : can ? tr('taskLearn', can) : x.n >= opt.day ? tr('taskLearned') : tr('taskWeekFull'),
      ],
      [!!x.u || talked(), x.u || talked() ? tr('taskUsed') : x.sn ? tr('taskUseOneMore') : tr('taskUse')],
    ];
  }
  function mark() {
    // засчитать день: 10 ответов или одна законченная задача
    const x = L[T()],
      t = tasks();
    if (!learn().length) return;
    const did = (x && (x.r + x.n >= 10 || x.u || (x.r && t[0][0]) || x.n >= opt.day)) || talked();
    if (did && !day().c) {
      day().c = 1;
      put('log', L);
      toast('🎉 ' + tr('dayCounts'));
    }
  }
  const GOALS = [
    ['s', [10, 25, 50, 100, 250, 500, 1000], solid, (n) => tr('goalLearned', n)],
    ['u', [10, 25, 50, 100, 250, 500], () => Object.keys(used).length, (n) => tr('goalActive', n)],
    ['w', [1, 4, 12, 24, 52], () => Object.values(weeks()).filter((n) => n >= 5).length, (n) => tr('goalWeeks', n)],
  ];
  let news = [];
  function reach() {
    for (const [k, ls, f, txt] of GOALS) {
      const v = f(),
        got = ls.filter((n) => n <= v && !miles[k + n]);
      if (got.length) {
        for (const n of got) miles[k + n] = T();
        news.push(txt(got.at(-1)));
        put('miles', miles);
      }
    }
  }
  const praise = () => news.map((n) => `<div class="mile"><b>🏆 ${n[0]}</b>${n[1]}</div>`).join('');
  // Count the day and the milestones after every change on the Today page
  function credit() {
    if (!learn().length || mode !== 'study') return;
    mark();
    reach();
  }
  // Two sections at the top of the Progress page
  function tasksSection() {
    const t = T(),
      mon = t - ((t + 3) % 7),
      w = weeks()[wk(t)] || 0,
      list = tasks();
    const icons = ['🔁', '✨', '✍️'];
    const row = ([y, l], i) =>
      y
        ? `<li class="y"><i aria-hidden="true">✓</i><span>${l}<span class="sr">, ${tr('done')}</span></span></li>`
        : `<li><button data-go="today"><i aria-hidden="true"></i><span><span aria-hidden="true">${icons[i]}</span> ${l}</span><span class="arr" aria-hidden="true">›</span></button></li>`;
    const dot = (d, i) => {
      const y = counted(L[mon + i]);
      return `<span class="${y ? 'y' : ''} ${mon + i === t ? 'now' : ''}"><i>${y ? '✓' : ''}</i>${d}</span>`;
    };
    return `<section><h2>${tr('tasks')}</h2><ul class="tasks">${list.map(row).join('')}</ul>${list.every(([y]) => y) ? `<p class="note good" style="margin-top:14px"><span aria-hidden="true">🎉</span> <b>${tr('allDone')}</b></p>` : `<p style="margin-top:14px"><button class="pri" data-go="today">${tr('toLesson')}${ARROW}</button></p>`}</section>
  <section><h2>${tr('thisWeek')}</h2><div class="wk" role="img" aria-label="${tr('weekLabel', w)}">${tr('days').map(dot).join('')}</div><p style="margin-top:12px">${w >= 5 ? '🏆 ' + tr('weekDone') : tr('weekDays', w)}</p></section>`;
  }

  // ---------- план на день
  const low = () => recent.length >= 20 && recent.reduce((a, b) => a + b, 0) / recent.length < 0.8;
  const paused = () => due().length > 40 || low();
  function build() {
    const rev = due(),
      room = paused() && !extra ? 0 : Math.max(0, Math.min(opt.day - day().n, opt.day * 5 - weekNew()) + extra),
      fresh = freshAll().slice(0, Math.max(0, room));
    q = [];
    done = 0;
    sess = [];
    shown = null;
    undo = null;
    mode = 'study';
    for (const c of rev) q.push({ id: c.id, k: P[c.id].n % 3 === 2 ? 'flip' : 'type', rate: 1 });
    for (const c of fresh) q.push({ id: c.id, k: 'intro' });
  }
  function quick(set) {
    mode = 'check';
    q = WORDS.filter((c) => c.set === set && !P[c.id]).map((c) => ({ id: c.id, k: 'check' }));
    checked[set] = 1;
    put('checked', checked);
    done = 0;
    shown = null;
    undo = null;
    go('today');
  }
  function test() {
    const all = learn().filter((c) => !P[c.id].known),
      mix = (a) =>
        a
          .map((x) => [Math.random(), x])
          .sort((a, b) => a[0] - b[0])
          .map((x) => x[1]),
      nw = mix(all.filter((c) => T() - P[c.id].at < 7)),
      old = mix(all.filter((c) => T() - P[c.id].at >= 7));
    const a = nw.slice(0, 10),
      b = old.slice(0, 20 - a.length),
      pick = [...a, ...b, ...nw.slice(10, 20 - b.length)];
    mode = 'test';
    q = mix(pick).map((c) => ({ id: c.id, k: 'type', test: 1 }));
    done = 0;
    shown = null;
    undo = null;
    sess = [];
    go('today');
  }
  const canTest = () =>
    learn().filter((c) => !P[c.id].known).length >= 10 && (!tests.length || T() - tests.at(-1).d >= 6);

  function today() {
    const it = q[0],
      c = it && BY.get(it.id),
      total = done + q.length,
      name = tr({ check: 'check', test: 'test', study: 'session' }[mode]);
    const m = total
      ? `<div class="meter"><span>${tr('counter', name, done, total)}</span><i><b style="width:${(done / total) * 100}%"></b></i>${undo ? `<button data-a="undo">${lab('undo')}</button>` : ''}</div>`
      : '';
    // A greeting before the first card and after the last one, so it doesn't distract during the lesson
    const hi =
      mode === 'study' && !meeting() && (!it || !done)
        ? `<div class="hi"><p>${esc(tr('greeting', new Date().getHours(), opt.name))}</p>${opt.name === undefined ? `<button data-go="settings"><span class="em" aria-hidden="true">✏️</span> ${tr('askName')}</button>` : ''}</div>`
        : '';
    if (!it) {
      if (mode === 'study' && learn().length) {
        mark();
        reach();
      }
      $('st').innerHTML = hi + (meeting() ? '' : m) + finish();
      news = [];
      credit();
      return;
    }
    let h;
    const due1 = (g) => {
      if (!it.rate) return '';
      const n = step(P[c.id], g, T(), 0.5).due - T();
      return `<small>${tr('inDays', n)}</small>`;
    };
    if (it.k === 'check')
      h = `${kind('blue', '🤔', tr('quickCheck'))}${pic(c)}${en(c)}<p class="ru" ${shown ? '' : 'style="visibility:hidden" aria-hidden="true"'}>${esc(c.russian)}</p><div class="row"><button data-say="${esc(c.word)}">${lab('listen')}</button><button class="quiet" data-a="toggle">${shown ? lab('hideTranslation') : lab('showTranslation')}</button></div><p class="mut small">${tr('checkHint')}</p><div class="g end"><button class="no" data-a="no">${lab('dontKnowIt')}</button><button class="yes" data-a="yes">${lab('knowIt')}</button></div><button class="quiet" data-a="study">${tr('endCheck')}</button>`;
    else if (it.k === 'intro')
      h = `${kind('learning', '✨', tr('newWord'))}${shown ? back(c) : front(c)}<button class="quiet" style="align-self:start" data-a="turn">${shown ? lab('showEnglish') : lab('showTranslation')}</button><div class="end" style="display:grid;gap:10px">${snd(c)}<p class="mut small"><span aria-hidden="true">🗣️</span> ${tr('repeatAloud')}</p><div class="g"><button class="pri" data-a="met">${tr('next')}${ARROW}</button><button data-a="knew">${lab('alreadyKnow')}</button></div></div>`;
    else if (it.k === 'flip')
      h = shown
        ? `${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button class="no" data-g="1">${lab('forgot')}${due1(1)}</button><button class="yes" data-g="3">${lab('remembered')}${due1(3)}</button></div></div>`
        : `${kind('active', '🧠', tr('recall'))}${en(c)}<p class="sent" lang="en">${cz(c, 1)}</p><div class="end">${tip(tr('tapCard'))}</div><div class="row"><button class="pri" data-a="peek">${lab('showTranslation')}</button><button data-say="${esc(c.word)}">${lab('listen')}</button></div>`;
    else if (!shown)
      h = `${kind('blue', '✍️', tr('writeIt'))}${pic(c)}<p class="ru">${esc(c.russian)} <span class="mut small" style="font-weight:400">${tr('pos')[c.pos]}</span></p>${it.test ? '' : `<div><p class="sent" lang="en">${cz(c)}</p><p class="mut">${esc(c.exampleRu)}</p></div>`}<form id="try" class="end" style="display:grid;gap:10px"><input id="ans" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:21px"><p id="hint" class="mut" lang="en" hidden></p><div class="row"><button class="pri">${tr('checkAnswer')}</button>${it.test ? '' : `<button type="button" data-a="hint">${lab('hint')}</button>`}<button type="button" class="quiet" data-a="give">${lab('giveUp')}</button></div></form>`;
    else
      h = `<p class="verdict v${shown.g}"><b>${shown.g === 3 ? '✅ ' : shown.g === 2 ? '🟡 ' : '❌ '}${shown.g === 3 ? tr('right') : shown.g === 2 ? tr('almost') + ' ' + (shown.t || '') : tr('wrong')}</b>${shown.a && shown.g < 3 ? ` <span class="mut">${tr('youWrote', esc(shown.a))}</span>` : ''}</p>${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button class="pri" id="next" data-g="${shown.g}">${tr('next')}${ARROW}${due1(shown.g)}</button>${shown.g > 1 && it.rate ? `<button class="easy" data-g="4">${lab('tooEasy')}${due1(4)}</button>` : ''}</div></div>`;
    $('st').innerHTML =
      hi +
      m +
      `<div class="card" ${{ flip: shown ? '' : 'data-tap="peek"', intro: 'data-tap="turn"' }[it.k] || ''}>${h}</div>`;
    credit();
    if (it.k === 'type') (shown ? $('next') : $('ans')).focus({ preventScroll: true });
  }
  // Before the very first lesson the app asks for a name and a colour
  const meeting = () =>
    mode === 'study' &&
    !q.length &&
    opt.name === undefined &&
    !learn().length &&
    !day().n &&
    !Object.keys(checked).length;
  function finish() {
    const d = day(),
      n = due().length,
      free = freshAll().length;
    if (mode === 'test') {
      const t = tests.at(-1);
      return `<div class="card"><div class="pic" aria-hidden="true">${t.ok / t.of >= 0.8 ? '🏆' : '💪'}</div><p class="big">${tr('testScore', t.ok, t.of)}</p><p class="ru">${t.ok / t.of >= 0.8 ? tr('testGood') : tr('testBad')}</p>${t.miss.length ? `<p>${tr('testMistakes', `<span lang="en">${t.miss.map((id) => esc(BY.get(id)?.word ?? id)).join(', ')}</span>`)}</p>` : ''}<div class="end"><button class="pri" data-a="study">${tr('continue')}${ARROW}</button></div></div>`;
    }
    const nx = freshAll()[0]?.set,
      s0 = nx != null && !checked[nx] ? nx : null,
      start = !learn().length && !d.n && !Object.keys(checked).length;
    if (meeting())
      return `<div class="card"><div class="pic" aria-hidden="true">👋</div><p class="ru">${tr('meet')}</p><p>${tr('meetText')}</p><form id="meet" style="display:grid;gap:18px"><label>${tr('yourName')}<input id="name" maxlength="30" autocomplete="given-name" value="${esc(opt.name || '')}"></label>${colourPicker()}<div class="row"><button class="pri">${tr('continue')}${ARROW}</button><button type="button" class="quiet" data-a="skipName">${tr('skip')}</button></div></form></div>`;
    if (start && mode === 'study')
      return `<div class="card"><div class="pic" aria-hidden="true">🤔</div><p class="ru">${tr('welcome')}</p><p>${tr('welcomeText', inSet(SETS[0].id).length, opt.day)}</p><div class="row end"><button class="pri" data-quick="${SETS[0].id}">${tr('startCheck')}${ARROW}</button><button data-a="study">${tr('skipCheck')}</button><button class="quiet" data-go="help">${tr('howItWorks')}</button></div></div>`;
    if (mode === 'check')
      return `<div class="card"><div class="pic" aria-hidden="true">🎉</div><p class="ru">${tr('checkDone')}</p><p>${tr('checkDoneText', learn().filter((c) => P[c.id].known).length, opt.day)}</p><div class="end"><button class="pri" data-a="study">${tr('startLearning')}${ARROW}</button></div></div>`;
    const ws = (sess.length ? [...new Set(sess)].map((id) => BY.get(id)) : fresh8()).slice(0, 6);
    return `<div class="card">${start ? '' : `<p class="kind k-learned"><span aria-hidden="true">🎉</span> ${esc(tr('wellDone', opt.name))}</p>`}<p class="ru">${start ? tr('hello') : tasks().every((t) => t[0]) ? tr('allDone') : tr('sessionDone')}</p>${praise()}<p>${tr('todayTotal', d.n, d.r)} ${n ? tr('waiting', n) : ''} ${low() ? tr('pausedText') : ''}</p>
  ${ws.length ? `<form id="own"><label>${tr('writeSentences')} <span lang="en">${ws.map((c) => esc(c.word)).join(', ')}</span><textarea id="txt" rows="4" lang="en"></textarea></label><p style="margin-top:8px"><button class="pri">${lab('saveCheck')}</button></p><p id="fix" class="note" style="white-space:pre-wrap;margin-top:10px" hidden></p></form>` : ''}
  <div class="row end">${learn().length ? `<button class="out" data-a="talk">${lab('talk')}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 17 7M9 7h8v8"/></svg></button>` : ''}${canTest() ? `<button data-a="test">${lab('test')}</button>` : ''}${s0 != null ? `<button data-quick="${s0}">${tr('checkNext', setName(s0))}</button>` : ''}${!n && free ? `<button data-a="more">${lab('moreWords')}</button>` : ''}${n ? `<button class="pri" data-a="study">${lab('revise')}</button>` : ''}</div></div>`;
  }
  function answer(a) {
    const it = q[0],
      c = BY.get(it.id),
      res = checkAnswer(a, c, SYNONYMS);
    if (res === 'synonym') {
      $('hint').hidden = false;
      $('hint').textContent = tr('synonym', a.trim(), formInExample(c)[0].toLowerCase());
      $('ans').select();
      return;
    }
    let g = 1,
      t = '';
    if (res === 'right') {
      g = it.hint ? 2 : 3;
      if (it.hint) t = tr('withHint');
    } else if (res === 'almost' && !it.test) {
      g = 2;
      t = tr('oneLetter');
    }
    shown = { g, t, a: a.trim() };
    today();
  }
  function grade(g) {
    const it = q[0],
      c = BY.get(it.id);
    undo = it.test ? null : JSON.stringify({ q, done, P, L, recent, sess });
    q.shift();
    if (it.test) {
      it.res = g > 1;
      done++;
      sess.push([c.id, g > 1]);
      if (g === 1) {
        P[c.id].due = T();
        put('p', P);
      }
      if (!q.length) {
        tests.push({
          d: T(),
          ok: sess.filter((x) => x[1]).length,
          of: sess.length,
          miss: sess.filter((x) => !x[1]).map((x) => x[0]),
        });
        put('tests', tests);
      }
    } else {
      if (it.rate) {
        const d = day();
        if (P[c.id]) {
          d.r++;
          if (g > 1) d.ok++;
          recent.push(g > 1 ? 1 : 0);
          recent = recent.slice(-40);
        } else d.n++;
        const seed = ((c.id.charCodeAt(0) * 7) % 11) / 11;
        P[c.id] = { ...step(P[c.id], g, T(), seed) };
        if (g === 1) P[c.id].known = false;
        sess.push(c.id);
        put('p', P);
        put('log', L);
        put('recent', recent);
      }
      if (g === 1) q.splice(Math.min(3, q.length), 0, { id: c.id, k: it.k, first: it.first });
      else {
        done++;
        if (it.first) q.splice(Math.min(3, q.length), 0, { id: c.id, k: 'type', rate: 1 });
      }
    }
    shown = null;
    today();
  }

  // ---------- использование слов
  function scan() {
    let n = 0;
    try {
      for (const t of JSON.parse(localStorage.talk_past || '[]')) {
        const said = t.text
          .split('\n')
          .filter((l) => l.startsWith('Learner:'))
          .join(' ');
        for (const c of learn())
          if (!used[c.id] && usedInText(said, c)) {
            used[c.id] = T();
            n++;
          }
      }
    } catch {}
    if (n) put('used', used);
  }
  async function own() {
    const t = $('txt').value.trim(),
      fix = $('fix');
    if (!t) return;
    sents.push({ d: T(), t });
    sents = sents.slice(-300);
    put('sents', sents);
    const hit = learn().filter((c) => usedInText(t, c));
    for (const c of hit) used[c.id] ??= T();
    put('used', used);
    const x = day();
    if (hit.length) x.sn = (x.sn || 0) + t.split(/[.!?\n]+/).filter((z) => z.trim().split(/\s+/).length > 2).length;
    if (x.sn >= 2) x.u = 1;
    put('log', L);
    mark();
    reach();
    fix.hidden = false;
    const base = tr('saved', hit.length) + (news.length ? ' ' + news.map((n) => n[0] + '!').join(' ') : '');
    news = [];
    let key;
    try {
      key = JSON.parse(localStorage.talk_key || 'null');
    } catch {}
    if (!key) {
      fix.textContent = base + ' ' + tr('needKey');
      return;
    }
    fix.textContent = base + ' ' + tr('checking');
    try {
      const r = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `You are an English teacher. An A2 learner wrote:\n<text>${t.slice(0, 2000)}</text>\nReply in ${tr('aiLanguage')}, plain text without markdown, under 80 words: first the corrected English version, then each real mistake in one short line. If there are no mistakes, say so.`,
                  },
                ],
              },
            ],
          }),
        },
      );
      if (!r.ok) throw 0;
      const j = await r.json();
      fix.textContent =
        base +
        '\n\n' +
        j.candidates[0].content.parts
          .filter((p) => !p.thought)
          .map((p) => p.text || '')
          .join('');
    } catch {
      fix.textContent = base + ' ' + tr('checkFailed');
    }
  }
  const fresh8 = () =>
    learn()
      .filter((c) => !used[c.id] && !P[c.id].known)
      .sort((a, b) => P[b.id].last - P[a.id].last)
      .slice(0, 8);
  function talk() {
    const ws = fresh8();
    let o = {};
    try {
      o = JSON.parse(localStorage.talk_opts || '{}');
    } catch {}
    const first = !o.level;
    o.words = [...new Set(ws.map((c) => c.word))].join('\n');
    if (first) o.level = 'A2';
    if (!o.help) o.help = 'Russian';
    try {
      localStorage.talk_opts = JSON.stringify(o);
    } catch {}
    location.href = 'index.html';
  }

  // ---------- страницы
  // ---------- слова: страницы words, all, set/<id>, cards/<id или all>, word/<id>
  const SPEAKER =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const STAGES = ['new', 'learning', 'learned', 'active'];
  const NO_FILTERS = { q: '', set: '', level: '', stage: '', pos: '', sort: 'sets' };
  let filters = { ...NO_FILTERS },
    hideRu = false,
    shownRows = 60,
    neighbors = []; // ids of the last list, for «previous / next» on a word page
  const decks = new Map(); // where the learner stopped in each deck
  const inSet = (id) => WORDS.filter((c) => c.set === id);
  const wordRoute = (c) => 'word/' + encodeURIComponent(c.id);
  const backLink = (parent, text) => `<button class="quiet up" data-a="up" data-parent="${parent}">‹ ${text}</button>`;
  const progressBar = (n, of) =>
    `<span class="pbar" aria-hidden="true"><i style="width:${(n / of) * 100}%"></i></span>`;

  function words() {
    const current = freshAll()[0]?.set;
    const tile = (s) => {
      const a = inSet(s.id),
        n = a.filter((c) => P[c.id]).length;
      return `<button class="tile ${s.id === current ? 'on' : ''}" data-go="set/${s.id}"><span class="tic" aria-hidden="true">${s.icon || '📁'}</span><b>${esc(topicName(s))}</b>${s.id === current ? `<span class="current"><span aria-hidden="true">📍</span> ${tr('currentTopic')}</span>` : ''}<span class="mut small">${n === a.length ? '✅ ' : ''}${tr('of', n, a.length)}</span>${progressBar(n, a.length)}</button>`;
    };
    const levels = [...new Set(SETS.map((s) => s.level))];
    $('pg').innerHTML =
      `<section><button class="pri wide" data-go="all">${lab('allWords')}<small>${tr('allWordsHint')}, ${tr('cards', WORDS.length)}</small></button></section>${levels
        .map(
          (l) =>
            `<section><h2>${tr('topics', l)}</h2><div class="tiles">${SETS.filter((s) => s.level === l)
              .map(tile)
              .join('')}</div></section>`,
        )
        .join('')}`;
  }

  const wordRow = (c) =>
    `<div class="wr"><button class="wm" data-go="${esc(wordRoute(c))}"><span class="wp" aria-hidden="true">${c.picture}</span><span lang="en"><b>${esc(c.word)}</b> <span class="mut small">/${esc(c.ipa)}/</span></span></button><button class="ws" data-say="${esc(c.word)}" aria-label="${tr('listen')}: ${esc(c.word)}">${SPEAKER}</button><div class="wt">${hideRu ? `<button class="quiet" data-reveal="${esc(c.id)}">${lab('showTranslation')}</button>` : `<span>${esc(c.russian)}</span>`}${chip(stage(c))}</div></div>`;
  const hideButton = () =>
    `<button data-a="hideRu" aria-pressed="${hideRu}">${hideRu ? lab('showAll') : lab('hideAll')}</button>`;

  function setPage(id) {
    const s = setOf(id),
      a = inSet(id),
      n = a.filter((c) => P[c.id]).length,
      current = freshAll()[0]?.set === id;
    neighbors = a.map((c) => c.id);
    $('pg').innerHTML =
      `<section>${backLink('words', tr('words'))}<h2><span aria-hidden="true">${s.icon || ''}</span> ${esc(topicName(s))} <span class="mut" style="font-weight:400">${s.level}</span></h2><div class="row chips">${STAGES.slice(
        1,
      )
        .map((x) => `${chip(x)}<b>${a.filter((c) => stage(c) === x).length}</b>`)
        .join(
          '',
        )}</div>${current ? `<p class="note small" style="margin:10px 0"><span aria-hidden="true">📍</span> ${tr('currentTopicText')}</p>` : ''}<p class="mut small" style="margin-top:10px">${tr('started', n, a.length)}</p>${progressBar(n, a.length)}<div class="row" style="margin-top:14px"><button class="pri" data-go="cards/${id}">${lab('openCards')}</button>${n < a.length ? `<button data-quick="${id}">${lab('quickCheck')}</button>${current ? '' : `<button data-first="${id}">${lab('learnTopic')}</button>`}` : ''}</div></section><section><div class="row" style="justify-content:space-between"><h2 style="margin:0">${tr('list')}</h2>${hideButton()}</div>${tip(tr('tapWord'))}${a.map(wordRow).join('')}</section>`;
  }

  const fold = (s) => s.toLowerCase().replace(/ё/g, 'е').trim();
  function found() {
    const f = filters,
      q = fold(f.q);
    const a = WORDS.filter(
      (c) =>
        (!f.set || c.set === f.set) &&
        (!f.level || setOf(c.set).level === f.level) &&
        (!f.stage || (f.stage === 'hard' ? P[c.id]?.l >= 3 : stage(c) === f.stage)) &&
        (!f.pos || c.pos === f.pos) &&
        (!q || fold(c.word).includes(q) || fold(c.russian).includes(q)),
    );
    const place = new Map(SETS.map((s, i) => [s.id, i]));
    const begins = (c) => (fold(c.word).startsWith(q) || fold(c.russian).startsWith(q) ? 0 : 1);
    return a.sort(
      (x, y) =>
        (q ? begins(x) - begins(y) : 0) ||
        (f.sort === 'az' ? x.word.localeCompare(y.word, 'en') : place.get(x.set) - place.get(y.set)),
    );
  }
  function allPage() {
    const select = (id, label, options) =>
      `<label class="small">${label}<select id="f-${id}">${options.map(([v, t]) => `<option value="${v}" ${v === filters[id] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    $('pg').innerHTML =
      `<section>${backLink('words', tr('words'))}<h2>${tr('allWords')}</h2><input id="f-q" type="search" placeholder="${tr('searchHint')}" aria-label="${tr('search')}" autocomplete="off" value="${esc(filters.q)}"><div class="filters">${select(
        'set',
        tr('topic'),
        [['', tr('allTopics')], ...SETS.map((s) => [s.id, setName(s.id)])],
      )}${select('level', tr('level'), [['', tr('any')], ...[...new Set(SETS.map((s) => s.level))].map((l) => [l, l])])}${select(
        'stage',
        tr('status'),
        [['', tr('any')], ...[...STAGES, 'hard'].map((x) => [x, tr('stage')[x]])],
      )}${select('pos', tr('partOfSpeech'), [['', tr('any')], ...Object.entries(tr('pos'))])}${select(
        'sort',
        tr('order'),
        [
          ['sets', tr('byTopic')],
          ['az', tr('az')],
        ],
      )}</div><div id="list" aria-live="polite"></div></section>`;
    list();
  }
  function list() {
    const a = found(),
      changed = Object.keys(NO_FILTERS).some((k) => k !== 'sort' && filters[k]);
    neighbors = a.map((c) => c.id);
    $('list').innerHTML =
      `<div class="row" style="margin:14px 0 4px"><b style="margin-right:auto">${tr('cards', a.length)}</b>${changed ? `<button class="quiet" data-a="clear">${tr('clear')}</button>` : ''}${a.length ? `<button data-go="cards/all">${lab('cardsShort')}</button>${hideButton()}` : ''}</div>${a.slice(0, shownRows).map(wordRow).join('') || `<p class="mut" style="padding:16px 0">${tr('nothing')}</p>`}${a.length > shownRows ? `<p style="padding-top:14px"><button data-a="wide">${tr('showMore')} <span aria-hidden="true">↓</span></button></p>` : ''}`;
  }

  const dictionaryLink = (c) =>
    `<a style="color:var(--link)" target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english-russian/${encodeURIComponent(c.word.replace(/ /g, '-'))}">${tr('allMeanings')}</a>`;
  function wordPage(id) {
    const c = BY.get(id),
      p = P[id],
      i = neighbors.indexOf(id),
      days = p && p.due - T();
    const step = (k, text) =>
      neighbors[k]
        ? `<button data-replace="${esc(wordRoute(BY.get(neighbors[k])))}">${text}</button>`
        : '<span></span>';
    $('pg').innerHTML =
      `<section>${backLink('set/' + c.set, tr('back'))}<div class="wordpage">${pic(c)}${en(c)}${snd(c)}<p class="ru">${esc(c.russian)}</p><p lang="en">${esc(c.definition)}</p><div><p class="sent" lang="en">${cz(c, 1)}</p><p class="mut">${esc(c.exampleRu)}</p></div><p class="note small">${c.note ? esc(c.note) + '<br>' : ''}${dictionaryLink(c)}</p>${otherMeanings(c, true)}<div>${chip(stage(c))}<p class="small mut" style="margin-top:6px">${p ? tr('wordStatus', tr('stage')[stage(c)], p.n, p.l, days) : tr('notStarted')}</p></div><button class="quiet" style="justify-self:start" data-go="set/${c.set}">${tr('inTopic', setName(c.set))}${ARROW}</button></div>${i >= 0 && neighbors.length > 1 ? `<div class="g" style="grid-template-columns:1fr 1fr;margin-top:16px">${step(i - 1, '‹ ' + tr('previousWord'))}${step(i + 1, tr('nextWord') + ' ›')}</div>` : ''}</section>`;
  }

  function cardsPage(id) {
    const a = id === 'all' ? found() : inSet(id),
      d = decks.get(id) || { i: 0, rev: false, turn: false };
    decks.set(id, d);
    deck = Object.assign(d, { a, id });
    d.i = Math.min(d.i, Math.max(0, a.length - 1));
    neighbors = a.map((c) => c.id);
    if (!a.length) return go('all', true);
    cards();
  }
  function cards() {
    const c = deck.a[deck.i],
      russian = deck.rev !== deck.turn,
      parent = deck.id === 'all' ? 'all' : 'set/' + deck.id;
    $('pg').innerHTML =
      `<section>${backLink(parent, deck.id === 'all' ? tr('allWords') : esc(topicName(setOf(deck.id))))}<div class="meter" style="color:inherit"><span>${tr('of', deck.i + 1, deck.a.length)}</span>${progressBar(deck.i + 1, deck.a.length)}</div><div class="card deck" data-tap="over" data-swipe>${russian ? back(c) : `${front(c)}${snd(c)}`}<div class="end" style="display:grid;gap:8px">${tip(tr('swipeCard'))}<button class="pri" data-a="over">${russian ? lab('showEnglish') : lab('showTranslation')}</button><div class="g" style="grid-template-columns:1fr 1fr"><button data-a="prev" ${deck.i ? '' : 'disabled'}>‹ ${tr('previousWord')}</button><button data-a="nextc" ${deck.i < deck.a.length - 1 ? '' : 'disabled'}>${tr('nextWord')} ›</button></div></div></div><div class="row" style="margin-top:12px"><button class="quiet" data-a="rev"><span aria-hidden="true">🔄</span> ${tr('startWith', deck.rev)}</button><button class="quiet" data-go="${esc(wordRoute(c))}">${tr('more')}${ARROW}</button></div></section>`;
  }

  // ---------- pronunciation: groups, lessons and practice
  const lessonsOf = () => SOUNDS.flatMap((g) => g.lessons),
    lessonBy = (id) => lessonsOf().find((l) => l.id === id),
    groupBy = (id) => SOUNDS.find((g) => g.id === id),
    groupOf = (l) => SOUNDS.find((g) => g.lessons.includes(l)),
    text = (x) => x[language] ?? x.en,
    clean = (x) => x.replace(/[\[\]]/g, '').replace(/’/g, "'"),
    marked = (x) => esc(x).replace(/\[(.+?)\]/g, '<u>$1</u>'),
    ipaOf = (x) => (x[1] ? `<span class="mut small">/${esc(x[1])}/</span>` : ''),
    lessonName = (l) => (l.sound ? `/${l.sound}/` : text(l.title)),
    canPractise = (l) => !!(l.pairs || l.sort);
  // The lessons that matter most come first, then the rest in the order of the file
  const nextLesson = (except) => {
    const open = lessonsOf().filter((l) => !soundsDone[l.id] && l.id !== except);
    return open.find((l) => l.first) || open[0];
  };
  const wordButton = (w) =>
    `<button class="sw" data-say="${esc(clean(w[0]))}" lang="en"><span>${marked(w[0])}</span>${ipaOf(w)}<span class="spk" aria-hidden="true">🔊</span></button>`;
  const slowButton = () =>
    `<button class="quiet" data-a="slowSounds" aria-pressed="${slow}">${slow ? lab('normalSpeed') : lab('slowSpeed')}</button>`;
  // "aɪ" must not count as "ɪ", so a transcription is split into whole sounds first
  const SOUND = /ɜːr|ɑːr|ɔːr|eɪ|aɪ|ɔɪ|aʊ|oʊ|tʃ|dʒ|[iuɑɔ]ː|[a-zæʌʊəɪθðŋʃʒɡ]/g;
  const hasSound = (c, x) => !c.word.includes(' ') && (c.ipa.match(SOUND) || []).includes(x);

  function sounds(id) {
    const l = lessonBy(id);
    if (l) return soundLesson(l);
    drill = null;
    if (id) return soundGroup(groupBy(id));
    const all = lessonsOf(),
      n = all.filter((x) => soundsDone[x.id]).length,
      next = nextLesson();
    $('pg').innerHTML =
      `<section><h2>${tr('soundsTitle')}</h2><p class="mut">${tr('soundsText')}</p><p class="small" style="margin:12px 0 4px">${tr('lessonsDone', n, all.length)}</p>${progressBar(n, all.length)}${next ? `<button class="pri wide" style="margin-top:16px" data-go="sounds/${next.id}">${tr(n ? 'nextLesson' : 'firstLesson')}${ARROW}<small>${esc(lessonName(next))}, ${esc(text(groupOf(next).name))}</small></button>` : `<p style="margin-top:12px"><b>${tr('allLessonsDone')}</b></p>`}</section><section><h2>${tr('soundTopics')}</h2><div class="tiles">${SOUNDS.map(
        (g) => {
          const d = g.lessons.filter((x) => soundsDone[x.id]).length;
          return `<button class="tile" data-go="sounds/${g.id}"><span class="tic" aria-hidden="true">${g.icon || '🔊'}</span><b>${esc(text(g.name))}</b><span class="mut small">${tr('of', d, g.lessons.length)}</span>${progressBar(d, g.lessons.length)}</button>`;
        },
      ).join('')}</div></section>`;
  }
  function soundGroup(g) {
    const status = (l) =>
      soundsDone[l.id]
        ? `<span class="ok small">✓ <span class="${l.sound ? 'sr' : ''}">${tr('lessonDone')}</span></span>`
        : l.first
          ? `<span class="current hot"><span aria-hidden="true">⭐</span> ${tr('important')}</span>`
          : '';
    const tile = (l) => {
      const w = l.rules[0].words[0][0];
      return `<button class="tile snt" data-go="sounds/${l.id}"><b class="phon">/${l.sound}/</b><span lang="en" class="exw">${marked(w)}</span>${status(l)}</button>`;
    };
    const row = (l) =>
      `<button class="lrow" data-go="sounds/${l.id}"><b>${esc(text(l.title))}</b><span class="mut small" lang="en">${l.rules
        .flatMap((r) => r.words.slice(0, l.rules.length > 1 ? 1 : 3))
        .slice(0, /[.?!]$/.test(l.rules[0].words[0][0].replace(/\]/g, '')) ? 1 : 3)
        .map((w) => esc(clean(w[0]).replace(/'/g, '’')))
        .join(', ')}</span>${status(l)}</button>`;
    const one = g.lessons.filter((l) => l.sound),
      rest = g.lessons.filter((l) => !l.sound);
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${esc(text(g.name))}</h2><p class="mut small" style="margin-bottom:14px">${tr('importantNote')}</p>${one.length ? `<div class="tiles">${one.map(tile).join('')}</div>` : ''}${rest.length ? `<div class="lrows">${rest.map(row).join('')}</div>` : ''}</section>`;
  }
  function soundLesson(l) {
    if (drill?.id !== l.id) drill = null;
    const g = groupOf(l),
      next = nextLesson(l.id),
      mine = l.sound
        ? WORDS.filter((c) => hasSound(c, l.sound))
            .sort((a, b) => !!P[b.id] - !!P[a.id])
            .slice(0, 8)
        : [];
    const rules = l.rules
      .map(
        (r) =>
          `<div class="rule">${r.name ? `<h3>${esc(text(r.name))}</h3>` : ''}<div class="row">${r.words.map(wordButton).join('')}</div></div>`,
      )
      .join('');
    const pairs = l.pairs
      ? `<section><h2>${tr('difference')}</h2><div class="prs">${l.pairs.map(([a, b]) => `<div>${wordButton(a)}${wordButton(b)}</div>`).join('')}</div></section>`
      : '';
    $('pg').innerHTML =
      `<section>${backLink('sounds/' + g.id, esc(text(g.name)))}<h2 class="${l.sound ? 'phon' : ''}">${esc(lessonName(l))}</h2><p>${esc(text(l.tip)).replace(/\/[^/\s]+\/|-\w+/g, '<span class="nb">$&</span>')}</p><p class="mut small" style="margin:14px 0 0">${tr('tapToListen')} ${slowButton()}</p>${rules}</section>${pairs}${mine.length ? `<section><h2>${tr('yourWords')}</h2><div class="row">${mine.map((c) => wordButton([c.word, c.ipa])).join('')}</div></section>` : ''}<section id="drill">${drillView(l)}</section>${next ? `<section><button class="wide" data-go="sounds/${next.id}">${tr('nextLesson')}${ARROW}<small>${esc(lessonName(next))}, ${esc(text(groupOf(next).name))}</small></button></section>` : ''}`;
  }

  // Practice: hear one word of a pair and choose it, or choose the rule that a word follows
  const mixed = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [a[i], a[k]] = [a[k], a[i]];
    }
    return a;
  };
  function newDrill(l) {
    let items;
    if (l.sort) {
      const options = l.rules.map((r) => text(r.name)),
        take = (key) => mixed(l.rules.flatMap((r, right) => (r[key] || []).map((w) => ({ w, options, right }))));
      const extra = take('test');
      items = extra.length < 6 ? [...extra, ...take('words')] : extra;
    } else {
      const once = () =>
        mixed(l.pairs).map((p) => {
          const right = Math.random() < 0.5 ? 0 : 1;
          return { w: p[right], pair: p, options: p.map((x) => esc(clean(x[0]).replace(/'/g, '’'))), right };
        });
      items = [...once(), ...once(), ...once()];
    }
    return { id: l.id, items: items.slice(0, 8), i: 0, ok: 0, picked: null };
  }
  function drillView(l) {
    const title = `<h2>${tr('practice')}</h2>`;
    if (!canPractise(l))
      return `${title}<p>${tr('repeatExamples')}</p><p style="margin-top:12px">${soundsDone[l.id] ? `<b class="ok">✓ ${tr('lessonDone')}</b>` : `<button class="pri" data-a="soundDone">${lab('markDone')}</button>`}</p>`;
    if (!drill)
      return `${title}<p>${tr(l.sort ? 'sortText' : 'pairText')}</p><p style="margin-top:12px"><button class="pri" data-a="drill">${lab(soundsDone[l.id] ? 'practiseAgain' : 'startPractice')}</button></p>`;
    const { items, i, ok, picked } = drill;
    if (i >= items.length) {
      const good = ok / items.length >= 0.75;
      return `${title}<p class="ru"><span aria-hidden="true">${good ? '🎉' : '💪'}</span> ${tr('of', ok, items.length)}</p><p>${tr(good ? 'drillGood' : 'drillAgain')}</p><p style="margin-top:12px"><button class="${good ? '' : 'pri'}" data-a="drill">${lab('practiseAgain')}</button></p>`;
    }
    const x = items[i],
      said = esc(clean(x.w[0])),
      written = esc(clean(x.w[0]).replace(/'/g, '’')),
      answered = picked !== null;
    return `${title}<p class="mut small">${tr('of', i + 1, items.length)}</p>${x.pair ? `<p><b>${tr('whichWord')}</b></p>` : `<p class="big" lang="en">${written}</p><p><b>${tr('whichRule')}</b></p>`}<p style="margin:10px 0"><button data-say="${said}" class="hear">${SPEAKER} ${tr('listen')}</button></p><div class="opts">${x.options
      .map((o, n) => {
        const mark = !answered ? '' : n === x.right ? '✓ ' : n === picked ? '✗ ' : '';
        return `<button data-pick="${n}" ${answered ? 'disabled' : ''} class="${mark ? (n === x.right ? 'yes' : 'no') : ''}">${mark}${x.pair ? o : esc(o)}</button>`;
      })
      .join(
        '',
      )}</div>${answered ? `<p class="note" style="margin-top:12px" role="status"><b class="${picked === x.right ? 'ok' : 'bad'}">${tr(picked === x.right ? 'right' : 'wrongPick')}</b> <span lang="en">${written}</span> ${ipaOf(x.w)}</p><p style="margin-top:12px"><button class="pri" data-a="drillNext">${tr(i + 1 < items.length ? 'next' : 'showResult')}${ARROW}</button></p>` : ''}`;
  }
  const lessonNow = () => lessonBy(parse(view).id);
  function drawDrill(focus) {
    $('drill').innerHTML = drillView(lessonNow());
    if (focus) $('drill').querySelector(focus)?.focus({ preventScroll: true });
  }
  const sayItem = () => {
    const x = drill?.items[drill.i];
    if (x) speak(clean(x.w[0]), slow ? 0.55 : 0.95);
  };
  function finishLesson(id) {
    soundsDone[id] = T();
    put('sounds', soundsDone);
  }
  function pick(n) {
    if (!drill || drill.picked !== null) return;
    drill.picked = n;
    if (n === drill.items[drill.i].right) drill.ok++;
    else sayItem();
    drawDrill('.pri');
  }
  function stats() {
    const t = T();
    let r = 0,
      ok = 0,
      days = 0,
      n = 0;
    for (let i = 0; i < 7; i++) {
      const x = L[t - i];
      if (x) {
        r += x.r;
        ok += x.ok;
        n += x.n;
        if (counted(x)) days++;
      }
    }
    const by = (s) => WORDS.filter((c) => stage(c) === s).length;
    return { r, pct: r ? Math.round((ok / r) * 100) : null, days, n, by, hard: learn().filter((c) => P[c.id].l >= 3) };
  }
  function report() {
    const s = stats(),
      x = tests.at(-1);
    return tr('report', {
      ...s,
      date: new Date().toLocaleDateString(language === 'en' ? 'en-GB' : language),
      learning: s.by('learning'),
      learned: s.by('learned'),
      active: s.by('active'),
      test: x,
      hard: s.hard.map((c) => c.word).join(', '),
    });
  }
  function progress() {
    if (learn().length) mark();
    const s = stats(),
      mx = Math.max(1, ...STAGES.slice(1).map(s.by)),
      bk = get('backup', 0);
    $('pg').innerHTML =
      `${tasksSection()}<section><h2>${tr('last7')}</h2><div class="nums"><div class="s-blue"><span aria-hidden="true">📅</span><b>${s.days}</b>${tr('studyDays')}</div><div class="s-learning"><span aria-hidden="true">✨</span><b>${s.n}</b>${tr('newWords')}</div><div class="s-learned"><span aria-hidden="true">🎯</span><b>${s.pct === null ? '–' : s.pct + '%'}</b>${tr('correct')}</div><div class="s-active"><span aria-hidden="true">📝</span><b>${tests.length ? tests.at(-1).ok + '/' + tests.at(-1).of : '–'}</b>${tr('lastTest')}</div></div><div class="row" style="margin-top:16px"><button class="pri" data-go="report">${lab('myReport')}</button><button data-a="test" ${canTest() ? '' : 'disabled'}>${lab('test')}</button></div><p class="mut small" style="margin-top:8px">${tr('testRule')}</p></section>
  <section><h2>${tr('stages')}</h2>${STAGES.slice(1)
    .map(
      (x) =>
        `<div class="bar">${chip(x)}<i class="c-${x}" style="width:${(s.by(x) / mx) * 100}%"></i><b>${s.by(x)}</b></div>`,
    )
    .join(
      '',
    )}<div class="bar">${chip('new')}<span></span><b>${s.by('new')}</b></div><p class="mut small" style="margin-top:10px">${tr('stagesText')}</p>${s.hard.length ? `<p style="margin-top:12px"><span aria-hidden="true">🔥</span> <b>${tr('hardWords')}</b> <span lang="en">${s.hard.map((c) => c.word).join(', ')}</span></p>` : ''}</section>
  <section><h2>${tr('goals')}</h2>${GOALS.map(([k, ls, f, txt]) => {
    const v = f(),
      nx = ls.find((n) => n > v),
      got = ls.filter((n) => n <= v).at(-1);
    return `<div style="margin-bottom:16px"><b><span aria-hidden="true">${{ s: '🌳', u: '💬', w: '🏆' }[k]}</span> ${tr('goalNames')[k]}: ${v}</b>${nx ? `<div style="height:12px;background:var(--soft);border-radius:9px;margin:6px 0;overflow:hidden"><i style="display:block;height:100%;width:${(v / nx) * 100}%;background:var(--${{ s: 'learned', u: 'active', w: 'learning' }[k]})"></i></div>` : ''}<span class="mut small">${nx ? tr('nextGoal', nx) : tr('goalsDone')}${got ? tr('reached', got) : ''}</span></div>`;
  }).join('')}<p class="mut small">${tr('goalsNote')}</p></section>
  <section><h2>${tr('backup')}</h2><p>${bk ? tr('lastBackup', new Date(bk).toLocaleDateString(language === 'en' ? 'en-GB' : language)) : tr('noBackup')} ${tr('backupText')}</p><div class="row" style="margin-top:12px"><button data-a="backup">${lab('saveBackup')}</button><button data-a="restore">${lab('restore')}</button><input id="file" type="file" accept=".json,application/json" hidden></div></section>`;
  }
  // ---------- report: js/report.js draws it, here are the numbers
  function reportCanvas() {
    const s = stats(),
      t = T(),
      locale = language === 'en' ? 'en-GB' : language,
      date = (back, o) => {
        const d = new Date();
        d.setDate(d.getDate() - back);
        return d.toLocaleDateString(locale, o);
      },
      long = { day: 'numeric', month: 'long', year: 'numeric' },
      item = (c) => ({ word: c.word, russian: c.russian }),
      theme = getComputedStyle(document.documentElement).getPropertyValue('--g').trim();
    return drawReport(
      {
        name: opt.name,
        dates: `${date(6, { day: 'numeric', month: 'long' })} – ${date(0, long)}`,
        days: [6, 5, 4, 3, 2, 1, 0].map((b) => ({
          label: tr('days')[(t - b + 3) % 7],
          n: L[t - b]?.n || 0,
          r: L[t - b]?.r || 0,
        })),
        studyDays: s.days,
        n: s.n,
        r: s.r,
        pct: s.pct,
        test: tests.at(-1),
        by: { learning: s.by('learning'), learned: s.by('learned'), active: s.by('active') },
        words: learn()
          .filter((c) => !P[c.id].known && t - P[c.id].at < 7)
          .map(item),
        hard: s.hard.map(item),
        totals: [
          [s.n + s.r, tr('reportAnswers')],
          [learn().length, tr('reportStarted')],
          [GOALS[2][2](), tr('goalNames').w.toLowerCase()],
          [Object.keys(soundsDone).length, tr('reportLessons')],
        ],
      },
      theme,
    );
  }
  function reportPage() {
    $('pg').innerHTML =
      `<section>${backLink('progress', tr('progress'))}<h2>${tr('myReport')}</h2><p class="mut">${tr('reportText')}</p><div class="row" style="margin:14px 0 18px"><button class="pri" data-a="pdf">${lab('savePdf')}</button><button data-a="print">${lab('print')}</button><button data-a="report">${lab('sendText')}</button></div><div id="sheet"></div></section>`;
    const sheet = reportCanvas();
    sheet.setAttribute('role', 'img');
    sheet.setAttribute('aria-label', report());
    $('sheet').append(sheet);
  }
  // On paper the progress and report pages become the designed report, however printing was started
  addEventListener('beforeprint', () => {
    const page = parse(view).page,
      use = SETS.length && (page === 'progress' || page === 'report');
    document.body.classList.toggle('printing', !!use);
    $('print').hidden = !use;
    $('print').replaceChildren(...(use ? [reportCanvas()] : []));
  });
  addEventListener('afterprint', () => {
    document.body.classList.remove('printing');
    $('print').hidden = true;
    $('print').replaceChildren();
  });

  // ---------- settings
  const THEMES = ['blue', 'green', 'violet', 'pink', 'orange', 'grey'];
  const choice = (key, value, inner, on, cls = '') =>
    `<button type="button" class="${cls}" data-opt="${key}" data-v="${value}" aria-pressed="${on}">${inner}</button>`;
  function colourPicker() {
    return `<div><p style="font-weight:600;margin-bottom:8px">${tr('colour')}</p><div class="swatches">${THEMES.map((x) => choice('theme', x, `<i data-theme="${x}" aria-hidden="true"></i>${tr('colours')[x]}`, (opt.theme || 'blue') === x, 'swatch')).join('')}</div></div>`;
  }
  function applyLook() {
    const root = document.documentElement;
    root.dataset.theme = THEMES.includes(opt.theme) ? opt.theme : 'blue';
    root.dataset.mode = opt.mode || 'auto';
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--g').trim();
  }
  function saveName(name) {
    opt.name = name.trim().slice(0, 30);
    put('opt', opt);
  }
  function settings() {
    $('pg').innerHTML =
      `<section><h2><span aria-hidden="true">👤</span> ${tr('yourName')}</h2><form id="nameform" class="row" style="flex-wrap:nowrap"><input id="name" maxlength="30" autocomplete="given-name" aria-label="${tr('yourName')}" value="${esc(opt.name || '')}"><button class="pri">${tr('save')}</button></form><p class="mut small" style="margin-top:8px">${tr('nameNote')}</p></section>
  <section><h2><span aria-hidden="true">🎨</span> ${tr('appearance')}</h2>${colourPicker()}<div class="seg" style="margin-top:16px">${['auto', 'light', 'dark'].map((x) => choice('mode', x, `<span aria-hidden="true">${{ auto: '📱', light: '☀️', dark: '🌙' }[x]}</span> ${tr('modes')[x]}`, (opt.mode || 'auto') === x)).join('')}</div></section>
  <section><h2><span aria-hidden="true">🌐</span> ${tr('language')}</h2><div class="seg">${Object.entries(LANGUAGES)
    .map(([k, name]) => choice('lang', k, name, language === k))
    .join('')}</div></section>
  <section><h2><span aria-hidden="true">🎯</span> ${tr('plan')}</h2><label>${tr('perDay')}<select id="perday">${[3, 4, 5, 6, 8, 10].map((n) => `<option ${n === opt.day ? 'selected' : ''}>${n}`).join('')}</select></label><p class="mut small" style="margin-top:8px">${tr('planText', opt.day * 5)}</p></section>`;
  }
  function help() {
    $('pg').innerHTML =
      `<section><h2>${tr('help')}</h2><p class="mut" style="margin-bottom:14px">${tr('helpText')}</p>${HELP[language].map(([t, b], i) => `<details ${i ? '' : 'open'}><summary>${t}</summary><div>${b}</div></details>`).join('')}<p style="margin-top:16px"><button class="pri" data-go="today">${tr('toLesson')}${ARROW}</button></p></section>`;
  }
  // The fixed part of the page and the chosen interface language
  function applyLanguage() {
    language = opt?.lang in LANGUAGES ? opt.lang : 'en';
    document.documentElement.lang = language;
    document.title = tr('title');
    document.querySelectorAll('[data-t]').forEach((e) => (e.textContent = tr(e.dataset.t)));
    document.querySelector('nav').setAttribute('aria-label', tr('sections'));
    $('lang').innerHTML = Object.entries(LANGUAGES)
      .map(([k, name]) => `<option value="${k}" title="${name}" ${k === language ? 'selected' : ''}>${k.toUpperCase()}`)
      .join('');
    $('lang').setAttribute('aria-label', tr('language'));
    document.querySelectorAll('[data-label]').forEach((e) => {
      e.setAttribute('aria-label', tr(e.dataset.label));
      e.title = tr(e.dataset.label);
    });
  }

  // ---------- переходы: адрес после # хранит открытую страницу, поэтому работает кнопка «Назад» телефона
  const PAGE = {
    words,
    all: allPage,
    set: setPage,
    cards: cardsPage,
    word: wordPage,
    sounds,
    progress,
    report: reportPage,
    settings,
    help,
  };
  const scrolls = new Map();
  function parse(route) {
    const [page, ...rest] = route.split('/');
    let id = '';
    try {
      id = decodeURIComponent(rest.join('/'));
    } catch {}
    return { page, id };
  }
  function exists(route) {
    const { page, id } = parse(route);
    if (page === 'set') return !!setOf(id);
    if (page === 'cards') return id === 'all' || !!setOf(id);
    if (page === 'word') return BY.has(id);
    if (page === 'sounds') return !id || !!groupBy(id) || !!lessonBy(id);
    return page === 'today' || page in PAGE;
  }
  function show() {
    const { page, id } = parse(view),
      tab = ['all', 'set', 'cards', 'word'].includes(page) ? 'words' : page === 'report' ? 'progress' : page;
    document
      .querySelectorAll('nav button,#helpb,#setb')
      .forEach((b) =>
        b.dataset.go === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
      );
    $('stage').hidden = page !== 'today';
    $('pg').hidden = page === 'today';
    page === 'today' ? today() : PAGE[page](id);
  }
  function go(route, replace) {
    if (!exists(route)) route = 'words';
    scrolls.set(view, scrollY);
    const n = history.state?.n || 0;
    if (route !== view) history[replace ? 'replaceState' : 'pushState']({ n: replace ? n : n + 1 }, '', '#' + route);
    view = route;
    show();
    scrollTo(0, 0);
  }
  addEventListener('popstate', () => {
    if (!SETS.length) return;
    scrolls.set(view, scrollY);
    const route = location.hash.slice(1) || 'today';
    view = exists(route) ? route : 'today';
    show();
    scrollTo(0, scrolls.get(view) || 0);
  });
  async function send(text, file) {
    const d = file ? { files: [file] } : { text };
    if (navigator.share && (!file || navigator.canShare?.(d)) && matchMedia('(pointer:coarse)').matches) {
      try {
        await navigator.share(d);
        return true;
      } catch (e) {
        if (e.name === 'AbortError') return false;
      }
    }
    if (file) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 9000);
      return true;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(tr('copied'));
    } catch {
      toast(tr('copyFailed'));
    }
  }
  const act = {
    reload() {
      location.reload();
    },
    toggle() {
      shown = shown ? null : {};
      today();
    },
    peek() {
      shown = {};
      today();
    },
    turn() {
      shown = shown ? null : {};
      today();
    },
    met() {
      const it = q.shift();
      undo = null;
      shown = null;
      q.splice(Math.min(2, q.length), 0, { id: it.id, k: 'flip', first: 1 });
      today();
    },
    knew() {
      undo = JSON.stringify({ q, done, P, L, recent, sess });
      const id = q.shift().id;
      P[id] = { ...step(null, 4, T(), (id.charCodeAt(0) % 7) / 7), known: true };
      put('p', P);
      const inq = new Set(q.map((x) => x.id)),
        n = freshAll().find((c) => !inq.has(c.id));
      if (n) q.push({ id: n.id, k: 'intro' });
      shown = null;
      today();
    },
    no() {
      undo = JSON.stringify({ q, done, P, L, recent, sess });
      q.shift();
      done++;
      shown = null;
      today();
    },
    yes() {
      undo = JSON.stringify({ q, done, P, L, recent, sess });
      const id = q.shift().id;
      P[id] = { ...step(null, 4, T(), (id.charCodeAt(0) % 7) / 7), known: true };
      put('p', P);
      done++;
      shown = null;
      today();
    },
    hint() {
      const it = q[0],
        w = formInExample(BY.get(it.id));
      it.hint = (it.hint || 0) + 1;
      $('hint').hidden = false;
      $('hint').textContent = [...w].map((k, i) => (i < it.hint ? k : '·')).join(' ');
      $('ans').focus();
    },
    give() {
      answer('');
    },
    undo() {
      const u = JSON.parse(undo);
      ({ q, done, P, L, recent, sess } = u);
      undo = null;
      shown = null;
      put('p', P);
      put('log', L);
      put('recent', recent);
      today();
    },
    study() {
      extra = 0;
      build();
      go('today');
    },
    more() {
      extra += 3 + Math.max(0, day().n - opt.day - extra, weekNew() - opt.day * 5 - extra);
      build();
      today();
    },
    test,
    talk,
    wide() {
      shownRows += 100;
      list();
    },
    hideRu() {
      hideRu = !hideRu;
      const y = scrollY;
      show();
      scrollTo(0, y);
    },
    clear() {
      filters = { ...NO_FILTERS, sort: filters.sort };
      shownRows = 60;
      allPage();
    },
    up(b) {
      if (history.state?.n) history.back();
      else go(b.dataset.parent, true);
    },
    slowSounds() {
      slow = !slow;
      const y = scrollY;
      show();
      scrollTo(0, y);
      document.querySelector('[data-a="slowSounds"]')?.focus({ preventScroll: true });
    },
    drill() {
      drill = newDrill(lessonNow());
      drawDrill('.hear');
      sayItem();
    },
    drillNext() {
      drill.i++;
      drill.picked = null;
      const end = drill.i >= drill.items.length;
      if (end && drill.ok / drill.items.length >= 0.75) finishLesson(drill.id);
      drawDrill(end ? 'button' : '.hear');
      if (!end) sayItem();
    },
    soundDone() {
      finishLesson(lessonNow().id);
      drawDrill();
    },
    over() {
      deck.turn = !deck.turn;
      cards();
    },
    nextc() {
      deck.i = Math.min(deck.i + 1, deck.a.length - 1);
      deck.turn = false;
      cards();
    },
    prev() {
      deck.i = Math.max(deck.i - 1, 0);
      deck.turn = false;
      cards();
    },
    rev() {
      deck.rev = !deck.rev;
      deck.turn = false;
      cards();
    },
    report() {
      send(report());
    },
    print() {
      print();
    },
    async pdf() {
      const name = `English-report-${new Date().toLocaleDateString('sv')}.pdf`,
        file = new File([canvasToPdf($('sheet').firstChild)], name, { type: 'application/pdf' }),
        shares = navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches;
      if ((await send('', file)) && !shares) toast('✅ ' + tr('pdfSaved'));
    },
    skipName() {
      saveName('');
      today();
    },
    async backup() {
      const d = { app: 'english-words', version: 1 };
      for (const k of KEYS) d[k] = get(k, null);
      if (
        await send(
          '',
          new File([JSON.stringify(d)], 'english-words-' + new Date().toLocaleDateString('sv') + '.json', {
            type: 'application/json',
          }),
        )
      ) {
        put('backup', Date.now());
        progress();
        toast(tr('checkFile'));
      }
    },
    restore() {
      $('file').click();
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) {
      // a tap on the card itself turns it over
      const card = e.target.closest('[data-tap]');
      if (card && !e.target.closest('a,input,textarea') && !String(getSelection())) act[card.dataset.tap]();
      return;
    }
    if (!SETS.length && b.dataset.a !== 'reload') return;
    const d = b.dataset;
    if (d.say) speak(d.say, d.slow || (slow && view.startsWith('sounds')) ? 0.55 : 0.95);
    else if (d.pick) pick(+d.pick);
    else if (d.opt) {
      const typed = $('name')?.value;
      opt[d.opt] = d.v;
      put('opt', opt);
      drill = null;
      if (d.opt === 'lang') applyLanguage();
      applyLook();
      const y = scrollY;
      show();
      if (typed !== undefined && $('name')) $('name').value = typed;
      scrollTo(0, y);
      document.querySelector(`[data-opt="${d.opt}"][data-v="${d.v}"]`)?.focus({ preventScroll: true });
    } else if (d.go) go(d.go);
    else if (d.g) grade(+d.g);
    else if (d.replace) go(d.replace, true);
    else if (d.reveal) {
      const text = document.createElement('span');
      text.textContent = BY.get(d.reveal).russian;
      b.replaceWith(text);
    } else if (d.quick) quick(d.quick);
    else if (d.first) {
      opt.first = d.first;
      put('opt', opt);
      build();
      show();
      toast(tr('topicChosen'));
    } else if (d.a) act[d.a](b);
  });
  // Swipe between the cards of a deck
  let touch = null;
  document.addEventListener(
    'touchstart',
    (e) => {
      const p = e.touches[0];
      touch = e.touches.length === 1 && e.target.closest('[data-swipe]') ? [p.clientX, p.clientY] : null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      if (!touch || parse(view).page !== 'cards') return;
      const p = e.changedTouches[0],
        dx = p.clientX - touch[0],
        dy = p.clientY - touch[1];
      touch = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) dx < 0 ? act.nextc() : act.prev();
    },
    { passive: true },
  );
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'try') {
      const a = $('ans').value;
      if (a.trim()) answer(a);
    } else if (e.target.id === 'own') own();
    else if (e.target.id === 'meet') {
      saveName($('name').value);
      today();
      scrollTo(0, 0);
    } else if (e.target.id === 'nameform') {
      saveName($('name').value);
      $('name').blur();
      toast(opt.name ? '👋 ' + tr('nameSaved', opt.name) : tr('nameRemoved'));
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'f-q') {
      filters.q = e.target.value;
      shownRows = 60;
      decks.delete('all');
      list();
    }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id.startsWith('f-') && t.tagName === 'SELECT') {
      filters[t.id.slice(2)] = t.value;
      shownRows = 60;
      decks.delete('all');
      list();
    } else if (t.id === 'lang') {
      if (!SETS.length) opt = load('opt', {});
      opt.lang = t.value;
      drill = null;
      put('opt', opt);
      applyLanguage();
      if (SETS.length) show();
    } else if (t.id === 'perday') {
      opt.day = +t.value;
      put('opt', opt);
      build();
      show();
    } else if (t.id === 'file') {
      const f = t.files[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.app !== 'english-words' || !d.p || typeof d.p !== 'object') throw 0;
        const newer = (a, b) => {
          const o = { ...a };
          for (const k in b) if (!o[k] || (b[k].n || 0) > (o[k].n || 0)) o[k] = b[k];
          return o;
        };
        const cp = P,
          cl = L;
        const look = opt;
        for (const k of KEYS) if (d[k] != null) put(k, d[k]);
        put('opt', { ...look, ...d.opt });
        put('p', newer(d.p, cp));
        const lg = { ...d.log };
        for (const k in cl) if (!lg[k] || cl[k].r + cl[k].n > lg[k].r + lg[k].n) lg[k] = cl[k];
        put('log', lg);
        read();
        applyLanguage();
        applyLook();
        build();
        progress();
        toast(tr('restored'));
      } catch {
        toast(tr('badFile'));
      }
    }
  });
  let opened = T();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && SETS.length && opened !== T()) {
      opened = T();
      extra = 0;
      build();
      show();
    }
  });
  navigator.storage?.persist?.().catch(() => {});

  // ---------- запуск
  async function start() {
    opt = load('opt', {});
    applyLanguage();
    applyLook();
    $('st').innerHTML = `<div class="card"><p class="ru">${tr('loading')}</p></div>`;
    try {
      const res = await fetch('content.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const content = await res.json();
      SETS = content.sets;
      WORDS = content.words;
      SOUNDS = content.sounds;
      SYNONYMS = content.synonyms;
      BY = new Map(WORDS.map((c) => [c.id, c]));
      const last = new Map();
      for (const c of WORDS) {
        const key = c.word.toLowerCase();
        if (last.has(key)) PREVIOUS.set(c.id, last.get(key));
        last.set(key, c);
      }
    } catch {
      $('st').innerHTML =
        `<div class="card"><p class="ru">${tr('notLoaded')}</p><p>${tr('notLoadedText')}</p><div class="end"><button class="pri" data-a="reload">${tr('tryAgain')}</button></div></div>`;
      return;
    }
    read();
    scan();
    build();
    if (!learn().length && !Object.keys(checked).length) q = [];
    history.scrollRestoration = 'manual';
    const route = location.hash.slice(1) || 'today';
    view = exists(route) ? route : 'today';
    history.replaceState({ n: 0 }, '', location.hash);
    show();
  }
  start();
}
