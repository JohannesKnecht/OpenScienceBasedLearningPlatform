"""Divide the lessons of a course into small lessons that anybody can follow.

order WORKSPACE [FIELD...]    name all courses that still need small lessons, each one after those that it builds on
start DIR WORKSPACE COURSE    freeze the lessons, what the learner knows and the words that later lessons rely on
renew DIR FINISHED            take up the lessons of a finished run again, because the rules ask for more by now
check WORKSPACE DRAFT...     install the finished drafts in memory and report every fault
apply WORKSPACE DRAFT...     install them if there is none

`next`, `run` and `line` of course_run work with these folders too. First one run plans every step and another one walks through the
plan as somebody from the street. Then several authors write the screens at the same time. Fixed rules look at each lesson, a run
without the key answers every question, and a strict reader walks through the lessons, repairs them and settles what the others found.
Whatever changed is tested again.
"""
import argparse
from collections import defaultdict
from copy import deepcopy
from itertools import islice
import json
from math import ceil
from pathlib import Path
import re
import shutil
import subprocess
import sys

from . import answer_checks, figures, screens, term_records
from .course_extend import CHECKS, COMPACT, Workspace, dump, refresh
from .course_run import Pending, PROMPTS, Run
from .course_text import fail
from .graph import prerequisite_closure, redundant_prerequisites
from .lesson_texts import QUIET
from .path_terms import audit_paths
from .questions import kind_of
from .steps import FIXED, ID, JOINT, misshapen, stamp, taught

PART, MOST, ROUNDS, NEAR = 25, 14, 4, 120  # Old lessons per plan, small lessons per author, rounds of repairs, earlier steps in full.
EARLY = 3  # So many lessons are asked about a word that a later lesson explains.
SHAPES = {"discover", "do", "make", "tell apart", "repair", "what if", "connect"}
STEP = {"id", "can", "words", "shape", "case"}
SCHOOL = "school-"  # Courses with the basic skills. Their lessons are on offer to every other course.
KEPT = (*FIXED, "cards", "review", "tasks")  # What learners know from a published lesson. It keeps its place and its meaning.
FIELDS = {"title", "can", "teaches", "lesson", "words", "reviews", "problem", *KEPT}
BROKEN = (TypeError, ValueError, KeyError, IndexError, AttributeError)


# The published course

def published(space, catalog, course):
    """The lessons of a course in one form: what stays for the learners and the old explanation as a source."""
    if module := next((m for m in catalog["degreeModules"] if m["id"] == course), None):
        for unit in module["units"]:
            guide = unit.get("tutorial") or {}
            yield {"id": unit["id"], "node": f"{course}:{unit['id']}", **{k: unit[k] for k in ("title", "task", "answers", "solution", "cards")},
                   **({"review": unit["review"]} if unit.get("review") else {}),
                   "text": "\n\n".join(filter(None, [guide.get("primer"), unit["lesson"], guide.get("insight")])),
                   **({"example": {k: guide[k] for k in ("prompt", "steps", "check")}} if guide else {})}
        return
    extra = space.read(space.manifest["applications"]) if space.manifest.get("applications") else {}
    facts = defaultdict(list)
    for card in facts_of(space):
        facts[card["prerequisites"][0]].append([card["front"], card["back"], *([card["wrong"]] if "wrong" in card else [])])
    for part in next(c for c in space.manifest["courses"] if c["id"] == course)["modules"]:
        for row in space.read(part["file"]):
            asked = [{"task": q["prompt"], "answers": q["choices"][:1], "other choices": q["choices"][1:], "solution": q["explanation"]}
                     for q in [*row["practice"], row["review"], row["diagnostic"]]]
            if task := extra.get(row["id"]):
                asked.append({"task": task["prompt"], "answers": task["acceptedAnswers"], "solution": task["explanation"]})
            yield {"id": row["id"], "node": row["id"], "title": row["title"], "tasks": asked,
                   "cards": [*([d["question"], d.get("answer", d["meaning"]), *([d["wrong"]] if "wrong" in d else [])] for d in row["definitions"]), *facts[row["id"]]],
                   **({"text": "\n\n".join([row["introduction"], *row["explanation"]]), "example": {k: row["example"][k] for k in ("prompt", "steps")}}
                      if "example" in row else {"text": row["lesson"]})}


def builds_on(catalog):
    """The courses that each course builds on."""
    part = {m["id"]: m["courseId"] for m in catalog["modules"]}
    home = {row["id"]: part[row["moduleId"]] for row in catalog["lessons"]}
    of = lambda node: home.get(node) or node.removeprefix("foundation:").split(":")[0]
    out = {c["id"]: set() for c in [*catalog["courses"], *catalog["degreeModules"]]}
    for node, before in term_records.Lessons(catalog).graph.items():
        if of(node) in out:
            out[of(node)] |= {of(b) for b in before} & out.keys() - {of(node)}
    return out


def order(catalog, divided=(), fields=()):
    """All courses that still need small lessons. The given fields come first, and each course follows those that it builds on.

    Some school courses build on each other. Of these the first one in the catalog comes first."""
    needs, rank = builds_on(catalog), {m["id"]: m["fieldId"].removeprefix("field-") for m in catalog["degreeModules"]}
    at, place, below = {c: i for i, c in enumerate(needs)}, {f: i for i, f in enumerate(fields)}, {}
    for course in needs:
        todo, below[course] = [course], set()
        while todo:
            fresh = needs[todo.pop()] - below[course]
            below[course] |= fresh
            todo += fresh
    out, seen = [], set()

    def visit(course):
        if course in seen:
            return
        seen.add(course)
        for other in sorted(needs[course], key=at.get):
            if course not in below[other] or at[other] < at[course]:
                visit(other)
        out.append(course)
    for course in sorted(needs, key=lambda c: (c in rank, place.get(rank.get(c), len(place)))):
        if course in rank or not place:
            visit(course)
    return [c for c in dict.fromkeys([*out, *needs]) if c not in divided]


