"""Find reviewable, local defects in unaided exercises across both catalog formats.

These are witnesses, not a score. A different request, operator, domain or set
of alternatives often changes the reasoning. Prefer a missed match to erasing
that distinction. Never infer that an unflagged problem has a unique answer.
"""
from collections import defaultdict
from dataclasses import dataclass
from fractions import Fraction
from operator import add, mul, sub, truediv
import re


@dataclass(frozen=True)
class _Question:
    label: str
    prompt: str
    options: tuple = ()
    answers: tuple = ()


def _nodes(doc):
    """Match the learner's own lesson and skill, excluding placement questions."""
    courses = {m["id"]: m["courseId"] for m in doc.get("modules", [])}
    owners = {s: l["id"] for l in doc.get("lessons", []) for s in l["skillIds"]}
    banks = defaultdict(lambda: ([], []))
    for bank in doc.get("assessments", []):
        kind = bank["type"]
        if kind not in ("lesson-check", "review"):
            continue
        for q in [*bank["items"], bank.get("application")]:
            if q:
                answers = q.get("acceptedAnswers") or [q.get("correctAnswer", "")]
                banks[owners[q["skillId"]]][int(kind == "review")].append(_Question(
                    f"{kind} {q['id']}", q["prompt"], tuple(q.get("options", [])), tuple(answers)
                ))
    for lesson in doc.get("lessons", []):
        examples = []
        steps = []
        for i, example in enumerate(lesson.get("workedExamples", []), 1):
            examples.append(_Question(f"example {i}", example["prompt"]))
            steps.extend(example.get("steps", []))
            for frame in example.get("trace", []):
                steps.append(frame["result"])
        yield (courses[lesson["moduleId"]], lesson["id"], examples, steps, *banks[lesson["id"]])
    for course in doc.get("degreeModules", []):
        for unit in course["units"]:
            guided = unit.get("tutorial") or {}
            examples = [_Question("worked example", guided["prompt"])] if guided else []
            steps = [s for pair in guided.get("steps", []) for s in pair]
            if guided.get("check"):
                steps.append(guided["check"])
            practice = [_Question("practice", unit["task"], answers=tuple(unit["answers"]))]
            review = unit.get("review")
            later = [_Question("review", review["task"], answers=tuple(review["answers"]))] if review else []
            yield (course["id"], f"{course['id']}:{unit['id']}", examples, steps, practice, later)


_WORDS = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
          "fifteen sixteen seventeen eighteen nineteen twenty").split()
_NUMERAL = re.compile(r"\b(?:" + "|".join(_WORDS) + r")\b|\d+(?:\.\d+)?", re.I)
_MATH = str.maketrans({"−": "-", "×": "*", "·": "*", "÷": "/", "²": "^2", "$": ""})


def _plain(text):
    text = text.translate(_MATH).replace(r"\times", "*").replace(r"\cdot", "*").replace(r"\div", "/")
    return " ".join(text.split()).strip(" .?")


def _clip(text):
    text = " ".join(text.split())
    return text if len(text) <= 135 else text[:132] + "..."


def _number(text):
    """Exact, small, literal numbers only. No evaluation of learner strings."""
    value = _plain(text).strip()
    if value.lower() in _WORDS:
        return Fraction(_WORDS.index(value.lower()))
    value = re.sub(r"\\(?:d|t)?frac\{(\d+)\}\{(\d+)\}", r"\1/\2", value)
    if re.fullmatch(r"[+-]?(?:\d{1,15}(?:[.]\d{1,15}|/[1-9]\d{0,14})?|[.]\d{1,15})", value):
        return Fraction(value)
    return None


