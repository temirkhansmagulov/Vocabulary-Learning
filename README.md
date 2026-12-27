# Söz

https://temirkhansmagulov.github.io/Vocabulary-Learning/

What the words of the app mean exactly (started, learned, due, study day…): [DEFINITIONS.md](DEFINITIONS.md). Why it is the way it is:
[DECISIONS.md](DECISIONS.md).

## Where things are

| To change | Edit |
|---|---|
| Words, translations, examples, pictures | `data/words.csv` |
| Irregular verbs: forms and practice sentences | `data/verbs.csv`. `\|` separates two right forms, `/` forms for different persons. `card` is needed only if the word's id differs from the verb |
| Other ready-made courses: IELTS Academic, Everyday English, Work and Study | `data/ielts/`, `data/everyday/`, `data/work/` |
| Topic names, icons and their order | `data/sets.json` |
| Levels: descriptions, and which ones learners can choose | `data/levels.json` |
| Synonyms that get a hint, not a mistake | `data/synonyms.txt` |
| Pronunciation pages and practice | `data/sounds.json` |
| Interface texts and languages | `js/i18n.js` |
| The Help page | `js/help.js` |
| Colors, color themes and layout | `style.css` (a new theme also goes in `THEMES` in `js/app.js` and `colours` in `js/i18n.js`) |
| Icons, their colors, drawings of word growth and status | `js/icons.js`; which button has which icon is in `BUTTONS` in `js/app.js`, topic icons are in `data/sets.json`. Emojis are only pictures of words |
| The PDF report | `js/report.js` |
| Word lists as a PDF | `js/print.js` |
| Ideas for the diary | `js/prompts.js` |
| Messages to the author (your Telegram) | `js/contact.js` |
| Courses: checking, updating, linking identical words, storage | `js/courses.js` |
| Reading CSV, Excel and pasted lists | `js/tables.js` |
| Reading backups | `js/backup.js` |
| Screens and lessons | `js/app.js` |
| Word lists, search and filters | `js/app.js`, from “слова: страницы”; the diary is there too |
| The lesson with new words: steps, order, answer options | `js/lesson.js` (screens in `js/app.js`, “new words”) |
| Practice of verb forms, -ed rules | `js/verbs.js` (screens in `js/app.js`, “verbs”) |
| What the Start button offers | `nextPart` in `js/app.js` |
| Answer checking | `js/answers.js` |
| Review schedule, long-term memory, advice about the plan | `js/memory.js` |
| Sounds after answers, confetti | `js/effects.js`; animations are at the end of `style.css` |
| How progress is saved | `js/storage.js`, courses and answers in `js/database.js` |
| Working without the internet | `sw.js` |

`content.json` and the list of files in `sw.js` are made automatically. Don't edit them.

## Changing words

1. Edit `data/words.csv` on GitHub, or download it, change it in Excel, Google Sheets or pandas, and upload it again.
   In Excel save it as **CSV UTF-8**.
2. Commit. In 1 to 3 minutes the **Actions** tab shows a green tick and the site is updated.
3. A red cross means there is a mistake. Open it to see the line number. The site keeps the last good version of the words.

### Columns

| Column | Meaning |
|---|---|
| `id` | Permanent name of the card. **Never change it**: learners' progress is linked to it. Leave it empty for a new word. If the same word already exists, write a new id such as `right-n` |
| `set` | The topic, an id from `data/sets.json` |
| `level` | `A1`, `A2`, `B1` or `B2`. It belongs to the card, so two meanings of a word can have different levels |
| `word` | The English word. Fixing its spelling is safe |
| `pos` | `n`, `v`, `adj`, `adv`, `conj`, `prep`, `pron`, `phr` (phrasal verb) or `say` (phrase) |
| `ipa` | American transcription. If empty, it is made automatically, so check it |
| `russian`, `definition` | Translation and an easy English definition |
| `example`, `example_ru` | One sentence with the word in `[brackets]`, and its translation |
| `note` | Useful phrases, opposites and warnings (optional). Forms of irregular verbs come from `data/verbs.csv` |
| `picture` | One emoji (optional) |
| `also_accept` | Other correct spellings, separated by `\|` (optional) |

You can add your own columns, for example `kazakh`. They reach `content.json`; `js/app.js` then has to show them.

### Where the words of the starter course come from

The words are chosen with the New General Service List (credit below), the 2,800 most common words of modern English. The cards
themselves were written for this app. A few words of the list have no card on purpose, such as *the* and *a*. Everyday
words that are too rare in texts for the list, such as *umbrella*, *sock* and *sunny*, were added by hand. The selection is shared
under CC BY-SA 4.0.

### The order of learning