def facts_of(space):
    """The cards of the shared courses that ask for more than a definition. Each one belongs to a lesson."""
    bank = space.read(space.manifest["flashcards"]) if space.manifest.get("flashcards") else []
    return bank["cards"] if isinstance(bank, dict) else bank


def kept(row):
    """All texts of a lesson that learners go on using. They decide which words the course needs."""
    asked = [row, row.get("review") or {}, *row.get("tasks", [])]
    return "\n".join([row["title"], *(t[k] for t in asked for k in ("task", "solution") if k in t),
                      *(a for t in asked for k in ("answers", "other choices") for a in t.get(k, [])), *(s for c in row["cards"] for s in c)])


def ending(catalog, course):
    """The last problems of a course. They may ask only for what was taught."""
    module = next((m for m in catalog["degreeModules"] if m["id"] == course), None)
    tasks = (module or next(c for c in catalog["courses"] if c["id"] == course)).get("challenges") or []
    return [*([{"title": module["caseTitle"], **{k: module[k] for k in ("lesson", "task", "solution", "cards")}}] if module else []),
            *({k: v for k, v in t.items() if k != "targets"} for t in tasks)]


def lexicon(space, catalog):
    """The technical terms that each published lesson explains, with the explaining sentence.

    Lessons without a term record only have the concepts of the terminology bank."""
    records, out = space.read(term_records.RECORDS), defaultdict(list)
    for node, row in records.items():
        out[node] = [r for r in row["terms"] if "quote" in r and "from" not in r]
    for row in space.policy["concepts"]:
        names = {w.casefold() for w in [row["term"], *row.get("aliases", [])]}
        if not any(names & {w.casefold() for w in [r["term"], *r.get("aliases", [])]} for r in out[row["introducedBy"]]):
            out[row["introducedBy"]].append({"term": row["term"], "quote": row["evidence"], **({"aliases": row["aliases"]} if row.get("aliases") else {})})
    return out


def duties(rows, taught, others, end):
    """For each lesson the words that it has to teach, with their old explanation.

    A word moves to the first lesson that needs it. A word that no task, no card and no later course needs goes away."""
    out, use = {r["id"]: [] for r in rows}, lambda term, text: term_records.locate(term, text) is not None
    texts, seen = [kept(r) for r in rows], set()
    for i, row in enumerate(rows):
        for term in taught.get(row["node"], []):
            home = next((n for n in range(i, len(rows)) if use(term, texts[n])), None)
            if home is None and use(term, end):
                home = len(rows) - 1
            if home is None and any(use(term, text) for text in others(row["node"], term)):
                home = i
            if home is not None and term["term"].casefold() not in seen:
                seen.add(term["term"].casefold())
                out[rows[home]["id"]].append(term)
    return out


def begin(root, workspace, course):
    """Freeze the published state, so a run does not change its inputs halfway."""
    space = Workspace(workspace)
    if divided(workspace, course):
        raise ValueError(f"{course}: it consists of small lessons already")
    catalog = space.compile()
    rows = list(published(space, catalog, course))
    # The lessons of a course form a straight path as soon as they are divided. So a word needs only one explanation.
    graph = {k: list(v) for k, v in term_records.Lessons(catalog).graph.items()}
    for a, b in zip(rows, rows[1:]):
        if a["node"] not in graph[b["node"]]:
            graph[b["node"]].append(a["node"])
    known, place = {k: set(v) for k, v in prerequisite_closure(graph).items()}, {r["node"]: i for i, r in enumerate(rows)}
    start, done = known[rows[0]["node"]], known[rows[0]["node"]]
    for row in rows:
        row["needs"] = sorted(known[row["node"]] - place.keys() - done)
        done = done | set(row["needs"])

    module = next((m for m in catalog["degreeModules"] if m["id"] == course), None)
    about = module or next(c for c in catalog["courses"] if c["id"] == course)
    home = {m["id"]: m["courseId"] for m in catalog["modules"]}
    later = {f"{m['id']}:{u['id']}": u for m in catalog["degreeModules"] if m["id"] != course for u in m["units"]}
    later |= {r["node"]: r for c in space.manifest["courses"] if c["id"] != course for r in published(space, catalog, c["id"])}
    records, taught = space.read(term_records.RECORDS), lexicon(space, catalog)
    # Small lessons keep no list of the words that they take from earlier courses. There each mention counts.
    small = {node: json.dumps(row, ensure_ascii=False) for other, name in space.manifest.get("steps", {}).items() for key, row in space.read(name).items()
             for node in (key, f"{other}:{key}") if node in known}

    def others(node, term):
        """Texts of later courses that take the word from this lesson."""
        names = {w.casefold() for w in [term["term"], *term.get("aliases", [])]}
        return [*(kept(row) for key, row in later.items() if any(
            r.get("from") == node and names & {w.casefold() for w in [r["term"], *r.get("aliases", [])]} for r in records.get(key, {}).get("terms", []))),
            *(text for key, text in small.items() if node in known[key])]
    end = ending(catalog, course)
    teach = duties(rows, taught, others, json.dumps(end, ensure_ascii=False))
    text = "\n".join([*(json.dumps(r, ensure_ascii=False) for r in rows), json.dumps(end, ensure_ascii=False)])
    for row in rows:
        row["words"] = {t["term"]: t["quote"] for t in teach[row["id"]]}

    def outside(node, course, title):
        return {"course": course, "title": title, "words": {t["term"]: t["quote"] for t in taught.get(node, []) if term_records.locate(t, text) is not None}}
    names, others = {c["id"]: c["title"] for c in catalog["courses"]}, {}
    for lesson in catalog["lessons"]:
        key, base = lesson["id"], home[lesson["moduleId"]]
        if key in done:
            others[key] = outside(key, names[base], lesson["title"])
        elif base != course and base.startswith(SCHOOL) and (after := max((place[n] for n in known[key] & place.keys()), default=-1)) < len(rows) - 1:
            # Basic skills are taught once, in the school courses. Every course may send its learners there.
            others[key] = {**outside(key, names[base], lesson["title"]), "gives": lesson["objective"], "after": after, "with": sorted(known[key] - place.keys())}
    for other in catalog["degreeModules"]:
        others |= {node: outside(node, other["title"], u["title"]) for u in other["units"] if (node := f"{other['id']}:{u['id']}") in done}
    cue = lambda question: " ".join(question.casefold().split())
    mine = {cue(q) for r in rows for q, *_ in r["cards"]}
    cues = {cue(q) for m in catalog["degreeModules"] for u in [*m["units"], m] for q, *_ in u["cards"]} | {cue(c["front"]) for c in catalog["flashcards"]}
    scope = {"course": course, "workspace": str(Path(workspace).resolve()), "steps": True, "tidy": True,
             "about": {"title": about["title"], "goal": about.get("outcome") or about["description"]}, "start": sorted(start), "outside": others,
             "lessons": rows, "ending": end, "cues": sorted(cues - mine), "terms": {k: v for k, v in teach.items() if v}}
    folder(root, scope)


