// Reading backups. The app saves one .json file, and also accepts a zip with that file inside.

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
