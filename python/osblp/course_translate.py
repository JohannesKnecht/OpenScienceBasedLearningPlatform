"""Translate a finished course and let a second run compare every text with the original.

`start` writes a run folder. `course_run run` answers its requests like those of any other course.
`apply` stores the result in content/de. Each entry keeps a short hash of its English text, so a later
change of the original shows the English text again until the entry is renewed. Small lessons are told
as a whole. Each one keeps the stamp of its English version in content/de/steps.
"""
import argparse
from collections import Counter
import hashlib
from itertools import islice
import json
from pathlib import Path
import re
import shutil

from . import figures, lesson_texts, steps
from .course_run import PROMPTS, Run
from .course_steps import builds_on
from .course_text import PROGRAM, fail, programs, tables
from .curriculum import compile_file, encode_curriculum
from .term_records import locate

# Every field that a learner reads. All others hold IDs, links or numbers.
TEXT = {"title", "caseTitle", "shortTitle", "tagline", "description", "entry", "summary", "objective", "outcome", "lesson", "task",
        "solution", "primer", "insight", "prompt", "check", "checks", "steps", "cards", "term", "meaning", "question", "answer", "body",
        "checkpoint", "instruction", "label", "result", "alternative", "options", "correctAnswer", "correctOrder", "placeholder",
        "explanation", "front", "back", "wrong"}
ANSWERS = {"answers", "acceptedAnswers"}
BRANCH = {"units", "tutorial", "review", "challenges", "parts", "sections", "definitions", "workedExamples", "trace", "items", "application"}
SIZE = 24_000
CATALOG = "catalog"  # Everything that a list of courses shows, and the single cards
HEAD = {"degreeModules": ("title", "outcome", "caseTitle"), "courses": ("title", "tagline", "description"), "modules": ("title", "summary")}
COMMENT = re.compile(r"[ ]*(?:#|//|--).*")
FIXED = re.compile(r"(```.*?```|`[^`\n]*`|\$[^$]*\$|^\|[^\n]*\|[ ]*$)", re.S | re.M)
SERIES = re.compile(r"(?<![\w,./])(?<!; )(\d+(?:\.\d{3})*(?:; \d+(?:\.\d{3})*)+ (?:und|oder) \d+(?:\.\d{3})*)(?![\w/]|[,.]\d|; \d)")


def digest(value):
    return hashlib.sha256((value if isinstance(value, str) else "\n".join(value)).encode()).hexdigest()[:8]


def load(repo):
    """All courses with the texts that a learner reads."""
    return json.loads(encode_curriculum(compile_file(repo / "content/workspace.json", learner=True)))


def walk(value, path, key=""):
    """Yield the way to each text and the text itself. A list entry is named by its ID or its position."""
    if isinstance(value, str):
        if key in TEXT and re.search(r"[^\W\d_]", value):
            yield path, value
    elif isinstance(value, list):
        if key in ANSWERS:
            if any(re.search(r"[^\W\d_]{2}", x) for x in value):
                yield path, value
            return
        for i, item in enumerate(value):
            yield from walk(item, f"{path}/{item['id'] if isinstance(item, dict) and 'id' in item else i}", key)
    elif isinstance(value, dict):
        for name, item in value.items():
            if name in TEXT or name in ANSWERS or name in BRANCH:
                yield from walk(item, f"{path}/{name}", name)


def owned(document, course):
    """All rows of one course, as the app loads them: way, text and the lesson they belong to."""
    if course == CATALOG:
        for key in ("tracks", "flashcards"):
            for row in document[key]:
                if row.get("kind") != "translation":
                    for path, text in walk(row, f"{key}/{row['id']}"):
                        yield path, text, f"{key}/{row['id']}"
        for key, names in HEAD.items():
            for row in document[key]:
                for path, text in walk({k: row[k] for k in names if k in row}, f"{key}/{row['id']}"):
                    yield path, text, f"{key}/{row['id']}"
        return
    head = {f"{key}/{row['id']}/{name}" for key, names in HEAD.items() for row in document[key] for name in names}
    for path, text, place in body(document, course):
        if path not in head:
            yield path, text, place


