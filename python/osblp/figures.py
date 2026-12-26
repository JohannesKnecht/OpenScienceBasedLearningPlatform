"""Check the figures of interactive lessons. A figure is data, and frontend/src/lib/figure.ts draws it on a phone.

Every rule here protects the picture: a name has to fit, a value has to lie inside the axis and a part that the learner
should tap has to exist once.
"""
from collections import Counter
from itertools import product
import json
import math
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

NAME, LINE = 14, 60
DRAW = Path(__file__).resolve().parents[2] / "frontend/scripts/check-figures.ts"
KEYS = {
    "line": {"from", "to", "step", "unit", "ranges", "points"},
    "bars": {"bars", "unit"},
    "cells": {"rows", "below"},
    "grid": {"rows", "columns", "fill"},
    "graph": {"edges", "nodes", "arrows"},
    "time": {"from", "to", "unit", "rows"},
    "wave": {"from", "to", "unit", "rows", "levels", "points", "slope"},
    "plot": {"x", "y", "curves", "points", "slider"},
    "draw": {"points", "lines", "arrows", "circles", "angles"},
    "lines": {"lines"},
    "switches": {"boxes", "rule", "total", "levels", "unit"},
}
NEEDS = {"line": {"from", "to"}, "bars": {"bars"}, "cells": {"rows"}, "grid": {"rows", "columns"}, "graph": {"edges"},
         "time": {"to", "rows"}, "wave": {"to", "rows"}, "plot": {"x", "y"}, "draw": {"points"}, "lines": {"lines"}, "switches": {"boxes"}}
