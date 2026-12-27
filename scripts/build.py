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
WORKER = ROOT / "sw.js"
PAGE = ROOT / "index.html"

COLUMNS = ["id", "set", "level", "word", "pos", "ipa", "russian", "definition", "example", "example_ru", "note", "picture", "also_accept"]
REQUIRED = ["word", "russian", "definition", "example", "example_ru"]
POS = {"n", "v", "adj", "adv", "conj", "prep", "pron", "phr", "say"}

errors, warnings = [], []


def read_text(path):
    raw = path.read_bytes()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        sys.exit(f"ERROR {path.name}: not saved as UTF-8. In Excel choose 'CSV UTF-8 (comma delimited)'.")


def read_words(folder=DATA):
    text = read_text(folder / "words.csv")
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


def check_words(rows, extra, set_ids, level_ids):
    words, seen, texts = [], {}, {}
    given = {r["id"] for r in rows if r["id"]}
    for r in rows:
        where = f"line {r['_line']} ({r['word'] or 'no word'})"
        for c in REQUIRED:
            if not r[c]:
                errors.append(f"{where}: '{c}' is empty")
        if r["set"] not in set_ids:
            errors.append(f"{where}: set '{r['set']}' is not in sets.json")
        if r["level"] not in level_ids:
            errors.append(f"{where}: level '{r['level']}' must be one of {level_ids}")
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
            "id": r["id"], "set": r["set"], "level": r["level"], "word": r["word"], "pos": r["pos"], "ipa": r["ipa"].strip("/"),
            "russian": r["russian"], "definition": r["definition"], "example": r["example"],
            "exampleRu": r["example_ru"], "note": r["note"], "picture": r["picture"],
        }
        also = [a.strip() for a in r["also_accept"].split("|") if a.strip()]
        if also:
            card["alsoAccept"] = also
        card.update({c: r[c] for c in extra if r.get(c)})
        words.append(card)
    return words


def read_verbs(words):
    """Irregular verbs. «|» separates forms that are both right, «/» forms for different persons (was / were)."""
    cards, verbs = {w["id"]: w for w in words}, []
    for row in csv.DictReader(read_text(DATA / "verbs.csv").splitlines()):
        r = {k: (v or "").strip() for k, v in row.items() if k}
        where = f"verbs.csv ({r['verb'] or 'no verb'})"
        for c in ("verb", "past", "participle", "past_example", "past_example_ru", "participle_example", "participle_example_ru"):
            if not r[c]:
                errors.append(f"{where}: '{c}' is empty")
        if (r["card"] or r["verb"]) not in cards:
            errors.append(f"{where}: there is no card '{r['card'] or r['verb']}' in words.csv")
        for form, example in (("past", "past_example"), ("participle", "participle_example")):
            gap = re.findall(r"\[([^\[\]]+)\]", r[example])
            if len(gap) != 1 or gap[0] not in re.split(r"\||/| ", r[form]):
                errors.append(f"{where}: '{example}' needs exactly one [{r[form]}]")
        if any(v["verb"] == r["verb"] for v in verbs):
            errors.append(f"{where}: this verb is there twice")
        verb = {"verb": r["verb"], "past": r["past"], "participle": r["participle"],
                "examples": [[r["past_example"], r["past_example_ru"]], [r["participle_example"], r["participle_example_ru"]]]}
        if r["card"]:
            verb["card"] = r["card"]
        verbs.append(verb)
    return verbs


def read_order(folder, words):
    """order.txt: ids in the order of learning, made by scripts/order.py. New words may be missing, removed ones are left out."""
    path, ids = folder / "order.txt", {w["id"] for w in words}
    if not path.exists():
        return []
    order = [i for i in read_text(path).split("\n") if i.strip() in ids]
    if len(order) < len(ids):
        warnings.append(f"{len(ids) - len(order)} words are not in order.txt, they come first in their level. Run scripts/order.py")
    return order


def read_course(folder):
    """One more course that comes with the app: course.json, levels.json, sets.json and words.csv in a folder of data/."""
    def load(name):
        return json.loads(read_text(folder / name))

    first, first_warning = len(errors), len(warnings)
    course, levels, sets = load("course.json"), load("levels.json"), load("sets.json")
    rows, extra = read_words(folder)
    words = check_words(rows, extra, check_sets(sets), check_levels(levels))
    for s in sets:
        if not any(w["set"] == s["id"] for w in words):
            errors.append(f"set '{s['id']}' has no words")
    check_removed(words, course["id"])
    order = read_order(folder, words)
    errors[first:] = [f"{folder.name}/ {e}" for e in errors[first:]]
    warnings[first_warning:] = [f"{folder.name}/ {w}" for w in warnings[first_warning:]]
    return {**course, "levels": levels, "sets": sets, "words": words, "order": order}


