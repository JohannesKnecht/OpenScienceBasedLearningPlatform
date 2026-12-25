"""Check lessons that consist of small screens. On each screen the learner acts once and then reads why.

These rules cost nothing, so they run before any model looks at a lesson. They keep a screen short, make sure that a
question can be answered and hold every card to one small fact.
"""
from collections import Counter
import json
import re

from . import figures
from .audit import digest
from .course_text import style, tables, words
from .programs import recall_flags

KINDS = ("choices", "answers", "order", "pairs", "tap")
SCREEN = {"text", "figure", "ask", "why", *KINDS}
PROBLEM = {"task", "answers", "solution"}
COUNT, NEW, OLD = 3, 3, 2  # Cards of a new lesson, its reviews and the reviews of a published lesson.
# An answer on a card is rated by the learner. Half of all yes-or-no answers would be right by chance.
CLOSED = re.compile(r"(?:is|are|was|were|does|do|did|can|could|has|have|had|will|would|should|must|may)\b(?!.*\bor\b)", re.I)
VAGUE = re.compile(r"\b(?:here|(?:in|of|for|from) (?:this|the) (?:example|case|model|picture|figure|lesson|screen|setting|convention))\b", re.I)
# Feedback speaks about the matter. It neither judges the learner nor the answer.
VERDICT = re.compile(r"(?:wrong|incorrect|correct|right|no|yes|well done|good job|great|excellent|perfect|sorry|oops|unfortunately)\b(?=[.,!:]|$)"
                     r"|.*\b(?:that|this|it) is (?:wrong|incorrect)\b", re.I)


def screen(row):
    """What is wrong with one screen."""
    if extra := set(row) - SCREEN:
        yield f"unknown {sorted(extra)}"
    kinds = [k for k in KINDS if k in row]
    if len(kinds) != 1 or not row.get("ask", "").strip():
        yield f"each screen needs `ask` and exactly one of {', '.join(KINDS)}"
        return
    kind = kinds[0]
    text = row.get("text", "")
    if not text.strip() and "figure" not in row:
        yield "show a text or a figure before the question"
    size = words("\n".join(line for line in text.split("\n") if not line.startswith("|")))
    if size > 48:
        yield f"the text has {size} words. Use at most 40"
    if words(row["ask"]) > 30:
        yield f"the question has {words(row['ask'])} words. Use at most 25"
    if kind != "choices" and not row.get("why", "").strip():
        yield "give the reason in `why`"
    if kind == "choices":
        options = row["choices"]
        if not 2 <= len(options) <= 4 or len({c[0].strip().casefold() for c in options}) != len(options):
            yield "give two to four different choices"
        for choice, feedback in options:
            if not choice.strip() or not feedback.strip():
                yield "each choice needs a text and a feedback"
            if words(feedback) > 32:
                yield f"the feedback on “{choice}” has {words(feedback)} words. Use at most 25"
            if match := VERDICT.match(feedback):
                yield f"the feedback on “{choice}” judges with “{match[0]}”. Say what was mixed up instead"
    elif kind == "answers":
        yield from answers(row["answers"])
    elif kind == "order":
        if not 3 <= len(row["order"]) <= 6 or len(set(row["order"])) != len(row["order"]):
            yield "sort three to five different items"
    elif kind == "pairs":
        if not 2 <= len(row["pairs"]) <= 5 or any(len({p[side].strip() for p in row["pairs"]}) != len(row["pairs"]) for side in (0, 1)):
            yield "match two to four pairs without a repeated half"
    if "figure" in row:
        found = figures.faults(row["figure"])
        yield from found
        if kind == "tap" and not found:
            parts = figures.names(row["figure"])
            if parts[row["tap"]] != 1:
                yield f"“{row['tap']}” has to stand once in the figure. It holds {sorted(parts)}"
            if len(parts) < 2:
                yield "with one part in the figure there is nothing to decide"
            if row["tap"] in row["figure"].get("mark", []):
                yield "the mark in the figure gives the answer away"
    elif kind == "tap":
        yield "`tap` needs a figure"


