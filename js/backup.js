// The backup: a zip with the JSON the app needs, and a page for people. The app itself reads only the JSON.

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

// files: [[name, text]]. Nothing is compressed, so no library is needed.
function makeZip(files, date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    parts = [],
    list = [];
  let at = 0;
  const add = (to, ...pieces) => pieces.forEach((p) => to.push(p));
  const numbers = (pairs) => {
    const v = new DataView(new ArrayBuffer(pairs.reduce((n, [size]) => n + size, 0)));
    let i = 0;
    for (const [size, n] of pairs) {
      size === 2 ? v.setUint16(i, n, true) : v.setUint32(i, n, true);
      i += size;
    }
    return new Uint8Array(v.buffer);
  };
  for (const [name, text] of files) {
    const n = new TextEncoder().encode(name),
      data = new TextEncoder().encode(text),
      // version, UTF-8 names, stored, time, date, checksum, sizes, name length, no extra field
      common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc32(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]]; // prettier-ignore
    const head = numbers([[4, 0x04034b50], ...common]);
    add(parts, head, n, data);
    add(list, numbers([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += head.length + n.length + data.length;
  }
  const size = list.reduce((n, p) => n + p.length, 0);
  add(list, numbers([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])); // prettier-ignore
  return new Blob([...parts, ...list], { type: 'application/zip' });
}

// Returns [[name, text]] of the .json files. Also reads zips that a phone or computer packed again with compression.
async function jsonFromZip(buffer) {
  const v = new DataView(buffer),
    found = [];
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('damaged zip');
    const method = v.getUint16(at + 10, true),
      size = v.getUint32(at + 20, true),
      full = v.getUint32(at + 24, true),
      nameLength = v.getUint16(at + 28, true),
      start = v.getUint32(at + 42, true),
      name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    // __MACOSX/ holds a Mac's own notes about files; a real backup is far smaller than 50 MB
    if (!/\.json$/i.test(name) || name.startsWith('__MACOSX/') || full > 5e7) continue;
    const data = new Uint8Array(
      buffer,
      start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true),
      size,
    );
    if (method === 0) found.push([name, new TextDecoder().decode(data)]);
    else if (method === 8)
      found.push([
        name,
        await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(),
      ]);
  }
  return found;
}

const isBackup = (d) => d?.app === 'english-words' && !!d.p && typeof d.p === 'object' && !Array.isArray(d.p);

// Accepts the JSON or a zip that has it. Throws if there is no backup of this app inside.
async function readBackup(file) {
  const buffer = await file.arrayBuffer(),
    first = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength)),
    zip = first[0] === 0x50 && first[1] === 0x4b; // every zip starts with PK, whatever its name is
  const texts = zip ? await jsonFromZip(buffer) : [[file.name, new TextDecoder().decode(buffer)]];
  const good = [];
  for (const [, text] of texts)
    try {
      const d = JSON.parse(text.replace(/^\ufeff/, ''));
      if (isBackup(d)) good.push(d);
    } catch {}
  if (!good.length) throw new Error('no backup inside');
  return good.sort((a, b) => (b.at || 0) - (a.at || 0))[0];
}

