// Reads lists of words from CSV, pasted text and Excel files. Pure, covered by tests/run.js.

// Text of a file: UTF-8, Excel's «Unicode text», or old Russian Windows
function decodeText(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\ufeff/, '');
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

// Rows of cells. A cell in "quotes" can have the separator and new lines inside.
function splitTable(text, separator) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false,
    i = 0;
  const end = () => {
    row.push(cell.trim());
    cell = '';
  };
  while (i < text.length) {
    const x = text[i];
    if (quoted) {
      if (x === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (x === '"') quoted = false;
      else cell += x;
    } else if (x === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (text.startsWith(separator, i)) {
      end();
      i += separator.length - 1;
    } else if (x === '\n' || x === '\r') {
      if (x === '\r' && text[i + 1] === '\n') i++;
      end();
      rows.push(row);
      row = [];
    } else cell += x;
    i++;
  }
  end();
  rows.push(row);
  return rows;
}

const HEADERS = {
  id: /^id$/,
  set: /^(set|topic|тема|раздел|unit)$/,
  level: /^(level|уровень)$/,
  word: /^(word|words|english|term|front|слово|английский|english word|en)$/,
  pos: /^(pos|part of speech|часть речи)$/,
  ipa: /^(ipa|transcription|транскрипция)$/,
  russian: /^(russian|translation|meaning|back|перевод|русский|значение|ru)$/,
  definition: /^(definition|определение)$/,
  example: /^(example|sentence|пример)$/,
  exampleRu: /^(example_ru|exampleru|example ru|example translation|перевод примера)$/,
  note: /^(note|notes|заметка|примечание)$/,
  picture: /^(picture|emoji|картинка)$/,
  alsoAccept: /^(also_accept|alsoaccept)$/,
};
// ['Word', 'Перевод'] -> ['word', 'russian'], or null if these are not column names
function readHeader(row) {
  const names = row.map((x) => Object.keys(HEADERS).find((k) => HEADERS[k].test(x.trim().toLowerCase())) || '');
  return names.includes('word') && names.includes('russian') ? names : null;
}

// Finds what separates the columns. A dash works for lists such as «apple – яблоко».
function parseTable(text) {
  text = text.replace(/^\ufeff/, '').trim();
  if (!text) return [];
  const filled = (rows) => rows.filter((r) => r.some((x) => x));
  for (const s of ['\t', ';', ',']) {
    const rows = filled(splitTable(text, s));
    if (readHeader(rows[0])) return rows;
  }
  let best = null;
  for (const s of ['\t', ';', ' – ', ' = ', ',']) {
    let rows = filled(splitTable(s === ' – ' ? text.replace(/ [—-] /g, s) : text, s));
    if (s.length === 3) rows = rows.map((r) => (r.length > 2 ? [r[0], r.slice(1).join(s)] : r));
    const good = rows.filter((r) => r.filter((x) => x).length > 1).length / rows.length;
    if (good >= 0.8) return rows;
    if (!best || good > best.good) best = { good, rows };
  }
  return best.rows;
}

// Rows -> { words, problems: [{ line, word, problem }], repeats }
function tableToWords(rows) {
  let columns = rows.length ? readHeader(rows[0]) : null;
  const first = columns ? 1 : 0,
    body = rows.slice(first);
  if (!columns) {
    const share = (i, re) => body.filter((r) => re.test(r[i] || '')).length / (body.length || 1);
    columns = ['word', 'russian', 'example', 'exampleRu'];
    // the translation came first
    if (share(0, /[а-яё]/i) > 0.6 && share(1, /[a-z]/i) > 0.6 && share(1, /[а-яё]/i) < 0.3)
      columns = ['russian', 'word', 'example', 'exampleRu'];
  }
  const words = [],
    problems = [],
    seen = new Map();
  let repeats = 0;
  body.forEach((r, i) => {
    const raw = {};
    columns.forEach((k, n) => k && (raw[k] = r[n] || ''));
    if (raw.alsoAccept) raw.alsoAccept = raw.alsoAccept.split('|');
    const w = cleanWord(raw);
    if (w.problem)
      return problems.push({ line: i + first + 1, word: tidy(raw.word || raw.russian, 60), problem: w.problem });
    w.set = tidy(raw.set, LONGEST.name);
    if (isId(raw.id)) w.id = raw.id;
    const key = sameWord(w.word),
      same = seen.get(key) || [];
    if (same.some((x) => identical(x, w))) return repeats++;
    seen.set(key, [...same, w]);
    words.push(w);
  });
  return { words, problems, repeats };
}

// ---------- Excel. An .xlsx file is a zip with XML inside.
async function unzip(buffer, wanted) {
  const v = new DataView(buffer),
    found = new Map();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const method = v.getUint16(at + 10, true),
      size = v.getUint32(at + 20, true),
      full = v.getUint32(at + 24, true),
      nameLength = v.getUint16(at + 28, true),
      start = v.getUint32(at + 42, true),
      name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!wanted.test(name) || full > 5e7) continue;
    const data = new Uint8Array(
      buffer,
      start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true),
      size,
    );
    found.set(
      name,
      method === 8
        ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
        : new TextDecoder().decode(data),
    );
  }
  return found;
}
const plainXml = (s) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
// The first sheet as rows of cells
async function readXlsx(buffer) {
  const files = await unzip(
      buffer,
      /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/,
    ),
    clean = (name) => (files.get(name) || '').replace(/<(\/?)\w+:/g, '<$1'), // some programs write <x:row>
    texts = [...clean('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) =>
      plainXml((m[1] || '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')),
    ),
    id = clean('xl/workbook.xml').match(/<sheet\b[^>]*?\b(?:\w+:)?id="([^"]+)"/)?.[1],
    link = [...clean('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].find((m) =>
      m[0].includes(`Id="${id}"`),
    ),
    target = link?.[0].match(/Target="([^"]+)"/)?.[1].replace(/^\/?(xl\/)?/, 'xl/'),
    sheet = files.has(target) ? target : [...files.keys()].filter((n) => n.includes('worksheets/')).sort()[0];
  if (!sheet) throw new Error('no sheet');
  const rows = [];
  for (const [, , inside] of clean(sheet).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row = [];
    for (const [, attributes, value] of (inside || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const column = attributes.match(/\br="([A-Z]+)\d+"/)?.[1],
        at = column ? [...column].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : row.length,
        type = attributes.match(/\bt="(\w+)"/)?.[1],
        raw = value?.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
      if (at > 60) continue;
      row[at] = type === 's' ? texts[+raw] : type === 'inlineStr' ? plainXml(value || '') : raw ? plainXml(raw) : '';
    }
    const full = Array.from(row, (x) => (x ?? '').trim());
    if (full.some((x) => x)) rows.push(full);
  }
  return rows;
}
