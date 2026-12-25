"""Find reviewable gaps between explanation, demonstration and independent work.

These checks report text and structure an editor can inspect. A finding needs
human review, especially when an equivalent method has another name. Silence
cannot establish that a proof is sound or that a learner can follow it.
"""
from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import zip_longest
import re

from .graph import prerequisite_closure
from .path_terms import path_blocks, prose


@dataclass
class _Case:
    course: str
    node: str
    explanation: list
    examples: list
    attempts: list
    definitions: list
    divided: bool = False  # Small steps in front of the lesson explain and demonstrate everything.


def _cases(doc):
    """Align introductory trace frames and degree action/reason pairs."""
    owners = {m["id"]: m["courseId"] for m in doc["modules"]}
    exercises = defaultdict(list)
    for bank in doc["assessments"]:
        if bank["type"] not in ("lesson-check", "review"):
            continue
        for item in [*bank["items"], bank.get("application")]:
            if item:
                exercises[item["skillId"]].append(
                    (item["id"], item["prompt"], item.get("explanation", ""))
                )
    for row in doc["lessons"]:
        examples = []
        for ex in row["workedExamples"]:
            # A distractor is never a teaching passage.
            pairs = []
            for frame, reason in zip_longest(ex.get("trace", []), ex.get("steps", [])):
                frame = frame or {}
                pairs.append((frame.get("instruction", ""), frame.get("result", ""), reason or ""))
            examples.append((ex["prompt"], pairs, None))
        yield _Case(
            owners[row["moduleId"]], row["id"],
            list(prose([s["body"] for s in row["sections"]])), examples,
            [x for skill in row["skillIds"] for x in exercises[skill]], row["definitions"], "steps" in row,
        )
    for course in doc.get("degreeModules", []):
        cid = course["id"]
        # The course closing case and foundation exams are assessment nodes.
        for unit in course.get("units", []):
            guide = unit.get("tutorial", {})
            examples = []
            if guide:
                pairs = [(act, "", why) for act, why in guide["steps"]]
                examples.append((guide["prompt"], pairs, guide.get("check", "")))
            attempts = [("practice", unit["task"], unit["solution"])]
            if review := unit.get("review"):
                attempts.append(("review", review["task"], review["solution"]))
            yield _Case(cid, cid + ":" + unit["id"],
                        [guide.get("primer", ""), unit["lesson"], guide.get("insight", "")],
                        examples, attempts, [], "steps" in unit)


def _short(text, limit=120):
    text = " ".join(text.split())
    return text if len(text) <= limit else text[:limit - 1].rstrip() + "…"


def _norm(text):
    return " ".join(text.casefold().split()).strip(" .?!,$'")


def _worked(examples):
    for _, steps, check in examples:
        for step in steps:
            yield from step
        if check:
            yield check


# Check the work an explanation does, never its character count. A one-line
# explanation or a terse counterexample may be enough.
_SENTENCE = re.compile(r"(?<=[.!?])\s+|\n+")
_GENERIC = re.compile(
    r"(?:(?:in )?this (?:lesson|unit|section|example) (?:covers?|explains?|introduces?) .+|"
    r"(?:let.s |we (?:will|can) |you (?:will|can) )?(?:learn|review|explore|practice|"
    r"study|discuss|memorize|understand) (?:about )?[^.!?]+|"
    r"(?:(?:read|check) (?:it|the text|the answer|the lesson)|apply it|use it)|"
    r"(?:use|apply|follow) (?:the |this |that )?(?:correct |same |given )?"
    r"(?:rule|method|formula|definition|steps?|procedure|equation|theorem)(?: above| below| here| as usual)?|"
    r"(?:it|this|that|the answer|the result|the step) (?:works|follows|is "
    r"(?:correct|true|obvious|clear|important|valid|right|needed|the answer))|"
    r"(?:by|from) (?:definition|the formula|the rule)|obviously|clearly|correct|"
    r"(?:the )?answer (?:is )?(?:[-+]?\d+(?:\.\d+)?|yes|no))",
    re.I,
)
_MARKUP = re.compile(r"\$\$.*?\$\$|\$[^$]*\$|`[^`]*`", re.S)


def _statements(parts):
    for part in parts:
        for line in _SENTENCE.split(part):
            if line.strip() and not line.rstrip().endswith("?") and not _GENERIC.fullmatch(_norm(line)):
                yield line


