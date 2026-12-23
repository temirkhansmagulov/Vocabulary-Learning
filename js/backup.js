// Reading a progress backup: { app, kind: 'progress', format, at, user: { every key of KEYS }, answers, uses: [{ id, name, words }],
// own: [courses as in js/database.js] }
// It describes the learner. The courses are named in `uses`; their words are inside only if the learner asked for it.
const BACKUP_FORMAT = 3;
const isBackup = (d) =>
  d?.app === 'english-words' &&
  d.kind === 'progress' &&
  !!d.user?.p &&
  typeof d.user.p === 'object' &&
  !Array.isArray(d.user.p);

// Also returns a course file, so the app can offer to import it. Throws for anything else.
async function readBackup(file) {
  const d = JSON.parse(await file.text());
  if (d?.app === 'english-words' && d.format > BACKUP_FORMAT) throw new Error('newer');
  if (d?.app === 'english-words' && d.kind === 'course') return d;
  if (!isBackup(d) || d.format < BACKUP_FORMAT) throw new Error('no backup inside');
  return d;
}
