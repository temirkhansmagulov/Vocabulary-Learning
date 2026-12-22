"""Checks everything in data/ and builds content.json, which the app loads.

    python scripts/build.py          check and build
    python scripts/build.py --check  only check

If anything is wrong, nothing is written, so the live site keeps the last good version.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "content.json"
PAGE = ROOT / "words.html"

COLUMNS = ["id", "set", "word", "pos", "ipa", "russian", "definition", "example", "example_ru", "note", "picture", "also_accept"]
REQUIRED = ["word", "russian", "definition", "example", "example_ru"]
POS = {"n", "v", "adj", "adv", "conj", "prep", "pron", "phr"}
LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}

errors, warnings = [], []


def read_text(path):
    raw = path.read_bytes()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        sys.exit(f"ERROR {path.name}: not saved as UTF-8. In Excel choose 'CSV UTF-8 (comma delimited)'.")


def read_words():
    text = read_text(DATA / "words.csv")
    header = text.split("\n", 1)[0]
    delimiter = ";" if header.count(";") > header.count(",") else ","  # Russian Excel saves with ;
    reader = csv.DictReader(text.splitlines(), delimiter=delimiter)
    missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
    if missing:
        sys.exit(f"ERROR words.csv: missing columns {missing}")
    extra = [c for c in reader.fieldnames if c and c not in COLUMNS]  # new columns reach the app as they are
    rows = []
    for row in reader:
        clean = {k: (v or "").strip() for k, v in row.items() if isinstance(k, str) and k}
        if any(clean.values()):
            clean["_line"] = reader.line_num
            if None in row:
                errors.append(f"line {reader.line_num}: too many cells, put text with a comma in \"quotes\"")
            rows.append(clean)
    return rows, extra


def check_words(rows, extra, set_ids):
    words, seen, texts = [], {}, {}
    given = {r["id"] for r in rows if r["id"]}
    for r in rows:
        where = f"line {r['_line']} ({r['word'] or 'no word'})"
        for c in REQUIRED:
            if not r[c]:
                errors.append(f"{where}: '{c}' is empty")
        if r["set"] not in set_ids:
            errors.append(f"{where}: set '{r['set']}' is not in sets.json")
        if r["pos"] not in POS:
            errors.append(f"{where}: pos '{r['pos']}' must be one of {sorted(POS)}")
        if len(re.findall(r"\[[^\[\]]+\]", r["example"])) != 1 or r["example"].count("[") != 1:
            errors.append(f"{where}: the example needs exactly one [word in brackets]")
        if not r["id"]:
            if r["word"] in given or r["word"] in seen:
                errors.append(f"{where}: another card has this id, write a new one, for example '{r['word']}-{r['pos']}'")
            r["id"] = r["word"]
        if r["id"] in seen:
            errors.append(f"{where}: id '{r['id']}' is already on line {seen[r['id']]}")
        seen[r["id"]] = r["_line"]
        key = (r["word"].lower(), r["russian"].lower())
        if key in texts:
            warnings.append(f"{where}: same word and translation as line {texts[key]}, is it a copy?")
        texts[key] = r["_line"]
        if not r["ipa"] and r["word"]:
            try:
                from ipa import transcribe

                r["ipa"] = transcribe(r["word"]) or ""
            except ImportError:
                pass
            if r["ipa"]:
                warnings.append(f"{where}: transcription made automatically: /{r['ipa']}/, please check it")
            else:
                errors.append(f"{where}: 'ipa' is empty and could not be made automatically")
        card = {
            "id": r["id"], "set": r["set"], "word": r["word"], "pos": r["pos"], "ipa": r["ipa"].strip("/"),
            "russian": r["russian"], "definition": r["definition"], "example": r["example"],
            "exampleRu": r["example_ru"], "note": r["note"], "picture": r["picture"],
        }
        also = [a.strip() for a in r["also_accept"].split("|") if a.strip()]
        if also:
            card["alsoAccept"] = also
        card.update({c: r[c] for c in extra if r.get(c)})
        words.append(card)
    return words


def check_sets(sets):
    ids = [s.get("id") for s in sets]
    for s in sets:
        name = s.get("name")
        if not s.get("id") or not isinstance(name, dict) or not name.get("en") or s.get("level") not in LEVELS:
            errors.append(f'sets.json: every set needs id, "name": {{"en": ..., "ru": ...}} and level {sorted(LEVELS)}: {s}')
    for i in {i for i in ids if ids.count(i) > 1}:
        errors.append(f"sets.json: id '{i}' is used twice")
    return ids


def check_removed(words):
    """A deleted or renamed id would silently lose learners' progress."""
    if not OUT.exists():
        return
    before = {w["id"] for w in json.loads(OUT.read_text("utf-8"))["words"]}
    allowed = {l.strip() for l in read_text(DATA / "removed_ids.txt").splitlines() if l.strip() and l[0] != "#"}
    for i in sorted(before - {w["id"] for w in words} - allowed):
        errors.append(f"id '{i}' disappeared, so learners would lose progress on it. Put it back, or add it to removed_ids.txt")


