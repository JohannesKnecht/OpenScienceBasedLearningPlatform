"""Check stored term extractions with fixed rules. A model proposes rows once; CI never calls one.

Each row names a technical term of one lesson and settles it in exactly one way:
an exact explaining quote here, a quote from an earlier lesson, or a short note.
"""
import argparse
from bisect import bisect_right
from collections import defaultdict
from functools import cached_property, lru_cache
from itertools import accumulate
import json
from pathlib import Path
import re

from .audit import digest
from .curriculum import compile_file
from .graph import prerequisite_closure
from .language import START
from .path_terms import path_blocks, phrase, token_line

RECORDS, LEGACY = "term-records.json", "unrecorded-lessons.json"
ROW = {"term", "aliases", "quote", "from", "note"}
SENTENCE = re.compile(r"(?<=[.?!])\s+")


class Lessons:
    """The teaching passages, their prerequisites and a stamp of everything the learner reads."""
    def __init__(self, catalog):
        self.graph, blocks = path_blocks(catalog)
        self.known = {k: set(v) for k, v in prerequisite_closure(self.graph).items()}
        self.blocks = {}
        for block in blocks:
            self.blocks.setdefault(block.node, []).append(block)
        self.plain = {n: "\n".join(lowered(b.text) for b in rows) for n, rows in self.blocks.items()}
        self.nodes = [n for n, rows in self.blocks.items() if any(b.teaches for b in rows)]
        self.stamps = {n: digest([[b.field, b.text] for b in self.blocks[n]])[:12] for n in self.nodes}
        # In small steps each new word has its own screen, and a strict reader has met every other word. Only later lessons quote them.
        self.divided = {lesson["id"] for lesson in catalog["lessons"] if "steps" in lesson} | {
            f"{course['id']}:{unit['id']}" for course in catalog.get("degreeModules", []) for unit in course.get("units", []) if "steps" in unit}

    @cached_property
    def index(self):
        """The lessons that contain a word. A term can only stand in a lesson that contains its first word."""
        out = defaultdict(set)
        for node, rows in self.blocks.items():
            for word in set().union(*(vocabulary(b.text) for b in rows)):
                out[word].add(node)
        return out

    def users(self, nodes, row):
        """Those of the given lessons that use a term."""
        places = set()
        for name in filter(str.strip, (row["term"], *row.get("aliases", []))):
            word = START.match(name.strip())[0].casefold()
            for form in (word, f"{word}s", f"{word}es"):
                places |= self.index.get(form, set())
        return {n for n in nodes & places if self.first_use(n, row) is not None}

    @cached_property
    def whole(self):
        """Each lesson as one text with and without formulas and code, and where its passages start."""
        out = {}
        for node, rows in self.blocks.items():
            starts = list(accumulate((len(b.text) + 1 for b in rows), initial=0))[:-1]
            out[node] = "\0".join(b.text for b in rows), "\0".join(token_line(b.text) for b in rows), starts
        return out

    def first_use(self, node, row):
        """The passage that names a term first and the place in it."""
        words = (row["term"], *row.get("aliases", []))
        if not mentioned(words, self.plain[node]):
            return None
        text, line, starts = self.whole[node]
        at = search(words, text, line)
        if at is None:
            return None
        i = bisect_right(starts, at) - 1
        return i, at - starts[i]

    def explanation(self, node, quote):
        for i, block in enumerate(self.blocks.get(node, [])):
            if block.teaches and quote in block.text:
                return i, block.text.index(quote)
        return None


@lru_cache(200_000)
def pattern(*words):
    return re.compile(r"(?<!\w)(?:" + "|".join(phrase(w) for w in sorted(words, key=len, reverse=True))
                      + r")(?:s|es)?(?!\w)")


@lru_cache(1_000_000)
def lowered(text):
    return text.lower()


@lru_cache(1_000_000)
def vocabulary(text):
    return {w.casefold() for part in (text, token_line(text)) for w in START.findall(part)}


