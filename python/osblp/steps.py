"""The small lessons in front of each published lesson.

A published lesson asks for several new things at once. Its entry in content/steps/<course>.json holds a row of small lessons with
one new thing each and then the screens of the lesson itself, where the learner puts the new things together. A small lesson has the
key course:lesson/step, so everything that learners have solved, reviewed and saved keeps its key.
"""
import json
import re

from .audit import digest
from .questions import FIELDS, kind_of

ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
JOINT = {"can", "screens", "words", "teaches", "reviews"}  # What the last lesson of a row has besides its published texts.
SMALL = JOINT | {"id", "title", "lesson", "task", "solution", "cards"}  # Its problem also has a question of any kind.
FIXED = ("task", "answers", "solution")


def stamp(row, old=None):
    """A digest of all that a learner meets. It shows whether somebody changed a lesson after its last test."""
    seen = {k: v for k, v in row.items() if k not in ("checked", "steps", "old")}
    return digest([seen, {k: old[k] for k in ("lesson", *FIXED, "cards") if k in old} if old else None])[:10]


def misshapen(row, more=frozenset()):
    """What a small lesson lacks or has too much, as a text for the author."""
    lacking, extra = sorted((SMALL | more) - set(row)), sorted(set(row) - SMALL - FIELDS - more)
    return "; ".join(filter(None, [f"missing {', '.join(lacking)}" if lacking else "", f"unexpected {', '.join(extra)}" if extra else "",
                                   "" if lacking or kind_of(row) else "its task needs exactly one kind of question"]))


def taught(entry):
    """Each new word of a row with the sentence that explains it. The first explanation counts."""
    out = {}
    for row in [*entry["steps"], entry]:
        for word, sentence in row["teaches"].items():
            out.setdefault(word, sentence)
    return out


def encode(bank):
    """One line per small lesson keeps a later change easy to review."""
    text = lambda row: json.dumps(row, ensure_ascii=False)
    rows = []
    for key, entry in bank.items():
        steps = ",\n".join(f"    {text(row)}" for row in entry["steps"])
        rows.append(f'  {text(key)}: {{"steps": [\n{steps}\n  ], {text({k: v for k, v in entry.items() if k != "steps"})[1:]}')
    return "{\n" + ",\n".join(rows) + "\n}\n"


def outline(entry):
    """What the course page and the study plan need to know. The screens stay in a file of their own."""
    return {"can": entry["can"], "steps": [{k: row[k] for k in ("id", "title", "can")} for row in entry["steps"]], "teaches": taught(entry)}


def keys(lesson):
    """The key of a lesson and of the small lessons in front of it."""
    return [*(f"{lesson['id']}/{row['id']}" for row in lesson.get("steps", [])), lesson["id"]]


def check(course, rows, bank):
    """Stop at a row that the app could not show. The rules for good screens were applied before the row was installed."""
    ids = set(rows)
    for key, entry in bank.items():
        if key not in rows:
            raise ValueError(f"{course}: small lessons for the unknown lesson {key}")
        if set(entry) != JOINT | {"steps", "checked"}:
            raise ValueError(f"{course}:{key}: missing {sorted((JOINT | {'steps', 'checked'}) - set(entry))}, "
                             f"unexpected {sorted(set(entry) - JOINT - {'steps', 'checked'})}")
        for row in entry["steps"]:
            at = f"{course}:{key}/{row.get('id')}"
            if reason := misshapen(row, {"checked"}):
                raise ValueError(f"{at}: {reason}")
            if not ID.fullmatch(row["id"]) or row["id"] in ids:
                raise ValueError(f"{at}: invalid or repeated ID")
            ids.add(row["id"])
            if row["checked"] != stamp(row):
                raise ValueError(f"{at}: changed after its last test. Test it again")
        if entry["checked"] != stamp(entry, rows[key]):
            raise ValueError(f"{course}:{key}: its screens or its task changed after the last test. Test it again")
