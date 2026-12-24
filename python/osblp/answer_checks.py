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
        if abs(exponent) * size > MAX_BITS:
            raise Unsafe("Power is too large")
        return Fraction(base) ** exponent
    return float(base) ** float(exponent) if not isinstance(base, complex) else base ** exponent


def _limited(function, bound):
    def call(*args):
        if any(abs(_whole(a)) > bound for a in args):
            raise Unsafe("Argument is too large")
        return function(*map(_whole, args))
    return call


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
COMPARISONS = {
    ast.Eq: lambda a, b: a == b, ast.NotEq: lambda a, b: a != b, ast.Lt: lambda a, b: a < b,
    ast.LtE: lambda a, b: a <= b, ast.Gt: lambda a, b: a > b, ast.GtE: lambda a, b: a >= b,
    ast.In: lambda a, b: a in b, ast.NotIn: lambda a, b: a not in b,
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
            if isinstance(node.value, (bool, int)):
                return node.value
            if isinstance(node.value, str):
                return node.value
            if isinstance(node.value, float):
                # Read the written decimal. 0.1 means one tenth.
                return Fraction(ast.get_source_segment(self.source, node))
        elif isinstance(node, ast.Name):
            if node.id in names:
                return names[node.id]
            if node.id in CONSTANTS:
                return CONSTANTS[node.id]
        elif isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
            left, right = self.run(node.left, names), self.run(node.right, names)
            if not isinstance(left, NUMBERS) or not isinstance(right, NUMBERS):
                raise Unsafe("Arithmetic needs numbers")
            return OPERATORS[type(node.op)](left, right)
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
        elif isinstance(node, ast.Subscript) and not isinstance(node.slice, ast.Slice):
            row = self.run(node.value, names)
            if isinstance(row, (tuple, list, range, str)):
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


def evaluate(expression):
    """Return one number, truth value or short text. Decimals in the source stay exact."""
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
    if not isinstance(value, (bool, int, float, Fraction, str)) or isinstance(value, float) and not math.isfinite(value):
        raise Unsafe("The expression must give one finite value")
    return value


_NUMBER = re.compile(r"[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:/[1-9]\d*)?")


def number(text):
    text = text.strip().replace("−", "-")
    if not _NUMBER.fullmatch(text):
        return None
    top, _, bottom = text.partition("/")
    return Fraction(top) / Fraction(bottom or 1)


_WORDS = {word: Fraction(n) for n, word in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen twenty".split())}


def spelled(text):
    """Values of another accepted spelling: a number word, a number with its unit or with a comma."""
    text = text.strip().replace("−", "-").replace("$", "")
    if text.casefold() in _WORDS:
        return [_WORDS[text.casefold()]]
    parts = re.fullmatch(r"([+-]?[\d.,/]*\d)\s*([^\d\s,.;](?:[^\d,;]|\^-?\d)*)?", text)
    if not parts:
        return []
    digits, unit = parts[1], parts[2] or ""
    options = {digits, re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", digits), digits.replace(",", ".")}
    values = [v for d in sorted(options) if (v := number(d)) is not None]
    return values + ([v / 100 for v in values] if unit.startswith("%") else [])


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
    for answer in answers:
        if isinstance(value, (bool, str)):
            target = value if isinstance(value, str) else "yes" if value else "no"
            if answer.strip().casefold() != target.casefold():
                return f"Expected {target}, found {answer}"
            continue
        given = [number(answer)] if number(answer) is not None else [] if answer == answers[0] else spelled(answer)
        if not given:
            return f"{answer} is not a plain number. Put the plain number first or record a manual check"
        if places is not None:
            matches = rounded(value, places) in given
        elif isinstance(value, float):
            matches = any(math.isclose(n, value, rel_tol=1e-9, abs_tol=1e-12) for n in given)
        else:
            matches = value in given
        if not matches:
            return f"Recalculated {value}, found {answer}"
    return None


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
