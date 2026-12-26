"""Recalculate accepted answers from a separate expression, without trusting the author key.

An expression is parsed and interpreted here. It never reaches eval, so a draft
cannot open files, import modules or run without a bound. A match shows that two
derivations agree. It cannot show that the prompt describes the intended model.
"""
import argparse
import ast
from fractions import Fraction
import itertools
import json
import math
from pathlib import Path
import re

from .audit import digest

MAX_STEPS = 400_000
MAX_BITS = 4096


class Unsafe(ValueError):
    """An expression outside the small arithmetic language."""


def _whole(value):
    if isinstance(value, Fraction) and value.denominator == 1:
        return int(value)
    if isinstance(value, int):
        return int(value)
    raise Unsafe("Expected a whole number")


def _root(value):
    """Keep perfect squares exact so a rational answer can match exactly."""
    if isinstance(value, (int, Fraction)) and value >= 0:
        value = Fraction(value)
        top, bottom = math.isqrt(value.numerator), math.isqrt(value.denominator)
        if top * top == value.numerator and bottom * bottom == value.denominator:
            return Fraction(top, bottom)
    return math.sqrt(value)


def _power(base, exponent):
    if isinstance(exponent, Fraction) and exponent.denominator == 1:
        exponent = int(exponent)
    if isinstance(exponent, int) and isinstance(base, (int, Fraction)):
        size = max(Fraction(base).numerator.bit_length(), Fraction(base).denominator.bit_length())
        if abs(base) == 1:
            return base if exponent % 2 else 1
        if abs(exponent) * size <= MAX_BITS:
            return Fraction(base) ** exponent
    return float(base) ** float(exponent) if not isinstance(base, complex) else base ** exponent


def _shift(value, places):
    if not 0 <= _whole(places) <= 64 or abs(_whole(value)).bit_length() > MAX_BITS:
        raise Unsafe("Shift is too large")
    return _whole(value) << _whole(places)


def _joined(left, right):
    """Lists and texts can be joined and sets compared, so an answer with several parts can be calculated."""
    if len(left) + len(right) > MAX_BITS:
        raise Unsafe("The list is too long")
    return left + right


def _limited(function, bound):
    def call(*args):
        if any(abs(_whole(a)) > bound for a in args):
            raise Unsafe("Argument is too large")
        return function(*map(_whole, args))
    return call


def _format(value, form):
    """Digits in another base, such as format(271, '04X')."""
    if not isinstance(form, str) or not re.fullmatch(r"0?\d{0,2}[bdoxX]", form):
        raise Unsafe("Use a format such as 04X or 08b")
    return format(_whole(value), form)


def _log2(value):
    if isinstance(value, (int, Fraction)) and value > 0:
        value = Fraction(value)
        for a, b, sign in ((value.numerator, value.denominator, 1), (value.denominator, value.numerator, -1)):
            if b == 1 and a & (a - 1) == 0:
                return sign * (a.bit_length() - 1)
    return math.log2(value)


