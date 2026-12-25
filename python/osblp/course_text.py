"""Look at the prose of a lesson: count words, find forbidden characters and check small tables."""
import re

CODE = re.compile(r"```.*?```|`[^`]*`|\$\$.*?\$\$|\$[^$]*\$", re.S)


def fail(errors):
    return errors, []


def words(text):
    return len(CODE.sub("x", text).split())


def texts(value, skip=("source", "checks", "id")):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for k, v in value.items():
            if k not in skip:
                yield from texts(v, skip)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from texts(v, skip)


def tidy(value):
    """Scripts leave a backslash in front of quotation marks. A learner would see it."""
    if isinstance(value, str):
        # Some authors write the object {"manual": "..."} as a text.
        if note := re.fullmatch(r"""\{\s*["']manual["']\s*:\s*(["'])(.+)\1\s*\}|manual: ?(.+)""", value, re.S):
            return {"manual": note[2] or note[3]}
        return re.sub(r'\\+(?=["“”])', "", value) if "`" not in value else value
    if isinstance(value, dict):
        return {k: tidy(v) for k, v in value.items()}
    return [tidy(v) for v in value] if isinstance(value, list) else value


PROGRAM = re.compile(r"(?m)^```\w*\n([\s\S]*?)\n```[ ]*$")
TABLE = re.compile(r"(?m)^\|.*\|[ ]*$\n?")
# A phone shows x^2 or x_i with its raw signs unless the formula stands between $ signs.
RAW = re.compile(r"(?:[\w)]\^[\w({-]|(?<!\w)[A-Za-z]_[A-Za-z0-9{](?![A-Za-z_])).{0,20}")


def tables(text):
    """A small table that a phone can show: equal rows, at most 4 columns and 6 rows."""
    for block in re.findall(r"(?:^\|.*\|[ ]*(?:\n|$))+", text, re.M):
        lines = [line.strip().strip("|").split("|") for line in block.strip().split("\n")]
        if len({len(line) for line in lines}) > 1:
            yield f"every row of a table needs the same number of cells: {block[:50]}"
        elif not 2 <= len(lines) <= 7 or len(lines[0]) > 5:
            yield f"a table has a header, 1 to 5 rows and at most 4 columns: {block[:50]}"
    if re.search(r"(?m)^(?!\|.*\|[ ]*$).*\|[^|\n]*\|", CODE.sub(" ", text)):
        yield "write each table row on its own line that starts and ends with |"


def glued(text):
    """Lines of a table that also hold a sentence. The table then breaks on the screen."""
    lines = CODE.sub("x", text).split("\n")
    row = [bool(re.fullmatch(r"\|.*\|[ ]*", line)) for line in lines]
    for i, line in enumerate(lines):
        if not row[i] and (i and row[i - 1] and line.startswith("|") or row[i + 1:i + 2] == [True] and line.rstrip().endswith("|")):
            yield line


def programs(text):
    """A program of several lines stands between two lines of three backticks and fits a phone."""
    if "```" in PROGRAM.sub("", text):
        yield "a program starts after a line with three backticks and ends before another such line"
    for block in PROGRAM.findall(text):
        lines = block.split("\n")
        if len(lines) > 16 or max(map(len, lines)) > 48:
            yield f"a program has at most 16 lines of 48 characters: {lines[0][:40]}"


def style(value):
    """Only prose. Code, formulas and accepted answers keep their characters."""
    for text in texts(value, ("source", "checks", "id", "answers")):
        yield from programs(text)
        prose = CODE.sub(" ", text)
        # The second search is slow, and most texts hold none of these characters.
        if re.search(r"[;—–]|://", prose) and (match := re.search(r".{0,25}(?:[;—]|(?<!\w)–|–(?!\w)|https?://).{0,25}", prose)):
            yield f"remove the semicolon, dash or link in “{match[0].strip()}”"
        if match := RAW.search(prose):
            yield f"write this formula between $ signs: “{match[0].strip()}”"
        if text.count("$") % 2 and "\\$" not in text:
            yield f"unbalanced $ in “{text[:50]}”"
        if re.search(r"[\x00-\x09\x0b-\x1f]", text):
            yield f"control character in “{text[:50]!r}”. Write \\\\ for a backslash in JSON"


def without_longer(item, terms, text):
    """Blank out other terms that share a word, so that "buffer" is not found inside "buffer frame"
    and "sum of a series" not inside "partial sum of a series". Positions stay the same."""
    own = [n.casefold() for n in [item["term"], *item.get("aliases", [])]]
    parts = {w for o in own for w in o.split()}
    names = [n for t in terms if t is not item for n in [t["term"], *t.get("aliases", [])]
             if parts & set(n.casefold().split()) and not any(re.search(rf"\b{re.escape(n.casefold())}\b", o) for o in own)]
    for name in sorted(names, key=len, reverse=True):
        text = re.sub(rf"\b{re.escape(name)}\b", lambda m: "_" * len(m[0]), text, flags=re.I)
    return text
