"""Puts the words of the courses that come with the app in the order of learning: common words first, topics mixed.

    pip install wordfreq
    python scripts/order.py

Writes order.txt next to every words.csv, one id a line. Run it by hand after adding many words. A word that is not in the file
still works: the app shows it first in its level. scripts/build.py copies the order into content.json.

The scores are Zipf frequencies from wordfreq (Robyn Speer, CC BY-SA 4.0), so the order is shared under CC BY-SA 4.0 too.
"""
import csv
import json
from collections import defaultdict
from pathlib import Path

from wordfreq import zipf_frequency

DATA = Path(__file__).resolve().parent.parent / "data"
APART = 15  # words with nearly the same meaning or the same root are at least this far from each other
SAME_TOPIC = 4  # so many words in a row come from different topics, if there are enough
NOT_FIRST = {"sex", "sexual"}  # very common on the internet, but not what a lesson should begin with
BLOCKS = [  # these words belong together, in this order
    "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(),
    "January February March April May June July August September October November December".split(),
]


def score(row, seen):
    value = zipf_frequency(row["word"], "en")
    # wordfreq knows single words only: for a phrase it guesses from the parts, and far too much
    if " " in row["word"] or "-" in row["word"]:
        value -= 1.5
    # the frequency belongs mostly to the first meaning
    if row["word"].lower() in seen:
        value -= 1
    seen.add(row["word"].lower())
    if row["word"] in NOT_FIRST:
        value -= 1
    return value


def root(word):
    word = word.lower()
    return word[:5] if len(word) >= 6 and " " not in word else word


def file_order(rows, levels):
    """For situations: the order of words.csv inside a topic, the topics in turn. Course.json says "order": "file"."""
    result = []
    for level in levels:
        topics = defaultdict(list)
        for r in rows:
            if r["level"] == level:
                topics[r["set"]].append(r["id"])
        longest = max(map(len, topics.values()), default=0)
        result += [ids[i] for i in range(longest) for ids in topics.values() if i < len(ids)]
    return result


def order(rows, levels, same):
    """rows of words.csv -> ids"""
    seen = set()
    scores = {r["id"]: score(r, seen) for r in rows}
    for block in BLOCKS:
        ids = [r["id"] for name in block for r in rows if r["word"] == name and r["set"] == "numbers"]
        if ids:
            mean = sum(scores[i] for i in ids) / len(ids)
            for place, i in enumerate(ids):
                scores[i] = mean - place / 1000
    result = []
    for level in levels:
        topics = defaultdict(list)
        for r in rows:
            if r["level"] == level:
                topics[r["set"]].append(r)
        by_score = sorted((r for words in topics.values() for r in words), key=lambda r: -scores[r["id"]])
        overall = {r["id"]: place / len(by_score) for place, r in enumerate(by_score)}
        # Half of the place comes from the whole level, half from the topic. By the level alone the first lessons would be
        # "to, and, of, in", by the topic alone "yes" would be last, because its topic is full of even more common words.
        left = []
        for words in topics.values():
            words.sort(key=lambda r: -scores[r["id"]])
            left += [(overall[r["id"]] + place / len(words), r["id"], r) for place, r in enumerate(words)]
        left.sort(key=lambda x: x[:2])
        left = [r for *_, r in left]
        placed = []
        while left:
            near = placed[-APART:]
            meanings = {m for r in near for m in same.get(r["word"], ())}
            roots = {root(r["word"]) for r in near}
            last = {r["set"] for r in placed[-SAME_TOPIC:]}
            apart = [r for r in left[:80] if r["word"] not in meanings and root(r["word"]) not in roots]
            best = next((r for r in apart if r["set"] not in last), None) or (apart or left)[0]
            placed.append(best)
            left.remove(best)
        result += [r["id"] for r in placed]
    return result


def main():
    same = defaultdict(set)
    for line in (DATA / "synonyms.txt").read_text("utf-8").splitlines():
        group = [w.strip() for w in line.replace(";", ",").split(",") if w.strip()]
        for word in group:
            same[word].update(w for w in group if w != word)
    for folder in [DATA, *sorted(p.parent for p in DATA.glob("*/course.json"))]:
        rows = list(csv.DictReader((folder / "words.csv").read_text("utf-8-sig").splitlines()))
        levels = [x["id"] for x in json.loads((folder / "levels.json").read_text("utf-8"))]
        course = folder / "course.json"
        by_file = course.exists() and json.loads(course.read_text("utf-8")).get("order") == "file"
        ids = file_order(rows, levels) if by_file else order(rows, levels, same)
        assert sorted(ids) == sorted(r["id"] for r in rows), folder
        (folder / "order.txt").write_text("\n".join(ids) + "\n", "utf-8")
        print(folder.name, len(ids))


if __name__ == "__main__":
    main()
