"""Give every sentence that explains a word its place in the example of the lesson.

A course run adds such a sentence wherever a term has no explanation yet. These sentences pile up at the end of an
introduction, and a beginner does not see what the word is for. The author ties them to the example or puts them into
the text where the word is needed. An explanation that the learner already met in an earlier lesson may go. Every kept
sentence stays word for word, so all term records stay valid.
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
REPEATS = 3  # So many known explanations bring a lesson into the step although each one has its place.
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
    """All lessons of the course whose introduction holds a loose explanation or repeats several known ones."""
    space, out, needed, cited = run.install(draft), {}, defaultdict(set), defaultdict(list)
    catalog = space.compile()
    lessons = term_records.Lessons(catalog)
    known = {n: r["terms"] for n, r in run.bank.records.items()} | rows
    for spec in space.policy["concepts"]:
        needed[spec["introducedBy"]].add(spec["evidence"])
    for reader, items in known.items():
        for row in items:
            if row.get("from"):
                cited[row["from"], row["quote"]].append((reader, row))
    records = {n: {"terms": r} for n, r in known.items()}

    def earlier(node, row):
        """A definition from an earlier lesson that serves this lesson and all later ones that point here."""
        for rank, item in term_records.evidence(lessons, node, row, records):
            if rank > 1:
                return None
            if all(reader.startswith(f"{run.course}:") and not term_records.fault(lessons, reader, {**r, **item})
                   for reader, r in [(node, row), *cited[node, row["quote"]]]):
                return item
    for unit in next(m for m in catalog["degreeModules"] if m["id"] == run.course)["units"]:
        node, primer = f"{run.course}:{unit['id']}", unit.get("tutorial", {}).get("primer", "")
        terms = deepcopy(known.get(node, []))
        own = {r["quote"] for r in terms if r.get("quote") and "from" not in r}
        shown, met = primer + "\n" + unit["lesson"], []
        for row in terms:
            if row.get("quote") in own - needed[node] and row["quote"] in shown and (item := earlier(node, row)):
                met.append({"term": row["term"], "sentence": row["quote"], "earlier": item["quote"], "from": item["from"]})
        found = loose(primer, own)
        if found or len(met) >= REPEATS:
            keep = {s for s in own | needed[node] | {q for n, q in cited if n == node} if s in shown}
            out[unit["id"]] = {"id": unit["id"], "title": unit["title"], "primer": primer, "lesson": unit["lesson"],
                               "loose": found, "keep": sorted(keep - set(found)), "known": met, "terms": terms}
    return out


def bare(text):
    """A formula may move into a longer one or get other spaces."""
    return re.sub(r"[\s$`]|\\[,;! ]", "", text)


def faults(row, new):
    """What the new texts must not lose or break."""
    if set(new) - {"drop"} != set(SIZE):
        yield "give primer and lesson"
        return
    if odd := set(new.get("drop", [])) - {k["term"] for k in row["known"]}:
        yield f"drop only terms listed under known: {', '.join(sorted(odd))}"
    before, after = (r["primer"] + "\n" + r["lesson"] for r in (row, new))
    gone = dropped(row, new)
    for sentence in gone:
        before = before.replace(sentence, "")
    for sentence in [*row["loose"], *row["keep"]]:
        if sentence not in gone and after.count(sentence) != 1:
            yield f"keep this sentence word for word and use it once: {sentence}"
    lost = {p for p in PROGRAM.findall(before) if p not in after}
    lost |= {p for p in EXACT.findall(PROGRAM.sub(" ", before)) if bare(p) not in bare(after)}
    for part in sorted(lost):
        yield f"this formula or code is missing: {part}"
    if numbers := sorted(set(NUMBER.findall(before)) - set(NUMBER.findall(after))):
        yield f"these numbers are missing: {', '.join(numbers)}"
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


def dropped(row, new):
    """Known explanations that the author left out, each with the sentence of the earlier lesson that now serves.

    A sentence that also explains another word of this lesson stays."""
    after, drop = new["primer"] + "\n" + new["lesson"], set(new.get("drop", []))
    needed = {t["quote"] for t in row["terms"] if t.get("quote") and "from" not in t and t["term"] not in drop}
    return {k["sentence"]: {"quote": k["earlier"], "from": k["from"]} for k in row["known"]
            if k["term"] in drop and k["sentence"] not in after and k["sentence"] not in needed}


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
            {**{k: v for k, v in r.items() if k != "terms"}, "known": [{k: v for k, v in x.items() if k != "from"} for x in r["known"]]}
            for r in group.values()]}, check)["lessons"]
    better = {k: v for part in run.each(range(0, len(todo), GROUP), ask) for k, v in part.items()}
    terms = {r["id"]: r["terms"] for r in todo}
    moved = {r["id"]: dropped(r, better[r["id"]]) for r in todo if r["id"] in better}
    better = {k: {f: v[f] for f in SIZE} for k, v in better.items()}
    home = {n: r["terms"] for n, r in run.bank.records.items() if n.startswith(f"{run.course}:")} | rows
    before = {(e["node"], e["term"]) for e in run.unexplained(draft, rows)}
    while better:
        new, kept = deepcopy(draft), dict(rows)
        for key, text in better.items():
            put(new, key, text)
        lessons = term_records.Lessons(run.install(new).compile())
        gone = {(f"{run.course}:{k}", s): item for k in better for s, item in moved[k].items()}
        pointed = {}
        for node in home.keys() | {f"{run.course}:{k}" for k in better}:
            key = node.split(":")[-1]
            old, items = terms[key] if key in better else home[node], []
            for row in old:
                spot = (row.get("from", node), row.get("quote"))
                if spot in gone:
                    pointed.setdefault(node, set()).add(spot[0].split(":")[-1])
                while spot in gone:
                    # The earlier lesson may have left out its sentence as well.
                    row = {**{k: v for k, v in row.items() if k in ("term", "aliases")}, **gone[spot]}
                    spot = (row["from"], row["quote"])
                items.append(row)
            if key in better:
                # A shorter text may drop a word. Its row then settles nothing.
                items = [r for r in items if lessons.first_use(node, r) is not None]
            if key in better or node in pointed:
                kept[node] = items
        bad = {k for k in better if term_records.check_rows(lessons, f"{run.course}:{k}", kept[f"{run.course}:{k}"])}
        bad |= {k for node, keys in pointed.items() if node.split(":")[-1] not in better
                and term_records.check_rows(lessons, node, kept[node]) for k in keys}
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
