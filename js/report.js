// The report: designed A4 pages drawn on canvases (activity, this week's words, all words), so it looks the same on every phone, in a PDF and on paper.

const PAGE_W = 1240;
const PAGE_H = 1754;
const REPORT_COLORS = {
  new: '#8a99a5',
  fresh: '#12a5a5',
  learning: '#d98a00',
  learned: '#1c8a56',
  active: '#7a4fc4',
  bad: '#b3261e',
};

// d: { name, dates, days: [{ label, n, r }], studyDays, weekGoal, n, r, pct, by, words, hard, totals, history, calendar,
//      all: [{ word, russian, level, stage }] or nothing, diary: [{ date, text }] or nothing }
// Returns one function for each page. Pages are drawn one at a time, because a phone has no memory for many big pictures.
const WORDS_ON_PAGE = 76;
function drawReport(d, accent) {
  const pages = [(scale) => reportPage1(d, accent, scale)];
  if (d.words.length || d.hard.length) pages.push((scale) => reportPage2(d, accent, scale));
  const before = pages.length;
  for (let i = 0; i < (d.all?.length || 0); i += WORDS_ON_PAGE)
    pages.push((scale) => reportWords(d, accent, scale, i, before + i / WORDS_ON_PAGE + 1));
  if (d.diary?.length) {
    const first = pages.length;
    diaryLines(d.diary).forEach((lines, i) =>
      pages.push((scale) => reportDiary(d, accent, scale, lines, first + i + 1)),
    );
  }
  return pages;
}

// Diary entries as lines that fit the page, then pages of lines
const DIARY_SIZE = 23;
const DIARY_LINE = 36;
const DIARY_ROWS = 41;
const REPORT_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
function diaryLines(entries, measure) {
  if (!measure) {
    const x = document.createElement('canvas').getContext('2d');
    x.font = `${DIARY_SIZE}px ${REPORT_FONT}`;
    measure = (s) => x.measureText(s).width;
  }
  const width = PAGE_W - 160,
    rows = [];
  for (const { date, text, task } of entries) {
    if (rows.length % DIARY_ROWS > DIARY_ROWS - 3) while (rows.length % DIARY_ROWS) rows.push({}); // no date alone at the bottom
    rows.push({ date });
    const paragraphs = [...(task ? [task] : []), ...text.split('\n')];
    for (const [i, paragraph] of paragraphs.entries()) {
      const more = task && !i ? { task: true } : {};
      let line = '';
      for (let word of paragraph.split(/\s+/)) {
        while (measure(word) > width) {
          // a word longer than the page is cut
          let n = word.length;
          while (measure(word.slice(0, n)) > width) n--;
          if (line) rows.push({ line, ...more });
          line = '';
          rows.push({ line: word.slice(0, n), ...more });
          word = word.slice(n);
        }
        if (line && measure(line + ' ' + word) > width) {
          rows.push({ line, ...more });
          line = word;
        } else line = line ? line + ' ' + word : word;
      }
      rows.push({ line, ...more });
    }
    if (rows.length % DIARY_ROWS) rows.push({});
  }
  const pages = [];
  for (let i = 0; i < rows.length; i += DIARY_ROWS) pages.push(rows.slice(i, i + DIARY_ROWS));
  return pages.filter((p) => p.some((r) => r.date || r.line));
}
function reportDiary(d, accent, scale, lines, number) {
  const { canvas, x, M, W, MUT, text, heading, footer } = reportSheet(accent, scale);
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 24);
  heading(tr('diary'), M, 86, W);
  lines.forEach((r, i) => {
    const y = 144 + i * DIARY_LINE;
    if (r.date) text(r.date, M, y, 20, { weight: 700, color: accent });
    else if (r.line) text(r.line, M, y, DIARY_SIZE, { max: W + 4, ...(r.task && { color: MUT }) });
  });
  footer(number);
  return canvas;
}