def _comparison(first, second):
    # A new set of options can itself constitute the entire new problem.
    if sorted(first.options) != sorted(second.options):
        return
    a, b = _plain(first.prompt), _plain(second.prompt)
    if not a or not b:
        return
    left, right = _REQUEST.fullmatch(a), _REQUEST.fullmatch(b)
    if left and right:
        # A change from "Compute" to "What is" leaves a bare calculation intact.
        a, b = "".join(left.groups()), "".join(right.groups())
    if a == b:
        yield ("exercise-repeated",
               f"{second.label} repeats the prompt of {first.label} “{_clip(second.prompt)}”.",
               "Set a fresh case that requires deciding what to do, such as recovering a missing input.")
        return
    if first.options or len(_NUMERAL.findall(a)) < 2 or "\x60" in a:
        return
    if _NUMERAL.sub("#", a) == _NUMERAL.sub("#", b):
        yield ("exercise-number-swap",
               f"Only numerals change between {first.label} “{_clip(first.prompt)}” "
               f"and {second.label} “{_clip(second.prompt)}”.",
               "Keep drills if useful. Include an independent problem that changes the unknown, "
               "a condition or the choice of method.")


_OPERATION = r"(-?\d{1,10})\s*([+*/-])\s*(-?\d{1,10})"
_REQUEST = re.compile(
    r"(?:(?:what is|calculate|compute|evaluate|find|work out)\s+)?"
    + _OPERATION + r"(?:\s*=\s*(?:__+|\?)?)?", re.I)
_EQUATION = re.compile(r"(?<![\w.+*/^=-])" + _OPERATION + r"\s*=\s*(-?\d{1,12})(?!\w|[.]\d|[+*/^-])")


def _exposure(q, steps):
    """Require the same whole operation and keyed result, not a shared answer."""
    numbers = {n for a in q.answers if (n := _number(a)) is not None}
    if not numbers:
        return
    prompt = _plain(q.prompt)
    supplied = re.search(r"\b(?:the (?:correct |final )?answer is|answer\s*=)\s+(-?\d+)\Z", prompt, re.I)
    if supplied and int(supplied[1]) in numbers and "?" in prompt:
        yield ("answer-in-prompt", f"{q.label} ends with “{supplied[0]}”, an accepted answer.",
               "Move the conclusion to feedback shown after submission.")
    request = _REQUEST.fullmatch(prompt)
    if not request:
        return
    a, op, b = request.groups()
    if op == "/" and int(b) == 0:
        yield ("division-by-zero", f"{q.label} asks for {request[0]} and accepts a numeric result.",
               "Use a nonzero divisor or ask why this operation is undefined.")
        return
    exact = {"+": add, "-": sub, "*": mul, "/": truediv}[op](Fraction(a), Fraction(b))
    if (exact not in numbers and all(_number(raw) is not None for raw in q.answers)
            and (exact.denominator == 1 or 10**8 % exact.denominator == 0)):
        yield ("arithmetic-key",
               f"{q.label} asks “{_clip(q.prompt)}” which equals {exact}. Its numeric key "
               f"lists {', '.join(q.answers)}.",
               "Check the operation, rounding instructions and key together before publishing.")
    for step in steps:
        for equation in _EQUATION.finditer(_plain(step)):
            if equation.groups()[:3] == (a, op, b) and int(equation[4]) in numbers:
                yield ("worked-result-exposed",
                       f"{q.label} asks “{_clip(q.prompt)}”. A worked step already gives “{equation[0]}”.",
                       "Ask for a different quantity, then have the learner verify it with the original operation.")
                return


_FORMAT = re.compile(r"\b(?:simplest|simplified|reduced|digits?|decimal places?|significant figures?|"
                     r"notation|syntax|format|as a (?:decimal|fraction)|integer type|strings?|"
                     r"rounded|representation|mixed number|literal|spelling|type of|display|print|output|"
                     r"float|integer|python|code|leading zero|base [0-9]+)\b", re.I)


def _contrast(q):
    if not q.options:
        return
    if len(set(q.options)) != len(q.options):
        repeated = next(option for option in q.options if q.options.count(option) > 1)
        yield ("choice-duplicate", f"{q.label} displays “{_clip(repeated)}” more than once.",
               "Give each choice a distinct meaning that tests a different line of reasoning.")
        return
    if _FORMAT.search(q.prompt):
        return
    for answer in q.answers:
        target = _number(answer)
        if target is None:
            continue
        for option in q.options:
            if answer != option and _number(option) == target:
                yield ("choice-same-value",
                       f"{q.label} offers “{answer}” and “{option}”. Both equal {target}.",
                       "Check whether the requested form makes just one valid. Otherwise replace the "
                       "second with a distinct value produced by a plausible mistake.")
                return