def _explanation(case, emit):
    known = {_norm(d["meaning"]) for d in case.definitions}
    tasks = {_norm(prompt) for _, prompt, _ in case.attempts}
    lines = [line for line in _statements(case.explanation)
             if _norm(line) not in known | tasks]
    if not any(re.search(r"[^\W\d_]{2}", _MARKUP.sub("", line))
               and _norm(_MARKUP.sub("", line)) not in {"use", "apply", "formula", "recall", "rule"}
               for line in lines):
        excerpt = _short(" ".join(case.explanation)) or "(empty)"
        emit("lesson-no-explanation",
             f"Outside definitions, questions, formulas and stock directions, no explanation is visible in “{excerpt}”.",
             "Explain one relationship in words and show why it holds on a concrete case before asking for a result.")

    for index, (prompt, pairs, check) in enumerate(case.examples, 1):
        where = f"Example {index}"
        if len(pairs) < 2:
            emit("lesson-example-gap", f"{where} has {len(pairs)} guided moves for “{_short(prompt)}”.",
                 "Separate the first decision from its consequence. Ask for each move and explain why it follows.")
        for step, (act, result, why) in enumerate(pairs, 1):
            cue = _short(act or result or prompt, 85)
            if not act.strip() or (check is None and not result.strip()):
                emit("lesson-example-gap", f"{where}, move {step} has an incomplete trace near “{cue}”.",
                     "Give the exact action and the intermediate state the learner should predict.")
                continue
            if _norm(why) in {"", _norm(act), _norm(result)} or _GENERIC.fullmatch(_norm(why)):
                emit("lesson-step-reason",
                     f"{where}, move {step} asks “{cue}”. Its reason is “{_short(why) or '(empty)'}”.",
                     "Name the premise that permits this move and connect it to the result. Explain why the alternative fails.")
        if check is not None:
            repeats = {_norm(x) for pair in pairs for x in pair}
            if _norm(check) in repeats | {_norm(prompt), ""} or _GENERIC.fullmatch(_norm(check)):
                emit("lesson-check-echo",
                     f"{where} ends with “{_short(check) or '(empty)'}”, with no separate verification.",
                     "Check the result by reversing a move, using a second representation or trying a boundary case.")


def _names(specs, definitions):
    names = defaultdict(set)
    for spec in [*specs, *definitions]:
        key = _norm(spec["term"])
        names[key].update(_norm(a) for a in [spec["term"], *spec.get("aliases", [])])
    return names


def _words(text):
    return " " + " ".join(re.findall(r"\w+", text.casefold())) + " "


def _mentions(text, names):
    # A short registered name can occur inside a longer phrase.
    text = _words(text)
    return {label for alias, label in names if alias in text}


def _listed(names):
    return ", ".join(f"“{x}”" for x in sorted(names)[:4])


_PERCENT = re.compile(r"%|\bpercent(?:age)?s?\b", re.I)


def _concepts(case, names, prior_names, emit):
    fresh = {k: v for k, v in names.items() if not v.intersection(prior_names)}
    if len(fresh) < 3 or (not case.examples and len(fresh) < 8):
        return
    forms = sorted({(_words(a), k) for k, v in fresh.items() for a in v if len(a) >= 3},
                   key=lambda item: (-len(item[0]), item))
    guided = "\n".join([*(x[0] for x in case.examples), *_worked(case.examples)])
    presented = _mentions(guided, forms)
    tested = _mentions(" ".join(q + " " + a for _, q, a in case.attempts), forms)
    untouched = fresh.keys() - presented - tested
    if len(fresh) >= 8 and len(untouched) >= max(5, len(fresh) / 2):
        emit("lesson-concept-load",
             f"Of {len(fresh)} local concepts without an earlier matching label, {len(untouched)} have no "
             f"name match in the example or independent attempts, including {_listed(untouched)}.",
             f"Group {_listed(untouched)} by the decisions they support. Add a short example between groups "
             "or defer definitions until a learner needs to apply them.")

    if case.examples and len(case.attempts) >= 2:
        worked_only = presented - tested
        independent = [q for _, q, _ in case.attempts]
        # Distinguish a missing decision from a scenario that merely renames
        # the objects. Look for an additional operation or repeated concept.
        common = set.intersection(*(_mentions(q, forms) for q in independent)) - presented
        if all(_PERCENT.search(q) for q in independent) and not _PERCENT.search(guided):
            common.add("percentages")
        if len(worked_only) >= 2 and common:
            emit("lesson-example-focus",
                 f"The example uses {_listed(worked_only)}, absent by name from the independent prompts and solutions. "
                 f"Every independent prompt uses {_listed(common)}, absent by name from the example.",
                 f"Check for equivalent wording. Demonstrate the decision involving {_listed(common)} and "
                 f"make one unaided task require the distinction involving {_listed(worked_only)}.")


