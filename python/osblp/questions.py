"""The questions of small lessons. In each kind the learner does something: choose, type, sort, match, tap, build, fill, place or switch.

For each kind this file holds the rules of a question that a phone can show, the view of somebody without the key and the test of a
reply. More than one reply can be right, such as two ways to pay the same sum. Where a program can work out the key, it does.
frontend/src/lib/questions.ts judges learners by the same rules.
"""
from collections import Counter
from functools import lru_cache
from itertools import permutations, product
import ast
import re

from . import figures, runs
from .course_text import words

KINDS = ("choices", "answers", "order", "pairs", "tap", "build", "fill", "place", "switch")
# Fields beside the kind itself: an item that does not belong, other right orders, what the tiles form, what can be tapped or
# filled in, and what to say about a likely mistake.
EXTRA = {"spare": {"order", "build"}, "also": {"build"}, "as": {"build"}, "from": {"tap", "fill"}, "replies": {"answers", "tap", "build", "fill", "place"}}
FIELDS = {"figure", *KINDS, *EXTRA}
TILE = {"math": 10, "code": 16, "lines": 36}  # What a build can form, with the characters that a tile may have.
SIGNS = str.maketrans({"÷": "/", "×": "*", "²": "^2", "³": "^3"})
# Feedback speaks about the matter. It neither judges the learner nor the answer.
VERDICT = re.compile(r"(?:wrong|incorrect|correct|right|no|yes|well done|good job|great|excellent|perfect|sorry|oops|unfortunately)\b(?=[.,!:]|$)"
                     r"|.*\b(?:that|this|it) is (?:wrong|incorrect)\b", re.I)


def kind_of(row):
    found = [k for k in KINDS if k in row]
    return found[0] if len(found) == 1 else None


def several(value):
    return value if isinstance(value, list) else [value]


def close(a, b, room=0):
    return abs(a - b) <= room + 1e-9


def squeezed(text):
    return re.sub(r"[\s`$]", "", text)


def _texts(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (list, dict)):
        for x in value.values() if isinstance(value, dict) else value:
            yield from _texts(x)


# What a program can work out

def value(text, names=None):
    """The number that a calculation gives. Nothing means that the formula reader of the app does not know it."""
    try:
        result = figures.formula(text.translate(SIGNS))(names or {})
    except (ValueError, KeyError, ZeroDivisionError, OverflowError, TypeError):
        return None
    return None if isinstance(result, complex) else result


POINTS = [{c: start + step * i for i, c in enumerate("abcdfghijklmnopqrstuvwxyz")} for start, step in ((2, 1), (3.7, .9))]


def _math(tiles):
    """The value of a formula at two points. Both sides of an equation may change places."""
    sides = [[]]
    for tile in tiles:
        if tile == "=":
            sides.append([])
        else:
            sides[-1].append(tile)
    if len(sides) > 2 or not all(sides):
        return None
    out = []
    for side in sides:
        # Two numbers side by side are no product.
        if any(re.search(r"[\w.)]$", a) and re.match(r"[\d.]", b) for a, b in zip(side, side[1:])):
            return None
        got = [value(" ".join(side), p) for p in POINTS]
        if None in got:
            return None
        out.append(tuple(round(x, 7) for x in got))
    return tuple(sorted(out))


def _given(tree):
    """Numbers for the names that a line uses but does not set."""
    names = {}
    for _ in range(8):
        # With zeros a program also reaches the names behind an `and`.
        lacking = [e.name for e in (_error(tree, names), _error(tree, dict.fromkeys(names, 0))) if isinstance(e, NameError) and e.name]
        if lacking:
            names[lacking[0]] = None
            names = {k: 3 + 4 * i for i, k in enumerate(names)}
        else:
            return None if _error(tree, names) else names
    return None


def _error(tree, names):
    try:
        runs.run(tree, dict(names))
    except Exception as error:
        return error
    return None