def mentioned(words, low):
    """A quick look before the exact search. Most lessons do not contain most terms."""
    return any(w.split()[0].lower() in low for w in words if w.strip())


@lru_cache(100_000)
def sentences(text):
    return [(s, token_line(s)) for s in SENTENCE.split(text)]


def names(row):
    return pattern(row["term"], *row.get("aliases", []))


def locate(row, text):
    """Where a text first names the term. Symbols such as x[n] or % are looked up inside formulas too."""
    return find((row["term"], *row.get("aliases", [])), text)


@lru_cache(400_000)
def find(words, text):
    return search(words, text, token_line(text)) if mentioned(words, lowered(text)) else None


def search(words, text, line):
    exact, low, first = pattern(*words), lowered(line), []
    # The exact rule is slow, so it only runs where the first word of the term stands.
    for word in {w.split()[0].lower() for w in words if w.strip()}:
        at = low.find(word)
        while at >= 0 and not exact.match(line, at):
            at = low.find(word, at + 1)
        first += [at] * (at >= 0)
    symbols = [w for w in words if re.search(r"[^\w\s'’-]", w) or len(w) == 1]
    places = [m.start() for w in symbols
              for m in [re.search(r"(?<![A-Za-z\\])" + re.escape(w) + r"(?![A-Za-z²³])", text)] if m]
    return min([*places, *first], default=None)


def named(row, text):
    """Whether a sentence names a term, also inside of code or of a formula."""
    return locate(row, text) is not None or bool(names(row).search(text))


def fault(lessons, node, row):
    """Explain why a row does not settle its term. None means that it does."""
    if not isinstance(row, dict) or set(row) - ROW or not str(row.get("term", "")).strip():
        return "needs a term and only known fields"
    if node in lessons.divided:
        quote = row.get("quote", "")
        return None if quote and named(row, quote) and lessons.explanation(node, quote) else "needs a sentence that a screen of this lesson teaches"
    use = lessons.first_use(node, row)
    if use is None:
        return "does not occur in the lesson"
    if "note" in row:
        if "quote" in row or "from" in row or len(row["note"].split()) < 3:
            return "needs either a quote or a short reason"
        return None
    quote = row.get("quote") or ""
    if not quote.strip():
        return "has no explanation"
    if locate(row, quote) is None:
        return "is not named in its quote. Add an alias if the quote uses another form"
    source = row.get("from", node)
    if source != node and source not in lessons.known[node]:
        return f"cites {source}, which is not on the path before this lesson"
    place = lessons.explanation(source, quote)
    if place is None:
        return f"quotes a sentence that is not in a teaching passage of {source}"
    if source == node and place > use:
        return "is used before its explanation"
    return None


def check_rows(lessons, node, rows):
    issues, seen = [], set()
    for row in rows:
        reason = fault(lessons, node, row)
        term = str(row.get("term", "") if isinstance(row, dict) else row)
        if term.casefold() in seen:
            reason = "appears twice"
        seen.add(term.casefold())
        if reason:
            issues.append({"node": node, "term": term, "issue": reason})
    return issues