def folder(root, scope):
    """A run keeps its own copy of the prompts, so a later change of them orders nothing again."""
    root = Path(root)
    for name in ("requests", "replies"):
        (root / name).mkdir(parents=True, exist_ok=True)
    with (root / "scope.json").open("x", encoding="utf-8") as file:
        file.write(dump(scope))
    shutil.copytree(PROMPTS, root / "prompts")


def renew(root, run):
    """Take up the lessons of a finished run again, because the rules and the prompts ask for more by now."""
    scope, draft = (json.loads((Path(run) / f"{name}.json").read_text(encoding="utf-8")) for name in ("scope", "draft"))
    folder(root, {**scope, "finished": draft["lessons"]})


# Repairs

def apply(lessons, changes):
    """Put the repairs of a reader into the lessons and name the changed ones. The numbers of screens count before the repairs."""
    rows, touched = [deepcopy(x) for x in lessons], set()
    named, front = {x["id"]: x for x in rows}, defaultdict(list)
    swapped, added = defaultdict(dict), defaultdict(lambda: defaultdict(list))
    for change in changes:
        if at := change.get("before lesson"):
            front[at].append(change["new"])
            touched.add(change["new"]["id"])
            continue
        key = change["lesson"]
        touched.add(key)
        if change.get("field") == "problem":
            named[key].update(dict.fromkeys(screens.ASKED), **change["new"])
        elif "field" in change:
            named[key][change["field"]] = change["new"]
        elif "before" in change:
            added[key][change["before"]].append(change["new"])
        elif "add" in change:
            swapped[key][change["screen"]] = {**swapped[key].get(change["screen"], named[key]["screens"][change["screen"] - 1]), **change["add"]}
        else:
            swapped[key][change["screen"]] = change["new"]
    for key in swapped.keys() | added.keys():
        old = named[key]["screens"]
        steps = [s for i, step in enumerate(old, 1) for s in [*added[key].get(i, []), swapped[key].get(i, step)] if s is not None]
        named[key]["screens"] = steps + added[key].get(len(old) + 1, [])
    return [completed({k: v for k, v in x.items() if v is not None}) for row in rows for x in [*front[row["id"]], row]], touched


def completed(row):
    """The lesson with every right order of its tiles. A lesson in another form stays as it is, and the rules name its fault."""
    try:
        return screens.complete(row)
    except BROKEN:
        return row


def moved(old, name, new):
    """Why new words for a published card or problem do not fit. Saved progress counts on the number and the places."""
    form = lambda task: {k: len(v) if k == "other choices" else 0 for k, v in task.items()}
    if name == "cards":
        return None if len(new) == len(old["cards"]) else f"keep the number and the places of its {len(old['cards'])} cards"
    if name == "tasks":
        return None if list(map(form, new)) == list(map(form, old["tasks"])) else "keep the number, the order and the form of its `tasks`"
    return None if name != "review" or set(new) == set(screens.PROBLEM) else "`review` needs task, answers and solution"


def misfit(lessons, change, ids):
    """Why a repair does not fit the lessons. None means that it does."""
    named = {x["id"]: x for x in lessons}
    if at := change.get("before lesson"):
        new = change.get("new") or {}
        if at not in named or misshapen(new):
            return f"before {at}: name one of these lessons and give a complete new one. {misshapen(new)}"
        return f"{new['id']}: use a new id" if not ID.fullmatch(new["id"]) or new["id"] in ids else None
    row = named.get(change.get("lesson"))
    if not row:
        return f"{change.get('lesson')} is none of these lessons"
    new = change.get("new")
    if "field" in change:
        name = change["field"]
        if name not in FIELDS or name in ("title", "problem") and row.get("old") or name in KEPT and name not in row:
            return f"{row['id']}: the field {name} cannot change"
        if name == "problem":
            fits = isinstance(new, dict) and {"task", "solution"} <= set(new) <= screens.ASKED and kind_of(new)
            return None if fits else f"{row['id']}: a problem needs task, solution and one kind of question"
        if type(new) is not type(row.get(name, new)):
            return f"{row['id']}: {name} needs the same form as before"
        reason = moved(row, name, new) if row.get("old") else None
        return reason and f"{row['id']}: {reason}"
    at = change.get("before", change.get("screen"))
    if type(at) is not int or not 1 <= at <= len(row["screens"]) + ("before" in change):
        return f"{row['id']}: there is no screen {at}"
    if "add" in change:
        return None if isinstance(change["add"], dict) and set(change["add"]) <= screens.SCREEN else f"{row['id']}: `add` holds fields of the screen {at}"
    return None if new is None and "before" not in change or isinstance(new, dict) and "ask" in new else f"{row['id']}: give the complete screen {at}"