def _trials(tree, names):
    """Starting values that tell two programs apart: numbers in another order, equal ones, those of the program with their neighbours, its texts and names that are false."""
    fixed = dict.fromkeys(n.value for n in ast.walk(tree) if isinstance(n, ast.Constant))
    numbers = [x for x in fixed if type(x) in (int, float)][:4]
    values = [*(x + d for x in numbers for d in (-1, 0, 1)), *[x for x in fixed if isinstance(x, str)][:4], 0]
    yield names
    yield {k: v * 2 + 1 for k, v in names.items()}
    yield dict(zip(names, reversed(names.values())))
    for x in values:
        yield dict.fromkeys(names, x)
        if len(names) > 1:
            yield from ({**names, k: x} for k in names)


def _result(tree, given):
    """What a program prints and leaves in its names, or the kind of its error."""
    try:
        return runs.run(tree, dict(given))
    except Exception as error:
        return type(error).__name__


def _alike(tiles, form):
    """A test whether other tiles mean the same. Nothing where a program cannot judge."""
    if form == "math":
        goal = _math(tiles)
        return goal and (lambda way: _math(way) == goal)
    joined = ("\n" if form == "lines" else " ").join

    def program(way):
        source = joined(way)
        tree = runs.parsed(source)
        # Python discards the value of a standalone expression. Compare it for a single line of code.
        if tree and form == "code" and len(tree.body) == 1 and isinstance(tree.body[0], ast.Expr):
            return runs.parsed(f"print(({source}))")
        # A line such as RED can be a machine instruction. Python reads it as a name and does nothing.
        if tree and any(isinstance(n, ast.Expr) and not isinstance(n.value, ast.Call) for n in ast.walk(tree)):
            return None
        return tree

    tree = program(tiles)
    names = _given(tree) if tree else None
    if names is None:
        return None
    trials = list(_trials(tree, names))
    goals = [_result(tree, given) for given in trials]
    if any(isinstance(goal, str) for goal in goals[:2]):
        return None

    # Matching silence is not evidence that the orders mean the same thing.
    if not any(goal != ("", given) for goal, given in zip(goals, trials) if not isinstance(goal, str)):
        return None

    def alike(way):
        other = program(way)
        return other is not None and all(_result(other, given) == goal for given, goal in zip(trials, goals))
    return alike


@lru_cache(4096)
def arrangements(tiles, form):
    """All other orders of the same tiles that mean the same. Nothing is found where a program cannot judge."""
    alike = _alike(tiles, form) if len(tiles) < 8 else None
    return tuple(way for way in sorted(set(permutations(tiles))) if way != tiles and alike(way)) if alike else ()


def complete(row):
    """The question together with all right orders of its tiles, so that the app only has to compare."""
    if kind_of(row) != "build" or not all(isinstance(x, str) for x in row["build"]):
        return row
    also = [list(x) for x in dict.fromkeys([*map(tuple, row.get("also", [])), *arrangements(tuple(row["build"]), row.get("as", "math"))])]
    return {**{k: v for k, v in row.items() if k != "also"}, **({"also": also} if also else {})}


# The rules of each kind. A generator names every fault in words that an author can act on.

def _spoken(name, text, most=25):
    if not isinstance(text, str) or not text.strip():
        yield f"{name} is empty"
    elif words(text) > most + 7:
        yield f"{name} has {words(text)} words. Use at most {most}"
    elif match := VERDICT.match(text):
        yield f"{name} judges with “{match[0]}”. Say what was mixed up instead"


def _choices(row, _):
    options = row["choices"]
    if not 2 <= len(options) <= 4 or len({c[0].strip().casefold() for c in options}) != len(options):
        yield "give two to four different choices"
    for choice, feedback in options:
        if not choice.strip() or not feedback.strip():
            yield "each choice needs a text and a feedback"
        else:
            yield from _spoken(f"the feedback on “{choice}”", feedback)


def _answers(row, _):
    rows = row["answers"]
    if not rows or not all(isinstance(a, str) and a.strip() for a in rows):
        yield "give at least one answer as a text"
    elif long := next((a for a in rows if len(a) > 40 or "$" in a), None):
        yield f"nobody types “{long}” on a phone. Ask for a number or one word"


