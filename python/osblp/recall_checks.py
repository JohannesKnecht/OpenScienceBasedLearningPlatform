"""Find checkable problems in recall cards, offline and independent of course order.

This is a triage pass. It can show that a name is absent from the local deck or
that its only cue asks about a consequence. A lexical match cannot certify that
the wording, mathematics or prior knowledge are adequate. Review in context.
"""
from collections import defaultdict
from dataclasses import dataclass, field
import re
import unicodedata


_WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)?", re.UNICODE)
_INLINE = re.compile(r"\$\$.*?\$\$|\$[^$]*\$|\x60[^\x60]*\x60", re.S)
_REFERENCE = re.compile(
    r"\b(?:the|this|that|our|your|a|an) (?:table|diagram|chart|picture|example|expression|"
    r"figure|equation|sentence|passage|case|result|list|answer|question|exercise|code|code block|"
    r"paragraph|calculation|activity|image|graph|map|reading|matrix|dataset|illustration|step)"
    r" (?:above|below|earlier|just shown|from before)\b|"
    r"\b(?:in|using|from|of|to) (?:the |our |your )?(?:preceding|previous|last|above|earlier) "
    r"(?:example|problem|step|card|question|exercise|diagram|figure|table|answer|task|result)\b", re.I
)
_SECOND = re.compile(
    r"\b(?:and|then|also) (?:what|which|why|how|when|where|who|whose|"
    r"(?:please )?(?:explain|justify|prove|illustrate|define|derive|calculate|compute|"
    r"describe|identify|give an example|give a reason|name an example|state why))\b|"
    r"\b(?:give|state|what are) (?:both |the )?definitions of [^?]+ and \b", re.I
)
# These forms ask about using or applying a concept. They are evidence only
# when the term has no other recall cue and the answer lacks defining content.
_APPLICATION = re.compile(
    r"\b(?:before (?:applying|using)|(?:is|be) applied (?:to|in|for)|"
    r"what (?:must|should) .*?\bcover|(?:can|could) (?:you |we )?(?:conclude|infer)|"
    r"(?:what|which) .{1,75} (?:show about|reveal about|imply |tell us about|suggest about|"
    r"establish about|allow you to|let you|affect the)|"
    r"why (?:does|can|must|do|should)|(?:benefit|use|advantage|example|disadvantage) of|"
    r"where (?:is|are) .{1,45} (?:used|found)|what if|suppose|for example|"
    r"(?:which|what) units? (?:are|is|do|does|would|should)|"
    r"(?:which|what) .{1,50} (?:is an example of|illustrates)|"
    r"what happens to .{1,80} (?:if|as a result of|under a permutation of)|"
    r"what happens to .{1,50} (?:containing|when you remove))\b", re.I
)
_SYMBOL_ONLY = re.compile(
    r"^what (?:does|do) (?:\$[^\$]+\$|\x60[^\x60]+\x60) (?:say about|denote|stand for)", re.I
)
_CONCRETE = re.compile(
    r"(?<![\w^_])(?:\d+|three|four|five|six|seven|eight|nine|ten)\b", re.I
)
_NUMERIC = re.compile(
    r"^(?:minus |negative )?(?:[+\-−]?\d+(?:[.,/]\d+)?%?|"
    r"zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)"
    r"(?: [a-z]+)?[.?!]?$", re.I
)
_IDENTIFY = re.compile(
    r"^(?:what (?:is|are) (?:a |an |the )?|what (?:defines|makes) |"
    r"(?:what|which) .{1,64}\b(?:define|defines|mean|means|called|stand for)|"
    r"how (?:is|are) .{1,60} (?:defined|formed|constructed)|when (?:is|are) )", re.I
)
_STOP = frozenset("""
a about after all along an and any are as at be been before both by can could did do does
each either every for from given has have how if in into is its may must name of on one
only or other our should so some such than that the their there these they this those to
two using we what when where which who why will with would you your called means known
write written number value equal same gives also here take gives use
""".split())


def _plain(text):
    return " ".join(unicodedata.normalize("NFKC", text).casefold().replace("’", "'").split())


def _words(text):
    return tuple(_WORD.findall(_plain(text)))


def _literal(text):
    return _INLINE.sub(" formula ", text)


