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
  set: /^(set|topic|тема|раздел|unit|category|категория)$/,
  level: /^(level|уровень)$/,
  word: /^(word|words|english|term|front|слово|английский|english word|en)$/,
  pos: /^(pos|part of speech|часть речи|type)$/,
  ipa: /^(ipa|transcription|транскрипция|pronunciation)$/,
  russian: /^(russian|translation|meaning|back|перевод|русский|значение|ru)$/,
  definition: /^(definition|определение|english meaning|english definition)$/,
  example: /^(example|sentence|пример)$/,
  exampleRu:
    /^(example_ru|exampleru|example ru|example translation|перевод примера|translation of the example|example in russian|sentence translation)$/,
  note: /^(note|notes|заметка|примечание)$/,
  picture: /^(picture|emoji|картинка|эмодзи)$/,
  alsoAccept: /^(also_accept|alsoaccept)$/,
};
// ['Word', 'Перевод'] -> ['word', 'russian'], or null if these are not column names
function readHeader(row) {
  const names = row.map((x) => Object.keys(HEADERS).find((k) => HEADERS[k].test(x.trim().toLowerCase())) || '');
  return names.includes('word') && names.includes('russian') ? names : null;
}

// The order of columns that the prompt for an AI asks for
const AI_COLUMNS = {
  word: 'word',
  russian: 'translation',
  pos: 'part of speech',
  ipa: 'transcription',
  definition: 'definition',
  example: 'example',
  exampleRu: 'example translation',
  set: 'topic',
  level: 'level',
  picture: 'emoji',
  note: 'note',
};
const promptRules = (
  level,
) => `Give me only a table in a code block, without any text before or after it. One word on each line, with | between the columns, in this order:
${Object.values(AI_COLUMNS).join(' | ')}

Rules:
- translation: the most common meaning of the word, in Russian. Two or three close translations can go together, with commas.
- part of speech: n, v, adj, adv, prep, conj, pron, phr (phrasal verb) or say (phrase)
- transcription: American, IPA, without slashes
- definition: short and in very simple English, without the word itself
- example: one natural sentence that ${level} learners understand, with the word in [square brackets]
- example translation: natural Russian
- topic: one or two words in English. Use the same few topics for all the words.
- level: A1, A2, B1, B2, C1 or C2
- emoji: one emoji that shows the meaning, or nothing if no emoji fits
- note: in Russian, and only if Russian speakers often make a mistake with this word
- If you are not sure about something, leave that place empty but keep the |.`;
// words: what the learner typed, or cards that need more fields
const aiPrompt = (words, level) =>
  `I am learning English and I speak Russian. Make vocabulary cards for my words.

${promptRules(level)}

My words:
${words.trim()}`;
const aiFillPrompt = (cards, level) =>
  `I am learning English and I speak Russian. My vocabulary cards have empty fields. Fill them in for the words below. Keep the word and its translation exactly as I wrote them, and use this meaning in the example.

${promptRules(level)}

My words:
${cards.map((c) => `${c.word} | ${c.russian}`).join('\n')}`;

// Some phones paste a whole table as one line. Its rows are found by what is inside: an English word, then its translation.
const POS_CELL = /^(n|v|adj|adv|prep|conj|pron|phr|say|noun|verb|adjective|adverb)\.?$/i;
function unfold(line) {
  const c = line.split('|').map((x) => x.trim()),
    known = (x) => Object.values(HEADERS).some((re) => re.test(x.toLowerCase())),
    isDash = (x) => /^:?-{2,}:?$/.test(x),
    english = (x) => /[a-z]/i.test(x || '') && !/[а-яё]/i.test(x),
    russian = (x) => /[а-яё]/i.test(x || ''),
    edges = c[0] === ''; // | a | b | | c | d |: an empty cell between two rows
  let i = edges ? 1 : 0;
  const header = [];
  while (known(c[i] || '')) header.push(c[i++]);
  // without the edges the last name and the first word are in one cell: note deadline
  const last = !edges && header.length && (c[i] || '').match(/^(\S+)\s+(.+)$/);
  if (last && known(last[1])) {
    header.push(last[1]);
    c[i] = last[2];
  }
  let size = header.length;
  if (size < 2) {
    const n = c.indexOf('', 1) - 1;
    size = edges && n > 1 && (c.length - 1) % (n + 1) === 0 ? n : Object.keys(AI_COLUMNS).length;
  }
  const rows = size === header.length ? [header] : [];
  const starts = (k) => english(c[k]) && russian(c[k + 1]);
  while (i < c.length) {
    if (c[i] === '' || isDash(c[i]) || !starts(i)) {
      i++;
      continue;
    }
    if (edges) {
      let end = i + size;
      // a cell is missing: the next word begins earlier
      for (let k = i + 2; k <= end; k++) if (c[k - 1] === '' && starts(k) && POS_CELL.test(c[k + 2])) end = k - 1;
      rows.push(c.slice(i, end));
      i = end + 1;
    } else {
      const row = c.slice(i, i + size);
      i += size;
      const glued = i < c.length && row.at(-1).match(/^(.*?[^a-z'’ -])?\s*([a-z][a-z'’ -]*)$/i);
      if (glued) {
        row[size - 1] = (glued[1] || '').trim();
        c[--i] = glued[2];
      }
      rows.push(row);
    }
  }
  return rows.map((r) => `| ${r.join(' | ')} |`);
}