FUNCTIONS = {
    "abs": abs, "min": min, "max": max, "len": len, "set": set, "tuple": tuple, "sorted": sorted, "list": list,
    "all": all, "any": any, "sum": sum, "round": lambda x, n=0: round(x, _whole(n)),
    "floor": math.floor, "ceil": math.ceil, "int": lambda x: int(x),
    "range": lambda *a: range(*map(_whole, a)), "enumerate": enumerate, "zip": zip,
    "comb": _limited(math.comb, 500), "factorial": _limited(math.factorial, 200),
    "format": _format, "str": lambda x: str(_whole(x)),
    "gcd": _limited(math.gcd, 10**12), "lcm": _limited(math.lcm, 10**12),
    "sqrt": _root, "exp": math.exp, "log": math.log, "log2": _log2, "log10": math.log10,
    "sin": math.sin, "cos": math.cos, "tan": math.tan, "atan": math.atan, "atan2": math.atan2,
    "acos": math.acos, "asin": math.asin, "erf": math.erf,
    "cis": lambda t: complex(math.cos(t), math.sin(t)),
    "real": lambda z: complex(z).real, "imag": lambda z: complex(z).imag,
    # Lazy iterators keep the step budget in charge of an enumeration.
    "combinations": lambda x, r: itertools.combinations(x, _whole(r)),
    "permutations": lambda x, r=None: itertools.permutations(x, None if r is None else _whole(r)),
    "product": lambda *x, repeat=1: itertools.product(*x, repeat=_whole(repeat)),
}
CONSTANTS = {"pi": math.pi, "e": math.e, "True": True, "False": False}
OPERATORS = {
    ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b,
    ast.Div: lambda a, b: Fraction(a) / Fraction(b)
    if isinstance(a, (int, Fraction)) and isinstance(b, (int, Fraction)) else a / b,
    ast.FloorDiv: lambda a, b: a // b, ast.Mod: lambda a, b: a % b, ast.Pow: _power,
}
WHOLE = {
    ast.BitAnd: lambda a, b: _whole(a) & _whole(b), ast.BitOr: lambda a, b: _whole(a) | _whole(b),
    ast.BitXor: lambda a, b: _whole(a) ^ _whole(b), ast.LShift: _shift, ast.RShift: lambda a, b: _whole(a) >> _whole(b),
}
# Operators between two values of the same kind that are no numbers.
GROUPS = {
    ast.Add: ((list, tuple, str), _joined), ast.Sub: ((set,), lambda a, b: a - b),
    ast.BitAnd: ((set,), lambda a, b: a & b), ast.BitOr: ((set,), lambda a, b: a | b),
}
COMPARISONS = {
    ast.Eq: lambda a, b: a == b, ast.NotEq: lambda a, b: a != b, ast.Lt: lambda a, b: a < b,
    ast.LtE: lambda a, b: a <= b, ast.Gt: lambda a, b: a > b, ast.GtE: lambda a, b: a >= b,
    ast.In: lambda a, b: a in b, ast.NotIn: lambda a, b: a not in b,
    ast.Is: lambda a, b: a is b, ast.IsNot: lambda a, b: a is not b,
}
NUMBERS = (int, Fraction, float, complex)
# These read their whole input in one call, so count every element first.
CONSUMERS = {"min", "max", "sum", "set", "tuple", "sorted", "list", "all", "any"}


