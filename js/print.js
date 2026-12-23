// Lists of words for paper: A4 pages drawn with the tools of the report (js/report.js).

// words: [{ word, ipa, russian, example, exampleRu, group }]. A group is a heading, for example a topic.
// Options: examples: with example sentences; blank: a line to write on instead of the translation.
const LIST_COLUMNS = { number: 0, word: 62, ipa: 390, russian: 640 };
const LIST_TOP = [190, 80]; // the first page has a title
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

// Pages of rows: { y, height, group } or { y, height, n, word, ipa, russian, example, exampleRu } with texts as lines.
// measure(text, size, weight) gives the width.
function wordListPages(words, { examples = false, blank = false } = {}, measure) {
  const { word: W1, ipa: W2, russian: W3 } = LIST_COLUMNS,
    full = PAGE_W - 160,
    fit = (s, width, size, weight) => wrapText(s || '', width, (x) => measure(x, size, weight));
  const pages = [[]];
  let y = LIST_TOP[0],
    group = '';
  const place = (row, together = 0) => {
    if (y + row.height + together > LIST_BOTTOM && pages.at(-1).length) {
      pages.push([]);
      y = LIST_TOP[1];
    }
    pages.at(-1).push({ ...row, y });
    y += row.height;
  };
  words.forEach((c, i) => {
    const row = {
      n: i + 1,
      word: fit(c.word, W2 - W1 - 20, 24, 700),
      ipa: fit(c.ipa && `/${c.ipa}/`, W3 - W2 - 20, 20, 400),
      russian: blank ? [] : fit(c.russian, full - W3, 22, 400),
      example: examples ? fit((c.example || '').replace(/[\[\]]/g, ''), full - W1, 21, 400) : [],
      exampleRu: examples && !blank ? fit(c.exampleRu, full - W1, 19, 400) : [],
    };
    row.top = Math.max(row.word.length, row.ipa.length, row.russian.length, 1) * 29;
    row.height = row.top + row.example.length * 28 + row.exampleRu.length * 25 + (blank ? 20 : 12);
    if (c.group && c.group !== group) place({ group: c.group, height: 58 }, row.height); // no heading alone at the bottom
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
    if (r.group) {
      text(r.group, M, r.y + 42, 24, { weight: 700, color: accent });
      continue;
    }
    const lines = (list, left, top, step, size, style) =>
      list.forEach((s, i) => text(s, M + left, top + i * step, size, { max: W, ...style }));
    const first = r.y + 28;
    text(r.n, M + 44, first, 17, { color: MUT, align: 'right' });
    lines(r.word, LIST_COLUMNS.word, first, 29, 24, { weight: 700 });
    lines(r.ipa, LIST_COLUMNS.ipa, first, 29, 20, { color: MUT });
    lines(r.russian, LIST_COLUMNS.russian, first, 29, 22);
    if (d.blank) {
      x.fillStyle = MUT;
      x.fillRect(M + LIST_COLUMNS.russian, first + 6, W - LIST_COLUMNS.russian, 1);
    }
    lines(r.example, LIST_COLUMNS.word, r.y + r.top + 24, 28, 21);
    lines(r.exampleRu, LIST_COLUMNS.word, r.y + r.top + r.example.length * 28 + 21, 25, 19, { color: MUT });
    x.fillStyle = LINE;
    x.fillRect(M, r.y + r.height - 1, W, 1);
  }
  footer(number);
  return canvas;
}