FUNCTIONS = {"sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "exp": math.exp, "ln": math.log, "abs": abs}


def formula(source):
    """Read a formula such as `2x^2 - sqrt(x)` by the same rules as the app. Return a function of the named values."""
    tokens = re.findall(r"\d+(?:\.\d+)?|[a-z]+|[-+*/^()]|\S", source.translate(str.maketrans("−–·×", "--**")))
    at = 0

    def peek():
        return tokens[at] if at < len(tokens) else ""

    def take():
        nonlocal at
        at += 1
        return tokens[at - 1] if at <= len(tokens) else ""

    def total():
        left = product()
        while peek() in ("+", "-"):
            left = (lambda a, sign, b: lambda v: a(v) + sign * b(v))(left, -1 if take() == "-" else 1, product())
        return left

    def product():
        left = signed()
        while (explicit := peek() in ("*", "/")) or re.match(r"[\d(a-z]", peek()):
            sign = take() if explicit else "*"
            right = signed() if explicit else power()
            left = (lambda a, b, s: lambda v: a(v) / b(v) if s == "/" else a(v) * b(v))(left, right, sign)
        return left

    def signed():
        if peek() != "-":
            return power()
        take()
        inner = signed()
        return lambda v: -inner(v)

    def power():
        base = atom()
        if peek() != "^":
            return base
        take()
        exponent = signed()
        return lambda v: base(v) ** exponent(v)

    def atom():
        token = take()
        if token == "(":
            inner = total()
            if take() != ")":
                raise ValueError(source)
            return inner
        if re.match(r"\d", token):
            return lambda v: float(token)
        if token in FUNCTIONS:
            if peek() != "(":
                raise ValueError(source)
            inner = atom()
            return lambda v: FUNCTIONS[token](inner(v))
        if token in ("pi", "e"):
            return lambda v: getattr(math, token)
        if re.fullmatch("[a-z]", token):
            return lambda v: v[token]
        raise ValueError(source)

    result = total()
    if at != len(tokens):
        raise ValueError(source)
    return result


def switched(figure, on):
    """The result of a figure with switches. Without a rule it is the sum of the parts that are on."""
    values = {chr(97 + i): value if state else 0 for i, ((_, value), state) in enumerate(zip(figure["boxes"], on))}
    return formula(figure["rule"])(values) if "rule" in figure else sum(values.values())


def names(figure):
    """The parts that the learner can tap and how often each name stands in the picture."""
    kind, get = figure["kind"], lambda key: figure.get(key) or []
    if kind == "line":
        return Counter(r[-1] for r in [*get("ranges"), *get("points")])
    if kind in ("bars", "switches"):
        return Counter(r[0] for r in get("bars" if kind == "bars" else "boxes"))
    if kind == "cells":
        return Counter(c for r in get("rows") for c in [r[0], *r[1]] if c)
    if kind == "grid":
        return Counter({r[0]: 1 for r in get("fill")})
    if kind == "graph":
        return Counter({n: 1 for n in [*(n for e in get("edges") for n in e[:2]), *get("nodes")]})
    if kind == "time":
        return Counter(r[0] for r in get("rows"))
    if kind == "wave":
        return Counter([*(r[0] for r in get("rows") if r[0]), *(p[1] for p in get("points"))])
    if kind == "plot":
        return Counter(p[2] for p in get("points") if p[2])
    if kind == "draw":
        return Counter(n for n in get("points") if not n.startswith("_"))
    return Counter(str(i) for i, _ in enumerate(get("lines"), 1))


def faults(figure):
    """What is wrong with a figure, in words that an author can act on."""
    kind = figure.get("kind")
    if kind not in KEYS:
        return [f"figure: unknown kind {kind!r}"]
    found = []
    if extra := set(figure) - KEYS[kind] - {"kind", "mark"}:
        found.append(f"figure {kind}: unknown {sorted(extra)}")
    if lacking := NEEDS[kind] - set(figure):
        return [*found, f"figure {kind}: missing {sorted(lacking)}"]
    try:
        found += _shape(kind, figure)
        parts = names(figure)
    except (TypeError, ValueError, KeyError, IndexError, AttributeError, ZeroDivisionError) as error:
        return [*found, f"figure {kind}: its data has another form ({type(error).__name__}: {error})"]
    found += [f"figure {kind}: “{m}” is marked but not in the picture" for m in figure.get("mark", []) if str(m) not in parts]
    return found


def advice(fault):
    """A fault that `drawn` has found, with what the author can do about it."""
    formula = ": formula: " in fault
    return f"{fault}. " + ("Write the formula in another way" if formula else "Nobody could read that on a phone, so use shorter names or fewer parts")


def drawn(lessons):
    """What nobody could read in the pictures and formulas of these lessons, by lesson. The code of the app draws them for a phone.

    It needs Node and the app with its packages next to this package. Without them the result is empty, and `npm run check` draws all banks later.
    """
    with TemporaryDirectory() as folder:
        file = Path(folder) / "lessons.json"
        file.write_text(json.dumps(lessons), encoding="utf-8")
        try:
            return json.loads(subprocess.run(["node", str(DRAW), "--json", str(file)], capture_output=True, encoding="utf-8").stdout)
        except (OSError, ValueError):
            return {}


def _number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{value!r} is not a number")
    return value


def _shape(kind, figure):
    get = lambda key: figure.get(key) or []

    def short(*texts, limit=NAME, empty=False):
        for text in texts:
            if not isinstance(text, str) or not (empty or text.strip()):
                yield f"figure {kind}: a name is missing"
            elif len(text) > limit or "\n" in text:
                yield f"figure {kind}: “{text}” is too long. Use at most {limit} characters"
            elif "$" in text:
                yield f"figure {kind}: write “{text}” without $"

    def span(start, end, low=-math.inf, high=math.inf):
        if not _number(low) <= _number(start) < _number(end) <= high if math.isfinite(low) else not _number(start) < _number(end):
            yield f"figure {kind}: {start} to {end} is empty or leaves the picture"

    def count(rows, low, high, what):
        if not low <= len(rows) <= high:
            yield f"figure {kind}: {len(rows)} {what}. Use {low} to {high}"

    if kind == "line":
        low, high = figure["from"], figure["to"]
        yield from span(low, high)
        if "step" in figure and not 1 <= (high - low) / _number(figure["step"]) <= 20:
            yield "figure line: the step gives too many or too few marks"
        yield from count([*get("ranges"), *get("points")], 0, 8, "parts")
        for a, b, name in get("ranges"):
            yield from span(a, b, low, high)
            yield from short(name)
        for value, name in get("points"):
            if not low <= _number(value) <= high:
                yield f"figure line: {value} is not on the line"
            yield from short(name)
    elif kind == "bars":
        yield from count(figure["bars"], 1, 8, "bars")
        for name, value in figure["bars"]:
            yield from short(name)
            if _number(value) < 0:
                yield "figure bars: a bar cannot show a negative value. Use a line"
    elif kind == "cells":
        rows, below = figure["rows"], figure.get("below")
        longest = max(len(cells) for _, cells in rows)
        yield from count(rows, 1, 5, "rows")
        if not 1 <= longest <= 12:
            yield f"figure cells: {longest} boxes in a row. Use 1 to 12"
        if below is not None and len(below) != longest:
            yield f"figure cells: `below` needs {longest} texts, one for each box of the longest row. A text may be empty"
        for name, cells in rows:
            yield from short(name, limit=24, empty=True)
            yield from short(*cells, empty=True)
            if longest > 5 and any(len(c) > 6 for c in cells):
                yield f"figure cells: with {longest} boxes in a row a text has at most 6 characters"
        yield from short(*(below or []), limit=12, empty=True)
    elif kind == "grid":
        rows, columns = figure["rows"], figure["columns"]
        if not (isinstance(rows, int) and isinstance(columns, int) and 1 <= rows <= 12 and 1 <= columns <= 20):
            yield "figure grid: use 1 to 12 rows and 1 to 20 columns"
        elif sum(_number(n) for _, n in get("fill")) > rows * columns:
            yield "figure grid: more squares are filled than there are"
        if any(not isinstance(n, int) or n < 0 for _, n in get("fill")):
            yield "figure grid: fill whole squares"
        yield from short(*(name for name, _ in get("fill")), limit=20)
    elif kind == "graph":
        edges = figure["edges"]
        yield from count(edges, 1, 14, "connections")
        yield from count(names(figure), 2, 10, "names")
        for edge in edges:
            if not 2 <= len(edge) <= 3:
                raise ValueError(edge)
            yield from short(*edge)
            if edge[0] == edge[1]:
                yield f"figure graph: “{edge[0]}” is connected with itself. The picture cannot show that"
        yield from short(*get("nodes"))
    elif kind == "time":
        low, high = figure.get("from", 0), figure["to"]
        yield from span(low, high)
        yield from count(figure["rows"], 1, 6, "rows")
        for name, spans in figure["rows"]:
            yield from short(name)
            for a, b in spans:
                yield from span(a, b, low, high)
    elif kind == "wave":
        low, high, levels = figure.get("from", 0), figure["to"], figure.get("levels")
        yield from span(low, high)
        yield from count(figure["rows"], 1, 4, "rows")
        yield from count(get("points"), 0, 4, "points")
        for name, changes in figure["rows"]:
            yield from short(name, empty=len(figure["rows"]) == 1)
            times = [_number(t) for t, _ in changes]
            if not times or times != sorted(set(times)) or times[0] < low or times[-1] > high:
                yield f"figure wave: the changes of “{name}” need rising moments between {low} and {high}"
            if levels and any(v not in range(len(levels)) for _, v in changes):
                yield f"figure wave: `levels` names the values 0 to {len(levels) - 1}. “{name}” has other ones"
            for _, value in changes:
                _number(value)
        yield from short(*(levels or []))
        for time, name in get("points"):
            if not low <= _number(time) <= high:
                yield f"figure wave: {time} is not on the axis"
            yield from short(name)
    elif kind == "plot":
        yield from _plot(figure, short, span)
    elif kind == "draw":
        yield from _plane(figure, short, count)
    elif kind == "switches":
        boxes, levels = figure["boxes"], figure.get("levels")
        yield from count(boxes, 2, 8, "switches")
        for name, value in boxes:
            yield from short(name)
            _number(value)
        yield from short(figure.get("total", ""), limit=28, empty=True)
        yield from short(*(levels or []))
        if "rule" in figure and len(boxes) > 4:
            yield "figure switches: a rule can use four switches, a to d"
        try:
            results = {switched(figure, state) for state in product((0, 1), repeat=min(len(boxes), 8))}
        except KeyError as error:
            yield f"figure switches: the rule uses {error}. The switches are called a to {chr(96 + len(boxes))}"
            return
        if levels and any(r not in range(len(levels)) for r in results):
            yield f"figure switches: `levels` names the results 0 to {len(levels) - 1}. The switches give other ones"
    else:
        yield from count(figure["lines"], 1, 12, "lines")
        yield from short(*figure["lines"], limit=LINE)
    if isinstance(figure.get("unit", ""), str):
        yield from short(figure.get("unit", ""), empty=True)


def _plot(figure, short, span):
    (x_name, x0, x1), (y_name, y0, y1) = figure["x"], figure["y"]
    yield from span(x0, x1)
    yield from span(y0, y1)
    yield from short(x_name, y_name, limit=28)
    slider, values = figure.get("slider"), [{}]
    if slider:
        name, low, high, step, *start = slider
        yield from span(low, high)
        if not re.fullmatch("[a-df-wyz]", name) or not 2 <= round((high - low) / _number(step)) <= 100:
            yield "figure plot: the slider needs one small letter other than x and e and 2 to 100 steps"
        if start and not low <= _number(start[0]) <= high:
            yield "figure plot: the slider starts outside its limits"
        values = [{name: low + (high - low) * k / 4} for k in range(5)]
    for source, name in figure.get("curves") or []:
        yield from short(name, limit=28, empty=True)
        try:
            read = formula(source)
            seen = [_inside(read, {**v, "x": x0 + (x1 - x0) * k / 60}, y0, y1) for v in values for k in range(61)]
        except (ValueError, KeyError):
            yield f"figure plot: the app cannot read the formula “{source}”"
        else:
            if sum(seen) < 3:
                yield f"figure plot: the curve “{source}” leaves the picture"
    for px, py, name in figure.get("points") or []:
        yield from short(name, empty=True)
        if not (x0 <= _number(px) <= x1 and y0 <= _number(py) <= y1):
            yield f"figure plot: the point ({px}, {py}) leaves the picture"


def _inside(read, values, low, high):
    try:
        result = read(values)
    except (ValueError, ZeroDivisionError, OverflowError):
        return False
    return not isinstance(result, complex) and low <= result <= high


def _plane(figure, short, count):
    points = figure["points"]
    yield from count([n for n in points if not n.startswith("_")], 0, 12, "points with a name")
    yield from count(points, 2, 40, "points")
    for name, (x, y) in points.items():
        _number(x), _number(y)
        yield from short(name)
    used = [*(n for row in [*(figure.get("lines") or []), *(figure.get("arrows") or [])] for n in row[:2]),
            *(c for c, _ in figure.get("circles") or []), *(n for row in figure.get("angles") or [] for n in row[:3])]
    if unknown := sorted(set(used) - set(points)):
        yield f"figure draw: {unknown} are no points"
    for row in [*(figure.get("lines") or []), *(figure.get("arrows") or [])]:
        if not 2 <= len(row) <= 3:
            raise ValueError(row)
        yield from short(*row[2:], empty=True)
        if points.get(row[0]) == points.get(row[1]):
            yield f"figure draw: the line from {row[0]} to {row[1]} has no length"
    if any(_number(r) <= 0 for _, r in figure.get("circles") or []):
        yield "figure draw: a circle needs a radius"
    yield from short(*(row[3] for row in figure.get("angles") or []))