class _Reader:
    def __init__(self, source):
        self.source = source
        self.steps = 0

    def tick(self):
        self.steps += 1
        if self.steps > MAX_STEPS:
            raise Unsafe("Expression needs too many steps")

    def counted(self, values):
        for value in values:
            self.tick()
            yield value

    def run(self, node, names):
        self.tick()
        if isinstance(node, ast.Constant):
            if node.value is None or isinstance(node.value, (bool, int, str)):
                return node.value
            if isinstance(node.value, float):
                # Read the written decimal. 0.1 means one tenth.
                return Fraction(ast.get_source_segment(self.source, node))
        elif isinstance(node, ast.Name):
            if node.id in names:
                return names[node.id]
            if node.id in CONSTANTS:
                return CONSTANTS[node.id]
        elif isinstance(node, ast.BinOp) and type(node.op) in {**OPERATORS, **WHOLE}:
            left, right = self.run(node.left, names), self.run(node.right, names)
            kinds, join = GROUPS.get(type(node.op), ((), None))
            if type(left) is type(right) and type(left) in kinds:
                return join(left, right)
            if not isinstance(left, NUMBERS) or not isinstance(right, NUMBERS):
                raise Unsafe("Arithmetic needs numbers")
            return {**OPERATORS, **WHOLE}[type(node.op)](left, right)
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd, ast.Not)):
            value = self.run(node.operand, names)
            return not value if isinstance(node.op, ast.Not) else -value if isinstance(node.op, ast.USub) else value
        elif isinstance(node, ast.BoolOp):
            both = isinstance(node.op, ast.And)
            for part in node.values:
                value = self.run(part, names)
                if bool(value) != both:
                    return value
            return value
        elif isinstance(node, ast.Compare) and all(type(op) in COMPARISONS for op in node.ops):
            left = self.run(node.left, names)
            for op, right in zip(node.ops, node.comparators):
                right = self.run(right, names)
                if not COMPARISONS[type(op)](left, right):
                    return False
                left = right
            return True
        elif isinstance(node, ast.IfExp):
            return self.run(node.body if self.run(node.test, names) else node.orelse, names)
        elif isinstance(node, (ast.Tuple, ast.List, ast.Set)):
            kind = {ast.Tuple: tuple, ast.List: list, ast.Set: set}[type(node)]
            return kind(self.run(item, names) for item in node.elts)
        elif isinstance(node, ast.Subscript):
            row = self.run(node.value, names)
            if isinstance(row, (tuple, list, range, str)):
                if isinstance(node.slice, ast.Slice):
                    ends = (node.slice.lower, node.slice.upper, node.slice.step)
                    return row[slice(*(None if x is None else _whole(self.run(x, names)) for x in ends))]
                return row[_whole(self.run(node.slice, names))]
        elif isinstance(node, (ast.GeneratorExp, ast.ListComp, ast.SetComp)):
            values = self.loop(node.elt, node.generators, dict(names))
            return values if isinstance(node, ast.GeneratorExp) else (
                list(values) if isinstance(node, ast.ListComp) else set(values))
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in FUNCTIONS:
            args = [self.run(arg, names) for arg in node.args]
            if node.func.id in CONSUMERS and len(args) == 1:
                args = [self.counted(args[0])]
            if node.keywords and node.func.id not in {"product", "max", "min"}:
                raise Unsafe("Unsupported keyword")
            options = {k.arg: self.run(k.value, names) for k in node.keywords}
            if None in options or set(options) - {"repeat", "default"}:
                raise Unsafe("Unsupported keyword")
            return FUNCTIONS[node.func.id](*args, **options)
        raise Unsafe(f"Unsupported expression: {ast.get_source_segment(self.source, node) or type(node).__name__}")

    def loop(self, body, generators, names):
        if not generators:
            yield self.run(body, names)
            return
        head, *rest = generators
        if head.is_async:
            raise Unsafe("Unsupported expression")
        for value in self.counted(self.run(head.iter, names)):
            inner = dict(names)
            self.bind(head.target, value, inner)
            if all(self.run(test, inner) for test in head.ifs):
                yield from self.loop(body, rest, inner)

    def bind(self, target, value, names):
        if isinstance(target, ast.Name):
            names[target.id] = value
        elif isinstance(target, ast.Tuple):
            parts = list(value)
            if len(parts) != len(target.elts):
                raise Unsafe("Mismatched names in a loop")
            for item, part in zip(target.elts, parts):
                self.bind(item, part, names)
        else:
            raise Unsafe("Unsupported loop target")


def _finite(value):
    return isinstance(value, (bool, int, Fraction, str)) or isinstance(value, float) and math.isfinite(value)


def evaluate(expression):
    """Return one number, truth value or short text, or a tuple of them. Decimals in the source stay exact."""
    if not isinstance(expression, str) or len(expression) > 800:
        raise Unsafe("Give one expression of at most 800 characters")
    source = " ".join(expression.split())
    try:
        tree = ast.parse(source, mode="eval")
        value = _Reader(source).run(tree.body, {})
    except Unsafe:
        raise
    except (SyntaxError, TypeError, ZeroDivisionError, OverflowError, ValueError, IndexError,
            KeyError, RecursionError, MemoryError) as error:
        raise Unsafe(f"Cannot evaluate {source}: {error}") from error
    if isinstance(value, (list, tuple)) and value and all(map(_finite, value)):
        return tuple(value)
    if not _finite(value):
        raise Unsafe("The expression must give one finite value or a list of them")
    return value


_NUMBER = re.compile(r"[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:/[1-9]\d*)?")


def number(text):
    text = text.strip().replace("−", "-")
    if not _NUMBER.fullmatch(text):
        return None
    top, _, bottom = text.partition("/")
    return Fraction(top) / Fraction(bottom or 1)


_OFTEN = {"never": 0, "once": 1, "twice": 2}


def agrees(answer, accepted):
    """A looser reading than the learner's form, because a reviewer adds units and formulas. The point inside a number counts.
    If every accepted number ends in a zero after the point, as the output 3.0 of a program does, 3 is another output."""
    def read(text):
        text = str(text).strip(" $").removesuffix(".")
        low = text.casefold()
        # “none” can also mean that no number fits, as for a division by zero.
        return text if low == "none" else str(_OFTEN.get(low, _WORDS.get(low, text)))

    def plain(text):
        return re.sub(r"[\s$`'\"“”{}\\]|\.(?!\d)|(?<=\d),(?=\d{3})", "", text).casefold()
    reply, forms = read(answer), [read(x) for x in accepted]
    given, values = number(reply), {x: value for x in forms if (value := number(x)) is not None}
    exact = all(re.search(r"\.\d*0$", x) for x in values)
    return plain(reply) in map(plain, forms) or given is not None and any(
        abs(given - value) < 1e-9 and not (exact and _places(reply) != _places(x)) for x, value in values.items())