_CONTEXT = re.compile(
    r"\b(?:as (?:in|shown in)|using|use|continue|repeat|from|take|with|refer to) "
    r"(?:(?:the|your|our|that|this) )?(?:(?:previous|preceding|last|earlier|above|same) "
    r"(?:answer|example|exercise|problem|step|diagram|figure|table|values|setup|data)|"
    r"(?:figure|diagram|table|example|exercise|answer|graph) (?:shown )?(?:above|below)|"
    r"(?:the )?result (?:from|of) (?:the )?(?:last|previous) (?:question|exercise))\b", re.I)


def _dependency(q):
    reference = _CONTEXT.search(q.prompt)
    if reference:
        yield ("exercise-external-reference",
               f"{q.label} refers to “{reference[0]}”. Check this item in isolation.",
               "Include the necessary givens or figure in this item so it still works in a shuffled review.")


def _page_faults(sequence, capacity, recent):
    frame = []
    faults = 0
    for page in sequence:
        if page in frame:
            if recent:
                frame.remove(page)
                frame.append(page)
        else:
            faults += 1
            if len(frame) == capacity:
                frame.pop(0)
            frame.append(page)
    return faults


def _policy(q):
    """Report a policy gap only when two concrete strategies disagree."""
    prompt = _plain(q.prompt)
    match = re.fullmatch(
        r"(\d+|[a-z]+) (?:initially )?empty (?:page )?frames?\. "
        r"(?:Read|Reference|Access) (?:the )?pages? ([A-Z0-9]+(?:,\s*[A-Z0-9]+)+)(?: in order)?\. "
        r"(?:Enter the (?:total )?number of page faults|How many page faults(?: occur)?)", prompt, re.I)
    if not match:
        return
    size = _number(match[1])
    if size is None or not 1 <= size <= 100:
        return
    sequence = re.split(r",\s*", match[2])
    fifo, lru = (_page_faults(sequence, size, recent) for recent in (False, True))
    if fifo != lru:
        yield ("replacement-policy",
               f"{q.label} gives {size} empty frames. First in, first out yields {fifo} page faults "
               f"and least recently used yields {lru}.",
               "Name the replacement policy or explicitly request both counts.")


def _equation(q):
    """Restrict counterexamples to complete, unconstrained equation requests."""
    if q.options or not any(_number(answer) is not None for answer in q.answers):
        return
    prompt = _plain(q.prompt).replace("^{2}", "^2")
    m = re.fullmatch(
        r"(?:[Ss]olve(?: for x)?[ ,]+|[Ff]ind x (?:if|given|when) |[Ww]hat is x if )"
        r"(x\s*(?:\^\s*2|[+-]\s*y|[+-]\s*\d{1,10}))\s*=\s*([+-]?\d{1,10}|x)"
        r"(?: over the reals| over the real numbers)?(?:\. Enter (?:the value of )?x)?", prompt)
    if not m:
        return
    lhs = m[1].replace(" ", "")
    value = m[2] if m[2] == "x" else int(m[2])
    if value == "x":
        if lhs == "x^2":
            witness = "Both zero and one equal their own squares."
        elif lhs in ("x+y", "x-y"):
            witness = "Setting y to zero leaves every x possible."
        elif int(lhs[1:]) == 0:
            witness = "Adding or subtracting zero leaves every x unchanged."
        else:
            witness = "Subtracting x on each side would make a nonzero constant equal zero."
    elif lhs == "x^2" and value > 0:
        witness = f"Both the positive and negative square roots of {value} satisfy it."
    elif lhs == "x^2" and value < 0:
        witness = "Every real square is nonnegative, so a real numeric answer cannot satisfy it."
    elif lhs in ("x+y", "x-y"):
        other = value - 1 if lhs == "x+y" else value + 1
        witness = f"Both (x, y) = ({value}, 0) and ({other}, 1) satisfy it."
    else:
        return
    yield ("equation-domain", f"{q.label} asks “{_clip(q.prompt)}”. {witness}",
           "State the intended branch or a second independent condition, or ask for the full solution set.")


