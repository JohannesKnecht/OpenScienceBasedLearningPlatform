"""Run a few lines of Python from a lesson, so that a program proves the key.

A model wrote these lines. So only a small part of the language is allowed, and both the steps and the size of each value are limited.
"""
import ast
import re
import sys

STEPS, SIZE = 2_000, 4_000  # Lines that may run and the bits or items that a value may have.


def _range(*limits):
    """A list of a billion numbers would fill the memory in a single step."""
    out = range(*limits)
    if len(out) > SIZE:
        raise OverflowError("the range is too long")
    return out


WORDS = {**{f.__name__: f for f in (abs, bool, enumerate, float, int, len, list, max, min, reversed, round, set, sorted, str, sum, tuple, zip)}, "range": _range}
ALLOWED = (ast.Module, ast.Expr, ast.Assign, ast.AugAssign, ast.If, ast.For, ast.While, ast.Break, ast.Continue, ast.Pass, ast.FunctionDef, ast.Return, ast.arguments, ast.arg,
           ast.Call, ast.keyword, ast.Name, ast.Constant, ast.BinOp, ast.UnaryOp, ast.BoolOp, ast.Compare, ast.IfExp, ast.List, ast.Tuple, ast.Dict, ast.Set, ast.Subscript,
           ast.Slice, ast.Attribute, ast.JoinedStr, ast.FormattedValue, ast.expr_context, ast.operator, ast.unaryop, ast.boolop, ast.cmpop)
METHODS = {"append", "pop", "insert", "remove", "sort", "reverse", "index", "count", "upper", "lower", "strip", "split", "join", "replace", "items", "keys", "values", "get", "add"}


def parsed(code):
    """The program as a tree. Nothing means that it uses more than this file allows."""
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, RecursionError):
        return None
    for node in ast.walk(tree):
        if not isinstance(node, ALLOWED) or isinstance(node, ast.Attribute) and node.attr not in METHODS or isinstance(node, ast.Name) and node.id.startswith("_"):
            return None
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and abs(node.value) > 10 ** 9:
            return None
        if isinstance(node, ast.FormattedValue) and node.format_spec and re.search(r"\d{3}", ast.unparse(node.format_spec)):
            return None
        if isinstance(node, (ast.BinOp, ast.AugAssign)) and isinstance(node.op, (ast.Pow, ast.LShift)):
            power = node.right if isinstance(node, ast.BinOp) else node.value
            if not (isinstance(power, ast.Constant) and isinstance(power.value, (int, float)) and abs(power.value) <= 64):
                return None
    return tree


def free(tree):
    """Names that a line uses although nothing in it gives them a value."""
    names = [n for n in ast.walk(tree) if isinstance(n, ast.Name)]
    inner = {a.arg for a in ast.walk(tree) if isinstance(a, ast.arg)} | {f.name for f in ast.walk(tree) if isinstance(f, ast.FunctionDef)}
    return sorted({n.id for n in names if isinstance(n.ctx, ast.Load)} - WORDS.keys() - {"print"} - inner)


def _large(value):
    if isinstance(value, int):
        return value.bit_length() > SIZE
    return isinstance(value, (str, list, tuple, dict, set)) and len(value) > SIZE


def run(tree, given=None):
    """What a program prints and the values that its names have at the end. An error of the program is raised."""
    left, shown = STEPS, []

    def show(*values, sep=" ", end="\n"):
        shown.append(sep.join(map(str, values)) + end)

    def watch(frame, event, _):
        nonlocal left
        if frame.f_code.co_filename != "<lesson>":
            return None
        left -= 1
        if left < 0 or any(map(_large, frame.f_locals.values())):
            raise OverflowError("the program does not come to an end")
        return watch
    space = {"__builtins__": {**WORDS, "print": show}, **(given or {})}
    code, before = compile(tree, "<lesson>", "exec"), sys.gettrace()
    sys.settrace(watch)
    try:
        exec(code, space)
    finally:
        sys.settrace(before)
    return "".join(shown), {k: v for k, v in space.items() if k != "__builtins__" and not callable(v)}
