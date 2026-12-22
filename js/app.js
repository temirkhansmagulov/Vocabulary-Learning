// The app itself: screens, sessions and buttons. Content comes from content.json (see README).
{
  let SETS = [],
    LEVELS = [],
    WORDS = [],
    SOUNDS = {},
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
  let P, L, used, recent, tests, sents, opt, checked, miles, begun;
  function read() {
    P = get('p', {});
    L = get('log', {});
    used = get('used', {});
    recent = get('recent', []);
    tests = get('tests', []);
    sents = get('sents', []);
    opt = { day: 6, ...get('opt', {}) };
    checked = get('checked', {});
    miles = get('miles', {});
    begun = get('begun', {});
    drills = get('drills', []);
  }
  const mixd = (w) => {
    let h = 7;
    for (const k of w) h = (h * 31 + k.charCodeAt(0)) % 9973;
    return h;
  };
  const setOf = (id) => SETS.find((s) => s.id === id),
    topicName = (s) => s.name[language] ?? s.name.en,
    setName = (id) => topicName(setOf(id));
  // ---------- learning goals: opt.levels and opt.topics. Without them everything is chosen.
  const canChoose = () => LEVELS.filter((l) => l.choose).map((l) => l.id),
    myLevels = () => canChoose().filter((l) => !opt.levels || opt.levels.includes(l)),
    myTopics = () => {
      const a = (opt.topics || []).filter((id) => setOf(id));
      return a.length ? a : null; // null: all topics
    },
    levelRank = (c) => LEVELS.findIndex((l) => l.id === c.level);
  function levelFits(c) {
    const l = LEVELS.find((x) => x.id === c.level),
      as = l?.choose ? l.id : l?.with; // a level that can't be chosen yet is taught with another one
    return myLevels().includes(as);
  }
  const topicFits = (c) => !myTopics() || myTopics().includes(c.set),
    fits = (c) => levelFits(c) && topicFits(c),
    waiting = () => WORDS.filter((c) => !P[c.id] && fits(c));
  function toggleLevel(id) {
    const now = myLevels(),
      next = now.includes(id) ? now.filter((l) => l !== id) : [...now, id];
    if (!next.length) return toast(tr('oneLevel'));
    opt.levels = canChoose().filter((l) => next.includes(l));
    goalsChanged();
  }
  // "All topics" is one choice of its own: the first topic ticked replaces it, unticking the last one brings it back
  function toggleTopic(id) {
    const now = myTopics() || [],
      next = !id ? [] : now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    opt.topics = next.length && next.length < SETS.length ? next : undefined;
    goalsChanged();
  }
  function goalsChanged() {
    put('opt', opt);
  }
  // The weekly goal can change, and weeks that are over keep the goal they had
  const goalOf = (week) => {
      const from = Object.keys(opt.weekGoals || {})
        .map(Number)
        .filter((w) => w <= week);
      return from.length ? opt.weekGoals[Math.max(...from)] : 5;
    },
    weekGoal = () => goalOf(wk(T()));

  // A second meaning waits until the previous card with the same spelling is known or a week old.
  // If that card is outside the learner's goals, there is nothing to wait for.
  const tooEarly = (c) => {
    const before = PREVIOUS.get(c.id);
    if (!before) return false;
    const p = P[before.id];
    return p ? !p.known && T() - p.at < 7 : fits(before);
  };
  // New words: easier levels first, topics mixed
  const freshAll = () =>
    waiting()
      .filter((c) => !tooEarly(c))
      .sort((a, b) => stepOf(b.id) - stepOf(a.id) || levelRank(a) - levelRank(b) || mixd(a.id) - mixd(b.id));
  // How many steps of the lesson a new word has finished
  const stepOf = (id) => begun[id]?.k || 0;
  const day = () => (L[T()] ??= { n: 0, r: 0, ok: 0 });
  let view = 'today',
    q = [],
    done = 0,
    shown = null,
    sess = [],
    mode = 'home', // home, study, sentences, check, test
    lesson = null, // the lesson with new words, see «new words»
    taught = [], // words finished in this lesson
    speed = null, // the speed round
    muted = false, // no listening questions until the lesson ends
    undo = null,
    deck = null,
    drills = [],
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
  const hardWords = () => learn().filter((c) => isHard(P[c.id]));
  let tt;
  function toast(m) {
    $('toast').textContent = m;
    $('toast').hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => ($('toast').hidden = true), 4500);
  }

  // ---------- озвучка
  const onIphone =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Safari: ask for the kind of sound that silent mode doesn't mute. It may not help on every iPhone.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {}
  let stoppedAt = 0;
  let speaking = null; // also keeps the browser from throwing the phrase away before it is spoken
  function speak(t, rate = 0.95, again = false) {
    const S = window.speechSynthesis;
    if (!S) return toast(tr('noVoice'));
    const vs = S.getVoices(),
      us = vs.filter((v) => /en[-_]US/i.test(v.lang)),
      // the second try takes a voice stored on the device
      v =
        (again
          ? us.find((v) => v.localService && v.name !== speaking?.voice?.name)
          : us.find((v) => /samantha|google|natural|aria|jenny/i.test(v.name))) ||
        us[0] ||
        vs.find((v) => /^en/i.test(v.lang)),
      u = new SpeechSynthesisUtterance(t);
    u.lang = 'en-US';
    if (v) u.voice = v;
    u.rate = rate;
    let started = false;
    u.onstart = () => {
      started = true;
      if (onIphone && !opt.soundTip) {
        opt.soundTip = 1;
        put('opt', opt);
        toast('🔇 ' + tr('silentTip'));
      }
    };
    u.onend = () => (started = true);
    speaking = u;
    const start = () => {
      if (speaking !== u) return;
      if (S.paused) S.resume();
      S.speak(u);
      setTimeout(() => {
        if (started || speaking !== u) return;
        if (again) toast('🔇 ' + tr('soundFailed'));
        else speak(t, rate, true);
      }, 2500);
    };
    // Safari can lose a phrase that comes right after cancel(), so cancel only when needed and then wait a moment
    if (S.speaking || S.pending) {
      S.cancel();
      stoppedAt = Date.now();
    }
    const wait = stoppedAt + 150 - Date.now();
    if (wait > 0) setTimeout(start, wait);
    else start();
  }
  function hush() {
    speaking = null;
    stoppedAt = Date.now();
    window.speechSynthesis?.cancel();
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
    cantListen: '🔇',
    eraseLetter: '⌫',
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
    hideAll: '🙈',
    showAll: '👁️',
    talk: '💬',
    test: '📝',
    saveCheck: '💾',
    saveBackup: '⬇️',
    restore: '⬆️',
    restoreNow: '⬆️',
    slowSpeed: '🐢',
    normalSpeed: '🐇',
    practiseAgain: '🔁',
    practice: '🎯',
    wholeAlphabet: '▶️',
    myReport: '📄',
    savePdf: '📥',
    allWords: '🔍',
    undo: '↩️',
  };
  const lab = (key, ...a) => `<span class="em" aria-hidden="true">${EMOJI[key]}</span> ${tr(key, ...a)}`,
    ARROW = ' <span class="arr" aria-hidden="true">→</span>',
    chip = (k) => `<span class="chip s-${k}">${drawing(STATUS[k])} ${tr('stage')[k]}</span>`,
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
  // The two sides of a card in a deck
  const front = (c) =>
    `${pic(c)}${en(c)}<p lang="en">${esc(c.definition)}</p><p class="sent" lang="en">${cz(c, 1)}</p>`;
  const back = (c) => `${pic(c)}<p class="ru">${esc(c.russian)}</p><p class="sent">${esc(c.exampleRu)}</p>`;
  // Other cards with the same spelling. In lessons only meanings the learner has already started, as plain text;
  // while browsing all of them, as buttons.
  const sameSpelling = new Map(); // filled once, because comparing every word with every other is slow
  const siblings = (c) => {
    if (!sameSpelling.size)
      for (const x of WORDS) {
        const key = x.word.toLowerCase();
        sameSpelling.set(key, [...(sameSpelling.get(key) || []), x]);
      }
    return sameSpelling.get(c.word.toLowerCase()).filter((x) => x.id !== c.id);
  };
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
  const noNewText = () =>
    tr(WORDS.every((c) => P[c.id]) ? 'taskAllStarted' : waiting().length ? 'taskSoon' : 'taskNoMatch');
  function tasks() {
    const x = L[T()] || { n: 0, r: 0 },
      n = due().length,
      can = Math.max(0, Math.min(opt.day - x.n, freshAll().length)),
      hold = paused() && x.n < opt.day;
    return [
      [n === 0, n ? tr('taskRevise', n) : x.r ? tr('taskRevised') : tr('taskNothing')],
      [
        hold || can === 0,
        hold
          ? tr('taskPaused')
          : can
            ? tr('taskLearn', can)
            : !freshAll().length
              ? noNewText()
              : x.n
                ? tr('taskLearned')
                : tr('taskNoNew'),
      ],
      [!!x.u || talked(), x.u || talked() ? tr('taskUsed') : x.sn ? tr('taskUseOneMore') : tr('taskUse')],
    ];
  }
  function mark() {
    // засчитать день: 10 ответов или одна законченная задача
    const x = L[T()],
      t = tasks();
    if (!learn().length) return;
    const did = (x && (x.r + x.n >= 10 || x.u || x.h || (x.r && t[0][0]) || (x.n && x.n >= opt.day))) || talked();
    if (did && !day().c) {
      day().c = 1;
      put('log', L);
      toast('🎉 ' + tr('dayCounts'));
    }
  }
  const GOALS = [
    ['s', [10, 25, 50, 100, 250, 500, 1000], solid, (n) => tr('goalLearned', n)],
    ['u', [10, 25, 50, 100, 250, 500], () => Object.keys(used).length, (n) => tr('goalActive', n)],
    [
      'w',
      [1, 4, 12, 24, 52],
      () => Object.entries(weeks()).filter(([k, n]) => n >= goalOf(+k)).length,
      (n) => tr('goalWeeks', n),
    ],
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
    if (!learn().length || mode === 'check' || mode === 'test') return;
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
        : `<li><button data-do="${['rev', 'new', 'sentences'][i]}"><i aria-hidden="true"></i><span><span aria-hidden="true">${icons[i]}</span> ${l}</span><span class="arr" aria-hidden="true">›</span></button></li>`;
    const dot = (d, i) => {
      const y = counted(L[mon + i]);
      return `<span class="${y ? 'y' : ''} ${mon + i === t ? 'now' : ''}"><i>${y ? '✓' : ''}</i>${d}</span>`;
    };
    return `<section><h2>${tr('tasks')}</h2><ul class="tasks">${list.map(row).join('')}</ul>${list.every(([y]) => y) ? `<p class="note good" style="margin-top:14px"><span aria-hidden="true">🎉</span> <b>${tr('allDone')}</b></p>` : `<p style="margin-top:14px"><button class="pri" data-go="today">${tr('toToday')}${ARROW}</button></p>`}</section>
  <section><h2>${tr('thisWeek')}</h2><div class="wk" role="img" aria-label="${tr('weekLabel', w, weekGoal())}">${tr('days').map(dot).join('')}</div><p style="margin-top:12px">${w >= weekGoal() ? '🏆 ' + tr('weekDone') : tr('weekDays', w, weekGoal())}</p></section>`;
  }

  // ---------- план на день
  const low = () => recent.length >= 20 && recent.reduce((a, b) => a + b, 0) / recent.length < 0.8;
  const paused = () => due().length > Math.max(40, opt.day * 8) || low();
  // Back to the choice of what to do
  function build() {
    q = [];
    done = 0;
    sess = [];
    shown = null;
    undo = null;
    mode = 'home';
    clearTimeout(lessonTimer);
    clearTimeout(speedTimer);
    lesson = null;
    speed = null;
    taught = [];
    muted = false;
  }
  // The learner chooses: revise words, learn new ones or make sentences. More than the daily plan is always possible.
  function begin(what) {
    if (what === 'new' && !freshAll().length) return go('goals');
    build();
    mode = what === 'sentences' ? what : 'study';
    if (what === 'rev') q = due().map((c) => ({ id: c.id, k: P[c.id].n % 3 === 2 ? 'flip' : 'type' }));
    if (what === 'hard') startHard();
    if (what === 'speed' && learn().length >= SPEED.needs) speed = { ready: false };
    if (what === 'new') startLesson(freshAll().slice(0, opt.day - day().n > 0 ? opt.day - day().n : 3));
    if (mode === 'study' && !q.length && !lesson && !speed) mode = 'home';
    go('today');
    if (view === 'today') scrollTo(0, 0);
    sayQuestion();
  }
  // Quick check: one topic, or 50 words mixed from the learner's goals
  function quick(set) {
    build();
    const seen = (c) => checked['w:' + c.id];
    if (set) {
      const all = WORDS.filter((c) => c.set === set && !P[c.id]),
        mine = all.filter(levelFits);
      q = mine.length ? mine : all;
    } else {
      const by = LEVELS.filter((l) => l.choose).map((l) =>
        waiting()
          .filter(
            (c) =>
              [l.id, ...LEVELS.filter((x) => x.with === l.id && !x.choose).map((x) => x.id)].includes(c.level) &&
              !seen(c) &&
              !tooEarly(c),
          )
          .sort((a, b) => levelRank(a) - levelRank(b) || mixd(a.id) - mixd(b.id)),
      );
      q = [];
      while (q.length < 50 && by.some((a) => a.length))
        for (const a of by) if (a.length && q.length < 50) q.push(a.shift());
    }
    mode = 'check';
    q = q.map((c) => ({ id: c.id, k: 'check' }));
    checked[set || 'goals'] = 1;
    put('checked', checked);
    go('today');
  }
  const toCheck = () => freshAll().filter((c) => !checked['w:' + c.id]).length;
  function test() {
    build();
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
    go('today');
  }
  const canTest = () =>
    learn().filter((c) => !P[c.id].known).length >= 10 && (!tests.length || T() - tests.at(-1).d >= 6);

  function today() {
    wide();
    if (lesson) return drawLesson();
    if (speed) return drawSpeed();
    const it = q[0],
      c = it && BY.get(it.id),
      total = done + q.length,
      name = tr({ check: 'check', test: 'test' }[mode] || 'session');
    const m = total
      ? `<div class="meter"><span>${tr('counter', name, done, total)}</span><i><b style="width:${(done / total) * 100}%"></b></i>${undo ? `<button data-a="undo">${lab('undo')}</button>` : ''}<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">✕</button></div>`
      : '';
    // A greeting before the first card and after the last one, so it doesn't distract during the lesson
    const hi =
      mode === 'home' && !meeting()
        ? `<div class="hi"><p>${esc(tr('greeting', new Date().getHours(), opt.name))}</p>${opt.name === undefined ? `<button data-go="settings"><span class="em" aria-hidden="true">✏️</span> ${tr('askName')}</button>` : ''}</div>`
        : '';
    if (!it) {
      if ((mode === 'study' || mode === 'home') && learn().length) {
        mark();
        reach();
      }
      $('st').innerHTML =
        hi + (mode === 'home' || mode === 'sentences' ? '' : m) + (mode === 'sentences' ? sentences() : finish());
      news = [];
      credit();
      return;
    }
    let h;
    const due1 = (g) => {
      const n = step(P[c.id], g, T(), 0.5).due - T();
      return `<small>${tr('inDays', n)}</small>`;
    };
    if (it.k === 'check')
      h = `${kind('blue', '🤔', tr('quickCheck'))}${pic(c)}${en(c)}<p class="ru" ${shown ? '' : 'style="visibility:hidden" aria-hidden="true"'}>${esc(c.russian)}</p><div class="row"><button data-say="${esc(c.word)}">${lab('listen')}</button><button class="quiet" data-a="toggle">${shown ? lab('hideTranslation') : lab('showTranslation')}</button></div><p class="mut small">${tr('checkHint')}</p><div class="g end"><button class="no" data-a="no">${lab('dontKnowIt')}</button><button class="yes" data-a="yes">${lab('knowIt')}</button></div><button class="quiet" data-a="home">${tr('endCheck')}</button>`;
    else if (it.k === 'flip')
      h = shown
        ? `${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button class="no" data-g="1">${lab('forgot')}${due1(1)}</button><button class="yes" data-g="3">${lab('remembered')}${due1(3)}</button></div></div>`
        : `${kind('active', '🧠', tr('recall'))}${en(c)}<p class="sent" lang="en">${cz(c, 1)}</p><div class="end">${tip(tr('tapCard'))}</div><div class="row"><button class="pri" data-a="peek">${lab('showTranslation')}</button><button data-say="${esc(c.word)}">${lab('listen')}</button></div>`;
    else if (!shown) h = typeCard(c, it.test);
    else
      h = `<p class="verdict v${shown.g}"><b>${shown.g === 3 ? '✅ ' : shown.g === 2 ? '🟡 ' : '❌ '}${shown.g === 3 ? tr('right') : shown.g === 2 ? tr('almost') + ' ' + (shown.t || '') : tr('wrong')}</b>${shown.a && shown.g < 3 ? ` <span class="mut">${tr('youWrote', esc(shown.a))}</span>` : ''}</p>${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button class="pri" id="next" data-g="${shown.g}">${tr('next')}${ARROW}${it.test ? '' : due1(shown.g)}</button>${shown.g > 1 && !it.test ? `<button class="easy" data-g="4">${lab('tooEasy')}${due1(4)}</button>` : ''}</div></div>`;
    $('st').innerHTML = hi + m + `<div class="card" ${it.k === 'flip' && !shown ? 'data-tap="peek"' : ''}>${h}</div>`;
    credit();
    if (it.k === 'type') (shown ? $('next') : $('ans')).focus({ preventScroll: true });
  }
  function typeCard(c, isTest) {
    return `${kind('blue', '✍️', tr('writeIt'))}${pic(c)}<p class="ru">${esc(c.russian)} <span class="mut small" style="font-weight:400">${tr('pos')[c.pos]}</span></p>${isTest ? '' : `<div><p class="sent" lang="en">${cz(c)}</p><p class="mut">${esc(c.exampleRu)}</p></div>`}<form id="try" class="end" style="display:grid;gap:10px"><input id="ans" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:21px"><p id="hint" class="mut" lang="en" hidden></p><div class="row"><button class="pri">${tr('checkAnswer')}</button>${isTest ? '' : `<button type="button" data-a="hint">${lab('hint')}</button>`}<button type="button" class="quiet" data-a="give">${lab('giveUp')}</button></div></form>`;
  }

  // ---------- new words: js/lesson.js decides the order and the options, here are the screens
  let lessonTimer;
  function startLesson(cards, more = {}) {
    if (!cards.length) return;
    const ids = cards.map((c) => c.id);
    lesson = { ids, steps: LESSON_STEPS, groups: groupWords(ids), asked: [], missed: null, item: null, ...more };
    lesson.item = nextItem();
  }
  // Difficult words go through the same screens, but their steps are not saved and the revision plan stays as it is
  function startHard() {
    const cards = shuffled(hardWords())
      .sort((a, b) => (P[a.id].row || 0) - (P[b.id].row || 0))
      .slice(0, HARD_SIZE);
    startLesson(cards, { steps: HARD_STEPS, hard: {} });
  }
  const stepsDone = (id) => (lesson.hard ? lesson.hard[id]?.k || 0 : P[id] ? lesson.steps.length : stepOf(id)),
    isDone = (id) => stepsDone(id) >= lesson.steps.length;
  function saveSteps(id, value) {
    if (lesson.hard) lesson.hard[id] = value;
    else {
      begun[id] = value;
      put('begun', begun);
    }
  }
  const canHear = () => {
    if (muted || !window.speechSynthesis) return false;
    const voices = speechSynthesis.getVoices(); // empty while the browser is still loading them
    return !voices.length || voices.some((v) => /^en/i.test(v.lang));
  };
  function nextItem() {
    const { groups, asked, missed } = lesson;
    while (groups.length && groups[0].every(isDone)) groups.shift();
    if (!groups.length) return null;
    const left = groups[0].filter((id) => !isDone(id)),
      id = left.find((id) => !stepsDone(id)) ?? nextWord(left, stepsDone, asked, missed),
      c = BY.get(id),
      item = { id, k: lesson.steps[stepsDone(id)] };
    if (item.k === 'meaning')
      item.options = meaningOptions(c, WORDS, (x) => !!P[x.id] || lesson.ids.includes(x.id), SYNONYMS);
    if (item.k === 'hear') item.options = wordOptions(c, WORDS, SYNONYMS);
    if (item.k === 'build') Object.assign(item, { tiles: letterTiles(c.word), used: [] });
    return item;
  }
  // The word is played when its card opens, except where that would give the answer away
  function sayQuestion() {
    const it = lesson?.item;
    if (it && view === 'today' && !it.res && ['meet', 'meaning', 'hear'].includes(it.k) && canHear())
      speak(BY.get(it.id).word);
  }
  function nextQuestion() {
    clearTimeout(lessonTimer);
    if (!lesson) return;
    lesson.asked.push(lesson.item.id);
    lesson.item = nextItem();
    if (!lesson.item) {
      if (lesson.hard) {
        day().h = 1; // a finished practice counts as a study day
        put('log', L);
      }
      lesson = null;
    }
    today();
    if (view === 'today') scrollTo(0, 0);
    sayQuestion();
  }
  function remember(id, grade, known) {
    P[id] = { ...step(null, grade, T(), (id.charCodeAt(0) % 7) / 7), ...(known && { known }) };
    delete begun[id];
    put('p', P);
    put('begun', begun);
  }
  // After a right answer the lesson goes on by itself. info.stay: there is something to read first
  function settle(ok, info = {}) {
    const it = lesson.item,
      was = (lesson.hard || begun)[it.id];
    if (it.res) return;
    undo = null;
    it.res = { ok, ...info };
    if (!ok) {
      saveSteps(it.id, { ...was, m: (was.m || 0) + 1 });
      lesson.missed = it.id;
    } else if (it.k !== lesson.steps.at(-1) || lesson.hard) saveSteps(it.id, { ...was, k: was.k + 1 });
    if (ok && it.k === lesson.steps.at(-1)) {
      const d = day();
      if (lesson.hard) {
        d.r++;
        if (!was.m) d.ok++;
      } else {
        remember(it.id, info.g === 2 || was.m > 1 ? 2 : 3);
        d.n++;
      }
      put('log', L);
      sess.push(it.id);
      taught.push(it.id);
      taught.hard = !!lesson.hard;
    }
    today();
    const word = BY.get(it.id).word,
      sound = canHear() && it.k !== 'hear';
    if (sound) speak(word);
    if (ok && !info.stay) lessonTimer = setTimeout(nextQuestion, (sound ? 1200 : 900) + word.length * 40);
  }
  const speaker = (c) =>
    `<button class="spkb" data-say="${esc(c.word)}" aria-label="${tr('listen')}"><span aria-hidden="true">🔊</span></button>`;
  const headword = (c) => `<div class="headword"><p class="big" lang="en">${esc(c.word)}</p>${speaker(c)}</div>`;
  // Notes about reading are on the card itself, the others behind «More»
  const aboutReading = (c) => /чита|слышн|ударение/.test(c.note);
  const wordCard = (c) =>
    `${pic(c)}${headword(c)}<p class="ru">${esc(c.russian)}</p><div><p class="sent" lang="en">${cz(c, 1)}</p><p class="mut">${esc(c.exampleRu)}</p></div>${aboutReading(c) ? `<p class="note small">${esc(c.note)}</p>` : ''}${otherMeanings(c)}<details class="info"><summary>${tr('aboutWord')}</summary><div><p class="ipa">/${esc(c.ipa)}/ <span class="small">${tr('pos')[c.pos]}</span></p><p lang="en">${esc(c.definition)}</p>${c.note && !aboutReading(c) ? `<p class="note small">${esc(c.note)}</p>` : ''}${snd(c)}</div></details>`;
  const options = (it, label, lang, cls = '') =>
    `<div class="opts ${cls}">${it.options
      .map((id) => {
        const right = it.res && id === it.id,
          wrong = it.res && !right && id === it.res.chosen;
        return `<button class="${right ? 'yes' : wrong ? 'no' : ''}" data-choose="${esc(id)}" ${it.res ? 'disabled' : ''} lang="${lang}">${right ? '✅ ' : wrong ? '❌ ' : ''}${esc(label(BY.get(id)))}</button>`;
      })
      .join('')}</div>`;
  const dontKnow = (it) => (it.res ? '' : `<button class="quiet" data-a="give">${lab('giveUp')}</button>`);
  const asks = (c) =>
    `${pic(c)}<p class="ru">${esc(c.russian)} <span class="mut small" style="font-weight:400">${tr('pos')[c.pos]}</span></p>`;
  function slots(c, it) {
    let n = 0;
    return `<p class="slots ${it.res ? 'good' : ''}" lang="en" aria-label="${esc(it.used.map((i) => it.tiles[i]).join('')) || tr('answer')}">${c.word
      .split(' ')
      .map(
        (w) =>
          `<span>${[...w].map((x) => (isLetter(x) ? `<i>${it.used.length > n ? it.tiles[it.used[n++]] : (n++, '')}</i>` : `<b>${x}</b>`)).join('')}</span>`,
      )
      .join('')}</p>`;
  }
  const VIEWS = {
    meet: (c) =>
      `${lesson.hard ? kind('hard', drawing(STATUS.hard), tr('hardWord')) : kind('learning', '✨', tr('newWord'))}${wordCard(c)}<div class="end stack"><button class="pri" id="next" data-a="met">${tr('next')}${ARROW}</button>${lesson.hard ? '' : `<button class="quiet" data-a="knew">${lab('alreadyKnow')}</button>`}</div>`,
    meaning: (c, it) =>
      `${kind('blue', '🤔', tr('chooseMeaning'))}${headword(c)}<div class="end stack">${options(it, (x) => x.russian, 'ru')}${dontKnow(it)}</div>`,
    hear: (c, it) =>
      canHear()
        ? `${kind('blue', '👂', tr('listenChoose'))}<div class="row hearit"><button class="pri" data-say="${esc(c.word)}">${lab('listen')}</button><button data-say="${esc(c.word)}" data-slow="1">${lab('slower')}</button></div>${it.res ? `<p class="ru">${esc(c.russian)}</p>` : ''}<div class="end stack">${options(it, (x) => x.word, 'en', 'two')}${it.res ? '' : `<div class="row between">${dontKnow(it)}<button class="quiet" data-a="cantListen">${lab('cantListen')}</button></div>`}</div>`
        : `${kind('blue', '🤔', tr('chooseWord'))}${asks(c)}<div class="end stack">${options(it, (x) => x.word, 'en', 'two')}${dontKnow(it)}</div>`,
    build: (c, it) =>
      `${kind('blue', '🧩', tr('buildWord'))}${asks(c)}${slots(c, it)}<div class="end stack"><div class="tiles2" lang="en">${it.tiles.map((x, i) => `<button data-tile="${i}" ${it.res || it.used.includes(i) ? 'disabled' : ''}>${x}</button>`).join('')}</div>${it.res ? '' : `<div class="row between">${dontKnow(it)}<button class="quiet" data-a="erase" ${it.used.length ? '' : 'disabled'}>${lab('eraseLetter')}</button></div>`}</div>`,
    type: (c, it) =>
      it.res
        ? `${kind('blue', '✍️', tr('writeIt'))}${asks(c)}<p class="slots good" lang="en">${esc(c.word)}</p>`
        : typeCard(c),
  };
  function lessonCard(it) {
    const c = BY.get(it.id),
      { res } = it;
    if (!res || (res.ok && !res.stay))
      return VIEWS[it.k](c, it) + (res ? `<p class="sr" role="status">${tr('right')}</p>` : '');
    const chosen = res.chosen && BY.get(res.chosen),
      note = chosen
        ? tr('youChose', `<span lang="en">${esc(chosen.word)}</span> – ${esc(chosen.russian)}`)
        : res.a
          ? tr('youWrote', esc(res.a))
          : '';
    return `<p class="verdict v${res.ok ? 2 : 1}" role="status"><b>${res.ok ? `🟡 ${tr('almost')} ${res.t}` : `❌ ${tr('lookAgain')}`}</b>${note ? ` <span class="mut">${note}</span>` : ''}</p>${wordCard(c)}<div class="end stack"><button class="pri" id="next" data-a="nextQuestion">${tr('next')}${ARROW}</button></div>`;
  }
  // The word grows with every finished step. A mistake doesn't take anything back.
  function growth(it) {
    const { steps } = lesson,
      n = Math.max(1, stepsDone(it.id));
    return drawing(
      GROWTH[LESSON_STEPS.indexOf(steps[n - 1])],
      `growth ${it.res?.ok ? 'up' : ''}`,
      tr('growth', n, steps.length),
    );
  }
  function drawLesson() {
    const { ids, item } = lesson,
      finished = ids.filter(isDone).length,
      steps = ids.reduce((n, id) => n + stepsDone(id), 0),
      tiles = document.activeElement?.closest?.('.tiles2');
    $('st').innerHTML =
      `<div class="meter"><span>${tr('counter', tr(lesson.hard ? 'practiceName' : 'session'), finished, ids.length)}</span><i><b style="width:${(steps / ids.length / lesson.steps.length) * 100}%"></b></i>${undo ? `<button data-a="undo">${lab('undo')}</button>` : ''}<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">✕</button></div><div class="card" tabindex="-1">${lessonCard(item)}${growth(item)}</div>`;
    credit();
    const waits = item.res && (!item.res.ok || item.res.stay);
    (waits || item.k === 'meet'
      ? $('next')
      : (!item.res && (item.k === 'type' ? $('ans') : tiles && document.querySelector('.tiles2 :enabled'))) ||
        document.querySelector('#st .card')
    ).focus({ preventScroll: true });
  }
  function choose(id) {
    const it = lesson?.item;
    if (it && !it.res) settle(id === it.id, { chosen: id });
  }
  function putLetter(i) {
    const it = lesson?.item;
    if (!it || it.res || it.used.includes(i)) return;
    it.used.push(i);
    const word = [...BY.get(it.id).word].filter(isLetter).join(''),
      mine = it.used.map((n) => it.tiles[n]).join('');
    if (mine.length < word.length) today();
    else settle(mine === word, { a: mine });
  }
  // On a computer: 1–4 choose an answer, letters and Backspace build the word
  document.addEventListener('keydown', (e) => {
    const it = lesson?.item || speed?.item;
    if (!it || it.res || view !== 'today' || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea'))
      return;
    if (it.options?.[+e.key - 1]) (speed ? speedAnswer : choose)(it.options[+e.key - 1]);
    else if (it.k === 'build' && e.key === 'Backspace') act.erase();
    else if (it.k === 'build') {
      const i = it.tiles.findIndex((x, n) => x.toLowerCase() === e.key.toLowerCase() && !it.used.includes(n));
      if (i >= 0) putLetter(i);
    }
  });
  // In a lesson the bottom menu is hidden, so the card has more room
  const wide = () =>
    document.body.classList.toggle('inlesson', view === 'today' && (!!lesson || !!speed?.item || q.length > 0));

  // ---------- the speed round: a game with started words
  // A right answer changes nothing in the plan. After a mistake the word is revised tomorrow, but not counted as forgotten.
  let speedTimer;
  function startSpeed(timed) {
    speed = {
      ready: true,
      timed,
      plan: speedPlan(learn().map((c) => c.id)),
      asked: 0,
      ok: 0,
      lives: SPEED.lives,
      missed: [],
      item: null,
    };
    nextSpeed();
  }
  function nextSpeed() {
    const { plan, asked, lives } = speed,
      it = lives && plan[asked];
    if (it) {
      const c = BY.get(it.id);
      speed.item = {
        ...it,
        options: it.back ? wordOptions(c, WORDS, SYNONYMS) : meaningOptions(c, WORDS, (x) => !!P[x.id], SYNONYMS),
      };
    } else {
      speed.item = null;
      speed.over = true;
      speed.record = speed.timed && speed.ok > (opt.speedBest || 0);
      if (speed.record) {
        opt.speedBest = speed.ok;
        put('opt', opt);
      }
    }
    today();
    if (view === 'today') scrollTo(0, 0);
  }
  // chosen is empty when the time is over
  function speedAnswer(chosen) {
    const it = speed?.item;
    if (!it || it.res) return;
    const ok = chosen === it.id;
    it.res = { ok, chosen };
    speed.asked++;
    if (ok) speed.ok++;
    else {
      speed.lives--;
      if (!speed.missed.includes(it.id)) speed.missed.push(it.id);
      P[it.id].due = Math.min(P[it.id].due, T() + 1);
      put('p', P);
    }
    today();
  }
  function drawSpeed() {
    const leave = `<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">✕</button>`,
      { item: it, ok, plan, asked, lives } = speed;
    clearTimeout(speedTimer);
    if (!speed.ready)
      $('st').innerHTML =
        `<div class="card short">${kind('blue', '⚡', tr('speedRound'))}<p>${tr('speedRules', SPEED)}</p>${opt.speedBest ? `<p>🏆 ${tr('speedBest', opt.speedBest)}</p>` : ''}<div class="end stack"><button class="pri" data-speed="1">${tr('start')}${ARROW}</button><button data-speed="">${tr('noTimer')}</button><button class="quiet" data-a="home">${tr('cancel')}</button></div></div>`;
    else if (speed.over)
      $('st').innerHTML =
        `<div class="card short">${kind('blue', '⚡', tr('speedRound'))}<p class="big">${tr('testScore', ok, plan.length)}</p><p>${speed.record ? `🏆 <b>${tr('speedRecord')}</b>` : opt.speedBest ? tr('speedBest', opt.speedBest) : ''}</p>${speed.missed.length ? `<p>${tr('speedMissed')}</p><div class="row">${speed.missed.map((id) => sayWord(BY.get(id))).join('')}</div>` : ''}<div class="end stack"><button class="pri" data-speed="${speed.timed ? 1 : ''}">${lab('practiseAgain')}</button><button data-a="home">${tr('continue')}</button></div></div>`;
    else {
      const c = BY.get(it.id),
        n = asked + (it.res ? 0 : 1);
      $('st').innerHTML =
        `<div class="meter"><span>${tr('of', n, plan.length)}</span><i><b style="width:${(asked / plan.length) * 100}%"></b></i><span class="lives" role="img" aria-label="${tr('lives', lives)}">${[1, 2, 3].map((x) => drawing(HEART, x > lives ? 'gone' : '')).join('')}</span>${leave}</div><div class="card speed" tabindex="-1">${speed.timed ? `<div class="clock" aria-hidden="true"><i ${it.res ? 'hidden' : `style="animation-duration:${SPEED.seconds}s"`}></i></div>` : ''}<p class="big" ${it.back ? '' : 'lang="en"'}>${esc(it.back ? c.russian : c.word)}</p>${it.back ? `<p class="mut small">${tr('pos')[c.pos]}</p>` : ''}<div class="end stack">${options(it, (x) => (it.back ? x.word : x.russian), it.back ? 'en' : 'ru')}</div>${it.res && !it.res.chosen ? `<p class="bad" role="status">⏰ ${tr('timeOver')}</p>` : ''}</div>`;
      if (it.res) speedTimer = setTimeout(nextSpeed, it.res.ok ? 450 : 1900);
      else if (speed.timed && view === 'today' && !document.hidden)
        speedTimer = setTimeout(speedAnswer, SPEED.seconds * 1000);
      document.querySelector('#st .card').focus({ preventScroll: true });
    }
    wide();
  }
  // Leaving the page stops the clock, coming back starts it again for the same word
  document.addEventListener('visibilitychange', () => {
    if (!speed?.item || speed.item.res) return;
    clearTimeout(speedTimer);
    if (!document.hidden && view === 'today') today();
  });

  // Before the very first lesson the app asks for a name and a colour
  const meeting = () =>
    mode === 'home' &&
    !q.length &&
    opt.name === undefined &&
    !learn().length &&
    !day().n &&
    !Object.keys(checked).length;
  function finish() {
    const d = day();
    if (mode === 'test') {
      const t = tests.at(-1);
      return `<div class="card"><div class="pic" aria-hidden="true">${t.ok / t.of >= 0.8 ? '🏆' : '💪'}</div><p class="big">${tr('testScore', t.ok, t.of)}</p><p class="ru">${t.ok / t.of >= 0.8 ? tr('testGood') : tr('testBad')}</p>${t.miss.length ? `<p>${tr('testMistakes', `<span lang="en">${t.miss.map((id) => esc(BY.get(id)?.word ?? id)).join(', ')}</span>`)}</p>` : ''}<div class="end"><button class="pri" data-a="home">${tr('continue')}${ARROW}</button></div></div>`;
    }
    const start = !learn().length && !d.n && !Object.keys(checked).length;
    if (meeting() && !opt.levels) opt.levels = LEVELS.filter((l) => l.choose && l.start).map((l) => l.id);
    if (meeting())
      return `<div class="card"><div class="pic" aria-hidden="true">👋</div><p class="ru">${tr('meet')}</p><p>${tr('meetText')}</p><form id="meet" style="display:grid;gap:18px"><label>${tr('yourName')}<input id="name" maxlength="30" autocomplete="given-name" value="${esc(opt.name || '')}"></label><div><p style="font-weight:600;margin-bottom:8px">${tr('whichLevels')}</p>${levelPicker()}</div>${colourPicker()}<div class="row"><button class="pri">${tr('continue')}${ARROW}</button><button type="button" class="quiet" data-a="skipName">${tr('skip')}</button></div></form></div>`;
    if (start && mode === 'home')
      return `<div class="card"><div class="pic" aria-hidden="true">🤔</div><p class="ru">${tr('welcome')}</p><p>${tr('welcomeText', Math.min(50, toCheck()), opt.day)}</p><div class="row end"><button class="pri" data-quick="">${tr('startCheck')}${ARROW}</button><button data-do="new">${tr('skipCheck')}</button><button class="quiet" data-go="help">${tr('howItWorks')}</button></div></div>`;
    if (mode === 'check')
      return `<div class="card"><div class="pic" aria-hidden="true">🎉</div><p class="ru">${tr('checkDone')}</p><p>${tr('checkDoneText', learn().filter((c) => P[c.id].known).length, opt.day)}</p><div class="end"><button class="pri" data-do="new">${tr('startLearning')}${ARROW}</button></div></div>`;
    const top =
      mode === 'study'
        ? `<div class="card short"><p class="kind k-learned"><span aria-hidden="true">🎉</span> ${esc(tr('wellDone', opt.name))}</p>${praise()}${taught.length ? `<p>${tr(taught.hard ? 'hardPractised' : 'nowYouKnow', taught.length)}</p><div class="row">${taught.map((id) => sayWord(BY.get(id))).join('')}</div>` : ''}<p>${tr('todayTotal', d.n, d.r)}</p></div>`
        : praise();
    return `${top}<h2 class="ask">${tr(mode === 'study' ? 'whatNext' : 'whatNow')}</h2>${choices()}${morePractice()}<div class="row more">${canTest() ? `<button data-a="test">${lab('test')}</button>` : ''}${toCheck() ? `<button data-quick="">${lab('quickCheck')}</button>` : ''}</div>`;
  }
  // Extra modes. They stay in sight, so the learner knows what is coming, but need enough words to work
  const HARD_NEEDS = 5;
  function morePractice() {
    if (!learn().length) return '';
    const card = (what, icon, name, note, on) =>
      `<button class="pickme small ${on ? '' : 'off'}" ${on ? `data-do="${what}"` : 'disabled'}><span class="tic" aria-hidden="true">${icon}</span><span><b>${name}</b><span>${note}</span></span></button>`;
    const n = learn().length,
      h = hardWords().length;
    return `<h2 class="ask">${tr('morePractice')}</h2><div class="picks">${card('speed', '⚡', tr('speedRound'), n < SPEED.needs ? tr('speedNeeds', n, SPEED.needs) : opt.speedBest ? tr('speedBest', opt.speedBest) : tr('speedNote', SPEED), n >= SPEED.needs)}${card('hard', drawing(STATUS.hard), tr('hardTitle'), h < HARD_NEEDS ? tr('hardNeeds', h, HARD_NEEDS) : tr('hardNote', h), h >= HARD_NEEDS)}</div>`;
  }
  // What to do today. Nothing here is locked: the order is only a suggestion
  function choices() {
    const x = day(),
      n = due().length,
      left = Math.min(opt.day - x.n, freshAll().length),
      free = freshAll().length,
      started = freshAll().filter((c) => stepOf(c.id)).length;
    const card = (what, icon, name, note, state) =>
      `<button class="pickme ${state}" ${state === 'off' ? 'disabled' : `data-do="${what}"`}><span class="tic" aria-hidden="true">${icon}</span><span><b>${name}</b><span>${note}</span></span><span class="arr" aria-hidden="true">${state === 'off' ? '' : '›'}</span></button>`;
    const list = [
      card(
        'rev',
        '🔁',
        tr('doRevise'),
        n ? tr('waitingWords', n) : tr(x.r ? 'reviseDone' : 'reviseNothing'),
        n ? 'go' : 'off',
      ),
      card(
        'new',
        '✨',
        tr('doNew'),
        !free
          ? noNewText()
          : left > 0
            ? paused()
              ? tr('reviseFirst')
              : started
                ? tr('newContinue', started)
                : tr('newLeft', left)
            : tr(x.n ? 'newDone' : 'newExtra', x.n),
        !free ? (waiting().length || WORDS.every((c) => P[c.id]) ? 'off' : '') : left > 0 && !n ? 'go' : '',
      ),
      `<button class="goalline" data-go="goals"><span aria-hidden="true">🎯</span> ${goalsText()} <u>${tr('change')}</u></button>`,
      card(
        'sentences',
        '✍️',
        tr('doSentences'),
        !learn().length ? tr('learnFirst') : x.u ? tr('sentencesDone') : tr('sentencesNote'),
        !learn().length ? 'off' : !n && left <= 0 && !x.u ? 'go' : '',
      ),
    ];
    return `<div class="picks">${list.join('')}</div>`;
  }
  const sayWord = (c) =>
    `<button class="sw" data-say="${esc(c.word)}"><span lang="en">${esc(c.word)}</span><span class="mut small">${esc(c.russian)}</span><span class="spk" aria-hidden="true">🔊</span></button>`;
  // Own sentences: a few words to use, another few on request
  let wordsFrom = 0,
    draft = ''; // typed but not saved yet
  function sentences() {
    const pool = [
        ...new Map(
          [...sess.map((id) => BY.get(id)).filter((c) => c && P[c.id]), ...fresh8(40), ...learn()].map((c) => [
            c.id,
            c,
          ]),
        ).values(),
      ],
      size = 6,
      start = wordsFrom * size >= pool.length ? (wordsFrom = 0) : wordsFrom * size,
      ws = pool.slice(start, start + size),
      past = sents.slice(-5).reverse();
    return `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:nowrap">${kind('active', '✍️', tr('doSentences'))}<button class="quiet" data-a="home" aria-label="${tr('leave')}">✕</button></div><p>${tr('writeSentences')}</p><div class="row">${ws.map(sayWord).join('')}</div>${pool.length > size ? `<button class="quiet" style="justify-self:start;align-self:start" data-a="otherWords"><span aria-hidden="true">🔀</span> ${tr('otherWords')}</button>` : ''}<form id="own" style="display:grid;gap:10px"><textarea id="txt" rows="5" lang="en" aria-label="${tr('yourSentences')}" placeholder="${tr('yourSentences')}">${esc(draft)}</textarea><div class="row"><button class="pri">${lab('saveCheck')}</button><button type="button" class="out" data-a="talk">${lab('talk')}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 17 7M9 7h8v8"/></svg></button></div><p id="fix" class="note" style="white-space:pre-wrap" hidden></p></form>${past.length ? `<details><summary>${tr('pastSentences')}</summary>${past.map((x) => `<p lang="en" class="note" style="margin-top:8px;white-space:pre-wrap">${esc(x.t)}</p>`).join('')}</details>` : ''}</div>`;
  }
  function answer(a) {
    const it = lesson?.item || q[0],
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
    if (lesson) return settle(g > 1, { g, t, a: a.trim(), stay: g === 2 });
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
      const d = day(),
        seed = ((c.id.charCodeAt(0) * 7) % 11) / 11;
      d.r++;
      if (g > 1) d.ok++;
      recent.push(g > 1 ? 1 : 0);
      recent = recent.slice(-40);
      P[c.id] = { ...step(P[c.id], g, T(), seed) };
      if (g === 1) P[c.id].known = false;
      sess.push(c.id);
      put('p', P);
      put('log', L);
      put('recent', recent);
      if (g === 1) q.splice(Math.min(3, q.length), 0, { id: c.id, k: it.k });
      else done++;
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
    draft = '';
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
  const fresh8 = (n = 8) =>
    learn()
      .filter((c) => !used[c.id] && !P[c.id].known)
      .sort((a, b) => P[b.id].last - P[a.id].last)
      .slice(0, n);
  function talk() {
    const ws = fresh8();
    let o = {};
    try {
      o = JSON.parse(localStorage.talk_opts || '{}');
    } catch {}
    const first = !o.level;
    o.words = [...new Set(ws.map((c) => c.word))].join('\n');
    if (first) o.level = myLevels().at(-1);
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
    const mine = myTopics();
    const tile = (s) => {
      const a = inSet(s.id),
        n = a.filter((c) => P[c.id]).length,
        fresh = a.filter((c) => !P[c.id] && levelFits(c)).length;
      return `<button class="tile ${mine?.includes(s.id) ? 'on' : ''}" data-go="set/${s.id}"><span class="tic" aria-hidden="true">${s.icon || '📁'}</span><b>${esc(topicName(s))}</b>${fresh ? `<span class="current">${tr('newAtLevel', fresh)}</span>` : ''}<span class="mut small">${n === a.length ? '✅ ' : ''}${tr('started', n, a.length)}</span>${progressBar(n, a.length)}</button>`;
    };
    const group = (title, sets) =>
      sets.length ? `<section><h2>${title}</h2><div class="tiles">${sets.map(tile).join('')}</div></section>` : '';
    $('pg').innerHTML =
      `<section><button class="pri wide" data-go="all">${lab('allWords')}<small>${tr('allWordsHint')}, ${tr('cards', WORDS.length)}</small></button><button class="lrow topic" style="width:100%;margin-top:10px" data-go="goals"><span class="tic" aria-hidden="true">🎯</span><span><b>${tr('goalsPage')}</b><span class="mut small">${goalsText()}</span></span></button></section>${
        mine
          ? group(
              '📌 ' + tr('myTopics'),
              SETS.filter((s) => mine.includes(s.id)),
            ) +
            group(
              tr('otherTopics'),
              SETS.filter((s) => !mine.includes(s.id)),
            )
          : group(tr('topicsTitle'), SETS)
      }`;
  }

  const wordRow = (c) =>
    `<div class="wr"><button class="wm" data-go="${esc(wordRoute(c))}"><span class="wp" aria-hidden="true">${c.picture}</span><span lang="en"><b>${esc(c.word)}</b> <span class="mut small">/${esc(c.ipa)}/</span></span></button><button class="ws" data-say="${esc(c.word)}" aria-label="${tr('listen')}: ${esc(c.word)}">${SPEAKER}</button><div class="wt">${hideRu ? `<button class="quiet" data-reveal="${esc(c.id)}">${lab('showTranslation')}</button>` : `<span>${esc(c.russian)}</span>`}<span class="nb"><span class="lvl">${c.level}</span> ${chip(stage(c))}</span></div></div>`;
  const hideButton = () =>
    `<button data-a="hideRu" aria-pressed="${hideRu}">${hideRu ? lab('showAll') : lab('hideAll')}</button>`;

  function setPage(id) {
    const s = setOf(id),
      a = inSet(id),
      n = a.filter((c) => P[c.id]).length,
      mine = myTopics()?.includes(id),
      fresh = a.filter((c) => !P[c.id] && levelFits(c)).length;
    neighbors = a.map((c) => c.id);
    $('pg').innerHTML =
      `<section>${backLink('words', tr('words'))}<h2><span aria-hidden="true">${s.icon || ''}</span> ${esc(topicName(s))}</h2><div class="row chips">${STAGES.slice(
        1,
      )
        .map((x) => `${chip(x)}<b>${a.filter((c) => stage(c) === x).length}</b>`)
        .join(
          '',
        )}</div><p class="mut small" style="margin-top:10px">${tr('started', n, a.length)} ${fresh ? tr('newAtLevel', fresh) : ''}</p>${progressBar(n, a.length)}<div class="row" style="margin-top:14px"><button class="pri" data-go="cards/${id}">${lab('openCards')}</button>${n < a.length ? `<button data-quick="${id}">${lab('quickCheck')}</button>` : ''}<button data-topic="${id}" aria-pressed="${!!mine}">${mine ? '✅ ' + tr('inMyTopics') : `<span class="em" aria-hidden="true">📌</span> ${tr(myTopics() ? 'addTopic' : 'onlyTopic')}`}</button></div>${n < a.length && !fresh ? `<p class="note small" style="margin-top:12px">${tr('topicOtherLevel')} <button class="quiet" data-go="goals">${tr('change')}</button></p>` : ''}</section><section><div class="row" style="justify-content:space-between"><h2 style="margin:0">${tr('list')}</h2>${hideButton()}</div>${tip(tr('tapWord'))}${a.map(wordRow).join('')}</section>`;
  }

  const fold = (s) => s.toLowerCase().replace(/ё/g, 'е').trim();
  function found() {
    const f = filters,
      q = fold(f.q);
    const a = WORDS.filter(
      (c) =>
        (!f.set || c.set === f.set) &&
        (!f.level || c.level === f.level) &&
        (!f.stage || (f.stage === 'hard' ? isHard(P[c.id]) : stage(c) === f.stage)) &&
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
      )}${select('level', tr('level'), [['', tr('any')], ...LEVELS.map((l) => [l.id, l.id])])}${select(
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
      `<section>${backLink('set/' + c.set, tr('back'))}<div class="wordpage">${pic(c)}${en(c)}${snd(c)}<p class="ru">${esc(c.russian)}</p><p lang="en">${esc(c.definition)}</p><div><p class="sent" lang="en">${cz(c, 1)}</p><p class="mut">${esc(c.exampleRu)}</p></div><p class="note small">${c.note ? esc(c.note) + '<br>' : ''}${dictionaryLink(c)}</p>${otherMeanings(c, true)}<div><span class="lvl">${c.level}</span> ${chip(stage(c))}<p class="small mut" style="margin-top:6px">${p ? tr('wordStatus', tr('stage')[stage(c)], p.n, p.l, days) : tr('notStarted')}</p></div><button class="quiet" style="justify-self:start" data-go="set/${c.set}">${tr('inTopic', setName(c.set))}${ARROW}</button></div>${i >= 0 && neighbors.length > 1 ? `<div class="g" style="grid-template-columns:1fr 1fr;margin-top:16px">${step(i - 1, '‹ ' + tr('previousWord'))}${step(i + 1, tr('nextWord') + ' ›')}</div>` : ''}</section>`;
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

  // ---------- pronunciation: reference pages and mixed practice
  const text = (x) => x[language] ?? x.en,
    clean = (x) => x.replace(/[\[\]]/g, '').replace(/’/g, "'"),
    written = (x) => esc(clean(x).replace(/'/g, '’')),
    marked = (x) => esc(x).replace(/\[(.+?)\]/g, '<u>$1</u>'),
    ipaOf = (x) => (x[1] ? `<span class="mut small">/${esc(x[1])}/</span>` : ''),
    allSounds = () => SOUNDS.chart.flatMap((g) => g.sounds),
    soundBy = (id) => allSounds().find((x) => x.id === id),
    soundPage = (id) => SOUNDS.pages.find((p) => p.id === id),
    star = (x) => (x.first ? ` <span class="star" role="img" aria-label="${tr('important')}">⭐</span>` : '');
  const wordButton = (w) =>
    `<button class="sw" data-say="${esc(clean(w[0]))}" lang="en"><span>${marked(w[0])}</span>${ipaOf(w)}<span class="spk" aria-hidden="true">🔊</span></button>`;
  // On the rule pages single words are small, because the rule itself names the sound
  const smallWord = (w) =>
    `<button class="wd" data-say="${esc(clean(w[0]))}" lang="en"><span>${marked(w[0])}</span>${/ /.test(w[0]) ? ipaOf(w) : ''}</button>`;
  const pairButton = (p) =>
    `<button class="wd" data-say="${esc(p.map((x) => clean(x[0])).join(', '))}" lang="en">${p.map((x) => written(x[0])).join(' – ')}</button>`;
  const slowButton = () =>
    `<button class="quiet" data-a="slowSounds" aria-pressed="${slow}">${slow ? lab('normalSpeed') : lab('slowSpeed')}</button>`;
  const listenTip = (key = 'tapToListen') => `<div class="row ltip">${tip(tr(key))}${slowButton()}</div>`;
  // "aɪ" must not count as "ɪ", so a transcription is split into whole sounds first
  const SOUND = /[ɜɑɔ]ːr|[eɪʊə]r|eɪ|aɪ|ɔɪ|aʊ|oʊ|tʃ|dʒ|[iuɑɔ]ː|[a-zæʌʊəɪθðŋʃʒɡ]/g,
    VOWEL = /^[iɪeæɑɔʊuʌəɜao]/;
  const hasSound = (c, x) => !c.word.includes(' ') && (c.ipa.match(SOUND) || []).includes(x);

  function sounds(id) {
    if (id === 'practice') return practicePage();
    if (id === 'alphabet') return alphabetPage();
    if (id === 'chart') return chartPage();
    if (id) return rulesPage(soundPage(id));
    const row = (route, icon, name, note) =>
      `<button class="lrow topic" data-go="sounds/${route}"><span class="tic" aria-hidden="true">${icon}</span><span><b>${esc(name)}</b><span class="mut small">${esc(note)}</span></span></button>`;
    $('pg').innerHTML =
      `<section><h2>${tr('soundsTitle')}</h2><p class="mut">${tr('soundsText')}</p><button class="pri wide" style="margin-top:16px" data-go="sounds/practice">${lab('practice')}${ARROW}<small>${tr('practiceNote')}</small></button></section><section><h2>${tr('rules')}</h2><div class="lrows">${row('alphabet', '🔤', tr('alphabet'), tr('alphabetNote'))}${row('chart', '👄', tr('chart'), tr('chartNote', allSounds().length))}${SOUNDS.pages.map((p) => row(p.id, p.icon, text(p.name), text(p.text))).join('')}</div><p style="margin-top:14px"><button class="quiet" data-a="soundHelp"><span aria-hidden="true">🔇</span> ${tr('noSound')}</button></p></section>`;
  }
  function alphabetPage() {
    const { letters, confused } = SOUNDS.alphabet;
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${tr('alphabet')}</h2>${listenTip('tapLetter')}<div class="abc">${letters.map(([l, ipa, w]) => `<button data-say="${l}" lang="en"><b>${l}${l.toLowerCase()}</b><span class="mut">/${ipa}/</span><span class="small">${w}</span></button>`).join('')}</div><p style="margin-top:14px"><button data-say="${letters.map((x) => x[0]).join(', ')}">${lab('wholeAlphabet')}</button></p></section><section><h2>${tr('confused')}</h2><p class="mut small" style="margin-bottom:12px">${tr('confusedNote')}</p><div class="cmp">${confused.map((g) => `<div>${g.map((w) => `<button class="wd" data-say="${w[0]}" lang="en"><b>${w[0]}</b> ${ipaOf(w)}</button>`).join('')}</div>`).join('')}</div></section>`;
  }
  function chartPage() {
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${tr('chart')}</h2><p class="tip"><span aria-hidden="true">👆</span> ${tr('tapSound')}</p><p class="tip">⭐ ${tr('importantNote')}</p>${SOUNDS.chart
        .map(
          (g) =>
            `<h3 class="ch">${esc(text(g.name))}</h3><div class="chart ${g.id}">${g.sounds.map((x) => `<button data-sound="${x.id}"><b>${x.sound}</b><span lang="en">${marked(x.words[0][0])}</span>${x.first ? star(x) : ''}</button>`).join('')}</div>`,
        )
        .join('')}</section>`;
  }
  // One sound, over the chart, so the place on the page isn't lost
  function openSound(id) {
    const x = soundBy(id),
      a = allSounds(),
      i = a.indexOf(x),
      box = $('sheetbox'),
      mine = WORDS.filter((c) => hasSound(c, x.sound))
        .sort((m, n) => !!P[n.id] - !!P[m.id])
        .slice(0, 6);
    const step = (k, sign) =>
      a[k]
        ? `<button data-sound="${a[k].id}" aria-label="/${a[k].sound}/">${sign.replace('*', `/${a[k].sound}/`)}</button>`
        : '<span></span>';
    box.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2 class="phon">/${x.sound}/</h2><button data-a="closeSound" class="icon" aria-label="${tr('close')}">✕</button></div><p>${esc(text(x.tip))}</p><div class="row">${x.words.map(wordButton).join('')}</div>${x.pairs ? `<h3>${tr('difference')}</h3><div class="row">${x.pairs.map(pairButton).join('')}</div>` : ''}${mine.length ? `<h3>${tr('yourWords')}</h3><div class="row">${mine.map((c) => smallWord([c.word, c.ipa])).join('')}</div>` : ''}<div class="g" style="grid-template-columns:1fr 1fr">${step(i - 1, '‹ *')}${step(i + 1, '* ›')}</div>`;
    if (!box.open) box.showModal();
    box.scrollTop = 0;
  }
  function rulesPage(p) {
    const rule = (x) =>
      `<article class="rl" id="r-${x.id}"><h3>${esc(text(x.title))}${star(x)}</h3><p>${esc(text(x.tip)).replace(/\/[^/\s]+\/|-\w+/g, '<span class="nb">$&</span>')}</p>${x.rules
        .map(
          (r) =>
            `<div class="rr ${r.name && text(r.name).length < 13 ? '' : 'one'}">${r.name ? `<b>${esc(text(r.name))}</b>` : ''}<div>${r.words.map(smallWord).join('')}</div></div>`,
        )
        .join(
          '',
        )}${x.pairs ? `<div class="rr"><b>${tr('compare')}</b><div>${x.pairs.map(pairButton).join('')}</div></div>` : ''}</article>`;
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${esc(text(p.name))}</h2>${listenTip()}<label class="small" style="margin:8px 0 4px">${tr('jump')}<select id="jump"><option value="">${tr('chooseRule')}</option>${p.rules.map((x) => `<option value="${x.id}">${esc(text(x.title))}</option>`).join('')}</select></label>${p.rules.map(rule).join('')}<p style="margin-top:18px"><button class="pri" data-go="sounds/practice">${lab('practice')}${ARROW}</button></p></section>`;
  }

  // Practice mixes all the rules, so the page the learner has just read doesn't give the answer away
  const MODES = { all: '🎯', listen: '👂', read: '📖', stress: '🥁' };
  const mixed = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [a[i], a[k]] = [a[k], a[i]];
    }
    return a;
  };
  // Words with the same sound but another spelling, for dictation
  const SAME =
    'meat meet|sun son|sea see|week weak|right write|four for|hour our|no know|buy by bye|eye i|two too to|one won|hear here|wear where|there their|piece peace|mail male|road rode|sale sail|eight ate|whole hole|break brake|wait weight|flour flower|red read|new knew|blue blew|wood would|threw through|bear bare|pair pear|fair fare|plane plain|steal steel|tail tale|nose knows|cell sell|cent sent|check cheque|great grate|wine whine|weather whether|board bored|higher hire|allowed aloud|guest guessed|past passed|missed mist'
      .split('|')
      .map((x) => x.split(' '));
  // Stress in these depends on the meaning
  const TWO_STRESSES =
    /^(address|conduct|contract|decrease|export|import|increase|object|permit|present|produce|progress|project|protest|record|refund|research|transport|update|upset)$/;
  const stressOf = (ipa) => {
    const count = (x) => (x.match(SOUND) || []).filter((y) => VOWEL.test(y)).length,
      at = ipa.indexOf('ˈ');
    return at < 0 ? null : [count(ipa), count(ipa.slice(0, at)) + 1];
  };
  function questions(mode) {
    const { spelling, rhymes, hear, silent } = SOUNDS.practice,
      single = WORDS.filter((c) => /^[a-z]{4,}$/.test(c.word) && !siblings(c).length && !TWO_STRESSES.test(c.word)),
      known = single.filter((c) => P[c.id]),
      bank = known.length >= 40 ? known : single.filter((c) => ['A1', 'A2'].includes(c.level)),
      one = (a) => a[Math.floor(Math.random() * a.length)];
    // options: [word, transcription]; right: its number after mixing
    const ask = (q, options, right, more = {}) => {
      const o = mixed(options);
      return { q, options: o, right: o.indexOf(right), ...more };
    };
    // Every maker gets the number of questions needed, so nothing is made only to be thrown away
    const sample = (a, count) => mixed(a).slice(0, count);
    const make = {
      // three words where the letters sound the same and one where they don't
      spelling: (count) =>
        sample(spelling, count).map((s) => {
          const main = one(s.groups.filter((g) => g.words.length >= 3)),
            other = one(s.groups.filter((g) => g !== main)),
            w = one(other.words);
          return ask(tr(s.end ? 'askEnding' : 'askSpelling', s.letters), [...mixed(main.words).slice(0, 3), w], w, {
            why: tr('whySpelling', other.sound, main.sound),
            page: s.page,
          });
        }),
      rhyme: (count) =>
        sample(rhymes, count).map(([w, right, ...wrong]) =>
          ask(tr('askRhyme', `<b lang="en">${w[0]}</b>`), [right, ...wrong], right, { also: w }),
        ),
      silent: (count) =>
        sample(silent, count).map(([w, right]) => {
          const a = [...new Set(w.replace(/[aeiou]/g, ''))].map((x) => [x]);
          return ask(
            tr('askSilent', `<b lang="en">${w}</b>`),
            a,
            a.find((x) => x[0] === right),
            {
              letters: true,
              also: [w],
              page: 'read-consonants',
            },
          );
        }),
      ipa: (count) =>
        sample(bank, count).map((c) => {
          const like = (x) =>
              [...new Set(x.word)].filter((y) => c.word.includes(y)).length / Math.max(x.word.length, c.word.length) +
              (x.word[0] === c.word[0] ? 0.4 : 0),
            wrong = single
              .filter((x) => x.ipa !== c.ipa)
              .map((x) => [like(x), x])
              .sort((a, b) => b[0] - a[0])
              .slice(0, 6)
              .map((x) => x[1]),
            right = [c.word, c.ipa];
          return ask(
            tr('askIpa', `<b class="nb">/${esc(c.ipa)}/</b>`),
            [
              right,
              ...mixed(wrong)
                .slice(0, 3)
                .map((x) => [x.word, x.ipa]),
            ],
            right,
          );
        }),
      stress: () => {
        const a = single
          .map((c) => ({ w: [c.word, c.ipa], s: stressOf(c.ipa) }))
          .filter((x) => x.s && x.s[0] > 1 && x.s[0] < 5);
        return Array.from({ length: 24 }, () => {
          const w = one(a),
            same = a.filter((x) => x.s[0] === w.s[0] && x.s[1] !== w.s[1]),
            place = one(same)?.s[1],
            rest = mixed(same.filter((x) => x.s[1] === place)).slice(0, 3);
          return rest.length < 3
            ? null
            : ask(tr('askStress'), [w.w, ...rest.map((x) => x.w)], w.w, {
                why: tr('whyStress', w.s[1], place),
                page: 'stress',
              });
        }).filter(Boolean);
      },
      hear: (count) =>
        sample(hear, count).map((a) => {
          const w = one(a);
          return ask(tr('askHear'), a, w, { say: w });
        }),
      write: (count) =>
        sample(bank, count).map((c) => ({ q: tr('askWrite'), write: true, say: [c.word, c.ipa], options: [] })),
    };
    const plan = {
      all: { spelling: 3, hear: 2, write: 1, rhyme: 1, silent: 1, ipa: 1, stress: 1 },
      listen: { hear: 7, write: 3 },
      read: { spelling: 5, rhyme: 2, silent: 1, ipa: 2 },
      stress: { stress: 10 },
    }[mode];
    return mixed(Object.entries(plan).flatMap(([k, n]) => make[k](n).slice(0, n)));
  }
  function practicePage() {
    $('pg').innerHTML = `<section>${backLink('sounds', tr('sounds'))}<div id="drill">${drillView()}</div></section>`;
  }
  function drillView() {
    if (!drill)
      return `<h2>${tr('practice')}</h2><p class="mut" style="margin-bottom:14px">${tr('practiceText')}</p><div class="lrows">${Object.entries(
        MODES,
      )
        .map(
          ([k, icon]) =>
            `<button class="lrow topic" data-drill="${k}"><span class="tic" aria-hidden="true">${icon}</span><span><b>${tr('modeNames')[k]}</b><span class="mut small">${tr('modeNotes')[k]}</span></span></button>`,
        )
        .join('')}</div>`;
    const { items, i, ok, picked } = drill,
      total = items.length;
    if (i >= total) {
      const missed = items.filter((x) => x.miss);
      return `<div class="pic" aria-hidden="true">${ok / total >= 0.8 ? '🎉' : '💪'}</div><p class="big">${tr('of', ok, total)}</p><p>${tr(ok / total >= 0.8 ? 'drillGood' : 'drillAgain')}</p>${missed.length ? `<h3 class="ch">${tr('listenAgain')}</h3><div class="row">${missed.map((x) => wordButton(x.write ? x.say : x.letters ? x.also : x.options[x.right])).join('')}</div>` : ''}<div class="row" style="margin-top:18px"><button class="pri" data-drill="${drill.mode}">${lab('practiseAgain')}</button><button data-a="endDrill">${tr('otherPractice')}</button></div>`;
    }
    const x = items[i],
      done = picked !== null,
      good = done && picked === (x.write ? 'right' : x.right);
    const play = x.say
      ? `<div class="row"><button class="pri hear" data-say="${esc(clean(x.say[0]))}">${lab('listen')}</button><button data-say="${esc(clean(x.say[0]))}" data-slow="1">${lab('slower')}</button></div>`
      : '';
    const options = x.options
      .map((o, n) => {
        const cls = !done ? '' : n === x.right ? 'yes' : n === picked ? 'no' : '',
          mark = cls === 'yes' ? '✅ ' : cls === 'no' ? '❌ ' : '';
        // After the answer every option can be heard
        return done && !x.letters
          ? `<button class="${cls}" data-say="${esc(clean(o[0]))}" lang="en">${mark}${written(o[0])} ${ipaOf(o)} <span aria-hidden="true">🔊</span></button>`
          : `<button class="${cls}" data-pick="${n}" ${done ? 'disabled' : ''} lang="en">${mark}${written(o[0])}</button>`;
      })
      .join('');
    const answer =
      x.write && !done
        ? `<form id="dict" class="row" style="flex-wrap:nowrap"><input id="heard" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="pri" style="flex:none">${tr('checkAnswer')}</button></form>`
        : '';
    return `<div class="meter" style="color:inherit"><span>${tr('of', i + 1, total)}</span>${progressBar(i + 1, total)}<button class="quiet" data-a="endDrill" aria-label="${tr('leave')}">✕ ${tr('endPractice')}</button></div><div class="qz"><p class="q">${x.q}</p>${play}${options ? `<div class="opts two">${options}</div>` : ''}${answer}${
      done
        ? `<div class="verdict v${good ? 3 : 1}" role="status"><b>${good ? '✅ ' + tr('right') : '❌ ' + tr('wrongPick')}</b>${x.why ? ` ${x.why}` : ''}${x.write ? ` <span lang="en">${esc(x.say[0])}</span> ${ipaOf(x.say)}` : ''}${x.typed && !good ? `<br><span class="mut">${tr('youWrote', esc(x.typed))}</span>` : ''}</div>${x.also ? `<div class="row">${wordButton(x.also)}</div>` : ''}<div class="row"><button class="pri" data-a="drillNext">${tr(i + 1 < total ? 'next' : 'showResult')}${ARROW}</button>${x.page ? `<button class="quiet" data-go="sounds/${x.page}">${tr('seeRule')}</button>` : ''}</div>`
        : x.say
          ? ''
          : `<p class="tip">${tr('sayFirst')}</p>`
    }</div>`;
  }
  function drawDrill(focus) {
    $('drill').innerHTML = drillView();
    if (focus) $('drill').querySelector(focus)?.focus({ preventScroll: true });
  }
  const sayItem = () => {
    const x = drill?.items[drill.i];
    if (x?.say) speak(clean(x.say[0]));
  };
  function saveDrill(answered) {
    if (!answered) return;
    drills = [...drills, { d: T(), ok: drill.ok, of: answered }].slice(-200);
    put('drills', drills);
  }
  function startDrill(mode) {
    drill = { mode, items: questions(mode), i: 0, ok: 0, picked: null };
    drawDrill('.hear, #heard');
    scrollTo(0, 0);
    sayItem();
  }
  function pick(answer) {
    if (!drill || drill.picked !== null) return;
    const x = drill.items[drill.i];
    drill.picked = answer;
    if (answer === (x.write ? 'right' : x.right)) drill.ok++;
    else x.miss = true;
    drawDrill('[data-a="drillNext"]');
  }
  function checkHeard(typed) {
    const x = drill.items[drill.i],
      a = cleanTyped(typed),
      w = cleanTyped(x.say[0]);
    if (!hasLetters(typed)) return;
    x.typed = typed.trim();
    pick(a === w || SAME.some((g) => g.includes(a) && g.includes(w)) ? 'right' : 'wrong');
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
    return { r, pct: r ? Math.round((ok / r) * 100) : null, days, n, by, hard: hardWords() };
  }
  function report() {
    const s = stats(),
      x = tests.at(-1);
    return tr('report', {
      ...s,
      goal: weekGoal(),
      date: new Date().toLocaleDateString(language === 'en' ? 'en-GB' : language),
      learning: s.by('learning'),
      learned: s.by('learned'),
      active: s.by('active'),
      test: x,
      hard: s.hard.map((c) => c.word).join(', '),
    });
  }
  // ---------- history and calendar, shared by the Progress page and the report
  let period = 'week',
    calendarBack = 0;
  const dateOf = (t) => new Date(t * 864e5), // day numbers are dates in UTC
    say = (t, o) => dateOf(t).toLocaleDateString(language === 'en' ? 'en-GB' : language, { ...o, timeZone: 'UTC' }),
    monday = (t) => t - ((t + 3) % 7),
    answersOn = (t) => (L[t] ? L[t].n + L[t].r : 0),
    levelOf = (n) => (!n ? 0 : n < 10 ? 1 : n < 30 ? 2 : n < 60 ? 3 : 4);
  // The last bars: { label, second, n, r } for days, weeks or months
  function historyBars(unit, count) {
    const t = T(),
      bars = [];
    const sum = (from, to) => {
      let n = 0,
        r = 0;
      for (let i = from; i < to; i++) {
        n += L[i]?.n || 0;
        r += L[i]?.r || 0;
      }
      return { n, r };
    };
    for (let i = count - 1; i >= 0; i--) {
      if (unit === 'day')
        bars.push({
          label: say(t - i, { day: 'numeric' }),
          second: i === count - 1 || dateOf(t - i).getUTCDate() === 1 ? say(t - i, { month: 'short' }).slice(0, 3) : '',
          ...sum(t - i, t - i + 1),
        });
      else if (unit === 'week') {
        const m = monday(t) - i * 7,
          before = dateOf(m - 7);
        bars.push({
          label: say(m, { day: 'numeric' }),
          second:
            i === count - 1 || before.getUTCMonth() !== dateOf(m).getUTCMonth()
              ? say(m, { month: 'short' }).slice(0, 3)
              : '',
          ...sum(m, m + 7),
        });
      } else {
        const d = dateOf(t),
          from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1) / 864e5,
          to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1) / 864e5;
        bars.push({
          label: say(from, { month: 'short' }).slice(0, 3),
          second: i === count - 1 || dateOf(from).getUTCMonth() === 0 ? String(dateOf(from).getUTCFullYear()) : '',
          ...sum(from, to),
        });
      }
    }
    return bars;
  }
  // Weeks as columns, Monday at the top. back: how many pages earlier
  function calendar(count, back = 0) {
    const last = monday(T()) - back * count * 7;
    const cols = Array.from({ length: count }, (_, i) => {
      const m = last - (count - 1 - i) * 7,
        first = [0, 1, 2, 3, 4, 5, 6].find((d) => m + d <= T() && dateOf(m + d).getUTCDate() === 1);
      return {
        month: i === 0 || first !== undefined ? say(m + (i === 0 ? 0 : first), { month: 'short' }).slice(0, 3) : '',
        days: [0, 1, 2, 3, 4, 5, 6].map((d) => {
          const t = m + d;
          return t > T()
            ? null
            : { t, day: dateOf(t).getUTCDate(), level: Math.max(levelOf(answersOn(t)), counted(L[t]) ? 1 : 0) };
        }),
      };
    });
    // no room for two names side by side
    if (cols.slice(1, 3).some((w) => w.month)) cols[0].month = '';
    return cols;
  }
  function historySection() {
    const bars = historyBars(period, 12),
      most = Math.max(1, ...bars.map((b) => b.n + b.r)),
      total = bars.reduce((a, b) => a + b.n + b.r, 0);
    return `<section><h2>${tr('history')}</h2><div class="seg small" style="margin-bottom:14px">${['day', 'week', 'month'].map((k) => `<button data-period="${k}" aria-pressed="${period === k}">${tr('periods')[k]}</button>`).join('')}</div><div class="hist" role="img" aria-label="${tr('historyLabel', total)}">${bars
      .map((b) => {
        const all = b.n + b.r;
        return `<div><span class="num">${all || ''}</span><i style="height:${(all / most) * 120}px"><u style="height:${all ? (b.n / all) * 100 : 0}%"></u></i><span>${b.label}</span><span>${b.second}</span></div>`;
      })
      .join(
        '',
      )}</div><p class="legend small mut"><i class="l-r"></i>${tr('reportRevised')} <i class="l-n"></i>${tr('newWords')}</p></section>`;
  }
  function calendarSection() {
    const weeksShown = 15,
      cols = calendar(weeksShown, calendarBack),
      first = Math.min(...Object.keys(L).map(Number), T());
    const cell = (x) =>
      x
        ? `<button class="c${x.level} ${x.t === T() ? 'now' : ''}" data-day="${x.t}" tabindex="-1">${x.day}</button>`
        : '<span></span>';
    return `<section><h2>${tr('calendar')}</h2><div class="cal" role="group" aria-label="${tr('calendar')}">${cols.map((w) => `<div><span class="mon">${w.month}</span>${w.days.map(cell).join('')}</div>`).join('')}<div class="wdays"><span class="mon"></span>${tr(
      'days',
    )
      .map((d) => `<span>${d}</span>`)
      .join(
        '',
      )}</div></div><div class="row" style="justify-content:space-between;margin-top:10px"><div><button class="quiet" data-a="earlier" ${cols[0].days[0].t > first ? '' : 'disabled'}>‹ ${tr('earlier')}</button>${calendarBack ? `<button class="quiet" data-a="later">${tr('later')} ›</button>` : ''}</div><p class="legend small mut">${tr('fewer')} <i class="c0"></i><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> ${tr('moreNumber')}</p></div><p class="tip"><span aria-hidden="true">👆</span> ${tr('tapDay')}</p></section>`;
  }
  function progress() {
    if (learn().length) mark();
    const s = stats(),
      mx = Math.max(1, ...STAGES.slice(1).map(s.by)),
      bk = get('backup', 0);
    $('pg').innerHTML =
      `${tasksSection()}<section><h2>${tr('last7')}</h2><div class="nums"><div class="s-blue"><span aria-hidden="true">📅</span><b>${s.days}</b>${tr('studyDays')}</div><div class="s-learning"><span aria-hidden="true">✨</span><b>${s.n}</b>${tr('newWords')}</div><div class="s-learned"><span aria-hidden="true">🎯</span><b>${s.pct === null ? '–' : s.pct + '%'}</b>${tr('correct')}</div><div class="s-active"><span aria-hidden="true">📝</span><b>${tests.length ? tests.at(-1).ok + '/' + tests.at(-1).of : '–'}</b>${tr('lastTest')}</div></div><div class="row" style="margin-top:16px"><button class="pri" data-go="report">${lab('myReport')}</button><button data-a="test" ${canTest() ? '' : 'disabled'}>${lab('test')}</button></div><p class="mut small" style="margin-top:8px">${tr('testRule')}</p></section>
  ${historySection()}${calendarSection()}<section><h2>${tr('stages')}</h2>${STAGES.slice(1)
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
    return `<div style="margin-bottom:16px"><b>${{ s: drawing(STATUS.learned), u: drawing(STATUS.active), w: '<span aria-hidden="true">🏆</span>' }[k]} ${tr('goalNames')[k]}: ${v}</b>${nx ? `<div style="height:12px;background:var(--soft);border-radius:9px;margin:6px 0;overflow:hidden"><i style="display:block;height:100%;width:${(v / nx) * 100}%;background:var(--${{ s: 'learned', u: 'active', w: 'learning' }[k]})"></i></div>` : ''}<span class="mut small">${nx ? tr('nextGoal', nx) : tr('goalsDone')}${got ? tr('reached', got) : ''}</span></div>`;
  }).join('')}<p class="mut small">${tr('goalsNote')}</p></section>
  <section><h2>${tr('backup')}</h2><p>${bk ? tr('lastBackup', new Date(bk).toLocaleDateString(language === 'en' ? 'en-GB' : language)) : tr('noBackup')} ${tr('backupText')}</p><div class="row" style="margin-top:12px"><button data-a="backup">${lab('saveBackup')}</button><button data-a="restore">${lab('restore')}</button><input id="file" type="file" accept=".json,application/json" hidden></div></section>`;
  }
  // ---------- restoring a backup: js/backup.js reads the file
  let chosenBackup = null;
  // What is in the file and what is on this device, before anything changes
  function askRestore(d, file) {
    const days = (log) => Object.values(log || {}).filter(counted).length,
      lastDay = Math.max(0, ...Object.keys(d.log || {}).map(Number)),
      date = d.at
        ? new Date(d.at).toLocaleDateString(language === 'en' ? 'en-GB' : language, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : lastDay
          ? say(lastDay, { day: 'numeric', month: 'long', year: 'numeric' })
          : '–';
    const line = (name, a, b) => `<tr><th scope="row">${name}</th><td>${a}</td><td>${b}</td></tr>`;
    $('sheetbox').innerHTML =
      `<h2>${tr('restoreAsk')}</h2><p class="mut small">${esc(file.name)}</p><table class="cmpt"><tr><td></td><th scope="col">${tr('inBackup')}</th><th scope="col">${tr('onDevice')}</th></tr>${line(tr('backupDate'), date, tr('today'))}${line(tr('yourName'), esc(d.opt?.name || '–'), esc(opt.name || '–'))}${line(tr('backupWords'), Object.keys(d.p).length, Object.keys(P).length)}${line(tr('studyDays'), days(d.log), days(L))}</table><p>${tr('restoreText')}</p><div class="row"><button class="pri" data-a="applyBackup">${lab('restoreNow')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  // Joins the backup with what is here. For each word and day the version with more study stays.
  function applyBackup(d) {
    const more = (a, b, size) => {
      const o = { ...a };
      for (const k in b) if (!o[k] || size(b[k]) > size(o[k])) o[k] = b[k];
      return o;
    };
    const union = (a, b) => {
      const seen = new Set();
      return [...(Array.isArray(a) ? a : []), ...b]
        .filter((x) => {
          const key = JSON.stringify(x);
          return !seen.has(key) && seen.add(key);
        })
        .sort((x, y) => x.d - y.d);
    };
    const now = Object.fromEntries(KEYS.map((k) => [k, get(k, null)]));
    put(
      'p',
      more(d.p, P, (x) => (x.n || 0) * 1e6 + (x.last || 0)),
    );
    const merged = get('p', {}),
      unfinished = Object.entries(more(d.begun || {}, begun, (x) => x.k)).filter(([id]) => !merged[id]);
    put('begun', Object.fromEntries(unfinished));
    put(
      'log',
      more(d.log || {}, L, (x) => x.r + x.n),
    );
    for (const k of ['used', 'checked', 'miles']) put(k, { ...d[k], ...now[k] });
    put('sents', union(d.sents, sents).slice(-300));
    put('tests', union(d.tests, tests));
    put('drills', union(d.drills, drills).slice(-200));
    if (!recent.length && d.recent) put('recent', d.recent);
    const best = Math.max(opt.speedBest || 0, d.opt?.speedBest || 0);
    put('opt', { ...opt, ...d.opt, ...(best && { speedBest: best }) });
    read();
    applyLanguage();
    applyLook();
    build();
    show();
    toast('✅ ' + tr('restored'));
  }

  // ---------- report: js/report.js draws it, here are the numbers
  function reportPages() {
    const drilled = drills
      .filter((x) => T() - x.d < 7)
      .reduce((a, x) => ({ ok: a.ok + x.ok, of: a.of + x.of }), { ok: 0, of: 0 });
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
        weekGoal: weekGoal(),
        n: s.n,
        r: s.r,
        pct: s.pct,
        test: tests.at(-1),
        by: { learning: s.by('learning'), learned: s.by('learned'), active: s.by('active') },
        words: learn()
          .filter((c) => !P[c.id].known && t - P[c.id].at < 7)
          .map(item),
        hard: s.hard.map(item),
        all:
          opt.reportWords !== false &&
          learn()
            .sort((a, b) => a.word.localeCompare(b.word, 'en'))
            .map((c) => ({ ...item(c), level: c.level, stage: stage(c) })),
        history: historyBars(T() - Math.min(...Object.keys(L).map(Number), T()) < 84 ? 'week' : 'month', 12),
        calendar: calendar(26),
        totals: [
          [s.n + s.r, tr('reportAnswers')],
          [learn().length, tr('reportStarted')],
          [GOALS[2][2](), tr('goalNames').w.toLowerCase()],
          [drilled.of ? Math.round((drilled.ok / drilled.of) * 100) + '%' : '–', tr('reportSounds')],
        ],
      },
      theme,
    );
  }
  function reportPage() {
    $('pg').innerHTML =
      `<section>${backLink('progress', tr('progress'))}<h2>${tr('myReport')}</h2><p class="mut">${tr('reportText')}</p><button class="pickrow" style="margin-top:14px" role="checkbox" aria-checked="${opt.reportWords !== false}" data-a="reportWords">${box(opt.reportWords !== false)}<span><b>${tr('withWords')}</b> <span class="mut small">${tr('withWordsText', learn().length)}</span></span></button><div class="row" style="margin:14px 0 18px"><button class="pri" data-a="pdf">${lab('savePdf')}</button></div><div id="sheet"></div></section>`;
    const pages = reportPages(),
      shown = pages.slice(0, 4).map((page) => page(1));
    shown[0].setAttribute('role', 'img');
    shown[0].setAttribute('aria-label', report());
    $('sheet').append(...shown);
    if (pages.length > shown.length)
      $('sheet').insertAdjacentHTML('beforeend', `<p class="mut">${tr('morePages', pages.length - shown.length)}</p>`);
    preparePdf(pages);
  }
  // The PDF is made as soon as the page opens, so it is ready when the button is pressed
  let pdfFile = null,
    pdfTurn = 0;
  function preparePdf(pages) {
    const turn = ++pdfTurn;
    pdfFile = pagesToPdf(pages, () => turn !== pdfTurn || parse(view).page !== 'report').then(
      (bytes) =>
        bytes &&
        new File([bytes], `English-report-${new Date().toLocaleDateString('sv')}.pdf`, { type: 'application/pdf' }),
    );
    pdfFile.catch(() => {});
  }
  // On paper the progress and report pages become the designed report, however printing was started
  addEventListener('beforeprint', () => {
    const page = parse(view).page,
      use = SETS.length && (page === 'progress' || page === 'report');
    document.body.classList.toggle('printing', !!use);
    $('print').hidden = !use;
    $('print').replaceChildren(...(use ? reportPages().map((page, i, all) => page(all.length > 6 ? 1.1 : 1.5)) : []));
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
  // ---------- learning goals page
  const goalsText = () =>
    `${myLevels().join(', ')} · ${myTopics() ? tr('topicsCount', myTopics().length) : tr('allTopics').toLowerCase()}`;
  const box = (on) => `<i class="tick ${on ? 'y' : ''}" aria-hidden="true">${on ? '✓' : ''}</i>`;
  const levelPicker = () =>
    `<div class="lrows">${LEVELS.filter((l) => l.choose)
      .map((l) => {
        const on = myLevels().includes(l.id);
        return `<button type="button" class="pickrow" role="checkbox" aria-checked="${on}" data-level="${l.id}">${box(on)}<span><b>${l.id}</b> <span class="mut small">${esc(text(l.text))}</span></span></button>`;
      })
      .join('')}</div>`;
  function goalsPage() {
    const mine = myTopics(),
      fresh = (id) => WORDS.filter((c) => !P[c.id] && c.set === id && levelFits(c)).length;
    const topic = (id, icon, name, n, on) =>
      `<button class="tile gt ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-topic="${id}">${box(on)}<span class="tic" aria-hidden="true">${icon}</span><b>${esc(name)}</b><span class="mut small">${tr('newCount', n)}</span></button>`;
    $('pg').innerHTML =
      `<section>${backLink('settings', tr('settings'))}<h2>${tr('goalsPage')}</h2><p class="mut">${tr('goalsPageText')}</p></section>
  <section><h2>${tr('levels')}</h2>${levelPicker()}</section>
  <section><h2>${tr('topicsTitle')}</h2><button class="pickrow" role="checkbox" aria-checked="${!mine}" data-topic="">${box(!mine)}<span><b>${tr('allTopics')}</b> <span class="mut small">${tr('newCount', WORDS.filter((c) => !P[c.id] && levelFits(c)).length)}</span></span></button><p class="mut small" style="margin:10px 0">${tr('orChoose')}</p><div class="tiles">${SETS.map((x) => topic(x.id, x.icon || '📁', topicName(x), fresh(x.id), !!mine?.includes(x.id))).join('')}</div></section>
  <section><h2>${tr('plan')}</h2><label for="perday">${tr('perDay')}</label><div class="stepper"><button data-a="less" aria-label="${tr('fewer')}">−</button><input id="perday" type="number" inputmode="numeric" min="0" max="200" step="1" value="${opt.day}"><button data-a="plus" aria-label="${tr('moreNumber')}">+</button></div><p id="perdaynote" class="mut small" style="margin-top:10px">${tr('planText', opt.day)}</p><p style="font-weight:600;margin:20px 0 8px">${tr('weekPlan')}</p><div class="seg wdn">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button data-week="${n}" aria-pressed="${weekGoal() === n}">${n}</button>`).join('')}</div></section><div id="goalsum" role="status">${goalSummary()}</div>`;
  }
  function goalSummary() {
    const n = waiting().length;
    return `<span aria-hidden="true">${n ? '🎯' : '⚠️'}</span> ${n ? tr('goalSum', n, opt.day ? Math.ceil(n / opt.day) : 0) : tr('taskNoMatch')}`;
  }
  // After a tap the page is drawn again; the place, the typed name and the focus stay
  function redraw(focus) {
    const y = scrollY,
      typed = $('name')?.value;
    show();
    if (typed !== undefined && $('name')) $('name').value = typed;
    scrollTo(0, y);
    document.querySelector(focus)?.focus({ preventScroll: true });
  }
  function settings() {
    $('pg').innerHTML =
      `<section><h2><span aria-hidden="true">👤</span> ${tr('yourName')}</h2><form id="nameform" class="row" style="flex-wrap:nowrap"><input id="name" maxlength="30" autocomplete="given-name" aria-label="${tr('yourName')}" value="${esc(opt.name || '')}"><button class="pri">${tr('save')}</button></form><p class="mut small" style="margin-top:8px">${tr('nameNote')}</p></section>
  <section><button class="lrow topic" style="width:100%" data-go="goals"><span class="tic" aria-hidden="true">🎯</span><span><b>${tr('goalsPage')}</b><span class="mut small">${goalsText()} · ${tr('perDayShort', opt.day)}</span></span></button></section>
  <section><h2><span aria-hidden="true">🎨</span> ${tr('appearance')}</h2>${colourPicker()}<div class="seg" style="margin-top:16px">${['auto', 'light', 'dark'].map((x) => choice('mode', x, `<span aria-hidden="true">${{ auto: '📱', light: '☀️', dark: '🌙' }[x]}</span> ${tr('modes')[x]}`, (opt.mode || 'auto') === x)).join('')}</div></section>
  <section id="soundcheck"><h2><span aria-hidden="true">🔊</span> ${tr('soundCheck')}</h2><button data-say="Hello! Can you hear me?">${lab('listen')}</button><p style="margin:12px 0 0;font-weight:600">${tr('noSound')}</p><ul>${tr(
    'soundSteps',
  )
    .map((x) => `<li>${x}</li>`)
    .join('')}</ul></section>
  <section><h2><span aria-hidden="true">🌐</span> ${tr('language')}</h2><div class="seg">${Object.entries(LANGUAGES)
    .map(([k, name]) => choice('lang', k, name, language === k))
    .join('')}</div></section>`;
  }
  function help() {
    $('pg').innerHTML =
      `<section><h2>${tr('help')}</h2><p class="mut" style="margin-bottom:14px">${tr('helpText')}</p>${HELP[language].map(([t, b], i) => `<details ${i ? '' : 'open'}><summary>${t}</summary><div>${b}</div></details>`).join('')}</section>`;
  }
  // The fixed part of the page and the chosen interface language
  function applyLanguage() {
    language = opt?.lang in LANGUAGES ? opt.lang : 'en';
    document.documentElement.lang = language;
    document.title = tr('title');
    document.querySelectorAll('[data-t]').forEach((e) => (e.textContent = tr(e.dataset.t)));
    document.querySelector('nav').setAttribute('aria-label', tr('sections'));
    $('lang').textContent = language.toUpperCase();
    const all = Object.keys(LANGUAGES),
      next = LANGUAGES[all[(all.indexOf(language) + 1) % all.length]];
    $('lang').setAttribute('aria-label', `${tr('language')}: ${LANGUAGES[language]} → ${next}`);
    $('lang').title = `${LANGUAGES[language]} → ${next}`;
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
    goals: goalsPage,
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
    if (page === 'sounds') return ['', 'alphabet', 'chart', 'practice'].includes(id) || !!soundPage(id);
    return page === 'today' || page in PAGE;
  }
  function show() {
    const { page, id } = parse(view),
      tab = ['all', 'set', 'cards', 'word'].includes(page)
        ? 'words'
        : page === 'report'
          ? 'progress'
          : page === 'goals'
            ? 'settings'
            : page;
    document
      .querySelectorAll('nav button,#helpb,#setb')
      .forEach((b) =>
        b.dataset.go === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
      );
    $('stage').hidden = page !== 'today';
    $('pg').hidden = page === 'today';
    if (page !== 'today') clearTimeout(speedTimer);
    page === 'today' ? today() : PAGE[page](id);
    wide();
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
    if ($('sheetbox').open) $('sheetbox').close();
    if (!SETS.length) return;
    scrolls.set(view, scrollY);
    const route = location.hash.slice(1) || 'today';
    view = exists(route) ? route : 'today';
    show();
    scrollTo(0, scrolls.get(view) || 0);
  });
  // Phones show their own menu for saving a file, computers download it
  async function saveFile(file) {
    const d = { files: [file] };
    if (navigator.canShare?.(d) && matchMedia('(pointer:coarse)').matches) {
      try {
        await navigator.share(d);
        return true;
      } catch (e) {
        if (e.name === 'AbortError') return false;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 9000);
    return true;
  }
  function setLanguage(value) {
    if (!SETS.length) opt = load('opt', {});
    opt.lang = value;
    drill = null;
    put('opt', opt);
    applyLanguage();
    if (!SETS.length) return;
    show();
  }
  function setPerDay(n) {
    opt.day = Math.min(200, Math.max(0, Math.round(n) || 0));
    put('opt', opt);
    if ($('perday')) {
      $('perday').value = opt.day;
      $('perdaynote').innerHTML = tr('planText', opt.day);
      $('goalsum').innerHTML = goalSummary();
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
    met() {
      saveSteps(lesson.item.id, { k: 1 });
      undo = null;
      nextQuestion();
    },
    // A known word gives its place in the lesson to another one
    knew() {
      undo = JSON.stringify({ q, done, P, L, recent, sess, lesson, begun });
      const { ids, groups, item } = lesson;
      remember(item.id, 4, true);
      const other = freshAll().find((c) => !ids.includes(c.id));
      for (const list of [ids, groups[0]]) list.splice(list.indexOf(item.id), 1, ...(other ? [other.id] : []));
      nextQuestion();
    },
    nextQuestion,
    cantListen() {
      muted = true;
      hush();
      today();
      toast(tr('readingNow'));
    },
    erase() {
      lesson.item.used.pop();
      today();
    },
    no() {
      undo = JSON.stringify({ q, done, P, L, recent, sess });
      checked['w:' + q[0].id] = 1; // not asked again in the next check
      put('checked', checked);
      q.shift();
      done++;
      shown = null;
      today();
    },
    yes() {
      undo = JSON.stringify({ q, done, P, L, recent, sess, begun });
      const id = q.shift().id;
      remember(id, 4, true);
      done++;
      shown = null;
      today();
    },
    hint() {
      const it = lesson?.item || q[0],
        w = formInExample(BY.get(it.id));
      it.hint = (it.hint || 0) + 1;
      $('hint').hidden = false;
      $('hint').textContent = [...w].map((k, i) => (i < it.hint ? k : '·')).join(' ');
      $('ans').focus();
    },
    give() {
      if (lesson) settle(false);
      else answer('');
    },
    undo() {
      const u = JSON.parse(undo);
      clearTimeout(lessonTimer);
      ({ q, done, P, L, recent, sess, lesson = null, begun = begun } = u);
      put('begun', begun);
      undo = null;
      shown = null;
      put('p', P);
      put('log', L);
      put('recent', recent);
      today();
    },
    home() {
      const saved = !lesson?.hard && lesson?.ids.some((id) => !P[id] && stepOf(id));
      build();
      go('today');
      today();
      scrollTo(0, 0);
      if (saved) toast('💾 ' + tr('lessonSaved'));
    },
    otherWords() {
      wordsFrom++;
      today();
    },
    lang() {
      const all = Object.keys(LANGUAGES);
      setLanguage(all[(all.indexOf(language) + 1) % all.length]);
    },
    less() {
      setPerDay(opt.day - 1);
    },
    plus() {
      setPerDay(opt.day + 1);
    },
    earlier() {
      calendarBack++;
      const y = scrollY;
      progress();
      scrollTo(0, y);
    },
    later() {
      calendarBack = Math.max(0, calendarBack - 1);
      const y = scrollY;
      progress();
      scrollTo(0, y);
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
    drillNext() {
      drill.i++;
      drill.picked = null;
      const end = drill.i >= drill.items.length;
      if (end) saveDrill(drill.items.length);
      drawDrill(end ? '.pri' : '.hear, [data-pick]');
      scrollTo(0, 0);
      sayItem();
    },
    endDrill() {
      // Stopped in the middle: the questions already answered still count
      if (drill.i < drill.items.length) saveDrill(drill.i + (drill.picked === null ? 0 : 1));
      drill = null;
      hush();
      drawDrill('[data-drill]');
      scrollTo(0, 0);
    },
    soundHelp() {
      go('settings');
      $('soundcheck').scrollIntoView();
    },
    closeSound() {
      $('sheetbox').close();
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
    reportWords() {
      opt.reportWords = opt.reportWords === false;
      put('opt', opt);
      redraw('[data-a="reportWords"]');
    },
    async pdf() {
      const wait = setTimeout(() => toast(tr('preparing')), 300);
      let file = null;
      try {
        file = await pdfFile;
      } catch {}
      clearTimeout(wait);
      if (!file) return toast(tr('pdfFailed'));
      const shares = navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches;
      if ((await saveFile(file)) && !shares) toast('✅ ' + tr('pdfSaved'));
    },
    skipName() {
      saveName('');
      today();
    },
    async backup() {
      const d = { app: 'english-words', version: 1, at: Date.now() };
      for (const k of KEYS) d[k] = get(k, null);
      const name = 'english-words-' + new Date().toLocaleDateString('sv') + '.json';
      if (await saveFile(new File([JSON.stringify(d)], name, { type: 'application/json' }))) {
        put('backup', Date.now());
        redraw('[data-a="backup"]');
        toast(tr('checkFile'));
      }
    },
    applyBackup() {
      $('sheetbox').close();
      applyBackup(chosenBackup);
      chosenBackup = null;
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
    if (!SETS.length && !['reload', 'lang'].includes(b.dataset.a)) return;
    const d = b.dataset;
    if (d.say) speak(d.say, d.slow || (slow && view.startsWith('sounds')) ? 0.55 : 0.95);
    else if (d.do) begin(d.do);
    else if (d.day)
      toast(
        tr(
          'dayInfo',
          say(+d.day, { weekday: 'long', day: 'numeric', month: 'long' }),
          L[d.day]?.n || 0,
          L[d.day]?.r || 0,
        ),
      );
    else if (d.period) {
      period = d.period;
      const y = scrollY;
      progress();
      scrollTo(0, y);
    } else if (d.choose) (speed ? speedAnswer : choose)(d.choose);
    else if (d.speed !== undefined) startSpeed(!!d.speed);
    else if (d.tile) putLetter(+d.tile);
    else if (d.pick) pick(+d.pick);
    else if (d.drill) startDrill(d.drill);
    else if (d.sound) openSound(d.sound);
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
    } else if (d.quick !== undefined) quick(d.quick);
    else if (d.level) {
      toggleLevel(d.level);
      redraw(`[data-level="${d.level}"]`);
    } else if (d.topic !== undefined) {
      toggleTopic(d.topic);
      redraw(`[data-topic="${d.topic}"]`);
    } else if (d.week) {
      opt.weekGoals = { ...opt.weekGoals, [wk(T())]: +d.week };
      put('opt', opt);
      redraw(`[data-week="${d.week}"]`);
    } else if (d.a) act[d.a](b);
  });
  // Swipe between the cards of a deck
  // A tap outside the window with one sound closes it
  $('sheetbox').addEventListener('click', (e) => {
    if (e.target === $('sheetbox')) $('sheetbox').close();
  });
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
      if (hasLetters(a)) answer(a);
    } else if (e.target.id === 'dict') checkHeard($('heard').value);
    else if (e.target.id === 'own') own();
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
    if (e.target.id === 'txt') draft = e.target.value;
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
    } else if (t.id === 'jump') {
      $('r-' + t.value)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      t.value = '';
    } else if (t.id === 'perday') {
      setPerDay(+t.value);
    } else if (t.id === 'file') {
      const f = t.files[0];
      if (!f) return;
      t.value = ''; // so the same file can be chosen again
      try {
        chosenBackup = await readBackup(f);
        askRestore(chosenBackup, f);
      } catch {
        toast(tr('badFile'));
      }
    }
  });
  let opened = T();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && SETS.length && opened !== T()) {
      opened = T();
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
    // Usually this takes a moment, so the message appears only on a slow connection
    const slowly = setTimeout(
      () =>
        ($('st').innerHTML =
          `<div class="wait" role="status"><i aria-hidden="true"></i><p>${esc(tr('greeting', new Date().getHours(), opt.name))}</p><p class="small">${tr('loading')}</p></div>`),
      600,
    );
    try {
      const res = await fetch('content.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const content = await res.json();
      LEVELS = content.levels;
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
      clearTimeout(slowly);
      $('st').innerHTML =
        `<div class="card"><p class="ru">${tr('notLoaded')}</p><p>${tr('notLoadedText')}</p><div class="end"><button class="pri" data-a="reload">${tr('tryAgain')}</button></div></div>`;
      return;
    }
    clearTimeout(slowly);
    read();
    scan();
    build();
    history.scrollRestoration = 'manual';
    const route = location.hash.slice(1) || 'today';
    view = exists(route) ? route : 'today';
    history.replaceState({ n: 0 }, '', location.hash);
    show();
  }
  start();
}
