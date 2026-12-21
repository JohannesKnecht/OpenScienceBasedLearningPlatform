"""Compile optional study modules without changing the assessed lesson graph."""
import re
from urllib.parse import urlsplit


_TEXT = {"id", "title", "source", "lesson", "task", "solution"}
_KEYS = _TEXT | {"semester", "requires", "cards"}


def recall_flags(rows, cards):
    """Check the same cues and answers shown by the browser, including previews."""
    seen = {}

    def check(key, front, back, *, translation=False):
        if not front:
            yield {"card": key, "check": "missing recall question"}
            return
        text = re.sub(r"`[^`]*`", "code", front.strip())
        if not translation and (text.count("?") != 1 or not text.endswith("?")
                                or re.search(r"\band (?:what|which|why|how|when|where)\b", text, re.I)):
            yield {"card": key, "check": "ask one question"}
        if len(front.split()) > 24:
            yield {"card": key, "check": "shorten or split the question"}
        # Ignore syntax inside code spans and decimal points.
        answer = re.sub(r"`[^`]*`", "code", back.strip())
        if len(back.split()) > 18 or re.search(
            r"[.!?]\s+\S|;\s+|\n|\b(for example|for instance|such as|e\.g\.)", answer, re.I
        ):
            yield {"card": key, "check": "keep one answer and move examples into the lesson"}
        cue = " ".join(front.casefold().replace("`", "").split())
        if cue in seen:
            yield {"card": key, "check": "repeated recall question", "similarTo": seen[cue]}
        seen[cue] = key

    for row in rows:
        for definition in row["definitions"]:
            key = f'definition:{row["id"]}:{definition["term"]}'
            yield from check(key, definition.get("question"),
                             definition.get("answer", definition["meaning"]))
    for card in cards:
        yield from check(card["id"], card["front"], card["back"],
                         translation=card["kind"] == "translation")


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _validated_cards(row, location, last_semester):
    if not isinstance(row, dict) or row.keys() != _KEYS or not all(_text(row[k]) for k in _TEXT):
        raise ValueError(f"{location}: expected a complete degree module with nonempty text")
    key = row["id"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key):
        raise ValueError(f"{location}: invalid module ID {key}")
    if type(row["semester"]) is not int or not 2 <= row["semester"] <= last_semester:
        raise ValueError(f"{key}: semester must be an integer from 2 to {last_semester}")
    source = urlsplit(row["source"])
    if (source.scheme != "https" or source.netloc != "en.wikipedia.org"
            or not re.fullmatch(r"/wiki/[^/].*", source.path) or re.search(r"\s", row["source"])):
        raise ValueError(f"{key}: source must be a Wikipedia article URL")
    parents = row["requires"]
    if (not isinstance(parents, list) or not parents or not all(map(_text, parents))
            or len(parents) != len(set(parents))):
        raise ValueError(f"{key}: requires must list distinct prerequisites")
    if not isinstance(row["cards"], list) or len(row["cards"]) < 4:
        raise ValueError(f"{key}: provide at least four recall cards")
    for i, pair in enumerate(row["cards"], 1):
        card_id = f"module:{key}:{i}"
        if not isinstance(pair, list) or len(pair) != 2 or not all(map(_text, pair)):
            raise ValueError(f"{card_id}: expected a question and answer")
        yield {"id": card_id, "kind": "theorem", "front": pair[0], "back": pair[1]}


def compile_programs(programs, read, *, track_ids, course_ids, module_ids, lessons, cards):
    """Keep author order, resolving prerequisites by semester within each field."""
    if not isinstance(programs, dict):
        raise ValueError("programs must map track IDs to banks")
    reserved = set(course_ids).union(module_ids, (row["id"] for row in lessons))
    result = []
    recall = []
    for field, filename in programs.items():
        if field not in track_ids or not _text(filename) or not filename.endswith(".json"):
            raise ValueError(f"{field}: expected a known track and a JSON bank")
        rows = read(filename)
        if not isinstance(rows, list) or not rows:
            raise ValueError(f"{field}: expected a nonempty array of degree modules")
        last_semester = 12 if field == "field-med" else 10
        semesters = {}
        for i, row in enumerate(rows, 1):
            recall.extend(_validated_cards(row, f"{field} module {i}", last_semester))
            key = row["id"]
            if key in reserved:
                raise ValueError(f"{field}: duplicate module ID {key}")
            reserved.add(key)
            semesters[key] = row["semester"]
            result.append({**row, "fieldId": field})
        for row in rows:
            for parent in row["requires"]:
                if parent not in course_ids and (
                    parent not in semesters or semesters[parent] >= row["semester"]
                ):
                    raise ValueError(f"{row['id']}: {parent} must be a base course or earlier module in {field}")

    # Compare against existing cues, leaving legacy lesson quality checks to the CLI.
    module_cards = {card["id"] for card in recall}
    for flag in recall_flags(lessons, [*cards, *recall]):
        if flag["card"] in module_cards:
            raise ValueError(f"{flag['card']}: {flag['check']}")
    return result