def rules(row):
    """All that fixed rules find in a lesson, also if a part of it has another form."""
    try:
        found = screens.lesson(row, bool(row.get("old")))
        return found + [f"the sentence that teaches “{word}” does not name it. Give the word as it stands there"
                        for word, sentence in row["teaches"].items() if not term_records.named({"term": word}, sentence)]
    except BROKEN as error:
        return [f"its data has another form than asked for ({type(error).__name__}: {error})"]


def broken(row):
    return any("another form" in x for x in rules(row))


def shares(rows, most, size=lambda row: 1):
    """Neighbouring rows in groups of about the same size."""
    total = sum(map(size, rows))
    count, out, done = max(1, ceil(total / most)), [[]], 0
    for row in rows:
        if out[-1] and len(out) < count and done + size(row) / 2 > total * len(out) / count:
            out.append([])
        out[-1].append(row)
        done += size(row)
    return out


def listed(found):
    return [{"lesson": key, "point": text} for key, texts in found.items() for text in texts]


class Steps(Run):
    def advance(self):
        self.old = {r["id"]: r for r in self.scope["lessons"]}
        self.place = {key: i for i, key in enumerate(self.old)}
        self.path = self.planned() if "finished" in self.scope else self.plan()
        groups = list(enumerate(shares(self.path, MOST, lambda r: len(r["steps"]) + 1), 1))
        if (first := self.root / "first").exists():
            # Somebody wants to read these packets before the others are written.
            self.each(groups[:int(first.read_text())], lambda item: self.write(*item))
            raise Pending
        parts = self.unique(self.each(groups, lambda item: self.write(*item)))
        found = self.across([x for part in parts for x in part])

        def mended(item):
            (n, group), part = item
            points = {x["id"]: found[x["id"]] for x in part if x["id"] in found}
            return self.mend(self.frame(group), f"{n}-last", part, points, 1) if points else part
        parts = self.each(list(zip(groups, parts)), mended)
        lessons = [x for part in parts for x in part]
        self.open += [f"{x['point']} ({x['lesson']})" for x in listed(self.across(lessons))] if found else []
        self.finish(lessons)

    # The plan

    def planned(self):
        """The plan as it stands in finished lessons."""
        return [{"id": key, "needs": row["needs"], "steps": [{"id": s["id"], "can": s["can"], "words": list(s["teaches"])} for s in row["entry"]["steps"]]}
                for key, row in self.scope["finished"].items()]

    def learned(self, row, path):
        """Lessons of other courses that the learner has finished before a row, together with those that the plan asks for."""
        done = set(self.scope["start"])
        for r in self.scope["lessons"][:self.place[row] + 1]:
            more = next((p.get("needs", []) for p in path if p["id"] == r["id"]), [])
            done |= {*r["needs"], *more, *(k for n in more for k in self.scope["outside"][n]["with"])}
        return done

    def about(self, row, path):
        """What a planner, an author or a reader has to know about the course and the learner."""
        done, lessons, words = self.learned(row, path), defaultdict(list), {}
        for key, other in self.scope["outside"].items():
            if key in done:
                lessons[other["course"]].append(other["title"])
                words |= other["words"]
        return {"Course": self.scope["about"], "Earlier lessons": lessons, "Known words": words}

    def plan(self):
        """All steps of the course. A long course is planned part by part, and each planner sees the steps before."""
        done, parts = [], shares(self.scope["lessons"], PART)
        for n, part in enumerate(parts, 1):
            here = self.learned(part[0]["id"], done)
            data = {**self.about(part[0]["id"], done), "Earlier steps of this course": self.summary(done),
                    "Lessons on offer": [{"id": k, "title": o["title"], "gives": o["gives"]} for k, o in self.scope["outside"].items() if "gives" in o and k not in here],
                    "Lessons": [{**self.source(r), "needs": [self.scope["outside"][k]["title"] for k in r["needs"] if k not in here]} for r in part],
                    **({"How the course ends": self.scope["ending"]} if part is parts[-1] else {})}
            first = self.ask(f"steps-{n}", "steps", data, lambda reply: fail(self.sound(reply["lessons"], part, done)))["lessons"]

            def joined(changes):
                rows = {c["lesson"]: c for c in changes}
                if unknown := sorted(rows.keys() - {r["id"] for r in part}):
                    raise ValueError(f"{unknown} are none of these lessons")
                return [{"id": r["id"], **{k: rows.get(r["id"], r).get(k, r.get(k, [])) for k in ("steps", "needs")}} for r in first]
            reply = self.ask(f"steps-review-{n}", "steps-review", {**data, "Plan": first}, lambda reply: fail(self.sound(joined(reply["changes"]), part, done)),
                             rest=lambda _: {"changes": []})
            done += joined(reply["changes"])
        return done

    def summary(self, path):
        """What the course taught so far. Of a long course only the last steps are shown in full."""
        steps = [s for r in path for s in r["steps"]]
        early = sorted({w for s in steps[:-NEAR] for w in s["words"]}, key=str.casefold)
        return [*([{"words from the steps before": ", ".join(early)}] if early else []),
                *({"can": s["can"], **({"words": s["words"]} if s["words"] else {})} for s in steps[-NEAR:])]

    @staticmethod
    def source(row):
        return {k: v for k, v in row.items() if k not in ("node", "needs") and v}

    def sound(self, path, part, done):
        """What is wrong with the form of a plan."""
        if [r["id"] for r in path] != [r["id"] for r in part]:
            return [f"give every old lesson once and in this order: {', '.join(r['id'] for r in part)}"]
        errors, ids = [], {*self.old, *(s["id"] for r in done for s in r["steps"])}
        have = {w.casefold() for r in done for s in r["steps"] for w in s["words"]}
        for row in path:
            for step in row["steps"]:
                if set(step) != STEP or not ID.fullmatch(step["id"]) or not step["can"].strip() or not isinstance(step["words"], list):
                    errors.append(f"{row['id']}: a step needs {', '.join(sorted(STEP))} and an id of short words with hyphens")
                    continue
                if step["id"] in ids:
                    errors.append(f"{step['id']}: this id is in use. Take another one")
                if step["shape"] not in SHAPES:
                    errors.append(f"{step['id']}: {step['shape']} is no shape. Use {', '.join(sorted(SHAPES))}")
                if len(step["words"]) > 3:
                    errors.append(f"{step['id']}: {len(step['words'])} new words are too much for one step")
                ids.add(step["id"])
                have |= {w.casefold() for w in step["words"]}
            for key in row.get("needs", []):
                offer = self.scope["outside"].get(key, {})
                if "gives" not in offer or offer["after"] >= self.place[row["id"]]:
                    errors.append(f"{row['id']}: {key} is not on offer here" + (", because it builds on a later lesson of this course" if offer else ""))
                have |= {w.casefold() for n in [key, *offer.get("with", [])] for w in self.scope["outside"].get(n, {}).get("words", {})}
            if lacking := [w for w in self.old[row["id"]]["words"] if w.casefold() not in have]:
                errors.append(f"{row['id']}: no step up to here has these words: {', '.join(lacking)}")
        return errors

    # The lessons

    def frame(self, group):
        """What every author and reader of a few rows has to know about the learner."""
        return {**self.about(group[-1]["id"], self.path), "Earlier steps of this course": self.summary(self.path[:self.place[group[0]["id"]]])}

    def write(self, n, group):
        """Get a few rows from an author or from a finished run, then let others test and repair them."""
        frame, taken = self.frame(group), {*self.old, *(s["id"] for r in self.path for s in r["steps"])}
        if "finished" in self.scope:
            lessons, stage = self.finished(group), "renew"
            found = {x["id"]: points for x in lessons if (points := [*rules(x), *screens.notes(x)])}
        else:
            lessons, stage = self.author(n, group, frame, taken), "walk"
            found = self.tested(frame, f"{n}-1", lessons, lessons, self.lacking(group, lessons))
        reply = self.ask(f"{stage}-{n}", stage, {**frame, "Lessons": lessons, "Findings": listed(found)}, self.fitting(lessons, taken), rest=lambda _: {"changes": []})
        new, touched = apply(lessons, reply["changes"])
        found = self.tested(frame, f"{n}-2", new, [x for x in new if x["id"] in touched], self.lacking(group, new))
        return self.mend(frame, n, new, found, 1)

    def finished(self, group):
        """The lessons of a few rows as they were finished before."""
        out = []
        for row in group:
            done = self.scope["finished"][row["id"]]
            out += [{k: v for k, v in step.items() if k != "checked"} for step in done["entry"]["steps"]]
            out.append(self.whole({"id": row["id"], **{k: done["entry"][k] for k in JOINT}, **done["published"]}))
        return out

    def author(self, n, group, frame, taken):
        """The first version of a few rows."""
        rest = self.path[self.place[group[-1]["id"]] + 1:]
        data = {**frame, "Words taught later": sorted({w for r in rest for s in r["steps"] for w in s["words"]}, key=str.casefold),
                "Lessons": [{**self.source(self.old[r["id"]]), "steps": r["steps"]} for r in group]}
        order = [k for r in group for k in [*(s["id"] for s in r["steps"]), r["id"]]]

        def check(reply):
            errors, ids = [], [x["id"] for x in reply["lessons"]]
            if [k for k in ids if k in set(order)] != order or not ids or ids[-1] != order[-1]:
                errors.append(f"write these lessons in this order: {', '.join(order)}")
            if twice := sorted({k for k in ids if ids.count(k) > 1 or not ID.fullmatch(k)} | set(ids) & (taken - set(order))):
                errors.append(f"each lesson needs an id of its own: {', '.join(twice)}")
            for row in reply["lessons"]:
                old = self.old.get(row["id"])
                need, may = JOINT | {"id", "lesson"}, {"title", *(k for k in KEPT if k in (old or {}))}
                if not old and (reason := misshapen(row)):
                    errors.append(f"{row['id']}: {reason}")
                elif old and (lacking := sorted(need - set(row))):
                    errors.append(f"{row['id']}: missing {', '.join(lacking)}")
                elif old and (extra := sorted(set(row) - need - may)):
                    errors.append(f"{row['id']}: unexpected {', '.join(extra)}")
                elif old and (reasons := [r for k in KEPT if k in row and (r := moved(old, k, row[k]))]):
                    errors += [f"{row['id']}: {r}" for r in reasons]
                elif broken(self.whole(row)):
                    errors += [f"{row['id']}: {x}" for x in rules(self.whole(row)) if "another form" in x]
            return fail(errors)
        return [completed(self.whole(x)) for x in self.ask(f"screens-{n}", "screens", data, check)["lessons"]]

    def whole(self, row):
        """An old lesson together with the texts that it keeps."""
        if not (old := self.old.get(row["id"])):
            return row
        return {"id": row["id"], "old": True, **{k: old[k] for k in ("title", *KEPT) if k in old}, **{k: v for k, v in row.items() if k not in ("id", "title")}}

    def lacking(self, group, lessons):
        """Words that later lessons rely on and that no lesson of these rows teaches."""
        have, wanted = {w.casefold() for x in lessons for w in x["teaches"]}, {w.casefold() for r in self.old.values() for w in r["words"]}
        return {s["id"]: [f"later lessons rely on the word “{w}”. Explain it on a screen and put this sentence under exactly this name into `teaches`"
                          for w in s["words"] if w.casefold() in wanted - have] for r in group for s in r["steps"]}

    def tested(self, frame, name, lessons, todo, more=None):
        """What fixed rules find in all of these lessons and what a run without the key finds in the changed ones."""
        found = defaultdict(list, {k: list(v) for k, v in (more or {}).items()})
        for row in lessons:
            found[row["id"]] += rules(row)
        shown = [x for x in todo if not broken(x)]
        for row in shown:
            found[row["id"]] += screens.notes(row)
        if shown:
            ids, taught = {x["id"] for x in shown}, {w: s for x in lessons for w, s in x["teaches"].items()}

            def check(reply):
                whole = isinstance(reply["doubts"], list) and set(reply["answers"]) == ids and all(isinstance(a, dict) for a in reply["answers"].values())
                return fail([] if whole else [f"answer exactly these lessons: {', '.join(sorted(ids))}"])
            reply = self.ask(f"try-{name}", "try", {"Known words": {**frame["Known words"], **taught}, "Lessons": [screens.blind(x) for x in shown]}, check,
                             rest=lambda _: {"answers": {k: {} for k in ids}, "doubts": []})
            for row in shown:
                found[row["id"]] += [f"{screens.spot(d['where'])}: the key says “{d['key']}”, somebody without the key says “{d['given']}”"
                                     for d in screens.differences(row, reply["answers"].get(row["id"], {}))]
            for doubt in reply["doubts"]:
                if isinstance(doubt, dict) and doubt.get("lesson") in ids:
                    found[doubt["lesson"]].append(f"{screens.spot(doubt.get('where', ''))}: {doubt.get('problem', '')}")
        return {k: v for k, v in found.items() if v}

    @staticmethod
    def fitting(lessons, taken):
        ids = taken | {x["id"] for x in lessons}
        return lambda reply: fail([x for c in reply["changes"] if (x := misfit(lessons, c, ids))])

    def mend(self, frame, name, lessons, found, turn):
        """Repair what the last test found, until nothing is left. A point that the reader refuses counts as settled."""
        while found:
            if turn >= ROUNDS:
                self.open += [f"{x['point']} ({x['lesson']})" for x in listed(found)]
                break
            some = [x for x in lessons if x["id"] in found]
            changes = self.ask(f"amend-{name}-{turn}", "amend", {**frame, "Lessons": some, "Findings": listed(found)}, self.fitting(some, set()),
                               rest=lambda _: {"changes": []})["changes"]
            lessons, touched = apply(lessons, changes)
            turn += 1
            found = self.tested(frame, f"{name}-amend-{turn}", lessons, [x for x in lessons if x["id"] in touched])
        return lessons

    # The whole course

    @staticmethod
    def unique(parts):
        """Two authors may choose the same id for a lesson that they added."""
        seen = set()
        for part in parts:
            for x in part:
                key, n = x["id"], 2
                while x["id"] in seen:
                    x["id"], n = f"{key}-{n}", n + 1
                seen.add(x["id"])
        return parts

    def across(self, lessons):
        """What only the whole course shows: repeated tasks and cards, and words that come before their explanation. The pictures are drawn once as well."""
        found, tasks, cards, home = defaultdict(list), {}, {}, {}
        for key, points in figures.drawn(lessons).items():
            found[key] += [f"{x}. Nobody could read that on a phone, so use shorter names or fewer parts" for x in points]
        plain = lambda text: " ".join(text.casefold().split())
        for i, x in enumerate(lessons):
            for word in x["teaches"]:
                home.setdefault(word.casefold(), (i, word))
        for x in lessons:
            for text in filter(None, [x.get("task"), *(r["task"] for r in x["reviews"]), *(r["task"] for _, r in screens.asked(x))]):
                if tasks.setdefault(plain(text), x["id"]) != x["id"]:
                    found[x["id"]].append(f"the lesson {tasks[plain(text)]} asks the same problem: {text[:80]}")
            for question, *_ in x["cards"]:
                if plain(question) in self.scope["cues"] or cards.setdefault(plain(question), x["id"]) != x["id"]:
                    found[x["id"]].append(f"another card asks the same question: {question}")
        known = {w.casefold() for k in self.learned(self.path[-1]["id"], self.path) for w in self.scope["outside"].get(k, {}).get("words", {})}
        texts = ["\n".join(filter(None, [x["lesson"], x.get("task"), *(s.get(k) for s in x["screens"] for k in ("text", "ask")), *(r["task"] for r in x["reviews"]),
                                         *(q for q, *_ in x["cards"])])) for x in lessons]
        # A single letter is a sign only inside a formula or in code. Elsewhere it is an article or a name.
        signs = ["\n".join(QUIET.findall(text)) for text in texts]
        for i, word in home.values():
            if word.casefold() in known:
                continue
            uses = (x for x, text, sign in zip(lessons[:i], texts, signs) if word.casefold() not in {w.casefold() for w in x["words"]}
                    and (re.search(rf"(?<![A-Za-z\\]){re.escape(word)}(?![A-Za-z])", sign) if len(word) == 1 else term_records.locate({"term": word}, text) is not None))
            # A word that comes up early again and again has an everyday sense. The first places show whether this one is meant.
            for x in islice(uses, EARLY):
                found[x["id"]].append(f"it uses “{word}”, which the later lesson {lessons[i]['id']} explains")
        return dict(found)

    def finish(self, lessons):
        """Give each row of small lessons to the old lesson that follows it."""
        out, row, needs = {}, [], {r["id"]: r.get("needs", []) for r in self.path}
        for x in lessons:
            if not x.get("old"):
                row.append({**x, "checked": stamp(x)})
                continue
            old, entry = self.old[x["id"]], {k: x[k] for k in JOINT}
            out[x["id"]] = {"needs": needs[x["id"]], "entry": {**entry, "steps": row, "checked": stamp(entry, x if "task" in x else {"lesson": x["lesson"]})},
                            "published": {k: x[k] for k in ("lesson", *KEPT) if k in x and x[k] != old.get(k)}}
            row = []
        (self.root / "draft.json").write_text(dump({"course": self.course, "lessons": out}), encoding="utf-8")
        (self.root / "open.json").write_text(dump(self.open), encoding="utf-8")


