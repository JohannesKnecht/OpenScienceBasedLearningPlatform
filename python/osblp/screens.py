"""Check lessons that consist of small screens. On each screen the learner acts once and then reads why.

These rules cost nothing, so they run before any model looks at a lesson. They keep a screen short, make sure that a
question can be answered and hold every card to one small fact. The kinds of questions stand in questions.py.
"""
from collections import Counter
import json
import re

from . import questions
from .answer_checks import agrees, number
from .audit import digest
from .course_text import laid_out, style, tables, words
from .programs import recall_flags
from .questions import KINDS, VERDICT, kind_of

SCREEN = {"text", "ask", "why", *questions.FIELDS}
PROBLEM = {"task", "answers", "solution"}
ASKED = {"task", "solution", *questions.FIELDS}  # What a problem can hold if it asks for more than a typed answer.
COUNT, NEW, OLD = 3, 3, 4  # Cards of a new lesson, its reviews and the larger problems of the published lesson at the end of a row.
NEWER = {"build", "fill", "place", "switch"}  # Ways to act that need a moment of getting used to.
# An answer on a card is rated by the learner. Half of all yes-or-no answers would be right by chance.
CLOSED = re.compile(r"(?:is|are|was|were|does|do|did|can|could|has|have|had|will|would|should|must|may)\b(?!.*\bor\b)", re.I)
VAGUE = re.compile(r"\b(?:here|(?:in|of|for|from) (?:this|the) (?:example|case|model|picture|figure|lesson|screen|setting|convention))\b", re.I)


def screen(row):
    """What is wrong with one screen."""
    if extra := set(row) - SCREEN:
        yield f"unknown {sorted(extra)}"
    kind, text = kind_of(row), row.get("text", "")
    if not kind or not row.get("ask", "").strip():
        yield f"each screen needs `ask` and exactly one of {', '.join(KINDS)}"
        return
    if not text.strip() and "figure" not in row:
        yield "show a text or a figure before the question"
    size = words("\n".join(line for line in text.split("\n") if not line.startswith("|")))
    if size > 48:
        yield f"the text has {size} words. Use at most 40"
    if words(row["ask"]) > 30:
        yield f"the question has {words(row['ask'])} words. Use at most 25"
    if kind != "choices":
        yield from way("why", row.get("why", ""), 4)
    yield from questions.faults(row, agrees, (text, row["ask"]))


def way(name, text, most):
    """The way to the answer. Somebody who missed the question sees its first line, so it has to help without giving the answer."""
    lines = [line for line in text.split("\n") if line.strip()]
    if not 2 <= len(lines) <= most + 2:
        yield f"`{name}` has {len(lines)} lines. Use two to {most} short ones. The first says what to look at or to do first"
    if long := next((line for line in lines if words(line) > 25), None):
        yield f"a line of `{name}` has {words(long)} words. Use at most 20: {long[:50]}"


def notes(row):
    """What a program finds suspicious. The number in a first line can also mean something else, so a reader decides."""
    for name, step, _ in places(row):
        kind = kind_of(step)
        text = step.get("why", step.get("solution", ""))
        answers = step["answers"] if kind == "answers" else questions.several(step["tap"]) if kind == "tap" else []
        first = text.strip().split("\n")[0].replace("$", " ").casefold()
        for answer in answers:
            if re.search(rf"(?<![\w.,-]){re.escape(str(answer).casefold())}(?![\w-]|[.,]\d)", first):
                yield f"{spot(name)}: a learner who missed it sees the first line of the reason as help, and it holds the answer “{answer}”"
                break


def spot(where):
    """A question is named by the number of its screen or by its kind, such as `task`."""
    return f"screen {where}" if str(where).isdigit() else str(where)


def asked(row):
    """The published problems that an old lesson keeps for later days. Some have choices, the right one is in `answers`."""
    return [(f"old {i}", r) for i, r in enumerate([*filter(None, [row.get("review")]), *row.get("tasks", [])], 1)]


def problem(row, name):
    """A problem asks for a typed answer or for an action. Its solution takes the place of a hint."""
    if set(row) - ASKED or not kind_of(row) or not all(isinstance(row.get(k), str) and row[k].strip() for k in ("task", "solution")):
        yield f"{name}: give task, solution and exactly one of {', '.join(KINDS)}"
        return
    yield from (f"{name}: {x}" for x in [*way("solution", row["solution"], 5), *questions.faults(row, agrees, (row["task"],))])
    if words(row["task"]) > 80:
        yield f"{name}: the task has {words(row['task'])} words. Use at most 60"


def cards(rows):
    """A card asks for one fact. The app checks the answer, so it is typed or it stands between wrong ones."""
    shown = [{"id": f"card {i}", "kind": "theorem", "front": row[0], "back": row[1]} for i, row in enumerate(rows, 1)]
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
    for i, (_, answer, *more) in enumerate(rows, 1):
        wrong = more[0] if more else []
        if not wrong and not typed(answer):
            yield f"card {i}: nobody types “{answer}” on a phone. Give two wrong answers as a third entry"
        elif wrong and (len(wrong) != 2 or len({x.strip().casefold() for x in [answer, *wrong]}) != 3 or max(map(words, wrong)) > 14):
            yield f"card {i}: give two different wrong answers of at most 12 words"
        elif wrong and len(answer) > max(20, 1.6 * max(map(len, wrong))):
            yield f"card {i}: the right answer is much longer than the wrong ones, so its length gives it away"


def typed(answer, most=14):
    """Whether a learner can type an answer without a doubt about its form: a number, a sign or one word. German words are longer."""
    plain = answer.strip().strip("$").rstrip(".").strip()
    if plain.casefold() in ("nothing", "nobody", "nowhere"):  # Others write “none” or “no output”.
        return False
    return number(plain) is not None or re.fullmatch(rf"[^\W\d_]{{2,{most}}}|[^\s\\]{{1,2}}", plain) is not None


