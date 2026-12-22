// Reading a backup file. Throws if it isn't a backup of this app.
async function readBackup(file) {
  const d = JSON.parse(await file.text());
  if (d?.app !== 'english-words' || !d.p || typeof d.p !== 'object' || Array.isArray(d.p))
    throw new Error('no backup inside');
  return d;
}