# The finished course

def field_of(space, course):
    return next((field for field, name in space.manifest["bachelor"].items() if course in space.read(name)), None)


def lessons_of(space, course):
    return [row for part in next(c for c in space.manifest["courses"] if c["id"] == course)["modules"] for row in space.read(part["file"])]


def restamp(space, at, problem):
    """A run without the key has solved the clearer wording again. A stored calculation stays if it still gives the answer."""
    rows = space.read(CHECKS)
    if at in rows and rows[at]["stamp"] != answer_checks.stamp(problem):
        rule = rows[at]["check"]
        rows[at] = {"stamp": answer_checks.stamp(problem), "check": {"manual": "A run without the key solved the clearer wording and came to this answer."}
                    if answer_checks.mismatch(rule, problem["answers"]) else rule}


def install(space, draft):
    """Put the small lessons in front of the published ones. IDs, the places of cards and saved progress stay as they are."""
    course, rows = draft["course"], deepcopy(draft["lessons"])
    name = space.manifest.setdefault("steps", {}).setdefault(course, f"steps/{course}.json")
    old = space.read(name)
    if field := field_of(space, course):
        units = {u["id"]: u for u in space.read(space.manifest["bachelor"][field])[course]["units"]}
    else:
        units = {r["id"]: r for r in lessons_of(space, course)}
    if lacking := sorted(units.keys() - rows.keys() - old.keys()) + sorted(rows.keys() - units.keys()):
        raise ValueError(f"{course}: give each published lesson its small lessons: {', '.join(lacking)}")
    old |= {key: row["entry"] for key, row in rows.items()}
    needs = [n for row in rows.values() for n in row["needs"]]
    if field:
        for key, row in rows.items():
            if review := row["published"].pop("review", None):
                space.read(space.manifest["reviewProblems"])[f"{course}:{key}"] = review
                restamp(space, f"{course}:{key}/review", review)
            units[key].update(row["published"])
            units[key].pop("tutorial", None)
            restamp(space, f"{course}:{key}/practice", units[key])
        compact = space.read(COMPACT)
        if left := [k for k in compact.pop(course, []) if k not in rows]:
            compact[course] = left
        plan = next(f for f in space.manifest["fields"] if f["id"] == field)
        module = next(m for m in space.read(space.manifest["programs"][field]) if m["id"] == course)
        for other in dict.fromkeys(c["id"] for n in needs for c in space.manifest["courses"] if any(r["id"] == n for r in lessons_of(space, c["id"]))):
            if other not in module["requires"]:
                module["requires"].append(other)
            if other not in plan["courseIds"]:
                # Basic skills come first in every study plan.
                plan["courseIds"].insert(0, other)
                plan["semesters"][other] = 1
        return course
    for key, row in rows.items():
        unit, texts = units[key], row["published"]
        for part in ("introduction", "explanation", "example"):
            unit.pop(part, None)
        unit["lesson"] = texts.get("lesson", unit.get("lesson"))
        if cards := texts.get("cards"):
            for card, (question, answer, *wrong) in zip(unit["definitions"], cards):
                card.update(question=question, answer=answer, **({"wrong": wrong[0]} if wrong else {}))
            for card, (question, answer, *wrong) in zip([c for c in facts_of(space) if c["prerequisites"][0] == key], cards[len(unit["definitions"]):]):
                card.update(front=question, back=answer, **({"wrong": wrong[0]} if wrong else {}))
                if card["kind"] == "translation":
                    # Its new question asks for the idea. The app gives the German words itself.
                    card["kind"] = "definition"
                    for name in ("sourceLanguage", "targetLanguage"):
                        card.pop(name, None)
        if tasks := texts.get("tasks"):
            asked = [*unit["practice"], unit["review"], unit["diagnostic"]]
            for problem, task in zip(asked, tasks):
                problem.update(prompt=task["task"], choices=[task["answers"][0], *task["other choices"]], explanation=task["solution"])
            for task in tasks[len(asked):]:
                space.read(space.manifest["applications"])[key].update(prompt=task["task"], acceptedAnswers=task["answers"], explanation=task["solution"])
    # The lessons of the course now form one path, so a word needs only one explanation.
    graph = {r["id"]: r["prerequisites"] for c in space.manifest["courses"] for r in lessons_of(space, c["id"])}
    for before, key in zip([None, *units], units):
        graph[key] += [n for n in dict.fromkeys([*([before] if before else []), *rows.get(key, {}).get("needs", [])]) if n not in graph[key]]
    for key, extra in redundant_prerequisites(graph).items():
        graph[key][:] = [n for n in graph[key] if n not in extra]
    return course