def check_sounds(groups, words):
    """Every example gets a transcription: written after the word, or from words.csv, or from the dictionary."""
    known = {}
    for w in words:
        known.setdefault(w["word"].lower(), set()).add(w["ipa"])

    def example(text, where):
        m = re.fullmatch(r"(.+?)(?: /(.+)/)?", text)
        shown, ipa = m[1], m[2]
        plain = re.sub(r"[\[\]]", "", shown)
        if shown.count("[") != shown.count("]"):
            errors.append(f"{where}: brackets do not match in '{text}'")
        if not ipa and " " not in plain:
            found = known.get(plain.lower(), set())
            if len(found) == 1:
                ipa = next(iter(found))
            else:
                try:
                    from ipa import transcribe

                    ipa = transcribe(plain.replace("’", "'"))
                except ImportError:
                    pass
            if not ipa:
                errors.append(f"{where}: no transcription for '{plain}', write it after the word: {plain} /.../")
        return [shown, ipa] if ipa else [shown]

    ids, out = set(), []
    for g in groups:
        lessons = []
        for x in [g, *g["lessons"]]:
            if not x.get("id") or x["id"] in ids:
                errors.append(f"sounds.json: id '{x.get('id')}' is missing or used twice")
            ids.add(x.get("id"))
        for x in g["lessons"]:
            where = f"sounds.json, {x.get('id')}"
            if not x.get("tip", {}).get("en") or not (x.get("sound") or x.get("title", {}).get("en")):
                errors.append(f"{where}: needs a tip and a sound or a title")
            if x.get("sort") and (len(x["rules"]) < 2 or not all(r.get("name") for r in x["rules"])):
                errors.append(f"{where}: 'sort' needs two or more rules with names")
            if any(len(p) != 2 for p in x.get("pairs", [])):
                errors.append(f"{where}: every pair needs two words")
            lesson = dict(x)
            lesson["rules"] = [
                {k: [example(w, where) for w in v] if k in ("words", "test") else v for k, v in r.items()} for r in x["rules"]
            ]
            if "pairs" in x:
                lesson["pairs"] = [[example(w, where) for w in p] for p in x["pairs"]]
            lessons.append(lesson)
        out.append({"id": g["id"], "name": g["name"], "lessons": lessons})
    return out


def load_json(name):
    try:
        return json.loads(read_text(DATA / name))
    except json.JSONDecodeError as e:
        sys.exit(f"ERROR {name}, line {e.lineno}: {e.msg}")


def stamp_page():
    """Add ?v=... to css and js links, so phones load new files right after an update."""
    def stamp(m):
        digest = hashlib.sha256((ROOT / m[2]).read_bytes()).hexdigest()[:8]
        return f'{m[1]}="{m[2]}?v={digest}"'

    html = PAGE.read_text("utf-8")
    return re.sub(r'(href|src)="((?:js/)?[\w-]+\.(?:js|css))(?:\?v=\w+)?"', stamp, html)


def main():
    sets, sounds = load_json("sets.json"), load_json("sounds.json")
    set_ids = check_sets(sets)
    rows, extra = read_words()
    words = check_words(rows, extra, set_ids)
    for i in set_ids:
        if not any(w["set"] == i for w in words):
            errors.append(f"set '{i}' has no words")
    check_removed(words)
    sounds = check_sounds(sounds, words)
    synonyms = [[w.strip().lower() for w in l.split(",") if w.strip()]
                for l in read_text(DATA / "synonyms.txt").splitlines() if l.strip() and l[0] != "#"]

    for w in warnings:
        print("warning", w)
    if errors:
        print(f"\n{len(errors)} problem(s), nothing was changed:")
        for e in errors:
            print("ERROR", e)
        sys.exit(1)
    counts = ", ".join(f"{s['id']} {sum(w['set'] == s['id'] for w in words)}" for s in sets)
    print(f"OK: {len(words)} words in {len(sets)} sets ({counts})")
    if "--check" in sys.argv:
        return

    def lines(items):  # one item per line, so Git shows exactly which words changed
        return "[\n" + ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in items) + "\n]"

    OUT.write_text(f'{{"sets":{lines(sets)},\n"synonyms":{lines(synonyms)},\n"sounds":{lines(sounds)},\n"words":{lines(words)}}}\n', "utf-8")
    PAGE.write_text(stamp_page(), "utf-8")


if __name__ == "__main__":
    main()