def _spare(row, own, most):
    spare = row.get("spare", [])
    if len(spare) > most:
        yield f"{len(spare)} spare ones. Use at most {most}"
    for tile, text in spare:
        if tile in own:
            yield f"“{tile}” is spare and belongs to the answer too"
        yield from _spoken(f"the reply to “{tile}”", text)


def _order(row, _):
    if not 3 <= len(row["order"]) <= 6 or len(set(row["order"])) != len(row["order"]):
        yield "sort three to five different items"
    yield from _spare(row, row["order"], 1)


def _pairs(row, _):
    rows = row["pairs"]
    if not 2 <= len(rows) <= 5 or any(len({p[side].strip() for p in rows}) != len(rows) for side in (0, 1)):
        yield "match two to four pairs without a repeated half"


def pool(row):
    """The parts of the figure that the learner can tap."""
    return row.get("from") or sorted(figures.names(row["figure"]))


def _tap(row, _):
    if "figure" not in row:
        yield "`tap` needs a figure"
        return
    parts, right = figures.names(row["figure"]), several(row["tap"])
    if lacking := [name for name in dict.fromkeys([*right, *row.get("from", [])]) if parts[name] != 1]:
        yield f"{', '.join(f'“{x}”' for x in lacking)} has to stand once in the figure. It holds {sorted(parts)}"
    elif not right or set(right) - set(pool(row)):
        yield "each part in `tap` belongs into `from` too"
    elif len(pool(row)) <= len(right):
        yield "leave a part in the figure that does not fit, or there is nothing to decide"
    if set(right) & set(row["figure"].get("mark", [])):
        yield "the mark in the figure gives the answer away"


def _build(row, shown):
    tiles, spare, form = row["build"], [x[0] for x in row.get("spare", [])], row.get("as")
    if form not in TILE:
        yield f"`as` says what the tiles form: {', '.join(TILE)}"
        return
    if not 3 <= len(tiles) <= 8:
        yield f"{len(tiles)} tiles. Build something from three to seven"
    for tile in [*tiles, *spare]:
        if not tile.strip() or len(tile) > TILE[form]:
            yield f"the tile “{tile}” needs 1 to {TILE[form]} characters"
    yield from _spare(row, tiles, 2)
    ways = [tiles, *row.get("also", [])]
    if any(Counter(way) != Counter(tiles) for way in ways):
        yield "`also` needs another order of exactly the same tiles"
    if any(squeezed("".join(way)) in text for way in ways for text in map(squeezed, shown)):
        yield "the finished line already stands on the screen"
    if alike := _alike(tuple(tiles), form):
        for tile in spare:
            if any(alike((*tiles[:i], tile, *tiles[i + 1:])) for i in range(len(tiles))):
                yield f"with the spare tile “{tile}” the result is the same, so it is right too"


def boxes(row):
    """The right answers of the empty boxes, in reading order."""
    return [cell for cells in row["fill"]["rows"] for cell in cells if isinstance(cell, list)]


def _fill(row, _):
    table, empty = row["fill"], boxes(row)
    rows, head = table["rows"], table.get("head")
    if extra := set(table) - {"head", "rows"}:
        yield f"`fill` holds `rows` and sometimes `head`, not {sorted(extra)}"
    if not 1 <= len(empty) <= 5:
        yield f"{len(empty)} empty boxes. Use one to four"
    width = len(rows[0]) if rows else 0
    if not 1 <= len(rows) <= 6 or not 1 <= width <= 5 or any(len(x) != width for x in [*rows, *([head] if head else [])]):
        yield "a table needs one to six rows with the same number of boxes, two to four in a row"
        return
    for cell in [*(head or []), *(c for cells in rows for c in cells if not isinstance(c, list))]:
        if not isinstance(cell, str) or "$" in cell or "\n" in cell:
            yield f"write the text of a box as one plain line without $, not {cell!r}"
            return
    for right in empty:
        if not right or not all(isinstance(a, str) and 1 <= len(a.strip()) <= 8 and "$" not in a for a in right):
            yield f"nobody types {right} into a small box. Use 1 to 6 characters"
            return
    columns = list(zip(*[*([head] if head else []), *rows]))
    size = sum(max(max(map(len, cell)) if isinstance(cell, list) else len(cell) for cell in column) for column in columns)
    if size > 32:
        yield f"the longest texts of the columns have {size} characters together. A phone shows 30 in a row"
    if tiles := row.get("from"):
        if not 2 <= len(set(tiles)) == len(tiles) <= 8 or not all(any(a in tiles for a in right) for right in empty):
            yield "`from` needs two to six different tiles, and a right one for each box"
    yield from _proven(head, rows)