def _content(text):
    return {w for w in _words(_INLINE.sub(" ", text)) if len(w) > 2 and w not in _STOP and not w.isdigit()}


def _key(text):
    """Match whole words across harmless punctuation, never arbitrary substrings."""
    return " " + " ".join(_words(text)) + " "


def _aliases(names):
    forms = set()
    for name in names:
        key = _key(name).strip()
        if not key:
            continue
        forms.add(key)
        if key.isascii() and len(key.rsplit(" ", 1)[-1]) > 2:
            if key.endswith("y") and key[-2] not in "aeiou":
                forms.add(key[:-1] + "ies")
            elif key.endswith(("ch", "sh", "x", "ss")):
                forms.add(key + "es")
            elif not key.endswith("s"):
                forms.add(key + "s")
    return {" " + name + " " for name in forms}


def _mentions(names, card, acronyms):
    for name in names:
        if name not in card.cue and name not in card.back:
            continue
        if name in acronyms and not acronyms[name].search(card.question + " " + card.answer):
            continue
        return True
    return False


@dataclass
class _Card:
    key: str
    question: str
    answer: str

    def __post_init__(self):
        self.cue = _key(self.question)
        self.back = _key(self.answer)
        self.words = _content(self.question + " " + self.answer)
        self.lower = _plain(self.question)
        self.back_words = _content(self.answer)


@dataclass
class _Term:
    name: str
    meaning: str
    names: set = field(default_factory=set)
    attached: str = ""


def _inventory(doc, policy):
    """Follow the reader's card prerequisites but never borrow a sibling's cards."""
    decks = defaultdict(list)
    targets = defaultdict(dict)
    courses, skill, order = {}, {}, {}
    modules = {m["id"]: m["courseId"] for m in doc.get("modules", [])}
    for i, lesson in enumerate(doc.get("lessons", [])):
        node = lesson["id"]
        courses[node] = modules[lesson["moduleId"]]
        order[node] = i
        for key in lesson["skillIds"]:
            skill[key] = node
        for definition in lesson.get("definitions", []):
            term = definition["term"]
            key = f"definition:{node}:{term}"
            targets[node][_plain(term)] = _Term(term, definition["meaning"], {term}, key)
            decks[node].append(_Card(key, definition.get("question", ""),
                                     definition.get("answer", definition["meaning"])))
    facts = {card["id"]: card for card in doc.get("flashcards", [])}
    for key, card in facts.items():
        if card.get("kind") == "translation":
            continue
        todo = list(card["prerequisites"])
        seen, latest = set(), {}
        while todo:
            parent = todo.pop()
            if parent in seen:
                continue
            seen.add(parent)
            if parent in skill:
                node = skill[parent]
                course = courses[node]
                if course not in latest or order[node] > order[latest[course]]:
                    latest[course] = node
            elif parent in facts:
                todo.extend(facts[parent]["prerequisites"])
        if not card["prerequisites"] and order:
            first = next(iter(order))
            latest[courses[first]] = first
        for node in latest.values():
            decks[node].append(_Card("card:" + key, card["front"], card["back"]))

    for course in doc.get("degreeModules", []):
        base = course["id"]
        for unit in [*course.get("units", []), course]:
            node = base if unit is course else base + ":" + unit["id"]
            courses[node] = base
            for j, (front, back) in enumerate(unit.get("cards", []), 1):
                decks[node].append(_Card(f"{node}:card.{j}", front, back))
    for item in policy.get("concepts", []):
        node = item["introducedBy"]
        if node not in courses:
            continue
        name = item["term"]
        record = targets[node].setdefault(_plain(name), _Term(name, item.get("evidence", "")))
        record.names.update([name, *item.get("aliases", [])])
    return courses, decks, targets


