"""Give every sentence that explains a word its place in the example of the lesson.

A course run adds such a sentence wherever a term has no explanation yet. These sentences pile up at the end of an
introduction, and a beginner does not see what the word is for. The author ties them to the example or puts them into
the text where the word is needed. Every kept sentence stays word for word, so all term records stay valid.
A published course can get the same treatment:

    python -m osblp.course_join DIR WORKSPACE COURSE
    python -m osblp.course_run run DIR --agent COMMAND
    python -m osblp.course_extend apply WORKSPACE DIR/draft.json --terms DIR/rows.json --reviewed
"""
import argparse
from collections import defaultdict
from copy import deepcopy
import json
from pathlib import Path
import re

from . import term_records
from .course_extend import dump
from .course_run import Run, begin
from .course_text import TABLE, fail, style, tables, without_longer, words

GROUP = 8
PROGRAM = re.compile(r"```.*?```", re.S)
EXACT = re.compile(r"`[^`\n]+`|\$[^$\n]+\$")
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
SIZE = {"primer": (30, 240), "lesson": (30, 200)}


def loose(primer, sentences):
    """The explanations that only follow the example or stand right behind another explanation."""
    spans, out, end = [], set(), len(primer.rstrip())
    for sentence in sorted({s for s in sentences if s in primer}, key=lambda s: (primer.find(s), -len(s))):
        start = primer.find(sentence)
        if not spans or start >= spans[-1][1]:
            spans.append((start, start + len(sentence), sentence))
    for start, stop, sentence in reversed(spans):
        if stop < end:
            break
        out.add(sentence)
        end = len(primer[:start].rstrip())
    for (_, stop, first), (start, _, second) in zip(spans, spans[1:]):
        if not primer[stop:start].strip():
            out |= {first, second}
    return [s for _, _, s in spans if s in out]


def put(draft, key, text):
    if unit := next((u for u in draft["units"] if u["id"] == key), None):
        unit["tutorial"]["primer"], unit["lesson"] = text["primer"], text["lesson"]
        return
    row = draft["revise"].setdefault(key, {})
    row.setdefault("text", {}).update(text)
    row.pop("opening", None), row.pop("note", None)


def look(run, draft, rows):
    """All lessons of the course whose introduction holds a loose explanation."""
    space, out, needed = run.install(draft), {}, defaultdict(set)
    known = {n: r["terms"] for n, r in run.bank.records.items()} | rows
    for spec in space.policy["concepts"]:
        needed[spec["introducedBy"]].add(spec["evidence"])
    for items in known.values():
        for row in items:
            if row.get("from"):
                needed[row["from"]].add(row["quote"])
    for unit in next(m for m in space.compile()["degreeModules"] if m["id"] == run.course)["units"]:
        node, primer = f"{run.course}:{unit['id']}", unit.get("tutorial", {}).get("primer", "")
        terms = deepcopy(known.get(node, []))
        own = {r["quote"] for r in terms if r.get("quote") and "from" not in r}
        if found := loose(primer, own):
            shown = primer + "\n" + unit["lesson"]
            keep = {s for s in own | needed[node] if s in shown}
            out[unit["id"]] = {"id": unit["id"], "title": unit["title"], "primer": primer, "lesson": unit["lesson"],
                               "loose": found, "keep": sorted(keep - set(found)), "terms": terms}
    return out


def bare(text):
    """A formula may move into a longer one or get other spaces."""
    return re.sub(r"[\s$`]|\\[,;! ]", "", text)


