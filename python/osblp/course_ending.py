"""Put the ending of a course into the words that its lessons teach.

The ending is the case study, the transfer tasks and the final problem. Most of these texts are older than the lessons, and
learners meet them right after the last one. A word that only the ending uses would need a sentence of its own in some lesson,
where nobody sees what it is for. So the author rewrites these texts with the words of the course. A separate run compares both
versions and calculates everything again. Places, given numbers, questions and results stay.
"""
from copy import deepcopy

from .course_join import NUMBER
from .course_run import LIMITS, NEAR, ROUNDS
from .course_text import TABLE, fail, style, words
from .programs import recall_flags
from .recall_checks import _leak

CASE = ("lesson", "cards", "task", "solution")
CASE_WORDS, MOST = 180, 120  # Words in the case study and in every other text, unless the old one is longer.


def published(space, row):
    """The case study and the published tasks of a course, without titles and targets."""
    tasks = space.exams(row["id"]).get(row["id"], [])
    return {**{k: deepcopy(row[k]) for k in CASE},
            "challenges": [{k: deepcopy(v) for k, v in task.items() if k not in ("title", "targets")} for task in tasks]}


def spots(value, way=""):
    """Every text with its place, such as challenges/0/checks/1."""
    if isinstance(value, str):
        yield way, value
        return
    for key, item in value.items() if isinstance(value, dict) else enumerate(value):
        yield from spots(item, f"{way}/{key}" if way else str(key))


def cue(question):
    return " ".join(question.casefold().split())


def faults(old, new, cues=(), keep=()):
    """What a new version must not lose or break. The second reader compares the rest."""
    before, after = dict(spots(old)), dict(spots(new))
    if before.keys() != after.keys():
        yield f"every text keeps its place. Look at {', '.join(sorted(before.keys() ^ after.keys()))}"
        return
    for sentence in keep:
        if not any(sentence in text for text in after.values()):
            yield f"keep this sentence word for word: {sentence}"
    for at, text in after.items():
        if text == (was := before[at]):
            continue
        yield from (f"{at}: {x}" for x in style(text))
        # A task without one of its numbers cannot be solved.
        if at.endswith(("task", "prompt")) and (lost := sorted(set(NUMBER.findall(was)) - set(NUMBER.findall(text)))):
            yield f"{at}: these numbers are missing: {', '.join(lost)}"
        size, most = words(TABLE.sub(" ", text)), max(CASE_WORDS if at == "lesson" else MOST, words(TABLE.sub(" ", was)))
        if size > most:
            yield f"{at} has {size} words. Use at most {most}"
    shown = [{"id": f"cards/{i}", "kind": "theorem", "front": q, "back": a} for i, (q, a) in enumerate(new["cards"]) if [q, a] != old["cards"][i]]
    yield from (f"{f['card']}: {f['check']}{LIMITS.get(f['check'], '')}" for f in recall_flags([], shown))
    for card in shown:
        if _leak(card["front"], card["back"]):
            yield f"{card['id']}: the question already gives the answer"
        if cue(card["front"]) in cues:
            yield f"{card['id']}: another card asks the same question"


def restored(old, new, places):
    """Take back the texts at these places, together with those that they must agree with."""
    out = deepcopy(new)
    for kind, *way in (place.strip("/").split("/") for place in places):
        if kind in ("cards", "challenges"):
            out[kind][int(way[0])] = deepcopy(old[kind][int(way[0])])
        else:
            out.update({k: old[k] for k in CASE if k != "cards"})
    return out


def reword(run, draft, glossary):
    """Ask for the ending in plain words and take what a second reader confirms."""
    if not (old := run.scope.get("ending")):
        return
    space = run.install(draft)
    course = next(m for m in space.compile()["degreeModules"] if m["id"] == run.course)
    short = len(course["units"]) <= NEAR
    about = {"Course": {**run.scope["about"], "titles of the ending": [course["caseTitle"], *(
                 c["title"] for c in course.get("challenges", [])[:len(old["challenges"])])]},
             "Lessons": [{"title": u["title"], **({"text": u["lesson"]} if short else {})} for u in course["units"]],
             "Words that the lessons explain": {i["term"]: i["sentence"] for k in run.order for i in glossary.get(k, [])},
             "Words known before the course": ", ".join(run.scope["terms"])}
    cues = {*run.scope["cues"], *(cue(q) for u in course["units"] for q, *_ in u["cards"])} - {cue(q) for q, *_ in old["cards"]}
    text = "\n".join(t for _, t in spots(old))
    quoted = {s["evidence"] for s in space.policy["concepts"] if s["introducedBy"] == run.course}
    quoted |= {r["quote"] for r in (r for row in run.bank.records.values() for r in row["terms"]) if r.get("from") == run.course}
    keep = sorted(s for s in quoted if s in text)

    def check(reply):
        return fail(list(faults(old, reply, cues, keep)))

    def compared(reply):
        places = dict(spots(new))
        return fail([f"fault {i}: give at, problem and fix, and name one text with at" for i, f in enumerate(reply["faults"], 1)
                     if set(f) != {"at", "problem", "fix"} or f["at"] not in places])
    new = run.ask("ending", "ending", {**about, **({"Keep word for word": keep} if keep else {})}, check, old, rest=lambda _: old)
    for turn in range(1, ROUNDS + 1):
        if new == old:
            return
        found = run.ask(f"ending-review-{turn}", "ending-review", {**about, "Before": old, "After": new}, compared)["faults"]
        if not found:
            break
        if turn == ROUNDS:
            run.open.extend(f"ending {f['at']}: {f['problem']}" for f in found)
            new = restored(old, new, [f["at"] for f in found])
            break
        new = run.ask(f"ending-repair-{turn}", "ending", {**about, "Faults that a separate reviewer found": found}, check, new, rest=lambda _, new=new: new)
    if new != old:
        draft["ending"] = new