`data/order.txt` (and `data/ielts/order.txt`) holds the ids in the order in which the app teaches them: common words first inside every
level, with the topics mixed. `scripts/order.py` makes it from the word frequencies of
[wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer (CC BY-SA 4.0; its data includes SUBTLEX by Marc Brysbaert et al. and
OpenSubtitles), so the order is shared under CC BY-SA 4.0 too. Run the script after adding many words, or move a line by hand.

### Ready-made courses

The starter course is in `data/`. Every folder in it with a `course.json` is one more course that comes with the app, off until the
learner turns it on. It has its own `levels.json`, `sets.json` and `words.csv` with the same columns. Rows added to `words.csv` reach
learners by themselves.

`data/ielts` is IELTS Academic: about 1,000 cards for the academic words, the common themes and the phrases of the exam. The words were
chosen with these lists, the cards were written for this app:

- Academic Keyword List: Paquot, M. (2010), *Academic Vocabulary in Learner Writing*, CC BY 4.0
- New Academic Word List and New General Service List: Browne, C., Culligan, B. and Phillips, J., newgeneralservicelist.com, CC BY-SA 4.0

The selection in `data/ielts` is therefore shared under CC BY-SA 4.0.

`data/everyday` is Everyday English: words and phrases for situations. It was written for this app without a word list. `"order": "file"`
in its `course.json` keeps the order of `words.csv` inside a situation. A new situation should end with something the learner can do,
such as “I can order food”. `data/work` is Work and Study, made in the same way: every phrase is in one section only, and the
words that other courses have too share their progress.

### Two meanings of one word

Make a second card when the Russian translation is a clearly different word (`tip`: чаевые, совет) or the pronunciation differs
(`close`). Keep one card for near translations. Give the new line its own `id`, for example `tip-advice`, and put it lower in the
file than the first meaning, usually in the set `second-meanings`. The app then does the rest: the second card waits a week after
the first, and cards with the same spelling link to each other.

### A new set

Add a line to `data/sets.json` with an icon from `TOPIC_ICONS` in `js/icons.js`, then use its `id` in the `set` column. A set can have any number of words. Learners study
topics in the order of the file.

### Deleting a word

Delete its line and add its `id` to `data/removed_ids.txt`. Without that the check stops, because learners lose progress on it.

### Batch changes with pandas

```python
import pandas as pd

words = pd.read_csv("data/words.csv", dtype=str, keep_default_na=False)
words.loc[words["set"] == "food", "note"] = words["note"].str.strip()
words.to_csv("data/words.csv", index=False, encoding="utf-8-sig")
```

## Changing the pronunciation pages

Everything is in `data/sounds.json`:

- `alphabet`: the letters, and names that are easy to confuse.
- `chart`: every sound with a tip, example words and `pairs` of similar words.
- `pages`: the rule pages. Each rule has a title, a tip and rows of words.
- `practice`: material for the exercises. `spelling` groups words by how the same letters sound, `rhymes` is a word, the right
  answer, then wrong ones, `hear` lists similar words, `sentences` has a sentence for each of them, `silent` is a word and its silent letter. Questions about stress and
  transcriptions are made from `words.csv`. The build compares transcriptions and stops if an answer would be wrong.

In any word, `"[th]ink"` highlights the letters in brackets, and `"gonna /ˈɡʌnə/"` sets the transcription by hand.
`"first": true` adds a star: difficult for Russian speakers.

## Working on your computer

```bash
python scripts/build.py          # check the data and build content.json
node tests/run.js                # test answers, the schedule and saved progress
python -m http.server 8000       # then open http://localhost:8000/
```

Opening `index.html` as a file does not work, because the page has to load `content.json`.

On the site, `sw.js` keeps all files on the learner's device, so the app works offline. A new version is loaded in the background,
and then the learner sees an Update button. On `localhost` this is off, so you always see your changes. To test it, use
http://127.0.0.1:8000/.

## Interface languages

The interface is in English, and learners can switch it to Russian at the top of the page. All texts are in `js/i18n.js`. To add a
language: add it to `LANGUAGES`, copy the `ru` block in `js/i18n.js` and translate it, then do the same in `js/help.js`, and add the
names in `data/sets.json` and the tips in `data/sounds.json`. The tests list anything that is missing. This changes only the
interface. Translations of the words are in `data/words.csv`.

## Opening a new level

A level with few words can wait: `"choose": false, "with": "B1"` in `data/levels.json` teaches its words together with B1. When there
are enough, change it to `"choose": true` and remove `"with"`, as was done for B2. `"start": true` marks the levels ticked for new learners.

## Courses and files

`content.json` is the starter course. Learners can change or delete it like any other course. Everything about courses stays in
their browser, in the database that `js/database.js` describes:

- `courses`: for each course the original (`base`) and the learner's changes (`mask`). The original is never changed. When you
  publish new words, they appear by themselves, words the learner edited keep the edited fields, and deleted words stay deleted.
- `answers`: every answer with its time, word, kind of question and result.
- `trash`: what was deleted in the last 30 days, and copies made before an import or a restored backup.

Two kinds of files leave the app, and they don't depend on each other:

- **A course** (`"kind": "course"`): words, topics and levels, nothing about the learner. It can be shared.
- **Progress** (`"kind": "progress"`): everything about the learner, in `user` and `answers`. `uses` names the courses. Their words are added in `own` only if the learner asks for it.

A course can also be saved as a CSV table with the columns of `data/words.csv`, so its rows can be copied into that file. The prompt that
learners give to an AI, and the order of its columns, are in `js/tables.js`.

Progress is linked to ids such as `english/borrow` (course/word). If a course is missing, its progress waits until the course is imported.
Identical words of different courses (same word, a common translation, no different part of speech) share progress. If the format of a file changes, raise `COURSE_FORMAT` or `BACKUP_FORMAT`.

## The letters l and I

In most fonts a small l and a capital I look the same. English words use a font with only these two letters, inside `style.css`. They
were cut out of [Inter](https://rsms.me/inter/) by Rasmus Andersson (SIL Open Font License 1.1), and the cut font keeps this license.

## Learners' progress

It stays in the browser on the learner's own phone and never reaches GitHub. Changing the site's address, or the ids of words,
makes that progress unavailable, so keep both the same.