def _places(text):
    return len(text.partition(".")[2])


def _names():
    small = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
             "seventeen eighteen nineteen").split()
    tens = "twenty thirty forty fifty sixty seventy eighty ninety".split()
    below = {w: n for n, w in enumerate(small)}
    for i, ten in enumerate(tens, 2):
        below[ten] = 10 * i
        below |= {f"{ten}{gap}{small[k]}": 10 * i + k for k in range(1, 10) for gap in "- "}
    whole = {**below, "a": 1}
    whole |= {f"{w} hundred": 100 * n for w, n in list(whole.items()) if 0 < n < 10}
    whole |= {f"{w}{gap}{x}": n + k for w, n in list(whole.items()) if n >= 100 for x, k in below.items() if k for gap in (" ", " and ")}
    whole |= {f"{w} thousand": 1000 * n for w, n in list(whole.items()) if n}
    whole |= {f"{w} million": 1_000_000 * n for w, n in list(whole.items()) if 0 < n < 1000}
    del whole["a"]
    parts = {"half": 2, "third": 3, "quarter": 4, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10}
    parts = {f"{w} {k}{end}".strip(): Fraction(n, d) for k, d in parts.items() for w, n, end in
             [("a", 1, ""), ("one", 1, ""), *((small[i], i, "s") for i in range(2, 10))]}
    return whole | {"none": 0, "half": Fraction(1, 2), "third": Fraction(1, 3), "quarter": Fraction(1, 4)} | parts


_WORDS = _names()
_PREFIX = {"k": 3, "M": 6, "G": 9, "T": 12, "m": -3, "µ": -6, "μ": -6, "n": -9, "p": -12}
_FORMULA = re.compile(r"(?:\d+(?:\.\d+)?|\.\d+|sqrt|pi|ln|[ej]|[-+*/^()])+")
_POWER = re.compile(r"([+-]?[\d.]+)\s*(?:e|[*x×·]\s*10\s*\^?)\s*\{?\(?([+-]?\d{1,3})\)?\}?", re.I)


def formula(text):
    """Value of an exact form such as e^-1-e^(-3), 3pi/4 or 2^10. None if the text is anything else."""
    text = re.sub(r"\s+", "", text).translate(str.maketrans({"·": "*", "×": "*", "π": "pi", "√": "sqrt", "{": "(", "}": ")"}))
    if not _FORMULA.fullmatch(text) or re.fullmatch(r"[-+.\d]+", text):
        return None
    source = re.sub(r"sqrt(\d+)", r"sqrt(\1)", text).replace("^", "**").replace("ln", "log")
    source = re.sub(r"(?<=[\d)ie])(?=[a-df-z(]|e(?!x))", "*", re.sub(r"(?<=\d)(?=e)", "*", source))
    try:
        value = evaluate(source)
    except Unsafe:
        return None
    return None if isinstance(value, (bool, str, tuple)) else value