def settle(space, courses):
    """Let the sentences on the screens take the place of the old explanations wherever a later lesson quotes them."""
    catalog = space.compile()
    lessons, records, legacy = term_records.Lessons(catalog), space.read(term_records.RECORDS), space.read(term_records.LEGACY)
    titles = {c["id"]: c["title"] for c in [*catalog["courses"], *catalog["degreeModules"]]}
    for course in courses:
        node = (lambda key: f"{course}:{key}") if field_of(space, course) else (lambda key: key)
        bank, first = space.read(space.manifest["steps"][course]), {}
        order = [k for k in lessons.stamps if k in {node(key) for key in bank}]
        for at in order:
            words = taught(bank[at.removeprefix(f"{course}:")])
            records[at] = {"text": lessons.stamps[at], "terms": [{"term": w, "quote": s} for w, s in words.items()]}
            legacy.pop(at, None)
            for word, sentence in words.items():
                first.setdefault(word.casefold(), (at, sentence))
        left, held = [], set()
        for spec in space.policy["concepts"]:
            if spec["introducedBy"] in bank or spec["introducedBy"] in order:
                found = next((first[w.casefold()] for w in [spec["term"], *spec.get("aliases", [])] if w.casefold() in first), None)
                if not found or (found[0], spec["term"].casefold()) in held or term_records.locate(spec, found[1]) is None:
                    continue
                spec = {**spec, "introducedBy": found[0], "evidence": found[1]}
                held.add((found[0], spec["term"].casefold()))
            left.append(spec)
        space.policy["concepts"] = left
    term_records.renew(lessons, records, {})
    for row in records.values():
        for i, term in enumerate(row["terms"]):
            source = term.get("from")
            if source in lessons.divided and lessons.explanation(source, term["quote"]) is None:
                # The old explanation is gone, because no task and no card needs the word. The lesson that uses it is divided next.
                row["terms"][i] = {**{k: term[k] for k in ("term", "aliases") if k in term}, "note": f"An earlier version of {titles[lessons.blocks[source][0].owner]} explained this word."}
    return catalog


