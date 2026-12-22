// The app itself: screens, sessions and buttons. Content comes from content.json (see README).
{
  let SETS = [],
    WORDS = [],
    SOUNDS = [],
    SYNONYMS = [],
    BY = new Map(),
    PREVIOUS = new Map(); // card id -> the earlier card with the same spelling

  const POS = {
    n: 'сущ.',
    v: 'глагол',
    adj: 'прил.',
    adv: 'наречие',
    conj: 'союз',
    prep: 'предлог',
    pron: 'мест.',
    phr: 'фраз. глагол',
  };
  const $ = (i) => document.getElementById(i),
    esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const get = load,
    put = (k, v) => {
      if (!save(k, v)) toast('Браузер не сохраняет данные. Сделайте копию в разделе «Прогресс».');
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
  }
  const mixd = (w) => {
    let h = 7;
    for (const k of w) h = (h * 31 + k.charCodeAt(0)) % 9973;
    return h;
  };
  const setOf = (id) => SETS.find((s) => s.id === id),
    setName = (id) => `${setOf(id).name} (${setOf(id).level})`;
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
    deck = null;
  const learn = () => WORDS.filter((c) => P[c.id]),
    due = () =>
      learn()
        .filter((c) => P[c.id].due <= T())
        .sort((a, b) => R(T() - P[a.id].last, P[a.id].s) - R(T() - P[b.id].last, P[b.id].s));
  const stage = (c) => {
    const p = P[c.id];
    return !p ? 'Новое' : used[c.id] ? 'Использую' : p.s >= 21 || p.known ? 'Прочно' : 'Учу';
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
    if (!S) return toast('В этом браузере нет озвучки.');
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
    `<div class="row"><button data-say="${esc(c.word)}">Слушать</button><button data-say="${esc(c.word)}" data-slow="1">Медленно</button><button data-say="${esc(plain(c))}">Пример</button></div>`;

  // ---------- части карточки
  const pic = (c) => (c.picture ? `<div class="pic" aria-hidden="true">${c.picture}</div>` : ''),
    en = (c) =>
      `<div lang="en"><p class="big">${esc(c.word)}</p><p class="ipa">/${esc(c.ipa)}/ <span class="small" lang="ru">${POS[c.pos]}</span></p></div>`;
  const cz = (c, open) =>
    esc(c.example).replace(/\[(.+?)\]/, (_, w) =>
      open ? `<u>${w}</u>` : '<span class="gap" role="img" aria-label="пропуск"></span>',
    );
  const front = (c) =>
    `${pic(c)}${en(c)}<p lang="en">${esc(c.definition)}</p><p class="sent" lang="en">${cz(c, 1)}</p>`;
  // Other cards with the same spelling. In lessons only meanings the learner has already started, as plain text;
  // while browsing all of them, as buttons.
  const siblings = (c) => WORDS.filter((x) => x.id !== c.id && x.word.toLowerCase() === c.word.toLowerCase());
  const otherMeanings = (c, browsing) => {
    const list = siblings(c).filter((x) => browsing || P[x.id]);
    if (!list.length) return '';
    const sound = (x) => (x.ipa === c.ipa ? '' : ` читается иначе: /${esc(x.ipa)}/`);
    const line = (x) =>
      `<b lang="en">${esc(x.word)}</b> <span class="mut">${POS[x.pos]}</span> ${esc(x.russian)}${sound(x)}`;
    return `<div class="other small"><p class="mut">${list.length > 1 ? 'Другие значения' : 'Другое значение'}</p>${list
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
  const pl = (n, a, b, c) =>
    n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;
  function tasks() {
    const x = L[T()] || { n: 0, r: 0 },
      n = due().length,
      can = Math.max(0, Math.min(opt.day - x.n, opt.day * 5 - weekNew(), freshAll().length)),
      hold = paused() && x.n < opt.day;
    return [
      [
        n === 0,
        n
          ? `Повторить: ${n} ${pl(n, 'слово', 'слова', 'слов')}`
          : x.r
            ? 'Повторение сделано'
            : 'Сегодня повторять нечего',
      ],
      [
        hold || can === 0,
        hold
          ? 'Новые слова на паузе, закрепляем старые'
          : can
            ? `Выучить новых слов: ${can}`
            : x.n >= opt.day
              ? 'Новые слова выучены'
              : 'На этой неделе новых слов достаточно',
      ],
      [
        !!x.u || talked(),
        x.u || talked()
          ? 'Слова использованы'
          : x.sn
            ? 'Использовать: напишите ещё 1 предложение'
            : 'Использовать: 2 предложения или 5 минут разговора',
      ],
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
      toast('День засчитан!');
    }
  }
  const GOALS = [
    [
      's',
      [10, 25, 50, 100, 250, 500, 1000],
      solid,
      (n) => [
        `${n} ${pl(n, 'прочное слово', 'прочных слова', 'прочных слов')}`,
        'Вы помните их уже больше трёх недель.',
      ],
    ],
    [
      'u',
      [10, 25, 50, 100, 250, 500],
      () => Object.keys(used).length,
      (n) => [`${n} ${pl(n, 'слово', 'слова', 'слов')} в деле`, 'Вы сами использовали их в речи или на письме.'],
    ],
    [
      'w',
      [1, 4, 12, 24, 52],
      () => Object.values(weeks()).filter((n) => n >= 5).length,
      (n) => [
        n === 1 ? 'Первая неделя с целью' : `${n} ${pl(n, 'неделя', 'недели', 'недель')} с целью`,
        'Пять дней занятий за неделю.',
      ],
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
  const praise = () => news.map((n) => `<div class="mile"><b>${n[0]}</b>${n[1]}</div>`).join('');
  function plan() {
    const e = $('plan');
    e.hidden = !learn().length || mode !== 'study';
    if (e.hidden) return;
    mark();
    reach();
    e.className = q.length ? '' : 'first';
    const t = T(),
      mon = t - ((t + 3) % 7),
      w = weeks()[wk(t)] || 0;
    e.innerHTML = `<ul>${tasks()
      .map(
        ([y, l]) =>
          `<li class="${y ? 'y' : ''}"><i aria-hidden="true">${y ? '✓' : ''}</i><span>${l}${y ? '<span style="position:absolute;clip-path:inset(50%)">, готово</span>' : ''}</span></li>`,
      )
      .join(
        '',
      )}</ul><div class="wk" role="img" aria-label="Дней занятий на этой неделе: ${w}, цель 5">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d, i) => `<span class="${counted(L[mon + i]) ? 'y' : ''} ${mon + i === t ? 'now' : ''}"><i></i>${d}</span>`).join('')}<p>${w >= 5 ? 'Цель недели выполнена!' : `${w} из 5 дней`}</p></div>`;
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
      name = { check: 'Быстрая проверка', test: 'Недельный тест', study: 'Занятие' }[mode];
    const m = total
      ? `<div class="meter"><span>${name}: ${done} из ${total}</span><i><b style="width:${(done / total) * 100}%"></b></i>${undo ? '<button data-a="undo">Отменить</button>' : ''}</div>`
      : '';
    if (!it) {
      if (mode === 'study' && learn().length) {
        mark();
        reach();
      }
      $('st').innerHTML = m + finish();
      news = [];
      plan();
      return;
    }
    let h;
    const due1 = (g) => {
      if (!it.rate) return '';
      const n = step(P[c.id], g, T(), 0.5).due - T();
      return `<small>${n === 1 ? 'завтра' : n < 30 ? `через ${n} дн.` : `через ${Math.round(n / 30)} мес.`}</small>`;
    };
    if (it.k === 'check')
      h = `${pic(c)}${en(c)}<p class="ru" ${shown ? '' : 'style="visibility:hidden" aria-hidden="true"'}>${esc(c.russian)}</p><div class="row"><button data-say="${esc(c.word)}">Слушать</button><button class="quiet" data-a="toggle">${shown ? 'Скрыть перевод' : 'Показать перевод'}</button></div><p class="mut small">«Знаю» – если сразу помните перевод и можете составить предложение.</p><div class="g end"><button data-a="no">Учить</button><button class="pri" data-a="yes">Знаю</button></div><button class="quiet" data-a="study">Закончить проверку</button>`;
    else if (it.k === 'intro')
      h = `<p class="mut">Новое слово</p>${shown ? back(c) : front(c)}<button class="quiet" style="align-self:start" data-a="turn">${shown ? 'Показать английскую сторону' : 'Перевернуть: по-русски'}</button><div class="end" style="display:grid;gap:10px">${snd(c)}<p class="mut small">Послушайте и повторите вслух два раза.</p><div class="g"><button class="pri" data-a="met">Дальше: проверить себя</button><button data-a="knew">Уже знаю</button></div></div>`;
    else if (it.k === 'flip')
      h = shown
        ? `${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button data-g="1">Не помню${due1(1)}</button><button class="pri" data-g="3">Помню${due1(3)}</button></div></div>`
        : `<p class="mut">Вспомните перевод</p>${en(c)}<p class="sent" lang="en">${cz(c, 1)}</p><div class="row end"><button class="pri" data-a="peek">Перевернуть</button><button data-say="${esc(c.word)}">Слушать</button></div>`;
    else if (!shown)
      h = `<p class="mut">Напишите по-английски</p>${pic(c)}<p class="ru">${esc(c.russian)} <span class="mut small" style="font-weight:400">${POS[c.pos]}</span></p>${it.test ? '' : `<div><p class="sent" lang="en">${cz(c)}</p><p class="mut">${esc(c.exampleRu)}</p></div>`}<form id="try" class="end" style="display:grid;gap:10px"><input id="ans" lang="en" aria-label="Ответ" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:21px"><p id="hint" class="mut" lang="en" hidden></p><div class="row"><button class="pri">Проверить</button>${it.test ? '' : '<button type="button" data-a="hint">Подсказка</button>'}<button type="button" class="quiet" data-a="give">Не знаю</button></div></form>`;
    else
      h = `<p class="${shown.g > 1 ? 'ok' : 'bad'}"><b>${shown.g === 3 ? 'Верно!' : shown.g === 2 ? 'Почти. ' + (shown.t || '') : 'Правильный ответ:'}</b>${shown.a && shown.g < 3 ? ` <span class="mut">Вы написали: ${esc(shown.a)}</span>` : ''}</p>${full(c)}<div class="end" style="display:grid;gap:10px">${snd(c)}<div class="g"><button class="pri" id="next" data-g="${shown.g}">Дальше${due1(shown.g)}</button>${shown.g > 1 && it.rate ? `<button data-g="4">Очень легко${due1(4)}</button>` : ''}</div></div>`;
    $('st').innerHTML = m + `<div class="card">${h}</div>`;
    plan();
    if (it.k === 'type') (shown ? $('next') : $('ans')).focus({ preventScroll: true });
  }
  function finish() {
    const d = day(),
      n = due().length,
      free = freshAll().length;
    if (mode === 'test') {
      const t = tests.at(-1);
      return `<div class="card"><p class="big">${t.ok} из ${t.of}</p><p class="ru">${t.ok / t.of >= 0.8 ? 'Отличный результат!' : 'Есть что повторить.'}</p>${t.miss.length ? `<p>Ошибки: <span lang="en">${t.miss.map((id) => esc(BY.get(id)?.word ?? id)).join(', ')}</span>. Они вернутся в следующем занятии.</p>` : ''}<div class="end"><button class="pri" data-a="study">К занятию</button></div></div>`;
    }
    const nx = freshAll()[0]?.set,
      s0 = nx != null && !checked[nx] ? nx : null,
      start = !learn().length && !d.n && !Object.keys(checked).length;
    if (start && mode === 'study')
      return `<div class="card"><div class="pic" aria-hidden="true">👋</div><p class="ru">Начнём с быстрой проверки</p><p>${WORDS.filter((c) => c.set === SETS[0].id).length} слов, около 4 минут. Отметьте знакомые, чтобы не тратить на них время. Остальные будем учить по ${opt.day} в день.</p><div class="row end"><button class="pri" data-quick="${SETS[0].id}">Начать проверку</button><button data-a="study">Сразу учить</button><button class="quiet" data-go="help">Как это работает</button></div></div>`;
    if (mode === 'check')
      return `<div class="card"><p class="ru">Проверка закончена</p><p>Знакомых слов: ${learn().filter((c) => P[c.id].known).length}. Остальные будут появляться по ${opt.day} в день.</p><div class="end"><button class="pri" data-a="study">Начать учить</button></div></div>`;
    const ws = (sess.length ? [...new Set(sess)].map((id) => BY.get(id)) : fresh8()).slice(0, 6);
    return `<div class="card"><p class="ru">${start ? 'Добро пожаловать!' : tasks().every((t) => t[0]) ? 'Все задачи дня выполнены!' : 'Занятие закончено'}</p>${praise()}<p>Сегодня: новых слов ${d.n}, повторений ${d.r}. ${n ? `Ждут повторения: ${n}.` : ''} ${low() ? 'Новые слова на паузе: сначала закрепим старые.' : ''}</p>
  ${ws.length ? `<form id="own"><label>Напишите 2–3 предложения с этими словами: <span lang="en">${ws.map((c) => esc(c.word)).join(', ')}</span><textarea id="txt" rows="4" lang="en"></textarea></label><p style="margin-top:8px"><button class="pri">Сохранить и проверить</button></p><p id="fix" class="note" style="white-space:pre-wrap;margin-top:10px" hidden></p></form>` : ''}
  <div class="row end">${learn().length ? '<button data-a="talk">Потренировать слова в разговоре</button>' : ''}${canTest() ? '<button data-a="test">Недельный тест</button>' : ''}${s0 != null ? `<button data-quick="${s0}">Проверить следующий набор: ${setName(s0)}</button>` : ''}${!n && free ? '<button data-a="more">Ещё 3 новых слова</button>' : ''}${n ? '<button class="pri" data-a="study">Повторить</button>' : ''}</div></div>`;
  }
  function answer(a) {
    const it = q[0],
      c = BY.get(it.id),
      res = checkAnswer(a, c, SYNONYMS);
    if (res === 'synonym') {
      $('hint').hidden = false;
      $('hint').textContent =
        `«${a.trim()}» близко по смыслу, но нужно другое слово. Первая буква: ${formInExample(c)[0].toLowerCase()}`;
      $('ans').select();
      return;
    }
    let g = 1,
      t = '';
    if (res === 'right') {
      g = it.hint ? 2 : 3;
      if (it.hint) t = 'С подсказкой.';
    } else if (res === 'almost' && !it.test) {
      g = 2;
      t = 'Проверьте одну букву.';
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
    plan();
    fix.hidden = false;
    const base =
      `Сохранено. Использовано слов: ${hit.length}.` + (news.length ? ' ' + news.map((n) => n[0] + '!').join(' ') : '');
    news = [];
    let key;
    try {
      key = JSON.parse(localStorage.talk_key || 'null');
    } catch {}
    if (!key) {
      fix.textContent = base + ' Чтобы получать исправления, добавьте ключ Google в разделе «Разговор».';
      return;
    }
    fix.textContent = base + ' Проверяю…';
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
                    text: `Ты учитель английского. Ученик (A2) написал предложения:\n<text>${t.slice(0, 2000)}</text>\nОтветь по-русски, простым текстом без разметки, до 80 слов: исправленный вариант на английском, затем каждая реальная ошибка одной короткой строкой. Если ошибок нет, так и скажи.`,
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
      fix.textContent = base + ' Проверка сейчас недоступна.';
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
  const STAGES = ['Новое', 'Учу', 'Прочно', 'Использую'];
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
      return `<button class="tile" data-go="set/${s.id}"><b>${esc(s.name)}</b>${s.id === current ? '<span class="now">сейчас учим</span>' : ''}<span class="mut small">${n} из ${a.length}</span>${progressBar(n, a.length)}</button>`;
    };
    const levels = [...new Set(SETS.map((s) => s.level))];
    $('pg').innerHTML =
      `<section><button class="pri wide" data-go="all">Все слова: поиск и фильтры<small>${WORDS.length} ${pl(WORDS.length, 'карточка', 'карточки', 'карточек')}</small></button></section>${levels
        .map(
          (l) =>
            `<section><h2>Наборы ${l}</h2><div class="tiles">${SETS.filter((s) => s.level === l)
              .map(tile)
              .join('')}</div></section>`,
        )
        .join('')}`;
  }

  const wordRow = (c) =>
    `<div class="wr"><button class="wm" data-go="${esc(wordRoute(c))}"><span class="wp" aria-hidden="true">${c.picture}</span><span lang="en"><b>${esc(c.word)}</b> <span class="mut small">/${esc(c.ipa)}/</span></span></button><button class="ws" data-say="${esc(c.word)}" aria-label="Слушать: ${esc(c.word)}">${SPEAKER}</button><div class="wt">${hideRu ? `<button class="quiet" data-reveal="${esc(c.id)}">Показать перевод</button>` : `<span>${esc(c.russian)}</span>`}<span class="mut small">${stage(c)}</span></div></div>`;
  const hideButton = () =>
    `<button data-a="hideRu" aria-pressed="${hideRu}">${hideRu ? 'Показать переводы' : 'Скрыть переводы'}</button>`;

  function setPage(id) {
    const s = setOf(id),
      a = inSet(id),
      n = a.filter((c) => P[c.id]).length,
      current = freshAll()[0]?.set === id;
    neighbors = a.map((c) => c.id);
    $('pg').innerHTML =
      `<section>${backLink('words', 'Слова')}<h2>${esc(s.name)} <span class="mut" style="font-weight:400">${s.level}</span></h2><p class="mut small">Начато ${n} из ${a.length}. ${STAGES.slice(
        1,
      )
        .map((x) => `${x}: ${a.filter((c) => stage(c) === x).length}`)
        .join(
          ', ',
        )}.${current ? ' Новые слова сейчас берутся из этого набора.' : ''}</p>${progressBar(n, a.length)}<div class="row" style="margin-top:14px"><button class="pri" data-go="cards/${id}">Листать карточки</button>${n < a.length ? `<button data-quick="${id}">Быстрая проверка</button>${current ? '' : `<button data-first="${id}">Учить этот набор</button>`}` : ''}</div></section><section><div class="row" style="justify-content:space-between"><h2 style="margin:0">Список</h2>${hideButton()}</div>${a.map(wordRow).join('')}</section>`;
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
      `<section>${backLink('words', 'Слова')}<h2>Все слова</h2><input id="f-q" type="search" placeholder="Слово или перевод" aria-label="Поиск" autocomplete="off" value="${esc(filters.q)}"><div class="filters">${select(
        'set',
        'Набор',
        [['', 'Все наборы'], ...SETS.map((s) => [s.id, `${s.name} (${s.level})`])],
      )}${select('level', 'Уровень', [['', 'Любой'], ...[...new Set(SETS.map((s) => s.level))].map((l) => [l, l])])}${select(
        'stage',
        'Этап',
        [['', 'Любой'], ...STAGES.map((x) => [x, x]), ['hard', 'Трудные']],
      )}${select('pos', 'Часть речи', [['', 'Любая'], ...Object.entries(POS)])}${select('sort', 'Порядок', [
        ['sets', 'По наборам'],
        ['az', 'A–Z'],
      ])}</div><div id="list" aria-live="polite"></div></section>`;
    list();
  }
  function list() {
    const a = found(),
      changed = Object.keys(NO_FILTERS).some((k) => k !== 'sort' && filters[k]);
    neighbors = a.map((c) => c.id);
    $('list').innerHTML =
      `<div class="row" style="margin:14px 0 4px"><b style="margin-right:auto">${a.length} ${pl(a.length, 'карточка', 'карточки', 'карточек')}</b>${changed ? '<button class="quiet" data-a="clear">Сбросить</button>' : ''}${a.length ? `<button data-go="cards/all">Листать</button>${hideButton()}` : ''}</div>${a.slice(0, shownRows).map(wordRow).join('') || '<p class="mut" style="padding:16px 0">Ничего не найдено. Измените запрос или сбросьте фильтры.</p>'}${a.length > shownRows ? '<p style="padding-top:14px"><button data-a="wide">Показать ещё</button></p>' : ''}`;
  }

  const dictionaryLink = (c) =>
    `<a style="color:var(--link)" target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english-russian/${encodeURIComponent(c.word.replace(/ /g, '-'))}">Все значения в словаре Cambridge</a>`;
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
      `<section>${backLink('set/' + c.set, 'Назад')}<div class="wordpage">${pic(c)}${en(c)}${snd(c)}<p class="ru">${esc(c.russian)}</p><p lang="en">${esc(c.definition)}</p><div><p class="sent" lang="en">${cz(c, 1)}</p><p class="mut">${esc(c.exampleRu)}</p></div><p class="note small">${c.note ? esc(c.note) + '<br>' : ''}${dictionaryLink(c)}</p>${otherMeanings(c, true)}<p class="small mut">${p ? `Этап: ${stage(c)}. Повторений: ${p.n}, забыто: ${p.l}. ${days <= 0 ? 'Повторение сегодня.' : `Следующее повторение через ${days} ${pl(days, 'день', 'дня', 'дней')}.`}` : 'Ещё не начато.'}</p><button class="quiet" style="justify-self:start" data-go="set/${c.set}">Набор: ${setName(c.set)}</button></div>${i >= 0 && neighbors.length > 1 ? `<div class="g" style="grid-template-columns:1fr 1fr;margin-top:16px">${step(i - 1, '‹ Предыдущее')}${step(i + 1, 'Следующее ›')}</div>` : ''}</section>`;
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
      `<section>${backLink(parent, deck.id === 'all' ? 'Все слова' : esc(setOf(deck.id).name))}<div class="meter" style="color:inherit"><span>${deck.i + 1} из ${deck.a.length}</span>${progressBar(deck.i + 1, deck.a.length)}</div><div class="card" style="border:1.5px solid var(--line)">${russian ? back(c) : `${front(c)}${snd(c)}`}<div class="end" style="display:grid;gap:8px"><button class="pri" data-a="over">${russian ? 'Показать по-английски' : 'Показать перевод'}</button><div class="g" style="grid-template-columns:1fr 1fr"><button data-a="prev" ${deck.i ? '' : 'disabled'}>‹ Назад</button><button data-a="nextc" ${deck.i < deck.a.length - 1 ? '' : 'disabled'}>Вперёд ›</button></div></div></div><div class="row" style="margin-top:12px"><button class="quiet" data-a="rev">Начинать с ${deck.rev ? 'английского' : 'русского'}</button><button class="quiet" data-go="${esc(wordRoute(c))}">Подробнее о слове</button></div></section>`;
  }
  function sounds() {
    $('pg').innerHTML =
      `<section><h2>Трудные звуки</h2><p class="mut">Слушайте, повторяйте вслух, затем сравните похожие слова. Полезно записать себя на диктофон.</p>${SOUNDS.map(({ sound: s, tip: t, words: w, pairs: p }) => `<div class="snd"><h3>/${s}/</h3><p>${t}</p><div class="row">${w.map((x) => `<button data-say="${x}" lang="en">${x}</button>`).join('')}</div><p class="mut small" style="margin:12px 0 6px">Почувствуйте разницу</p><div class="row">${p.map((x) => `<button data-say="${x[0]}, ${x[1]}" lang="en">${x[0]} – ${x[1]}</button>`).join('')}</div></div>`).join('')}</section>`;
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
    return `Английские слова, отчёт за 7 дней (${new Date().toLocaleDateString('ru')})
Дней занятий: ${s.days} из 7 (цель 5)${s.days >= 5 ? ', цель выполнена' : ''}
Новых слов: ${s.n}
Повторений: ${s.r}${s.pct === null ? '' : `, верно ${s.pct}%`}
Учу: ${s.by('Учу')}, прочно: ${s.by('Прочно')}, использую: ${s.by('Использую')}
Последний тест: ${x ? `${x.ok} из ${x.of}` : 'ещё не было'}
Трудные слова: ${s.hard.map((c) => c.word).join(', ') || 'нет'}`;
  }
  function progress() {
    const s = stats(),
      mx = Math.max(1, ...['Новое', 'Учу', 'Прочно', 'Использую'].map(s.by)),
      bk = get('backup', 0);
    $('pg').innerHTML =
      `<section><h2>Последние 7 дней</h2><div class="nums"><div><b>${s.days}</b>дней занятий</div><div><b>${s.n}</b>новых слов</div><div><b>${s.pct === null ? '–' : s.pct + '%'}</b>верных повторений</div><div><b>${tests.length ? tests.at(-1).ok + '/' + tests.at(-1).of : '–'}</b>последний тест</div></div><div class="row" style="margin-top:16px"><button class="pri" data-a="report">Отправить отчёт</button><button data-a="test" ${canTest() ? '' : 'disabled'}>Недельный тест</button></div><p class="mut small" style="margin-top:8px">Тест открывается раз в неделю, когда начато не меньше 10 слов.</p></section>
  <section><h2>Этапы слов</h2>${['Новое', 'Учу', 'Прочно', 'Использую'].map((x) => `<div class="bar"><span>${x}</span><i style="width:${(s.by(x) / mx) * 100}%"></i><b>${s.by(x)}</b></div>`).join('')}<p class="mut small" style="margin-top:10px">«Прочно» – память держится 3 недели или слово уже было знакомо. «Использую» – слово появилось в ваших предложениях или в разговоре.</p>${s.hard.length ? `<p style="margin-top:12px"><b>Трудные слова:</b> <span lang="en">${s.hard.map((c) => c.word).join(', ')}</span></p>` : ''}</section>
  <section><h2>Достижения</h2>${GOALS.map(([k, ls, f, txt]) => {
    const v = f(),
      nx = ls.find((n) => n > v),
      got = ls.filter((n) => n <= v).at(-1);
    return `<div style="margin-bottom:16px"><b>${{ s: 'Прочные слова', u: 'Использованные слова', w: 'Недели с целью' }[k]}: ${v}</b>${nx ? `<div style="height:12px;background:var(--soft);border-radius:9px;margin:6px 0;overflow:hidden"><i style="display:block;height:100%;width:${(v / nx) * 100}%;background:var(--g)"></i></div>` : ''}<span class="mut small">${nx ? `Следующая ступень: ${nx}.` : 'Все ступени пройдены.'}${got ? ` Уже есть: ${got}.` : ''}</span></div>`;
  }).join('')}<p class="mut small">Слова, знакомые с самого начала, в «прочные» здесь не входят.</p></section>
  <section><h2>План</h2><label>Новых слов в день<select id="perday">${[3, 4, 5, 6, 8, 10].map((n) => `<option ${n === opt.day ? 'selected' : ''}>${n}`).join('')}</select></label><p class="mut small" style="margin-top:8px">Не больше ${opt.day * 5} новых слов в неделю. День засчитывается после 10 ответов или одной законченной задачи. Если верных ответов меньше 80%, новые слова встают на паузу.</p></section>
  <section><h2>Резервная копия</h2><p>${bk ? `Последняя копия: ${new Date(bk).toLocaleDateString('ru')}.` : 'Копии ещё нет.'} Очистка данных браузера удаляет прогресс, поэтому сохраняйте файл раз в неделю.</p><div class="row" style="margin-top:12px"><button data-a="backup">Сохранить копию</button><button data-a="restore">Восстановить</button><input id="file" type="file" accept=".json,application/json" hidden></div></section>`;
  }
  function help() {
    $('pg').innerHTML =
      `<section><h2>Инструкция</h2><p class="mut" style="margin-bottom:14px">Начните с первого пункта, остальное открывайте, когда понадобится.</p>${HELP.map(([t, b], i) => `<details ${i ? '' : 'open'}><summary>${t}</summary><div>${b}</div></details>`).join('')}<p style="margin-top:16px"><button class="pri" data-go="today">К занятию</button></p></section>`;
  }
  // ---------- переходы: адрес после # хранит открытую страницу, поэтому работает кнопка «Назад» телефона
  const PAGE = { words, all: allPage, set: setPage, cards: cardsPage, word: wordPage, sounds, progress, help };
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
    return page === 'today' || page in PAGE;
  }
  function show() {
    const { page, id } = parse(view),
      tab = ['all', 'set', 'cards', 'word'].includes(page) ? 'words' : page;
    document
      .querySelectorAll('nav button,#helpb')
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
      toast('Отчёт скопирован. Вставьте его в сообщение.');
    } catch {
      toast('Не удалось скопировать отчёт.');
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
        toast('Проверьте, что файл сохранён.');
      }
    },
    restore() {
      $('file').click();
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || (!SETS.length && b.dataset.a !== 'reload')) return;
    const d = b.dataset;
    if (d.say) speak(d.say, d.slow ? 0.55 : 0.95);
    else if (d.go) go(d.go);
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
      toast('Новые слова будут из этого набора.');
    } else if (d.a) act[d.a](b);
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'try') {
      const a = $('ans').value;
      if (a.trim()) answer(a);
    } else if (e.target.id === 'own') own();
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
    } else if (t.id === 'perday') {
      opt.day = +t.value;
      put('opt', opt);
      build();
      progress();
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
        for (const k of KEYS) if (d[k] != null) put(k, d[k]);
        put('p', newer(d.p, cp));
        const lg = { ...d.log };
        for (const k in cl) if (!lg[k] || cl[k].r + cl[k].n > lg[k].r + lg[k].n) lg[k] = cl[k];
        put('log', lg);
        read();
        build();
        progress();
        toast('Прогресс восстановлен.');
      } catch {
        toast('Это не копия из этого приложения.');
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
    $('st').innerHTML = '<div class="card"><p class="ru">Загружаю слова…</p></div>';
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
        '<div class="card"><p class="ru">Слова не загрузились</p><p>Проверьте интернет. Прогресс на месте.</p><div class="end"><button class="pri" data-a="reload">Попробовать ещё раз</button></div></div>';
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