def _proven(head, rows):
    """Work the table out where a program can: a calculation in a row, or the values after each line of a program."""
    say = lambda cell: cell[0] if isinstance(cell, list) else cell
    for cells in rows:
        sides = " ".join(map(say, cells)).split("=")
        got = [value(side) for side in sides] if len(sides) == 2 and any(isinstance(c, list) for c in cells) else []
        if got and None not in got and not close(*got, 1e-6 * max(1, abs(got[0]))):
            yield f"the row “{' '.join(map(say, cells))}” is no equation"
    plain = lambda cell: cell.strip().strip("`") if isinstance(cell, str) else ""
    names, code = [plain(x) for x in (head or [])[1:]], []
    trees = [runs.parsed(plain(cells[0])) if plain(cells[0]) else None for cells in rows]
    if not names or None in trees or not all(any(isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store) and n.id == name for t in trees for n in ast.walk(t)) for name in names):
        return
    if any("`" not in x for x in [*head[1:], *(cells[0] for cells in rows)]):
        yield "write code and the names of its values between backticks, also in a table"
    for cells in rows:
        code.append(plain(cells[0]))
        try:
            _, state = runs.run(runs.parsed("\n".join(code)))
        except Exception:
            return
        for name, cell in zip(names, cells[1:]):
            if name in state and not any(squeezed(a).strip("'\"") == squeezed(str(state[name])) for a in several(cell)):
                yield f"after the line {cells[0]} {name} is {state[name]}, not {say(cell)}"


def _axes(figure):
    return [figure["x"][1:3], figure["y"][1:3]] if figure["kind"] == "plot" else [[figure["from"], figure["to"]]]


def _each(value, axes):
    return value if isinstance(value, list) else [value] * len(axes)


def _place(row, _):
    figure, place = row.get("figure", {}), row["place"]
    if figure.get("kind") not in ("line", "plot") or "slider" in figure:
        yield "`place` needs a figure of the kind `line` or a `plot` without a slider"
        return
    if set(place) - {"at", "snap", "near"} or not {"at", "snap"} <= set(place):
        yield "`place` holds `at`, `snap` and sometimes `near`"
        return
    axes, at = _axes(figure), several(place["at"])
    if len(at) != len(axes):
        yield "`at` needs one number on a line and two in a plot"
        return
    for number, (low, high), snap, near in zip(at, axes, _each(place["snap"], axes), _each(place.get("near", 0), axes)):
        if snap <= 0 or not low <= number <= high or not close((number - low) / snap, round((number - low) / snap), 1e-6):
            yield f"the marker cannot stand at {number}. It moves from {low} to {high} in steps of {snap}"
        elif not 4 <= (high - low) / snap <= 100:
            yield "the marker needs 4 to 100 steps"
        if not 0 <= near < (high - low) / 6:
            yield "`near` accepts too many places"
    if any(all(close(a, b) for a, b in zip(point, at)) for point in figure.get("points", [])):
        yield "a point of the figure already marks the place"


def states(figure):
    return product((0, 1), repeat=len(figure["boxes"]))