def verify(space, catalog, courses):
    """All that the fixed rules find after an installation."""
    records, found = space.read(term_records.RECORDS), []
    found += [f"{x['at']}: {x['issue']}" for x in answer_checks.audit(catalog, space.read(CHECKS))["issues"]]
    found += [f"{x['node']} [{x['term']}] {x['issue']}" for x in term_records.audit(catalog, records, space.read(term_records.LEGACY))["issues"]]
    found += [f"{x['node']} {x['field']}: {x['term']} {x['reason']} ({x['context']})" for x in audit_paths(catalog, space.policy, records=records, require_coverage=True)["errors"]]
    cards = defaultdict(dict)
    for course, name in space.manifest["steps"].items():
        for key, entry in space.read(name).items():
            for row in entry["steps"]:
                for question, answer, *wrong in row["cards"]:
                    cards[" ".join(question.casefold().split())][f"{course}:{key}/{row['id']}"] = "" if wrong else answer
    for module in catalog["degreeModules"]:
        for unit in [*module["units"], module]:
            for question, answer, *wrong in unit["cards"]:
                cards[" ".join(question.casefold().split())][f"{module['id']}:{unit['id']}"] = "" if wrong else answer
    found += [f"one question on the cards of {', '.join(sorted(places))}: {question}" for question, places in cards.items() if doubtful(places, courses)]
    return found