def spelled(text):
    """Values of another accepted spelling: a number word, a name such as x = 3, a unit, grouped digits or a power of ten."""
    text = re.sub(r"\s+", " ", text.replace("−", "-").replace("$", "")).strip(" .").rsplit("=", 1)[-1].strip()
    text = re.sub(r"^(?:minus|negative) |^- (?=\d)", "-", text, flags=re.I)
    sign, bare = (-1, text[1:]) if text.startswith("-") else (1, text)
    for words in (bare, bare.rpartition(" ")[0]):  # seven or seven bits
        if words.casefold() in _WORDS:
            return [sign * Fraction(_WORDS[words.casefold()])]
    if re.fullmatch(r"0x[0-9a-f]+|0b[01]+", text, re.I):  # the author may calculate the value or its digits
        return [Fraction(int(text, 0)), *([Fraction(text[2:])] if text[2:].isdigit() else [])]
    if mixed := re.fullmatch(r"(\d+) (\d+/[1-9]\d*)", bare):
        return [sign * (Fraction(mixed[1]) + Fraction(mixed[2]))]
    if (power := _POWER.fullmatch(text)) and number(power[1]) is not None:
        return [number(power[1]) * Fraction(10) ** int(power[2])]
    exact = [] if (value := formula(text)) is None else [value]
    if million := re.fullmatch(r"([\d.]+) million", bare):
        return [sign * number(million[1]) * scale for scale in (1, 1_000_000)]  # the author may calculate in millions
    # Up to two words, a letter or a sign may stand in front, as in step 6, T2 or #4. A base may follow, as in 163_7.
    text = re.sub(r"^(?:(?:[A-Za-z]+ ){1,2}|[A-Za-z]{1,2}\+?|[/#€£])(?=[+-]?[\d.])", "", text)
    text = re.sub(r"_\d+$", "", re.sub(r"^[(\[](.*)[)\]]$", r"\1", text))
    text = re.sub(r"(?<=\d) 1/(?=[A-Za-z])", " /", text)  # 100 1/s
    parts = re.fullmatch(r"([+-]?[\d., /]*\d)\s*([^\d\s,.;](?:[^\d,;]|\^-?\d)*)?", text)
    if not parts:
        return exact
    digits, unit = parts[1], parts[2] or ""
    options = {digits, re.sub(r"(?<=\d)[, ](?=\d{3}(?!\d))", "", digits), digits.replace(",", ".")}
    if re.fullmatch(r"\d+(?: \d+)+|\d(?:, ?\d)+", digits):  # groups of digits such as 1011 1010 or 1, 0, 1
        options.add(re.sub(r"\D", "", digits))
    values = exact + [v for d in sorted(options) if (v := number(d)) is not None]  # 1.7 for 1.7π counts the multiples of π
    if scale := re.fullmatch(r"([kMGTmµμnp])(?:Hz|s|g|W|V|A|Ω|ohm|F|H|J|N|Pa|m|bit/s|B|B/s)", unit):  # 1.1 kHz next to 1100 Hz
        values += [v * Fraction(10) ** _PREFIX[scale[1]] for v in values]
    return values + ([v / 100 for v in values] if unit.startswith("%") else [])


def listed(text, count):
    """The parts of an answer such as (3, 1), 3 and 1, 0 to 7 or 3 1. None if there are more or fewer."""
    inner = re.sub(r"[\[\](){}]", " ", text).strip()
    for gap in (r"\s*[,;]\s*(?:and\s+)?|\s+(?:and|to)\s+|\s*->\s*", r"[\s,;]+(?:and\s+)?"):
        parts = [part for part in re.split(gap, inner) if part]
        if len(parts) == count:
            return parts
    pair = re.fullmatch(r"([+-]?[\d.]+)([+-])(?:([\d.]+)[ij]|[ij]([\d.]+))", inner.replace(" ", ""))  # 3+6j is the pair 3, 6
    return [pair[1], pair[2] + (pair[3] or pair[4])] if pair and count == 2 else None


def rounded(value, places):
    """Round half away from zero, as the prompts ask, rather than to the even digit."""
    scaled = abs(Fraction(value)) * 10**places
    size = Fraction(math.floor(scaled + Fraction(1, 2)), 10**places)
    return size if value >= 0 else -size


def mismatch(rule, answers):
    """Explain the first accepted answer that differs from the recalculated value."""
    spec = {"expr": rule} if isinstance(rule, str) else rule
    if not isinstance(spec, dict) or not answers:
        return "Give an expression or a reason for a manual check"
    if set(spec) == {"manual"}:
        reason = spec["manual"]
        return None if isinstance(reason, str) and len(reason.split()) >= 5 else "Explain the manual check"
    if "expr" not in spec or set(spec) - {"expr", "places"}:
        return "Use expr with optional places, or manual"
    places = spec.get("places")
    if places is not None and (type(places) is not int or not 0 <= places <= 8):
        return "Use zero to eight decimal places"
    try:
        value = evaluate(spec["expr"])
    except Unsafe as error:
        return str(error)
    if isinstance(value, tuple):
        if len(parts := listed(answers[0], len(value)) or ()) != len(value):
            return f"Recalculated {', '.join(map(str, value))}, found {answers[0]}"
        for answer in answers:
            parts = listed(answer, len(value))
            if not parts or any(_differs(v, part, places, None) for v, part in zip(value, parts)):
                return f"Recalculated {', '.join(map(str, value))}, found {answer}"
        return None
    if not isinstance(value, (bool, str)) and all(number(a) is None and formula(a) is None for a in answers):
        return f"{answers[0]} is not a plain number. Accept the plain number as well or record a manual check"
    for answer in answers:
        if issue := _differs(value, answer, places, number(answers[0]) and answers[0]):
            return issue
    return None