// Drawing tools for one page
function reportSheet(accent, scale = 1.5) {
  const canvas = document.createElement('canvas'),
    x = canvas.getContext('2d'),
    M = 80,
    W = PAGE_W - M * 2,
    INK = '#14202a',
    MUT = '#5b6a76',
    LINE = '#dde4e9',
    SOFT = '#f3f6f8';
  canvas.width = PAGE_W * scale;
  canvas.height = PAGE_H * scale;
  x.scale(scale, scale);
  x.textBaseline = 'alphabetic';
  const font = (size, weight = 400) => (x.font = `${weight} ${size}px ${REPORT_FONT}`);
  const box = (l, t, w, h, r, color) => {
    if (w <= 0 || h <= 0) return;
    r = Math.min(r, w / 2, h / 2);
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(l + r, t);
    x.arcTo(l + w, t, l + w, t + h, r);
    x.arcTo(l + w, t + h, l, t + h, r);
    x.arcTo(l, t + h, l, t, r);
    x.arcTo(l, t, l + w, t, r);
    x.fill();
  };
  // Text that never leaves its column
  const text = (s, l, y, size, { weight = 400, color = INK, max = W, align = 'left' } = {}) => {
    s = String(s);
    font(size, weight);
    if (x.measureText(s).width > max) {
      while (s && x.measureText(s + '…').width > max) s = s.slice(0, -1);
      s = s.trimEnd() + '…';
    }
    x.fillStyle = color;
    x.textAlign = align;
    x.fillText(s, l, y);
    const w = x.measureText(s).width;
    x.textAlign = 'left';
    return w;
  };
  const heading = (s, l, y, max) => text(s, l, y, 28, { weight: 700, max });

  x.fillStyle = '#fff';
  x.fillRect(0, 0, PAGE_W, PAGE_H);

  const footer = (n) => {
    x.fillStyle = LINE;
    x.fillRect(M, PAGE_H - 92, W, 2);
    text(tr('title'), M, PAGE_H - 50, 20, { weight: 700, color: accent });
    text(String(n), PAGE_W / 2, PAGE_H - 50, 20, { color: MUT, align: 'center' });
    text('temirkhansmagulov.github.io/Vocabulary-Learning', PAGE_W - M, PAGE_H - 50, 20, {
      color: MUT,
      align: 'right',
      max: 480,
    });
  };
  return { canvas, x, M, W, INK, MUT, LINE, SOFT, box, text, heading, footer };
}