# Compare ordered instructions, not prose length, number of nouns or number of
# equations. A worked sequence can demonstrate several instructions at once.
_ACTION = re.compile(
    r"(?:^|[.?!,;\n]\s*|\b(?:and|then|next|finally|first|now)\s+)"
    r"(add|subtract|multiply|divide|double|halve|square|cube|reverse|rotate|swap|"
    r"replace|remove|insert|append|sort|transpose|expand|factor|simplify|substitute|"
    r"normalize|differentiate|integrate|convert|shift|reflect|interchange)\b",
    re.I,
)


def _actions(text):
    return [m[1].casefold() for m in _ACTION.finditer(text)]


def _sequences(case, emit):
    rehearsed = [_actions(part) for part in case.explanation]
    for prompt, pairs, _ in case.examples:
        rehearsed.append(_actions(prompt))
        rehearsed.append([verb for act, _, _ in pairs for verb in _actions(act)])
    for field, prompt, _ in case.attempts:
        chain = _actions(prompt)
        if len(chain) < 4 or len(set(chain)) < 3:
            continue
        # A long unrelated example does not model this particular sequence.
        covered = max((sum((Counter(chain) & Counter(seq)).values()) for seq in rehearsed), default=0)
        if len(chain) - covered >= 2:
            emit("lesson-composition-jump",
                 f"{field} combines {' → '.join(chain)}. The longest local demonstration shares only "
                 f"{covered} of these action words.",
                 f"Model the state after “{chain[0]}” and “{chain[1]}” together. Have the learner predict "
                 "the next state before giving the complete sequence.")
            break


# Look for a mathematical operation actually carried out in the solution.
# Do not infer use from a topic title, option, answer, naked name or numeral.
# Each pair contains cues for previous instruction and signs of actual use.
_OPERATIONS = {
    "square root": (r"square roots?|√|\\sqrt(?!\[)", r"√|\\sqrt(?!\[)|take the square root"),
    "logarithm": (r"logarithm\w*|\b(?:ln|log)(?![a-z])", r"\\(?:log|ln)(?![a-z])|\b(?:log|ln)\s*\(|take (?:the )?logarithm"),
    "sine": (r"\bsine\b|\bsin\b", r"\\sin\b|\bsin\s*\("),
    "cosine": (r"\bcosine\b|\bcos\b", r"\\cos\b|\bcos\s*\("),
    "inverse tangent": (r"arctan\w*|inverse tangent|tan\^\{?-1", r"\\arctan\b|tan\^\{?-1"),
    "integration": (r"integral\w*|integrat(?:e|ing|ion)\b|\\int(?![a-z])|∫", r"\\int(?![a-z])|∫"),
    "summation notation": (r"summation|sigma notation|\\sum(?![a-z])|∑", r"\\sum(?![a-z])|∑"),
    "factorial": (r"factorial\w*|[0-9n)]!", r"(?<![a-z])[0-9n)]!(?=[/+=}$])"),
    "binomial coefficient": (r"binomial coefficient|combinations|\\binom\b|choose\s+\w+\s+from", r"\\binom\b"),
    "determinant": (r"determinants?|\bdet\b", r"\\det\b|\bdet\s*\("),
    "gradient notation": (r"nabla|gradient|∇", r"\\nabla\b|∇"),
    "partial derivative": (r"partial derivativ\w*|partial differentiation|\\partial\b|∂", r"\\partial\b|∂"),
}
_KNOWN = {key: re.compile(cue, re.I) for key, (cue, _) in _OPERATIONS.items()}
_APPLIED = {key: re.compile(cue, re.I) for key, (_, cue) in _OPERATIONS.items()}
_CONDITIONS = (
    ("with replacement", "without replacement"),
    ("independent", "correlated"),
    ("steady state", "transient"),
    ("at constant pressure", "at constant volume"),
    ("in series", "in parallel"),
    ("frictionless", "with friction"),
    ("constant speed", "constant acceleration"),
    ("elastic collision", "inelastic collision"),
    ("open circuit", "short circuit"),
)


def _conditions(text):
    sentence = _words(text)
    return {term for pair in _CONDITIONS for term in pair if f" {term} " in sentence}


def _features(text, patterns):
    return {name for name, expr in patterns.items() if expr.search(text)}


