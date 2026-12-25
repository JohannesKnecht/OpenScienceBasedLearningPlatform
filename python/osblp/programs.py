"""Compile optional study modules without changing the assessed lesson graph."""
from functools import lru_cache
import re
from urllib.parse import urlsplit

from . import steps

_TEXT = {"id", "title", "source", "lesson", "task", "solution"}
_KEYS = _TEXT | {"semester", "requires", "cards"}


# The reserved name www.example.org may show what a host name looks like.
LINK = re.compile(r"https?://|www\.(?!example\.(?:org|com|net)\b)", re.I)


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


def _validated_cards(row, location, last_semester, school=False):
    if not isinstance(row, dict) or row.keys() != _KEYS or not all(_text(row[k]) for k in _TEXT):
        raise ValueError(f"{location}: expected a complete degree module with nonempty text")
    key = row["id"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key):
        raise ValueError(f"{location}: invalid module ID {key}")
    minimum = 0 if school else 2
    if type(row["semester"]) is not int or not minimum <= row["semester"] <= last_semester:
        raise ValueError(f"{key}: semester must be an integer from {minimum} to {last_semester}")
    _validate_source(key, row["source"])
    parents = row["requires"]
    if (not isinstance(parents, list) or (not parents and not (school and row["semester"] == 0)) or not all(map(_text, parents))
            or len(parents) != len(set(parents))):
        raise ValueError(f"{key}: requires must list distinct prerequisites")
    yield from _cards(row["cards"], f"module:{key}", 4)


def _validate_source(key, url):
    source = urlsplit(url)
    if (source.scheme != "https" or source.netloc != "en.wikipedia.org"
            or not re.fullmatch(r"/wiki/[^/].*", source.path) or re.search(r"\s", url)):
        raise ValueError(f"{key}: source must be a Wikipedia article URL")


def _cards(cards, prefix, minimum):
    if not isinstance(cards, list) or len(cards) < minimum:
        count = "four" if minimum == 4 else "two"
        raise ValueError(f"{prefix}: provide at least {count} recall cards")
    for i, pair in enumerate(cards, 1):
        card_id = f"{prefix}:{i}"
        if not isinstance(pair, list) or len(pair) not in (2, 3) or len(pair) == 3 and not two(pair[2]) or not all(map(_text, pair[:2])):
            raise ValueError(f"{card_id}: expected a question and answer, then perhaps two wrong answers")
        yield {"id": card_id, "kind": "theorem", "front": pair[0], "back": pair[1], **({"wrong": pair[2]} if len(pair) == 3 else {})}


def two(wrong):
    """Whether a card has two wrong answers."""
    return isinstance(wrong, list) and len(wrong) == 2 and all(map(_text, wrong))


def validate_review(uid, review):
    if (not isinstance(review, dict) or set(review) != {"task", "solution", "answers"}
            or not _text(review["task"]) or not _text(review["solution"])
            or not isinstance(review["answers"], list) or not review["answers"]
            or not all(_text(a) and len(a) <= 120 and "$" not in a for a in review["answers"])
            or any(LINK.search(v)
                   for v in [review["task"], review["solution"], *review["answers"]])):
        raise ValueError(f"{uid}: expected review task, short answers and solution")


@lru_cache(1_000_000)
def prompt_shape(text):
    # Number-only variants can look independent to an exact duplicate check.
    return tuple(re.findall(r"[^\W\d_]+|#|[+−*/=]", re.sub(r"\d+(?:[.,]\d+)?", "#", text.casefold())))


def validate_tutorial(uid, unit):
    """Distinguish a lesson, guided example and independent attempts."""
    example = unit["tutorial"]
    if (not isinstance(example, dict) or set(example) - {"primer"} != {"insight", "prompt", "steps", "check"}
            or not isinstance(example["steps"], list) or not 2 <= len(example["steps"]) <= 5):
        raise ValueError(f"{uid}: expected insight, problem, two to five steps and a check")
    chunks = [example[key] for key in ("insight", "prompt", "check")]
    if "primer" in example:
        chunks.append(example["primer"])
    for pair in example["steps"]:
        if not isinstance(pair, list) or len(pair) != 2:
            raise ValueError(f"{uid}: give an action and a reason for each worked step")
        chunks.extend(pair)
    previous = {unit["lesson"], unit["task"], unit["solution"]}
    if "review" in unit:
        previous.update([unit["review"]["task"], unit["review"]["solution"]])
    seen = {tuple(prompt_shape(text)) for text in previous}
    unique = set()
    for text in chunks:
        if not _text(text) or LINK.search(text):
            raise ValueError(f"{uid}: expected a nonempty tutorial passage without links")
        shape = tuple(prompt_shape(text))
        # Repeated operations inside a single trace can legitimately change only
        # a number. The learner's own practice must pose a different problem.
        exact = " ".join(text.casefold().split())
        if not shape or shape in seen or exact in unique:
            raise ValueError(f"{uid}: tutorial repeats material or only changes the numbers: {text}")
        unique.add(exact)