def body(document, course):
    """The lessons, exercises and cards of one course."""
    for row in document["degreeModules"]:
        if row["id"] == course:
            for path, text in walk(row, f"degreeModules/{course}"):
                parts = path.split("/")
                yield path, text, "/".join(parts[2:4]) if parts[2] in {"units", "challenges"} and len(parts) > 4 else ""
    modules = {m["id"] for m in document["modules"] if m["courseId"] == course}
    if not modules:
        return
    lessons = {row["id"]: row for row in document["lessons"] if row["moduleId"] in modules}
    home = {skill: key for key, row in lessons.items() for skill in row["skillIds"]}
    for key in ("courses", "modules", "lessons", "skills", "assessments"):
        for row in document[key]:
            if key == "assessments":
                # A placement test holds one question per lesson.
                for path, text in walk({k: v for k, v in row.items() if k != "items"}, f"{key}/{row['id']}"):
                    if (row["skillIds"] or [""])[0] in home:
                        yield path, text, home[row["skillIds"][0]]
                for item in row["items"]:
                    if item["skillId"] in home:
                        for path, text in walk(item, f"{key}/{row['id']}/items/{item['id']}"):
                            yield path, text, home[item["skillId"]]
            elif row["id"] in {"courses": {course}, "modules": modules, "lessons": lessons, "skills": home}[key]:
                for path, text in walk(row, f"{key}/{row['id']}"):
                    yield path, text, row["id"] if key == "lessons" else home[row["id"]] if key == "skills" else ""
    if (row := document.get("warmup")) and row["skillId"] in home:
        for path, text in walk(row, "warmup"):
            yield path, text, home[row["skillId"]]