def _convention(q):
    p = _plain(q.prompt)
    if (re.search(r"\b(?:NMOS|MOSFET|PMOS)\b", p, re.I)
            and re.search(r"\bK\s*=\s*\d", p)
            and re.search(r"\b(?:saturation|triode|overdrive)\b", p, re.I)
            and not re.search(r"(?:I_?\{?[Dd]\}?|current)\s*(?:=|is given by)|"
                              r"(?:K\s*/\s*2|K\s*\)|\bK\s*[Vv(])|\\frac\{K\}", p)):
        yield ("device-coefficient-convention",
               f"{q.label} gives K for a transistor. Check which saturation law is intended, "
               "K times squared overdrive or half that value.",
               "Write the current law using the stated coefficient so both conventions give the same reading.")


def _fraction_form(q):
    """The learner answer matcher treats 1/4 and 0.25 as different strings."""
    if q.options or not re.search(
            r"\b(?:enter|give|find|what is|calculate|compute) (?:the )?"
            r"(?:[a-z-]+ ){0,3}(?:fraction|ratio|probability|proportion)\b", q.prompt, re.I):
        return
    if re.search(r"\b(?:decimals?|rounded?|round|nearest|digits?|slash|percentage?|"
                 r"reduced|simplified|simplest|as a number|numerator|denominator)\b", q.prompt, re.I):
        return
    for raw in q.answers:
        value = _number(raw)
        if value is None or value.denominator == 1 or "." not in raw or str(value) in q.answers:
            continue
        yield ("fraction-answer-form",
               f"{q.label} asks “{_clip(q.prompt)}” and lists {raw}. The equivalent fraction {value} "
               "is absent from the accepted answers.",
               "Request a decimal explicitly or accept the reduced fraction as well.")
        return


def _joint(q):
    """Witness dependence ambiguity with nested and minimally overlapping events."""
    if q.options:
        return
    match = re.fullmatch(
        r"(?:[Gg]iven )?P\(A\)\s*=\s*([\d./]+)(?:,? and |,\s*)P\(B\)\s*=\s*([\d./]+?)"
        r"(?:\.\s*|,\s*)(?:[Ff]ind|[Ee]nter|[Cc]alculate|[Ww]hat is) "
        r"(?:P\(A\s*(?:∩|\\cap|and)\s*B\)|the probability of both(?: events)?)", _plain(q.prompt))
    if not match:
        return
    a, b = map(_number, match.groups())
    if a is None or b is None or not (0 < a < 1 and 0 < b < 1):
        return
    low, high = max(0, a + b - 1), min(a, b)
    yield ("joint-dependence", f"{q.label} gives only the marginal probabilities {a} and {b}. "
           f"Placing the events at opposite ends of a unit interval gives overlap {low}. "
           f"Nesting them gives {high}.",
           "Specify how the events depend on each other or ask for the attainable bounds.")


def _toggles(q):
    """An inconsistent premise can still give a plausible intermediate answer."""
    prompt = _plain(q.prompt)
    match = re.match(
        r"(?:a |the )?(?:lamp|light|switch|bit) (?:starts|is initially) (on|off|0|1)"
        r"(?:, ?|\. (?:it )?| and (?:then )?)(?:it )?(?:toggles|is toggled) (?:exactly )?"
        r"(once|twice|\d+ times|[a-z]+ times)(?:,? and (?:it )?|\. (?:it )?)"
        r"(?:ends|finishes) (on|off|0|1)\.", prompt, re.I)
    if not match:
        return
    start, times, end = (x.lower() for x in match.groups())
    count = {"once": 1, "twice": 2}.get(times, _number(times.split()[0]))
    opposite = {"on": "off", "off": "on", "0": "1", "1": "0"}
    if count is None or end not in (start, opposite[start]):
        return
    expected = opposite[start] if count % 2 else start
    if expected != end and not re.search(
            r"\b(?:possible|consistent|contradiction|impossible|wrong|mistake|error|can this)\b", prompt, re.I):
        yield ("toggle-premise", f"{q.label} starts {start}. After {count} toggles the state is "
               f"{expected}, but the question asserts {end}.",
               "Make the final state consistent or ask the learner to diagnose the contradiction.")