def course_cards(key, course):
    """Validate a taught sequence. The existing module remains its closing case."""
    if (not isinstance(course, dict) or course.keys() - {"sections"} != {"title", "outcome", "units"}
            or not _text(course["title"]) or not _text(course["outcome"])
            or not isinstance(course["units"], list) or len(course["units"]) < 4):
        raise ValueError(f"{key}: expected a title, outcome and at least four units")
    ids = set()
    for i, unit in enumerate(course["units"], 1):
        yield from validate_unit(key, unit, i)
        if unit["id"] in ids:
            raise ValueError(f"{key}: invalid or duplicate unit ID {unit['id']}")
        ids.add(unit["id"])
    if "sections" in course:
        validate_sections(key, course)
    if any(LINK.search(text) for text in (course["title"], course["outcome"])):
        raise ValueError(f"{key}: links belong in the source field only")


def validate_sections(key, course):
    """Named groups for a long course. Each starts at a lesson, the first one at the first lesson."""
    order = [unit["id"] for unit in course["units"]]
    rows = course["sections"]
    if (not isinstance(rows, list) or not rows or any(not isinstance(r, dict) or set(r) != {"title", "from"}
            or not _text(r["title"]) or r["from"] not in order for r in rows)):
        raise ValueError(f"{key}: each section needs a title and its first lesson")
    starts = [order.index(r["from"]) for r in rows]
    if starts[0] or starts != sorted(set(starts)) or len({r["title"].casefold() for r in rows}) != len(rows):
        raise ValueError(f"{key}: sections must cover the course in order without repetition")