def answers(rows):
    if not rows or not all(isinstance(a, str) and a.strip() for a in rows):
        yield "give at least one answer as a text"
    elif long := next((a for a in rows if len(a) > 40 or "$" in a), None):
        yield f"nobody types “{long}” on a phone. Ask for a number or one word"


def asked(row):
    """The published problems that an old lesson keeps for later days. Some have choices, the right one is in `answers`."""
    return [(f"old {i}", r) for i, r in enumerate([*filter(None, [row.get("review")]), *row.get("tasks", [])], 1)]


def problem(row, name):
    if set(row) != PROBLEM or not all(str(row[k]).strip() for k in PROBLEM):
        yield f"{name}: give task, answers and solution"
        return
    yield from (f"{name}: {x}" for x in answers(row["answers"]))
    if words(row["task"]) > 80:
        yield f"{name}: the task has {words(row['task'])} words. Use at most 60"


def cards(rows, name="card"):
    shown = [{"id": f"{name} {i}", "kind": "theorem", "front": q, "back": a} for i, (q, a) in enumerate(rows, 1)]
    for flag in recall_flags([], shown):
        yield f"{flag['card']}: {flag['check']}"
    for card in shown:
        front, back = card["front"], card["back"]
        if words(front) > 20:
            yield f"{card['id']}: the question has {words(front)} words. Use at most 18"
        if words(back) > 14:
            yield f"{card['id']}: the answer has {words(back)} words. Use at most 12"
        if CLOSED.match(front) or re.match(r"(?:yes|no)(?:[.,:!]|$)", back, re.I):
            yield f"{card['id']}: a yes-or-no question can be guessed. Ask for the thing itself"
        if match := VAGUE.search(front):
            yield f"{card['id']}: “{match[0]}” means nothing on a card. Name the thing"


def lesson(row, old=False):
    """Everything that fixed rules can find in one lesson. An old lesson keeps its published title, task and cards."""
    found = []
    steps = row["screens"]
    if not 4 <= len(steps) <= 8:
        found.append(f"{len(steps)} screens. Use five to seven")
    for i, step in enumerate(steps, 1):
        try:
            found += [f"screen {i}: {x}" for x in screen(step)]
        except (TypeError, ValueError, KeyError, IndexError, AttributeError) as error:
            found.append(f"screen {i}: its data has another form ({type(error).__name__}: {error})")
    if len({k for s in steps for k in KINDS if k in s}) < 2:
        found.append("use at least two kinds of questions")
    if not 4 <= words(row["lesson"]) <= 42:
        found.append(f"`lesson` has {words(row['lesson'])} words. Keep the idea in at most 35")
    if not 2 <= words(row["can"]) <= 15:
        found.append(f"`can` has {words(row['can'])} words. Use at most 12")
    shown = "\n".join(s.get("text", "") for s in steps)
    if len(row["teaches"]) > 3:
        found.append(f"it teaches {len(row['teaches'])} new words. Make another lesson")
    for word, sentence in row["teaches"].items():
        if sentence not in shown:
            found.append(f"the sentence that teaches “{word}” is on no screen")
    seen = json.dumps({k: v for k, v in row.items() if k not in ("words", "teaches", "can")}, ensure_ascii=False).casefold()
    for word, sentence in row["words"].items():
        if word.casefold() not in seen:
            found.append(f"no screen uses “{word}”, so it needs no help")
        if words(sentence) > 24:
            found.append(f"the help for “{word}” has {words(sentence)} words. Use at most 20")
    reviews = row.get("reviews", [])
    if len(reviews) != (OLD if old else NEW):
        found.append(f"{len(reviews)} reviews. Give {OLD if old else NEW}")
    for i, review in enumerate(reviews, 1):
        found += problem(review, f"review {i}")
    if old:
        # Learners know these cards and problems. Only what nobody can answer on a phone gets clearer words.
        found += [f"task: {x}" for x in answers(row["answers"])] if "task" in row else []
        found += [f"{name}: {x}" for name, task in asked(row) if "other choices" not in task for x in answers(task["answers"])]
        found += cards(row.get("cards", []))
    else:
        if not 1 <= words(row["title"]) <= 9:
            found.append("the title needs at most 7 words")
        found += problem({k: row.get(k, "") for k in PROBLEM}, "task")
        if len(row["cards"]) != COUNT:
            found.append(f"{len(row['cards'])} cards. Give {COUNT}")
        found += cards(row["cards"])
    tasks = Counter(" ".join(t.casefold().split()) for t in [row.get("task", ""), *(r.get("task", "") for r in [*reviews, *(r for _, r in asked(row))])] if t)
    found += [f"the same problem stands twice: {t[:50]}" for t, n in tasks.items() if n > 1]
    prose = {k: v for k, v in row.items() if k != "teaches"}
    for step in prose["screens"]:
        found += tables(step.get("text", ""))
    found += style({**prose, "screens": [{k: v for k, v in s.items() if k != "figure"} for s in steps]})
    return found