def doubtful(places, courses):
    """Whether nobody can tell which card is meant. Two courses may ask for the same thing, or offer answers that show what they mean."""
    homes = [p.split(":")[0] for p in places]
    typed = [a for a in places.values() if a and screens.typed(a)]
    return bool(set(homes) & set(courses)) and (len(homes) > len(set(homes)) or any(not answer_checks.agrees(a, typed[:1]) for a in typed[1:]))


def divided(workspace, course):
    """Whether a course consists of small lessons already."""
    return (Path(workspace).parent / "steps" / f"{course}.json").exists()


def shelve(workspace, root):
    """Install a finished draft and say how that went. A process of its own does the work, because it loads every course."""
    done = subprocess.run([sys.executable, "-m", "osblp.course_steps", "apply", str(workspace), str(root / "draft.json")], capture_output=True, text=True)
    left = len(json.loads((root / "open.json").read_text(encoding="utf-8")))
    return f"installed with {left} open points" if not done.returncode else f"needs a look before it can be installed: {(done.stdout + done.stderr).strip()[-600:]}"


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = cli.add_subparsers(dest="action", required=True)
    start = sub.add_parser("start")
    for name in ("dir", "workspace"):
        start.add_argument(name, type=Path)
    start.add_argument("course")
    again = sub.add_parser("renew")
    for name in ("dir", "finished"):
        again.add_argument(name, type=Path)
    line = sub.add_parser("order")
    line.add_argument("workspace", type=Path)
    line.add_argument("fields", nargs="*", help="Fields that come first, for example cs math ee")
    for name in ("check", "apply"):
        action = sub.add_parser(name)
        action.add_argument("workspace", type=Path)
        action.add_argument("draft", type=Path, nargs="+")
    args = cli.parse_args(argv)
    if args.action == "start":
        return begin(args.dir, args.workspace, args.course)
    if args.action == "renew":
        return renew(args.dir, args.finished)
    space = Workspace(args.workspace)
    if args.action == "order":
        return print("\n".join(f"{c} steps" for c in order(space.compile(), space.manifest.get("steps", {}), args.fields)))
    courses = [install(space, json.loads(path.read_text(encoding="utf-8"))) for path in args.draft]
    catalog = settle(space, courses)
    found = verify(space, catalog, courses)
    print("\n".join(found) or f"{', '.join(courses)}: no faults")
    if found:
        raise SystemExit(1)
    if args.action == "apply":
        print("\n".join(space.save()))
        refresh(space, space.root.parent)


if __name__ == "__main__":
    main()