def _leak(front, back):
    # Exclude an input that legitimately reappears in a symbolic result,
    # negative statements, repeated yes/no choices and short labels.
    if _INLINE.search(back) or re.search(r"\b(?:not|never|no|yes|false|true|or)\b", back, re.I):
        return False
    answer = re.sub(r"^(?:a|an|the)\s+", "", _key(back).strip())
    if not answer or not _content(answer):
        return False
    literal = " " + answer + " "
    cue = _key(front)
    if literal not in cue or re.search(r"\b(?:or|either|except|not|which of)\b", front, re.I):
        return False
    if cue.strip() in {"what is " + answer, "what is a " + answer,
                        "what is an " + answer, "what is the " + answer}:
        return True
    if re.search(r"\b(?:per|integrating|in units|converting|measured)\b", front, re.I) and not re.search(
            r"\b(?:called|known as|term|name)\b", front, re.I):
        return False
    if len(_content(answer)) >= 2 and len(answer) >= 12:
        return True
    # One-word names often occur legitimately in the context. Require an
    # explicit statement before a second sentence requesting that name.
    parts = re.split(r"(?<=[.!])\s+", front)
    if len(parts) < 2:
        return False
    return (literal in _key(" ".join(parts[:-1])) and
            re.search(r"\b(?:called|known as|term|name|what is|what are)\b", parts[-1], re.I)
            is not None)


def _shape(card):
    q, a = card.question, card.answer
    cue, back = _literal(q).strip(), _literal(a).strip()
    if not q.strip() or not a.strip():
        yield "recall-empty", "The cue or its answer is empty.", "Supply one self-contained question and one answer."
        return
    if cue.count("?") > 1 or _SECOND.search(cue):
        yield ("recall-bundled", f"One cue asks for several responses. “{q}”",
               "Make each separately gradable request its own card.")
    elif cue.count("?") != 1 or not cue.endswith("?"):
        yield ("recall-question", f"The cue has no single closing question. “{q}”",
               "Ask one explicit question with a single expected response.")
    if _REFERENCE.search(cue):
        yield ("recall-context", f"The cue points to material outside the card. “{q}”",
               "Supply the needed values or condition on this card so it works in a shuffled deck.")
    if _leak(cue, a):
        yield ("recall-leak", f"The answer “{a}” already appears in “{q}”",
               "Keep the identifying clue in the question and remove the answer phrase from it.")
    if re.search(r"(?:[!?]|\.(?!\d)|;)\s+[A-Za-z]", back):
        yield ("recall-multipart-answer", f"The answer contains distinct statements. “{a}”",
               "Keep one claim on the back and move additional reasoning to the lesson or another card.")
    if len(cue.split()) > 24 or len(back.split()) > 18:
        yield ("recall-load", f"The prompt uses {len(cue.split())} words and the answer {len(back.split())}, "
                "counting each formula or code span once.",
               "Retain the minimum conditions for one decision and move the worked example into teaching.")


def definition_hint(term, question, answer):
    """The cue can reveal a defining restriction even without quoting the back."""
    prefix = r"^what is (?:a |an |the )?" + re.escape(_plain(term)) + r" "
    qualifier = re.match(prefix + r"(?:with |without |whose |that |in which )(.+)\?$", _plain(question))
    if not qualifier:
        return False
    def conditions(part):
        # Equivalent language often reverses the polarity of "repeated".
        text = _plain(part)
        text = re.sub(r"\b(?:distinct|different|repeated|repeating|unique)\b", "distinct", text)
        return _content(text)
    given, expected = conditions(qualifier[1]), conditions(answer)
    return bool(len(given) >= 2 and given <= expected and expected - given)


def _related(name_words, clue_words, card):
    # A qualifier can intervene, as in "sliding training window". A term
    # defined by a qualified noun can also be restated in the generic plural.
    shared = name_words & card.words
    if len(shared) >= 2 and len(shared) >= len(name_words) - 1:
        return True
    clues = len(clue_words & card.words)
    return (len(shared) >= 1 and clues >= 2) or (clues >= 2 and 2 * clues >= len(clue_words))