def mixed(count, key):
    """An order that looks random and is the same in every run. It never leaves everything in its place."""
    order = sorted(range(count), key=lambda i: digest([key, i]))
    return [*order[1:], order[0]] if order == list(range(count)) and count > 1 else order


def blind(row):
    """A lesson as somebody sees it who has no key. The letters of the choices are mixed."""
    shown = []
    for i, step in enumerate(row["screens"], 1):
        view = {"screen": i, **{k: step[k] for k in ("text", "figure", "ask") if k in step}}
        for kind in ("choices", "order"):
            if kind in step:
                view[kind] = {chr(97 + n): step[kind][k][0] if kind == "choices" else step[kind][k]
                              for n, k in enumerate(mixed(len(step[kind]), [row["id"], i]))}
        if "pairs" in step:
            view["left"] = [p[0] for p in step["pairs"]]
            view["right"] = {chr(97 + n): step["pairs"][k][1] for n, k in enumerate(mixed(len(step["pairs"]), [row["id"], i]))}
        if "tap" in step:
            view["tap"] = sorted(figures.names(step["figure"]))
        shown.append(view)
    problems = {**({"task": row["task"]} if "task" in row else {}), **{f"review {i}": r["task"] for i, r in enumerate(row["reviews"], 1)}}
    for name, task in asked(row):
        options = [*task["answers"], *task.get("other choices", [])]
        problems[name] = {"task": task["task"], "choices": {chr(97 + n): options[k] for n, k in enumerate(mixed(len(options), [row["id"], name]))}} \
            if "other choices" in task else task["task"]
    return {"id": row["id"], "title": row["title"], "screens": shown, **problems}


def key(row):
    """The right replies to `blind` in the same letters."""
    out = {}
    for i, step in enumerate(row["screens"], 1):
        order = mixed(len(next((step[k] for k in ("choices", "order", "pairs") if k in step), [])), [row["id"], i])
        place = {k: chr(97 + n) for n, k in enumerate(order)}
        if "choices" in step:
            out[str(i)] = [place[0]]
        elif "order" in step or "pairs" in step:
            out[str(i)] = ["".join(place[k] for k in range(len(order)))]
        else:
            out[str(i)] = step.get("answers") or [step["tap"]]
    if "task" in row:
        out["task"] = row["answers"]
    out |= {f"review {i}": r["answers"] for i, r in enumerate(row["reviews"], 1)}
    for name, task in asked(row):
        out[name] = [chr(97 + mixed(1 + len(task["other choices"]), [row["id"], name]).index(0))] if "other choices" in task else task["answers"]
    return out


def differences(row, replies, agrees):
    """Questions where somebody without the key came to another answer."""
    for place, accepted in key(row).items():
        given = str(replies.get(place, "")).strip()
        plain = re.sub(r"[\s,]", "", given).casefold()
        if not (agrees(given, accepted) or plain in {re.sub(r"[\s,]", "", a).casefold() for a in accepted}):
            yield {"where": place, "key": accepted[0], "given": given}