def validate_unit(key, unit, position=0):
    """Validate a single course unit, including draft units awaiting their siblings."""
    if (not isinstance(unit, dict) or unit.keys() - {"tutorial"} != _TEXT | {"cards", "answers"}
            or not all(_text(unit[k]) for k in _TEXT)):
        raise ValueError(f"{key}: invalid unit at position {position}")
    uid = unit["id"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", uid):
        raise ValueError(f"{key}: invalid or duplicate unit ID {uid}")
    prefix = f"unit:{key}:{uid}"
    _validate_source(prefix, unit["source"])
    answers = unit["answers"]
    if (not isinstance(answers, list) or not answers
            or not all(_text(a) and len(a) <= 120 and "$" not in a for a in answers)):
        raise ValueError(f"{prefix}: provide short plain-text answers")
    yield from _cards(unit["cards"], prefix, 2)
    visible = [*[unit[k] for k in _TEXT - {"source"}],
               *answers, *(text for front, back, *wrong in unit["cards"] for text in (front, back, *sum(wrong, [])))]
    if any(LINK.search(text) for text in visible):
        raise ValueError(f"{prefix}: links belong in the source field only")


def exam_tasks(course, tasks):
    """Two applications and one independently checkable four-part final."""
    key = course["id"]
    known = {unit["id"] for unit in course["units"]}
    if not isinstance(tasks, list) or len(tasks) < 3:
        raise ValueError(f"{key}: provide two transfer tasks and a final")
    seen = {unit["task"] for unit in course["units"]}
    for index, task in enumerate(tasks):
        last = index == len(tasks) - 1
        expected = {"title", "task", "targets", "parts" if last else "checks"}
        if (not isinstance(task, dict) or set(task) != expected or not _text(task["title"])
                or not _text(task["task"]) or task["task"] in seen or not isinstance(task["targets"], list)
                or not task["targets"] or not all(_text(t) and t in known for t in task["targets"])):
            raise ValueError(f"{key}: invalid or repeated exam task {index + 1}")
        seen.add(task["task"])
        text = [task["title"], task["task"]]
        if last:
            if not isinstance(task["parts"], list) or len(task["parts"]) != 4:
                raise ValueError(f"{key}: expected four final parts")
            for part in task["parts"]:
                if (not isinstance(part, dict) or set(part) != {"prompt", "solution"}
                        or not all(map(_text, part.values())) or part["prompt"] in seen):
                    raise ValueError(f"{key}: invalid or repeated final part")
                seen.add(part["prompt"])
                text.extend(part.values())
        else:
            if (not isinstance(task["checks"], list) or len(task["checks"]) < 2
                    or not all(map(_text, task["checks"]))):
                raise ValueError(f"{key}: each application needs at least two checks")
            text.extend(task["checks"])
        if any(LINK.search(value) for value in text):
            raise ValueError(f"{key}: links do not belong in exam material")
        yield {**task, "checks": task.get("checks", [])}


def compile_programs(programs, read, *, track_ids, course_ids, module_ids, lessons, cards, bachelor=None, exams=None, problems=None, divided=None):
    """Keep author order, resolving prerequisites by semester within each field. `divided` holds the lessons in small steps."""
    if not isinstance(programs, dict):
        raise ValueError("programs must map track IDs to banks")
    if bachelor is None:
        bachelor = {}
    if not isinstance(bachelor, dict) or not bachelor.keys() <= programs.keys():
        raise ValueError("bachelor must map programme fields to course banks")
    if problems is not None and not isinstance(problems, dict):
        raise ValueError("reviewProblems must be indexed by course:unit")
    reviews, divided = dict(problems or {}), dict(divided or {})
    seen = {}
    exam_bank = {}
    for file in exams or []:
        bank = read(file)
        if not isinstance(bank, dict) or exam_bank.keys() & bank.keys():
            raise ValueError("Invalid or duplicate programme exam")
        exam_bank.update(bank)
    reserved = set(course_ids).union(module_ids, (row["id"] for row in lessons))
    result = []
    recall = []
    for field, filename in programs.items():
        if field not in track_ids or not _text(filename) or not filename.endswith(".json"):
            raise ValueError(f"{field}: expected a known track and a JSON bank")
        rows = read(filename)
        if not isinstance(rows, list) or not rows:
            raise ValueError(f"{field}: expected a nonempty array of degree modules")
        courses = {}
        if field in bachelor:
            courses = read(bachelor[field])
            if not isinstance(courses, dict):
                raise ValueError(f"{field}: expected a course bank indexed by module ID")
        school = field == "field-school"
        last_semester = 12 if school or field == "field-med" else 10
        semesters = {}
        for i, row in enumerate(rows, 1):
            recall.extend(_validated_cards(row, f"{field} module {i}", last_semester, school))
            key = row["id"]
            if key in reserved:
                raise ValueError(f"{field}: duplicate module ID {key}")
            reserved.add(key)
            semesters[key] = row["semester"]
            item = {**row, "fieldId": field}
            if key in courses:
                course = courses[key]
                recall.extend(course_cards(key, course))
                small, taught = divided.pop(key, {}), []
                steps.check(key, {unit["id"]: unit for unit in course["units"]}, small)
                for unit in course["units"]:
                    location = f'{key}/{unit["id"]}'
                    for part in ("lesson", "task", "solution"):
                        text = " ".join(unit[part].casefold().split())
                        if (part, text) in seen:
                            raise ValueError(f"{location}: repeated {part} from {seen[part, text]}")
                        seen[part, text] = location
                    uid = f'{key}:{unit["id"]}'
                    if uid in reviews:
                        review = reviews.pop(uid)
                        validate_review(uid, review)
                        for part in ("task", "solution"):
                            text = " ".join(review[part].casefold().split())
                            if (part, text) in seen:
                                raise ValueError(f"{uid}: repeated review {part}")
                            seen[part, text] = uid
                        unit = {**unit, "review": review}
                    if "tutorial" in unit:
                        validate_tutorial(uid, unit)
                        for part in ("insight", "prompt", "check"):
                            text = " ".join(unit["tutorial"][part].casefold().split())
                            if (part, text) in seen:
                                raise ValueError(f"{uid}: repeated tutorial {part} from {seen[part, text]}")
                            seen[part, text] = uid
                    if unit["id"] in small:
                        unit = {**unit, **steps.outline(small[unit["id"]])}
                    taught.append(unit)
                item.update(course, units=taught, caseTitle=row["title"])
                if key in exam_bank:
                    item["challenges"] = list(exam_tasks(item, exam_bank.pop(key)))
            result.append(item)
        if school and set(semesters.values()) != set(range(13)):
            raise ValueError("School sequence must include kindergarten through grade 12")
        if field in bachelor and courses.keys() != semesters.keys():
            raise ValueError(f"{field}: cover every module in every term and use known IDs")
        for row in rows:
            for parent in row["requires"]:
                if parent not in course_ids and (
                    parent not in semesters or semesters[parent] >= row["semester"]
                ):
                    raise ValueError(f"{row['id']}: {parent} must be a base course or earlier module in {field}")

    if reviews:
        raise ValueError(f"Unknown review keys: {sorted(reviews)}")
    if exam_bank:
        raise ValueError(f"Unknown exam courses: {sorted(exam_bank)}")
    if divided:
        raise ValueError(f"Small lessons for unknown courses: {sorted(divided)}")
    # Compare against existing cues, leaving legacy lesson quality checks to the CLI.
    module_cards = {card["id"] for card in recall}
    for flag in recall_flags(lessons, [*cards, *recall]):
        if flag["card"] in module_cards:
            raise ValueError(f"{flag['card']}: {flag['check']}")
    return result
