"""Recompute the results table of the term extraction study from its stored runs."""
from collections import Counter
import json
from pathlib import Path
import re

HERE = Path(__file__).parent
LEXICAL = {"noun check today", "noun check, top 10,000"}  # every item is a warning


def read(name):
    return json.loads((HERE / name).read_text())


def course(node):
    return node.split(":")[0]


def flat(text):
    return re.sub(r"\s+", " ", text.replace("’", "'")).strip()


def norm(term):
    """Join simple plural and hyphen variants. The stored reviews use these keys."""
    term = re.sub(r"\s*\([^)]*\)", "", term.casefold().replace("’", "'").replace("-", " ")).strip()
    words = re.sub(r"^(a|an|the) ", "", term).split() or [""]
    last = words[-1]
    if len(last) > 4 and last.endswith("ies"):
        last = last[:-3] + "y"
    elif len(last) > 4 and re.search(r"(ss|sh|ch|x)es$", last):
        last = last[:-2]
    elif len(last) > 3 and last.endswith("s") and not last.endswith(("ss", "us", "is")):
        last = last[:-1]
    return " ".join([*words[:-1], last])


def lessons():
    out = {}
    for section in (HERE / "texts.txt").read_text().split("\n## LESSON ")[1:]:
        body = section.split("\n# COURSE")[0]
        out[section.split(" ", 1)[0]] = re.findall(r"^\[(\w+)\] (.*)$", body, re.M)
    return out


TEXTS = lessons()


def status(node, term, quote):
    """The rule CI can apply without a model: an exact quote, no later than the first use."""
    if not quote:
        return "missing"
    words = r"[\s-]+".join(map(re.escape, norm(term).split()))
    use, first = re.compile(rf"(?<!\w){words}(?:s|es)?(?!\w)", re.I), None
    for i, name in enumerate(n for n in TEXTS if course(n) == course(node)):
        for j, (field, text) in enumerate(TEXTS[name]):
            text = flat(text)
            found = use.search(text)
            if found and first is None:
                first = (i, j, found.start())
            if field in {"primer", "lesson", "insight"} and flat(quote) in text:
                return "late" if first and first < (i, j, text.index(flat(quote))) else "ok"
    return "bad quote"


def results():
    plants, reviews = read("plants.json"), read("reviews.json")
    judges = [{(c, t): v for c, row in judge.items() for t, v in row.items()} for judge in reviews["judges"]]
    checks = [{tuple(k.split("|")): v for k, v in row.items()} for row in reviews["verifiers"]]
    certain = {k for k in judges[0] if all(j[k] == 3 for j in judges)}
    possible = {k for k in judges[0] if any(j[k] == 3 for j in judges)}
    out = {}
    for name, rows in read("runs.json").items():
        terms = {}
        for node, term, quote in rows:
            terms.setdefault((course(node), norm(term)), (node, term, quote))

        def caught(keys):
            return sum(any(k[0] == course(p["node"]) and re.search(rf"(?<!\w)(?:{p['forms']})(?!\w)", terms[k][1], re.I)
                           for k in keys) for p in plants)
        warnings = set() if name in {"definition patterns", "glossary today"} else {
            k for k, row in terms.items() if name in LEXICAL or status(*row) != "ok"}
        kept = [{k for k in warnings if check.get(k) == "G"} for check in checks]
        out[name] = {"terms": len(terms), "plantedFound": caught(terms), "warnings": len(warnings),
                     "plantedFlagged": caught(warnings), "judgedReal": len(warnings & certain),
                     "judgedPossible": len(warnings & possible),
                     "status": dict(Counter(status(*row) for row in terms.values())),
                     "secondStage": [] if name in LEXICAL or not warnings else [[len(k), caught(k)] for k in kept]}
    return out


if __name__ == "__main__":
    for name, row in results().items():
        print(name, json.dumps(row))