// A table with | between the columns, as chats with an AI write it. Other lines round the table are skipped.
function splitPipes(text) {
  text = text
    .split(/\r?\n/)
    .flatMap((s) => (s.split('|').length > Object.keys(AI_COLUMNS).length + 3 ? unfold(s) : s))
    .join('\n');
  const rows = text
    .split(/\r?\n/)
    .filter((s) => s.includes('|'))
    .map((s) => s.trim().replace(/^(\d+[.)]|[-*•])\s+(?=[^|]*\|)/, ''))
    .map((s) => (s.startsWith('|') ? s.slice(1).replace(/\|$/, '') : s).split('|').map((x) => x.trim()))
    .filter((r) => r.filter((x) => x).length > 1 && !r.every((x) => /^:?-*:?$/.test(x)));
  const lines = text.split(/\r?\n/).filter((s) => s.trim()).length;
  return rows.length > 1 || rows.length === lines ? rows : [];
}

// Finds what separates the columns. A dash works for lists such as «apple – яблоко».
function parseTable(text) {
  text = text
    .replace(/^\ufeff/, '')
    .replace(/\\\|/g, '/')
    .replace(/\\([[\]()*_#+.!~`>-])/g, '$1') // Markdown writes \[word\]
    .trim();
  if (!text) return [];
  const filled = (rows) => rows.filter((r) => r.some((x) => x));
  for (const s of ['\t', ';', ',']) {
    const rows = filled(splitTable(text, s));
    if (readHeader(rows[0])) return rows;
  }
  const table = splitPipes(text);
  if (table.length) return table;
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
    if (Math.max(...body.map((r) => r.length)) > 5) columns = Object.keys(AI_COLUMNS);
    // the translation came first
    if (share(0, /[а-яё]/i) > 0.6 && share(1, /[a-z]/i) > 0.6 && share(1, /[а-яё]/i) < 0.3)
      columns = [columns[1], columns[0], ...columns.slice(2)];
  }
  const words = [],
    problems = [],
    seen = new Map();
  let repeats = 0;
  body.forEach((r, i) => {
    const raw = {};
    columns.forEach((k, n) => k && (raw[k] = r[n] || ''));
    // numbers, bullets and **bold** from a list or a chat
    for (const k of ['word', 'russian'])
      if (raw[k]) raw[k] = raw[k].replace(/^(\d+[.)]|[-*•])\s+/, '').replace(/\*\*/g, '');
    if (raw.example) raw.example = raw.example.replace(/\*\*(.+?)\*\*/, raw.example.includes('[') ? '$1' : '[$1]');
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

// ---------- saving a course as a table with the columns of data/words.csv. Excel and Google Sheets open it.
const CSV_COLUMNS = {
  id: 'id',
  set: 'set',
  level: 'level',
  word: 'word',
  pos: 'pos',
  ipa: 'ipa',
  russian: 'russian',
  definition: 'definition',
  example: 'example',
  exampleRu: 'example_ru',
  note: 'note',
  picture: 'picture',
  alsoAccept: 'also_accept',
};
function courseToCsv(course) {
  const topic = (id) => {
    const name = course.sets.find((s) => s.id === id)?.name;
    return typeof name === 'string' && name ? name : id;
  };
  const cell = (x) => (/[",\r\n]|^\s|\s$/.test(x) ? `"${x.replace(/"/g, '""')}"` : x),
    row = (w) =>
      Object.keys(CSV_COLUMNS).map((k) =>
        cell(k === 'set' ? topic(w.set) : k === 'alsoAccept' ? (w.alsoAccept || []).join('|') : String(w[k] ?? '')),
      );
  // the mark at the start tells Excel that this is UTF-8
  return (
    '\ufeff' + [Object.values(CSV_COLUMNS), ...course.words.map(row)].map((r) => r.join(',')).join('\r\n') + '\r\n'
  );
}