def _coverage(term, cards):
    names = _aliases(term.names)
    if not names:
        return
    # The first sentence normally defines the term, later sentences often
    # illustrate it. Quoting an illustration is not a definition.
    head = re.split(r"(?<=[.!?])\s+", term.meaning)[0]
    name_words = set().union(*(_content(n) for n in term.names))
    clues = _content(head) - name_words
    mentions, related, attached = [], [], None
    # Uppercase words such as logical OR are also ordinary conjunctions.
    acronyms = {_key(n): re.compile(r"(?<!\w)" + re.escape(n) + r"(?!\w)")
                for n in term.names if n.isupper() and _plain(n) in {"it", "or", "and", "not", "no", "in", "us"}}
    for card in cards:
        if card.key == term.attached:
            attached = card
        if _mentions(names, card, acronyms):
            mentions.append(card)
        elif _related(name_words, clues, card):
            related.append(card)
    # An attached front can belong to a different definition after an edit.
    for card in mentions:
        if definition_hint(term.name, card.question, card.answer):
            yield ("recall-defining-clue", f"“{card.question}” may give away a condition in “{card.answer}”",
                   "Ask for the full definition first. Keep a qualifier when it selects a genuinely different concept.",
                   card.key)
    # Stay conservative around notation, inflected wording and short glosses.
    if attached and not mentions and not related and not (clues & attached.words):
        prose = all(ch.isalpha() or ch in " ,.-'’?!" for ch in
                    (attached.question + attached.answer + head))
        roots = {w[:5] for w in attached.words if len(w) >= 5}
        if (prose and len(clues) >= 3 and len(attached.words) >= 3
                and not (name_words & attached.words)
                and not roots.intersection(w[:5] for w in name_words | clues)):
            yield ("recall-unmatched", f"“{term.name}” is paired with “{attached.question}” and "
                   f"“{attached.answer}”. No defining words match “{head}”.",
                   "Check whether the attached prompt belongs to another definition. Ask for the intended meaning.",
                   attached.key)
            return
    if not mentions and not attached:
        if not related:
            yield ("recall-missing", f"None of {len(cards)} local cards names “{term.name}” or a registered alias. "
                   f"The teaching says “{term.meaning}”",
                   f"Check for an equivalent cue. If absent, ask for the meaning of “{term.name}” or its name from a defining property.", "")
        return

    if any(_IDENTIFY.search(c.lower) and not _APPLICATION.search(c.lower)
           for c in related if c is not attached):
        return
    candidates = [attached] if attached else []
    candidates.extend(c for c in mentions if c is not attached)
    examples = []
    for c in candidates:
        # A reverse definition can name the target on the back. A numerical
        # cue with literal data tests a calculation rather than a general rule.
        if (_SYMBOL_ONLY.search(c.lower) and len(clues) >= 3 and not (clues & c.back_words)):
            continue
        if any(name in c.back and name not in c.cue for name in names):
            return
        if (_NUMERIC.fullmatch(_plain(c.answer).strip("$")) and _CONCRETE.search(c.question.replace(term.name, ""))
                and not re.search(r"\b(?:unit|equivalent|per|convert|definition|stand for)\b", c.lower)):
            examples.append(c)
            continue
        if not _APPLICATION.search(c.lower):
            # A compound noun about a derived object does not itself ask for
            # a definition of each constituent (e.g. set vs set inclusion).
            if (attached and _SYMBOL_ONLY.search(attached.lower) and c is not attached
                    and not (clues & c.words) and not _IDENTIFY.search(c.lower)):
                continue
            return
        # An operational characterization or formula can itself be the
        # definition, especially in the quantitative subjects.
        if ((len(clues & c.back_words) >= 2 or not clues or "$" in c.answer)
                and not re.search(r"\b(?:cover|applied|apply|prove|establish|show about)\b", c.lower)):
            return
    c = candidates[0]
    if len(examples) == len(candidates):
        yield ("recall-example", f"The matched cues for “{term.name}” ask for specific values. "
               f"“{c.question}” gives “{c.answer}”",
               "Retain the example and add a question about the general meaning or condition.", c.key)
    else:
        yield ("recall-mention", f"The cue “{c.question}” may test only notation or a use of “{term.name}”. "
               f"Compare the answer “{c.answer}” with “{head}”",
               f"Add a direct definition question for “{term.name}” and retain its application.", c.key)


def inspect(doc, policy):
    """Return local, inspectable findings for a compiled learner catalog."""
    courses, decks, targets = _inventory(doc, policy)
    result = []
    for node, course in courses.items():
        cards = decks[node]
        for c in cards:
            for rule, evidence, repair in _shape(c):
                result.append(dict(node=node, course=course, rule=rule, card=c.key,
                                   evidence=evidence, repair=repair))
        for t in targets[node].values():
            for rule, evidence, repair, card in _coverage(t, cards):
                issue = dict(node=node, course=course, rule=rule, term=t.name,
                             evidence=evidence, repair=repair)
                if card:
                    issue["card"] = card
                result.append(issue)
    return result