def topic_icons():
    listed = re.search(r"const TOPIC_ICONS = \{(.*?)\n\};", (ROOT / "js" / "icons.js").read_text("utf-8"), re.S)[1]
    return re.findall(r"^  '?([\w-]+)'?:", listed, re.M)


def check_sets(sets):
    ids = [s.get("id") for s in sets]
    for s in sets:
        name = s.get("name")
        if not s.get("id") or not isinstance(name, dict) or not name.get("en"):
            errors.append(f'sets.json: every topic needs id and "name": {{"en": ..., "ru": ...}}: {s}')
        if s.get("icon") not in topic_icons():
            errors.append(f"sets.json: {s.get('id')} has icon '{s.get('icon')}', choose one from TOPIC_ICONS in js/icons.js")
    for i in {i for i in ids if ids.count(i) > 1}:
        errors.append(f"sets.json: id '{i}' is used twice")
    return ids


def check_levels(levels):
    ids = [x.get("id") for x in levels]
    for x in levels:
        if not x.get("id") or not x.get("text", {}).get("en"):
            errors.append(f'levels.json: every level needs id and "text": {{"en": ..., "ru": ...}}: {x}')
        if not x.get("choose") and x.get("with") not in [y["id"] for y in levels if y.get("choose")]:
            errors.append(f"levels.json: {x.get('id')} can't be chosen, so 'with' must name a level that can")
    if not any(x.get("choose") and x.get("start") for x in levels):
        errors.append("levels.json: at least one level needs both 'choose' and 'start'")
    return ids


def check_removed(words, course=None):
    """A deleted or renamed id would silently lose learners' progress."""
    if not OUT.exists():
        return
    old = json.loads(OUT.read_text("utf-8"))
    if course:
        old = next((c for c in old.get("courses", []) if c["id"] == course), {"words": []})
    before = {w["id"] for w in old["words"]}
    allowed = {l.strip() for l in read_text(DATA / "removed_ids.txt").splitlines() if l.strip() and l[0] != "#"}
    for i in sorted(before - {w["id"] for w in words} - allowed):
        errors.append(f"id '{i}' disappeared, so learners would lose progress on it. Put it back, or add it to removed_ids.txt")


def check_sounds(data, words):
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

    def examples(items, where):
        return [example(x, where) for x in items]

    ids = set()

    def check_id(x):
        if not x.get("id") or x["id"] in ids:
            errors.append(f"sounds.json: id '{x.get('id')}' is missing or used twice")
        ids.add(x.get("id"))

    def with_pairs(x, where):
        if any(len(p) != 2 for p in x.get("pairs", [])):
            errors.append(f"{where}: every pair needs two words")
        return {"pairs": [examples(p, where) for p in x["pairs"]]} if "pairs" in x else {}

    chart, pages = [], []
    for g in data["chart"]:
        for x in g["sounds"]:
            check_id(x)
            where = f"sounds.json, {x.get('id')}"
            x.update(words=examples(x["words"], where), **with_pairs(x, where))
        chart.append(g)
    for page in data["pages"]:
        check_id(page)
        for x in page["rules"]:
            check_id(x)
            where = f"sounds.json, {x.get('id')}"
            for r in x["rules"]:
                r["words"] = examples(r["words"], where)
            x.update(with_pairs(x, where))
        pages.append(page)

    # Practice: a mistake here would mark a right answer as wrong, so the transcriptions are compared
    symbol = r"[ɜɑɔ]ːr|[eɪʊə]r|eɪ|aɪ|ɔɪ|aʊ|oʊ|tʃ|dʒ|[iuɑɔ]ː|[a-zæʌʊəɪθðŋʃʒɡ]"
    split = lambda ipa: re.findall(symbol, ipa)

    def contains(ipa, sound, end):
        a, b = split(ipa), split(sound)
        return a[-len(b):] == b if end else any(a[i:i + len(b)] == b for i in range(len(a)))

    def rhyme(ipa):  # from the last stressed vowel to the end
        a = split(re.split("ˈ", ipa)[-1])
        first = next((i for i, x in enumerate(a) if re.match("[iɪeæɑɔʊuʌəɜao]", x)), 0)
        return a[first:]

    practice = data["practice"]
    for x in practice["spelling"]:
        where = f"sounds.json, practice, spelling '{x['letters']}'"
        if x["page"] not in {p["id"] for p in pages}:
            errors.append(f"{where}: there is no page '{x['page']}'")
        for g in x["groups"]:
            g["words"] = examples(g["words"], where)
        for g in x["groups"]:
            for w in g["words"]:
                found = [h["sound"] for h in x["groups"] if contains(w[-1], h["sound"], x.get("end"))]
                if x.get("end") and "ɪ" + g["sound"] in found and g["sound"] not in ("ɪd", "ɪz"):
                    found = ["ɪ" + g["sound"]]
                if g["sound"] not in found or (len(found) > 1 and not x.get("end")):
                    errors.append(f"{where}: '{w[0]}' /{w[-1]}/ should have only /{g['sound']}/ of these sounds, found {found}")
    for key in ("rhymes", "hear"):
        practice[key] = [examples(x, f"sounds.json, practice, {key}") for x in practice[key]]
    for word, right, *wrong in practice["rhymes"]:
        if rhyme(word[1]) != rhyme(right[1]):
            errors.append(f"sounds.json, rhymes: {word} and {right} do not rhyme")
        for w in wrong:
            if rhyme(word[1]) == rhyme(w[1]):
                errors.append(f"sounds.json, rhymes: {w} rhymes with {word} too")
    for x in practice["hear"]:
        spoken = [w[1] if len(w) > 1 else w[0] for w in x]
        for w in x:
            if " " not in w[0] and w[0] not in practice["sentences"]:
                errors.append(f"sounds.json, sentences: there is no sentence for '{w[0]}'")
        if len(set(spoken)) < len(x):
            errors.append(f"sounds.json, hear: two answers sound the same: {x}")
    return {"alphabet": {**data["alphabet"], "confused": [examples(x, "alphabet") for x in data["alphabet"]["confused"]]},
            "chart": chart, "pages": pages, "practice": practice}


