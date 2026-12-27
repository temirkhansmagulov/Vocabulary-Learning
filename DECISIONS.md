# Decisions

Why the app is the way it is. What the words mean is in [DEFINITIONS.md](DEFINITIONS.md), where things are in the code is in the
[README](README.md).

Add an entry when a choice could reasonably have been different: what was chosen, why, and what was tried or rejected. Newest first
in every section. When a decision changes, don't delete the old one, write what replaced it.

## Principles

1. **Never lose the learner's progress by surprise.** Everything that deletes can be undone, and nothing touches more than its name says.
2. **Every activity can end, and there is always a way out.** No endless rounds, no screen without a way back.
3. **One word, one meaning, one place in the code** that decides it. Totals are counted, never saved.
4. **The learner decides, the default suits a beginner.** Most people never open the settings.
5. **Fewer buttons.** A feature stays if we can name a real person who would miss it.
6. **Compact, but not fanatically so.** Saving space must help the learner.
7. **No guilt.** No withering plants, no points for coming back. The streak is only on the Progress page, and nothing is said when it ends.
8. **Emojis are pictures of words.** Everything else has line icons from one file.

## Learning

| Decision | Why | Rejected |
|---|---|---|
| After three mistakes a word is left for the next day (Dec 2026) | A lesson could go on forever. More tries on the same day stop helping, a night in between does | A limit on the number of questions: it would cut off words that go well |
| An unfinished lesson can be continued, started again, or left for other words. The big button continues without asking (Dec 2026) | People could not get rid of a lesson they didn't want | Dropping it silently |
| Known words are checked once, unless the learner chooses to keep reviewing or never ask. Five a day at most (Dec 2026) | A word that looks familiar is often not known. Words marked in one evening must not all come back together | Leaving them out completely, reviewing them forever, asking after every tap |
| A word with two mistakes in its lesson is difficult until its first right review. The practice opens at three words (Dec 2026) | It was locked for weeks, exactly when a beginner makes the most mistakes. The learner expected the mistakes of a lesson to count | Only words forgotten on two days, from five words |
| Clothes, weather, animals and looks are in the starter course although they are not among the 2,800 common words (Dec 2026) | “Sock” is rare in texts, but every beginner needs it | |
| Work and Study has six sections and mostly phrases, B1–B2 (Dec 2026) | Most single words for work were already in the other courses. Somebody with an interview needs only that section | A course for every profession. Beginners and seniors apart: the level of English is a different thing. Medical and legal English: a nearly right translation is dangerous |
| Everyday English is a course of situations, about half of it phrases (Dec 2026) | In a café “Can we get the check” helps more than ten nouns. The learner ticks only the situations they need | Medical, business and tech English: few people need them, and somebody has to check the Russian |
| A new word can be skipped: it goes to the end of the list and stays new (Dec 2026) | “I already know it” brings the word back for a check and counts it. Some words are simply not needed now | Hiding it for some days: it would come back again and again |
| “Skip” is in the quick check too (Dec 2026) | A learner marked useless words as known to get rid of them. Then they came back in reviews, and the number of known words was wrong | |
| New words: common ones first inside a level, with the topics mixed (Dec 2026) | They are met more often, so they pay back sooner | A random order. By frequency alone the first lesson was “to, and, of, in”. Machine learning: there is no shared data to learn from |
| The speed review asks each word once and ends when there are no more (Dec 2026) | Repeating the same words had no meaning, and the score said nothing | Going round until the lives are gone |
| A forgotten word loses two stages of its plant at most (Dec 2026) | It is learned again faster than a new word | Back to the seed |
| A lesson has three steps: meet, meaning, build. Listening and writing come in the reviews | A new word needs a few easy successes first | All kinds of questions on the first day |
| Two meanings of a word are two cards, and the second waits a week | Together they get mixed up | One card with all the meanings |

## Courses and progress

| Decision | Why | Rejected |
|---|---|---|
| A course can't be started again on its own (Dec 2026) | One word, some words or everything are enough. After a break the reviews adapt by themselves | A reset button next to “Delete course”. It also deleted the progress of other courses, because their words are linked |
| The history can be cleared without touching the words, and brought back for 30 days (Dec 2026) | After trying the app out, the numbers of the first days say nothing. It is the opposite of starting words again | Only “Start over”, which deletes everything |
| Example data has its own storage and a yellow line on every page (Dec 2026) | It shows how the app looks after six months. Invented words must never mix with a learner's real ones | Adding it to the real data and taking it out again |
| No “Make a copy” (Dec 2026) | The original of a ready-made course is always kept, and a copy has the same progress, so it only filled the list | |
| Identical words of different courses share progress | A word is learned once, not once in every course. A learner can unlink a word | Separate progress for every course |
| When a course is deleted, words that another course has keep their progress there (Dec 2026) | See principle 1 | |
| A pasted table is read by its content, not only by its lines (Dec 2026) | Phones paste a table from an AI as one line | Asking the learner to fix it |
| All progress stays on the device, without accounts | It is free, private and works offline. The price: the learner has to save a copy | A server with a login |
| The backup is about the learner, a course file is about the words | A course can be shared without showing anyone's progress | One file for everything |