def _switch(row, _):
    figure, goal = row.get("figure", {}), row["switch"]
    if figure.get("kind") == "grid":
        if figure.get("fill") or figure["rows"] * figure["columns"] > 60:
            yield "to color squares the grid needs at most 60 squares and no `fill`"
        if not isinstance(goal, int) or not 1 <= goal <= figure["rows"] * figure["columns"]:
            yield f"nobody can color {goal} squares of this grid"
    elif figure.get("kind") == "switches":
        found = [close(figures.switched(figure, state), goal) for state in states(figure)]
        if not any(found):
            yield f"no state of the switches gives {goal}"
        elif found[0]:
            yield "the switches give this result before the learner does anything"
        elif sum(found) > max(1, .15 * len(found)):
            yield f"{sum(found)} of {len(found)} states are right, so luck is enough"
    else:
        yield "`switch` needs a figure of the kind `switches` or an empty `grid`"


RULES = {"choices": _choices, "answers": _answers, "order": _order, "pairs": _pairs, "tap": _tap, "build": _build, "fill": _fill, "place": _place, "switch": _switch}


def _replies(kind, row, agrees):
    """What the app says to a likely mistake. A wrong number needs the calculation that leads to it, so nobody invents mistakes."""
    rows = row["replies"]
    if len(rows) > 3:
        yield "give at most two replies"
        return
    for mistake, text, *way in rows:
        yield from _spoken(f"the reply to “{mistake}”", text)
        if kind == "answers" and (number := value(mistake)) is not None:
            made = value(way[0]) if len(way) == 1 and re.search(r"[\w)²³]\s*[-+*/^×÷·−]|[²³(]", way[0]) else None
            if made is None or not close(made, number, 1e-6 * max(1, abs(number))):
                yield f"the reply to “{mistake}” needs a third entry with the calculation that gives {mistake}, such as “4 + 2”"
        elif way:
            yield f"the reply to “{mistake}” holds the mistake and one sentence"
        if kind == "answers" and agrees(mistake, row["answers"]) or kind == "tap" and mistake in several(row["tap"]):
            yield f"the reply to “{mistake}” speaks about a right answer"
        elif kind == "tap" and mistake not in pool(row):
            yield f"nobody can tap “{mistake}”"
        elif kind == "build":
            line = squeezed(mistake)
            if line in (squeezed("".join(way)) for way in [row["build"], *row.get("also", []), *arrangements(tuple(row["build"]), row.get("as", "math"))]):
                yield f"the reply to “{mistake}” speaks about a right answer"
            elif Counter(line) - Counter(squeezed("".join([*row["build"], *(x[0] for x in row.get("spare", []))]))):
                yield f"nobody can build “{mistake}” with these tiles"
        elif kind == "fill" and all(agrees(mistake, right) for right in boxes(row)):
            yield f"the reply to “{mistake}” speaks about a right answer"
        elif kind == "place" and right("place", row, mistake, [], agrees):
            yield f"the reply to “{mistake}” speaks about a right place"


def faults(row, agrees, shown=()):
    """What is wrong with a question. `shown` holds the texts next to it."""
    kind = kind_of(row)
    if not kind:
        yield f"a question needs exactly one of {', '.join(KINDS)}"
        return
    if strange := sorted(k for k, kinds in EXTRA.items() if k in row and kind not in kinds):
        yield f"{', '.join(strange)} does not belong to `{kind}`"
        return
    if "figure" in row and (found := figures.faults(row["figure"])):
        yield from found
        return
    yield from RULES[kind](row, [*shown, *_texts(row.get("figure"))])
    if "replies" in row:
        yield from _replies(kind, row, agrees)


# Somebody without the key

def parts(row):
    """The number of things that are mixed before somebody sees them."""
    kind = kind_of(row)
    return len(row[kind]) + len(row.get("spare", [])) if kind in ("choices", "order", "pairs", "build") else 0