def load_json(name):
    try:
        return json.loads(read_text(DATA / name))
    except json.JSONDecodeError as e:
        sys.exit(f"ERROR {name}, line {e.lineno}: {e.msg}")


def stamp_page():
    """Add ?v=... to css, js and icon links, so phones load new files right after an update."""
    def stamp(m):
        digest = hashlib.sha256((ROOT / m[2]).read_bytes()).hexdigest()[:8]
        return f'{m[1]}="{m[2]}?v={digest}"'

    html = PAGE.read_text("utf-8")
    return re.sub(r'(href|src)="((?:js/)?[\w-]+\.(?:js|css|svg|png))(?:\?v=\w+)?"', stamp, html)


def stamp_worker(page):
    """Tell sw.js which files make up this version of the app. Any change in them gives a new version."""
    def digest(text):
        return hashlib.sha256(text.encode("utf-8")).hexdigest()[:8]

    files = [f"index.html?v={digest(page)}", f"content.json?v={digest(OUT.read_text('utf-8'))}"]
    files += dict.fromkeys(re.findall(r'(?:href|src)="((?:js/)?[\w-]+\.(?:js|css|svg|png)\?v=\w+)"', page))
    text = WORKER.read_text("utf-8")
    text = re.sub(r"const VERSION = '\w*';", f"const VERSION = '{digest(' '.join(files))}';", text)
    listed = "".join(f"\n  '{f}'," for f in files) + "\n"
    return re.sub(r"const FILES = \[[^\]]*\];", f"const FILES = [{listed}];", text)


def main():
    sets, sounds, levels = load_json("sets.json"), load_json("sounds.json"), load_json("levels.json")
    level_ids = check_levels(levels)
    set_ids = check_sets(sets)
    rows, extra = read_words()
    words = check_words(rows, extra, set_ids, level_ids)
    for i in set_ids:
        if not any(w["set"] == i for w in words):
            errors.append(f"set '{i}' has no words")
    check_removed(words)
    order = read_order(DATA, words)
    courses = [read_course(f.parent) for f in sorted(DATA.glob("*/course.json"))]
    verbs = read_verbs(words)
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
    for c in courses:
        print(f"OK: {len(c['words'])} words in the course {c['id']}")
    if "--check" in sys.argv:
        return

    def lines(items):  # one item per line, so Git shows exactly which words changed
        return "[\n" + ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in items) + "\n]"

    more = ",\n".join(
        json.dumps({k: c[k] for k in ("id", "name", "credit") if k in c}, ensure_ascii=False)[:-1]
        + f',"levels":{lines(c["levels"])},\n"sets":{lines(c["sets"])},\n"words":{lines(c["words"])},\n"order":{lines(c["order"])}}}' for c in courses)
    OUT.write_text(f'{{"levels":{lines(levels)},\n"sets":{lines(sets)},\n"synonyms":{lines(synonyms)},\n"sounds":{json.dumps(sounds, ensure_ascii=False, separators=(",", ":"))},\n"verbs":{lines(verbs)},\n"words":{lines(words)},\n"order":{lines(order)},\n"courses":[{more}]}}\n', "utf-8")
    page = stamp_page()
    PAGE.write_text(page, "utf-8")
    WORKER.write_text(stamp_worker(page), "utf-8")


if __name__ == "__main__":
    main()
