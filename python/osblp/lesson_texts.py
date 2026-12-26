"""The texts of a small lesson, so that it can be told again in German.

The German lesson keeps the form of the English one: the same screens, the same number of choices and the same data in each figure.
A name in a figure is one text wherever it stands, because a screen may ask the learner to tap it.
"""
import re

from . import screens
from .course_text import words

QUIET = re.compile(r"`[^`\n]*`|\$[^$]*\$")  # Code and formulas read the same in both languages.
LETTER = r"[\w-]"
# The app marks an explained word in a text. It knows these endings, see frontend/src/lib/screens.ts.
ENDING = "(?:s|es|e|en|n|er|ern)?"
# What a learner reads, in this order. An explained word comes last, because it takes the form in which the texts use it.
READ = ("title", "can", "screens", "text", "lesson", "task", "figure", "ask", "as", "choices", "order", "pairs", "from", "tap", "build", "fill", "place",
        "switch", "spare", "also", "answers", "hint", "replies", "why", "solution", "reviews", "cards", "words")
STAYS = {"as", "place", "switch"}


def needs(text):
    """Whether German writes this text in another way. A comma is the decimal sign, so 2.5 changes too."""
    if isinstance(text, list):
        return any(re.search(r"[^\W\d_]{2}", x) for x in text)
    return bool(re.search(r"[^\W\d_]{2}", QUIET.sub(" ", text)) or re.search(r"\d[.,]\d|\\text", text))


def rebuild(lesson, put):
    """A copy of a lesson. `put` gives the new version of each text, in the order in which a learner meets them."""
    names = {}

    def name(text):
        if text.startswith("_") or not needs(text):  # A plane drawing has hidden points such as _a.
            return text
        if text not in names:
            names[text] = put(text)
        return names[text]

    def say(value):
        if isinstance(value, str):
            return names[value] if value in names else put(value) if needs(value) else value
        return [say(x) for x in value]

    def drawn(value):
        if isinstance(value, str):
            return name(value)
        if isinstance(value, dict):
            return {name(k): v for k, v in value.items()}
        return [drawn(x) for x in value] if isinstance(value, list) else value

    def figure(row):
        return {k: v if k in ("kind", "slider", "rule") else [[c[0], *drawn(c[1:])] for c in v] if k == "curves" else drawn(v) for k, v in row.items()}

    def typed(answers):
        """What a learner can type. A word that stands on a tile keeps the name of the tile."""
        return [names[x] for x in answers] if all(x in names for x in answers) else put(answers) if needs(answers) else answers

    def part(value):
        return names.get(value, value) if isinstance(value, str) else [part(x) for x in value]

    def table(rows):
        return [[typed(x) if isinstance(x, list) else name(x) for x in cells] for cells in rows]

    def fields(row):
        out, code = {}, row.get("as") in ("code", "lines")
        for key in sorted(row, key=READ.index):
            value = row[key]
            if key in STAYS or code and key in ("build", "also"):
                out[key] = value
            elif key == "figure":
                out[key] = figure(value)
            elif key == "answers":
                out[key] = typed(value)
            elif key in ("tap", "also"):
                out[key] = part(value)
            elif key in ("from", "build"):
                out[key] = [name(x) for x in value]
            elif key == "fill":
                out[key] = {**({"head": table([value["head"]])[0]} if "head" in value else {}), "rows": table(value["rows"])}
            elif key in ("spare", "replies"):
                # A tile with code, a place on a line and the calculation behind a mistake read the same in both languages.
                out[key] = [[x if code or not isinstance(x, str) else say(x), say(text), *way] for x, text, *way in value]
            elif key in ("screens", "reviews"):
                out[key] = [fields(x) for x in value]
            elif key == "words":
                out[key] = {say(word): say(help) for word, help in value.items()}
            else:
                out[key] = say(value)
        return out
    return fields({k: lesson[k] for k in READ if k in lesson})


def numbered(lessons):
    """The lessons as a translator sees them, with a number in front of each text, and the texts by their numbers."""
    texts = {}

    def put(text):
        n = str(len(texts) + 1)
        texts[n] = text
        return f"{n}| {text}" if isinstance(text, str) else {n: text}
    return [rebuild(x, put) for x in lessons], texts


def told(lessons, texts):
    """The lessons with these texts in the places of the numbers."""
    at = iter(range(1, len(texts) + 1))
    return [rebuild(x, lambda _: texts[str(next(at))]) for x in lessons]


def side_by_side(lessons, english, german):
    """The lessons as a reviewer sees them: each place with its number, the English and the German text."""
    return told(lessons, {n: f"{n}| {text} ‖ {german[n]}" if isinstance(text, str) else {n: [text, german[n]]} for n, text in english.items()})


def faults(english, german):
    """What a program finds in a German lesson. The screens have to stay short, and a tap still needs one clear place."""
    found = []
    plain = lambda row: {k: v for k, v in row.items() if k != "replies"}  # The calculation behind a mistake was proven in English.
    for i, (old, new) in enumerate(zip(english["screens"], german["screens"]), 1):
        known = set(screens.screen(plain(old)))
        found += [f"screen {i}: {x}" for x in screens.screen(plain(new)) if x not in known]
        found += [f"screen {i}: the reply to “{x}” is too long" for x, text, *_ in new.get("replies", []) if words(text) > 34]
    for old, new in zip(english["words"], german["words"]):
        if uses(english, old) and not uses(german, new):
            found.append(f"the lesson does not use the word “{new}”. Give it in the form in which a screen uses it first")
    for (question, answer, *wrong), (_, old, *others) in zip(german.get("cards", []), english.get("cards", [])):
        if words(question) > 24 or any(words(x) > 18 for x in _texts([answer, *wrong])):
            found.append(f"a card is too long: {question[:60]}")
        if not others and screens.typed(old) and not screens.typed(re.sub(r"(?<=\d),(?=\d)", ".", answer), 24):
            found.append(f"learners type the answer “{answer}”. Ask so that one word is enough: {question[:60]}")
        # Alone on a card, 1.365 could also be a decimal number for the app.
        elif not others and re.search(r"[1-9][.\s]\d{3}(?!\d)", answer) and not re.search(r"\d\.\d", old):
            found.append(f"learners type the answer “{answer}”. Write this number without a sign between its groups: {question[:60]}")
    return found


def uses(lesson, word):
    """Whether the app finds an explained word in the texts of a lesson."""
    plain = r"\s+".join(map(re.escape, word.split()))
    shown = "\n".join(_texts({k: lesson[k] for k in READ if k in lesson and k != "words"}))
    return re.search(rf"(?<!{LETTER}){plain}{ENDING}(?!{LETTER})", shown, re.I) is not None


def _texts(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (list, dict)):
        for x in [*value, *value.values()] if isinstance(value, dict) else value:
            yield from _texts(x)