def faults(row, new):
    """What the new texts must not lose or break."""
    if set(new) != set(SIZE):
        yield "give primer and lesson"
        return
    before, after = (r["primer"] + "\n" + r["lesson"] for r in (row, new))
    for sentence in [*row["loose"], *row["keep"]]:
        if after.count(sentence) != 1:
            yield f"keep this sentence word for word and use it once: {sentence}"
    lost = {p for p in PROGRAM.findall(before) if p not in after}
    lost |= {p for p in EXACT.findall(PROGRAM.sub(" ", before)) if bare(p) not in bare(after)}
    for part in sorted(lost):
        yield f"this formula or code is missing: {part}"
    if gone := sorted(set(NUMBER.findall(before)) - set(NUMBER.findall(after))):
        yield f"these numbers are missing: {', '.join(gone)}"
    for field, (low, high) in SIZE.items():
        size = words(TABLE.sub(" ", new[field]))
        if not low <= size <= max(high, words(TABLE.sub(" ", row[field]))):
            yield f"{field} has {size} words outside of tables. Use {low} to {high}"
        yield from tables(new[field])
    yield from style(new)
    terms = [t for t in row["terms"] if t.get("quote") and "from" not in t and t["quote"] in after]
    for term in terms:
        use = term_records.locate(term, without_longer(term, terms, after))
        if use is not None and use < after.find(term["quote"]):
            yield f"this uses {term['term']} before the sentence that explains it"


def join(run, draft, rows):
    """Ask for better texts and take each one that keeps every explanation in time."""
    todo = list(look(run, draft, rows).values())

    def ask(at):
        group = {r["id"]: r for r in todo[at:at + GROUP]}

        def check(reply):
            new = reply["lessons"]
            return fail([f"{k}: this lesson is not in the list" for k in new if k not in group]
                        + [f"{k}: {x}" for k in new if k in group for x in faults(group[k], new[k])])
        return run.ask(f"join-{todo[at]['id']}", "join", {"Course": run.scope["about"], "Lessons": [
            {k: v for k, v in r.items() if k != "terms"} for r in group.values()]}, check)["lessons"]
    better = {k: v for part in run.each(range(0, len(todo), GROUP), ask) for k, v in part.items()}
    terms = {r["id"]: r["terms"] for r in todo}
    before = {(e["node"], e["term"]) for e in run.unexplained(draft, rows)}
    while better:
        new, kept = deepcopy(draft), dict(rows)
        for key, text in better.items():
            put(new, key, text)
        lessons = term_records.Lessons(run.install(new).compile())
        for key in better:
            # A shorter text may drop a word. Its row then settles nothing.
            node = f"{run.course}:{key}"
            kept[node] = [r for r in terms[key] if lessons.first_use(node, r) is not None]
        bad = {k for k in better if term_records.check_rows(lessons, f"{run.course}:{k}", kept[f"{run.course}:{k}"])}
        bad |= {k for n, t in {(e["node"], e["term"]) for e in run.unexplained(new, kept)} - before if (k := n.split(":")[-1]) in better}
        if not bad:
            draft.update(new)
            rows.update(kept)
            break
        better = {k: v for k, v in better.items() if k not in bad}
        run.open.extend(f"{k}: kept the old introduction, because the new one explains a word too late" for k in sorted(bad))


def finish(run, draft, rows):
    """The author settles what an installation on trial still finds, such as a word that only a later lesson explains."""
    course = next(m for m in run.install(draft).compile()["degreeModules"] if m["id"] == run.course)
    run.order = [u["id"] for u in course["units"]]
    run.words = {k: [] for k in run.order}
    modules = [{"id": run.order[i], "lessons": [{"id": k} for k in run.order[i:i + GROUP]]} for i in range(0, len(run.order), GROUP)]
    return run.last(modules, [0] * len(modules), draft, rows)


class Joining(Run):
    """The same step for a course that is already published."""

    def advance(self):
        draft, rows = {"course": self.course, "units": [], "revise": {}, "challenges": []}, {}
        join(self, draft, rows)
        finish(self, draft, rows)
        for name, value in (("draft", draft), ("rows", rows), ("open", self.open)):
            (self.root / f"{name}.json").write_text(dump(value), encoding="utf-8")
        return draft


def start(root, workspace, course):
    begin(root, workspace, course)
    path = Path(root) / "scope.json"
    path.write_text(dump({**json.loads(path.read_text(encoding="utf-8")), "join": True}), encoding="utf-8")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("dir", type=Path)
    cli.add_argument("workspace", type=Path)
    cli.add_argument("course")
    args = cli.parse_args()
    start(args.dir, args.workspace, args.course)