function reportPage1(d, accent, scale) {
  const { canvas, x, M, W, MUT, LINE, SOFT, box, text, heading, footer } = reportSheet(accent, scale);
  // title
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 236);
  text(tr('reportTitle', d.name), M, 118, 58, { weight: 800, color: '#fff', max: W - 170 });
  text(d.dates, M, 172, 27, { color: '#ffffffd9', max: W - 170 });
  text(d.studyDays >= d.weekGoal ? '🏆' : '📚', PAGE_W - M, 158, 100, { align: 'right' });

  // four numbers
  const tiles = [
    [`${d.studyDays}/7`, tr('studyDays'), accent],
    [d.n, tr('newWords'), REPORT_COLORS.fresh],
    [d.pct === null ? '–' : d.pct + '%', tr('correct'), REPORT_COLORS.learned],
    [d.r, tr('reportRevised'), REPORT_COLORS.active],
  ];
  const tw = (W - 3 * 20) / 4;
  tiles.forEach(([big, small, color], i) => {
    const l = M + i * (tw + 20);
    box(l, 276, tw, 156, 18, SOFT);
    text(big, l + 26, 354, 58, { weight: 800, color, max: tw - 40 });
    text(small, l + 26, 398, 23, { color: MUT, max: tw - 40 });
  });

  // answers a day
  const top = 500,
    cw = 620,
    base = top + 268,
    most = Math.max(10, ...d.days.map((v) => v.n + v.r));
  heading(tr('reportDays'), M, top, cw);
  d.days.forEach((v, i) => {
    const step = cw / 7,
      bw = 50,
      l = M + i * step + (step - bw) / 2,
      all = v.n + v.r,
      h = (all / most) * 180,
      hn = (v.n / most) * 180;
    if (all) {
      box(l, base - h, bw, h, 8, accent);
      if (v.n) box(l, base - hn, bw, hn, 8, REPORT_COLORS.fresh);
      text(all, l + bw / 2, base - h - 10, 22, { weight: 700, align: 'center' });
    } else box(l, base - 4, bw, 4, 2, LINE);
    text(v.label, l + bw / 2, base + 32, 22, { color: MUT, align: 'center' });
  });
  let l = M;
  for (const [color, label] of [
    [accent, tr('reportRevised')],
    [REPORT_COLORS.fresh, tr('newWords')],
  ]) {
    box(l, base + 58, 18, 18, 5, color);
    l += 28 + text(label, l + 28, base + 74, 21, { color: MUT, max: 260 }) + 34;
  }

  // all words by status
  const right = M + cw + 60,
    rw = W - cw - 60,
    biggest = Math.max(1, d.by.learning, d.by.learned, d.by.active);
  heading(tr('stages'), right, top, rw);
  ['learning', 'learned', 'active'].forEach((k, i) => {
    const y = top + 54 + i * 84;
    text(tr('stage')[k], right, y, 23, { color: MUT, max: rw - 90 });
    text(d.by[k], right + rw, y, 25, { weight: 700, align: 'right' });
    box(right, y + 14, rw, 18, 9, SOFT);
    box(right, y + 14, d.by[k] ? Math.max(18, (rw * d.by[k]) / biggest) : 0, 18, 9, REPORT_COLORS[k]);
  });

  // history
  heading(tr('history'), M, 898, W);
  const hb = 1092,
    slot = W / d.history.length,
    high = Math.max(1, ...d.history.map((v) => v.n + v.r));
  d.history.forEach((v, i) => {
    const all = v.n + v.r,
      left = M + i * slot + (slot - 46) / 2,
      h = (all / high) * 130,
      hn = (v.n / high) * 130;
    box(left, hb - Math.max(h, 3), 46, Math.max(h, 3), 7, all ? accent : LINE);
    if (v.n) box(left, hb - hn, 46, hn, 7, REPORT_COLORS.fresh);
    if (all) text(all, left + 23, hb - h - 8, 20, { weight: 700, align: 'center' });
    text(v.label, left + 23, hb + 26, 20, { color: MUT, align: 'center' });
    text(v.second, left + 23, hb + 50, 18, { color: MUT, align: 'center' });
  });

  // calendar: the last half a year
  heading(tr('calendar'), M, 1198, W);
  const labelW = 46,
    cw2 = (W - labelW) / d.calendar.length,
    size = Math.min(cw2, 37) - 4,
    tint = (level) => (level ? [0, 0.3, 0.55, 0.78, 1][level] : 0);
  d.calendar.forEach((w, i) => {
    const left = M + i * cw2;
    if (w.month) text(w.month, left, 1230, 18, { color: MUT });
    w.days.forEach((v, k) => {
      if (!v) return;
      const t = 1240 + k * (size + 4);
      box(left, t, cw2 - 4, size, 6, '#e9eef1');
      x.globalAlpha = tint(v.level);
      if (v.level) box(left, t, cw2 - 4, size, 6, REPORT_COLORS.learned);
      x.globalAlpha = 1;
      text(v.day, left + (cw2 - 4) / 2, t + size / 2 + 5, 14, { color: v.level > 2 ? '#fff' : MUT, align: 'center' });
    });
  });
  tr('days').forEach((v, k) =>
    text(v, M + W, 1240 + k * (size + 4) + size / 2 + 6, 17, { color: MUT, align: 'right' }),
  );

  // totals
  const gy = 1530,
    gw = (W - (d.totals.length - 1) * 20) / d.totals.length;
  d.totals.forEach(([value, label], i) => {
    const left = M + i * (gw + 20);
    box(left, gy, gw, 104, 16, SOFT);
    text(value, left + 22, gy + 48, 34, { weight: 800, max: gw - 36 });
    text(label, left + 22, gy + 82, 20, { color: MUT, max: gw - 36 });
  });
  footer(1);
  return canvas;
}