def _differs(value, answer, places, first):
    """Compare one value with one accepted spelling. `first` is the plain number that the learner sees as the answer."""
    if isinstance(value, (bool, str)):
        targets = ["yes", "true", "y"] if value in (True, "yes") else ["no", "false", "n"] if value in (False, "no") else [value]
        signs = str.maketrans({"≤": "<=", "≥": ">=", "≠": "!=", "·": "*", "×": "*", "−": "-"})
        # 3x and 3*x, 1t and t or x^(-2) and x^-2 are the same to a reader. A minus sign between two terms still counts.
        plain = lambda text: re.sub(r"(?<![\w.])1(?=[a-z])|(?<=[\da-z)])\*(?=[a-z(])|->|→|(?<=[a-z])-(?=[a-z])|(?<=\d)-(?=[a-z]{2})|[\s,;()\[\]{}]", "",
                                    text.translate(signs).casefold())
        # The backup or method B may stand next to backup or B.
        inside = isinstance(value, str) and len(answer.split()) <= len(value.split()) + 2 \
            and re.search(rf"(?<!\w){re.escape(value)}(?!\w)", answer, re.I) and not re.search(r"\b(?:no|not|non|un\w*)\b", answer, re.I)
        return None if inside or plain(answer) in map(plain, targets) else f"Expected {targets[0]}, found {answer}"
    given = [number(answer)] if number(answer) is not None else spelled(answer)
    if not given:
        return f"{answer} is not a plain number. Accept the plain number as well or record a manual check"
    if places is not None:
        matches = rounded(value, places) in given
    elif isinstance(value, float):
        matches = any(math.isclose(n, value, rel_tol=1e-9, abs_tol=1e-12) for n in given)
    else:
        matches = value in given
    if not matches and first and "/" in answer and "." in first:  # 2/3 next to the rounded 0.667
        digits = len(first.partition(".")[2])
        matches = any(rounded(n, digits) == number(first) for n in given) and _differs(value, first, places, None) is None
    return None if matches else f"Recalculated {value}, found {answer}"


def stamp(problem):
    """Changing a given in the prompt must reopen the calculation."""
    return digest([problem["task"], problem["answers"]])[:16]


def problems(catalog):
    for course in catalog.get("degreeModules", []):
        for unit in course.get("units", []):
            node = f"{course['id']}:{unit['id']}"
            yield f"{node}/practice", unit
            if unit.get("review"):
                yield f"{node}/review", unit["review"]


def audit(catalog, bank):
    """Return every stale, unknown or disagreeing record. Unlisted problems stay unverified."""
    known, issues = dict(problems(catalog)), []
    for key, record in bank.items():
        if key not in known:
            issues.append({"at": key, "issue": "Unknown problem"})
        elif not isinstance(record, dict) or set(record) != {"stamp", "check"}:
            issues.append({"at": key, "issue": "Expected a stamp and a check"})
        elif record["stamp"] != stamp(known[key]):
            issues.append({"at": key, "issue": "The prompt or key changed. Recalculate it"})
        elif error := mismatch(record["check"], known[key]["answers"]):
            issues.append({"at": key, "issue": error})
    calculated = sum(k in known and "manual" not in (r.get("check") if isinstance(r.get("check"), dict) else {})
                     for k, r in bank.items() if isinstance(r, dict))
    return {"problems": len(known), "recalculated": calculated, "manual": len(bank) - calculated, "issues": issues}


def main(argv=None):
    from .curriculum import compile_file

    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("workspace", type=Path)
    args = cli.parse_args(argv)
    bank = json.loads((args.workspace.parent / "answer-checks.json").read_text(encoding="utf-8"))
    report = audit(compile_file(args.workspace, learner=True), bank)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if report["issues"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
