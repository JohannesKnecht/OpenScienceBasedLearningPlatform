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
READ = ("title", "can", "screens", "text", "figure", "ask", "choices", "order", "pairs", "tap", "lesson", "task", "answers", "why", "solution", "reviews",
        "cards", "words")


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
        return {k: v if k in ("kind", "slider") else [[c[0], *drawn(c[1:])] for c in v] if k == "curves" else drawn(v) for k, v in row.items()}

    def fields(row):
        out = {}
        for key in sorted(row, key=READ.index):
            value = row[key]
            if key == "figure":
                out[key] = figure(value)
            elif key == "answers":
                out[key] = put(value) if needs(value) else value
            elif key == "tap":
                out[key] = names.get(value, value)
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
    for i, (old, new) in enumerate(zip(english["screens"], german["screens"]), 1):
        if not list(screens.screen(old)):
            found += [f"screen {i}: {x}" for x in screens.screen(new)]
    for old, new in zip(english["words"], german["words"]):
        if uses(english, old) and not uses(german, new):
            found.append(f"the lesson does not use the word “{new}”. Give it in the form in which a screen uses it first")
    for question, answer in german.get("cards", []):
        if words(question) > 24 or words(answer) > 18:
            found.append(f"a card is too long: {question[:60]}")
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