def audit(catalog, records, legacy, previous=None, only=None):
    """Every lesson needs a current record. The list of unrecorded lessons can only shrink.

    `only` holds the courses whose rows are checked again."""
    lessons = Lessons(catalog)
    issues = []
    course = {n: rows[0].owner for n, rows in lessons.blocks.items()}

    def add(node, text, term=""):
        issues.append({"node": node, "term": term, "issue": text})

    for node in sorted((records.keys() | legacy.keys()) - lessons.stamps.keys()):
        add(node, "is recorded but no longer teaches anything")
    for node, stamp in lessons.stamps.items():
        if node in records:
            if node in legacy:
                add(node, "is recorded and still listed as unrecorded")
            if records[node]["text"] != stamp:
                add(node, "changed after its terms were extracted")
            elif only is None or course[node] in only:
                issues.extend(check_rows(lessons, node, records[node]["terms"]))
        elif node not in legacy:
            add(node, "has no term record")
        elif legacy[node] != stamp:
            add(node, "changed. Extract its terms and store a record")
    if previous is not None:
        for node in sorted(legacy.keys() - previous.keys()):
            add(node, "was added to the unrecorded lessons")
    # A term taught here must not have passed unnoticed in an earlier recorded lesson of the course.
    def forms(row):
        return {w.casefold() for w in [row["term"], *row.get("aliases", [])]}

    listed = {n: {w for r in row["terms"] for w in forms(r)} for n, row in records.items()}
    for node, row in records.items():
        if node not in lessons.stamps or node in lessons.divided or only is not None and course[node] not in only:
            continue
        early = {n for n in lessons.known[node] & records.keys() if course[n] == course[node]}
        for term in row["terms"]:
            if "quote" in term and "from" not in term:
                for earlier in lessons.users({n for n in early if not forms(term) & listed[n]}, term):
                    add(earlier, f"uses the term before {node} explains it", term["term"])
    return {"lessons": len(lessons.stamps), "recorded": len(records.keys() & lessons.stamps.keys()),
            "terms": sum(len(r["terms"]) for r in records.values()), "issues": issues}


def packet(lessons, nodes):
    """The text for an extraction run, in reading order. It carries no earlier verdicts."""
    out = []
    for node in nodes:
        if node not in lessons.stamps:
            raise ValueError(f"Unknown lesson {node}")
        out.append(f"## LESSON {node}")
        out.extend(f"[{b.field}{'' if b.teaches else ', not an explanation'}] {b.text}" for b in lessons.blocks[node])
        out.append("")
    return "\n".join(out)


VERB = r"(?:(?:is|are|means|describes|measures|tells|counts|says|names)\b|—)"
LINK = r"(?:,? (?:of|in|for|from|to|on|or|also|such|written|called|between|that)\b[^.;]{0,70}?)?"


def evidence(lessons, node, row, records=None):
    """Sentences of earlier lessons that name the term. Definitions come first, mere mentions last."""
    term, found, seen, words = names(row).pattern, [], set(), (row["term"], *row.get("aliases", []))
    entry = re.compile(rf"^\W*(?:an? |the |to )?{term}\s+—", re.I)
    # A sentence such as "The average of some numbers is ..." or "This part is called the exponent."
    defining = re.compile(rf"^\W*(?:an? |the )?{term}{LINK}\W+{VERB}|^\W*to {term}\b[^.;]{{0,90}}?\bmeans\b"
                          rf"|\b(?:called|known as) (?:an? |the )?{term}", re.I)
    forms = {w.casefold() for w in words}
    course = node.split(":")[0] if ":" in node else None
    for source in sorted(lessons.known[node]):
        if source not in lessons.plain or not mentioned(words, lessons.plain[source]):
            continue
        taught = {r["quote"] for r in (records or {}).get(source, {}).get("terms", []) if r.get("quote") and "from" not in r
                  and forms & {w.casefold() for w in [r["term"], *r.get("aliases", [])]}}
        for block in lessons.blocks[source]:
            if not block.teaches or not mentioned(words, lowered(block.text)):
                continue
            for quote, line in sentences(block.text):
                if not names(row).search(line) or quote in seen:
                    continue
                seen.add(quote)
                rank = 0 if quote in taught or entry.search(line) else 1 if defining.search(line) else 2
                found.append((rank, source.split(":")[0] != course, {"from": source, "quote": quote}))
    return [(rank, item) for rank, _, item in sorted(found, key=lambda x: x[:2])]


def look_up(lessons, proposed, records=None):
    """Search earlier lessons for terms without a valid quote. Only exact finds count as evidence."""
    out = {}
    for node, rows in proposed.items():
        for row in rows:
            reason = fault(lessons, node, row)
            if not reason:
                continue
            found = [item for _, item in evidence(lessons, node, row, records)]
            out.setdefault(node, []).append({"term": row["term"], "issue": reason, "earlier": found[:3]})
    return out