function reportPage2(d, accent, scale) {
  const { canvas, x, M, W, MUT, box, text, heading, footer } = reportSheet(accent, scale);
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 24);
  // lists of words
  const lists = (title, items, y, rows, color) => {
    heading(title, M, y, W);
    if (!items.length) {
      text(tr('reportNone'), M, y + 48, 24, { color: MUT });
      return y + 100;
    }
    const cols = 3,
      gap = 30,
      w = (W - gap * (cols - 1)) / cols,
      shown = items.slice(0, rows * cols),
      used = Math.ceil(shown.length / cols);
    shown.forEach((c, i) => {
      const left = M + (i % cols) * (w + gap),
        t = y + 24 + Math.floor(i / cols) * 54;
      box(left, t + 6, 6, 40, 3, color);
      const ww = text(c.word, left + 20, t + 34, 24, { weight: 700, max: w * 0.5 });
      text(c.russian, left + 32 + ww, t + 34, 21, { color: MUT, max: w - 36 - ww });
    });
    let end = y + 24 + used * 54;
    if (items.length > shown.length) {
      text(tr('reportMore', items.length - shown.length), M, end + 26, 21, { color: MUT });
      end += 34;
    }
    return end + 56;
  };
  const y = lists(tr('reportNew'), d.words, 110, 18, REPORT_COLORS.fresh);
  lists(tr('reportHard'), d.hard, y, 6, REPORT_COLORS.bad);
  footer(2);
  return canvas;
}

// The full word list: two columns, in alphabetical order down each column
function reportWords(d, accent, scale, from, number) {
  const { canvas, x, M, W, MUT, LINE, box, text, heading, footer } = reportSheet(accent, scale),
    rows = WORDS_ON_PAGE / 2,
    gap = 40,
    w = (W - gap) / 2;
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 24);
  heading(`${tr('reportAll')} (${d.all.length})`, M, 86, W);
  d.all.slice(from, from + WORDS_ON_PAGE).forEach((c, i) => {
    const left = M + (i < rows ? 0 : w + gap),
      top = 112 + (i % rows) * 40;
    box(left, top + 7, 6, 26, 3, REPORT_COLORS[c.stage]);
    const ww = text(c.word, left + 18, top + 27, 20, { weight: 700, max: 190 });
    text(c.russian, left + 30 + ww, top + 27, 18, { color: MUT, max: w - ww - 30 - 128 });
    text(`${c.level} · ${tr('stage')[c.stage]}`, left + w, top + 27, 15, { color: MUT, align: 'right', max: 120 });
    x.fillStyle = LINE;
    x.fillRect(left, top + 39, w, 1);
  });
  footer(number);
  return canvas;
}

// A PDF file with each picture as one A4 page. Written by hand, so the app needs no library.
// Draws the pages one by one and lets the screen breathe between them.
// Long reports, usually with a long diary, get lighter pages, so they can still be sent. Short ones stay as sharp as possible.
const LONG_REPORT = 8;
async function pagesToPdf(pages, stopped = () => false) {
  const [scale, quality] = pages.length > LONG_REPORT ? [1.15, 0.75] : [1.5, 0.9];
  const draw = 'q 595.28 0 0 841.89 0 0 cm /I Do Q',
    pageAt = (i) => 3 + i * 3,
    objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      `<< /Type /Pages /Kids [${pages.map((_, i) => pageAt(i) + ' 0 R').join(' ')}] /Count ${pages.length} >>`,
    ];
  for (const [i, page] of pages.entries()) {
    await new Promise((done) => setTimeout(done));
    if (stopped()) return null;
    const canvas = page(scale),
      image = atob(canvas.toDataURL('image/jpeg', quality).split(',')[1]),
      n = pageAt(i);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`,
      `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n${image}\nendstream`,
    );
    canvas.width = canvas.height = 0; // gives the memory back at once
  }
  let out = '%PDF-1.4\n%\xff\xff\xff\xff\n';
  const starts = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return bytes;
}