def _response_scale(q):
    """A signed comparison needs an orientation even when the example is hidden."""
    if q.options or not any(_number(answer) is not None for answer in q.answers):
        return
    text = " ".join(q.prompt.split())
    if (re.search(r"\b(?:find|enter|give|compute|calculate|report) (?:the |a )?signed (?:gap|difference)\b",
                  text, re.I)
            and not re.search(r"\b(?:minus|subtract\w*)\b|\w(?:\s*−\s*|\s+-\s+)\w|"
                              r"\b[a-z]-[a-z]\b", text, re.I)):
        yield ("subtraction-order", f"{q.label} asks for a signed comparison in “{_clip(text)}”.",
               "Say which quantity to subtract from which so the learner can choose a sign on review.")
    if re.search(r"\bpercentage points?\s+(?:expressed\s+)?as a decimal\b", text, re.I):
        yield ("percentage-scale", f"{q.label} mixes percentage points and a decimal in “{_clip(text)}”.",
               "Ask for the change in percentage points or the corresponding change in probability.")


def _issues(item, sources, steps):
    for source in sources:
        yield from _comparison(source, item)
    yield from _exposure(item, steps)
    yield from _contrast(item)
    yield from _dependency(item)
    yield from _equation(item)
    yield from _policy(item)
    yield from _convention(item)
    yield from _fraction_form(item)
    yield from _response_scale(item)
    yield from _joint(item)
    yield from _toggles(item)


# Keep the requested quantity and point. Comparing just a formula conflates
# evaluating a limit with finding a coefficient that makes it exist.
_LIMIT_FORMS = (
    re.compile(r"(?:what is|find|calculate|evaluate) the limit of (?P<body>.+?) as "
               r"(?P<var>[a-z]) (?:approaches|tends to) (?P<point>\S+)", re.I),
    re.compile(r"as (?P<var>[a-z]) (?:approaches|tends to) (?P<point>[a-z]+|[-+.\d]+), "
               r"what does (?P<body>.+?) approach", re.I),
)


def _decision(item):
    prompt = _plain(item.prompt)
    for pattern in _LIMIT_FORMS:
        match = pattern.fullmatch(prompt)
        if match:
            expression = "".join(match["body"].split())
            point = _number(match["point"])
            if point is not None and re.fullmatch(r"[a-zA-Z0-9.+*/()^-]+", expression):
                return ("limit", match["var"], point, expression)
    # "Which is true?" can ask about entirely different choices.
    if len(prompt.split()) >= 5:
        return ("full", prompt, tuple(sorted(item.options)))
    return None


def _reuse(seen, course, node, item):
    key = _decision(item)
    if key is not None:
        earlier, first = seen.setdefault((course, key), (node, item))
        if earlier != node:
            return {
                "course": course, "node": node, "rule": "decision-reused",
                "evidence": f"{earlier} asks “{_clip(first.prompt)}”. {node} asks “{_clip(item.prompt)}”.",
                "repair": "Check for intentional retrieval. For a new skill, change the unknown or require a different inference.",
                "certainty": "review",
            }


def inspect(doc):
    """Return individual, reproducible prompts for human review, never a pass mark."""
    findings = []
    seen = {}
    for course, node, examples, steps, practice, review in _nodes(doc):
        for group, sources in ((practice, examples), (review, examples + practice)):
            for item in group:
                if repeated := _reuse(seen, course, node, item):
                    findings.append(repeated)
                for rule, evidence, repair in _issues(item, sources, steps):
                    findings.append({"course": course, "node": node, "rule": rule,
                                     "evidence": evidence, "repair": repair, "certainty": "review"})
    return findings