// The page for people. Everything is written into it, because a saved page can't read a file next to it.
// d: { lang, name, date, accent, tint, tiles, history, calendar, days, goals, milestones, tests, words }
function backupPage(d) {
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
    most = Math.max(1, ...d.history.map((v) => v.n + v.r)),
    colour = { new: '#5b6a76', learning: '#945c00', learned: '#0b7345', active: '#6b3fb5' },
    greens = ['#eef2f4', '#b9ddcb', '#83c3a3', '#3f9f74', '#0b7345'];
  const rows = (list) => list.map(([a, b]) => `<tr><th scope="row">${e(a)}</th><td>${e(b)}</td></tr>`).join('');
  return `<!doctype html>
<html lang="${d.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(d.title)}, ${e(d.date)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#14202a;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header{background:${d.accent};color:#fff;padding:28px 0}
.w{max-width:860px;margin:auto;padding:0 18px}
h1{margin:0;font-size:30px;line-height:1.2}h2{font-size:22px;margin:34px 0 12px}p{margin:0}
.mut{color:#53636f}.small{font-size:14px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:22px}
.tiles div{background:#f3f6f8;border-radius:14px;padding:14px 16px}.tiles b{display:block;font-size:30px;line-height:1.2;color:${d.accent}}
.hist{display:flex;align-items:flex-end;gap:2%;text-align:center;font-size:12px;color:#53636f}.hist div{flex:1;min-width:0}.hist b{display:block;color:#14202a}
.hist i{display:flex;align-items:flex-end;background:${d.accent};border-radius:4px 4px 0 0;overflow:hidden;min-height:2px;margin:0 12%}.hist u{display:block;width:100%;background:#d98a00}
.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin:0 5px 0 12px}
.scroll{overflow-x:auto}.cal{border-collapse:separate;border-spacing:3px;font-size:11px}.cal td{min-width:25px;height:24px;border-radius:5px;text-align:center;padding:0}.cal th{font-weight:400;color:#53636f;text-align:left;white-space:nowrap;padding:0 4px 0 0}
table.t{border-collapse:collapse;width:100%}.t th,.t td{text-align:left;padding:9px 8px 9px 0;border-bottom:1px solid #dde4e9;vertical-align:top}.t thead th{font-size:14px;color:#53636f;white-space:nowrap}
.t tbody th{font-weight:600}.t small{display:block;color:#53636f;font-weight:400}
.chip{white-space:nowrap;font-weight:600;font-size:14px}
input{font:inherit;width:100%;padding:10px 12px;border:1.5px solid #c9d3da;border-radius:12px;margin-bottom:8px}
thead button{font:inherit;color:inherit;background:none;border:0;padding:4px 0;cursor:pointer;font-weight:700}
footer{margin:34px 0;padding:14px 16px;background:#f3f6f8;border-radius:14px}
tr[hidden]{display:none!important}tr{break-inside:avoid}h2{break-after:avoid}
@media screen and (max-width:640px){
#words,#words tbody{display:block}
#words thead tr{display:flex;flex-wrap:wrap;gap:0 16px}#words thead th{border:0;padding:4px 0}
#words tbody tr{display:grid;grid-template-columns:repeat(12,1fr);gap:2px 8px;padding:10px 0;border-bottom:1px solid #dde4e9}
#words tbody th,#words tbody td{border:0;padding:0}
#words tbody th{grid-column:span 5}#words tbody td:nth-child(2){grid-column:span 7}
#words tbody td:nth-child(3){grid-column:span 2;font-size:14px}#words tbody td:nth-child(4){grid-column:span 4}#words tbody td:nth-child(5){grid-column:span 6;font-size:14px;color:#53636f}
#words tbody td:nth-child(5)::before{content:'↻ '}}
@media print{input{display:none}body{font-size:13px}@page{margin:14mm}}
</style>
</head>
<body>
<header><div class="w"><h1>${e(d.title)}</h1><p>${e(d.date)}</p></div></header>
<main class="w">
<div class="tiles">${d.tiles.map(([n, label]) => `<div><b>${e(n)}</b>${e(label)}</div>`).join('')}</div>
<h2>${e(d.text.history)}</h2>
<div class="hist">${d.history
    .map((v) => {
      const all = v.n + v.r;
      return `<div><b>${all || '&nbsp;'}</b><i style="height:${Math.round((all / most) * 130)}px"><u style="height:${all ? Math.round((v.n / all) * 100) : 0}%"></u></i>${e(v.label)}<br>${e(v.second) || '&nbsp;'}</div>`;
    })
    .join('')}</div>
<p class="key small mut"><i style="background:${d.accent};margin-left:0"></i>${e(d.text.revised)}<i style="background:#d98a00"></i>${e(d.text.fresh)}</p>
<h2>${e(d.text.calendar)}</h2>
<div class="scroll"><table class="cal"><tr><th></th>${d.calendar.map((w) => `<th style="max-width:25px;overflow:visible">${e(w.month)}</th>`).join('')}</tr>${d.days
    .map(
      (name, k) =>
        `<tr><th scope="row">${e(name)}</th>${d.calendar
          .map((w) => {
            const v = w.days[k];
            return v
              ? `<td style="background:${greens[v.level]};color:${v.level > 2 ? '#fff' : '#14202a'}">${v.day}</td>`
              : '<td></td>';
          })
          .join('')}</tr>`,
    )
    .join('')}</table></div>
<h2>${e(d.text.goals)}</h2><table class="t"><tbody>${rows(d.goals)}</tbody></table>
<h2>${e(d.text.milestones)}</h2><table class="t"><tbody>${rows(d.milestones)}</tbody></table>
${d.tests.length ? `<h2>${e(d.text.tests)}</h2><table class="t"><tbody>${rows(d.tests)}</tbody></table>` : ''}
<h2>${e(d.text.words)} (${d.words.length})</h2>
${
  d.words.length
    ? `<div id="find"></div><table class="t" id="words"><thead><tr>${d.text.columns.map((c) => `<th scope="col">${e(c)}</th>`).join('')}</tr></thead><tbody>${d.words
        .map(
          (c) =>
            `<tr><th scope="row" data-s="${e(c.word.toLowerCase())}" lang="en">${e(c.word)}<small>/${e(c.ipa)}/</small></th><td data-s="${e(c.russian.toLowerCase())}">${e(c.russian)}<small>${e(c.topic)}</small></td><td data-s="${e(c.level)}">${e(c.level)}</td><td data-s="${c.order}"><span class="chip" style="color:${colour[c.stage]}">${e(c.status)}</span></td><td data-s="${c.due}">${e(c.next)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : `<p class="mut">${e(d.text.none)}</p>`
}
<footer class="small">${e(d.text.note)}</footer>
</main>
<script>
// Search and sorting. Where a preview switches scripts off, the plain table stays.
(function(){
var t=document.getElementById('words');if(!t)return;
var body=t.tBodies[0],rows=[].slice.call(body.rows),last=-1,up=1;
var i=document.createElement('input');i.type='search';i.placeholder=${JSON.stringify(d.text.search).replace(/</g, '\\u003c')};i.setAttribute('aria-label',i.placeholder);
i.oninput=function(){var q=i.value.trim().toLowerCase();rows.forEach(function(r){r.hidden=q&&r.textContent.toLowerCase().indexOf(q)<0})};
document.getElementById('find').appendChild(i);
[].forEach.call(t.tHead.rows[0].cells,function(h,n){
var b=document.createElement('button'),name=h.textContent;b.textContent=name+' ↕';h.textContent='';h.appendChild(b);
b.onclick=function(){up=last===n?-up:1;last=n;
[].forEach.call(t.tHead.querySelectorAll('button'),function(x){x.textContent=x.textContent.slice(0,-1)+'↕'});b.textContent=name+(up>0?' ↑':' ↓');
rows.sort(function(a,c){var x=a.cells[n].dataset.s,y=c.cells[n].dataset.s;return up*(n>2?x-y:x.localeCompare(y))}).forEach(function(r){body.appendChild(r)})}});
})();
</script>
</body>
</html>`;
}