## Screens

| Decision | Why | Rejected |
|---|---|---|
| New learners begin in Russian, and one tap on RU changes it to English (Dec 2026) | A beginner has to understand where to tap. Everybody who can use the translations reads Russian | English for everyone. The language of the phone: many people have an English phone and still need help |
| The advice of the quick check is on its first card. The “i” opens or hides it on every card (Dec 2026) | It has to be read once, or people mark half-known words as known. After that it is in the way | Hidden from the start: few people tap an “i”. Open on one card only: it would close while the learner is still reading other cards |
| The quick check has 20 words and ends on Today, not in a lesson (Dec 2026) | A lesson right after a test feels hard, and 50 words were too many for a first visit. The other known words are marked in the lessons. Whoever wants can go on in rounds of 20. On Today the learner sees what there is and chooses when to begin | Going straight to the first lesson |
| English words have their own l and I, everything else keeps the font of the phone (Dec 2026) | “I'd like” could not be built: the two letters looked the same. Two letters weigh 1 KB | A whole new font: slower to load, and it would change every page |
| Answers are right under the word, at the top of the screen (Dec 2026) | With a gap the eyes run around the page | Tried on the same evening: the whole card at the bottom, the word in the middle, the word at the top with the answers at the bottom |
| Irregular verbs: after an answer the question stays, and the forms appear under it (Dec 2026) | The learner sees the right form next to the chosen one, and the eyes stay where they are | A separate screen with the answer, where the options disappeared |
| Buttons that are tapped once per screen, such as Start, are at the bottom | They are under the thumb | |
| After a lesson there is a page with the results and two buttons (Dec 2026) | A clear end, then one obvious next step | A window over Today, which has to be closed first |
| Today: new words and speed review above, daily review and difficult words below, always in this order (Dec 2026) | The lower two are often empty. Buttons that jump around are hard to find | An order that depends on the day |
| Last 7 days shows how many times each activity was finished, in the same grid as on Today. Counted since December 24, 2026 | The speed review was nowhere, and “86 new words” looked like 86 different words. The words are in History | A list with games and words, tried on the same morning |
| No tiles above the activities of the last 7 days (Dec 2026) | Correct answers are empty until the first reviews, and This week already shows the study days | |
| Milestones are about days: the streak, study days and weekly goals. Long-term memory is only in the report (Dec 2026) | Learned and active words are in My words. Long-term memory was empty for the first weeks | Milestones for learned and active words |
| When there is nothing to review, the card says when the next words come and how many (Dec 2026) | “Nothing today” after a day of learning looked like a mistake | A separate line on the page |
| Speed review is red, difficult words are amber (Dec 2026) | Red goes with the clock and the lives | Two reddish cards |
| My words is on the Progress page, under the same name (Dec 2026) | It is about the learner, while Words is a dictionary. One name for the summary and the list | A card on the Words page |
| “Write the word you hear” can play the word in its example sentence (Dec 2026) | The voice of a phone says “pool” and “cool” almost alike. In life people understand such words from the sentence | Leaving out such words: too many short words differ in one sound |
| “What do you hear?” has the sentence button too, with its own sentences in `data/sounds.json` (Dec 2026) | Words like “fin” and “tin” are in no course. The sentences are short, and only one of the four words makes sense in each | Using the examples of the courses: about a quarter of these words have none, and some examples fit another answer too |
| The kinds of sound practice are on the first page of Sounds (Dec 2026) | One tap less | A separate page to choose from |
| Back in every exercise, up to ten steps in lessons and reviews (Dec 2026) | A wrong tap must not count | Undo in some places only |
| The timer stops where it is after an answer (Dec 2026) | An empty bar looked as if the time had run out | |
| Messages can be swiped or tapped away (Dec 2026) | They covered buttons | Letting taps through to what is under them |
| Answers are in rows, not in a 2×2 grid | Many translations would need three or more lines | |
| One level with its percentage on Today and after a lesson, plants that grew after a lesson, “Completed” on topics (Dec 2026) | The learner could not see how far they are. One level, because 48 words of 4,000 look like nothing | Points, a performance level, more badges: they reward tapping or say nothing |
| Three color themes: Söz, Blue and Green (Dec 2026). Söz has the colors of the logo and is the default. Violet, Pink and Orange became Söz, Teal became Green | Six were too many next to the brand colors. Violet looked like Söz, Teal like Green, Orange like a mistake | Only one theme |

## Not decided yet

- Progress: move My words up.
- Help: a short list “What the app can do” at the top.
- Later: a grammar app with modal verbs, a listening mode.