def lesson(row, old=False):
    """Everything that fixed rules can find in one lesson. An old lesson keeps its published title, task and cards."""
    found = []
    steps = row["screens"]
    if not 4 <= len(steps) <= 8:
        found.append(f"{len(steps)} screens. Use four to seven")
    for i, step in enumerate(steps, 1):
        try:
            found += [f"screen {i}: {x}" for x in screen(step)]
        except (TypeError, ValueError, KeyError, IndexError, AttributeError) as error:
            found.append(f"screen {i}: its data has another form ({type(error).__name__}: {error})")
    kinds = [k for s in steps for k in KINDS if k in s]
    if len(set(kinds)) < 2:
        found.append("use at least two kinds of questions")
    if new := sorted({k for s, k in zip(steps, kinds) if k in NEWER or isinstance(s.get("tap"), list)}):
        if len(new) > 1:
            found.append(f"{', '.join(f'`{k}`' for k in new)} are too many kinds of action for one lesson. Keep one of them")
    if kinds.count("choices") > 3:
        found.append(f"{kinds.count('choices')} screens with `choices`. Let the learner make or find something on at least one of them")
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
    if sum("choices" in r for r in reviews) > 1:
        found.append("only one review can have `choices`")
    if old:
        # Learners know these problems and cards. Only what nobody can answer on a phone gets clearer words.
        found += [f"{name}: {x}" for name, task in [*([("task", row)] if "task" in row else []), *asked(row)] if "other choices" not in task
                  for x in questions.faults({"answers": task["answers"]}, agrees)]
        found += cards(row.get("cards", []))
    else:
        if not 1 <= words(row["title"]) <= 9:
            found.append("the title needs at most 7 words")
        found += problem(main(row), "task")
        if "choices" in row:
            found.append("task: one guess in three would be right. Let the learner do it, or let several parts be tapped")
        if len(row["cards"]) != COUNT:
            found.append(f"{len(row['cards'])} cards. Give {COUNT}")
        found += cards(row["cards"])
    tasks = Counter(" ".join(t.casefold().split()) for t in [row.get("task", ""), *(r.get("task", "") for r in [*reviews, *(r for _, r in asked(row))])] if t)
    found += [f"the same problem stands twice: {t[:50]}" for t, n in tasks.items() if n > 1]
    for step in steps:
        found += tables(step.get("text", ""))
    return [*found, *style(prose({k: v for k, v in row.items() if k != "teaches"}))]


def main(row):
    """The problem at the end of a lesson."""
    return {k: row[k] for k in ASKED if k in row}


def prose(value):
    """The sentences of a lesson. Figures, tables and tiles may hold code, where other rules count."""
    if not isinstance(value, dict):
        return [prose(x) for x in value] if isinstance(value, list) else value
    out = {k: prose(v) for k, v in value.items() if k not in ("figure", "build", "also", "as", "fill", "from", "place", "switch")}
    return {**out, **{k: [x[1] for x in out[k]] for k in ("spare", "replies") if k in out}}


def mixed(count, key):
    """An order that looks random and is the same in every run. It never leaves everything in its place."""
    order = sorted(range(count), key=lambda i: digest([key, i]))
    return [*order[1:], order[0]] if order == list(range(count)) and count > 1 else order


def places(row):
    """Every question of a lesson with its name and the order in which somebody without the key sees its parts."""
    rows = [(str(i), step) for i, step in enumerate(row["screens"], 1)]
    rows += [("task", main(row))] if "task" in row else []
    rows += [(f"review {i}", r) for i, r in enumerate(row["reviews"], 1)]
    for i, (question, answer, *wrong) in enumerate(row.get("cards", []), 1):
        rows.append((f"card {i}", {"task": question, **({"choices": [[x, ""] for x in [answer, *wrong[0]]]} if wrong else {"answers": [answer]})}))
    for name, step in rows:
        yield name, step, mixed(questions.parts(step), [row["id"], int(name) if name.isdigit() else name])
    for name, task in asked(row):
        if "other choices" in task:
            task = {"task": task["task"], "choices": [[x, ""] for x in [*task["answers"], *task["other choices"]]]}
        yield name, task, mixed(questions.parts(task), [row["id"], name])


def blind(row):
    """A lesson as somebody sees it who has no key. The letters of the choices are mixed."""
    shown, problems = [], {}
    for name, step, order in places(row):
        view = questions.view(step, order)
        if name.isdigit():
            shown.append({"screen": int(name), **{k: step[k] for k in ("text", "ask") if k in step}, **view})
        else:
            problems[name] = {"task": step["task"], **view} if view else step["task"]
    return {"id": row["id"], "title": row["title"], "screens": shown, **problems}


def key(row):
    """The right replies to `blind` in the same letters."""
    return {name: questions.key(step, order) for name, step, order in places(row)}


def differences(row, replies, agrees=agrees):
    """Questions where somebody without the key came to another answer."""
    for name, step, order in places(row):
        given = replies.get(name, "")
        if not questions.right(kind_of(step), step, given, order, agrees):
            yield {"where": name, "key": questions.key(step, order)[0], "given": given if isinstance(given, list) else str(given).strip()}


def complete(row):
    """The lesson with all right orders of the tiles that a program can find and with a block for each program in its texts.
    The task of an old lesson is published and stays as it is."""
    def done(x, old=False):
        return questions.complete({k: laid_out(v) if k in ("text", "task") and isinstance(v, str) and not old else v for k, v in x.items()})
    return {**done(row, row.get("old")), "screens": [done(x) for x in row["screens"]], "reviews": [done(x) for x in row["reviews"]]}