def view(row, order):
    """What somebody without the key sees. `order` mixes the choices, items and tiles, and they get letters."""
    kind, lettered = kind_of(row), lambda rows: {chr(97 + n): rows[k] for n, k in enumerate(order)}
    out = {"figure": row["figure"]} if "figure" in row else {}
    if kind == "choices":
        out["choices"] = lettered([c[0] for c in row["choices"]])
    elif kind in ("order", "build"):
        out["order" if kind == "order" else "tiles"] = lettered([*row[kind], *(x[0] for x in row.get("spare", []))])
    elif kind == "pairs":
        out |= {"left": [p[0] for p in row["pairs"]], "right": lettered([p[1] for p in row["pairs"]])}
    elif kind == "tap":
        out["tap all" if isinstance(row["tap"], list) else "tap"] = pool(row)
    elif kind == "fill":
        table, count = row["fill"], iter(range(1, 99))
        out["table"] = {**({"head": table["head"]} if table.get("head") else {}),
                        "rows": [[f"?{next(count)}" if isinstance(cell, list) else cell for cell in cells] for cells in table["rows"]]}
        out |= {"from": row["from"]} if "from" in row else {}
    elif kind == "place":
        axes = _axes(row["figure"])
        out["place"] = " and ".join(f"a number from {low} to {high} in steps of {snap}" for (low, high), snap in zip(axes, _each(row["place"]["snap"], axes)))
    elif kind == "switch":
        out["switch"] = [name for name, _ in row["figure"]["boxes"]] if "boxes" in row["figure"] else "a number of squares"
    return out


def key(row, order):
    """The right replies in the form that `view` asks for. The first one is the usual one."""
    kind, place = kind_of(row), {k: chr(97 + n) for n, k in enumerate(order)}
    if kind == "choices":
        return [place[0]]
    if kind in ("order", "pairs", "build"):
        return ["".join(place[k] for k in range(len(row[kind])))]
    if kind == "answers":
        return row["answers"]
    if kind == "fill":
        return [[right[0] for right in boxes(row)]]
    if kind == "switch" and "boxes" in row["figure"]:
        state = next(s for s in states(row["figure"]) if close(figures.switched(row["figure"], s), row["switch"]))
        return [[name for (name, _), on in zip(row["figure"]["boxes"], state) if on]]
    return [row["place"]["at"] if kind == "place" else row[kind]]


def _numbers(given):
    rows = given if isinstance(given, list) else re.findall(r"[-−]?\d+(?:[.,]\d+)?", str(given))
    return [float(str(x).replace("−", "-").replace(",", ".")) for x in rows]


def right(kind, row, given, order, agrees):
    """Whether a reply solves the question. A reply in another form does not."""
    letters = "".join(c for c in str("".join(map(str, given)) if isinstance(given, list) else given).casefold() if c.isalpha())
    try:
        if kind == "build":
            tiles, at = [*row["build"], *(x[0] for x in row.get("spare", []))], [order[ord(c) - 97] for c in letters]
            made = [tiles[k] for k in at]
            return len(set(at)) == len(at) and (made in [row["build"], *row.get("also", [])] or tuple(made) in arrangements(tuple(row["build"]), row.get("as", "math")))
        if kind in ("choices", "order", "pairs"):
            return letters == key(row, order)[0]
        if kind == "answers":
            return agrees(given, row["answers"])
        if kind == "tap":
            return {str(x).casefold() for x in several(given)} == {x.casefold() for x in several(row["tap"])}
        if kind == "fill":
            values = given if isinstance(given, list) else re.split(r"[;,]\s+|\s+", str(given).strip())
            return len(values) == len(boxes(row)) and all(agrees(str(a), b) for a, b in zip(values, boxes(row)))
        if kind == "switch" and "boxes" in row["figure"]:
            names = [name for name, _ in row["figure"]["boxes"]]
            on = {str(x) for x in several(given)}
            return on <= set(names) and close(figures.switched(row["figure"], [name in on for name in names]), row["switch"])
        numbers = _numbers(given)
        if kind == "place":
            at = several(row["place"]["at"])
            return len(numbers) == len(at) and all(close(a, b, near) for a, b, near in zip(numbers, at, _each(row["place"].get("near", 0), at)))
        return len(numbers) == 1 and close(numbers[0], row["switch"])
    except (ValueError, IndexError, TypeError, KeyError):
        return False