def groups(rows):
    """Equal texts are translated once. Neighbouring lessons share a request, and a lesson is never split."""
    places, first = {}, {}
    for path, text, place in rows:
        key = "\n".join(text) if isinstance(text, list) else text
        if (key, type(text)) not in first:
            first[key, type(text)] = path
            places.setdefault(place, {})[path] = text
    out, size = [], SIZE
    for part in places.values():
        length = sum(len(k) // 2 + len(str(v)) for k, v in part.items())
        if size + length > SIZE:
            out.append({})
            size = 0
        out[-1].update(part)
        size += length
    return out


def digits(text):
    """Numbers without their separators, because 2.5 becomes 2,5 and 1,024 becomes 1.024 or 1024."""
    return Counter(re.findall(r"\d+", re.sub(r"(?<=\d)(?:\{,\}|[.,\u202f\u00a0]|\\,)(?=\d{3}(?!\d))", "", text)))


def formulas(text):
    plain = re.sub(r"\\(?:text|mathrm|operatorname|textbf|textit)\s*\{[^{}]*\}", "T", text)
    # A German list or interval separates its numbers with semicolons.
    return Counter(re.sub(r"\s|\{,\}|\\[,;]|[,;]|(?<=\d)\.(?=\d)", "", x) for x in re.findall(r"\$([^$]+)\$", plain))


def compare(path, old, new):
    """Hard and soft findings that need no knowledge of the language."""
    if isinstance(old, list):
        good = isinstance(new, list) and all(isinstance(x, str) and 0 < len(x) <= 120 and "$" not in x for x in new)
        return ([] if good else [f"{path}: give a list of short spellings"]), []
    if not isinstance(new, str) or not new.strip():
        return [f"{path}: the text is missing"], []
    hard, soft = [], []
    if [COMMENT.sub("", x) for x in PROGRAM.findall(old)] != [COMMENT.sub("", x) for x in PROGRAM.findall(new)]:
        hard.append(f"{path}: a program changed, only its comments get translated")
    hard += [f"{path}: {x}" for x in programs(new)]
    old, new = PROGRAM.sub("", old), PROGRAM.sub("", new)
    if Counter(re.findall(r"`[^`\n]+`", old)) != Counter(re.findall(r"`[^`\n]+`", new)):
        soft.append(f"{path}: the code in backticks differs from the original")
    if formulas(old) != formulas(new):
        soft.append(f"{path}: a formula differs from the original")
    if digits(old) != digits(new):
        soft.append(f"{path}: the numbers differ from the original")
    rows = lambda text: [line.count("|") for line in text.split("\n") if re.fullmatch(r"\|.*\|\s*", line)]
    if rows(old) != rows(new):
        hard.append(f"{path}: a table lost its rows or cells")
    if not any(tables(old)):  # an absolute value such as |x| outside a formula is no table
        hard += [f"{path}: {x}" for x in tables(new)]
    if old == new and len(old.split()) > 6 and "`" not in old:
        soft.append(f"{path}: this text is still English")
    return hard, soft


def series(text):
    """Whole numbers in a sentence keep their commas, as in 1, 2 und 5 Euro. Formulas, code, tables and decimal numbers stay."""
    if isinstance(text, list):
        return text
    parts = FIXED.split(text)
    return "".join(part if n % 2 else SERIES.sub(lambda m: m[0].replace(";", ","), part) for n, part in enumerate(parts))


class Translation(Run):
    """Terms first, then all lessons at the same time, then an independent comparison."""

    def advance(self):
        rows, small = [tuple(row) for row in self.scope["texts"]], self.scope.get("small", {})
        about = {"Course": self.scope["title"]}
        names = self.scope["terms"]

        def named(reply):
            lost = [t for t in names if not str(reply["terms"].get(t, "")).strip()]
            return fail([f"give a German word for {t}" for t in lost])
        own = self.ask("words", "translate-terms", {**about, "Fixed words": {k: v for k, v in self.scope["known"].items() if k in names}, "Terms": names}, named)["terms"] if names else {}
        terms = {**self.scope["known"], **own}

        def fixed(*texts):
            """The technical terms in these texts with their German word."""
            text = "\n".join(texts)
            low = text.casefold()
            return {k: v for k, v in terms.items() if k.casefold() in low and locate({"term": k}, text) is not None}

        def one(item):
            at, part = item
            # A reply repeats only the number of a text. The whole way made up to a third of a reply.
            ways = {str(n): path for n, path in enumerate(part, 1)}
            part = {n: part[path] for n, path in ways.items()}
            places = {n: path.removeprefix(f"degreeModules/{self.course}/") for n, path in ways.items()}
            data = {**about, "Fixed words": fixed(*("\n".join(x) if isinstance(x, list) else x for x in part.values())),
                    "Texts": {n: [places[n], text] for n, text in part.items()}}

            def check(reply):
                errors = [f"unknown or missing text: {x}" for x in sorted(set(reply) ^ set(part))]
                return fail(errors + [x for n in part.keys() & reply.keys() for x in compare(n, part[n], reply[n])[0]])
            german = dict(self.ask(f"part-{at:03}", "translate", data, check))
            # The reviewer looks at these points. A second translation of the whole part would cost far more.
            noted = [x for n in part for x in compare(n, part[n], german[n])[1]]

            def reviewed(reply):
                for f in reply["faults"]:
                    f["at"] = str(f["at"])
                bad = [f"unknown text: {f['at']}" for f in reply["faults"] if f["at"] not in part]
                for f in reply["faults"]:
                    if f["at"] in part:
                        bad += compare(f["at"], part[f["at"]], f["better"])[0]
                return fail(bad)
            pairs = {n: [places[n], part[n], german[n]] for n in part}
            found = self.ask(f"part-{at:03}-check", "translate-check", {
                **about, "Fixed words": data["Fixed words"], "Points that a program noticed": noted or "none", "Texts": pairs}, reviewed)["faults"]
            for f in found:
                german[str(f["at"])] = f["better"]
            return {ways[n]: series(text) for n, text in german.items()}

        def told(item):
            """Small lessons as a whole. What a learner sees, taps and types has to fit together on each screen."""
            at, keys = item
            group = [small[k] for k in keys]
            shown, english = lesson_texts.numbered(group)
            data = {**about, "Fixed words": fixed(*("\n".join(x) if isinstance(x, list) else x for x in english.values())),
                    "Lessons": [{**({"lesson about": small[k]["about"]} if "about" in small[k] else {}), **x} for k, x in zip(keys, shown)]}

            def check(reply):
                errors = [f"unknown or missing text: {x}" for x in sorted(set(reply) ^ set(english))]
                errors = errors or [x for n in english for x in compare(n, english[n], reply[n])[0]]
                if not errors:
                    new = lesson_texts.told(group, reply)
                    errors = [f"{x} ({k})" for k, *pair in zip(keys, group, new) for x in lesson_texts.faults(*pair)] or unread(keys, group, new)
                return fail(errors)
            german = dict(self.ask(f"part-small-{at:03}", "translate-steps", data, check))
            noted = [x for n in english for x in compare(n, english[n], german[n])[1]]

            def better(reply):
                return {**german, **{str(f["at"]): f["better"] for f in reply["faults"]}}
            found = self.ask(f"part-small-{at:03}-check", "translate-steps-check", {
                **about, "Fixed words": data["Fixed words"], "Points that a program noticed": noted or "none",
                "Lessons": lesson_texts.side_by_side(group, english, german)}, lambda reply: check(better(reply)))
            german = {n: series(text) for n, text in better(found).items()}
            return {k: {"of": old["checked"], **new} for k, old, new in zip(keys, group, lesson_texts.told(group, german))}
        done = self.each([(one, x) for x in enumerate(groups(rows))] + [(told, x) for x in enumerate(packets(small))], lambda job: job[0](job[1]))
        lessons = {k: v for part in done for k, v in part.items() if k in small}
        merged = {k: v for part in done for k, v in part.items() if k not in small}
        # An option and the correct answer are the same words. They got one translation, so the app can compare them.
        words = {(type(text), "\n".join(text) if isinstance(text, list) else text): merged[path] for path, text, _ in rows if path in merged}
        texts = {path: [digest(text), words[type(text), "\n".join(text) if isinstance(text, list) else text]] for path, text, _ in rows}
        result = {"terms": {t: terms[t] for t in names}, "texts": texts, "small": lessons}
        (self.root / "draft.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        (self.root / "open.json").write_text(json.dumps(self.open, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def unread(keys, english, german):
    """What nobody could read in a German picture or formula although the English one is clear."""
    def spots(rows):
        found = figures.drawn([{"id": k, **row} for k, row in zip(keys, rows)])
        return {(k, x.rsplit(": ", 1)[0]): x for k, points in found.items() for x in points}
    have = spots(english)
    return [f"{figures.advice(x)} ({k})" for (k, spot), x in spots(german).items() if (k, spot) not in have]


def packets(small):
    """The keys of neighbouring small lessons that share a request."""
    out, size = [], SIZE
    for key, row in small.items():
        length = len(json.dumps(row, ensure_ascii=False))
        if size + length > SIZE:
            out.append([])
            size = 0
        out[-1].append(key)
        size += length
    return out


def small_lessons(repo, course):
    """All small lessons of a course in their order. The last one of each row belongs to the published lesson, whose own texts stand elsewhere."""
    out = {}
    for key, entry in stored(repo / "content/steps", course).items():
        out |= {f"{key}/{row['id']}": row for row in entry["steps"]}
        out[key] = {k: v for k, v in entry.items() if k != "steps"}
    return out


def untold(repo, course):
    """The small lessons without a German version of their present state."""
    have = stored(repo / "content/de/steps", course)
    return {k: row for k, row in small_lessons(repo, course).items() if have.get(k, {}).get("of") != row["checked"]}


def stored(folder, course):
    path = folder / f"{course}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def missing(document, folder, course):
    have = stored(folder, course)
    return [(p, t, at) for p, t, at in owned(document, course) if have.get(p, [""])[0] != digest(t)]


def vocabulary(repo, document, course):
    """The technical terms that this course teaches, each with its explanation, and the German words that are fixed so far.

    One word can mean two things: power is Potenz in a course on calculation and Leistung in one on electricity. So only the course itself
    and the courses that it builds on count, and terms.json holds a second meaning under the name of its course."""
    words = stored(repo / "content/de", "terms")
    part = {m["id"]: m["courseId"] for m in document["modules"]}
    # The oldest courses name a lesson or a skill without the course in front of it.
    home = {key: part[x["moduleId"]] for x in document["lessons"] for key in (x["id"], *x["skillIds"])}
    needs, below, todo = builds_on(document), {course}, [course]
    while todo:
        fresh = needs.get(todo.pop(), set()) - below
        below |= fresh
        todo += fresh
    own, known = {}, {}

    def meet(owner, term, sentence):
        if owner not in below or not re.search(r"[^\W\d_]", term):
            return
        if owner == course:
            own[term] = sentence
        if word := words.get(f"{owner}:{term}") or words.get(term):
            known[term] = word if owner == course or term not in known else known[term]
    for row in json.loads((repo / "content/terminology.json").read_text(encoding="utf-8"))["concepts"]:
        meet(home.get(row["introducedBy"]) or row["introducedBy"].split(":")[0], row["term"], row["evidence"])
    for owner in below:
        for entry in stored(repo / "content/steps", owner).values():
            for word, sentence in steps.taught(entry).items():
                meet(owner, word, sentence)
    return dict(sorted(own.items())), known


def begin(root, repo, course, limit=None, *, topic=None):
    if topic is not None and limit is not None:
        raise ValueError("choose a topic or a number of small lessons")
    if limit is not None and limit < 1:
        raise ValueError("--small must be a positive number of lessons")
    document = load(repo)
    folder = repo / "content/de"
    row = next((r for key in ("degreeModules", "courses") for r in document[key] if r["id"] == course), None)
    if course == CATALOG:
        row = {"title": "Names of all fields and courses, and single flashcards"}
    if not row:
        raise ValueError(f"unknown course: {course}")
    texts = missing(document, folder, course) if limit is None else []
    small = untold(repo, course)
    if topic is not None:
        if topic not in stored(repo / "content/steps", course):
            raise ValueError(f"unknown topic in {course}: {topic}")
        small = {k: v for k, v in small.items() if k.partition("/")[0] == topic}
        # A regular lesson and a degree module give their topic different paths.
        owner = f"units/{topic}" if "units" in row else topic
        texts = [item for item in texts if item[2] == owner]
    terms, known = vocabulary(repo, document, course) if course != CATALOG else ({}, {k: v for k, v in stored(folder, "terms").items() if ":" not in k})
    if limit is not None:
        small = dict(islice(small.items(), limit))
    if limit is not None or topic is not None:
        # Keep the words this batch teaches or uses, including terms introduced in an earlier lesson.
        _, english = lesson_texts.numbered(small.values())
        sample = [*english.values(), *(t for _, t, _ in texts)]
        text = "\n".join(t if isinstance(t, str) else " ".join(t) for t in sample)
        taught = {word for lesson in small.values() for word in lesson["teaches"]}
        terms = {k: v for k, v in terms.items() if k in taught or locate({"term": k}, text) is not None}
    shown = "\n".join([*(t if isinstance(t, str) else " ".join(t) for _, t, _ in texts), json.dumps(small, ensure_ascii=False), *terms]).casefold()
    # The screens of a published lesson lead to its task, which stands with the other texts of the course.
    modules = {m["id"] for m in document["modules"] if m["courseId"] == course}
    titles = {u["id"]: u["title"] for u in [*(row.get("units") or []), *(x for x in document["lessons"] if x["moduleId"] in modules)]}
    small = {k: v if "/" in k else {"about": titles[k], **v} for k, v in small.items()}
    for name in ("requests", "replies"):
        (root / name).mkdir(parents=True, exist_ok=True)
    # A better prompt must not order finished parts again.
    shutil.copytree(PROMPTS, root / "prompts", dirs_exist_ok=True, ignore=lambda _, names: [n for n in names if not n.startswith("translate")])
    (root / "scope.json").write_text(json.dumps({
        "course": course, "language": "de", "repository": str(repo.resolve()), "title": row["title"],
        "texts": texts, "small": small, "terms": terms,
        "known": {k: v for k, v in known.items() if k.casefold() in shown}}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def apply(root, repo):
    scope, draft = (json.loads((root / f"{n}.json").read_text(encoding="utf-8")) for n in ("scope", "draft"))
    folder = repo / "content/de"
    folder.mkdir(exist_ok=True)
    document = load(repo)
    live = {p: digest(t) for p, t, _ in owned(document, scope["course"])}
    rows = {**stored(folder, scope["course"]), **draft["texts"]}
    write(folder / f"{scope['course']}.json", {p: rows[p] for p in live if p in rows and rows[p][0] == live[p]})
    words = stored(folder, "terms")
    for term, word in draft["terms"].items():
        if words.setdefault(term, word) != word or f"{scope['course']}:{term}" in words:
            words[f"{scope['course']}:{term}"] = word
    write(folder / "terms.json", dict(sorted(words.items())))
    if lessons := small_lessons(repo, scope["course"]):
        (folder / "steps").mkdir(exist_ok=True)
        rows = {**stored(folder / "steps", scope["course"]), **draft.get("small", {})}
        write(folder / f"steps/{scope['course']}.json", {k: rows[k] for k, row in lessons.items() if rows.get(k, {}).get("of") == row["checked"]})


def shelve(workspace, root):
    """Put a finished translation into the workspace and say how many places need a look."""
    apply(root, workspace.parents[1])
    left = root / "open.json"
    (root / "installed").touch()
    return f"installed with {len(json.loads(left.read_text(encoding='utf-8'))) if left.exists() else 0} open points"


def write(path, value):
    """One entry per line keeps the files small and their changes readable."""
    lines = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}" for k, v in value.items())
    path.write_text("{\n" + lines + "\n}\n", encoding="utf-8")


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = cli.add_subparsers(dest="action", required=True)
    for name in ("start", "apply"):
        one = sub.add_parser(name)
        one.add_argument("dir", type=Path)
        one.add_argument("repository", type=Path)
        if name == "start":
            one.add_argument("course")
            batch = one.add_mutually_exclusive_group()
            batch.add_argument("--topic", metavar="ID", help="Translate missing small lessons and companion texts of a single topic")
            batch.add_argument("-n", "--small", type=int, metavar="N", help="Translate only the next N missing or changed small lessons")
    sub.add_parser("status").add_argument("repository", type=Path)
    args = cli.parse_args(argv)
    if args.action == "start":
        try:
            begin(args.dir, args.repository, args.course, args.small, topic=args.topic)
        except ValueError as error:
            cli.error(str(error))
    elif args.action == "apply":
        apply(args.dir, args.repository)
    else:
        document = load(args.repository)
        for row in [{"id": CATALOG}, *document["courses"], *document["degreeModules"]]:
            total, left = len(list(owned(document, row["id"]))), len(missing(document, args.repository / "content/de", row["id"]))
            small, open_ = len(small_lessons(args.repository, row["id"])), len(untold(args.repository, row["id"]))
            print(f"{row['id']}\t{total - left} of {total} texts" + (f"\t{small - open_} of {small} small lessons" if small else ""))


if __name__ == "__main__":
    main()