def renew(lessons, records, proposed):
    """A rewritten lesson explains a term in other words, or an earlier lesson of its course does it now.

    Every row that quoted the old sentence follows it."""
    def forms(row):
        return {w.casefold() for w in [row["term"], *row.get("aliases", [])]}

    sources = {n: r["terms"] for n, r in records.items()} | proposed
    for node, rows in sources.items():
        for i, row in enumerate(rows):
            source = row.get("from") if isinstance(row, dict) else None
            if source not in sources or lessons.explanation(source, row.get("quote") or "") is not None:
                continue
            course = source.split(":")[0]
            for place in [source, *(n for n in lessons.nodes if n.split(":")[0] == course and n in lessons.known.get(node, ()))]:
                quote = next((r["quote"] for r in sources.get(place, []) if "quote" in r and "from" not in r and forms(r) & forms(row)), None)
                if quote and lessons.explanation(place, quote) and locate(row, quote) is not None:
                    rows[i] = {**row, "quote": quote, "from": place}
                    break


def store(lessons, records, legacy, proposed):
    """Stamp passing rows and retire the lesson from the unrecorded list."""
    issues = [i for node, rows in proposed.items() if node in lessons.stamps for i in check_rows(lessons, node, rows)]
    issues += [{"node": n, "term": "", "issue": "is not a teaching lesson"} for n in proposed if n not in lessons.stamps]
    if issues:
        return issues
    for node, rows in proposed.items():
        records[node] = {"text": lessons.stamps[node], "terms": rows}
        legacy.pop(node, None)
    return []


def pending(lessons, records, legacy):
    """Lessons that are new or whose text differs from the last record."""
    return [n for n, stamp in lessons.stamps.items()
            if (records[n]["text"] if n in records else legacy.get(n)) != stamp]


def encode(data):
    """One lesson per line keeps a review diff short."""
    body = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in sorted(data.items()))
    return "{\n" + body + "\n}\n" if data else "{}\n"


def show(issues):
    for row in issues[:40]:
        print(" ".join(filter(None, [row["node"], row["term"] and f"[{row['term']}]", row["issue"]])))


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    for name, text in (("check", "Apply the fixed rules to all records"), ("packet", "Print lessons for an extraction run"),
                       ("evidence", "Look up unsettled terms in earlier lessons"), ("store", "Save rows that pass")):
        action = sub.add_parser(name, help=text)
        action.add_argument("workspace", type=Path)
        if name == "check":
            action.add_argument("--previous", type=Path, help="Earlier list of unrecorded lessons")
        elif name == "packet":
            action.add_argument("lessons", nargs="*", help="Course or lesson IDs. Default: all new or changed lessons")
        else:
            action.add_argument("rows", type=Path, help="JSON object from lesson ID to rows")
    args = cli.parse_args(argv)
    root = args.workspace.parent
    records, legacy = (json.loads((root / n).read_text(encoding="utf-8")) for n in (RECORDS, LEGACY))
    catalog = compile_file(args.workspace, learner=True)
    if args.action == "check":
        previous = json.loads(args.previous.read_text(encoding="utf-8")) if args.previous else None
        result = audit(catalog, records, legacy, previous)
        print(f"{result['recorded']} of {result['lessons']} lessons have a term record, {result['terms']} terms, "
              f"{len(result['issues'])} issues.")
        show(result["issues"])
        raise SystemExit(bool(result["issues"]))
    lessons = Lessons(catalog)
    if args.action == "packet":
        wanted = [n for n in lessons.nodes if n in args.lessons or lessons.blocks[n][0].owner in args.lessons]
        print(packet(lessons, wanted if args.lessons else pending(lessons, records, legacy)))
        return
    proposed = json.loads(args.rows.read_text(encoding="utf-8"))
    if args.action == "evidence":
        print(json.dumps(look_up(lessons, proposed), ensure_ascii=False, indent=2))
        return
    if issues := store(lessons, records, legacy, proposed):
        show(issues)
        raise SystemExit(1)
    (root / RECORDS).write_text(encode(records), encoding="utf-8")
    (root / LEGACY).write_text(encode(legacy), encoding="utf-8")


if __name__ == "__main__":
    main()
