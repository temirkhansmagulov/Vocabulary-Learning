# Vocabulary Learning

- **Word cards:** https://temirkhansmagulov.github.io/Vocabulary-Learning/words.html
- **Speaking tutor:** https://temirkhansmagulov.github.io/Vocabulary-Learning/

## Where things are

| To change | Edit |
|---|---|
| Words, translations, examples, pictures | `data/words.csv` |
| Set names, levels and their order | `data/sets.json` |
| Synonyms that get a hint, not a mistake | `data/synonyms.txt` |
| Pronunciation lessons | `data/sounds.json` |
| Interface texts and languages | `js/i18n.js` |
| The Help page | `js/help.js` |
| Colours, colour themes and layout | `style.css` (a new theme also goes in `THEMES` in `js/app.js` and `colours` in `js/i18n.js`) |
| Emojis on buttons | `EMOJI` in `js/app.js`; topic pictures are `icon` in `data/sets.json` and `data/sounds.json` |
| The PDF report | `js/report.js` |
| Screens and lessons | `js/app.js` |
| Word lists, search and filters | `js/app.js`, from “слова: страницы” |
| Answer checking | `js/answers.js` |
| Revision schedule | `js/memory.js` |
| How progress is saved | `js/storage.js` |
| Speaking tutor | `index.html` |

`content.json` is made automatically from `data/`. Don't edit it.

## Changing words

1. Edit `data/words.csv` on GitHub, or download it, change it in Excel, Google Sheets or pandas, and upload it again.
   In Excel save it as **CSV UTF-8**.
2. Commit. In 1 to 3 minutes the **Actions** tab shows a green tick and the site is updated.
3. A red cross means there is a mistake. Open it to see the line number. The site keeps the last good version of the words.

### Columns

| Column | Meaning |
|---|---|
| `id` | Permanent name of the card. **Never change it**: learners' progress is linked to it. Leave it empty for a new word. If the same word already exists, write a new id such as `right-n` |
| `set` | An id from `data/sets.json` |
| `word` | The English word. Fixing its spelling is safe |
| `pos` | `n`, `v`, `adj`, `adv`, `conj`, `prep`, `pron` or `phr` (phrasal verb) |
| `ipa` | American transcription. If empty, it is made automatically, so check it |
| `russian`, `definition` | Translation and an easy English definition |
| `example`, `example_ru` | One sentence with the word in `[brackets]`, and its translation |
| `note` | Forms and phrases (optional) |
| `picture` | One emoji (optional) |
| `also_accept` | Other correct spellings, separated by `\|` (optional) |

You can add your own columns, for example `kazakh`. They reach `content.json`; `js/app.js` then has to show them.

### Two meanings of one word

Make a second card when the Russian translation is a clearly different word (`tip`: чаевые, совет) or the pronunciation differs
(`close`). Keep one card for near translations. Give the new line its own `id`, for example `tip-advice`, and put it lower in the
file than the first meaning, usually in the set `second-meanings`. The app then does the rest: the second card waits a week after
the first, and cards with the same spelling link to each other.

### A new set

Add a line to `data/sets.json`, then use its `id` in the `set` column. A set can have any number of words. Learners study
sets in the order of the file. `"shuffle": false` keeps the words of a set in file order.

### Deleting a word

Delete its line and add its `id` to `data/removed_ids.txt`. Without that the check stops, because learners lose progress on it.

### Batch changes with pandas

```python
import pandas as pd

words = pd.read_csv("data/words.csv", dtype=str, keep_default_na=False)
words.loc[words["set"] == "food", "note"] = words["note"].str.strip()
words.to_csv("data/words.csv", index=False, encoding="utf-8-sig")
```

## Changing pronunciation lessons

Each lesson in `data/sounds.json` has a permanent `id`, a `sound` or a `title`, a `tip`, and `rules` with example words.

- `"[th]ink"`: the letters in brackets are highlighted.
- `"gonna /ˈɡʌnə/"`: a transcription after the word replaces the automatic one. Phrases have none unless you write it.
- `pairs`: words that differ in one sound. They become a listening exercise.
- `"sort": true`: the exercise asks which rule a word follows. `test` holds extra words for it.
- `"first": true`: the lesson is marked “Important”.

## Working on your computer

```bash
python scripts/build.py          # check the data and build content.json
node tests/run.js                # test answers, the schedule and saved progress
python -m http.server 8000       # then open http://localhost:8000/words.html
```

Opening `words.html` as a file does not work, because the page has to load `content.json`.

## Interface languages

The interface is in English, and learners can switch it to Russian at the top of the page. All texts are in `js/i18n.js`. To add a
language: add it to `LANGUAGES`, copy the `ru` block in `js/i18n.js` and translate it, then do the same in `js/help.js`, and add the
names in `data/sets.json` and the tips in `data/sounds.json`. The tests list anything that is missing. This changes only the
interface. Translations of the words are in `data/words.csv`.

## Learners' progress

It stays in the browser on the learner's own phone and never reaches GitHub. Changing the site's address, or the ids of words,
makes that progress unavailable, so keep both the same.
