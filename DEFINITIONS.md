# Definitions

One word, one meaning: in the interface, in the code and when we talk about the app. If a page needs a number, it uses the
definition from here and the function in the last column. It never counts in its own way.

To change a rule, change the code and this file together. `node tests/run.js` compares the numbers at the end of this file with the code.

## Two kinds of data

| Name | Meaning | Where |
|---|---|---|
| **State** | What each word is now. It can go down: a word can be forgotten or started again | `P`, `begun`, `used` |
| **History** | What the learner did on each day. It never changes afterwards | `L` (totals of a day), `answers` (every answer) |

So “63 new words this week” (history) and “7 words started” (state) can both be right. Totals are never saved, they are counted from
these two when a page opens.

## Words and courses

| Name | Meaning | Code |
|---|---|---|
| **Card** | One word with one translation in one course. A word in two courses has two cards | `WORDS` |
| **Identical cards** | Cards of different courses with the same spelling (without *to, a, an, the*), a common translation, and no different part of speech | `identical` |
| **Word** | A card together with its identical cards. It has one progress. My words and Today count words, the pages of courses and topics count cards | `linked`, `leads` |
| **Second meaning** | A card spelled like an earlier card, in the same course or another one, but with another meaning. It waits until the first one is known or a week old | `tooEarly` |
| **Goals** | The courses, levels and topics the learner has ticked. They decide only which new words come next | `fits` |
| **Waiting** | A word that fits the goals and has no progress | `waiting` |

## The life of a word

| Name | Meaning | Code |
|---|---|---|
| **Started** | It has progress, or its lesson is not finished | `isStarted` |
| **New** | Not started | `stage` |
| **Learning** | Started, and neither learned nor active | `stage` |
| **Learned** | It should stay in memory for `LEARNED_DAYS` or longer, or it was known from the start | `stage` |
| **Completed** topic or level | All its words at the chosen levels stay in memory for `LEARNED_DAYS` or longer, or were known. Using a word in the diary is not enough. New cards can open it again | `finished`, `isKept` |
| **Current level** | The first chosen level that still has new words. Its percentage is the started cards, the green part the learned ones | `levelNow` |
| **Active** | Started, and the learner has used it in the diary. It counts only as active, not as learned | `stage`, `used` |
| **Known** | The learner marked it as known without a lesson. A mistake in a review ends this | `P[id].known` |
| **Difficult** | Two or more mistakes in its lesson and no right review since then, or forgotten on at least two different days, with fewer than three right reviews in a row since then. It is still learning, learned or active | `isHard` |
| **Forgotten** | A wrong answer in a review. Mistakes in a lesson, in the speed review and in the practice of difficult words are not forgetting | `step` |
| **Memory** (stability) | Days until the chance to remember the word falls to 90% | `P[id].s` |
| **Due** | A started word whose day of review has come. Of the known words at most `KNOWN_A_DAY` come on one day | `due` |
| **Next review** | The first later day with due words. The card on Today shows it when nothing is left for today | `nextReview` |

The plant shows the memory of a word:

| Plant | Memory |
|---|---|
| **Seed** | The lesson is not finished |
| **Sprout** | Less than 7 days |
| **Stem** | From 7 days |
| **Bud** | From 14 days |
| **Flower** | From 21 days, the same as learned |
| **Check mark** | A known word |

A forgotten word loses two stages at most (`plant`).

## What the learner does

| Name | Meaning | Code |
|---|---|---|
| **Lesson** | New words, each through three steps: meet, meaning, build | `LESSON_STEPS` |
| **New word** in history | A word whose lesson was finished on that day. A word that was started again counts again, a known word doesn't count | `L[day].n` |
| **Put aside** | A word with `ENOUGH` mistakes in one lesson. It comes back the next day, from its card | `aside`, `begun[id].t` |
| **Skipped** | A new word that the learner didn't want now. It is still new and comes after all the other new words | `skipWord`, `begun[id].z` |
| **Review** | One graded answer to a due word, or a word finished in the practice of difficult words | `L[day].r` |
| **Games** in the last 7 days | Lessons, daily reviews, speed reviews and practices of difficult words that were finished. The words count also when the learner stopped halfway | `countGame`, `L[day]` |
| **Correct answers** | Right reviews out of all reviews. Lessons and the speed review don't count. Shown only in the report | `stats().pct` |
| **Speed review** | A game with started words, each once. It doesn't count as a review. After a mistake the word is due the next day | `SPEED` |
| **Daily plan** | New words a day, and all the due words | `opt.day`, `tasks` |
| **Study day** | A day with 10 answers (reviews, new words, verb forms), or with all the due words reviewed, or with all the new words of the plan, or with a finished practice of difficult words | `mark`, `counted` |
| **Weekly goal** | Study days a week. A past week keeps the goal it had | `goalOf` |
| **Long-term memory** | Right reviews out of the reviews of words that were not seen for `LONG_BREAK` days. Only in the report | `longMemory` |
| **Streak** | Study days in a row. Today counts as soon as it is a study day, and until then the streak goes on from yesterday | `streak` |

## What disappears

| Name | Meaning |
|---|---|
| **Start again** | The words are new again. Their state is deleted, the history stays |
| **Clear history** | The history is deleted: days, answers and the numbers made of them. The state of the words stays |
| **Example data** | Six months of invented study in its own storage. The real data is not read or changed while it is open, and closing it deletes only the example |
| **Delete a course** | Its cards leave the lessons. Words that another course has keep their progress there |
| **Undo, Recently deleted** | Brings back exactly what was there, for `KEEP_DAYS` days |

## Numbers

Checked by the tests.

| Name | Value |
|---|---|
| `PLANT_DAYS` | 7, 14, 21 |
| `LEARNED_DAYS` | 21 |
| `LONG_BREAK` | 21 |
| `LONG_NEEDS` | 10 |
| `CHECK_SIZE` | 20 |
| `KNOWN_A_DAY` | 5 |
| `ENOUGH` | 3 |
| `HARD_SIZE` | 6 |
| `HARD_NEEDS` | 3 |
| `LESSON_MISTAKES` | 2 |
| `SPEED.lives` | 3 |
| `SPEED.needs` | 20 |
| `STUDY_DAY` | 10 |
| `KEEP_DAYS` | 30 |
| `STEPS_BACK` | 10 |
