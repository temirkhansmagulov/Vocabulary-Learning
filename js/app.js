// The app itself: screens, sessions and buttons. Content comes from content.json (see README).
{
  let ready = false, // true when everything is loaded and taps are accepted
    STARTER = null, // the course from content.json, also when the learner has deleted it: Sounds and answer options use it
    READY = new Map(), // id -> course: all the courses that come with the app, the starter one too
    RESERVE = new Map(), // cards of the starter course
    RANK = new Map(), // card id -> its place in the order of learning, for the courses that come with the app
    COURSES = [], // { id, name, levels, sets, words, base, mask, edited, exported, starter }, the starter one first
    SETS = [], // topics of all courses
    WORDS = [],
    SOUNDS = {},
    SYNONYMS = [],
    VERBS = [], // the irregular ones
    BY = new Map(),
    PREVIOUS = new Map(), // card id -> the earlier card with the same spelling
    LINKS = new Map(); // card id -> ids of identical words in different courses, they share progress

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
  let P, L, used, recent, diary, opt, checked, miles, begun, apart, names;
  function read() {
    P = get('p', {});
    L = get('log', {});
    used = get('used', {});
    recent = get('recent', []);
    diary = get('diary', []);
    opt = { day: 6, size: 6, ...get('opt', {}) };
    checked = get('checked', {});
    miles = get('miles', {});
    begun = get('begun', {});
    apart = get('apart', []);
    names = get('names', {});
    share();
    drills = get('drills', []);
    fixes = get('fixes', {});
    verbState = get('verbs', {});
  }
  const mixes = new Map(); // sorting asks for the same words again and again
  const mixd = (w) => {
    let h = mixes.get(w);
    if (h === undefined) {
      h = 7;
      for (const k of w) h = (h * 31 + k.charCodeAt(0)) % 9973;
      mixes.set(w, h);
    }
    return h;
  };
  const spread = (id) => (mixd(id) % 11) / 11; // words learned together don't all come back on one day
  const cardOf = (id) => BY.get(id) || RESERVE.get(id);
  // Wrong answer options come from all words. With few words of their own, learners also get words of the starter course.
  // A course that is off gives no options, or a beginner would get words for IELTS.
  const pool = () => {
    const mine = WORDS.filter((c) => isOn(c.course) || P[c.id]);
    return mine.length < 60
      ? [...mine, ...[...RESERVE.values()].filter((c) => !mine.some((x) => x.id === c.id))]
      : mine;
  };
  const setOf = (id) => SETS.find((s) => s.id === id),
    courseOf = (id) => COURSES.find((c) => c.id === id),
    nameOf = (x) => (typeof x.name === 'string' ? x.name : (x.name[language] ?? x.name.en)),
    topicName = (s) => nameOf(s) || nameOf(courseOf(s.course)),
    setName = (id) => topicName(setOf(id));
  // ---------- identical words of different courses: every one of them has the same progress
  const linked = (id) => LINKS.get(id) || [id];
  // A page needs the same lists of words many times. While it is drawn, each list is made only once.
  let lists = null;
  const once = (make) => () => {
    if (!lists) return make();
    if (!lists.has(make)) lists.set(make, make());
    return lists.get(make);
  };
  const drawn =
    (draw) =>
    (...a) => {
      const first = !lists;
      lists ||= new Map();
      try {
        return draw(...a);
      } finally {
        if (first) lists = null;
      }
    };
  function setP(id, value) {
    lists?.clear();
    for (const x of linked(id)) P[x] = value;
  }
  function setBegun(id, value) {
    lists?.clear();
    for (const x of linked(id))
      if (value) begun[x] = value;
      else delete begun[x];
    put('begun', begun);
  }
  // After courses or progress change: the card with more reviews gives its progress to the others
  function share() {
    for (const ids of new Set(LINKS.values())) {
      const best = ids.map((id) => P[id]).reduce((x, y) => (!x || (y && y.n > x.n) ? y : x), undefined);
      if (best) for (const id of ids) P[id] = best;
      for (const store of [used, begun]) {
        const has = ids.find((id) => store[id]);
        if (has) for (const id of ids) store[id] = store[has];
      }
    }
  }
  // One card of the group is used for learning: the first one that fits the goals, and later the first one in the list
  const leads = (c) => {
    const ids = LINKS.get(c.id);
    if (!ids) return true;
    const own = ids.map((id) => BY.get(id)).filter(Boolean);
    return ((P[c.id] ? null : own.find(fits)) || own[0]) === c;
  };

  // ---------- learning goals: opt.courses = { [course]: { on, levels, topics } }.
  // Without levels or topics everything in the course is chosen. New courses are off until they are ticked.
  const goal = (k) => opt.courses?.[k] || { on: k === MAIN },
    isOn = (k) => !!goal(k).on,
    onCourses = () => COURSES.filter((c) => isOn(c.id));
  function setGoal(k, change) {
    lists?.clear();
    opt.courses = { ...opt.courses, [k]: { ...goal(k), ...change } };
    put('opt', opt);
  }
  const canChoose = (k) =>
      courseOf(k)
        .levels.filter((l) => l.choose)
        .map((l) => l.id),
    myLevels = (k) => canChoose(k).filter((l) => !goal(k).levels || goal(k).levels.includes(l)),
    myTopics = (k) => {
      const a = (goal(k).topics || []).filter((id) => setOf(id));
      return a.length ? a : null; // null: all topics
    };
  // The goals of a course, ready for thousands of quick questions. They are read again after a change.
  let rules = new Map(),
    rulesOf;
  function rule(k) {
    if (rulesOf !== opt.courses) {
      rules = new Map();
      rulesOf = opt.courses;
    }
    if (!rules.has(k)) {
      const { levels } = courseOf(k),
        mine = myLevels(k);
      rules.set(k, {
        on: isOn(k),
        // a level that can't be chosen yet is taught with another one
        levels: new Set(levels.filter((l) => mine.includes(l.choose ? l.id : l.with)).map((l) => l.id)),
        topics: myTopics(k),
        rank: new Map(levels.map((l, i) => [l.id, i])),
      });
    }
    return rules.get(k);
  }
  const levelRank = (c) => rule(c.course).rank.get(c.level) ?? -1,
    levelFits = (c) => !c.level || rule(c.course).levels.has(c.level),
    fits = (c) => {
      const { on, topics } = rule(c.course);
      return on && levelFits(c) && (!topics || topics.includes(c.set));
    },
    waiting = once(() => WORDS.filter((c) => !P[c.id] && fits(c) && leads(c)));
  function toggleCourse(k) {
    if (isOn(k) && onCourses().length === 1) return toast(tr('oneCourse'));
    setGoal(k, { on: !isOn(k) });
  }
  function toggleLevel(k, id) {
    const now = myLevels(k),
      next = now.includes(id) ? now.filter((l) => l !== id) : [...now, id];
    if (!next.length) return toast(tr('oneLevel'));
    setGoal(k, { levels: canChoose(k).filter((l) => next.includes(l)) });
  }
  // "All topics" is one choice of its own: the first topic ticked replaces it, unticking the last one brings it back
  function toggleTopic(k, id) {
    const now = myTopics(k) || [],
      next = !id ? [] : now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    setGoal(k, { topics: next.length && next.length < courseOf(k).sets.length ? next : undefined });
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
  // New words come from every ticked course in turn. Built-in course: easier levels first, then common words first with the topics
  // mixed (RANK). Words that the learner added to it come first in their level.
  // The learner's own courses: levels, then the order of the file.
  const inOrder = (a, b) =>
    levelRank(a) - levelRank(b) ||
    (courseOf(a.course).starter
      ? (RANK.get(a.id) ?? -1) - (RANK.get(b.id) ?? -1) || mixd(a.id) - mixd(b.id)
      : a.n - b.n);
  const freshAll = once(() => {
    // begun[id].t: the day when a word that was put aside comes back
    const all = waiting().filter((c) => !tooEarly(c) && !(begun[c.id]?.t > T())),
      ordered = onCourses().map((k) => all.filter((c) => c.course === k.id).sort(inOrder));
    // skipped words come after all the others, the one that was skipped first before the rest
    const skipped = (c) => begun[c.id]?.z || 0;
    return inTurn(ordered).sort((a, b) => stepOf(b.id) - stepOf(a.id) || skipped(a) - skipped(b));
  });
  // How many steps of the lesson a new word has finished
  const stepOf = (id) => Math.min(begun[id]?.k || 0, LESSON_STEPS.length - 1);
  // The only definition of a started word: it has progress, or its lesson is not finished. Every number on every page uses it.
  // What a word is now comes from P and begun. What was done on a day comes from L, and starting again doesn't change it.
  const isStarted = (c) => !!P[c.id] || stepOf(c.id) > 0,
    countStarted = (cards) => cards.filter(isStarted).length;
  const day = () => (L[T()] ??= { n: 0, r: 0, ok: 0 });
  let view = 'today',
    q = [],
    done = 0,
    shown = null,
    sess = [],
    mode = 'home', // home, study, check
    lesson = null, // the lesson with new words, see «new words»
    taught = [], // words finished in this lesson
    aside = [], // words with too many mistakes in this lesson
    speed = null, // the speed round
    muted = false, // no listening questions until the lesson ends
    cheered = false, // the end of this lesson was celebrated
    undos = [], // what was before the last answers, for the Back button, see keep()
    deck = null,
    drills = [],
    fixes = {}, // corrected questions of the sound practice
    verbState = {},
    test = null, // the practice of verb forms
    drill = null,
    slow = false;
  const learn = once(() => WORDS.filter((c) => P[c.id] && leads(c))),
    knownMode = () => (KNOWN_MODES.includes(opt.known) ? opt.known : KNOWN_MODES[0]),
    due = once(() => {
      const known = new Set(
        knownToday(
          learn().map((c) => [c.id, P[c.id]]),
          knownMode(),
          T(),
        ),
      );
      return learn()
        .filter((c) => (P[c.id].known ? known.has(c.id) : P[c.id].due <= T()))
        .sort((a, b) => R(T() - P[a.id].last, P[a.id].s) - R(T() - P[b.id].last, P[b.id].s));
    });
  const stage = (c) => {
    const p = P[c.id];
    if (!p) return stepOf(c.id) ? 'learning' : 'new'; // a word of an unfinished lesson is started too
    return used[c.id] ? 'active' : p.s >= LEARNED_DAYS || p.known ? 'learned' : 'learning';
  };
  const hardWords = () => learn().filter((c) => isHard(P[c.id]));

  // ---------- how far the learner is. Only a word that stays in memory is finished: one used in the diary may still be forgotten
  const isKept = (c) => !!P[c.id] && (P[c.id].s >= LEARNED_DAYS || !!P[c.id].known);
  const finished = (cards) => cards.length > 0 && cards.every(isKept);
  // One step at a time: the first chosen level that still has new words, then the first one that is not learned.
  // A course without levels is one step.
  const levelNow = once(() => {
    const steps = onCourses().flatMap((k) => {
        const own = WORDS.filter((c) => c.course === k.id),
          levels = myLevels(k.id);
        return levels.length
          ? levels.map((l) => ({ k, l, id: `level:${k.id}/${l}`, cards: own.filter((c) => c.level === l) }))
          : [{ k, l: '', cards: own }];
      }),
      full = steps.filter((x) => x.cards.length);
    return full.find((x) => !x.cards.every(isStarted)) || full.find((x) => !finished(x.cards)) || full.at(-1);
  });
  // One digit after the point while the number is small, so that every lesson moves it. 100% only when it is all
  const share100 = (n, of) => {
    const x = (n / of) * 100,
      cut = x < 10 ? Math.floor(x * 10) / 10 : Math.floor(x);
    return `${cut.toLocaleString(locale())}%`;
  };
  function levelLine() {
    const x = levelNow();
    if (!x) return '';
    const of = x.cards.length,
      n = countStarted(x.cards),
      kept = x.cards.filter(isKept).length,
      name = x.l || nameOf(x.k);
    return `<button class="levelline" data-go="${x.id ? `set/${esc(x.id)}` : 'words'}"><span class="top"><b>${esc(name)}</b><span>${tr('levelStarted', n, of)}</span><b>${share100(n, of)}</b></span><span class="two" aria-hidden="true"><i class="on" style="width:${(n / of) * 100}%"></i><i class="kept" style="width:${(kept / of) * 100}%"></i></span><span class="mut small">${kept === of ? `${icon('flower')} ${tr('levelAll', name)}` : tr('levelKept', kept)}</span></button>`;
  }
  // What a lesson or a review has changed: new words, plants that grew, words that became learned
  let plantsBefore = new Map();
  const rememberPlants = () =>
    (plantsBefore = new Map(learn().map((c) => [c.id, { plant: plant(P[c.id]), kept: isKept(c) }])));
  function gains() {
    let grew = 0,
      kept = 0;
    for (const [id, was] of plantsBefore) {
      const c = BY.get(id);
      if (!c || !P[id] || P[id].known) continue;
      if (!was.kept && isKept(c)) kept++;
      else if (plant(P[id]) > was.plant) grew++;
    }
    const fresh = taught.hard ? 0 : taught.length,
      part = (n, sign, key) => (n ? `<span>${icon(sign)} <b>+${n}</b> ${tr(key, n)}</span>` : ''),
      parts = part(fresh, 'new', 'gainNew') + part(grew, 'sprout', 'gainGrew') + part(kept, 'flower', 'gainKept');
    return parts ? `<div class="gains">${parts}</div>` : '';
  }
  const SIGNS = {
    '✅': 'check',
    '🔇': 'mute',
    '🎉': 'trophy',
    '🏆': 'trophy',
    '💾': 'save',
    '✨': 'new',
    '👋': 'smile',
  };
  let tt;
  // back: the number of a deleted thing, for the Undo button
  function toast(m, back) {
    // a message begins with one of these signs, and is shown with the icon
    const sign = Object.keys(SIGNS).find((x) => m.startsWith(x + ' '));
    $('toast').textContent = sign ? m.slice(sign.length + 1) : m;
    if (sign) $('toast').insertAdjacentHTML('afterbegin', icon(SIGNS[sign]) + ' ');
    if (back) $('toast').insertAdjacentHTML('beforeend', ` <button data-untrash="${back}">${tr('undo')}</button>`);
    $('toast').hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => ($('toast').hidden = true), back ? 9000 : 4500);
  }

  // A message can be swiped away in any direction, or closed with a tap
  {
    const box = $('toast');
    let from = null;
    const move = (x, y, fade = 1) => {
      box.style.translate = x || y ? `${x}px ${y}px` : '';
      box.style.opacity = fade === 1 ? '' : fade;
    };
    box.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      from = [e.clientX, e.clientY];
      box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', (e) => {
      if (!from) return;
      const [x, y] = [e.clientX - from[0], e.clientY - from[1]];
      move(x, y, Math.max(0.2, 1 - Math.hypot(x, y) / 160));
    });
    const end = (e) => {
      if (!from) return;
      const far = Math.hypot(e.clientX - from[0], e.clientY - from[1]);
      from = null;
      move(0, 0);
      if (e.type === 'pointerup' && (far < 6 || far > 36)) box.hidden = true;
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
  }

  // ---------- hints that are shown once, at the moment when they are useful
  const seenHint = (key) => !!opt.hints?.[key];
  function markHint(key, value = 1) {
    opt.hints = { ...opt.hints, [key]: value };
    put('opt', opt);
  }
  function hintOnce(key) {
    if (seenHint(key)) return;
    markHint(key);
    toast(tr('hints')[key]);
  }
  // Android lets the page install itself, on the iPhone the learner does it by hand
  let installer = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installer = e;
    if (ready && view === 'today' && mode === 'home') show();
  });
  const installed = () => navigator.standalone || matchMedia('(display-mode:standalone)').matches;
  // The strip at the top of Today: install the app, or save the progress if the last copy is older than a week
  function reminder() {
    const strip = (key, text, name, buttons) =>
      `<div class="strip">${icon(name)}<p>${text}</p>${buttons}<button data-a="hide" data-key="${key}" aria-label="${tr('close')}">${icon('close')}</button></div>`;
    // Once for learners who marked words as known before there was a choice
    if (!seenHint('known') && learn().some((c) => P[c.id].known))
      return strip('known', tr('knownNews'), 'check', `<button data-a="knownSettings">${tr('change')}</button>`);
    if (!installed() && matchMedia('(pointer:coarse)').matches && !seenHint('install')) {
      if (installer)
        return strip('install', tr('installNow'), 'phone', `<button data-a="install">${tr('install')}</button>`);
      // The app on the iPhone's home screen starts with its own empty progress, so later it's no longer good advice
      if (!learn().length)
        return strip('install', tr('installFirst'), 'phone', `<button data-go="help/install">${tr('showMe')}</button>`);
    }
    const since = Math.max(get('backup', 0) / 864e5, opt.hints?.backup || 0, Math.min(...Object.keys(L), Infinity));
    if (learn().length && T() - Math.floor(since) >= 7)
      return strip('backup', tr('timeToSave'), 'save', `<button data-a="backup">${tr('save')}</button>`);
    // Not more than once a week, and not in the week after the plan was changed
    const advice =
      T() - (opt.hints?.plan || 0) >= 7 &&
      freshAll().length &&
      planAdvice({ plan: opt.day, log: L, today: T(), waiting: due().length });
    if (advice)
      return strip(
        'plan',
        tr('planAdvice')[advice.why](advice.rate, advice.plan),
        'goal',
        `<button data-a="takePlan" data-n="${advice.plan}">${tr('takePlan')}</button>`,
      );
    return '';
  }

  // ---------- every answer, for the word pages and for better planning later. It never leaves the device by itself.
  let lastAnswer = null;
  function logAnswer(id, k, ok, chosen) {
    lastAnswer = database
      .run('answers', 'readwrite', (s) => s.add({ t: Date.now(), w: id, k, ok: +ok, ...(chosen && { x: chosen }) }))
      .catch(() => null);
    return lastAnswer;
  }
  async function forgetAnswer(answer = lastAnswer) {
    const key = await answer;
    lastAnswer = null;
    if (key) database.remove('answers', key).catch(() => {});
  }

  // ---------- recently deleted: js/database.js, kept for 30 days
  // kinds: course { record, on }, words { groups: [{ course, words, sets }] }, entry (of the diary), version { record } of a course,
  // progress { keys, answers }, part { p, begun, used } of some words, history { log, recent, answers }
  const KEEP_DAYS = 30,
    KEEP_VERSIONS = 5;
  async function bin(kind, name, data) {
    try {
      const key = await database.put('trash', { kind, name, data, at: Date.now() });
      if (kind === 'version') {
        const old = (await database.all('trash')).filter((x) => x.kind === kind && x.data.record.id === data.record.id);
        for (const x of old.slice(0, -KEEP_VERSIONS)) await database.remove('trash', x.key);
      }
      return key;
    } catch {
      return null;
    }
  }
  const snapshot = async () => ({
    keys: Object.fromEntries(KEYS.map((k) => [k, get(k, null)])),
    answers: await database.all('answers').catch(() => []),
  });
  async function restoreItem(key) {
    const item = (await database.all('trash').catch(() => [])).find((x) => x.key === key);
    if (!item) return;
    const { kind, data } = item;
    if (kind === 'course' || kind === 'version') {
      const now = courseOf(data.record.id);
      if (now) await bin('version', nameOf(now), { record: recordOf(now) });
      if (!(await keepRecord(data.record))) return;
      if (kind === 'course') setGoal(data.record.id, { on: data.on });
    } else if (kind === 'words') {
      const gone = data.groups.find((g) => !courseOf(g.course));
      if (gone) return toast(tr('restoreCourseFirst', namedBefore(gone.course)));
      for (const g of data.groups)
        await changeCourse(g.course, (course) => {
          course.words.push(...g.words.filter((w) => !course.words.some((x) => x.id === w.id)));
          course.sets.push(...g.sets.filter((s) => !course.sets.some((x) => x.id === s.id)));
        });
    } else if (kind === 'entry') {
      if (!diary.some((x) => x.id === data.id)) diary.push(data);
      put('diary', diary);
    } else if (kind === 'progress') {
      for (const k of KEYS) put(k, data.keys[k]);
      await database.fill('answers', data.answers).catch(() => {});
    } else if (kind === 'history') {
      // what was done since then stays: the same day is added up
      const log = { ...data.log };
      for (const d in L) log[d] = addDays(log[d], L[d]);
      put('log', log);
      put('recent', [...data.recent, ...recent].slice(-40));
      const since = await database.all('answers').catch(() => []);
      await database.fill('answers', [...data.answers, ...since]).catch(() => {});
    } else if (kind === 'part') {
      for (const [name, store] of [
        ['p', P],
        ['begun', begun],
        ['used', used],
      ])
        put(name, { ...store, ...data[name] });
      // courses could be started again on their own until December 2026, and their words were unlinked
      if (data.pairs)
        put(
          'apart',
          apart.filter((x) => !data.pairs.includes(x)),
        );
    }
    await database.remove('trash', key).catch(() => {});
    refresh();
    toast('✅ ' + tr('isBack'));
  }
  // Reads everything again after a big change and draws the open page
  function refresh() {
    read();
    setUp();
    rememberNames();
    applyLanguage();
    applyLook();
    build();
    if (!exists(view)) view = 'today';
    show();
  }
  const namedBefore = (id) => {
    const n = names[id] || id;
    return typeof n === 'string' ? n : (n[language] ?? n.en);
  };

  // ---------- starting again: some words, or everything
  async function resetWords(ids, name, done = tr('isReset')) {
    const all = [...new Set(ids.flatMap(linked))],
      take = (store) => Object.fromEntries(all.filter((id) => store[id]).map((id) => [id, store[id]])),
      data = { p: take(P), begun: take(begun), used: take(used) },
      key = await bin('part', name, data);
    for (const id of all) for (const store of [P, begun, used]) delete store[id];
    put('p', P);
    put('begun', begun);
    put('used', used);
    build();
    redraw('#none');
    toast(done, key);
  }
  // A word marked as known by mistake: it joins the learned words as a sprout and is asked tomorrow
  async function learnKnown(id) {
    const ids = linked(id),
      key = await bin('part', BY.get(id).word, {
        p: Object.fromEntries(ids.map((x) => [x, P[x]])),
        begun: {},
        used: {},
      });
    setP(id, step(null, 2, T(), spread(id)));
    put('p', P);
    redraw('#none');
    toast(tr('willLearn'), key);
  }
  // Starting again only some of the words, by their plants in «My words»
  function askResetGroups(stage) {
    const all = mine(),
      row = (k) => {
        const n = all.filter((c) => plantOf(c) === k).length;
        return n
          ? `<label class="pickrow"><input type="checkbox" name="group" value="${k}" ${k === stage ? 'checked' : ''}>${plantPic(k)}<span><b>${tr('plants')[k]}</b> <span class="mut small">${tr('wordCount', n)}</span></span></label>`
          : '';
      };
    $('sheetbox').innerHTML = all.length
      ? `<h2>${tr('resetGroups')}</h2><p>${tr('resetGroupsText')}</p><div class="stack" id="groups">${PLANTS.map(row).join('')}</div><p class="mut small" style="margin-top:12px">${tr('resetGroupsKept', KEEP_DAYS)}</p><div class="row" style="margin-top:14px"><button class="no" id="resetgroups" data-a="resetGroups"></button><button data-a="closeSound">${tr('cancel')}</button></div>`
      : `<h2>${tr('resetGroups')}</h2><p>${tr('mineEmpty')}</p><div class="row" style="margin-top:14px"><button data-a="closeSound">${tr('close')}</button></div>`;
    countGroups();
    if (!$('sheetbox').open) $('sheetbox').showModal();
  }
  const groupsPicked = () => [...document.querySelectorAll('#groups input:checked')].map((x) => x.value),
    wordsPicked = () => mine().filter((c) => groupsPicked().includes(plantOf(c)));
  function countGroups() {
    if (!$('resetgroups')) return;
    const n = wordsPicked().length;
    $('resetgroups').disabled = !n;
    $('resetgroups').textContent = n ? tr('resetCount', n) : tr('chooseFirst');
  }
  function resetGroups() {
    const words = wordsPicked(),
      name = groupsPicked()
        .map((k) => tr('plants')[k])
        .join(', ');
    if (!words.length) return;
    $('sheetbox').close();
    mineStage = '';
    decks.delete('mine');
    resetWords(
      words.map((c) => c.id),
      `${name} (${words.length})`,
      tr('groupsReset', words.length),
    );
  }
  // Only what was done: the days, the answers and the numbers made of them. The words stay as they are.
  const studied = () => Object.values(L).filter(counted).length;
  function askClearHistory() {
    $('sheetbox').innerHTML =
      `<h2>${tr('clearHistory')}</h2>${tr('clearHistoryText', studied())}<p class="mut small">${tr('clearHistoryKept', KEEP_DAYS)}</p><div class="row" style="margin-top:14px"><button class="no" data-a="clearHistory">${lab('clearHistory')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  async function clearHistory() {
    $('sheetbox').close();
    const answers = await database.all('answers').catch(() => []),
      key = await bin('history', '', { log: L, recent, answers });
    // Without a copy nothing is deleted
    if (!key) return toast(tr('cantSave'));
    put('log', {});
    put('recent', []);
    await database.fill('answers', []).catch(() => {});
    refresh();
    toast(tr('historyCleared'), key);
  }
  // ---------- the example data: js/example.js. It is written to its own storage, then the app starts again and reads that one
  function askExample() {
    $('sheetbox').innerHTML =
      `<h2>${tr('exampleTitle')}</h2><p>${tr('exampleText')}</p><div class="row" style="margin-top:14px"><button class="pri" data-a="openExample">${tr('exampleOpen')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  async function openExample() {
    $('sheetbox').close();
    toast(tr('preparing'));
    await new Promise((r) => setTimeout(r, 50)); // the message is drawn first
    const seen = new Set(),
      words = inTurn(onCourses().map((k) => WORDS.filter((c) => c.course === k.id && fits(c)).sort(inOrder))).filter(
        (c) => !PREVIOUS.has(c.id) && !seen.has(c.id) && linked(c.id).forEach((id) => seen.add(id)) === undefined,
      ),
      { answers, ...year } = exampleProgress({
        words,
        verbs: VERBS.slice(0, 60).map((v) => v.verb),
        today: T(),
        timeOf: (day) => day * 864e5 + new Date().getTimezoneOffset() * 6e4,
        plan: opt.day,
      });
    for (const name of ['p', 'used', 'begun'])
      for (const [id, value] of Object.entries(year[name])) for (const x of linked(id)) year[name][x] = value;
    const speedBest = Math.max(...Object.values(year.log).map((x) => x.sb || 0));
    Object.assign(year, {
      opt: { ...opt, speedBest, lessonsRead: 1, weekGoals: undefined },
      apart,
      names,
      backup: Date.now() - 9 * 864e5,
    });
    try {
      clearExample();
      const other = { ...database, db: null, name: DATABASE + '-example' };
      await other.fill('courses', await database.all('courses').catch(() => []));
      await other.fill('answers', answers);
      for (const k in year) localStorage[INVENTED + k] = JSON.stringify(year[k]);
      localStorage[REAL + 'example'] = '1';
    } catch {
      clearExample();
      return toast(tr('cantSave'));
    }
    location.hash = 'progress';
    location.reload();
  }
  function clearExample() {
    delete localStorage[REAL + 'example'];
    for (const k of Object.keys(localStorage)) if (k.startsWith(INVENTED)) delete localStorage[k];
  }
  function closeExample() {
    clearExample();
    indexedDB.deleteDatabase(DATABASE + '-example');
    location.hash = 'settings';
    location.reload();
  }
  function askStartOver() {
    const tick = (id, on, name, note) =>
      `<label class="pickrow"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${name}</b> <span class="mut small">${note}</span></span></label>`;
    $('sheetbox').innerHTML =
      `<h2>${tr('startOver')}</h2><p>${tr('startOverText')}</p><div class="stack">${tick('o-progress', true, tr('myProgress'), tr('progressNow', learn().length, studied()))}${tick('o-diary', false, tr('diary'), tr('entries', diary.length))}${tick('o-settings', false, tr('settings'), tr('settingsNow'))}</div><div class="row"><button data-a="backup">${lab('saveBackup')}</button></div><div class="row"><button class="no" data-a="startOver">${tr('deleteChosen')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  async function startOver() {
    const [progress, entries, settings] = ['o-progress', 'o-diary', 'o-settings'].map((id) => $(id).checked);
    if (!progress && !entries && !settings) return;
    $('sheetbox').close();
    const key = await bin('progress', '', await snapshot());
    if (progress) {
      for (const k of KEYS) if (!['opt', 'diary'].includes(k)) put(k, null);
      put('opt', { ...opt, speedBest: 0 });
      await database.fill('answers', []).catch(() => {});
    }
    if (entries) put('diary', []);
    if (settings) put('opt', { lang: language });
    refresh();
    go('today');
    toast(tr('startedOver'), key);
  }
  async function trashPage() {
    const page = $('pg');
    page.innerHTML = `<section>${backLink('settings', tr('settings'))}<h2>${tr('trash')}</h2><p class="mut">${tr('trashText', KEEP_DAYS)}</p><div id="bin"></div></section>`;
    const list = (await database.all('trash').catch(() => [])).reverse();
    if (!$('bin')) return;
    const name = (x) =>
        ({
          course: () => `${icon('book')} ${esc(nameOf({ name: x.name }))}`,
          version: () => `${icon('history')} ${tr('earlierVersion', esc(nameOf({ name: x.name })))}`,
          words: () => {
            const words = x.data.groups.flatMap((g) => g.words);
            return `${icon('words')} ${words.length === 1 ? `<span lang="en">${esc(words[0].word)}</span>` : tr('cards', words.length)}`;
          },
          entry: () =>
            `${icon('diary')} <span lang="en">${esc(x.data.t.length > 60 ? x.data.t.slice(0, 60) + '…' : x.data.t)}</span>`,
          progress: () => `${icon('progress')} ${tr('wholeProgress', Object.keys(x.data.keys.p || {}).length)}`,
          part: () => `${icon('progress')} ${tr('partProgress', esc(x.name))}`,
          history: () =>
            `${icon('history')} ${tr('history')}, ${tr('daysCount', Object.values(x.data.log).filter(counted).length)}`,
        })[x.kind](),
      when = (x) =>
        new Date(x.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    $('bin').innerHTML = list.length
      ? list
          .map(
            (x) =>
              `<article class="entry"><p><b>${name(x)}</b></p><p class="mut small">${when(x)}</p><div class="row"><button class="quiet" data-untrash="${x.key}">${lab('bringBack')}</button><button class="quiet" data-forever="${x.key}">${lab('forever')}</button></div></article>`,
          )
          .join('') +
        `<div class="row" style="margin-top:14px"><button data-a="emptyTrash">${lab('emptyTrash')}</button></div>`
      : `<p class="note">${tr('trashEmpty')}</p>`;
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
  let kept = ''; // the voice that has started once is used until the app is closed, so all words sound the same
  function speak(t, rate = 0.95, again = false, waited = 0) {
    const S = window.speechSynthesis;
    if (!S) return toast(tr('noVoice'));
    const vs = S.getVoices();
    // Without the list the first words would get another voice. An iPhone has to start at once.
    if (!vs.length && !onIphone && waited < 6) {
      const u = (speaking = {});
      return setTimeout(() => speaking === u && speak(t, rate, again, waited + 1), 100);
    }
    const us = vs.filter((v) => /en[-_]US/i.test(v.lang)),
      // the second try takes a voice stored on the device
      v =
        (again
          ? us.find((v) => v.localService && v.name !== speaking?.voice?.name)
          : us.find((v) => v.voiceURI === kept) ||
            us.find((v) => /samantha|google|natural|aria|jenny/i.test(v.name))) ||
        us[0] ||
        vs.find((v) => /^en/i.test(v.lang)),
      u = new SpeechSynthesisUtterance(t);
    u.lang = 'en-US';
    if (v) u.voice = v;
    u.rate = rate;
    let started = false;
    u.onstart = () => {
      started = true;
      if (v) kept = v.voiceURI;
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
    const wait = Math.max(stoppedAt + 150, effects.until) - Date.now();
    // Starting the voice can hold up a phone, so the tap is shown first. An iPhone has to start at once.
    if (wait > 0 || !onIphone) setTimeout(start, Math.max(wait, 30));
    else start();
  }
  const cue = (name) => opt.sounds !== false && effects.play(name),
    moving = () => opt.motion !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The end of a lesson or a game
  function celebrate() {
    cue('end');
    if (moving()) effects.confetti();
  }
  // A new question slides in. The same one drawn again, for example with the answer, stays where it is.
  let lastScene = '';
  function scene(name, element, cls = 'enter') {
    if (name !== lastScene && moving()) element?.classList.add(cls);
    lastScene = name;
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
  // A voice can't know which «live» or «read» is meant, but it reads «to live» the right way
  const spoken = (c) =>
    c.word === 'resume' && c.pos === 'n'
      ? 'résumé'
      : (c.pos === 'v' && /^(live|read|close|use|refuse|excuse|house|record)$/.test(c.word) ? 'to ' : '') + c.word;
  // One round button: the first tap plays at normal speed, the next one slowly, then normally again.
  // The icon shows which one the next tap will be. A new card starts from the beginning.
  const player = (text, size = '') =>
      `<button class="play ${size}" data-say="${esc(text)}" data-turn="normal" aria-label="${tr('listen')}">${icon('sound')}</button>`,
    speaker = (c) => player(spoken(c)),
    sentence = (c) => `<div class="heard">${player(plain(c), 'mini')}<p class="sent" lang="en">${cz(c, 1)}</p></div>`;
  function turnPlayer(b) {
    const next = b.dataset.turn === 'normal' ? 'slow' : 'normal';
    b.dataset.turn = next;
    b.innerHTML = icon(next === 'slow' ? 'slow' : 'sound');
    b.setAttribute('aria-label', tr(next === 'slow' ? 'slower' : 'listen'));
  }

  // Icons of buttons. A button that is clear without one has none.
  const BUTTONS = {
    listen: 'sound',
    showTranslation: 'show',
    hideTranslation: 'hide',
    showEnglish: 'flip',
    cantListen: 'mute',
    eraseLetter: 'erase',
    dontKnowIt: 'close',
    knowIt: 'check',
    hint: 'hint',
    learnKnown: 'new',
    inSentence: 'sound',
    skipWord: 'later',
    openCards: 'cards',
    cardsShort: 'cards',
    hideAll: 'hide',
    showAll: 'show',
    saveBackup: 'save',
    restore: 'load',
    slowSpeed: 'slow',
    normalSpeed: 'fast',
    practiseAgain: 'again',
    practice: 'goal',
    hideQuestion: 'hide',
    exportCsv: 'table',
    copyPrompt: 'copy',
    fillAi: 'copy',
    addWord: 'plus',
    select: 'select',
    move: 'move',
    editTopic: 'edit',
    deleteTopic: 'remove',
    bringBack: 'undo',
    forever: 'remove',
    emptyTrash: 'remove',
    importWords: 'plus',
    importHere: 'plus',
    chooseFile: 'openFile',
    exportCourse: 'save',
    seeWords: 'words',
    dropCourse: 'remove',
    dropCourses: 'remove',
    edit: 'edit',
    remove: 'remove',
    wholeAlphabet: 'play',
    myReport: 'file',
    savePdf: 'save',
    toPdf: 'file',
    print: 'file',
    allWords: 'search',
    undo: 'undo',
  };
  const locale = () => (language === 'en' ? 'en-US' : language);
  const lab = (key, ...a) => `${BUTTONS[key] ? icon(BUTTONS[key]) + ' ' : ''}${tr(key, ...a)}`,
    ARROW = ' <span class="arr" aria-hidden="true">→</span>',
    chip = (k) => `<span class="chip s-${k}">${icon(STATUS[k])} ${tr('stage')[k]}</span>`,
    kind = (color, name, text) => `<p class="kind k-${color}">${icon(name)} ${text}</p>`,
    tip = (text) => `<p class="tip">${icon('tap')} ${text}</p>`;

  // ---------- части карточки. Words from the learner's own lists may have no transcription, example or definition.
  const ipaPos = (c) =>
    `${c.ipa ? `/${esc(c.ipa)}/ ` : ''}${c.pos ? `<span class="small">${tr('pos')[c.pos]}</span>` : ''}`;
  const defined = (c) => (c.definition ? `<p lang="en">${esc(c.definition)}</p>` : ''),
    noted = (c) => (c.note ? `<p class="note small">${esc(c.note)}</p>` : ''),
    exampled = (c) =>
      c.example ? `<div>${sentence(c)}${c.exampleRu ? `<p class="mut under">${esc(c.exampleRu)}</p>` : ''}</div>` : '';
  const pic = (c) => (c.picture ? `<div class="pic" aria-hidden="true">${c.picture}</div>` : ''),
    headword = (c) =>
      `<div class="headword"><p class="big${/\S{10}/.test(c.word) ? ' long' : ''}" lang="en">${esc(c.word)}</p>${speaker(c)}</div>`,
    en = (c) => `<div>${headword(c)}<p class="ipa" lang="en">${ipaPos(c)}</p></div>`;
  const cz = (c, open) =>
    esc(c.example).replace(/\[(.+?)\]/, (_, w) =>
      open ? `<u>${w}</u>` : `<span class="gap" role="img" aria-label="${tr('gap')}"></span>`,
    );
  // The two sides of a card in a deck
  // go – went – gone
  const forms = (c) => {
    const v = verbOf(c, VERBS);
    return v ? `<div class="heard forms">${player(sayForms(v), 'mini')}<p lang="en">${formsLine(v)}</p></div>` : '';
  };
  const formsLine = (v) => `${esc(v.verb)} – <b>${esc(showForm(v.past))}</b> – <b>${esc(showForm(v.participle))}</b>`;
  const front = (c) => `${pic(c)}${en(c)}${defined(c)}${c.example ? sentence(c) : ''}`;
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
    return sameSpelling.get(c.word.toLowerCase()).filter((x) => !linked(c.id).includes(x.id));
  };
  const otherMeanings = (c, browsing) => {
    const list = siblings(c).filter((x) => browsing || P[x.id]);
    if (!list.length) return '';
    const sound = (x) => (!x.ipa || !c.ipa || x.ipa === c.ipa ? '' : tr('soundsDifferent', esc(x.ipa)));
    const line = (x) =>
      `<b lang="en">${esc(x.word)}</b> <span class="mut">${tr('pos')[x.pos] || ''}</span> ${esc(x.russian)}${sound(x)}`;
    return `<div class="other small"><p class="mut">${tr('otherMeaning', list.length)}</p>${list
      .map((x) =>
        browsing
          ? `<button data-go="word/${esc(encodeURIComponent(x.id))}">${line(x)}</button>`
          : `<p>${line(x)}. <i lang="en">${esc(plain(x))}</i></p>`,
      )
      .join('')}</div>`;
  };
  const full = (c) =>
    `${pic(c)}${en(c)}<p class="ru">${esc(c.russian)}</p>${forms(c)}${defined(c)}${exampled(c)}${noted(c)}${otherMeanings(c)}${reportLink(c)}`;

  // ---------- задачи дня, неделя, достижения
  const counted = (x) => !!x && (x.c || x.r + x.n >= STUDY_DAY);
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
    ];
  }
  function mark() {
    // засчитать день: 10 ответов или одна законченная задача
    const x = L[T()];
    if (!x || x.c || !learn().length) return;
    if (x.r + x.n + (x.v || 0) >= STUDY_DAY || x.h || (x.r && !due().length) || (x.n && x.n >= opt.day)) {
      day().c = 1;
      put('log', L);
      toast('🎉 ' + tr('dayCounts'));
    }
  }
  const GOALS = [
    ['k', [3, 7, 14, 30, 60, 100, 200, 365], () => streak(L, T(), counted), (n) => tr('goalStreak', n)],
    ['d', [1, 10, 30, 60, 100, 200, 365], studied, (n) => tr('goalDays', n)],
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
  const praise = () => news.map((n) => `<div class="mile"><b>${icon('trophy')} ${n[0]}</b>${n[1]}</div>`).join('');
  // Count the day and the milestones after every change on the Today page
  function credit() {
    if (!learn().length || mode === 'check') return;
    mark();
    reach();
  }
  // Two sections at the top of the Progress page
  function tasksSection() {
    const t = T(),
      mon = t - ((t + 3) % 7),
      w = weeks()[wk(t)] || 0,
      list = tasks();
    const icons = ['review', 'new'];
    const row = ([y, l], i) =>
      y
        ? `<li class="y"><i aria-hidden="true">${icon('check')}</i><span>${l}<span class="sr">, ${tr('done')}</span></span></li>`
        : `<li><button data-do="${['rev', 'new'][i]}"><i aria-hidden="true"></i><span>${icon(icons[i])} ${l}</span><span class="arr" aria-hidden="true">›</span></button></li>`;
    const dot = (d, i) => {
      const y = counted(L[mon + i]);
      return `<span class="${y ? 'y' : ''} ${mon + i === t ? 'now' : ''}"><i>${y ? icon('check') : ''}</i>${d}</span>`;
    };
    return `<section><h2>${tr('tasks')}</h2><ul class="tasks">${list.map(row).join('')}</ul>${list.every(([y]) => y) ? `<p class="note good" style="margin-top:14px">${icon('trophy')} <b>${tr('allDone')}</b></p>` : `<p style="margin-top:14px"><button class="pri" data-go="today">${tr('toToday')}${ARROW}</button></p>`}</section>
  <section><h2>${tr('thisWeek')}</h2><div class="wk" role="img" aria-label="${tr('weekLabel', w, weekGoal())}">${tr('days').map(dot).join('')}</div><p style="margin-top:12px">${w >= weekGoal() ? icon('trophy') + ' ' + tr('weekDone') : tr('weekDays', w, weekGoal())}</p></section>`;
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
    undos = [];
    mode = 'home';
    clearTimeout(lessonTimer);
    clearTimeout(speedTimer);
    lesson = null;
    speed = null;
    taught = [];
    aside = [];
    muted = false;
    cheered = false;
  }
  // Starts one of the four modes: rev, new, speed or hard. More than the daily plan is always possible.
  // How many words wait for review in each course. A word in two courses counts in both.
  function dueByCourse() {
    const list = due();
    return COURSES.map((k) => [
      k,
      list.filter((c) => linked(c.id).some((id) => BY.get(id)?.course === k.id)).length,
    ]).filter(([, n]) => n);
  }
  function askReview() {
    const row = (id, name, n) =>
      `<button class="lrow topic" data-review="${esc(id)}"><span><b>${esc(name)}</b><span class="mut small">${tr('waitingWords', n)}</span></span></button>`;
    $('sheetbox').innerHTML =
      `<h2>${tr('whichReview')}</h2><div class="lrows">${row('', tr('allCourses'), due().length)}${dueByCourse()
        .map(([k, n]) => row(k.id, nameOf(k), n))
        .join(
          '',
        )}</div><div class="row" style="margin-top:14px"><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  // An unfinished lesson: go on, start it again from the cards, or take other words. The big button goes on without asking.
  const unfinished = () => freshAll().filter((c) => stepOf(c.id));
  function askLesson() {
    const n = unfinished().length,
      row = (how, sign, note) =>
        `<button class="lrow topic" data-lesson="${how}">${badge(sign)}<span><b>${tr('lessonWays')[how]}</b><span class="mut small">${note}</span></span></button>`;
    $('sheetbox').innerHTML =
      `<h2>${tr('lessonOpen')}</h2><div class="lrows">${row('goOn', 'new', tr('newContinue', n))}${row('again', 'again', tr('lessonAgainNote'))}${row('other', 'shuffle', tr('lessonOtherNote'))}</div><div class="row" style="margin-top:14px"><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  function lessonWay(how) {
    $('sheetbox').close();
    // again: the steps are forgotten, the words come first. other: these words are new again tomorrow.
    const old = how === 'goOn' ? [] : unfinished();
    for (const c of old) setBegun(c.id, how === 'other' ? { k: 0, t: T() + 1 } : null);
    if (how === 'again') first = old.map((c) => c.id);
    begin('new', '');
    first = [];
  }
  let first = [];
  // course: only the words of this course, '' for all; without it the learner is asked if there is a choice
  const begin = drawn((what, course) => {
    if (opt.last !== what) put('opt', Object.assign(opt, { last: what }));
    if (what === 'rev' && course === undefined && dueByCourse().length > 1) return askReview();
    if (what === 'new' && !freshAll().length) return go('goals');
    if (what === 'new' && course === undefined && unfinished().length) return askLesson();
    build();
    rememberPlants();
    mode = 'study';
    if (what === 'rev')
      q = due()
        .filter((c) => !course || linked(c.id).some((id) => BY.get(id)?.course === course))
        .map((c) => ({ id: c.id, k: reviewKind(P[c.id].n, canHear()) }));
    if (what === 'hard') startHard();
    if (what === 'speed' && learn().length >= SPEED.needs) speed = { ready: false };
    if (what === 'new') {
      const others = freshAll().filter((c) => !first.includes(c.id));
      startLesson([...first.map((id) => BY.get(id)), ...others].slice(0, Math.max(first.length, lessonSize())));
    }
    if (mode === 'study' && !q.length && !lesson && !speed) mode = 'home';
    go('today');
    if (view === 'today') scrollTo(0, 0);
    sayQuestion();
  });
  // Quick check: one topic, or CHECK_SIZE words mixed from the learner's goals
  function quick(set) {
    build();
    const seen = (c) => checked['w:' + c.id] || begun[c.id]?.z;
    if (set) {
      const all = inSet(set).filter((c) => !P[c.id]),
        mine = all.filter(levelFits);
      q = mine.length ? mine : all;
    } else {
      // a few words from every course and level in turn
      const all = waiting().filter((c) => !seen(c) && !tooEarly(c)),
        groups = new Map();
      for (const c of all.sort(inOrder)) {
        const l = courseOf(c.course).levels.find((x) => x.id === c.level),
          key = c.course + '|' + (l?.choose === false ? l.with : c.level);
        groups.set(key, [...(groups.get(key) || []), c]);
      }
      q = inTurn([...groups.values()]).slice(0, CHECK_SIZE);
    }
    mode = 'check';
    q = q.map((c) => ({ id: c.id, k: 'check' }));
    checked[set || 'goals'] = 1;
    put('checked', checked);
    go('today');
  }
  const toCheck = () => freshAll().filter((c) => !checked['w:' + c.id] && !begun[c.id]?.z).length;

  // The Back button: a few steps in lessons and reviews, one in the other exercises. what: the action
  const STEPS_BACK = 10;
  const goBack = (can, what = 'undo') =>
    can
      ? `<button class="goback" data-a="${what}" aria-label="${tr('back')}" title="${tr('backText')}">${icon('left')}<span>${tr('back')}</span></button>`
      : '';
  // Remembers everything an answer can change. JSON, because the cards themselves are changed later.
  // In P the progress of a word is always replaced as a whole, and in L only today changes.
  function keep(more = {}) {
    undos.push({
      P: { ...P },
      L: { ...L, [T()]: { ...day() } },
      was: JSON.stringify({
        q,
        done,
        recent,
        sess,
        begun,
        checked,
        lesson,
        taught,
        aside,
        hard: !!taught.hard,
        ...more,
      }),
    });
    undos = undos.slice(-STEPS_BACK);
  }
  const today = drawn(() => {
    wide();
    bar();
    if (lesson) return drawLesson();
    if (speed) return drawSpeed();
    const it = q[0],
      c = it && BY.get(it.id),
      total = done + q.length,
      name = tr(mode === 'check' ? 'check' : 'session');
    const m = total
      ? `<div class="meter"><span>${tr('counter', name, done, total)}</span><i><b style="width:${(done / total) * 100}%"></b></i>${goBack(undos.length || (shown && it?.k !== 'flip'))}<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">${icon('close')}</button></div>`
      : '';
    // A greeting before the first card and after the last one, so it doesn't distract during the lesson
    const hi =
      mode === 'home' && !meeting()
        ? `<div class="hi"><div><p>${esc(tr('greeting', new Date().getHours(), opt.name))}</p>${L[T()]?.n || L[T()]?.r ? `<p class="sofar">${tr('soFar', day().n, day().r)}</p>` : ''}</div>${opt.name === undefined ? `<button data-go="settings">${icon('edit')} ${tr('askName')}</button>` : ''}</div>`
        : '';
    if (!it) {
      if ((mode === 'study' || mode === 'home') && learn().length) {
        mark();
        reach();
      }
      $('st').innerHTML = hi + (mode === 'home' ? reminder() : m) + finish();
      if (mode === 'study') resultBar();
      else if ($('st').querySelector('.picks')) startBar();
      if (mode === 'study' && !cheered) {
        cheered = true;
        if (taught.length || !aside.length) celebrate();
      }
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
      h = `<div class="notehead">${kind('blue', 'think', tr('quickCheck'))}<button class="quiet infobutton" data-a="checkNote" aria-expanded="${checkNote()}" aria-label="${tr('checkHelp')}">${icon('info')}</button></div>${checkNote() ? `<p class="mut small">${tr('checkHint')}</p>` : pic(c)}${en(c)}${shown || !checkNote() ? `<p class="ru" ${shown ? '' : 'style="visibility:hidden" aria-hidden="true"'}>${esc(c.russian)}</p>` : ''}<div class="end stack"><button class="quiet" data-a="toggle">${shown ? lab('hideTranslation') : lab('showTranslation')}</button><div class="g"><button class="no" data-a="no">${lab('dontKnowIt')}</button><button class="yes" data-a="yes">${lab('knowIt')}</button></div><div class="row between"><button class="quiet" data-a="skipWord">${lab('skipWord')}</button><button class="quiet" data-a="home">${tr('endCheck')}</button></div></div>`;
    else if (it.k === 'flip')
      h = shown
        ? `${full(c)}<div class="end" style="display:grid;gap:10px"><div class="g grades"><button class="no" data-g="1">${lab('forgot')}${due1(1)}</button><button class="yes" data-g="3">${lab('remembered')}${due1(3)}</button></div></div>`
        : `${kind('active', 'recall', tr('recall'))}${en(c)}${c.example ? sentence(c) : ''}<div class="end stack">${tip(tr('tapCard'))}<button class="pri" data-a="peek">${lab('showTranslation')}</button></div>`;
    else if (!shown && it.k === 'listen') h = listenCard(c, it);
    else if (!shown) h = typeCard(c);
    else
      h = `<p class="verdict v${shown.g}"><b>${icon(shown.g > 1 ? 'check' : 'close')} ${shown.g === 3 ? tr('right') : shown.g === 2 ? tr('almost') + ' ' + (shown.t || '') : tr('wrong')}</b>${shown.a && shown.g < 3 ? ` <span class="mut">${tr('youWrote', esc(shown.a))}</span>` : ''}${shown.chosen && shown.g < 3 ? ` <span class="mut">${chose(shown.chosen)}</span>` : ''}</p>${full(c)}<div class="end" style="display:grid;gap:10px">${myAnswer(shown)}<div class="g"><button class="pri" id="next" data-g="${shown.g}">${tr('next')}${ARROW}${due1(shown.g)}</button>${shown.g > 1 ? `<button class="easy" data-g="4">${lab('tooEasy')}${due1(4)}</button>` : ''}</div></div>`;
    $('st').innerHTML = hi + m + `<div class="card" ${it.k === 'flip' && !shown ? 'data-tap="peek"' : ''}>${h}</div>`;
    scene(`${it.id} ${done} ${q.length}`, $('st').querySelector('.card'));
    if (it.k === 'flip' && shown && moving()) $('st').querySelector('.card').classList.add('turned');
    credit();
    if (shown && it.k !== 'flip') $('next')?.focus({ preventScroll: true });
    else if (it.k === 'type') $('ans').focus({ preventScroll: true });
  });
  const chose = (id) => tr('youChose', `<span lang="en">${esc(cardOf(id).word)}</span> – ${esc(cardOf(id).russian)}`);
  // The first review: the word is heard, its meaning is chosen
  function listenCard(c, it) {
    it.options ??= meaningOptions(c, pool(), (x) => !!P[x.id], SYNONYMS);
    return `${kind('blue', 'sounds', tr('listenMeaning'))}<div class="hearit">${player(spoken(c), 'large')}</div><div class="end stack">${options(it, (x) => x.russian, 'ru')}<div class="row between">${dontKnow(it)}<button class="quiet" data-a="cantListen">${lab('cantListen')}</button></div></div>`;
  }
  // Under a typed answer that was not accepted, and after it was accepted by hand
  const myAnswer = (res) =>
    res.mine
      ? `<button class="pickrow" role="checkbox" aria-checked="${!!res.accept}" data-a="acceptIt">${box(!!res.accept)}<span><b>${tr('acceptIt')}</b> <span class="mut small" lang="en">${esc(res.a)}</span></span></button>`
      : res.a && !res.ok && res.g < 3
        ? `<button class="quiet" data-a="wasRight">${lab('wasRight')}</button>`
        : '';
  function typeCard(c) {
    return `${kind('blue', 'write', tr('writeIt'))}${pic(c)}<p class="ru">${esc(c.russian)} ${c.pos ? `<span class="mut small" style="font-weight:400">${tr('pos')[c.pos]}</span>` : ''}</p><div><p class="sent" lang="en">${cz(c)}</p><p class="mut">${esc(c.exampleRu)}</p></div><form id="try" class="end" style="display:grid;gap:10px"><input id="ans" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:21px"><p id="hint" class="mut" lang="en" hidden></p><div class="row"><button class="pri">${tr('checkAnswer')}</button><button type="button" data-a="hint">${lab('hint')}</button><button type="button" class="quiet" data-a="give">${lab('giveUp')}</button></div></form>`;
  }

  // ---------- new words: js/lesson.js decides the order and the options, here are the screens
  let lessonTimer;
  function startLesson(cards, more = {}) {
    if (!cards.length) return;
    const ids = cards.map((c) => c.id);
    lesson = {
      ids,
      steps: LESSON_STEPS,
      groups: groupWords(ids),
      asked: [],
      missed: null,
      item: null,
      wrong: {},
      ...more,
    };
    lesson.again = lesson.hard ? [] : ids.filter((id) => begun[id]?.t); // put aside earlier: the card comes first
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
    isDone = (id) => aside.includes(id) || stepsDone(id) >= lesson.steps.length;
  function saveSteps(id, value) {
    if (lesson.hard) lesson.hard[id] = value;
    else {
      setBegun(id, value);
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
      first = (id) => !stepsDone(id) || lesson.again.includes(id),
      id = left.find(first) ?? nextWord(left, stepsDone, asked, missed),
      c = BY.get(id),
      item = { id, k: lesson.steps[first(id) ? 0 : stepsDone(id)] };
    if (item.k === 'meaning')
      item.options = meaningOptions(c, pool(), (x) => !!P[x.id] || lesson.ids.includes(x.id), SYNONYMS);
    if (item.k === 'hear') item.options = wordOptions(c, pool(), SYNONYMS);
    if (item.k === 'build')
      Object.assign(item, { tiles: (isLong(c.word) ? wordTiles : letterTiles)(c.word), used: [] });
    return item;
  }
  // The word is played when its card opens, except where that would give the answer away
  function sayQuestion() {
    const it = lesson?.item || (!shown && q[0]);
    if (it && view === 'today' && !it.res && ['meet', 'meaning', 'hear', 'listen'].includes(it.k) && canHear())
      speak(spoken(BY.get(it.id)));
  }
  // Finished lessons, reviews, speed rounds and practices of a day. Going back takes the last one off again, see keep.
  const countGame = (k) => (day()[k] = (day()[k] || 0) + 1);
  function nextQuestion() {
    clearTimeout(lessonTimer);
    if (!lesson) return;
    lesson.asked.push(lesson.item.id);
    lesson.item = nextItem();
    if (!lesson.item) {
      if (lesson.hard) day().h = 1; // a finished practice counts as a study day
      if (lesson.worked) countGame(lesson.hard ? 'gh' : 'gn');
      put('log', L);
      lesson = null;
    }
    today();
    if (view === 'today') scrollTo(0, 0);
    sayQuestion();
  }
  // The advice of the quick check: on the first card only, until the learner opens or hides it. The choice holds for every card.
  const checkNote = () => opt.checkNote ?? !done;
  function nextCheck(id) {
    checked['w:' + id] = 1; // not asked again in the next check
    put('checked', checked);
    q.shift();
    done++;
    shown = null;
    today();
  }
  // Another new word takes the place of this one in the lesson
  function replaceWord() {
    const { ids, groups, item } = lesson,
      other = freshAll().find((c) => !ids.includes(c.id));
    lesson.again = lesson.again.filter((id) => id !== item.id);
    for (const list of [ids, groups[0]]) list.splice(list.indexOf(item.id), 1, ...(other ? [other.id] : []));
    nextQuestion();
  }
  function remember(id, grade, { known, h } = {}) {
    setP(id, { ...step(null, grade, T(), spread(id)), ...(known && { known }), ...(h && { h }) });
    put('p', P);
    setBegun(id, null);
  }
  // After a right answer the lesson goes on by itself. info.stay: there is something to read first
  function settle(ok, info = {}) {
    const it = lesson.item,
      was = (lesson.hard || begun)[it.id];
    if (it.res) return;
    keep();
    it.res = { ok, was: { ...was }, at: Date.now(), ...info };
    lesson.worked = true;
    undos.at(-1).answer = logAnswer(it.id, it.k, ok, !ok && info.chosen);
    cue(ok ? 'right' : 'wrong');
    if (!ok) {
      lesson.wrong[it.id] = (lesson.wrong[it.id] || 0) + 1;
      const enough = lesson.wrong[it.id] >= ENOUGH;
      if (enough) aside.push(it.id);
      saveSteps(it.id, { ...was, m: (was.m || 0) + 1, ...(enough && { t: T() + 1 }) });
      lesson.missed = it.id;
    } else if (it.k !== lesson.steps.at(-1) || lesson.hard) saveSteps(it.id, { ...was, k: stepsDone(it.id) + 1 });
    if (ok && it.k === lesson.steps.at(-1)) {
      const d = day();
      if (lesson.hard) {
        d.r++;
        d.hw = (d.hw || 0) + 1;
        if (!was.m) d.ok++;
      } else {
        const h = was.m >= LESSON_MISTAKES ? 1 : 0;
        remember(it.id, info.g === 2 || h ? 2 : 3, { h });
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
    if (sound) speak(spoken(BY.get(it.id)));
    if (ok && !info.stay) hintOnce('skip');
    if (ok && !info.stay) lessonTimer = setTimeout(nextQuestion, (sound ? 900 : 600) + word.length * 40);
  }
  // Notes about reading are on the card itself, the others behind «More»
  const aboutReading = (c) => /чита|слышн|ударение/.test(c.note);
  const wordCard = (c) =>
    `${pic(c)}${headword(c)}<p class="ru">${esc(c.russian)}</p>${exampled(c)}${forms(c)}${aboutReading(c) ? noted(c) : ''}${otherMeanings(c)}<details class="info"><summary>${tr('aboutWord')}</summary><div><p class="ipa">${ipaPos(c)}</p>${defined(c)}${aboutReading(c) ? '' : noted(c)}${reportLink(c)}</div></details>`;
  const options = (it, label, lang, cls = '') =>
    `<div class="opts ${cls}">${it.options
      .map((id) => {
        const right = it.res && id === it.id,
          wrong = it.res && !right && id === it.res.chosen;
        return `<button class="${right ? 'yes' : wrong ? 'no' : ''}" data-choose="${esc(id)}" ${it.res ? 'disabled' : ''} lang="${lang}">${right ? icon('check') + ' ' : wrong ? icon('close') + ' ' : ''}${esc(label(cardOf(id)))}</button>`;
      })
      .join('')}</div>`;
  // After a right answer the next word comes by itself, and a tap brings it at once
  const canSkip = () => {
    const res = lesson?.item?.res;
    return res?.ok && !res.stay && Date.now() - res.at > 250;
  };
  // In the speed round a mistake is shown for two seconds, and a tap goes on earlier
  const canHurry = () => {
    const res = speed?.item?.res;
    return !!res && !res.ok && Date.now() - res.at > 350;
  };
  const dontKnow = (it) =>
    it.res
      ? it.res.ok && !it.res.stay
        ? tip(tr('tapToGoOn'))
        : ''
      : `<button class="quiet" data-a="give">${lab('giveUp')}</button>`;
  const asks = (c) =>
    `${pic(c)}<p class="ru">${esc(c.russian)} ${c.pos ? `<span class="mut small" style="font-weight:400">${tr('pos')[c.pos]}</span>` : ''}</p>`;
  // One place in the word. A tap takes the letter out, and the next one goes there.
  const slot = (it, i) => {
    const x = it.tiles[it.used[i]];
    return x === undefined ? '<i></i>' : it.res ? `<i>${esc(x)}</i>` : `<i data-out="${i}">${esc(x)}</i>`;
  };
  function slots(c, it) {
    if (isLong(c.word))
      return `<p class="slots long ${it.res ? 'good' : ''}" lang="en">${c.word
        .trim()
        .split(/\s+/)
        .map((w, i) => slot(it, i))
        .join('')}</p>`;
    let n = 0;
    return `<p class="slots ${it.res ? 'good' : ''}" lang="en" aria-label="${esc(it.used.map((i) => it.tiles[i]).join('')) || tr('answer')}">${c.word
      .split(' ')
      .map(
        (w) =>
          `<span>${[...w].map((x) => (!isLetter(x) ? `<b>${x}</b>` : it.res?.ok ? `<i>${x}</i>` : slot(it, n++))).join('')}</span>`,
      )
      .join('')}</p>`;
  }
  const VIEWS = {
    meet: (c) =>
      `${lesson.hard ? kind('hard', 'hard', tr('hardWord')) : kind('fresh', 'new', tr('newWord'))}${wordCard(c)}<div class="end stack"><button class="pri" id="next" data-a="met">${tr('next')}${ARROW}</button>${lesson.hard ? '' : `<div class="row between"><button class="quiet" data-a="skipWord">${lab('skipWord')}</button><button class="quiet" data-a="knew">${lab('alreadyKnow')}</button></div>`}</div>`,
    meaning: (c, it) =>
      `${kind('blue', 'think', tr('chooseMeaning'))}${headword(c)}<div class="end stack">${options(it, (x) => x.russian, 'ru')}${dontKnow(it)}</div>`,
    hear: (c, it) =>
      canHear()
        ? `${kind('blue', 'sounds', tr('listenChoose'))}<div class="hearit">${player(spoken(c), 'large')}</div>${it.res ? `<p class="ru">${esc(c.russian)}</p>` : ''}<div class="end stack">${options(it, (x) => x.word, 'en', 'two')}<div class="row between">${dontKnow(it)}${it.res ? '' : `<button class="quiet" data-a="cantListen">${lab('cantListen')}</button>`}</div></div>`
        : `${kind('blue', 'think', tr('chooseWord'))}${asks(c)}<div class="end stack">${options(it, (x) => x.word, 'en', 'two')}${dontKnow(it)}</div>`,
    build: (c, it) =>
      `${kind('blue', 'build', tr(isLong(c.word) ? 'buildPhrase' : 'buildWord'))}${asks(c)}${slots(c, it)}<div class="end stack"><div class="tiles2 ${isLong(c.word) ? 'long' : ''}" lang="en">${it.tiles.map((x, i) => `<button data-tile="${i}" ${it.res || it.used.includes(i) ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</div>${it.res ? dontKnow(it) : `<div class="row between">${dontKnow(it)}<button class="quiet" data-a="erase" ${it.used.length ? '' : 'disabled'}>${lab('eraseLetter')}</button></div>`}</div>`,
    type: (c, it) =>
      it.res
        ? `${kind('blue', 'write', tr('writeIt'))}${asks(c)}<p class="slots good" lang="en">${esc(c.word)}</p>`
        : typeCard(c),
  };
  function lessonCard(it) {
    const c = BY.get(it.id),
      { res } = it;
    if (!res || (res.ok && !res.stay))
      return VIEWS[it.k](c, it) + (res ? `<p class="sr" role="status">${tr('right')}</p>` : '');
    const chosen = res.chosen && cardOf(res.chosen),
      note = chosen ? chose(res.chosen) : res.a ? tr('youWrote', esc(res.a)) : '';
    return `<p class="verdict v${res.mine ? 3 : res.ok ? 2 : 1}" role="status"><b>${res.mine ? `${icon('check')} ${tr('right')}` : res.ok ? `${icon('check')} ${tr('almost')} ${res.t}` : `${icon('close')} ${tr('lookAgain')}`}</b>${note ? ` <span class="mut">${note}</span>` : ''}</p>${aside.includes(it.id) ? `<p class="note small enough">${tr(lesson.hard ? 'enoughHard' : 'enough')}</p>` : ''}${wordCard(c)}<div class="end stack">${it.k === 'type' ? myAnswer(res) : ''}<button class="pri" id="next" data-a="nextQuestion">${tr('next')}${ARROW}</button></div>`;
  }
  // The word grows with every finished step. A mistake doesn't take anything back.
  function growth(it) {
    const { steps } = lesson,
      n = Math.max(1, stepsDone(it.id));
    return icon(
      lesson.hard
        ? GROWTH[plant(P[it.id])]
        : SPROUTING[Math.round(((n - 1) / (steps.length - 1)) * (SPROUTING.length - 1))],
      `growth ${it.res?.ok ? 'up' : ''}`,
      tr('growth', n, steps.length),
    );
  }
  function drawLesson() {
    const { ids, item } = lesson,
      finished = ids.filter(isDone).length,
      steps = ids.reduce((n, id) => n + (isDone(id) ? lesson.steps.length : stepsDone(id)), 0),
      tiles = document.activeElement?.closest?.('.tiles2');
    $('st').innerHTML =
      `<div class="meter"><span>${tr('counter', tr(lesson.hard ? 'practiceName' : 'session'), finished, ids.length)}</span><i><b style="width:${(steps / ids.length / lesson.steps.length) * 100}%"></b></i>${goBack(undos.length)}<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">${icon('close')}</button></div><div class="card" tabindex="-1">${lessonCard(item)}${growth(item)}</div>`;
    scene(`${item.id} ${item.k} ${lesson.asked.length}`, $('st').querySelector('.card'));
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
    if (it || shown || q[0]?.k !== 'listen') return;
    shown = { g: id === q[0].id ? 3 : 1, chosen: id };
    cue(shown.g > 1 ? 'right' : 'wrong');
    today();
    speak(spoken(BY.get(q[0].id)));
  }
  // Leaves a gap for the next letter, or simply makes the word shorter at its end
  function takeOut(i, { used } = lesson.item) {
    used[i] = null;
    while (used.length && used.at(-1) === null) used.pop();
  }
  function putLetter(i) {
    const it = lesson?.item;
    if (!it || it.res || it.used.includes(i)) return;
    const gap = it.used.indexOf(null);
    it.last = gap < 0 ? it.used.length : gap;
    it.used[it.last] = i;
    const { word } = BY.get(it.id),
      mine = it.used.filter((n) => n !== null).map((n) => it.tiles[n]);
    if (isLong(word)) {
      const words = word.trim().split(/\s+/);
      if (mine.length < words.length) today();
      else settle(mine.join(' ') === words.join(' '), { a: mine.join(' ') });
      return;
    }
    buildWord([...word].filter(isLetter).join(''), mine.join(''));
  }
  function buildWord(word, mine) {
    if (mine.length < word.length) today();
    else settle(looksLike(mine, word), { a: mine });
  }
  // On a computer: the number on a button presses it, letters and Backspace build the word, Space turns a card over.
  // style.css shows the numbers on the same buttons.
  const NUMBERED = '.opts > button, .tiles2.long > button, .grades > button';
  const plainKey = (e) =>
    !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input,textarea,select') && !$('sheetbox').open;
  document.addEventListener('keydown', (e) => {
    if (!/^\d$/.test(e.key) || e.repeat || !plainKey(e)) return;
    const b = [...document.querySelectorAll(NUMBERED)].filter((x) => x.checkVisibility?.() ?? x.offsetParent)[
      (+e.key || 10) - 1
    ];
    if (!b || b.disabled) return;
    e.preventDefault();
    b.click();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && !e.target.matches('input,textarea,select')) {
      const b = [...document.querySelectorAll('.goback')].find((x) => x.checkVisibility?.() ?? x.offsetParent);
      if (b) e.preventDefault();
      return b?.click();
    }
    const card = view === 'today' && $('st').querySelector('[data-tap]');
    if (card && [' ', 'Enter'].includes(e.key) && plainKey(e) && !e.target.closest('button,a,summary')) {
      e.preventDefault();
      return act[card.dataset.tap]();
    }
    const it = lesson?.item || speed?.item || (!shown && q[0]);
    if (
      (canSkip() || canHurry()) &&
      view === 'today' &&
      ['Enter', ' '].includes(e.key) &&
      !e.target.closest('button:enabled')
    ) {
      e.preventDefault();
      return speed ? nextSpeed() : nextQuestion();
    }
    if (!it || it.res || view !== 'today' || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea'))
      return;
    if (it.k === 'build' && e.key === 'Backspace') act.erase();
    else if (it.k === 'build') {
      const i = it.tiles.findIndex((x, n) => x.toLowerCase() === e.key.toLowerCase() && !it.used.includes(n));
      if (i >= 0) putLetter(i);
    }
  });
  // In a lesson the bottom menu is hidden, so the card has more room
  const wide = () => {
    document.body.classList.toggle('inlesson', view === 'today' && (!!lesson || !!speed?.item || q.length > 0));
    offerUpdate();
  };

  // ---------- the speed round: a game with started words
  // A right answer changes nothing in the plan. After a mistake the word is revised tomorrow, but not counted as forgotten.
  let speedTimer;
  function startSpeed(timed) {
    speed = {
      ready: true,
      timed,
      plan: speedPlan(
        learn().map((c) => c.id),
        timed ? Infinity : SPEED.words,
      ),
      asked: 0,
      ok: 0,
      lives: SPEED.lives,
      missed: [],
      item: null,
    };
    nextSpeed();
  }
  function nextSpeed() {
    const { plan, asked, lives } = speed;
    const it = lives && plan[asked];
    if (it) {
      const c = BY.get(it.id);
      speed.item = {
        ...it,
        options: it.back ? wordOptions(c, pool(), SYNONYMS) : meaningOptions(c, pool(), (x) => !!P[x.id], SYNONYMS),
      };
    } else {
      speed.item = null;
      speed.over = true;
      if (speed.ok) setTimeout(celebrate);
      if (asked) {
        countGame('gs');
        if (speed.timed) day().sb = Math.max(day().sb || 0, speed.ok);
        put('log', L);
      }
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
    if (!speed.timed) keep({ speed });
    it.res = { ok, chosen, at: Date.now(), after: (Date.now() - it.from) / 1000 };
    speed.asked++;
    cue(ok ? 'right' : 'wrong');
    const logged = logAnswer(it.id, it.back ? 'speed-word' : 'speed-meaning', ok, !ok && chosen);
    if (!speed.timed) undos.at(-1).answer = logged;
    if (ok) speed.ok++;
    else {
      speed.lives--;
      if (!speed.missed.includes(it.id)) speed.missed.push(it.id);
      setP(it.id, { ...P[it.id], due: Math.min(P[it.id].due, T() + 1), ...(P[it.id].known && { again: 1 }) });
      put('p', P);
    }
    today();
  }
  function drawSpeed() {
    const leave = `<button data-a="home" aria-label="${tr('leave')}" title="${tr('leave')}">${icon('close')}</button>`,
      { item: it, ok, plan, asked, lives } = speed;
    clearTimeout(speedTimer);
    if (!speed.ready)
      $('st').innerHTML =
        `<div class="card short">${kind('red', 'speed', tr('speedRound'))}<p>${tr('speedRules', SPEED)}</p>${opt.speedBest ? `<p>${icon('trophy')} ${tr('speedBest', opt.speedBest)}</p>` : ''}<div class="end stack"><button class="pri" data-speed="1">${tr('start')}${ARROW}</button><button data-speed="">${tr('noTimer')}</button><button class="quiet" data-a="home">${tr('cancel')}</button></div></div>`;
    else if (speed.over)
      $('st').innerHTML =
        `<div class="card short">${kind('red', 'speed', tr('speedRound'))}${speed.lives && speed.timed ? `<p class="note good"><b>${tr('speedAll', plan.length)}</b></p>` : ''}<p class="big">${speed.timed ? tr('rightAnswers', ok) : tr('testScore', ok, plan.length)}</p><p>${speed.record ? `${icon('trophy')} <b>${tr('speedRecord')}</b>` : opt.speedBest ? tr('speedBest', opt.speedBest) : ''}</p>${speed.missed.length ? `<p>${tr('speedMissed')}</p><div class="row">${speed.missed.map((id) => sayWord(BY.get(id))).join('')}</div>` : ''}<div class="end stack"><button class="pri" data-speed="${speed.timed ? 1 : ''}">${lab('practiseAgain')}</button><button data-a="home">${tr('continue')}</button></div></div>`;
    else {
      const c = BY.get(it.id),
        n = asked + (it.res ? 0 : 1);
      // after an answer the clock stops where it is
      if (speed.timed && !it.res) Object.assign(it, { from: Date.now(), limit: speedTime(ok) });
      $('st').innerHTML =
        `<div class="meter"><span>${speed.timed ? tr('rightAnswers', ok) : tr('of', n, plan.length)}</span><i ${speed.timed ? 'class="none"' : ''}><b style="width:${(asked / plan.length) * 100}%"></b></i><span class="lives" role="img" aria-label="${tr('lives', lives)}">${[1, 2, 3].map((x) => icon('heart', x > lives ? 'gone' : '')).join('')}</span>${goBack(undos.length)}${leave}</div><div class="card speed" tabindex="-1">${speed.timed ? `<div class="clock" aria-hidden="true"><i style="animation-duration:${it.limit}s${it.res ? `;animation-delay:-${it.res.after}s;animation-play-state:paused` : ''}"></i></div>` : ''}<p class="big" ${it.back ? '' : 'lang="en"'}>${esc(it.back ? c.russian : c.word)}</p>${it.back ? `<p class="mut small">${tr('pos')[c.pos] || ''}</p>` : ''}<div class="end stack">${options(it, (x) => (it.back ? x.word : x.russian), it.back ? 'en' : 'ru')}${it.res && !it.res.chosen ? `<p class="bad" role="status">${icon('clock')} ${tr('timeOver')}</p>` : ''}${it.res && !it.res.ok ? tip(tr('tapToGoOn')) : ''}</div></div>`;
      if (it.res) speedTimer = setTimeout(nextSpeed, it.res.ok ? 450 : 1900);
      else if (speed.timed && view === 'today' && !document.hidden)
        speedTimer = setTimeout(speedAnswer, speedTime(ok) * 1000);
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
  // All courses can be deleted, the starter one too
  const noCourses = () =>
    `<div class="bigbadge">${badge('courses')}</div><p class="ru">${tr('noCourses')}</p><p>${tr('noCoursesText')}</p><div class="end stack"><button class="pri" data-a="getStarter">${tr('getStarter')}</button><button data-go="import">${lab('importWords')}</button><button class="quiet" data-go="courses">${tr('manageCourses')}</button></div>`;
  function finish() {
    if (!COURSES.length) return `<div class="card">${noCourses()}</div>`;
    const d = day();
    const start = !learn().length && !d.n && !Object.keys(checked).length && !Object.keys(begun).length;
    if (meeting() && courseOf(MAIN) && !goal(MAIN).levels)
      setGoal(MAIN, {
        levels: courseOf(MAIN)
          .levels.filter((l) => l.choose && l.start)
          .map((l) => l.id),
      });
    if (meeting())
      return `<div class="card"><div class="bigbadge">${badge('smile')}</div><p class="ru">${tr('meet')}</p><p>${tr('meetText')}</p><form id="meet" style="display:grid;gap:18px"><label>${tr('yourName')}<input id="name" maxlength="30" autocomplete="given-name" value="${esc(opt.name || '')}"></label>${courseOf(MAIN) ? `<div><p style="font-weight:600;margin-bottom:8px">${tr('whichLevels')}</p>${levelPicker(MAIN)}</div>` : ''}${colourPicker()}<div class="row"><button class="pri">${tr('continue')}${ARROW}</button><button type="button" class="quiet" data-a="skipName">${tr('skip')}</button></div></form></div>`;
    if (start && mode === 'home')
      return `<div class="card"><div class="bigbadge">${badge('think')}</div><p class="ru">${tr('welcome')}</p><p>${tr('welcomeText', Math.min(CHECK_SIZE, toCheck()), opt.day)}</p><div class="row end"><button class="pri" data-quick="">${tr('startCheck')}${ARROW}</button><button data-do="new">${tr('skipCheck')}</button><button class="quiet" data-go="help">${tr('howItWorks')}</button></div></div>`;
    if (mode === 'check') {
      const known = learn().filter((c) => P[c.id].known).length,
        more = Math.min(CHECK_SIZE, toCheck());
      if (known) markHint('known');
      return `<div class="card"><div class="bigbadge">${badge('trophy')}</div><p class="ru">${tr('checkDone')}</p><p>${tr('checkDoneText', known, opt.day)}</p>${known ? `<p class="mut small">${tr('knownNotes')[knownMode()]} <button class="quiet inline" data-a="knownSettings">${tr('change')}</button></p>` : ''}<div class="end stack"><button class="pri" data-a="home">${tr('toToday')}${ARROW}</button>${more ? `<button class="quiet" data-quick="">${tr('checkMore', more)}</button>` : ''}</div></div>`;
    }
    if (mode === 'study')
      return `<div class="card short"><p class="kind k-learned">${icon('trophy')} ${esc(tr('wellDone', opt.name))}</p>${praise()}${gains()}${levelLine()}${taught.length ? `<p>${tr(taught.hard ? 'hardPractised' : 'nowYouKnow', taught.length)}</p><div class="taught">${taught.map((id) => sayWord(BY.get(id))).join('')}</div>` : ''}${aside.length ? `<p>${tr(P[aside[0]] ? 'asideHard' : 'aside', aside.length)}</p><div class="taught">${aside.map((id) => sayWord(BY.get(id))).join('')}</div>` : ''}<p>${tr('todayTotal', d.n, d.r)}</p>${tasks().every(([y]) => y) ? `<p class="note good"><b>${tr('allDone')}</b></p>` : ''}</div>`;
    return `${praise()}<h2 class="ask">${tr('whatNow')}</h2>${choices()}`;
  }
  // The four modes. The first two are the daily plan; the small ones are extra and need enough words to work.
  // Nothing is in a fixed order, the button at the bottom only offers what is best to do next.
  const HARD_NEEDS = 3;
  // When nothing is left to review: the day of the next review, so that the learner knows when to expect it
  function nextNote(done) {
    const next = nextReview(
      learn().map((c) => [c.id, P[c.id]]),
      knownMode(),
      T(),
    );
    if (!next) return tr(done ? 'reviseDone' : 'reviseNothing');
    const day =
      next.day === T() + 1
        ? tr('inDays', 1)
        : say(next.day, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/ /g, '\u00a0');
    return tr('reviseNext', day, next.n, done);
  }
  function choices() {
    const x = day(),
      n = due().length,
      free = freshAll().length,
      left = Math.min(opt.day - x.n, free),
      started = freshAll().filter((c) => stepOf(c.id)).length,
      known = learn().length,
      hard = hardWords().length;
    const card = (what, name, note, state) =>
      `<button class="pickme ${state}" ${state.includes('off') ? 'disabled' : `data-do="${what}"`}>${badge(what === 'rev' ? 'review' : what)}<span><b>${name}</b><span>${note}</span></span></button>`;
    const newNote = !free
      ? noNewText()
      : left <= 0
        ? tr(x.n ? 'newDone' : 'wordCount', lessonSize())
        : paused()
          ? tr('reviseFirst')
          : started
            ? tr('newContinue', started)
            : tr('newLeft', x.n, x.n + left);
    const rev = card('rev', tr('doRevise'), n ? tr('waitingWords', n) : nextNote(x.r), n ? '' : 'off'),
      fresh = card(
        'new',
        tr('doNew'),
        newNote,
        !free ? (waiting().length || WORDS.every((c) => P[c.id]) ? 'off' : '') : '',
      ),
      speedy = card(
        'speed',
        tr('speedRound'),
        known < SPEED.needs
          ? tr('speedNeeds', known, SPEED.needs)
          : opt.speedBest
            ? tr('speedBest', opt.speedBest)
            : tr('speedNote'),
        known < SPEED.needs ? 'off' : '',
      ),
      tough = card(
        'hard',
        tr('hardTitle'),
        hard < HARD_NEEDS ? tr('hardNeeds', hard, HARD_NEEDS) : tr('hardNote', hard),
        hard < HARD_NEEDS ? 'off' : '',
      );
    return `<div class="picks">${fresh}${speedy}${rev}${tough}</div>${levelLine()}<button class="goalline" data-go="goals">${icon('goal')} ${tr('newGoals')}: ${goalsText()} <u>${tr('change')}</u></button>`;
  }
  // The big button at the bottom of Today: what is best to do now. After the daily plan it offers the extra
  // modes in turn, so the same one doesn't come twice in a row.
  // How many words the next lesson has: a big daily plan is learned in short lessons, extra lessons have the same size
  const lessonSize = () => {
    const left = opt.day - day().n;
    return Math.min(opt.size, freshAll().length, left > 0 ? left : Infinity);
  };
  function nextPart() {
    const x = day(),
      n = due().length,
      left = Math.min(opt.day - x.n, freshAll().length),
      started = freshAll().filter((c) => stepOf(c.id)).length;
    if (started) return { what: 'new', note: tr('newContinue', started), label: 'continue' };
    if (n) return { what: 'rev', note: tr('wordCount', n) };
    if (left > 0) return { what: 'new', note: tr('wordCount', lessonSize()) };
    const extra = [
        hardWords().length >= HARD_NEEDS && 'hard',
        learn().length >= SPEED.needs && 'speed',
        freshAll().length && 'new',
      ].filter(Boolean),
      what = extra[(extra.indexOf(opt.last) + 1) % extra.length];
    return what && { what, extra: true };
  }
  const PART = { rev: 'doRevise', new: 'doNew', speed: 'speedRound', hard: 'hardTitle' };
  let barSince = 0;
  // The bar above the menu, always in the same place: under the thumb. Used by Today and by the cards.
  function bar(html = '') {
    if ($('bar').innerHTML !== html) $('bar').innerHTML = html;
    if ($('bar').hidden === !!html) barSince = Date.now();
    $('bar').hidden = !html;
    document.body.classList.toggle('hasbar', !!html);
  }
  const partButton = (part, label) =>
    `<button class="${part.extra ? '' : 'pri'} startbig" data-do="${part.what}" data-all><b>${tr(label)}</b><span>${tr(PART[part.what])}${part.note ? ` · ${part.note}` : ''}</span></button>`;
  function startBar() {
    const part = nextPart();
    bar(part ? `<div class="wrap">${partButton(part, part.extra ? 'practiseMore' : part.label || 'start')}</div>` : '');
  }
  // The page after a lesson or a review: on to the next part of the plan, or back to Today when the plan is done
  function resultBar() {
    const part = nextPart(),
      go = !!part && !part.extra,
      home = `<button class="${go ? '' : 'pri'} startbig" data-a="home" data-all><b>${tr('toToday')}</b></button>`,
      more = part ? partButton(part, part.extra ? 'practiseMore' : part.label || 'nextPart') : '';
    // the main button is always on the right
    bar(`<div class="wrap two">${go ? home + more : more + home}</div>`);
  }
  const sayWord = (c) =>
    `<button class="sw" data-say="${esc(spoken(c))}"><span lang="en">${esc(c.word)}</span><span class="mut small">${esc(c.russian)}</span><span class="spk">${icon('sound')}</span></button>`;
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
    } else if (res === 'almost') {
      g = 2;
      t = tr('oneLetter');
    }
    if (lesson) return settle(g > 1, { g, t, a: a.trim(), stay: g === 2 });
    shown = { g, t, a: a.trim() };
    cue(g > 1 ? 'right' : 'wrong');
    today();
  }
  function grade(g) {
    const it = q[0],
      c = BY.get(it.id);
    keep();
    undos.at(-1).answer = logAnswer(it.id, it.k, g > 1, g === 1 && shown?.chosen);
    q.shift();
    const d = day();
    d.r++;
    if (g > 1) {
      d.ok++;
      d.rw = (d.rw || 0) + 1;
    }
    recent.push(g > 1 ? 1 : 0);
    recent = recent.slice(-40);
    const next = step(P[c.id], g, T(), spread(c.id));
    if (g === 1) next.known = false;
    setP(c.id, next);
    sess.push(c.id);
    put('p', P);
    put('recent', recent);
    if (g === 1) q.splice(Math.min(3, q.length), 0, { id: c.id, k: it.k });
    else done++;
    if (!q.length) countGame('gr');
    put('log', L);
    shown = null;
    today();
    sayQuestion();
  }

  // ---------- the diary: free writing, not a task. entry: { id: when it was written, t: text, w: started words in it, e: when edited,
  // q: { k, t } the kind and the text of the idea it answers }. The ideas are in js/prompts.js.
  let task = get('task', null), // the idea on the page: { id, k, en, ru, w: ids of words }
    editing = null, // id of the entry that is being changed
    shownEntries = 15;
  // The words last met come first, the ones never used before the others
  const ideaWords = () => [...learn()].sort((a, b) => !!used[a.id] - !!used[b.id] || P[b.id].last - P[a.id].last);
  // A learned word that the learner uses in the diary becomes Active
  function useWords(text) {
    const found = learn().filter((c) => usedInText(text, c));
    for (const c of found) for (const id of linked(c.id)) used[id] ??= T();
    put('used', used);
    reach();
    return found.map((c) => c.id);
  }
  const writing = (id, text) =>
    `<textarea id="${id}" rows="6" lang="en" spellcheck="true" aria-label="${tr('diaryText')}" placeholder="${tr('diaryText')}">${esc(text)}</textarea>`;
  const TASK_WORDS = 3;
  const taskKinds = () => Object.keys(PROMPT_ICONS).filter((k) => k !== 'words' || ideaWords().length >= TASK_WORDS);
  function newTask() {
    const kinds = taskKinds(),
      mine = kinds.includes(opt.taskKind) ? [opt.taskKind] : kinds,
      p = choosePrompt(mine, opt.tasksSeen);
    opt.tasksSeen = [...(opt.tasksSeen || []), p.id].slice(-100);
    put('opt', opt);
    // words: any three of the twenty that need it most
    task = {
      ...p,
      ...(p.k === 'words' && {
        w: shuffled(ideaWords().slice(0, 20))
          .slice(0, TASK_WORDS)
          .map((c) => c.id),
      }),
    };
    put('task', task);
    drawTask();
    if ($('task').getBoundingClientRect().top < 0) $('task').scrollIntoView({ block: 'start' });
  }
  // The learner sees the translation of a word and has to remember the word. A tap shows it.
  const hiddenWord = (c) => `<button type="button" class="sw" data-recall="${esc(c.id)}">${esc(c.russian)}</button>`;
  const taskView = () =>
    task
      ? `<div class="task"><div class="notetop">${kind('blue', PROMPT_ICONS[task.k], tr('taskKinds')[task.k])}<button type="button" class="quiet" data-a="dropTask" aria-label="${tr('close')}" title="${tr('close')}">${icon('close')}</button></div><p class="tasktext" lang="en">${esc(task.en)}</p>${
          task.w
            ? `<div class="row">${task.w
                .map((id) => BY.get(id))
                .filter(Boolean)
                .map(hiddenWord)
                .join('')}</div><p class="mut small">${tr('recallHint')}</p>`
            : ''
        }<details class="small"><summary>${tr('translation')}</summary><p lang="ru">${esc(task.ru)}</p></details></div>`
      : '';
  const taskButtons = () =>
    `<button type="button" data-a="newTask">${icon('shuffle')} ${tr(task ? 'otherIdea' : 'randomIdea')}</button><label class="small kindpick"><span class="sr">${tr('ideaKind')}</span><select id="taskkind" aria-label="${tr('ideaKind')}">${[['', tr('anyKind')], ...taskKinds().map((k) => [k, tr('taskKinds')[k]])].map(([v, t]) => `<option value="${v}" ${v === (opt.taskKind || '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  function drawTask() {
    $('task').innerHTML = taskView();
    $('taskbuttons').innerHTML = taskButtons();
  }
  // The text of a task as it is saved with the note
  const taskText = () =>
    task.en +
    (task.w
      ? ` (${task.w
          .map((id) => BY.get(id)?.word)
          .filter(Boolean)
          .join(', ')})`
      : '');
  const entryDate = (x) =>
    new Date(x.id).toLocaleString(locale(), {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  const openNotes = new Set(); // long entries that are shown whole
  function entryView(x) {
    if (editing === x.id)
      return `<article class="notecard"><p class="mut small">${entryDate(x)}</p><form id="change" class="stack">${writing('changed', x.t)}<div class="row"><button class="pri">${tr('save')}</button><button type="button" data-a="stopEditing">${tr('cancel')}</button></div></form></article>`;
    const words = (x.w || []).map((id) => BY.get(id)).filter(Boolean);
    const button = (what, name) =>
      `<button class="quiet" data-${what}="${x.id}" aria-label="${tr(name)}" title="${tr(name)}">${icon(name)}</button>`;
    return `<article class="notecard"><div class="notetop"><p class="mut small">${entryDate(x)}</p>${button('edit', 'edit')}${button('remove', 'remove')}</div>${x.q ? `<p class="small mut asked">${icon(PROMPT_ICONS[x.q.k] || 'hint')} <span lang="en">${esc(x.q.t)}</span></p>` : ''}<p class="said ${openNotes.has(x.id) ? '' : 'clip'}" lang="en">${esc(x.t)}</p><button class="quiet" data-unfold="${x.id}" hidden>${tr('showMore')}</button>${words.length ? `<p class="small mut">${icon(STATUS.active)} ${tr('usedWords')} <span lang="en">${words.map((c) => esc(c.word)).join(', ')}</span></p>` : ''}</article>`;
  }
  const newestFirst = () => [...diary].sort((a, b) => b.id - a.id);
  function diaryPage() {
    const list = newestFirst();
    $('pg').innerHTML =
      `<section><h2>${tr('diary')}</h2><p class="mut">${tr('diaryNote')}</p><form id="own" class="stack" style="margin-top:14px"><div id="task" aria-live="polite">${taskView()}</div>${writing('txt', get('draft', ''))}<div class="row" id="taskbuttons">${taskButtons()}</div><button class="pri">${tr('save')}</button></form></section><section class="notes">${list.length ? list.slice(0, shownEntries).map(entryView).join('') : `<p class="mut">${tr('diaryEmpty')}</p>`}${list.length > shownEntries ? `<button data-a="moreEntries">${tr('showMore')}</button>` : ''}</section>`;
    // «Show more» only where the text is longer than the card
    for (const p of document.querySelectorAll('.said.clip'))
      p.nextElementSibling.hidden = p.scrollHeight <= p.clientHeight + 2;
  }
  function own() {
    const t = $('txt').value.trim();
    if (!t) return;
    news = [];
    diary.push({ id: Date.now(), t, w: useWords(t), ...(task && { q: { k: task.k, t: taskText() } }) });
    if (!save('diary', diary)) {
      diary.pop(); // the text stays in the box, so nothing is lost
      return toast(tr('cantSave'));
    }
    put('draft', '');
    put('task', (task = null));
    diaryPage();
    toast(news.length ? `🏆 ${news.at(-1)[0]}` : '✅ ' + tr('diarySaved'));
    news = [];
  }
  function changeEntry() {
    const x = diary.find((e) => e.id === editing),
      t = $('changed').value.trim();
    if (!x || !t) return;
    Object.assign(x, { t, w: useWords(t), e: Date.now() });
    news = [];
    put('diary', diary);
    editing = null;
    redraw(`[data-edit="${x.id}"]`);
  }
  async function removeEntry(id) {
    const x = diary.find((e) => e.id === id);
    if (!x) return;
    const key = await bin('entry', '', x);
    diary = diary.filter((e) => e !== x);
    put('diary', diary);
    redraw('#none');
    toast(tr('removed'), key);
  }

  // ---------- страницы
  // ---------- слова: страницы words, all, set/<id>, cards/<id или all>, word/<id>
  const STAGES = ['new', 'learning', 'learned', 'active'];
  const NO_FILTERS = { q: '', set: '', level: '', stage: '', pos: '', sort: 'sets', course: '' };
  let filters = { ...NO_FILTERS },
    hideRu = false,
    shownRows = 60,
    neighbors = []; // ids of the last list, for «previous / next» on a word page
  const decks = new Map(); // where the learner stopped in each deck
  // The words of a topic, 'english/food', or of a level, 'level:english/B1'
  const levelIn = (id) => (id.startsWith('level:') ? id.slice(6).split('/') : null);
  const inSet = (id) => {
    const of = levelIn(id);
    return WORDS.filter((c) => (of ? c.course === of[0] && c.level === of[1] : c.set === id));
  };
  const listName = (id) => levelIn(id)?.[1] || topicName(setOf(id));
  // The words of a list by its route
  const listOf = (id) => (id === 'all' ? found() : id === 'mine' ? mineList() : inSet(id));
  const wordRoute = (c) => 'word/' + encodeURIComponent(c.id);
  const backLink = (parent, text) => `<button class="quiet up" data-a="up" data-parent="${parent}">‹ ${text}</button>`;
  // all: the topic has no words of other levels
  const topicDone = (all) =>
    `<span class="topicdone">${icon('flower')} ${tr(all ? 'topicDone' : 'topicDoneLevel')}</span>`;
  const progressBar = (n, of) =>
    `<span class="pbar" aria-hidden="true"><i style="width:${(n / of) * 100}%"></i></span>`;

  const LEVEL_HUES = { A1: 'teal', A2: 'blue', B1: 'violet', B2: 'pink', C1: 'orange', C2: 'coral' };
  function words() {
    if (!COURSES.length) return ($('pg').innerHTML = `<section>${noCourses()}</section>`);
    const k = courseOf(opt.look) || COURSES[0],
      mine = myTopics(k.id),
      byLevel = opt.wordsBy === 'level' && k.levels.length > 0,
      sets = byLevel
        ? k.levels.map((l) => ({ id: `level:${k.id}/${l.id}`, text: l.text }))
        : SETS.filter((s) => s.course === k.id);
    const tile = (s) => {
      const a = inSet(s.id),
        n = countStarted(a),
        fresh = a.filter((c) => !isStarted(c) && levelFits(c)).length;
      const level = levelIn(s.id),
        whole = finished(level ? a : a.filter(levelFits));
      return `<button class="tile ${mine?.includes(s.id) ? 'on' : ''}" data-go="set/${esc(s.id)}">${level ? `<span class="tic hue-${LEVEL_HUES[level[1]] || 'grey'}"><b>${esc(level[1])}</b></span>` : topicBadge(s)}<b>${esc(level ? text(s.text || level[1]) : topicName(s))}</b>${whole ? topicDone(finished(a)) : fresh ? `<span class="current">${tr(level ? 'newCount' : 'newAtLevel', fresh)}</span>` : ''}<span class="mut small">${n === a.length ? icon('check') + ' ' : ''}${tr('started', n, a.length)}</span>${progressBar(n, a.length)}</button>`;
    };
    const group = (title, sets) =>
      sets.length ? `<section><h2>${title}</h2><div class="tiles">${sets.map(tile).join('')}</div></section>` : '';
    $('pg').innerHTML =
      `<section><div class="findadd"><button class="pri wide" data-go="all">${lab('allWords')}<small>${tr('allWordsHint')}, ${tr('cards', WORDS.length)}</small></button><button class="addone" data-go="add" aria-label="${tr('addWord')}" title="${tr('addWord')}">${icon('plus')}</button></div><button class="lrow topic verbrow" data-go="verbs">${badge('verbs')}<span><b>${tr('verbsTitle')}</b><span class="mut small">${tr('verbsNote')}</span></span></button></section><section>${COURSES.length > 1 ? `<h2>${tr('courses')}</h2><div class="row" style="margin-bottom:14px">${COURSES.map((x) => `<button data-look="${esc(x.id)}" aria-pressed="${x === k}">${esc(nameOf(x))}</button>`).join('')}</div>` : ''}${k.levels.length ? `<div class="seg">${choice('wordsBy', 'topic', tr('topicsTitle'), !byLevel)}${choice('wordsBy', 'level', tr('levels'), byLevel)}</div>` : `<h2>${tr('topicsTitle')}</h2>`}${mine && !byLevel ? '</section>' : `<div class="tiles" style="margin-top:14px">${sets.map(tile).join('')}</div></section>`}${
        mine && !byLevel
          ? group(
              icon('pin') + ' ' + tr('myTopics'),
              sets.filter((s) => mine.includes(s.id)),
            ) +
            group(
              tr('otherTopics'),
              sets.filter((s) => !mine.includes(s.id)),
            )
          : ''
      }`;
  }

  // ---------- verbs: forms, practice, spelling of -ed. The order of questions is decided in js/verbs.js
  const cardOfVerb = (v) => BY.get(`${MAIN}/${v.card || v.verb}`),
    doneVerbs = () => VERBS.filter((v) => verbState[v.verb]?.s >= VERB_WRITE + 2).length;
  function verbsPage(id) {
    if (id === 'practice') return drawTest();
    test = null;
    const tabs = `<div class="seg" style="margin:14px 0">${[
      ['', tr('irregular')],
      ['ed', tr('edRules')],
    ]
      .map(([to, name]) => `<button data-replace="verbs${to && '/' + to}" aria-pressed="${id === to}">${name}</button>`)
      .join('')}</div>`;
    const row = (v) => {
      const c = cardOfVerb(v);
      return `<div class="vrow"><button class="ws" data-say="${esc(sayForms(v))}" aria-label="${tr('listen')}: ${esc(v.verb)}">${icon('sound')}</button><p lang="en">${formsLine(v)}</p><span class="mut small">${c ? esc(c.russian) : ''}</span>${verbState[v.verb]?.s >= VERB_WRITE + 2 ? `<span class="good">${icon('check')}</span>` : ''}</div>`;
    };
    $('pg').innerHTML = `<section>${backLink('words', tr('words'))}<h2>${tr('verbsTitle')}</h2>${tabs}${
      id === 'ed'
        ? `<p class="mut">${tr('edText')}</p>${ED_RULES[language].map(([title, note, examples]) => `<div class="edrule"><b>${title}</b><p lang="en">${examples}</p>${note ? `<p class="mut small">${note}</p>` : ''}</div>`).join('')}<button data-go="sounds/ending-ed">${tr('edSound')}${ARROW}</button>`
        : `<p class="mut">${tr('verbsText')}</p><button class="pri wide" style="margin:14px 0" data-go="verbs/practice">${lab('practice')}${ARROW}<small>${tr('verbsDone', doneVerbs(), VERBS.length)}</small></button>${Object.entries(
            tr('patterns'),
          )
            .map(
              ([key, name]) =>
                `<h3 class="helpgroup">${name}</h3>${VERBS.filter((v) => verbPattern(v) === key)
                  .map(row)
                  .join('')}`,
            )
            .join('')}`
    }</section>`;
  }
  function startTest() {
    const started = (v) => !!P[cardOfVerb(v)?.id];
    test = {
      items: verbRound(VERBS, verbState, T(), started).map((v) => verbQuestion(v, verbState[v.verb]?.s || 0)),
      i: 0,
      ok: 0,
      missed: [],
    };
  }
  function drawTest() {
    if (!test) startTest();
    const { items, i, ok, missed } = test,
      it = items[i],
      leave = `<button data-a="leaveTest" aria-label="${tr('leave')}" title="${tr('leave')}">${icon('close')}</button>`;
    const next = (text) =>
      bar(`<div class="wrap"><button class="pri startbig" data-a="nextVerb"><b>${text}</b></button></div>`);
    if (!it) {
      $('pg').innerHTML =
        `<section><p class="big">${tr('testScore', ok, items.length)}</p><p style="margin:10px 0">${tr(missed.length ? 'verbsAgain' : 'verbsAllRight')}</p>${missed.map((v) => `<div class="vrow"><button class="ws" data-say="${esc(sayForms(v))}" aria-label="${tr('listen')}: ${esc(v.verb)}">${icon('sound')}</button><p lang="en">${formsLine(v)}</p></div>`).join('')}<div class="row" style="margin-top:18px"><button class="quiet" data-a="leaveTest">${tr('verbsTitle')}</button></div></section>`;
      return next(tr('practiseAgain'));
    }
    const v = VERBS.find((x) => x.verb === it.verb),
      c = cardOfVerb(v),
      res = it.res,
      say = it.example.replace(/[\[\]]/g, '');
    const gap = esc(it.example).replace(/\[(.+?)\]/, (_, w) =>
      res ? `<u>${w}</u>` : `<span class="gap" role="img" aria-label="${tr('gap')}"></span>`,
    );
    $('pg').innerHTML =
      `<section><div class="meter" style="color:inherit"><span>${tr('of', i + 1, items.length)}</span>${progressBar(i + (res ? 1 : 0), items.length)}${goBack(test.before, 'verbBack')}${leave}</div><div class="card vtest">${kind('blue', it.write ? 'write' : 'think', tr(it.write ? 'writeForm' : 'chooseForm'))}<p><b class="base" lang="en">${esc(it.verb)}</b> <span class="mut">${c ? esc(c.russian) : ''}</span></p><p class="sent" lang="en">${gap}</p><p class="mut">${esc(it.translation)}</p>${
        it.write
          ? res
            ? ''
            : `<form id="vtry" class="end stack"><input id="vans" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:21px"><div class="row"><button class="pri">${tr('checkAnswer')}</button><button type="button" class="quiet" data-a="noVerb">${lab('giveUp')}</button></div></form>`
          : `<div class="end stack"><div class="opts two">${it.options
              .map((x) => {
                const cls = !res ? '' : it.accepted.includes(cleanTyped(x)) ? 'yes' : x === res.a ? 'no' : '';
                return `<button class="${cls}" data-form="${esc(x)}" ${res ? 'disabled' : ''} lang="en">${cls ? icon(cls === 'yes' ? 'check' : 'close') + ' ' : ''}${esc(x)}</button>`;
              })
              .join('')}</div>${res ? '' : `<button class="quiet" data-a="noVerb">${lab('giveUp')}</button>`}</div>`
      }${
        // The question stays where it is, the explanation comes under it
        res
          ? `<div class="why">${
              // The colors of the options already say if it was right
              it.write
                ? `<p class="verdict v${res.ok ? 3 : 1}" role="status"><b>${res.ok ? `${icon('check')} ${tr('right')}` : `${icon('close')} ${tr('wrongPick')}`}</b>${res.ok || !hasLetters(res.a) ? '' : ` <span class="mut">${tr('youWrote', esc(res.a))}</span>`}</p>`
                : `<p class="sr" role="status">${tr(res.ok ? 'right' : 'wrongPick')}</p>`
            }<div class="heard forms">${player(sayForms(v), 'mini')}<p lang="en">${formsLine(v)}</p></div><button class="quiet" data-say="${esc(say)}">${lab('inSentence')}</button></div>`
          : ''
      }</div></section>`;
    if (res) next(tr('next'));
    else bar();
    scene('verb ' + i + it.verb, $('pg').querySelector('.card'));
    if (it.write && !res) $('vans').focus({ preventScroll: true });
    if (res) {
      // On a short screen the explanation would be behind the button
      const under =
        $('pg').querySelector('.why').getBoundingClientRect().bottom + 10 - $('bar').getBoundingClientRect().top;
      if (under > 0) scrollBy(0, under);
    }
  }
  function answerVerb(typed) {
    const it = test?.items[test.i];
    if (!it || it.res) return;
    const ok = it.accepted.includes(cleanTyped(typed)),
      v = VERBS.find((x) => x.verb === it.verb);
    test.before = { was: JSON.stringify({ ...test, before: null, verbState, L }) };
    it.res = { ok, a: typed };
    cue(ok ? 'right' : 'wrong');
    if (ok) test.ok++;
    else test.missed.push(v);
    verbState = { ...verbState, [it.verb]: verbStep(verbState[it.verb], ok, T()) };
    put('verbs', verbState);
    const c = cardOfVerb(v),
      d = day();
    if (c && P[c.id]) test.before.answer = logAnswer(c.id, it.form ? 'verb-participle' : 'verb-past', ok);
    d.v = (d.v || 0) + 1;
    put('log', L);
    mark();
    drawTest();
    speak(it.example.replace(/[\[\]]/g, ''));
  }

  // Choosing many words in a list, to move or delete them. null: not choosing
  let chosen = null;
  const wordRow = (c) =>
    chosen
      ? `<button class="wr pick" role="checkbox" aria-checked="${chosen.has(c.id)}" data-mark="${esc(c.id)}">${box(chosen.has(c.id))}<span class="wp" aria-hidden="true">${c.picture}</span><span lang="en"><b>${esc(c.word)}</b></span><span class="mut small">${esc(c.russian)}</span></button>`
      : `<div class="wr"><button class="wm" data-go="${esc(wordRoute(c))}"><span class="wp" aria-hidden="true">${c.picture}</span><span lang="en"><b>${esc(c.word)}</b>${c.ipa ? ` <span class="mut small">/${esc(c.ipa)}/</span>` : ''}</span></button><button class="ws" data-say="${esc(spoken(c))}" aria-label="${tr('listen')}: ${esc(c.word)}">${icon('sound')}</button><div class="wt">${hideRu ? `<button class="quiet" data-reveal="${esc(c.id)}">${lab('showTranslation')}</button>` : `<span>${esc(c.russian)}</span>`}<span class="nb">${c.level ? `<span class="lvl">${esc(c.level)}</span>` : ''} ${chip(stage(c))}</span></div></div>`;
  const rows = (a) => `${a.slice(0, shownRows).map(wordRow).join('')}${moreRows(a)}`;
  const moreRows = (a) =>
    a.length > shownRows
      ? `<p style="padding-top:14px"><button data-a="wide">${tr('showMore')} (${a.length - shownRows})</button></p>`
      : '';
  const selectButton = () => `<button data-a="select" aria-pressed="${!!chosen}">${lab('select')}</button>`,
    pickBar = () =>
      chosen
        ? `<div class="pickbar"><b id="chosen" role="status">${tr('chosen', chosen.size)}</b><button class="quiet" data-a="markAll">${tr('markAll')}</button><button data-a="toPdf">${lab('toPdf')}</button><button data-a="askMove">${lab('move')}</button><button class="no" data-a="killMarked">${lab('remove')}</button><button class="quiet" data-a="select" aria-label="${tr('cancel')}">${icon('close')}</button></div>`
        : '';
  const hideButton = () =>
    `<button data-a="hideRu" aria-pressed="${hideRu}">${hideRu ? lab('showAll') : lab('hideAll')}</button>`;

  function setPage(id) {
    const level = levelIn(id),
      s = setOf(id) || { course: level[0] },
      a = inSet(id),
      n = countStarted(a),
      k = s.course,
      mine = myTopics(k)?.includes(id),
      fresh = a.filter((c) => !isStarted(c) && levelFits(c)).length;
    neighbors = a.map((c) => c.id);
    $('pg').innerHTML =
      `<section>${backLink('words', tr('words'))}<h2 class="withbadge">${level ? '' : topicBadge(s)} ${esc(listName(id))}</h2>${finished(level ? a : a.filter(levelFits)) ? `<p style="margin-bottom:12px">${topicDone(finished(a))}</p>` : ''}<div class="row chips">${STAGES.slice(
        1,
      )
        .map((x) => `${chip(x)}<b>${a.filter((c) => stage(c) === x).length}</b>`)
        .join(
          '',
        )}</div><p class="mut small" style="margin-top:10px">${tr('started', n, a.length)} ${fresh ? tr('newAtLevel', fresh) : ''}</p>${progressBar(n, a.length)}<div class="row" style="margin-top:14px"><button class="pri" data-go="cards/${id}">${lab('openCards')}</button>${n < a.length ? `<button data-quick="${id}">${lab('quickCheck')}</button>` : ''}${!level && courseOf(k).sets.length > 1 ? `<button data-topic="${id}" data-course="${esc(k)}" aria-pressed="${!!mine}">${mine ? icon('check') + ' ' + tr('inMyTopics') : `${icon('pin')} ${tr(myTopics(k) ? 'addTopic' : 'onlyTopic')}`}</button>` : ''}${level ? '' : `<button data-settopic="${esc(id)}">${lab('editTopic')}</button>`}</div>${n < a.length && !fresh ? `<p class="note small" style="margin-top:12px">${tr('topicOtherLevel')} <button class="quiet" data-go="goals">${tr('change')}</button></p>` : ''}</section><section><div class="row" style="justify-content:space-between"><h2 style="margin:0">${tr('list')}</h2><div class="row">${chosen ? '' : hideButton()}${selectButton()}</div></div>${chosen ? '' : tip(tr('tapWord'))}${rows(a)}${pickBar()}</section>`;
  }

  // ---------- my words: everything the learner has started, with the plant that shows how well it is remembered
  const PLANTS = [...GROWTH, 'known'];
  let mineStage = '',
    mineSort = 'due';
  const plantOf = (c) => {
      const p = P[c.id];
      return !p ? 'seed' : p.known ? 'known' : PLANTS[plant(p)];
    },
    plantPic = (k, label = '') =>
      k === 'known'
        ? `<span class="plant known" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${icon('check')}</span>`
        : icon(k, `plant ${k}`, label);
  // Words of an unfinished lesson are seeds
  const mine = once(() => WORDS.filter((c) => isStarted(c) && leads(c)));
  // A known word that is due, but there are enough of them for today
  const waits = (c) => P[c.id].known && P[c.id].due <= T() && !due().includes(c);
  function mineList() {
    const a = mine().filter((c) => !mineStage || plantOf(c) === mineStage),
      by = {
        // an unfinished lesson can be continued today
        due: (c) =>
          !P[c.id]
            ? Math.max(T() + 0.5, begun[c.id]?.t || 0)
            : knownDone(P[c.id], knownMode())
              ? Infinity
              : waits(c)
                ? T() + 0.6
                : Math.max(P[c.id].due, T()),
        new: (c) => (P[c.id] ? -P[c.id].at : -Infinity),
        weak: (c) => (P[c.id] ? (P[c.id].known ? 1e6 : plant(P[c.id]) * 1e4 + P[c.id].s) : 0),
        az: () => 0,
      }[mineSort];
    const key = new Map(a.map((c) => [c, by(c)]));
    return a.sort(
      (x, y) => (key.get(x) === key.get(y) ? 0 : key.get(x) - key.get(y)) || x.word.localeCompare(y.word, 'en'),
    );
  }
  function minePage() {
    const all = mine(),
      a = mineList();
    neighbors = a.map((c) => c.id);
    if (!all.length)
      return ($('pg').innerHTML =
        `<section>${backLink('progress', tr('progress'))}<h2>${tr('myWords')}</h2><div class="bigplant">${plantPic('seed')}</div><p>${tr('mineEmpty')}</p><p style="margin-top:14px"><button class="pri" data-go="today">${tr('toToday')}${ARROW}</button></p></section>`);
    const tab = (k) => {
      const n = all.filter((c) => plantOf(c) === k).length;
      return `<button data-plant="${k}" aria-pressed="${mineStage === k}" ${n || mineStage === k ? '' : 'disabled'}>${plantPic(k)}<b>${n}</b><span>${tr('plants')[k]}</span></button>`;
    };
    const when = (c) => {
      const n = P[c.id] && P[c.id].due - T();
      if (begun[c.id]?.t > T()) return tr('mineIn', begun[c.id].t - T());
      if (n !== undefined && knownDone(P[c.id], knownMode())) return tr('mineDone');
      if (n !== undefined && waits(c)) return tr('mineSoon');
      return n === undefined ? tr('mineUnfinished') : n > 0 ? tr('mineIn', n) : `<b class="now">${tr('mineToday')}</b>`;
    };
    const row = (c) =>
      `<div class="wr my"><button class="wm" data-go="${esc(wordRoute(c))}">${plantPic(plantOf(c), tr('plants')[plantOf(c)])}<span><b lang="en">${esc(c.word)}</b><span>${esc(c.russian)}</span><span class="mut small">${when(c)}</span></span></button><button class="ws" data-say="${esc(spoken(c))}" aria-label="${tr('listen')}: ${esc(c.word)}">${icon('sound')}</button></div>`;
    $('pg').innerHTML =
      `<section>${backLink('progress', tr('progress'))}<div class="row minehead"><h2>${tr('myWords')}: ${all.length}</h2>${a.length ? `<button data-a="toPdf">${lab('toPdf')}</button>` : ''}</div><div class="plants" role="group" aria-label="${tr('status')}">${PLANTS.map(tab).join('')}</div><p class="mut small" style="margin-top:10px" role="status">${mineStage === 'known' ? `${tr('plantNotes').known} ${tr('knownNotes')[knownMode()]} <button class="quiet inline" data-a="knownSettings">${tr('change')}</button>` : tr('plantNotes')[mineStage || 'all']}${mineStage ? ` <button class="quiet inline" data-a="askResetGroups" data-stage="${mineStage}">${tr('resetGroup')}</button>` : ''}</p><div class="row" style="margin-top:12px"><select id="minesort" aria-label="${tr('order')}">${['due', 'new', 'weak', 'az'].map((k) => `<option value="${k}" ${k === mineSort ? 'selected' : ''}>${k === 'az' ? tr('az') : tr('mineSorts')[k]}</option>`).join('')}</select>${a.length ? `<button data-go="cards/mine">${lab('cardsShort')}</button>` : ''}</div>${a.slice(0, shownRows).map(row).join('') || `<p class="mut" style="padding:16px 0">${tr('mineNone')}</p>`}${moreRows(a)}</section>`;
  }

  const fold = (s) => s.toLowerCase().replace(/ё/g, 'е').trim();
  function found() {
    const f = filters,
      q = fold(f.q);
    const a = WORDS.filter(
      (c) =>
        (!f.course || c.course === f.course) &&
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
      `<label class="small">${label}<select id="f-${id}">${options.map(([v, t]) => `<option value="${esc(v)}" ${v === filters[id] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const shown = COURSES.filter((k) => !filters.course || k.id === filters.course),
      sets = SETS.filter((s) => shown.some((k) => k.id === s.course)),
      levels = [...new Set(shown.flatMap((k) => k.levels.map((l) => l.id)))];
    const setLabel = (s) => (shown.length > 1 ? `${topicName(s)} (${nameOf(courseOf(s.course))})` : topicName(s));
    $('pg').innerHTML =
      `<section>${backLink('words', tr('words'))}<h2>${tr('allWords')}</h2><input id="f-q" type="search" placeholder="${tr('searchHint')}" aria-label="${tr('search')}" autocomplete="off" value="${esc(filters.q)}"><div class="filters">${COURSES.length > 1 ? select('course', tr('course'), [['', tr('allCourses')], ...COURSES.map((k) => [k.id, nameOf(k)])]) : ''}${select(
        'set',
        tr('topic'),
        [['', tr('allTopics')], ...sets.map((s) => [s.id, setLabel(s)])],
      )}${select('level', tr('level'), [['', tr('any')], ...levels.map((l) => [l, l])])}${select(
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
      `<div class="row" style="margin:14px 0 4px"><b style="margin-right:auto">${tr('cards', a.length)}</b>${changed ? `<button class="quiet" data-a="clear">${tr('clear')}</button>` : ''}${a.length ? `${chosen ? '' : `<button data-go="cards/all">${lab('cardsShort')}</button><button data-a="toPdf">${lab('toPdf')}</button>${hideButton()}`}${selectButton()}` : ''}</div>${rows(a) || `<p class="mut" style="padding:16px 0">${tr('nothing')}</p>`}${pickBar()}`;
  }

  const dictionaryLink = (c) =>
    `<a style="color:var(--link)" target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english-russian/${encodeURIComponent(c.word.replace(/ /g, '-'))}">${tr('allMeanings')}</a>`;
  const telegram = (text, name, cls) =>
    `<a class="${cls}" target="_blank" rel="noopener" href="${esc(contactLink(text))}">${icon('message')} ${tr(name)}</a>`;
  // Only for the cards that came with the app, a learner's own words are not the author's
  // (the text of the message is the author's, without the learner's own changes)
  const reportLink = (c) => {
    const card = CONTACT && READY.get(c.course)?.words.find((x) => x.id === c.id.slice(c.course.length + 1));
    return card
      ? `<p class="small">${telegram(mistakeText(card, nameOf(courseOf(c.course)), tr('contact'), appVersion()), 'reportMistake', 'report')}</p>`
      : '';
  };
  // Identical words of other courses, and the ones the learner has unlinked
  function linkNote(c) {
    const same = linked(c.id)
        .filter((id) => id !== c.id)
        .map((id) => BY.get(id)),
      cut = apart
        .filter((x) => x.split('|').includes(c.id))
        .map((x) => BY.get(x.split('|').find((id) => id !== c.id)))
        .filter(Boolean),
      list = (cards) => cards.map((x) => `<b>${esc(nameOf(courseOf(x.course)))}</b>`).join(', ');
    return `${same.length ? `<div class="other small"><p>${icon('link')} ${tr('alsoIn')} ${list(same)}. ${tr('sharedProgress')}</p><button class="quiet" data-apart="${esc(c.id)}">${tr('unlink')}</button></div>` : ''}${cut.length ? `<div class="other small"><p>${tr('unlinkedFrom')} ${list(cut)}.</p><button class="quiet" data-together="${esc(c.id)}">${tr('linkAgain')}</button></div>` : ''}`;
  }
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
      `<section>${backLink('set/' + c.set, tr('back'))}<div class="wordpage">${pic(c)}${en(c)}<p class="ru">${esc(c.russian)}</p>${forms(c)}${defined(c)}${exampled(c)}<div class="row"><button data-go="edit/${esc(encodeURIComponent(id))}">${lab('edit')}</button><button data-kill="${esc(id)}">${lab('remove')}</button>${maskOf(c) ? `<button class="quiet" data-original="${esc(id)}">${tr('isEdited')}</button>` : ''}</div><p class="note small">${c.note ? esc(c.note) + '<br>' : ''}${dictionaryLink(c)}</p>${reportLink(c)}${otherMeanings(c, true)}${linkNote(c)}<div>${c.level ? `<span class="lvl">${esc(c.level)}</span>` : ''} ${chip(stage(c))}${p || stepOf(id) ? ` <span class="nb small">${plantPic(plantOf(c))} ${tr('plants')[plantOf(c)]}</span>` : ''}<p class="small mut" style="margin-top:6px">${!p ? (begun[id]?.z ? `${tr('isSkipped')} <button class="quiet inline" data-a="unskip" data-id="${esc(id)}">${tr('unskip')}</button>` : tr('notStarted')) : knownDone(p, knownMode()) ? tr('plantNotes').known + ' ' + tr('mineDone') + '.' : waits(c) ? tr('plantNotes').known + ' ' + tr('mineSoon') + '.' : tr('wordStatus', tr('stage')[stage(c)], p.n, p.l, days)}</p><div id="past"></div>${p?.known ? `<button data-a="learnKnown" data-id="${esc(id)}">${lab('learnKnown')}</button>` : p ? `<button class="quiet" data-reset="${esc(id)}">${lab('learnAgain')}</button>` : ''}</div><button class="quiet" style="justify-self:start" data-go="set/${c.set}">${tr('inTopic', setName(c.set))}${ARROW}</button></div>${i >= 0 && neighbors.length > 1 ? `<div class="g" style="grid-template-columns:1fr 1fr;margin-top:16px">${step(i - 1, '‹ ' + tr('previousWord'))}${step(i + 1, tr('nextWord') + ' ›')}</div>` : ''}</section>`;
    pastAnswers(id).catch(() => {});
  }

  // The last answers to this word
  async function pastAnswers(id) {
    const all = (await Promise.all(linked(id).map((x) => database.answersTo(x)))).flat().sort((a, b) => a.t - b.t);
    if (!all.length || parse(view).id !== id || !$('past')) return;
    const date = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
    $('past').innerHTML = `<p class="small past"><b>${tr('lastAnswers')}</b> ${all
      .slice(-10)
      .map(
        (x) =>
          `<span class="nb">${date(x.t)} <b class="${x.ok ? 'good' : 'bad'}" role="img" aria-label="${tr(x.ok ? 'right' : 'wrongPick')}">${icon(x.ok ? 'check' : 'close')}</b></span>`,
      )
      .join(' ')}</p>`;
  }

  function cardsPage(id) {
    const a = listOf(id),
      d = decks.get(id) || { i: 0, rev: false, turn: false };
    decks.set(id, d);
    deck = Object.assign(d, { a, id });
    d.i = Math.min(d.i, Math.max(0, a.length - 1));
    neighbors = a.map((c) => c.id);
    if (!a.length) return go(id === 'mine' ? 'mine' : 'all', true);
    cards();
  }
  function cards() {
    const c = deck.a[deck.i],
      russian = deck.rev !== deck.turn,
      whole = { all: tr('allWords'), mine: tr('myWords') }[deck.id],
      parent = whole ? deck.id : 'set/' + deck.id;
    $('pg').innerHTML =
      `<section>${backLink(parent, whole || esc(listName(deck.id)))}<div class="meter" style="color:inherit"><span>${tr('of', deck.i + 1, deck.a.length)}</span>${progressBar(deck.i + 1, deck.a.length)}</div><div class="card deck" data-tap="over" data-swipe>${russian ? back(c) : front(c)}<div class="end">${tip(tr('swipeCard'))}</div></div><div class="row" style="margin-top:12px"><button class="quiet" data-a="rev">${icon('flip')} ${tr('startWith', deck.rev)}</button><button class="quiet" data-go="${esc(wordRoute(c))}">${tr('more')}${ARROW}</button></div></section>`;
    bar(
      `<div class="wrap deckbar"><button data-a="prev" aria-label="${tr('previousWord')}" title="${tr('previousWord')}" ${deck.i ? '' : 'disabled'}>${icon('left')}</button><button data-a="over">${tr(russian ? 'showEnglish' : 'showTranslation')}</button><button class="pri" data-a="nextc" ${deck.i < deck.a.length - 1 ? '' : 'disabled'}>${tr('next')} ${icon('right')}</button></div>`,
    );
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
    star = (x) =>
      x.first ? ` <span class="star" role="img" aria-label="${tr('important')}">${icon('star')}</span>` : '';
  const wordButton = (w) =>
    `<button class="sw" data-say="${esc(clean(w[0]))}" lang="en"><span>${marked(w[0])}</span>${ipaOf(w)}<span class="spk">${icon('sound')}</span></button>`;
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
    closeDrill();
    const mode = ([k, sign]) =>
      `<button class="tile" data-drill="${k}">${badge(sign)}<b>${tr('modeNames')[k]}</b><span class="mut small">${tr('modeNotes')[k]}</span></button>`;
    const row = (route, sign, name, note) =>
      `<button class="tile" data-go="sounds/${route}">${badge(sign)}<b>${esc(name)}</b><span class="mut small">${esc(note)}</span></button>`;
    $('pg').innerHTML =
      `<section><h2>${tr('practice')}</h2><p class="mut" style="margin-bottom:14px">${tr('practiceText')}</p><div class="tiles pairs">${Object.entries(MODES).map(mode).join('')}</div>${Object.keys(fixes).length ? `<p class="mut small" style="margin-top:14px">${tr('fixedCount', Object.keys(fixes).length)} <button class="quiet" data-a="dropFixes">${tr('dropFixes')}</button></p>` : ''}</section><section><h2>${tr('rules')}</h2><div class="tiles pairs">${row('alphabet', 'alphabet', tr('alphabet'), tr('alphabetNote'))}${row('chart', 'chart', tr('chart'), tr('chartNote', allSounds().length))}${SOUNDS.pages.map((p) => row(p.id, p.icon, text(p.name), text(p.text))).join('')}</div><p style="margin-top:14px"><button class="quiet" data-a="soundHelp">${icon('mute')} ${tr('noSound')}</button></p></section>`;
  }
  function alphabetPage() {
    const { letters, confused } = SOUNDS.alphabet;
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${tr('alphabet')}</h2>${listenTip('tapLetter')}<div class="abc">${letters.map(([l, ipa, w]) => `<button data-say="${l}" lang="en"><b>${l}${l.toLowerCase()}</b><span class="mut">/${ipa}/</span><span class="small">${w}</span></button>`).join('')}</div><p style="margin-top:14px"><button data-say="${letters.map((x) => x[0]).join(', ')}">${lab('wholeAlphabet')}</button></p></section><section><h2>${tr('confused')}</h2><p class="mut small" style="margin-bottom:12px">${tr('confusedNote')}</p><div class="cmp">${confused.map((g) => `<div>${g.map((w) => `<button class="wd" data-say="${w[0]}" lang="en"><b>${w[0]}</b> ${ipaOf(w)}</button>`).join('')}</div>`).join('')}</div></section>`;
  }
  function chartPage() {
    $('pg').innerHTML =
      `<section>${backLink('sounds', tr('sounds'))}<h2>${tr('chart')}</h2><p class="tip">${icon('tap')} ${tr('tapSound')}</p><p class="tip"><span class="star">${icon('star')}</span> ${tr('importantNote')}</p>${SOUNDS.chart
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
      mine = [...RESERVE.values()]
        .filter((c) => hasSound(c, x.sound))
        .sort((m, n) => !!P[n.id] - !!P[m.id])
        .slice(0, 6);
    const step = (k, sign) =>
      a[k]
        ? `<button data-sound="${a[k].id}" aria-label="/${a[k].sound}/">${sign.replace('*', `/${a[k].sound}/`)}</button>`
        : '<span></span>';
    box.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2 class="phon">/${x.sound}/</h2><button data-a="closeSound" class="icon" aria-label="${tr('close')}">${icon('close')}</button></div><p>${esc(text(x.tip))}</p><div class="row">${x.words.map(wordButton).join('')}</div>${x.pairs ? `<h3>${tr('difference')}</h3><div class="row">${x.pairs.map(pairButton).join('')}</div>` : ''}${mine.length ? `<h3>${tr('yourWords')}</h3><div class="row">${mine.map((c) => smallWord([c.word, c.ipa])).join('')}</div>` : ''}<div class="g" style="grid-template-columns:1fr 1fr">${step(i - 1, '‹ *')}${step(i + 1, '* ›')}</div>`;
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
  const MODES = { all: 'goal', listen: 'sounds', read: 'read', stress: 'rhythm' };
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
    'meat meet|sun son|sea see|week weak|right write|four for|hour our|no know|buy by bye|eye i|two too to|one won|hear here|wear where|there their|piece peace|mail male|road rode|sale sail|eight ate|whole hole|break brake|wait weight|flour flower|red read|new knew|blue blew|wood would|threw through|bear bare|pair pear|fair fare|plane plain|steal steel|tail tale|nose knows|cell sell|cent sent|check cheque|great grate|wine whine|weather whether|board bored|higher hire|allowed aloud|guest guessed|past passed|missed mist|beach beech|stairs stares|choose chews|bread bred|side sighed|course coarse|main mane|real reel|lesson lessen|heart hart|horse hoarse|rain reign rein|morning mourning|world whirled|shoe shoo|story storey|birth berth|border boarder|aunt ant|marry merry|scene seen|cash cache|find fined|hold holed|need knead|high hi|finish finnish|warn worn|sweet suite|night knight|favorite favourite|neighbor neighbour|neighborhood neighbourhood|theater theatre|program programme|behavior behaviour|realize realise|apologize apologise|fair fare|rude rood|tonight tonite|bear bare|write rite'
      .split('|')
      .map((x) => x.split(' '));
  // These are read in two ways, so a voice may say the other one
  const TWO_SOUNDS =
    /^(read|live|close|wind|use|lead|tear|minute|desert|refuse|excuse|house|separate|perfect|invite|graduate|resume)$/;
  // Stress in these depends on the meaning
  const TWO_STRESSES =
    /^(address|conduct|contract|decrease|export|import|increase|object|permit|present|produce|progress|project|protest|record|refund|research|transport|update|upset)$/;
  const stressOf = (ipa) => {
    const count = (x) => (x.match(SOUND) || []).filter((y) => VOWEL.test(y)).length,
      at = ipa.indexOf('ˈ');
    return at < 0 ? null : [count(ipa), count(ipa.slice(0, at)) + 1];
  };
  // What the learner has corrected: { [question]: { hide: 1 } or { right: text of the answer } or { also: typed answer } }.
  // The questions themselves stay as they are, so everything can be undone.
  function correct(items) {
    return items.filter((x) => {
      const fix = fixes[x.key];
      if (!fix) return true;
      if (fix.hide) return false;
      if (fix.also) x.also2 = fix.also;
      if (fix.right) {
        x.right = x.options.findIndex((o) => o[0] === fix.right);
        delete x.why;
      }
      return x.right !== -1;
    });
  }
  function questions(mode) {
    const { spelling, rhymes, hear, silent, sentences = {} } = SOUNDS.practice,
      twice = groupBy([...RESERVE.values()], (c) => c.word.toLowerCase()),
      single = [...RESERVE.values()].filter(
        (c) =>
          /^[a-z]{4,}$/.test(c.word) &&
          twice.get(c.word).length === 1 &&
          !TWO_STRESSES.test(c.word) &&
          !TWO_SOUNDS.test(c.word),
      ),
      known = single.filter((c) => P[c.id]),
      bank = known.length >= 40 ? known : single.filter((c) => ['A1', 'A2'].includes(c.level)),
      one = (a) => a[Math.floor(Math.random() * a.length)];
    // options: [word, transcription]; right: its number after mixing
    const ask = (key, q, options, right, more = {}) => {
      const o = mixed(options);
      return { key, q, options: o, right: o.indexOf(right), ...more };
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
          return ask(
            `spelling:${s.letters}:${w[0]}`,
            tr(s.end ? 'askEnding' : 'askSpelling', s.letters),
            [...mixed(main.words).slice(0, 3), w],
            w,
            {
              why: tr('whySpelling', other.sound, main.sound),
              page: s.page,
            },
          );
        }),
      rhyme: (count) =>
        sample(rhymes, count).map(([w, right, ...wrong]) =>
          ask('rhyme:' + w[0], tr('askRhyme', `<b lang="en">${w[0]}</b>`), [right, ...wrong], right, { also: w }),
        ),
      silent: (count) =>
        sample(silent, count).map(([w, right]) => {
          const a = [...new Set(w.replace(/[aeiou]/g, ''))].map((x) => [x]);
          return ask(
            'silent:' + w,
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
            'ipa:' + c.word,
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
            : ask('stress:' + w.w[0], tr('askStress'), [w.w, ...rest.map((x) => x.w)], w.w, {
                why: tr('whyStress', w.s[1], place),
                page: 'stress',
              });
        }).filter(Boolean);
      },
      hear: (count) =>
        sample(hear, count).map((a) => {
          const w = one(a);
          return ask('hear:' + w[0], tr('askHear'), a, w, { say: w, sentence: sentences[w[0]] });
        }),
      write: (count) =>
        sample(bank, count).map((c) => ({
          key: 'write:' + c.word,
          q: tr('askWrite'),
          write: true,
          say: [c.word, c.ipa],
          sentence: plain(c),
          options: [],
        })),
    };
    const plan = {
      all: { spelling: 3, hear: 2, write: 1, rhyme: 1, silent: 1, ipa: 1, stress: 1 },
      listen: { hear: 7, write: 3 },
      read: { spelling: 5, rhyme: 2, silent: 1, ipa: 2 },
      stress: { stress: 10 },
    }[mode];
    const more = Object.keys(fixes).length; // some may drop out
    return mixed(Object.entries(plan).flatMap(([k, n]) => correct(make[k](n + more)).slice(0, n)));
  }
  // The questions. The kinds of practice are on the page of sounds.
  function practicePage() {
    if (!drill) return go('sounds', true);
    $('pg').innerHTML = `<section><div id="drill">${drillView()}</div></section>`;
  }
  function drillView() {
    const { items, i, ok, picked } = drill,
      total = items.length;
    if (i >= total) {
      const missed = items.filter((x) => x.miss);
      return `<div class="bigbadge">${badge(ok / total >= 0.8 ? 'trophy' : 'dumbbell')}</div><p class="big">${tr('of', ok, total)}</p><p>${tr(ok / total >= 0.8 ? 'drillGood' : 'drillAgain')}</p>${missed.length ? `<h3 class="ch">${tr('listenAgain')}</h3><div class="row">${missed.map((x) => wordButton(x.write ? x.say : x.letters ? x.also : x.options[x.right])).join('')}</div>` : ''}<div class="row" style="margin-top:18px"><button class="pri" data-drill="${drill.mode}">${lab('practiseAgain')}</button><button data-a="endDrill">${tr('otherPractice')}</button></div>`;
    }
    const x = items[i],
      done = picked !== null,
      good = done && picked === (x.write ? 'right' : x.right);
    const play = x.say
      ? `<div class="hearit">${player(clean(x.say[0]), 'large')}${x.sentence ? `<button class="quiet" data-say="${esc(x.sentence)}">${lab('inSentence')}</button>` : ''}</div>`
      : '';
    const options = x.options
      .map((o, n) => {
        const cls = !done ? '' : n === x.right ? 'yes' : n === picked ? 'no' : '',
          mark = cls === 'yes' ? icon('check') + ' ' : cls === 'no' ? icon('close') + ' ' : '';
        // After the answer every option can be heard
        return done && !x.letters
          ? `<button class="${cls}" data-say="${esc(clean(o[0]))}" lang="en">${mark}${written(o[0])} ${ipaOf(o)} ${icon('sound')}</button>`
          : `<button class="${cls}" data-pick="${n}" ${done ? 'disabled' : ''} lang="en">${mark}${written(o[0])}</button>`;
      })
      .join('');
    const answer =
      x.write && !done
        ? `<form id="dict" class="row" style="flex-wrap:nowrap"><input id="heard" lang="en" aria-label="${tr('answer')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="pri" style="flex:none">${tr('checkAnswer')}</button></form>`
        : '';
    return `<div class="meter" style="color:inherit"><span>${tr('of', i + 1, total)}</span>${progressBar(i + 1, total)}${goBack(drill.before, 'drillBack')}<button class="quiet" data-a="endDrill" aria-label="${tr('leave')}">${icon('close')} ${tr('endPractice')}</button></div><div class="qz"><p class="q">${x.q}</p>${play}${options ? `<div class="opts two">${options}</div>` : ''}${answer}${
      done
        ? `<div class="said"><div class="verdict v${good ? 3 : 1}" role="status"><b>${good ? icon('check') + ' ' + tr('right') : icon('close') + ' ' + tr('wrongPick')}</b>${x.why ? ` ${x.why}` : ''}${x.write ? ` <span lang="en">${esc(x.say[0])}</span> ${ipaOf(x.say)}` : ''}${x.typed && !good ? `<br><span class="mut">${tr('youWrote', esc(x.typed))}</span>` : ''}</div>${x.also ? `<div class="row">${wordButton(x.also)}</div>` : ''}${fixBox(x)}</div><div class="row last"><button class="pri" data-a="drillNext">${tr(i + 1 < total ? 'next' : 'showResult')}${ARROW}</button>${x.page ? `<button class="quiet" data-go="sounds/${x.page}">${tr('seeRule')}</button>` : ''}</div>`
        : `<p class="tip last">${x.say ? '' : tr('sayFirst')}</p>`
    }</div>`;
  }
  // Under an answered question: it can be corrected or hidden
  const fixBox = (x) =>
    !drill.fixing
      ? `<button class="quiet" style="justify-self:start" data-a="fixing">${tr('isWrong')}</button>`
      : `<div class="note">${x.write && drill.picked === 'right' ? '' : `<p><b>${tr(x.write ? 'fixWrite' : 'fixChoose')}</b></p>`}<div class="row" lang="en">${
          x.write
            ? x.typed && drill.picked === 'wrong'
              ? `<button data-right="${esc(x.typed)}">${tr('fixYes', esc(x.typed))}</button>`
              : ''
            : x.options
                .filter((o, n) => n !== x.right)
                .map((o) => `<button data-right="${esc(o[0])}">${written(o[0])}</button>`)
                .join('')
        }</div><div class="row"><button data-a="hideQuestion">${lab('hideQuestion')}</button><button class="quiet" data-a="fixing">${tr('cancel')}</button></div></div>`;
  // fix: see correct(), null brings the question back as it was
  function saveFix(key, fix) {
    const before = fixes[key];
    fixes = { ...fixes, [key]: fix };
    if (!fix) delete fixes[key];
    put('fixes', fixes);
    return before;
  }
  function fixRight(text) {
    const x = drill.items[drill.i];
    if (x.write) saveFix(x.key, { also: text });
    else {
      saveFix(x.key, { right: text });
      x.right = x.options.findIndex((o) => o[0] === text);
      delete x.why;
    }
    // this answer is counted again
    const good = x.write || drill.picked === x.right;
    if (good && x.miss) drill.ok++;
    if (!good && !x.miss) drill.ok--;
    x.miss = !good;
    if (x.write) drill.picked = 'right';
    drill.fixing = false;
    drawDrill('[data-a="drillNext"]');
    toast('✅ ' + tr('fixSaved'));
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
  // Stopped in the middle: the questions already answered still count
  function closeDrill() {
    if (drill && drill.i < drill.items.length) saveDrill(drill.i + (drill.picked === null ? 0 : 1));
    drill = null;
  }
  function startDrill(mode) {
    drill = { mode, items: questions(mode), i: 0, ok: 0, picked: null };
    if (view !== 'sounds/practice') go('sounds/practice');
    drawDrill('.play, #heard');
    scrollTo(0, 0);
    sayItem();
  }
  function pick(answer) {
    if (!drill || drill.picked !== null) return;
    const x = drill.items[drill.i];
    drill.before = JSON.stringify({ ...drill, before: null, fixing: false });
    drill.picked = answer;
    cue(answer === (x.write ? 'right' : x.right) ? 'right' : 'wrong');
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
    pick(
      a === w || SAME.some((g) => g.includes(a) && g.includes(w)) || (x.also2 && a === cleanTyped(x.also2))
        ? 'right'
        : 'wrong',
    );
  }
  function stats() {
    const t = T();
    let r = 0,
      ok = 0,
      days = 0,
      n = 0,
      did = {};
    for (let i = 0; i < 7; i++) {
      const x = L[t - i];
      if (x) {
        r += x.r;
        ok += x.ok;
        n += x.n;
        if (counted(x)) days++;
        did = addDays(did, x);
      }
    }
    const by = (s) => WORDS.filter((c) => stage(c) === s && leads(c)).length;
    return { r, pct: r ? Math.round((ok / r) * 100) : null, days, n, by, did, hard: hardWords() };
  }
  // How many times each activity was finished in the last seven days, in the same places as on Today
  function activities(x) {
    const card = (sign, name, n = 0) =>
      `<div class="did ${n ? '' : 'none'}"><div>${badge(sign)}<b>${n}</b></div><span>${name}</span></div>`;
    return `<div class="picks">${card('new', tr('doNew'), x.gn)}${card('speed', tr('speedRound'), x.gs)}${card('review', tr('doRevise'), x.gr)}${card('hard', tr('hardTitle'), x.gh)}</div>`;
  }
  // How many words stay in memory for three weeks, for the report. The answers are in the database, so the number comes a moment later.
  let memoryNow = null;
  async function countMemory() {
    const answers = await database.all('answers').catch(() => []);
    memoryNow = longMemory(answers, (id) => [...linked(id)].sort()[0] || id, Date.now() - 180 * 864e5);
    return memoryNow;
  }
  function report() {
    const s = stats();
    return tr('report', {
      ...s,
      goal: weekGoal(),
      date: new Date().toLocaleDateString(locale()),
      learning: s.by('learning'),
      learned: s.by('learned'),
      active: s.by('active'),
      hard: s.hard.map((c) => c.word).join(', '),
    });
  }
  // ---------- history and calendar, shared by the Progress page and the report
  let period = 'week',
    calendarBack = 0;
  // Making a date format is slow, and the calendar needs the same few hundreds of times
  const formats = new Map();
  function dateFormat(o) {
    const key = locale() + JSON.stringify(o);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale(), { ...o, timeZone: 'UTC' }));
    return formats.get(key);
  }
  const dateOf = (t) => new Date(t * 864e5), // day numbers are dates in UTC
    say = (t, o) => dateFormat(o).format(dateOf(t)),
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
      )}</div></div><div class="row" style="justify-content:space-between;margin-top:10px"><div><button class="quiet" data-a="earlier" ${cols[0].days[0].t > first ? '' : 'disabled'}>‹ ${tr('earlier')}</button>${calendarBack ? `<button class="quiet" data-a="later">${tr('later')} ›</button>` : ''}</div><p class="legend small mut">${tr('fewer')} <i class="c0"></i><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i> ${tr('moreNumber')}</p></div><p class="tip">${icon('tap')} ${tr('tapDay')}</p></section>`;
  }
  function progress() {
    if (learn().length) mark();
    const s = stats(),
      mx = Math.max(1, ...STAGES.slice(1).map(s.by)),
      bk = get('backup', 0);
    $('pg').innerHTML =
      `${tasksSection()}<section><h2>${tr('gamesPlayed')}</h2><p class="mut small" style="margin:-4px 0 12px">${tr('last7')}</p>${activities(s.did)}<div class="row" style="margin-top:16px"><button class="pri" data-go="report">${lab('myReport')}</button></div></section>
  ${historySection()}${calendarSection()}<section><h2>${tr('myWords')}</h2>${STAGES.slice(1)
    .map(
      (x) =>
        `<div class="bar">${chip(x)}<i class="c-${x}" style="width:${(s.by(x) / mx) * 100}%"></i><b>${s.by(x)}</b></div>`,
    )
    .join(
      '',
    )}<div class="bar">${chip('new')}<span></span><b>${s.by('new')}</b></div><p class="mut small" style="margin-top:10px">${tr('stagesText')}</p>${mine().length ? `<p style="margin-top:14px"><button data-go="mine">${tr('seeMyWords')}${ARROW}</button></p>` : ''}${s.hard.length ? `<p style="margin-top:12px">${icon(STATUS.hard)} <b>${tr('hardWords')}</b> <span lang="en">${s.hard.map((c) => c.word).join(', ')}</span></p>` : ''}</section>
  <section><h2>${tr('goals')}</h2>${GOALS.map(([k, ls, f, txt]) => {
    const v = f(),
      nx = ls.find((n) => n > v),
      got = ls.filter((n) => n <= v || miles[k + n]).at(-1); // a streak can be over
    return `<div style="margin-bottom:16px"><b>${icon({ k: 'streak', d: 'calendar', w: 'trophy' }[k])} ${tr('goalNames')[k]}: ${v}</b>${nx ? `<div style="height:12px;background:var(--soft);border-radius:9px;margin:6px 0;overflow:hidden"><i style="display:block;height:100%;width:${(v / nx) * 100}%;background:var(--fill-${{ k: 'learning', d: 'active', w: 'learned' }[k]})"></i></div>` : ''}<span class="mut small">${nx ? tr('nextGoal', nx) : tr('goalsDone')}${got ? tr('reached', got) : ''}</span>${k === 'w' ? `<p class="mut small">${tr('weekGoalNote', weekGoal())} <button class="inlink" data-go="goals">${tr('change')}</button></p>` : ''}</div>`;
  }).join('')}</section>
  <section><h2>${tr('backup')}</h2><p>${bk ? tr('lastBackup', new Date(bk).toLocaleDateString(locale())) : tr('noBackup')} ${tr('backupText')}</p>${ownCourses().length ? `<button class="pickrow" style="margin-top:12px" role="checkbox" aria-checked="${!!opt.backupCourses}" data-a="backupCourses">${box(!!opt.backupCourses)}<span><b>${tr('withCourses')}</b> <span class="mut small">${tr('withCoursesText')}</span></span></button>` : ''}<div class="row" style="margin-top:12px"><button data-a="backup">${lab('saveBackup')}</button><button data-a="restore">${lab('restore')}</button><input id="file" type="file" accept=".json,application/json" hidden></div></section>`;
  }
  // ---------- restoring a backup: js/backup.js reads the file
  let chosenBackup = null;
  // What is in the file and what is on this device, before anything changes
  function askRestore(d, file) {
    const u = d.user,
      days = (log) => Object.values(log || {}).filter(counted).length,
      line = (name, x, y) => `<tr><th scope="row">${name}</th><td>${x}</td><td>${y}</td></tr>`,
      tick = (id, on, name, note) =>
        `<label class="pickrow"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${name}</b> <span class="mut small">${note}</span></span></label>`,
      missing = (d.uses || []).filter((k) => !courseOf(k.id) && !(d.own || []).some((x) => x.id === k.id));
    chosenBackup = d;
    $('sheetbox').innerHTML =
      `<h2>${tr('restoreAsk')}</h2><p class="mut small">${esc(file.name)}</p><table class="cmpt"><tr><td></td><th scope="col">${tr('inBackup')}</th><th scope="col">${tr('onDevice')}</th></tr>${line(tr('backupDate'), new Date(d.at).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }), tr('today'))}${line(tr('yourName'), esc(u.opt?.name || '–'), esc(opt.name || '–'))}${line(tr('backupWords'), Object.keys(u.p).length, Object.keys(P).length)}${line(tr('studyDays'), days(u.log), days(L))}</table>${d.own?.length ? `<div class="stack">${tick('r-user', true, tr('myProgress'), '')}${tick('r-courses', true, tr('courses'), esc(d.own.map((k) => (typeof k.name === 'string' ? k.name : k.name?.en)).join(', ')))}</div>` : ''}<fieldset class="stack"><label class="pickrow"><input type="radio" name="how" value="add" checked><span><b>${tr('restoreAdd')}</b> <span class="mut small">${tr('restoreText')}</span></span></label><label class="pickrow"><input type="radio" name="how" value="replace"><span><b>${tr('restoreReplace')}</b> <span class="mut small">${tr('restoreReplaceText')}</span></span></label></fieldset>${missing.map((k) => `<p class="note small">${icon('clock')} ${tr('lostCourse', esc(typeof k.name === 'string' ? k.name : k.name?.en), k.words)}</p>`).join('')}<div class="row"><button class="pri" data-a="applyBackup">${lab('restoreNow')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    $('sheetbox').showModal();
  }
  // Courses first, then progress. Adding: for each word and day the version with more study stays.
  async function applyBackup(d) {
    const wantUser = $('r-user')?.checked ?? true,
      wantCourses = $('r-courses')?.checked ?? false,
      replace = document.querySelector('[name=how]:checked')?.value === 'replace';
    $('sheetbox').close();
    const key = await bin('progress', '', await snapshot());
    if (wantCourses)
      for (const raw of d.own) {
        const ready = READY.get(raw.id),
          old = courseOf(raw.id);
        if (old && old.edited >= raw.edited) continue; // the later version stays
        try {
          const base = ready || cleanCourse(raw.base).course,
            mine = { ...cleanCourse(applyMask(base, raw.mask)).course, id: base.id, edited: raw.edited };
          if (old) await bin('version', old.name, { record: recordOf(old) });
          else mine.name = freeName(nameOf(mine));
          if (!(await keepCourse(mine, { base }))) return;
        } catch {}
      }
    if (wantUser) {
      joinProgress(d.user, replace);
      const mine = replace ? [] : await database.all('answers').catch(() => []),
        seen = new Set(mine.map((x) => x.t + x.w)),
        theirs = (Array.isArray(d.answers) ? d.answers : []).filter((x) => x?.w && x.t && !seen.has(x.t + x.w));
      await database
        .fill(
          'answers',
          [...mine, ...theirs].sort((x, y) => x.t - y.t),
        )
        .catch(() => {});
    }
    refresh();
    toast('✅ ' + tr(wantUser ? 'restored' : 'imported'), key);
  }
  function joinProgress(d, replace) {
    if (replace) {
      for (const k of KEYS) put(k, d[k] ?? null);
      return;
    }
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
    for (const k of ['used', 'checked', 'miles', 'names', 'fixes', 'verbs']) put(k, { ...d[k], ...now[k] });
    put('apart', [...new Set([...(d.apart || []), ...apart])]);
    // Diary entries from both places; of two versions of one entry the later edited stays
    const entries = new Map();
    for (const x of [...(Array.isArray(d.diary) ? d.diary : []), ...diary])
      if (!entries.has(x.id) || (x.e || 0) >= (entries.get(x.id).e || 0)) entries.set(x.id, x);
    put(
      'diary',
      [...entries.values()].sort((a, b) => a.id - b.id),
    );
    put('drills', union(d.drills, drills).slice(-200));
    if (!recent.length && d.recent) put('recent', d.recent);
    const best = Math.max(opt.speedBest || 0, d.opt?.speedBest || 0);
    put('opt', { ...opt, ...d.opt, ...(best && { speedBest: best }) });
  }

  // ---------- report: js/report.js draws it, here are the numbers
  function reportPages() {
    const drilled = drills
      .filter((x) => T() - x.d < 7)
      .reduce((a, x) => ({ ok: a.ok + x.ok, of: a.of + x.of }), { ok: 0, of: 0 });
    const s = stats(),
      t = T(),
      loc = locale(),
      date = (back, o) => {
        const d = new Date();
        d.setDate(d.getDate() - back);
        return d.toLocaleDateString(loc, o);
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
        diary: opt.reportDiary && newestFirst().map((x) => ({ date: entryDate(x), text: x.t, task: x.q?.t })),
        history: historyBars(T() - Math.min(...Object.keys(L).map(Number), T()) < 84 ? 'week' : 'month', 12),
        calendar: calendar(26),
        totals: [
          memoryNow?.n >= LONG_NEEDS
            ? [Math.round((memoryNow.ok / memoryNow.n) * 100) + '%', tr('reportMemory')]
            : [s.n + s.r, tr('reportAnswers')],
          [learn().length, tr('reportStarted')],
          [GOALS[2][2](), tr('goalNames').w.toLowerCase()],
          [drilled.of ? Math.round((drilled.ok / drilled.of) * 100) + '%' : '–', tr('reportSounds')],
        ],
      },
      theme,
    );
  }
  function reportPage() {
    if (!memoryNow)
      countMemory().then(({ n }) => {
        if (n >= LONG_NEEDS && view === 'report') reportPage();
      });
    $('pg').innerHTML =
      `<section>${backLink('progress', tr('progress'))}<h2>${tr('myReport')}</h2><p class="mut">${tr('reportText')}</p><button class="pickrow" style="margin-top:14px" role="checkbox" aria-checked="${opt.reportWords !== false}" data-a="reportWords">${box(opt.reportWords !== false)}<span><b>${tr('withWords')}</b> <span class="mut small">${tr('withWordsText', learn().length)}</span></span></button><button class="pickrow" style="margin-top:8px" role="checkbox" aria-checked="${!!opt.reportDiary}" data-a="reportDiary">${box(!!opt.reportDiary)}<span><b>${tr('withDiary')}</b> <span class="mut small">${tr('withDiaryText', diary.length)}</span></span></button><div class="row" style="margin:14px 0 18px"><button class="pri" data-a="pdf">${lab('savePdf')}</button></div><div id="sheet"></div></section>`;
    const pages = reportPages(),
      shown = pages.slice(0, 4).map((page) => page(1));
    shown[0].setAttribute('role', 'img');
    shown[0].setAttribute('aria-label', report());
    $('sheet').append(...shown);
    if (pages.length > shown.length)
      $('sheet').insertAdjacentHTML('beforeend', `<p class="mut">${tr('morePages', pages.length - shown.length)}</p>`);
    preparePdf(pages, 'report');
  }
  // The PDF is made as soon as the page opens, so it is ready when the button is pressed
  let pdfFile = null,
    pdfTurn = 0;
  function preparePdf(pages, name) {
    const turn = ++pdfTurn,
      { page } = parse(view);
    pdfFile = pagesToPdf(pages, () => turn !== pdfTurn || parse(view).page !== page).then(
      (bytes) =>
        bytes &&
        new File([bytes], `English-${name}-${new Date().toLocaleDateString('sv')}.pdf`, { type: 'application/pdf' }),
    );
    pdfFile.catch(() => {});
  }

  // ---------- a list of words as a PDF: the words found by search and filters, or the chosen ones
  let printing = null; // { ids, title, from: the page to go back to }
  function printList() {
    const { page, id } = parse(view);
    if (chosen && !chosen.size) return toast(tr('chooseFirst'));
    const list = listOf(page === 'set' ? id : page),
      f = filters,
      about =
        page === 'set'
          ? [listName(id)]
          : page === 'mine'
            ? [tr('myWords'), mineStage && tr('plants')[mineStage]].filter(Boolean)
            : [
                f.course && nameOf(courseOf(f.course)),
                f.set && topicName(setOf(f.set)),
                f.level,
                f.stage && tr('stage')[f.stage],
                f.pos && tr('pos')[f.pos],
                f.q.trim() && `“${f.q.trim()}”`,
              ].filter(Boolean);
    printing = {
      ids: list.filter((c) => !chosen || chosen.has(c.id)).map((c) => c.id),
      title: about.join(' · ') || tr('title'),
      from: view,
      groups: page === 'all' && f.sort === 'sets' && !f.set,
    };
    go('print');
  }
  function listPages() {
    const words = printing.ids.map((id) => BY.get(id)).filter(Boolean);
    return drawWordList(
      {
        title: printing.title,
        about: [
          tr('cards', words.length),
          new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }),
          opt.name,
        ]
          .filter(Boolean)
          .join(' · '),
        words: words.map((c) => ({ ...c, group: printing.groups ? topicName(setOf(c.set)) : '' })),
        examples: !!opt.printExamples,
        blank: !!opt.printBlank,
      },
      getComputedStyle(document.documentElement).getPropertyValue('--g').trim(),
    );
  }
  const PAPER = 40; // more pages at once are too much for the memory, the PDF has no such limit
  function printPage() {
    const pages = listPages(),
      n = printing.ids.length,
      shown = pages.slice(0, 2).map((page) => page(1)),
      tick = (key, text, more) =>
        `<button class="pickrow" style="margin-top:8px" role="checkbox" aria-checked="${!!opt[key]}" data-a="${key}">${box(!!opt[key])}<span><b>${text}</b> <span class="mut small">${more}</span></span></button>`;
    $('pg').innerHTML =
      `<section>${backLink(printing.from, tr('back'))}<h2>${tr('printTitle')}</h2><p class="mut">${esc(printing.title)}: ${tr('cards', n)}, ${tr('pageCount', pages.length)}</p>${tick('printExamples', tr('printExamples'), tr('printExamplesText'))}${tick('printBlank', tr('printBlank'), tr('printBlankText'))}<div class="row" style="margin:14px 0 18px"><button class="pri" data-a="pdf">${lab('savePdf')}</button>${matchMedia('(pointer:fine)').matches && pages.length <= PAPER ? `<button data-a="print">${lab('print')}</button>` : ''}</div><div id="sheet"></div></section>`;
    shown[0].setAttribute('role', 'img');
    shown[0].setAttribute('aria-label', `${printing.title}, ${tr('cards', n)}`);
    $('sheet').append(...shown);
    if (pages.length > shown.length)
      $('sheet').insertAdjacentHTML(
        'beforeend',
        `<p class="mut">${tr('moreListPages', pages.length - shown.length)}</p>`,
      );
    preparePdf(pages, 'words');
  }

  // On paper the progress and report pages become the designed report, and the page of a word list its pages
  addEventListener('beforeprint', () => {
    const page = parse(view).page,
      pages = !ready
        ? []
        : page === 'progress' || page === 'report'
          ? reportPages()
          : page === 'print'
            ? listPages()
            : [],
      use = pages.length && (page !== 'print' || pages.length <= PAPER);
    document.body.classList.toggle('printing', !!use);
    $('print').hidden = !use;
    $('print').replaceChildren(...(use ? pages.map((draw) => draw(pages.length > 6 ? 1.1 : 1.5)) : []));
  });
  addEventListener('afterprint', () => {
    document.body.classList.remove('printing');
    $('print').hidden = true;
    $('print').replaceChildren();
  });

  // ---------- settings
  const THEMES = ['soz', 'blue', 'green'];
  // themes that were removed in December 2026: the closest one is used. The same line is in index.html
  const themeNow = () => (opt.theme === 'teal' ? 'green' : THEMES.includes(opt.theme) ? opt.theme : 'soz');
  const choice = (key, value, inner, on, cls = '') =>
    `<button type="button" class="${cls}" data-opt="${key}" data-v="${value}" aria-pressed="${on}">${inner}</button>`;
  function colourPicker() {
    return `<div><p style="font-weight:600;margin-bottom:8px">${tr('colour')}</p><div class="swatches">${THEMES.map((x) => choice('theme', x, `<i data-theme="${x}" aria-hidden="true"></i>${tr('colours')[x]}`, themeNow() === x, 'swatch')).join('')}</div></div>`;
  }
  function applyLook() {
    const root = document.documentElement;
    root.dataset.theme = themeNow();
    root.dataset.mode = opt.mode || 'auto';
    root.classList.toggle('motion', opt.motion !== false);
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(
      document.querySelector('header'),
    ).backgroundColor;
  }
  function saveName(name) {
    opt.name = name.trim().slice(0, 30);
    put('opt', opt);
  }
  // ---------- learning goals page
  const goalText = (k) =>
    [
      myLevels(k).join(', '),
      myTopics(k)
        ? tr('topicsCount', myTopics(k).length)
        : courseOf(k).sets.length > 1
          ? tr('allTopics').toLowerCase()
          : '',
    ]
      .filter(Boolean)
      .join(' · ');
  function goalsText() {
    const on = onCourses();
    if (on.length !== 1) return esc(tr('coursesCount', on.length));
    return esc([COURSES.length > 1 ? nameOf(on[0]) : '', goalText(on[0].id)].filter(Boolean).join(' · '));
  }
  const box = (on) => `<i class="tick ${on ? 'y' : ''}" aria-hidden="true">${on ? icon('check') : ''}</i>`;
  const levelPicker = (k) =>
    `<div class="lrows">${courseOf(k)
      .levels.filter((l) => l.choose)
      .map((l) => {
        const on = myLevels(k).includes(l.id);
        return `<button type="button" class="pickrow" role="checkbox" aria-checked="${on}" data-level="${esc(l.id)}" data-course="${esc(k)}">${box(on)}<span><b>${esc(l.id)}</b> <span class="mut small">${esc(l.text ? text(l.text) : '')}</span></span></button>`;
      })
      .join('')}</div>`;
  const openTopics = new Set(); // courses whose list of topics is open
  function goalsPage() {
    const newIn = (cards) => cards.filter((c) => !isStarted(c) && levelFits(c)).length;
    // One block for each course; its levels and topics open when it is ticked
    const block = (x) => {
      const k = x.id,
        on = isOn(k),
        mine = myTopics(k),
        sets = SETS.filter((s) => s.course === k),
        topic = (s) => {
          const yes = !!mine?.includes(s.id);
          return `<button class="tile gt ${yes ? 'on' : ''}" role="checkbox" aria-checked="${yes}" data-topic="${esc(s.id)}" data-course="${esc(k)}">${box(yes)}${topicBadge(s)}<b>${esc(topicName(s))}</b><span class="mut small">${tr('newCount', newIn(inSet(s.id)))}</span></button>`;
        };
      const all = newIn(WORDS.filter((c) => c.course === k));
      return `<div class="courseblock"><button class="pickrow" role="checkbox" aria-checked="${on}" data-oncourse="${esc(k)}">${box(on)}<span><b>${esc(nameOf(x))}</b> <span class="mut small">${tr('newCount', all)}</span></span></button>${
        on && (canChoose(k).length > 1 || sets.length > 1)
          ? `<div class="inside">${canChoose(k).length > 1 ? `<h3>${tr('levels')}</h3>${levelPicker(k)}` : ''}${sets.length > 1 ? `<details data-topics="${esc(k)}" ${openTopics.has(k) ? 'open' : ''}><summary>${tr('topicsTitle')}: <span class="mut">${mine ? tr('topicsCount', mine.length) : tr('allTopics').toLowerCase()}</span></summary><button class="pickrow" role="checkbox" aria-checked="${!mine}" data-topic="" data-course="${esc(k)}">${box(!mine)}<span><b>${tr('allTopics')}</b> <span class="mut small">${tr('newCount', all)}</span></span></button><p class="mut small" style="margin:10px 0">${tr('orChoose')}</p><div class="tiles">${sets.map(topic).join('')}</div></details>` : ''}</div>`
          : ''
      }</div>`;
    };
    $('pg').innerHTML =
      `<section>${backLink('settings', tr('settings'))}<h2>${tr('goalsPage')}</h2><p class="mut">${tr('goalsPageText')}</p></section>
  <section><h2>${tr('courses')}</h2><div class="lrows">${COURSES.map(block).join('')}</div></section>
  ${toCheck() ? `<section><h2>${tr('quickCheck')}</h2><p class="mut">${tr('quickCheckText')}</p><div class="row" style="margin-top:12px"><button data-quick="">${lab('startCheck')}</button></div></section>` : ''}
  <section id="knownset"><h2>${tr('knownTitle')}</h2><p class="mut">${tr('knownText')}</p><div class="stack" style="margin-top:12px">${KNOWN_MODES.map((x) => choice('known', x, `<span><b>${tr('knownModes')[x]}</b><span class="mut small">${tr('knownNotes')[x]}</span></span>`, knownMode() === x, 'knownrow')).join('')}</div></section>
  <section><h2>${tr('plan')}</h2><label for="perday">${tr('perDay')}</label><div class="stepper"><button data-a="less" aria-label="${tr('fewer')}">−</button><input id="perday" type="number" inputmode="numeric" min="0" max="200" step="1" value="${opt.day}"><button data-a="plus" aria-label="${tr('moreNumber')}">+</button></div><p id="perdaynote" class="mut small" style="margin-top:10px">${tr('planText', opt.day)}</p><p style="font-weight:600;margin:20px 0 8px">${tr('lessonSize')}</p><div class="seg wdn">${[3, 4, 5, 6, 8, 10, 15].map((n) => `<button data-size="${n}" aria-pressed="${opt.size === n}">${n}</button>`).join('')}</div><p class="mut small" style="margin-top:10px">${tr('lessonSizeText')}</p><p style="font-weight:600;margin:20px 0 8px">${tr('weekPlan')}</p><div class="seg wdn">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button data-week="${n}" aria-pressed="${weekGoal() === n}">${n}</button>`).join('')}</div></section><div id="goalsum" role="status">${goalSummary()}</div>`;
  }
  // ---------- courses: a list, one course, and importing
  const wordsOf = (k) => WORDS.filter((c) => c.course === k),
    // what exists only on this device: own courses, and the starter one if it was changed
    ownCourses = () => COURSES.filter((k) => !k.starter || hasChanges(k.mask)),
    changed = (k) => k.edited > (k.exported || 0) && (!k.starter || hasChanges(k.mask));
  // Progress whose course is not on this device: [{ id, name, n }]
  function lostCourses() {
    const count = {};
    for (const id in P) {
      const k = id.split('/')[0];
      // a copy of a course: the same word has the same progress in a course that is here
      const same = () =>
        COURSES.some((x) => P[`${x.id}/${inner(id)}`]?.at === P[id].at && P[`${x.id}/${inner(id)}`].n >= P[id].n);
      if (!courseOf(k) && !same()) count[k] = (count[k] || 0) + 1;
    }
    return Object.entries(count).map(([id, n]) => ({ id, n, name: names[id] || id }));
  }
  function coursesPage() {
    const row = (k) => {
      const all = wordsOf(k.id),
        n = countStarted(all);
      if (ticked)
        return `<button class="pickrow" role="checkbox" aria-checked="${ticked.has(k.id)}" data-course1="${esc(k.id)}">${box(ticked.has(k.id))}<span><b>${esc(nameOf(k))}</b> <span class="mut small">${tr('cards', all.length)}</span></span></button>`;
      return `<button class="lrow topic" data-go="course/${esc(encodeURIComponent(k.id))}">${badge(k.starter ? 'words' : 'book')}<span><b>${esc(nameOf(k))}</b><span class="mut small">${tr('cards', all.length)} · ${tr('started', n, all.length)}</span>${changed(k) ? `<span class="small warn">${tr('notExported')}</span>` : ''}</span></button>`;
    };
    const lost = lostCourses();
    $('pg').innerHTML =
      `<section>${backLink('settings', tr('settings'))}<div class="row minehead"><h2>${tr('manageCourses')}</h2>${COURSES.length > 1 ? `<button data-a="markCourses" aria-pressed="${!!ticked}">${lab('select')}</button>` : ''}</div><p class="mut">${tr('manageText')}</p><div class="lrows">${COURSES.map(row).join('')}</div>${mine().some((c) => linked(c.id).length > 1) ? `<p class="mut small" style="margin-top:10px">${tr('countedTwice')}</p>` : ''}${lost.map((x) => `<p class="note small" style="margin-top:12px">${icon('clock')} ${tr('lostCourse', esc(namedBefore(x.id)), x.n)} <button class="quiet" data-forget="${esc(x.id)}">${tr('forgetIt')}</button></p>`).join('')}</section>
  <section><h2>${tr('importWords')}</h2><p class="mut">${tr('importText')}</p><div class="row" style="margin-top:12px"><button class="pri" data-go="import">${lab('importWords')}</button></div></section>
  <section><h2>${tr('newCourse')}</h2><form id="newcourse" class="row" style="flex-wrap:nowrap"><input id="coursename" maxlength="60" required aria-label="${tr('courseName')}" placeholder="${tr('courseName')}"><button>${tr('create')}</button></form></section>${[
    ...READY.values(),
  ]
    .filter((k) => !courseOf(k.id))
    .map(
      (k) =>
        `<section><h2>${esc(nameOf(k))}</h2><p class="mut">${tr('starterGone')}</p><div class="row" style="margin-top:12px"><button data-a="getCourse" data-id="${k.id}">${tr('getCourse')}</button></div></section>`,
    )
    .join('')}`;
    if (ticked)
      bar(
        `<div class="wrap two"><button class="startbig" data-a="markCourses" data-all><b>${tr('cancel')}</b></button><button class="no startbig" data-a="askDropMarked" ${ticked.size ? '' : 'disabled'}><b>${icon('remove')} ${tr('dropSelected', ticked.size)}</b></button></div>`,
      );
  }
  // Words of a course whose cards are not complete yet
  const AI_WORDS = 40; // for one prompt; longer answers of an AI get cut
  const incomplete = (k) => k.words.filter((w) => emptyFields(w).length);
  function emptySection(k) {
    const words = incomplete(k);
    if (!words.length) return '';
    const names = {
        example: 'fieldExample',
        exampleRu: 'fieldExampleRu',
        definition: 'fieldDefinition',
        pos: 'partOfSpeech',
        ipa: 'fieldIpa',
      },
      count = NEEDED.map((x) => [x, words.filter((w) => !w[x]).length]).filter(([, n]) => n),
      known = k.starter ? 0 : fillFrom(structuredClone(words), STARTER.words);
    return `<section><h2>${tr('emptyFields')}</h2><p class="mut">${tr('emptyText', words.length)}</p><ul class="facts">${count.map(([x, n]) => `<li>${tr(names[x])}: <b>${n}</b></li>`).join('')}</ul><div class="row" style="margin-top:12px">${known ? `<button data-fillcourse="${esc(k.id)}">${icon('new')} ${tr('fillKnown', known)}</button>` : ''}<button data-askai="${esc(k.id)}">${lab('fillAi', Math.min(words.length, AI_WORDS))}</button></div></section>`;
  }
  async function fillCourse(id) {
    let n = 0;
    await changeCourse(id, (k) => (n = fillFrom(k.words, STARTER.words)));
    redraw('#none');
    toast('✅ ' + tr('filled', n));
  }
  // The prompt goes to the clipboard, the learner takes it to any chat with an AI and pastes the answer back
  async function copyPrompt(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('✅ ' + tr('promptCopied'));
    } catch {
      $('sheetbox').innerHTML =
        `<h2>${tr('copyByHand')}</h2><textarea rows="12" readonly id="byhand">${esc(text)}</textarea><div class="row"><button data-a="closeSound">${tr('close')}</button></div>`;
      $('sheetbox').showModal();
      $('byhand').select();
    }
  }
  const aiLevel = () => (['A1', 'A2', 'B1', 'B2'].includes(opt.aiLevel) ? opt.aiLevel : 'A2');
  function askAiToFill(id) {
    go('import/' + encodeURIComponent(id));
    copyPrompt(aiFillPrompt(incomplete(courseOf(id)).slice(0, AI_WORDS), aiLevel()));
  }
  function coursePage(id) {
    const k = courseOf(id),
      all = wordsOf(id),
      n = countStarted(all);
    $('pg').innerHTML =
      `<section>${backLink('courses', tr('manageCourses'))}<h2>${esc(nameOf(k))}</h2><p class="mut">${tr('cards', all.length)}, ${tr('topicsCount', k.sets.length)}. ${tr('started', n, all.length)}</p>${progressBar(n, all.length || 1)}<p class="note small" style="margin-top:12px">${tr(k.starter ? 'mainCourse' : 'ownCourse')}${READY.get(id)?.credit ? `<br><br>${esc(text(READY.get(id).credit))}` : ''}</p><div class="row" style="margin-top:14px"><button data-look="${esc(id)}">${lab('seeWords')}</button><button data-go="add/${esc(encodeURIComponent(id))}">${lab('addWord')}</button><button data-go="import/${esc(encodeURIComponent(id))}">${lab('importHere')}</button></div>${hasChanges(k.mask) ? `<p class="mut small" style="margin-top:14px">${tr('changesHere', Object.keys(k.mask.edited || {}).length, k.mask.added?.length || 0, k.mask.deleted?.length || 0)} ${k.base.words.length ? `<button class="quiet" data-toorigin="${esc(id)}">${tr('courseOriginal')}</button>` : ''}</p>` : ''}</section>
  ${emptySection(k)}<section><h2>${tr('exportCourse')}</h2><p class="mut">${tr('exportText')}</p>${changed(k) ? `<p class="small warn" style="margin-top:8px">${tr('notExported')}</p>` : ''}<div class="row" style="margin-top:12px"><button class="pri" data-export="${esc(id)}">${lab('exportCourse')}</button><button data-csv="${esc(id)}">${lab('exportCsv')}</button></div></section>${`<section><h2>${tr('courseName')}</h2><form id="rename" data-course="${esc(id)}" class="row" style="flex-wrap:nowrap"><input id="coursename" maxlength="60" required aria-label="${tr('courseName')}" value="${esc(nameOf(k))}"><button>${tr('save')}</button></form></section><section><h2>${tr('dropCourse')}</h2><div class="row"><button class="no" data-drop="${esc(id)}">${lab('dropCourse')}</button></div></section>`}`;
  }
  // Puts all courses together: cards, topics and links between identical words
  function setUp() {
    rulesOf = null; // the goals are read again
    const parts = COURSES.map(placed);
    SETS = parts.flatMap((x) => x.sets);
    WORDS = parts.flatMap((x) => x.words);
    BY = new Map(WORDS.map((c) => [c.id, c]));
    LINKS = linkCards(WORDS, apart);
    sameSpelling.clear();
    PREVIOUS.clear();
    const before = new Map();
    for (const c of WORDS) {
      const key = c.word.toLowerCase(),
        list = before.get(key) || [],
        last = list.findLast((x) => !linked(c.id).includes(x.id));
      if (last) PREVIOUS.set(c.id, last);
      before.set(key, [...list, c]);
    }
    decks.clear();
    share();
  }
  function rememberNames() {
    names = { ...names, ...Object.fromEntries(COURSES.map((k) => [k.id, k.name])) };
    put('names', names);
  }
  const recordOf = ({ id, base, mask, edited, exported, starter, known }) => ({
    id,
    mask,
    edited,
    exported,
    ...(starter ? { known } : { base }),
  });
  function unpack(record) {
    const starter = READY.has(record.id),
      base = starter ? READY.get(record.id) : record.base;
    return { ...applyMask(base, record.mask), ...record, base, starter, own: !starter };
  }
  // Ready-made courses come first, in their own order
  const place = (k) => (READY.has(k.id) ? [...READY.keys()].indexOf(k.id) : READY.size);
  // Saves a course and shows it everywhere. Returns false if the device has no room.
  async function keepRecord(record) {
    try {
      await database.put('courses', record);
    } catch {
      toast(tr('courseNotSaved'));
      return false;
    }
    const k = unpack(record),
      old = COURSES.findIndex((x) => x.id === k.id);
    if (old >= 0) COURSES[old] = k;
    else COURSES.push(k);
    COURSES.sort((a, b) => place(a) - place(b));
    setUp();
    rememberNames();
    return true;
  }
  // course: how it should look now. What differs from the original goes to the mask.
  const keepCourse = (course, { base = courseOf(course.id)?.base ?? course, exported } = {}) => {
    const old = courseOf(course.id);
    return keepRecord({
      id: course.id,
      ...(READY.has(course.id) ? { known: old?.known ?? READY.get(course.id).words.map((w) => w.id) } : { base }),
      mask: makeMask(base, course),
      edited: exported ? (old?.edited ?? course.edited) : Date.now(),
      exported: exported ?? old?.exported ?? 0,
    });
  };
  function freeName(name, except) {
    const taken = COURSES.filter((k) => k.id !== except).map((k) => nameOf(k));
    if (!taken.includes(name)) return name;
    name = name.replace(/( \(\d+\))+$/, ''); // the next one after «IELTS (2)» is «IELTS (3)»
    let n = 2;
    while (taken.includes(`${name} (${n})`)) n++;
    return `${name} (${n})`;
  }
  const emptyCourse = (name) => ({
    id: newCourseId(),
    name: freeName(name),
    language: 'en',
    edited: Date.now(),
    levels: [],
    sets: [],
    words: [],
  });
  const plainCourse = ({ id, name, language, edited, levels, sets, words }) => ({
    id,
    name,
    language,
    edited,
    levels,
    sets,
    words,
  });
  const copyOf = (k) => ({
    ...structuredClone(plainCourse(k)),
    id: newCourseId(),
    name: freeName(nameOf(k)),
    edited: Date.now(),
  });
  const fileName = (k) =>
    nameOf(k)
      .replace(/[^\p{L}\p{N} _.-]/gu, '')
      .trim() || 'course';
  async function exportCsv(id) {
    const k = courseOf(id);
    if (await saveFile(new File([courseToCsv(k)], `${fileName(k)}.csv`, { type: 'text/csv' }))) toast(tr('checkFile'));
  }
  async function exportCourse(id) {
    const k = courseOf(id),
      name = fileName(k),
      file = new File([JSON.stringify(courseFile(k), null, 1)], `${name} course.json`, { type: 'application/json' });
    if (!(await saveFile(file))) return;
    await keepCourse(plainCourse(k), { exported: Date.now() });
    redraw('[data-export]');
    toast(tr('checkFile'));
  }
  // Progress that stays without a course: the words that no other course has
  const onlyIn = (ids) =>
    ids.flatMap(wordsOf).filter((c) => P[c.id] && linked(c.id).every((x) => ids.includes(BY.get(x)?.course)));
  function askDrop(ids) {
    const list = ids.map(courseOf),
      n = new Set(onlyIn(ids).map((c) => linked(c.id)[0])).size;
    $('sheetbox').innerHTML =
      `<h2>${list.length > 1 ? tr('dropMany', list.length) : tr('dropAsk', esc(nameOf(list[0])))}</h2>${list.length > 1 ? `<ul class="droplist">${list.map((k) => `<li>${esc(nameOf(k))}</li>`).join('')}</ul>` : ''}<p>${tr('dropText', n)} ${tr('keptFor', KEEP_DAYS)}</p><div class="row"><button class="no" data-a="dropCourses">${lab(list.length > 1 ? 'dropCourses' : 'dropCourse')}</button><button data-a="closeSound">${tr('cancel')}</button></div>`;
    dropping = ids;
    $('sheetbox').showModal();
  }
  let dropping = [], // the courses that the window asks about
    ticked = null; // courses ticked on the page of courses, null: not choosing
  async function dropCourses() {
    const ids = dropping,
      stays = new Set(onlyIn(ids).map((c) => c.id)),
      keys = [];
    $('sheetbox').close();
    for (const id of ids) {
      const k = courseOf(id),
        record = recordOf(k);
      try {
        const key = await bin('course', k.name, { record, on: isOn(id) });
        if (k.starter) await database.put('courses', { ...record, mask: {}, dropped: true });
        else await database.remove('courses', id);
        keys.push(key);
      } catch {
        toast(tr('courseNotSaved'));
        break;
      }
      // A word that another course has keeps its progress there
      for (const c of wordsOf(id)) if (!stays.has(c.id)) for (const store of [P, begun, used]) delete store[c.id];
      COURSES = COURSES.filter((x) => x !== k);
    }
    put('p', P);
    put('begun', begun);
    put('used', used);
    ticked = null;
    if (COURSES.length && !onCourses().length) setGoal(COURSES[0].id, { on: true });
    build();
    setUp();
    go('courses', true);
    if (keys.length) toast(tr('dropped', keys.length), keys.every((x) => x) && keys.join());
  }
  const newRecord = (id) => ({ id, mask: {}, edited: 0, exported: 0, known: READY.get(id).words.map((w) => w.id) });
  async function getStarter(id = MAIN) {
    if (await keepRecord(newRecord(id))) setGoal(id, { on: true });
    go('course/' + id, true);
  }

  // ---------- editing words and topics. Every change goes through keepCourse, so the original always stays.
  // change gets a copy of the course and edits it
  async function changeCourse(id, change) {
    const course = structuredClone(plainCourse(courseOf(id)));
    change(course);
    return keepCourse(complete(course));
  }
  const inner = (id) => id.slice(id.indexOf('/') + 1), // english/weather -> weather, as it is written in the course
    maskOf = (c) => courseOf(c.course).mask.edited?.[inner(c.id)];
  // The form for a new word or an old one. What is typed stays here while the page is drawn again.
  let form = null; // { id: card or '', course, values }
  const FORM_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  // The inputs for one word, used by the form page and by the window that corrects an imported word
  function fields(v) {
    const value = (name) => esc(v[name] || ''),
      note = (text) => (text ? `<span class="mut small">${text}</span>` : ''),
      input = (name, label, more = '', text = '') =>
        `<label>${label}<input name="${name}" value="${value(name)}" autocomplete="off" ${more}>${note(text)}</label>`,
      area = (name, label, lang, text = '') =>
        `<label>${label}<textarea name="${name}" rows="2" lang="${lang}">${value(name)}</textarea>${note(text)}</label>`,
      select = (name, label, options) =>
        `<label>${label}<select name="${name}">${options.map(([x, t]) => `<option value="${esc(x)}" ${x === (v[name] || '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`,
      english = 'lang="en" autocapitalize="off" spellcheck="false"',
      all = ({ topic, open, afterWord = '', levels = [] }) =>
        `${input('word', tr('fieldWord'), `required maxlength="80" ${english}`)}${afterWord}${input('russian', tr('fieldRussian'), 'required maxlength="200" lang="ru"')}${area('example', tr('fieldExample'), 'en', tr('exampleNote'))}${area('exampleRu', tr('fieldExampleRu'), 'ru')}${area('definition', tr('fieldDefinition'), 'en')}${select('pos', tr('partOfSpeech'), [['', '–'], ...Object.entries(tr('pos'))])}<details class="info" ${open ? 'open' : ''} data-more><summary>${tr('moreFields')}</summary><div class="stack">${topic}${select('level', tr('level'), [['', '–'], ...[...new Set([...levels, ...FORM_LEVELS, ...(v.level ? [v.level] : [])])].sort().map((l) => [l, l])])}${input('ipa', tr('fieldIpa'), 'maxlength="80" spellcheck="false" autocapitalize="off"', tr('ipaNote'))}${input('picture', tr('fieldPicture'), 'maxlength="16"', tr('pictureNote'))}${area('note', tr('fieldNote'), 'ru')}${input('alsoAccept', tr('fieldAccept'), `maxlength="300" ${english}`, tr('acceptNote'))}</div></details>`;
    return { input, select, all };
  }
  function formPage(id) {
    const { page } = parse(view),
      card = page === 'edit' ? BY.get(id) : null;
    if (!COURSES.length) return ($('pg').innerHTML = `<section>${noCourses()}</section>`);
    if (!form || form.id !== (card?.id || ''))
      form = {
        id: card?.id || '',
        course: card?.course || (courseOf(id) || courseOf(opt.look) || COURSES[0]).id,
        values: card ? { ...card, set: inner(card.set), alsoAccept: (card.alsoAccept || []).join(', ') } : {},
      };
    const k = courseOf(form.course),
      v = form.values,
      topics = k.sets.map((s) => [s.id, nameOf(s) || nameOf(k)]),
      f = fields(v),
      topic = `${f.select('set', tr('topic'), [...(v.set ? [] : [['', '–']]), ...topics, ['+', '+ ' + tr('newTopic')]])}${v.set === '+' ? f.input('newSet', tr('topicName'), 'maxlength="60"') : ''}`;
    $('pg').innerHTML =
      `<section>${backLink(card ? wordRoute(card) : 'words', tr('back'))}<h2>${tr(card ? 'editWord' : 'addWord')}</h2><form id="wordform" class="stack">${
        !card && COURSES.length > 1
          ? `<label>${tr('course')}<select id="formcourse">${COURSES.map((x) => `<option value="${esc(x.id)}" ${x === k ? 'selected' : ''}>${esc(nameOf(x))}</option>`).join('')}</select></label>`
          : ''
      }${f.all({ topic, open: form.more, afterWord: `<div id="fill">${fillButtons()}</div>`, levels: k.levels.map((l) => l.id) })}<div class="row"><button class="pri">${tr('save')}</button><button type="button" class="quiet" data-a="up" data-parent="${card ? esc(wordRoute(card)) : 'words'}">${tr('cancel')}</button></div></form></section>`;
  }
  // The starter course may know the word that is being typed: its fields can be taken from there
  let starterWords = null;
  const FILLED = ['russian', 'example', 'exampleRu', 'definition', 'pos', 'level', 'ipa', 'picture', 'note'];
  function knownInStarter(word) {
    starterWords ??= groupBy(STARTER.words, (w) => sameWord(w.word));
    return starterWords.get(sameWord(word || '')) || [];
  }
  const fillButtons = () =>
    knownInStarter(form.values.word)
      .filter((w) => FILLED.some((x) => w[x] && !form.values[x]))
      .map(
        (w) =>
          `<button type="button" data-fill="${esc(w.id)}">${icon('new')} ${tr('fillIn')}: ${esc(w.russian)}</button>`,
      )
      .join(' ');
  function fillForm(id) {
    const w = STARTER.words.find((x) => x.id === id);
    for (const x of FILLED) if (w[x] && !form.values[x]) form.values[x] = w[x];
    redraw('#wordform .pri');
  }
  async function saveWord() {
    const { id, course, values: v } = form,
      w = cleanWord({ ...v, alsoAccept: (v.alsoAccept || '').split(',') });
    if (w.problem) return toast(tr('problems')[w.problem]);
    const topic = v.set === '+' ? tidy(v.newSet, 60) : v.set || '';
    if (id) {
      const saved = await changeCourse(course, (k) => {
        const old = k.words.find((x) => x.id === inner(id));
        if (v.set === '+' && topic) {
          old.set = freeId(slug(topic, 'topic'), new Set(k.sets.map((s) => s.id)));
          k.sets.push({ id: old.set, name: topic, icon: '' });
        } else if (v.set !== '+') old.set = topic;
        delete old.alsoAccept;
        Object.assign(old, w);
      });
      if (!saved) return;
      act.up({ dataset: { parent: 'word/' + encodeURIComponent(id) } });
      return toast('✅ ' + tr('wordSaved'));
    }
    const result = addWords(plainCourse(courseOf(course)), [{ ...w, set: topic }], false);
    if (!result.added) return toast(tr('wordHere'));
    if (!(await keepCourse(result.course))) return;
    const made = result.course.words.at(-1);
    // the same form again, for the next word of the same topic
    form = { id: '', course, more: form.more, values: { set: made.set, level: w.level } };
    redraw('#wordform [name=word]');
    scrollTo(0, 0);
    toast('✅ ' + tr('wordAdded', w.word));
  }
  // Deletes cards, also of several courses at once
  async function removeWords(ids) {
    const byCourse = groupBy(
        ids.map((id) => BY.get(id)),
        (c) => c.course,
      ),
      groups = [...byCourse].map(([course, cards]) => {
        const gone = new Set(cards.map((c) => inner(c.id))),
          words = courseOf(course).words.filter((w) => gone.has(w.id));
        return { course, words, sets: courseOf(course).sets.filter((s) => words.some((w) => w.set === s.id)) };
      }),
      key = await bin('words', '', { groups });
    for (const g of groups)
      if (
        !(await changeCourse(g.course, (k) => (k.words = k.words.filter((w) => !g.words.some((x) => x.id === w.id)))))
      )
        return;
    chosen = null;
    build();
    if (exists(view)) redraw('#none');
    else act.up({ dataset: { parent: 'words' } });
    toast(tr('wordsRemoved', ids.length), key);
  }
  // What the word was before the learner changed it
  function askOriginal(id) {
    const c = BY.get(id),
      k = courseOf(c.course),
      old = k.base.words.find((w) => w.id === inner(id)),
      names = {
        word: 'fieldWord',
        russian: 'fieldRussian',
        example: 'fieldExample',
        exampleRu: 'fieldExampleRu',
        definition: 'fieldDefinition',
        pos: 'partOfSpeech',
        set: 'topic',
        level: 'level',
        ipa: 'fieldIpa',
        picture: 'fieldPicture',
        note: 'fieldNote',
        alsoAccept: 'fieldAccept',
      },
      show = (x, v) => {
        const topic = x === 'set' && [...k.sets, ...k.base.sets].find((s) => s.id === v);
        return esc(topic ? nameOf(topic) || nameOf(k) : x === 'pos' ? tr('pos')[v] || '–' : String(v ?? '') || '–');
      };
    $('sheetbox').innerHTML =
      `<h2 lang="en">${esc(old.word)}</h2><table class="cmpt"><tr><td></td><th scope="col">${tr('wasBefore')}</th><th scope="col">${tr('isNow')}</th></tr>${Object.entries(
        maskOf(c),
      )
        .map(
          ([x, v]) => `<tr><th scope="row">${tr(names[x])}</th><td>${show(x, old[x])}</td><td>${show(x, v)}</td></tr>`,
        )
        .join(
          '',
        )}</table><div class="row"><button class="pri" data-toold="${esc(id)}">${tr('restoreWord')}</button><button data-a="closeSound">${tr('close')}</button></div>`;
    $('sheetbox').showModal();
  }
  async function restoreWord(id) {
    const c = BY.get(id),
      old = courseOf(c.course).base.words.find((w) => w.id === inner(id));
    $('sheetbox').close();
    await changeCourse(c.course, (k) => (k.words = k.words.map((w) => (w.id === old.id ? { ...old } : w))));
    redraw('#none');
    toast('✅ ' + tr('isBack'));
  }
  async function courseToOriginal(id) {
    const k = courseOf(id),
      key = await bin('version', k.name, { record: recordOf(k) });
    if (!(await keepCourse(k.base))) return;
    build();
    redraw('#none');
    toast('✅ ' + tr('isBack'), key);
  }
  // Topics: the options for moving words, renaming, deleting
  const topicOptions = (course, except) =>
    [
      ...courseOf(course)
        .sets.filter((s) => s.id !== except)
        .map((s) => `<option value="${esc(s.id)}">${esc(nameOf(s) || nameOf(courseOf(course)))}</option>`),
      `<option value="+">+ ${tr('newTopic')}</option>`,
    ].join('');
  const whereTo = (course, except) =>
    `<label>${tr('topic')}<select id="movetopic">${topicOptions(course, except)}</select></label><label id="movenew" ${courseOf(course).sets.some((s) => s.id !== except) ? 'hidden' : ''}>${tr('topicName')}<input id="movename" maxlength="60"></label>`;
  // Moves words of one course. The version before goes to «recently deleted» for Undo.
  async function moveWords(course, words) {
    const to = $('movetopic').value,
      name = tidy($('movename').value, 60);
    if (to === '+' && !name) return $('movename').focus();
    const k = courseOf(course),
      key = await bin('version', k.name, { record: recordOf(k) });
    $('sheetbox').close();
    let target = to;
    const done = await changeCourse(course, (k) => {
      if (to === '+') {
        target = freeId(slug(name, 'topic'), new Set(k.sets.map((s) => s.id)));
        k.sets.push({ id: target, name, icon: '' });
      }
      for (const w of k.words) if (words.has(w.id)) w.set = target;
    });
    if (!done) return;
    chosen = null;
    if (exists(view)) redraw('#none');
    else go(`set/${course}/${target}`, true);
    toast('✅ ' + tr('moved', words.size), key);
  }
  function askMove() {
    if (!chosen.size) return toast(tr('chooseFirst'));
    const courses = [...new Set([...chosen].map((id) => BY.get(id).course))];
    if (courses.length > 1) return toast(tr('oneCourseMove'));
    $('sheetbox').innerHTML =
      `<h2>${tr('moveTitle', chosen.size)}</h2><form id="moveform" data-course="${esc(courses[0])}" class="stack">${whereTo(courses[0])}<div class="row"><button class="pri">${lab('move')}</button><button type="button" data-a="closeSound">${tr('cancel')}</button></div></form>`;
    $('sheetbox').showModal();
  }
  function editTopic(id) {
    const s = setOf(id);
    $('sheetbox').innerHTML =
      `<h2>${tr('editTopic')}</h2><form id="topicform" data-set="${esc(id)}" class="stack"><label>${tr('topicName')}<input id="topicname" maxlength="60" required value="${esc(topicName(s))}"></label><fieldset class="iconpick"><legend>${tr('topicIcon')}</legend>${['', ...Object.keys(TOPIC_ICONS)].map((x) => `<label><input type="radio" name="icon" value="${x}" aria-label="${x || 'folder'}" ${x === (TOPIC_ICONS[s.icon] ? s.icon : '') ? 'checked' : ''}>${badge(x || 'folder')}</label>`).join('')}</fieldset><div class="row"><button class="pri">${tr('save')}</button><button type="button" class="no" data-asktopic="${esc(id)}">${lab('deleteTopic')}</button><button type="button" data-a="closeSound">${tr('cancel')}</button></div></form>`;
    $('sheetbox').showModal();
  }
  async function saveTopic(id) {
    const name = tidy($('topicname').value, 60),
      sign = $('topicform').icon.value;
    if (!name) return;
    $('sheetbox').close();
    await changeCourse(setOf(id).course, (k) => {
      const s = k.sets.find((x) => x.id === inner(id));
      // the starter course has names in both languages, only the one on the screen changes
      s.name = typeof s.name === 'string' ? name : { ...s.name, [language]: name };
      s.icon = sign;
    });
    redraw('[data-settopic]');
  }
  function askDeleteTopic(id) {
    const s = setOf(id);
    $('sheetbox').innerHTML =
      `<h2>${tr('deleteTopicAsk', esc(topicName(s)))}</h2><p>${tr('deleteTopicText', inSet(id).length)}</p><form id="topicgone" data-set="${esc(id)}" class="stack"><label class="pickrow"><input type="radio" name="fate" value="move" checked><b>${tr('moveThem')}</b></label>${whereTo(s.course, inner(id))}<label class="pickrow"><input type="radio" name="fate" value="delete"><b>${tr('deleteThem')}</b></label><div class="row"><button class="no">${lab('deleteTopic')}</button><button type="button" data-a="closeSound">${tr('cancel')}</button></div></form>`;
  }

  // ---------- importing: first a file or pasted text, then a page that shows what will happen
  let aiWords = ''; // typed for the prompt
  let pending = null; // { kind: 'words', name, words, problems, repeats, to, update } or { kind: 'course', course, problems }
  // A table with ids was exported from here and changed, so it wins. Other lists only fill what is empty.
  const howToUpdate = (words) => (words.some((w) => w.id) ? true : 'fill');
  function readPasted(text, name = '') {
    const found = tableToWords(parseTable(text));
    if (!found.words.length && !found.problems.length) return toast(tr('nothingFound'));
    pending = { kind: 'words', name, update: howToUpdate(found.words), ...found };
    redraw('#none');
    scrollTo(0, 0);
  }
  async function readFile(file) {
    const name = file.name.replace(/\.\w+$/, '').replace(/ course$/, '');
    try {
      const buffer = await file.arrayBuffer(),
        b = new Uint8Array(buffer.slice(0, 2));
      if (b[0] === 0x50 && b[1] === 0x4b) {
        const found = tableToWords(await readXlsx(buffer));
        if (!found.words.length && !found.problems.length) return toast(tr('nothingFound'));
        pending = { kind: 'words', name, update: howToUpdate(found.words), ...found };
      } else {
        const s = decodeText(buffer);
        if (/^\s*[{[]/.test(s)) {
          const d = JSON.parse(s);
          if (isBackup(d)) return offerRestore(d, file);
          if (d?.app !== 'english-words' || d.kind !== 'course') throw new Error('not a course');
          if (d.format > COURSE_FORMAT) return toast(tr('newerFile'));
          const { course, problems } = cleanCourse(d.course);
          if (course.language !== 'en') return toast(tr('onlyEnglish'));
          pending = { kind: 'course', course, problems };
        } else return readPasted(s, name);
      }
      redraw('#none');
      scrollTo(0, 0);
    } catch {
      toast(tr('notCourse'));
    }
  }
  function offerRestore(d, file) {
    go('progress');
    askRestore(d, file);
  }
  const sameElsewhere = (words, id) =>
    countShared(
      words,
      WORDS.filter((c) => c.course !== id),
    );
  function importPage(id) {
    const back = backLink(
      courseOf(id) ? 'course/' + encodeURIComponent(id) : 'courses',
      tr(courseOf(id) ? 'back' : 'manageCourses'),
    );
    if (!pending) {
      $('pg').innerHTML =
        `<section>${back}<h2>${tr('importWords')}${courseOf(id) ? `: ${esc(nameOf(courseOf(id)))}` : ''}</h2><p class="mut">${tr('importNeeds')}</p><div class="row" style="margin-top:14px"><button class="pri" data-a="pickFile">${lab('chooseFile')}</button></div><p class="mut small" style="margin-top:8px">${tr('fileKinds')}</p><input id="coursefile" type="file" accept=".json,.csv,.tsv,.txt,.md,.xlsx,application/json,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></section>
  <section><h2>${tr('withAi')}</h2><p class="mut">${tr('withAiText')}</p><form id="askai" class="stack" style="margin-top:12px"><label>${tr('aiWordsLabel')}<textarea id="aiwords" rows="4" lang="en" spellcheck="false" autocapitalize="off" placeholder="deadline&#10;to give up&#10;reliable">${esc(aiWords)}</textarea></label><label>${tr('aiLevel')}<select id="ailevel">${['A1', 'A2', 'B1', 'B2'].map((l) => `<option ${l === aiLevel() ? 'selected' : ''}>${l}</option>`).join('')}</select></label><div class="row"><button>${lab('copyPrompt')}</button></div></form><ol class="small mut" style="margin-top:12px">${tr(
    'aiSteps',
  )
    .map((x) => `<li>${x}</li>`)
    .join('')}</ol></section>
  <section><h2>${tr('orPaste')}</h2><p class="mut">${tr('pasteText')}</p><form id="paste" class="stack" style="margin-top:12px"><textarea id="pasted" rows="7" spellcheck="false" aria-label="${tr('orPaste')}" placeholder="deadline – крайний срок&#10;to give up – сдаваться"></textarea><div class="row"><button>${tr('checkList')}</button></div></form></section>`;
      return;
    }
    const { problems } = pending,
      bad = problems.length
        ? `<details class="note small" style="margin-top:12px"><summary>${icon('hard')} ${tr('badLines', problems.length)}</summary>${problems
            .slice(0, 30)
            .map(
              (x) =>
                `<p>${x.line ? tr('line', x.line) + ': ' : ''}${x.word ? `<b>${esc(x.word)}</b> – ` : ''}${tr('problems')[x.problem]}</p>`,
            )
            .join('')}</details>`
        : '',
      sample = (words) =>
        `<p class="tip" style="margin-top:14px">${icon('tap')} ${tr('tapToFix')}</p><div class="previews">${words
          .slice(0, pending.shown || 20)
          .map((w, i) => {
            const empty = emptyFields(w).length;
            return `<button class="preview" data-fix="${i}"><span class="pv" aria-hidden="true">${esc(w.picture || '')}</span><span><b lang="en">${esc(w.word)}</b> <span class="mut small">${ipaPos(w)}</span><br>${esc(w.russian)}${w.definition ? `<br><span class="small" lang="en">${esc(w.definition)}</span>` : ''}${w.example ? `<br><span class="small" lang="en">${cz(w, 1)}</span>` : ''}${w.exampleRu ? `<br><span class="mut small">${esc(w.exampleRu)}</span>` : ''}${w.note ? `<br><span class="mut small">${icon('speech')} ${esc(w.note)}</span>` : ''}<br><span class="small mut">${[w.level, pending.kind === 'words' && w.set, empty && tr('emptyCount', empty)].filter(Boolean).map(esc).join(' · ')}</span></span></button>`;
          })
          .join(
            '',
          )}</div>${words.length > (pending.shown || 20) ? `<p><button data-a="morePreviews">${tr('showMore')} (${words.length - (pending.shown || 20)})</button></p>` : ''}`,
      line = (sign, n, text) => (n ? `<li>${icon(sign)} ${text}</li>` : '');
    if (pending.kind === 'course') {
      const { course } = pending,
        old = courseOf(course.id),
        same = sameElsewhere(course.words, course.id),
        fresh = old ? course.words.filter((w) => !old.words.some((x) => x.id === w.id)).length : 0;
      $('pg').innerHTML =
        `<section>${back}<h2>${esc(nameOf(course))}</h2><ul class="facts">${line('book', 1, `${tr('cards', course.words.length)}, ${tr('topicsCount', course.sets.length)}`)}${old ? line('help', 1, tr('courseHere')) + line('new', fresh, tr('addedWords', fresh)) : ''}${line('link', same, tr('linkedWords', same))}</ul>${bad}${sample(course.words)}<div class="row" style="margin-top:16px">${old ? `<button class="pri" data-a="updateCourse">${tr('updateCourse')}</button><button data-a="importCopy">${tr('importCopy')}</button>` : `<button class="pri" data-a="importCourse">${tr('importCourse')}</button>`}<button class="quiet" data-a="stopImport">${tr('cancel')}</button></div></section>`;
      return;
    }
    const { words, repeats, update } = pending,
      to = courseOf(pending.to ?? id) ? (pending.to ?? id) : '',
      target = to ? courseOf(to) : emptyCourse(''),
      { added, updated, same } = addWords(plainCourse(target), words, update),
      shared = sameElsewhere(words, to),
      known = fillFrom(structuredClone(words), STARTER.words);
    $('pg').innerHTML =
      `<section>${back}<h2>${tr('checkImport')}</h2><ul class="facts">${line('new', 1, tr('addedWords', added))}${line('edit', updated, tr('updatedWords', updated))}${line('check', same, tr('sameWords', same))}${line('again', repeats, tr('repeatedWords', repeats))}${line('link', shared, tr('linkedWords', shared))}</ul>${bad}${known ? `<p style="margin-top:12px"><button data-a="fillPending">${icon('new')} ${tr('fillKnown', known)}</button></p>` : ''}${sample(words)}</section>
  <section><h2>${tr('whereTo')}</h2><form id="doimport" class="stack">${
    COURSES.length
      ? `<label>${tr('course')}<select id="target"><option value="">+ ${tr('newCourse')}</option>${COURSES.map(
          (k) => `<option value="${esc(k.id)}" ${k.id === to ? 'selected' : ''}>${esc(nameOf(k))}</option>`,
        ).join('')}</select></label>`
      : ''
  }${
    to
      ? `<fieldset class="stack"><legend>${tr('ifHere')}</legend>${[
          ['fill', 'updateFill'],
          ['true', 'updateReplace'],
          ['false', 'updateNothing'],
        ]
          .map(
            ([v, text]) =>
              `<label class="pickrow"><input type="radio" name="update" value="${v}" ${String(update) === v ? 'checked' : ''}><b>${tr(text)}</b></label>`,
          )
          .join('')}</fieldset>`
      : `<label>${tr('courseName')}<input id="coursename" maxlength="60" required value="${esc(pending.name || tr('myCourse'))}"></label>`
  }<div class="row"><button class="pri" ${words.length ? '' : 'disabled'}>${tr('importNow')}</button><button type="button" class="quiet" data-a="stopImport">${tr('cancel')}</button></div></form></section>`;
  }
  // One imported word in a window, before it is saved
  const pendingWords = () => (pending.kind === 'course' ? pending.course.words : pending.words);
  function fixWord(i) {
    const w = pendingWords()[i],
      f = fields({ ...w, alsoAccept: (w.alsoAccept || []).join(', ') }),
      topic = pending.kind === 'words' ? f.input('set', tr('topic'), 'maxlength="60"') : '';
    $('sheetbox').innerHTML =
      `<form id="fixform" data-n="${i}" class="stack">${f.all({ topic, open: false })}<div class="row"><button class="pri">${tr('save')}</button><button type="button" data-leaveout="${i}">${tr('leaveOut')}</button><button type="button" class="quiet" data-a="closeSound">${tr('cancel')}</button></div></form>`;
    $('sheetbox').showModal();
    $('sheetbox').scrollTop = 0;
  }
  function saveFixed(form) {
    const v = Object.fromEntries(new FormData(form)),
      words = pendingWords(),
      i = +form.dataset.n,
      w = cleanWord({ ...v, alsoAccept: v.alsoAccept.split(',') });
    if (w.problem) return toast(tr('problems')[w.problem]);
    const old = words[i];
    words[i] = { ...w, ...(old.id && { id: old.id }), set: v.set === undefined ? old.set : tidy(v.set, 60) };
    $('sheetbox').close();
    redraw(`[data-fix="${i}"]`);
  }
  function leaveOut(i) {
    pendingWords().splice(i, 1);
    if (pending.kind === 'course') complete(pending.course);
    $('sheetbox').close();
    redraw('#none');
  }
  // After importing: the course is ticked, so its words come in the next lessons
  // The version before the import goes to «recently deleted», so a wrong file can be taken back.
  async function finishImport(course, isNew, base, exported) {
    const old = courseOf(course.id),
      key = old && (await bin('version', old.name, { record: recordOf(old) }));
    if (!(await keepCourse(course, { ...(base && { base }), exported }))) return;
    pending = null;
    if (isNew) setGoal(course.id, { on: true });
    go('course/' + encodeURIComponent(course.id), true);
    toast('✅ ' + tr(isNew ? 'importedNew' : 'imported'), key);
  }
  function doImport() {
    const to = $('target')?.value || '',
      old = to && courseOf(to),
      base = old ? plainCourse(old) : emptyCourse($('coursename').value.trim() || tr('myCourse')),
      { course } = addWords(base, pending.words, pending.update);
    finishImport({ ...course, edited: Date.now() }, !old);
  }

  function goalSummary() {
    const n = waiting().length;
    return `${icon(n ? 'goal' : 'hard')} ${n ? tr('goalSum', n, opt.day ? Math.ceil(n / opt.day) : 0) : tr('taskNoMatch')}`;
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
  // The last technical errors, so that a learner can send them. js/app.js adds them at the end of the file.
  const problemsSeen = () => load('errors', null) || [];
  function settings() {
    $('pg').innerHTML =
      `<section><h2>${tr('yourName')}</h2><form id="nameform" class="row" style="flex-wrap:nowrap"><input id="name" maxlength="30" autocomplete="given-name" aria-label="${tr('yourName')}" value="${esc(opt.name || '')}"><button class="pri">${tr('save')}</button></form><p class="mut small" style="margin-top:8px">${tr('nameNote')}</p></section>
  <section><div class="lrows"><button class="lrow topic" data-go="goals">${badge('goal')}<span><b>${tr('goalsPage')}</b><span class="mut small">${goalsText()} · ${tr('perDayShort', opt.day)}</span></span></button><button class="lrow topic" data-go="courses">${badge('courses')}<span><b>${tr('manageCourses')}</b><span class="mut small">${tr('manageShort')}</span></span></button></div></section>
  <section><h2>${tr('appearance')}</h2>${colourPicker()}<div class="seg" style="margin-top:16px">${['auto', 'light', 'dark'].map((x) => choice('mode', x, `${icon({ auto: 'phone', light: 'sun', dark: 'moon' }[x])} ${tr('modes')[x]}`, (opt.mode || 'auto') === x)).join('')}</div></section>
  <section><h2>${tr('effects')}</h2><div class="stack">${['sounds', 'motion'].map((key) => `<button class="pickrow" role="checkbox" aria-checked="${opt[key] !== false}" data-a="${key}">${box(opt[key] !== false)}<span><b>${tr(key + 'On')}</b> <span class="mut small">${tr(key + 'Note')}</span></span></button>`).join('')}</div></section>
  <section id="soundcheck"><h2>${tr('soundCheck')}</h2><button data-say="Hello! Can you hear me?">${lab('listen')}</button><p style="margin:12px 0 0;font-weight:600">${tr('noSound')}</p><ul>${tr(
    'soundSteps',
  )
    .map((x) => `<li>${x}</li>`)
    .join('')}</ul></section>
  <section><h2>${tr('language')}</h2><div class="seg">${Object.entries(LANGUAGES)
    .map(([k, name]) => choice('lang', k, name, language === k))
    .join('')}</div></section>
  <section><h2>${tr('myData')}</h2><div class="lrows"><button class="lrow topic" data-go="trash">${badge('remove')}<span><b>${tr('trash')}</b><span class="mut small">${tr('trashShort')}</span></span></button><button class="lrow topic" data-a="askResetGroups">${badge('seedling')}<span><b>${tr('resetGroups')}</b><span class="mut small">${tr('resetGroupsShort')}</span></span></button><button class="lrow topic" data-a="askClearHistory">${badge('history')}<span><b>${tr('clearHistory')}</b><span class="mut small">${tr('clearHistoryShort')}</span></span></button>${EXAMPLE ? '' : `<button class="lrow topic" data-a="askExample">${badge('calendar')}<span><b>${tr('exampleTitle')}</b><span class="mut small">${tr('exampleShort')}</span></span></button>`}<button class="lrow topic" data-a="askStartOver">${badge('again')}<span><b>${tr('startOver')}</b><span class="mut small">${tr('startOverShort')}</span></span></button></div>${problemsSeen().length ? `<p class="note small" style="margin-top:14px">${tr('errorsText', problemsSeen().length)} <button class="quiet" data-a="copyErrors">${tr('copyErrors')}</button></p>` : ''}</section>`;
  }
  function help(id) {
    $('pg').innerHTML =
      `<section><h2>${tr('help')}</h2><p class="mut" style="margin-bottom:14px">${tr('helpText')}</p>${HELP[language].map(([group, list]) => `<h3 class="helpgroup">${group}</h3>${list.map(([key, title, html, to]) => `<details ${key === (id || 'day') ? 'open' : ''}><summary>${title}</summary><div>${html}${to ? `<button data-go="${to}">${tr('showMe')}${ARROW}</button>` : ''}</div></details>`).join('')}`).join('')}${CONTACT ? `<h3 class="helpgroup">${tr('writeAuthor')}</h3><p style="margin-bottom:12px">${tr('writeAuthorText')}</p>${telegram(feedbackText(tr('contact'), appVersion(), deviceName(navigator.userAgent)), 'writeTelegram', 'btn')}` : ''}</section>`;
    // go() scrolls to the top first
    if (id) requestAnimationFrame(() => $('pg').querySelector('details[open]')?.scrollIntoView());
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
    document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)));
    document.querySelectorAll('[data-label]').forEach((e) => {
      e.setAttribute('aria-label', tr(e.dataset.label));
      e.title = tr(e.dataset.label);
    });
  }

  // ---------- переходы: адрес после # хранит открытую страницу, поэтому работает кнопка «Назад» телефона
  const PAGE = {
    words,
    all: allPage,
    mine: minePage,
    set: setPage,
    cards: cardsPage,
    word: wordPage,
    sounds,
    diary: diaryPage,
    progress,
    report: reportPage,
    settings,
    goals: goalsPage,
    courses: coursesPage,
    course: coursePage,
    import: importPage,
    trash: trashPage,
    edit: formPage,
    add: formPage,
    help,
    verbs: verbsPage,
    print: printPage,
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
    if (page === 'set') return !!setOf(id) || (!!levelIn(id) && inSet(id).length > 0);
    if (page === 'cards') return ['all', 'mine'].includes(id) || !!setOf(id) || (!!levelIn(id) && inSet(id).length > 0);
    if (page === 'word' || page === 'edit') return BY.has(id);
    if (page === 'course') return !!courseOf(id);
    if (page === 'import') return !id || !!courseOf(id);
    if (page === 'print') return !!printing?.ids.some((x) => BY.has(x));
    if (page === 'verbs') return ['', 'practice', 'ed'].includes(id);
    if (page === 'help') return !id || HELP[language].some(([, list]) => list.some(([key]) => key === id));
    if (page === 'sounds') return ['', 'alphabet', 'chart', 'practice'].includes(id) || !!soundPage(id);
    return page === 'today' || page in PAGE;
  }
  // sw.js has loaded a new version. The button waits while something could be lost: a lesson or a form.
  let updateReady = false;
  function offerUpdate() {
    const busy =
      document.body.classList.contains('inlesson') ||
      ['edit', 'add', 'import'].includes(parse(view).page) ||
      drill ||
      test;
    $('update').hidden = !updateReady || !ready || !!busy;
    if (updateReady)
      $('update').innerHTML =
        `<span>${tr('updateReady')}</span><button data-a="update">${tr('update')}</button><button data-a="updateLater" aria-label="${tr('close')}">${icon('close')}</button>`;
  }
  const show = drawn(() => {
    const { page, id } = parse(view),
      tab = ['all', 'set', 'cards', 'word', 'edit', 'add', 'verbs', 'print'].includes(page)
        ? 'words'
        : ['report', 'mine'].includes(page)
          ? 'progress'
          : ['goals', 'courses', 'course', 'import', 'trash'].includes(page)
            ? 'settings'
            : page;
    document
      .querySelectorAll('nav button,#helpb,#setb')
      .forEach((b) =>
        b.dataset.go === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
      );
    $('example').hidden = !EXAMPLE;
    if (EXAMPLE)
      $('example').innerHTML =
        `<span>${tr('exampleNow')}</span><button data-a="closeExample">${tr('exampleClose')}</button>`;
    $('stage').hidden = page !== 'today';
    $('pg').hidden = page === 'today';
    if (page !== 'today') clearTimeout(speedTimer);
    if (view !== 'verbs/practice') test = null;
    if (page !== 'import') pending = null;
    if (page !== 'courses') ticked = null;
    if (page !== 'edit' && page !== 'add') form = null;
    if (page !== 'set' && page !== 'all') chosen = null;
    bar();
    page === 'today' ? today() : PAGE[page](id);
    wide();
  });
  function go(route, replace) {
    if (!exists(route)) route = 'words';
    scrolls.set(view, scrollY);
    const n = history.state?.n || 0;
    if (route !== view) history[replace ? 'replaceState' : 'pushState']({ n: replace ? n : n + 1 }, '', '#' + route);
    if (route !== view) chosen = null;
    if (['set', 'mine'].includes(parse(route).page)) shownRows = 60;
    view = route;
    show();
    scrollTo(0, 0);
  }
  addEventListener('popstate', () => {
    if ($('sheetbox').open) $('sheetbox').close();
    if (!ready) return;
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
    if (!ready) opt = load('opt', {});
    opt.lang = value;
    drill = null;
    put('opt', opt);
    applyLanguage();
    if (!ready) return;
    show();
  }
  function setPerDay(n) {
    opt.day = Math.min(200, Math.max(0, Math.round(n) || 0));
    markHint('plan', T());
    if ($('perday')) {
      $('perday').value = opt.day;
      $('perdaynote').innerHTML = tr('planText', opt.day);
      $('goalsum').innerHTML = goalSummary();
    }
  }
  function toggleEffect(key, b) {
    opt[key] = opt[key] === false;
    put('opt', opt);
    b.setAttribute('aria-checked', opt[key]);
    b.firstElementChild.outerHTML = box(opt[key]);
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
      keep();
      saveSteps(lesson.item.id, { k: 1 });
      lesson.again = lesson.again.filter((id) => id !== lesson.item.id);
      nextQuestion();
    },
    // A known word gives its place in the lesson to another one
    knew() {
      keep();
      remember(lesson.item.id, 4, { known: true });
      replaceWord();
    },
    checkNote() {
      put('opt', Object.assign(opt, { checkNote: !checkNote() }));
      today();
    },
    // Neither learned nor known: it only moves to the end of the new words
    skipWord() {
      keep();
      const { id } = lesson ? lesson.item : q[0];
      setBegun(id, { k: 0, z: Date.now() });
      if (lesson) replaceWord();
      else nextCheck(id);
      hintOnce('skipWord');
    },
    unskip(b) {
      setBegun(b.dataset.id, null);
      redraw('#none');
      toast(tr('unskipped'));
    },
    nextQuestion,
    cantListen() {
      muted = true;
      hush();
      for (const it of q) if (it.k === 'listen') it.k = 'type';
      today();
      toast(tr('readingNow'));
    },
    erase() {
      if (lesson.item.used.length) takeOut(lesson.item.used.length - 1);
      today();
    },
    no() {
      keep();
      nextCheck(q[0].id);
    },
    yes() {
      keep();
      const id = q.shift().id;
      remember(id, 4, { known: true });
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
    // Back to the question before, as if it was never answered
    undo() {
      clearTimeout(lessonTimer);
      clearTimeout(speedTimer);
      if (!lesson && !speed && shown && q[0]?.k !== 'flip') {
        shown = null; // the answer is on the screen, but not counted yet
        return today();
      }
      const u = undos.pop();
      if (!u) return;
      const x = JSON.parse(u.was);
      ({ q, done, recent, sess, begun, checked, lesson, taught, aside, speed = null } = x);
      ({ P, L } = u);
      taught.hard = x.hard;
      // without the last letter there is no answer yet
      if (lesson?.item?.k === 'build' && lesson.item.used.length) takeOut(lesson.item.last);
      if (u.answer) forgetAnswer(u.answer);
      shown = null;
      Object.entries({ p: P, log: L, recent, begun, checked }).forEach(([k, v]) => put(k, v));
      hush();
      today();
      scrollTo(0, 0);
    },
    verbBack() {
      const u = test.before;
      test = { ...JSON.parse(u.was), before: null };
      ({ verbState, L } = test);
      delete test.verbState;
      delete test.L;
      put('verbs', verbState);
      put('log', L);
      if (u.answer) forgetAnswer(u.answer);
      hush();
      drawTest();
      scrollTo(0, 0);
    },
    drillBack() {
      const u = drill.before;
      drill = { ...JSON.parse(u), before: null };
      hush();
      drawDrill('.play, #heard');
    },
    nextVerb() {
      if (test.i >= test.items.length) startTest();
      else if (++test.i === test.items.length) celebrate();
      drawTest();
      scrollTo(0, 0);
    },
    noVerb() {
      answerVerb('–');
    },
    leaveTest() {
      go('verbs', true);
    },
    takePlan(b) {
      setPerDay(+b.dataset.n);
      today();
      toast('✅ ' + tr('perDayShort', opt.day));
    },
    learnKnown: (b) => learnKnown(b.dataset.id),
    knownSettings() {
      markHint('known');
      go('goals');
      $('knownset').scrollIntoView({ block: 'center' });
    },
    hide(b) {
      markHint(b.dataset.key, T());
      today();
    },
    async install() {
      installer?.prompt();
      const choice = await installer?.userChoice;
      installer = null;
      if (choice?.outcome === 'accepted') markHint('install');
      today();
    },
    home() {
      const saved = !lesson?.hard && lesson?.ids.some((id) => !P[id] && stepOf(id));
      build();
      go('today');
      if (saved) toast('💾 ' + tr('lessonSaved'));
    },
    newTask,
    dropTask() {
      put('task', (task = null));
      drawTask();
    },
    stopEditing() {
      const id = editing;
      editing = null;
      redraw(`[data-edit="${id}"]`);
    },
    moreEntries() {
      shownEntries += 30;
      redraw('#none');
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
    wide() {
      shownRows += 100;
      redraw('#none');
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
    fixing() {
      drill.fixing = !drill.fixing;
      drawDrill();
    },
    hideQuestion() {
      saveFix(drill.items[drill.i].key, { hide: 1 });
      toast('✅ ' + tr('fixHidden'));
      act.drillNext();
    },
    dropFixes() {
      fixes = {};
      put('fixes', fixes);
      redraw('#none');
      toast('✅ ' + tr('isBack'));
    },
    drillNext() {
      drill.fixing = false;
      drill.i++;
      drill.picked = null;
      const end = drill.i >= drill.items.length;
      if (end) {
        saveDrill(drill.items.length);
        celebrate();
      }
      drawDrill(end ? '.pri' : '.play, [data-pick]');
      scrollTo(0, 0);
      sayItem();
    },
    endDrill() {
      closeDrill();
      hush();
      act.up({ dataset: { parent: 'sounds' } });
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
      if (moving()) document.querySelector('.deck').classList.add('turned');
    },
    nextc() {
      deck.i = Math.min(deck.i + 1, deck.a.length - 1);
      deck.turn = false;
      cards();
      if (moving()) document.querySelector('.deck').classList.add('enter');
    },
    prev() {
      deck.i = Math.max(deck.i - 1, 0);
      deck.turn = false;
      cards();
      if (moving()) document.querySelector('.deck').classList.add('enter', 'left');
    },
    rev() {
      deck.rev = !deck.rev;
      deck.turn = false;
      cards();
    },
    sounds(b) {
      toggleEffect('sounds', b);
      cue('right');
    },
    motion(b) {
      toggleEffect('motion', b);
      applyLook();
      if (moving()) effects.confetti();
    },
    reportWords() {
      opt.reportWords = opt.reportWords === false;
      put('opt', opt);
      redraw('[data-a="reportWords"]');
    },
    backupCourses() {
      opt.backupCourses = !opt.backupCourses;
      put('opt', opt);
      redraw('[data-a="backupCourses"]');
    },
    reportDiary() {
      opt.reportDiary = !opt.reportDiary;
      put('opt', opt);
      redraw('[data-a="reportDiary"]');
    },
    toPdf: printList,
    print: () => window.print(),
    printExamples() {
      opt.printExamples = !opt.printExamples;
      put('opt', opt);
      redraw('[data-a="printExamples"]');
    },
    printBlank() {
      opt.printBlank = !opt.printBlank;
      put('opt', opt);
      redraw('[data-a="printBlank"]');
    },
    pickFile() {
      $('coursefile').click();
    },
    stopImport() {
      pending = null;
      redraw('[data-a="pickFile"]');
    },
    morePreviews() {
      pending.shown = (pending.shown || 20) + 100;
      redraw('#none');
    },
    fillPending() {
      const n = fillFrom(pending.words, STARTER.words);
      redraw('#none');
      toast('✅ ' + tr('filled', n));
    },
    importCourse() {
      const { course } = pending;
      const fresh = { ...course, name: freeName(nameOf(course)), edited: course.edited || Date.now() };
      finishImport(fresh, true, fresh, Date.now()); // there is a copy already: the file
    },
    importCopy() {
      finishImport(copyOf(pending.course), true);
    },
    updateCourse() {
      const { course } = pending,
        now = courseOf(course.id),
        started = (id) => P[`${course.id}/${id}`];
      if (now.starter) {
        // a changed starter course from another device: only the changes are taken
        const kept = now.words.filter((w) => started(w.id) && !course.words.some((x) => x.id === w.id));
        return finishImport({ ...course, words: [...course.words, ...kept] }, false);
      }
      const { base, mask } = newerBase(now, course, started);
      finishImport(applyMask(base, mask), false, base);
    },
    select() {
      chosen = chosen ? null : new Set();
      $('toast').hidden = true; // it would cover the bar
      redraw('[data-a="select"]');
    },
    markCourses() {
      ticked = ticked ? null : new Set();
      $('toast').hidden = true;
      redraw('[data-a="markCourses"]');
    },
    askDropMarked: () => askDrop([...ticked]),
    dropCourses,
    markAll() {
      const all = neighbors.every((id) => chosen.has(id));
      chosen = new Set(all ? [] : neighbors);
      redraw('[data-a="markAll"]');
    },
    askMove,
    killMarked() {
      if (chosen.size) removeWords([...chosen]);
      else toast(tr('chooseFirst'));
    },
    // «My answer was right»: the answer counts, and can be accepted from now on
    wasRight() {
      if (!lesson) {
        shown = { g: 3, t: '', a: shown.a, mine: true };
        return today();
      }
      const it = lesson.item,
        { a, was } = it.res;
      saveSteps(it.id, was);
      lesson.wrong[it.id]--;
      aside = aside.filter((id) => id !== it.id);
      lesson.missed = null;
      delete it.res;
      forgetAnswer();
      undos.pop(); // settle() remembers the same question again
      settle(true, { g: 3, a, stay: true, mine: true });
    },
    async acceptIt() {
      const it = lesson?.item || q[0],
        now = lesson ? it.res : shown,
        c = BY.get(it.id);
      now.accept = !now.accept;
      await changeCourse(c.course, (k) => {
        const w = k.words.find((x) => x.id === inner(c.id)),
          also = (w.alsoAccept || []).filter((x) => x !== now.a);
        w.alsoAccept = now.accept ? [...also, now.a] : also;
      });
      today();
      document.querySelector('[data-a="acceptIt"]')?.focus({ preventScroll: true });
    },
    update() {
      location.reload();
    },
    updateLater() {
      updateReady = false; // the new version comes by itself the next time the app is opened
      offerUpdate();
    },
    getStarter() {
      getStarter();
    },
    getCourse(b) {
      getStarter(b.dataset.id);
    },
    askResetGroups: (b) => askResetGroups(b.dataset.stage),
    resetGroups,
    askClearHistory,
    clearHistory,
    askExample,
    openExample,
    closeExample,
    askStartOver,
    startOver,
    async emptyTrash() {
      await database.fill('trash', []).catch(() => {});
      redraw('#none');
    },
    async copyErrors() {
      try {
        await navigator.clipboard.writeText(JSON.stringify(problemsSeen(), null, 1));
        put('errors', null);
        toast(tr('errorsCopied'));
      } catch {}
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
      if (EXAMPLE) return toast(tr('exampleNoFiles')); // a file with invented progress could replace the real one
      const started = (k) => Object.keys(P).filter((id) => id.startsWith(k.id + '/')).length,
        d = {
          app: 'english-words',
          kind: 'progress',
          format: BACKUP_FORMAT,
          at: Date.now(),
          user: Object.fromEntries(KEYS.map((k) => [k, get(k, null)])),
          answers: await database.all('answers').catch(() => []),
          uses: COURSES.map((k) => ({ id: k.id, name: k.name, words: started(k) })).filter((k) => k.words),
        },
        own = opt.backupCourses ? ownCourses() : [];
      if (own.length) d.own = own.map((k) => ({ ...recordOf(k), name: k.name }));
      const name = 'my-progress-' + new Date().toLocaleDateString('sv') + '.json';
      if (await saveFile(new File([JSON.stringify(d)], name, { type: 'application/json' }))) {
        put('backup', Date.now());
        for (const k of own) await keepCourse(plainCourse(k), { exported: Date.now() });
        if (!$('sheetbox').open) redraw('[data-a="backup"]');
        toast(tr('checkFile'));
      }
    },
    applyBackup() {
      applyBackup(chosenBackup);
      chosenBackup = null;
    },
    restore() {
      if (EXAMPLE) return toast(tr('exampleNoFiles'));
      $('file').click();
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if ((canSkip() || canHurry()) && view === 'today' && e.target.closest('#st') && !b?.dataset.say && !b?.dataset.a)
      return speed ? nextSpeed() : nextQuestion();
    const letter = e.target.closest('[data-out]');
    if (letter) {
      takeOut(+letter.dataset.out);
      return today();
    }
    if (!b) {
      // a tap on the card itself turns it over
      const card = e.target.closest('[data-tap]');
      if (card && !e.target.closest('a,input,textarea') && !String(getSelection())) act[card.dataset.tap]();
      return;
    }
    if (!ready && !['reload', 'lang'].includes(b.dataset.a)) return;
    const d = b.dataset;
    // A fast tap on the last word must not press the button that has just appeared at the bottom
    if ('all' in d && Date.now() - barSince < 500) return;
    if (d.turn) {
      speak(d.say, d.turn === 'slow' ? 0.55 : 0.95);
      turnPlayer(b);
      if (d.turn === 'slow') hintOnce('slow');
    } else if (d.say) speak(d.say, slow && view.startsWith('sounds') ? 0.55 : 0.95);
    else if (d.lesson) lessonWay(d.lesson);
    else if (d.do) begin(d.do, 'all' in d ? '' : undefined);
    else if (d.day)
      toast(
        tr(
          'dayInfo',
          say(+d.day, { weekday: 'long', day: 'numeric', month: 'long' }),
          L[d.day]?.n || 0,
          L[d.day]?.r || 0,
        ),
      );
    else if (d.plant) {
      mineStage = mineStage === d.plant ? '' : d.plant;
      shownRows = 60;
      decks.delete('mine');
      redraw(`[data-plant="${d.plant}"]`);
    } else if (d.period) {
      period = d.period;
      const y = scrollY;
      progress();
      scrollTo(0, y);
    } else if (d.choose) (speed ? speedAnswer : choose)(d.choose);
    else if (d.speed !== undefined) startSpeed(!!d.speed);
    else if (d.tile) putLetter(+d.tile);
    else if (d.pick) pick(+d.pick);
    else if (d.form) answerVerb(d.form);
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
    } else if (d.go) {
      // The menu leads from the results to Today itself
      if (d.go === 'today' && mode === 'study' && !q.length && !lesson && !speed) build();
      go(d.go);
    } else if (d.g) grade(+d.g);
    else if (d.replace) go(d.replace, true);
    else if (d.reveal) {
      const text = document.createElement('span');
      text.textContent = BY.get(d.reveal).russian;
      b.replaceWith(text);
    } else if (d.recall) {
      const c = BY.get(d.recall);
      speak(spoken(c));
      b.outerHTML = sayWord(c);
    } else if (d.edit) {
      editing = +d.edit;
      redraw('#changed');
    } else if (d.remove) removeEntry(+d.remove);
    else if (d.untrash) {
      $('toast').hidden = true;
      (async () => {
        for (const key of d.untrash.split(',')) await restoreItem(+key);
      })();
    } else if (d.forever)
      database
        .remove('trash', +d.forever)
        .catch(() => {})
        .then(() => redraw('#none'));
    else if (d.fix) fixWord(+d.fix);
    else if (d.right) fixRight(d.right);
    else if (d.unfold) {
      openNotes.add(+d.unfold);
      b.previousElementSibling.classList.remove('clip');
      b.remove();
    } else if (d.leaveout) leaveOut(+d.leaveout);
    else if (d.csv) exportCsv(d.csv);
    else if (d.fillcourse) fillCourse(d.fillcourse);
    else if (d.askai) askAiToFill(d.askai);
    else if (d.mark) {
      const on = !chosen.delete(d.mark);
      if (on) chosen.add(d.mark);
      b.setAttribute('aria-checked', on);
      b.firstElementChild.outerHTML = box(on);
      $('chosen').textContent = tr('chosen', chosen.size);
    } else if (d.kill) removeWords([d.kill]);
    else if (d.original) askOriginal(d.original);
    else if (d.toold) restoreWord(d.toold);
    else if (d.toorigin) courseToOriginal(d.toorigin);
    else if (d.fill) fillForm(d.fill);
    else if (d.settopic) editTopic(d.settopic);
    else if (d.asktopic) askDeleteTopic(d.asktopic);
    else if (d.reset) resetWords([d.reset], BY.get(d.reset).word);
    else if (d.forget)
      resetWords(
        Object.keys(P).filter((id) => id.startsWith(d.forget + '/')),
        namedBefore(d.forget),
      );
    else if (d.quick !== undefined) quick(d.quick);
    else if (d.level) {
      toggleLevel(d.course, d.level);
      redraw(`[data-level="${CSS.escape(d.level)}"][data-course="${CSS.escape(d.course)}"]`);
    } else if (d.topic !== undefined) {
      toggleTopic(d.course, d.topic);
      redraw(`[data-topic="${CSS.escape(d.topic)}"][data-course="${CSS.escape(d.course)}"]`);
    } else if (d.oncourse) {
      toggleCourse(d.oncourse);
      redraw(`[data-oncourse="${CSS.escape(d.oncourse)}"]`);
    } else if (d.look) {
      opt.look = d.look;
      put('opt', opt);
      if (view === 'words') redraw(`[data-look="${CSS.escape(d.look)}"]`);
      else go('words');
    } else if (d.review !== undefined) {
      $('sheetbox').close();
      begin('rev', d.review);
    } else if (d.export) exportCourse(d.export);
    else if (d.drop) askDrop([d.drop]);
    else if (d.course1) {
      if (!ticked.delete(d.course1)) ticked.add(d.course1);
      redraw(`[data-course1="${CSS.escape(d.course1)}"]`);
    } else if (d.apart || d.together) {
      const id = d.apart || d.together;
      // both cards keep the progress they had together
      if (d.apart)
        apart = [
          ...apart,
          ...linked(id)
            .filter((x) => x !== id)
            .map((x) => pairKey(x, id)),
        ];
      else apart = apart.filter((x) => !x.split('|').includes(id));
      P = structuredClone(P);
      put('apart', apart);
      setUp();
      put('p', P);
      redraw('#none');
    } else if (d.week) {
      opt.weekGoals = { ...opt.weekGoals, [wk(T())]: +d.week };
      put('opt', opt);
      redraw(`[data-week="${d.week}"]`);
    } else if (d.size) {
      opt.size = +d.size;
      put('opt', opt);
      redraw(`[data-size="${d.size}"]`);
    } else if (d.a) act[d.a](b);
  });
  document.addEventListener(
    'toggle',
    (e) => {
      if (form && e.target.dataset?.more !== undefined) form.more = e.target.open;
      const k = e.target.dataset?.topics;
      if (k) openTopics[e.target.open ? 'add' : 'delete'](k);
    },
    true,
  );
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
    } else if (e.target.id === 'vtry') {
      if (hasLetters($('vans').value)) answerVerb($('vans').value.trim());
    } else if (e.target.id === 'dict') checkHeard($('heard').value);
    else if (e.target.id === 'own') own();
    else if (e.target.id === 'change') changeEntry();
    else if (e.target.id === 'paste') readPasted($('pasted').value);
    else if (e.target.id === 'doimport') doImport();
    else if (e.target.id === 'wordform') saveWord();
    else if (e.target.id === 'fixform') saveFixed(e.target);
    else if (e.target.id === 'askai') {
      if (hasLetters(aiWords)) copyPrompt(aiPrompt(aiWords, aiLevel()));
      else $('aiwords').focus();
    } else if (e.target.id === 'moveform') moveWords(e.target.dataset.course, new Set([...chosen].map(inner)));
    else if (e.target.id === 'topicform') saveTopic(e.target.dataset.set);
    else if (e.target.id === 'topicgone') {
      const id = e.target.dataset.set,
        cards = inSet(id);
      if (e.target.fate.value === 'move') moveWords(setOf(id).course, new Set(cards.map((c) => inner(c.id))));
      else {
        $('sheetbox').close();
        removeWords(cards.map((c) => c.id));
      }
    } else if (e.target.id === 'newcourse')
      finishImport(emptyCourse($('coursename').value.trim() || tr('myCourse')), true);
    else if (e.target.id === 'rename') {
      const k = courseOf(e.target.dataset.course),
        name = $('coursename').value.trim();
      if (name) finishImport({ ...plainCourse(k), name: freeName(name, k.id), edited: Date.now() }, false);
    } else if (e.target.id === 'meet') {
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
    if (e.target.id === 'txt') save('draft', e.target.value);
    if (e.target.id === 'aiwords') aiWords = e.target.value;
    if (e.target.form?.id === 'wordform' && e.target.name) {
      form.values[e.target.name] = e.target.value;
      if (e.target.name === 'word') $('fill').innerHTML = fillButtons();
    }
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
      if (t.id === 'f-course') {
        Object.assign(filters, { set: '', level: '' });
        shownRows = 60;
        decks.delete('all');
        return redraw('#f-course');
      }
      shownRows = 60;
      decks.delete('all');
      list();
    } else if (t.name === 'group') {
      countGroups();
    } else if (t.id === 'minesort') {
      mineSort = t.value;
      shownRows = 60;
      decks.delete('mine');
      redraw('#minesort');
    } else if (t.id === 'jump') {
      $('r-' + t.value)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      t.value = '';
    } else if (t.id === 'taskkind') {
      opt.taskKind = t.value;
      newTask();
      $('taskkind').focus({ preventScroll: true });
    } else if (t.id === 'perday') {
      setPerDay(+t.value);
    } else if (t.id === 'formcourse') {
      form.course = t.value;
      delete form.values.set;
      redraw('#formcourse');
    } else if (t.name === 'set' && form) {
      form.values.set = t.value;
      redraw(t.value === '+' ? '[name=newSet]' : '[name=set]');
    } else if (t.id === 'ailevel') {
      opt.aiLevel = t.value;
      put('opt', opt);
    } else if (t.name === 'update') {
      pending.update = { fill: 'fill', true: true, false: false }[t.value];
      redraw(`[name=update][value="${t.value}"]`);
    } else if (t.id === 'movetopic') {
      $('movenew').hidden = t.value !== '+';
    } else if (t.id === 'target') {
      pending.to = t.value;
      redraw('#target');
    } else if (t.id === 'coursefile') {
      const f = t.files[0];
      if (f) readFile(f);
      t.value = '';
    } else if (t.id === 'file') {
      const f = t.files[0];
      if (!f) return;
      t.value = ''; // so the same file can be chosen again
      try {
        const d = await readBackup(f);
        if (d.kind === 'course') {
          go('import');
          readFile(f);
        } else askRestore(d, f);
      } catch (e) {
        toast(tr(e.message === 'newer' ? 'newerFile' : 'badFile'));
      }
    }
  });
  let opened = T();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ready && opened !== T()) {
      opened = T();
      build();
      show();
    }
  });
  navigator.storage?.persist?.().catch(() => {});

  // ---------- запуск
  async function start() {
    opt = load('opt', {});
    // A new learner begins in Russian, the language of the translations. Those who came when it was English keep it.
    if (!opt.lang) {
      opt.lang = Object.keys(opt).length || Object.keys(load('p', {})).length ? 'en' : 'ru';
      put('opt', opt);
    }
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
      SOUNDS = content.sounds;
      SYNONYMS = content.synonyms;
      VERBS = content.verbs;
      STARTER = {
        id: MAIN,
        name: MAIN_NAME,
        language: 'en',
        levels: content.levels,
        sets: content.sets,
        words: content.words,
        order: content.order,
      };
      RESERVE = new Map(placed(STARTER).words.map((c) => [c.id, c]));
      READY = new Map([STARTER, ...content.courses].map((k) => [k.id, { language: 'en', ...k }]));
      for (const { id, order = [] } of READY.values()) order.forEach((x, i) => RANK.set(id + '/' + x, i));
    } catch {
      clearTimeout(slowly);
      $('st').innerHTML =
        `<div class="card"><p class="ru">${tr('notLoaded')}</p><p>${tr('notLoadedText')}</p><div class="end"><button class="pri" data-a="reload">${tr('tryAgain')}</button></div></div>`;
      return;
    }
    // A private window or a full device can refuse; the starter course still works
    let records = [];
    try {
      records = await database.all('courses');
      for (const x of await database.all('trash'))
        if (Date.now() - x.at > KEEP_DAYS * 864e5) await database.remove('trash', x.key);
    } catch {}
    // The mask of a ready-made course is on the device, its words are in content.json, so new ones simply appear.
    // known: the words that were there last time
    const seenBefore = records.some((x) => x.id === MAIN),
      arrived = [];
    const builtIn = [...READY.keys()].map((id) => {
      const fresh = newRecord(id),
        old = records.find((x) => x.id === id);
      if (!old && seenBefore) arrived.push({ id });
      if (old && !old.dropped) {
        const n = fresh.known.filter((x) => !old.known.includes(x)).length;
        if (n) arrived.push({ id, n });
      }
      const record = old ? { ...old, known: old.dropped ? old.known : fresh.known } : fresh;
      if (!old || arrived.some((x) => x.id === id)) database.put('courses', record).catch(() => {});
      return record;
    });
    COURSES = [...builtIn.filter((x) => !x.dropped), ...records.filter((x) => !READY.has(x.id) && x.base)].map(unpack);
    clearTimeout(slowly);
    read();
    setUp();
    rememberNames();
    await findHardLessons();
    if (EXAMPLE && !Object.keys(miles).length) {
      reach();
      news = []; // so many messages at once would be too much
    }
    ready = true;
    // The formats of dates for the Progress page take the most time, so they are made while nothing happens
    setTimeout(() => (calendar(15), historyBars(period, 12)), 1500);
    for (const { id, n } of arrived)
      if (!n) toast('✨ ' + tr('courseArrived', nameOf(READY.get(id))));
      else if (isOn(id)) toast('✨ ' + tr('newInCourse', n, nameOf(READY.get(id))));
    if (learn().length) navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clean this data away
    build();
    history.scrollRestoration = 'manual';
    const route = location.hash.slice(1) || 'today';
    view = exists(route) ? route : 'today';
    history.replaceState({ n: 0 }, '', location.hash);
    show();
  }
  // One time only: marks the words that had many mistakes in their lesson before the app began to save that
  async function findHardLessons() {
    if (opt.lessonsRead) return;
    try {
      const answers = await database.all('answers');
      for (const id of hardLessons(Object.entries(P), answers, linked)) P[id].h = 1;
      put('p', P);
      opt.lessonsRead = 1;
      put('opt', opt);
    } catch {}
  }
  function keepError(e) {
    const x = e.error || e.reason || e,
      list = [
        ...problemsSeen(),
        { at: new Date().toISOString(), page: view, text: String(x?.stack || x?.message || x).slice(0, 500) },
      ];
    save('errors', list.slice(-10));
  }
  addEventListener('error', keepError);
  addEventListener('unhandledrejection', keepError);
  // The app works without the internet: sw.js. On localhost it is off, because there files change all the time.
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
    let asked = Date.now();
    const old = !!navigator.serviceWorker.controller; // the first visit has nothing to update
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!old) return;
      updateReady = true;
      offerUpdate();
    });
    navigator.serviceWorker
      .register('sw.js', { updateViaCache: 'none' })
      .then((worker) =>
        // phones keep an app open for days, so look for a new version when it comes back to the screen
        document.addEventListener('visibilitychange', () => {
          if (document.hidden || Date.now() - asked < 6e5) return;
          asked = Date.now();
          worker.update().catch(() => {});
        }),
      )
      .catch(() => {});
  }
  start();
}