def _bridges(case, known, earlier, emit):
    for field, prompt, solution in case.attempts:
        # A stated numerical value for an operation may be an input rather
        # than a prerequisite. Let a human inspect other supplied formulas.
        if (unseen := _features(solution, _APPLIED) - known):
            key = sorted(unseen)[0]
            match = _APPLIED[key].search(solution)
            excerpt = _short(solution[max(0, match.start() - 42):match.end() + 55])
            emit("lesson-first-operation",
                 f"{field} solution uses {key} in “{excerpt}”. No matching notation or explanation was "
                 "found in earlier teaching on this path.",
                 f"Show how to read and apply {key} before {field}, or connect the lesson that demonstrates it. "
                 "If its value is given, check that the question makes this explicit.")
            break

    taught = _conditions(" ".join(case.explanation) + " " + " ".join(_worked(case.examples)))
    if not taught:
        return
    for field, prompt, solution in case.attempts:
        required = _conditions(prompt) - taught - earlier
        if not required:
            continue
        for a, b in _CONDITIONS:
            old, new = (a, b) if a in taught else (b, a)
            if old in taught and new in required and new in _conditions(solution):
                emit("lesson-condition-switch",
                     f"The explanation uses “{old}”. {field} and its solution use “{new}”, "
                     "a condition absent by name from the earlier path.",
                     f"Contrast “{old}” with “{new}” on the same small case. Show which step or result changes.")
                return


_NUMERIC_WORK = re.compile(r"\d\s*(?:[+×*/−-]|\\(?:times|cdot|div))\s*[\d(]")
_VALUE = re.compile(r"(?<![\w^_])\d+(?!\w)")
_NUMBER_WORD = re.compile(
    r"\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|"
    r"half|twice|doubled?|doubling|tripled?|hundred|thousand)\b", re.I)
_CASE_CUE = re.compile(r"\b(?:for (?:example|instance)|suppose|imagine|consider|say|e\.g\.)\b", re.I)


def _missing_example(case, emit):
    if case.examples:
        return
    if case.definitions:
        emit("lesson-example-gap", "The introductory lesson has no worked trace.",
             "Add a prediction with intermediate states and a reason for each change before the learner attempts the check.")
        return
    prose_text = " ".join(case.explanation)
    if (_NUMERIC_WORK.search(prose_text) or _CASE_CUE.search(prose_text)
            or len(_VALUE.findall(prose_text)) + len(_NUMBER_WORD.findall(prose_text)) >= 2):
        return
    for field, prompt, solution in case.attempts:
        if len(_VALUE.findall(prompt)) >= 2 and _NUMERIC_WORK.search(solution):
            emit("lesson-no-numeric-example", f"{field} asks “{_short(prompt)}”. Its solution combines numbers, "
                 "but no guided example or clear numerical substitution occurs before the question.",
                 "Demonstrate the calculation on another input. Show why the quantities combine in that order, then check the result.")
            return


def inspect(doc, policy):
    """Return concrete, deterministic lesson review requests, with no learner data."""
    graph, blocks = path_blocks(doc)
    paths = prerequisite_closure(graph)
    specs = defaultdict(list)
    for term in policy["concepts"]:
        specs[term["introducedBy"]].append(term)
    teaching = defaultdict(list)
    for block in blocks:
        if block.teaches:
            teaching[block.node].append(block.text)
    cases = list(_cases(doc))
    aliases, operations, conditions = {}, {}, {}
    for case in cases:
        aliases[case.node] = _names(specs[case.node], case.definitions)
        teaching[case.node].extend(_worked(case.examples))
    for node, parts in teaching.items():
        text = " ".join(_statements(parts))
        operations[node] = _features(text, _KNOWN)
        conditions[node] = _conditions(text)

    findings = []
    for case in cases:
        if case.divided:
            continue

        def emit(rule, evidence, repair):
            findings.append(dict(course=case.course, node=case.node, rule=rule, evidence=evidence, repair=repair))

        prior = paths[case.node]
        earlier_names = set()
        if len(aliases[case.node]) >= 3:
            earlier_names = {a for node in prior for group in aliases.get(node, {}).values() for a in group}
        known = operations.get(case.node, set()) | {a for node in prior for a in operations.get(node, ())}
        earlier = {c for node in prior for c in conditions.get(node, ())}
        _explanation(case, emit)
        _concepts(case, aliases[case.node], earlier_names, emit)
        _sequences(case, emit)
        _bridges(case, known, earlier, emit)
        _missing_example(case, emit)
    return findings
