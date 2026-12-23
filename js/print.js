// Lists of words for paper: A4 pages drawn with the tools of the report (js/report.js).

// words: [{ word, ipa, russian, example, exampleRu, group }]. A group is a heading, for example a topic.
// Options: examples: with example sentences; blank: a line to write on instead of the translation.
// Two columns of words on a page. Numbers are places inside a column.
const LIST_GAP = 44;
const LIST_WIDTH = (PAGE_W - 160 - LIST_GAP) / 2;
const LIST_PLACES = { word: 42, ipa: 212, russian: 336 };
const LIST_TOP = [176, 64]; // the first page has a title
const LIST_BOTTOM = PAGE_H - 116;

// Text as lines that fit the width. A word that is too long is cut.
function wrapText(text, width, measure) {
  const lines = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && measure(line + ' ' + word) <= width) {
      line += ' ' + word;
      continue;
    }
    if (line) lines.push(line);
    while (measure(word) > width && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && measure(word.slice(0, n)) > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

// Pages of rows: { side, y, height, group } or { side, y, height, n, word, ipa, russian, example, exampleRu } with texts as lines.
// measure(text, size, weight) gives the width.
function wordListPages(words, { examples = false, blank = false } = {}, measure) {
  const { word: W1, ipa: W2, russian: W3 } = LIST_PLACES,
    full = LIST_WIDTH,
    fit = (s, width, size, weight) => wrapText(s || '', width, (x) => measure(x, size, weight));
  const pages = [[]];
  let y = LIST_TOP[0],
    side = 0, // 0: the left column, 1: the right one
    empty = true,
    group = '';
  const place = (row, together = 0) => {
    if (y + row.height + together > LIST_BOTTOM && !empty) {
      if (side) pages.push([]);
      side = 1 - side;
      y = LIST_TOP[pages.length > 1 ? 1 : 0];
    }
    empty = false;
    pages.at(-1).push({ ...row, side, y });
    y += row.height;
  };
  words.forEach((c, i) => {
    const row = {
      n: i + 1,
      word: fit(c.word, W2 - W1 - 10, 20, 700),
      ipa: fit(c.ipa && `/${c.ipa}/`, W3 - W2 - 10, 16, 400),
      russian: blank ? [] : fit(c.russian, full - W3, 18, 400),
      example: examples ? fit((c.example || '').replace(/[\[\]]/g, ''), full - W1, 18, 400) : [],
      exampleRu: examples && !blank ? fit(c.exampleRu, full - W1, 16, 400) : [],
    };
    // a line to write on needs room, so the transcription goes under the word
    row.top =
      (blank ? row.word.length + row.ipa.length : Math.max(row.word.length, row.ipa.length, row.russian.length)) * 24;
    row.line = row.top + 2;
    if (blank && examples) row.top += 9;
    row.height = row.top + row.example.length * 24 + row.exampleRu.length * 21 + 12;
    if (c.group && c.group !== group) place({ group: c.group, height: 50 }, row.height); // no heading alone at the bottom
    group = c.group || '';
    place(row);
  });
  return pages;
}

// d: { title, about, words, examples, blank }. One function for each page, like in the report.
function drawWordList(d, accent) {
  const x = document.createElement('canvas').getContext('2d');
  const pages = wordListPages(d.words, d, (s, size, weight) => {
    x.font = `${weight} ${size}px ${REPORT_FONT}`;
    return x.measureText(s).width;
  });
  return pages.map((rows, i) => (scale) => listPage(d, accent, scale, rows, i + 1));
}
function listPage(d, accent, scale, rows, number) {
  const { canvas, x, M, W, MUT, LINE, text, footer } = reportSheet(accent, scale);
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 24);
  if (number === 1) {
    text(d.title, M, 98, 40, { weight: 800 });
    text(d.about, M, 140, 22, { color: MUT });
  }
  for (const r of rows) {
    const L = M + r.side * (LIST_WIDTH + LIST_GAP);
    if (r.group) {
      text(r.group, L, r.y + 36, 21, { weight: 700, color: accent, max: LIST_WIDTH });
      continue;
    }
    const lines = (list, left, top, step, size, style) =>
      list.forEach((s, i) => text(s, L + left, top + i * step, size, { max: LIST_WIDTH, ...style }));
    const { word, ipa, russian } = LIST_PLACES,
      first = r.y + 24;
    text(r.n, L + word - 10, first, 14, { color: MUT, align: 'right' });
    lines(r.word, word, first, 24, 20, { weight: 700 });
    lines(r.ipa, d.blank ? word : ipa, first + (d.blank ? r.word.length * 24 : 0), 24, 16, { color: MUT });
    lines(r.russian, russian, first, 24, 18);
    if (d.blank) {
      x.fillStyle = MUT;
      x.fillRect(L + ipa, r.y + r.line, LIST_WIDTH - ipa, 1);
    }
    lines(r.example, word, r.y + r.top + 21, 24, 18);
    lines(r.exampleRu, word, r.y + r.top + r.example.length * 24 + 18, 21, 16, { color: MUT });
    x.fillStyle = LINE;
    x.fillRect(L, r.y + r.height - 1, LIST_WIDTH, 1);
  }
  footer(number);
  return canvas;
}
