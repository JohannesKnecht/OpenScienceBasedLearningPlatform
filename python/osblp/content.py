"""Structural quality gates for declarative teaching and flashcard banks.

No network reads, model calls, content imports or claims of semantic approval.
"""

from __future__ import annotations

import argparse
from collections.abc import Mapping
from dataclasses import dataclass
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit

from .graph import prerequisite_closure, redundant_prerequisites


_ID = re.compile(r"[a-z0-9]+(?:[-_.:][a-z0-9]+)*\Z")
_LANG = re.compile(r"[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*\Z")
_KINDS = frozenset({"definition", "theorem", "translation"})


@dataclass(frozen=True)
class Issue:
    code: str
    location: str
    message: str

    def __str__(self):
        return f"{self.location} [{self.code}]: {self.message}"


class ValidationError(ValueError):
    """All detected issues; callers can consume .issues without parsing text."""

    def __init__(self, issues):
        self.issues = tuple(issues)
        super().__init__("\n".join(map(str, self.issues)))


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _canonical_text(value):
    # Preserve case and internal whitespace: Python examples can depend on both.
    lines = unicodedata.normalize("NFC", value).splitlines()
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    return "\n".join(line.rstrip() for line in lines)


def _valid_source(value):
    if not isinstance(value, Mapping) or not _text(value.get("label")):
        return False
    url = value.get("url")
    if not _text(url) or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in url):
        return False
    try:
        split = urlsplit(url)
        # Merely validate the address shape, not truth, origin or reachability.
        return (split.scheme == "https" and bool(split.hostname)
                and split.username is None and split.password is None)
    except ValueError:
        return False


class _Check:
    def __init__(self, external=()):
        self.issues = []
        self.dependencies = dict.fromkeys(external, ())
        self.questions = {}
        self.prompt_texts = {}
        self.example_texts = {}

    def add(self, code, location, message):
        self.issues.append(Issue(code, location, message))

    def text(self, row, field, location):
        if not _text(row.get(field)):
            self.add("text", f"{location}.{field}", "Expected nonempty text.")

    def texts(self, row, field, location, minimum):
        values = row.get(field)
        if not isinstance(values, list) or len(values) < minimum or not all(map(_text, values)):
            self.add("text-list", f"{location}.{field}",
                     f"Expected at least {minimum} nonempty text entries.")

    def source(self, row, location):
        if not _valid_source(row.get("source")):
            self.add("source", f"{location}.source", "Expected a label and a valid HTTPS URL.")

    def record_node(self, row, location):
        key = row.get("id")
        valid_key = isinstance(key, str) and bool(_ID.fullmatch(key))
        if not valid_key:
            self.add("id", f"{location}.id", "Expected a stable lowercase identifier.")
        deps = row.get("prerequisites")
        if not isinstance(deps, list) or any(
            not isinstance(dep, str) or not _ID.fullmatch(dep) for dep in deps
        ):
            self.add("prerequisites", f"{location}.prerequisites",
                     "Expected a list of stable identifiers, possibly empty.")
            deps = []
        if len(set(deps)) != len(deps):
            self.add("duplicate-prerequisite", f"{location}.prerequisites",
                     "A direct prerequisite may appear only once.")
            deps = list(dict.fromkeys(deps))
        if not valid_key:
            return
        if key in self.dependencies:
            self.add("duplicate-id", f"{location}.id", f"Identifier {key!r} is already in use.")
        else:
            self.dependencies[key] = deps

    def question(self, row, location, *, require_id):
        if not isinstance(row, Mapping):
            self.add("question", location, "Expected a question object.")
            return
        self.text(row, "prompt", location)
        self.text(row, "explanation", location)
        key = row.get("id")
        if key is not None or require_id:
            if not isinstance(key, str) or not _ID.fullmatch(key):
                self.add("question-id", f"{location}.id", "Expected a stable lowercase identifier.")
            elif key in self.questions:
                self.add("duplicate-question-id", f"{location}.id",
                         f"Identifier {key!r} is already used by {self.questions[key]}.")
            else:
                self.questions[key] = location
        if _text(row.get("prompt")):
            prompt = _canonical_text(row["prompt"])
            if prompt in self.prompt_texts:
                self.add("duplicate-prompt", f"{location}.prompt",
                         f"Prompt already appears in {self.prompt_texts[prompt]}.")
            else:
                self.prompt_texts[prompt] = location
            if prompt in self.example_texts:
                self.add("worked-example-reuse", f"{location}.prompt",
                         f"Prompt already appears in {self.example_texts[prompt]}.")
        choices = row.get("choices")
        if not isinstance(choices, list) or len(choices) < 2 or not all(map(_text, choices)):
            self.add("choices", f"{location}.choices",
                     "Expected at least two nonempty alternatives, correct answer first.")
        elif len(set(map(_canonical_text, choices))) != len(choices):
            self.add("duplicate-choice", f"{location}.choices", "Alternatives must be distinct.")
        if "correct" in row or "answer" in row or "correct_index" in row:
            self.add("answer-key", location, "The first choice is the answer; omit a second key.")

    def finish(self):
        missing = False
        for key, direct in self.dependencies.items():
            for dependency in direct:
                if dependency not in self.dependencies:
                    missing = True
                    self.add("unknown-prerequisite", key, f"Unknown prerequisite {dependency!r}.")
        if not missing:
            try:
                closure = prerequisite_closure(self.dependencies)
            except ValueError as exc:
                self.add("cycle", "prerequisites", str(exc))
            else:
                for key, direct in redundant_prerequisites(
                    self.dependencies, ancestors=closure
                ).items():
                    self.add("redundant-prerequisite", key,
                             "Remove direct edges already implied: " + ", ".join(direct))
        if self.issues:
            raise ValidationError(self.issues)


def _entries(rows, check, field):
    if not isinstance(rows, (list, tuple)) or not rows:
        check.add("bank", field, "Expected a nonempty array.")
        return ()
    return enumerate(rows)


def validate_course(rows, *, minimum_practice=3, require_question_ids=False, divided=()):
    """Validate a combined array of lesson records; return None if it passes.

    Include all participating courses in one call so cross-course dependencies
    are checked. Choice order is authored with the correct option first. In
    consumers, shuffle or rotate choices only after validation. ``divided``
    holds the lessons whose explanation stands in small steps of their own.
    They keep one sentence in ``lesson``.
    """
    if type(minimum_practice) is not int or minimum_practice < 1:
        raise ValueError("minimum_practice must be a positive integer.")
    check = _Check()
    for i, row in _entries(rows, check, "lessons"):
        location = f"lessons[{i}]"
        if not isinstance(row, Mapping):
            check.add("lesson", location, "Expected a lesson object.")
            continue
        key = row.get("id")
        if isinstance(key, str) and _ID.fullmatch(key):
            location = f"lessons[{i}] ({key})"
        check.record_node(row, location)
        small = key in divided
        for field in ("title", "objective", "lesson" if small else "introduction"):
            check.text(row, field, location)
        check.source(row, location)
        if "project" in row and not _valid_source(row["project"]):
            check.add("source", f"{location}.project", "Expected a label and a valid HTTPS URL.")
        if "shortTitle" in row:
            short_title = row["shortTitle"]
            if not _text(short_title) or len(short_title.strip()) > 24 or "\n" in short_title:
                check.add("graph-label", f"{location}.shortTitle", "Use a short, single-line graph label (at most 24 characters).")
        minutes = row.get("estimatedMinutes", 5)
        if type(minutes) is not int or minutes < 1:
            check.add("duration", f"{location}.estimatedMinutes", "Expected a positive whole number.")
        if not small:
            check.texts(row, "explanation", location, 1)
        definitions = row.get("definitions")
        if not isinstance(definitions, list):
            check.add("definitions", f"{location}.definitions",
                      "Declare definitions, using an empty list if no new term is needed.")
        else:
            terms = set()
            for index, definition in enumerate(definitions):
                where = f"{location}.definitions[{index}]"
                if not isinstance(definition, Mapping):
                    check.add("definition", where, "Expected a term and its meaning.")
                    continue
                check.text(definition, "term", where)
                check.text(definition, "meaning", where)
                if "question" in definition or "answer" in definition:
                    check.text(definition, "question", where)
                if "answer" in definition:
                    check.text(definition, "answer", where)
                wrong_answers(check, definition, where)
                if _text(definition.get("term")):
                    term = _canonical_text(definition["term"]).strip().casefold()
                    if term in terms:
                        check.add("duplicate-definition", where, "Term is already introduced here.")
                    terms.add(term)
        example = row.get("example")
        if small:
            for field in {"introduction", "explanation", "example"} & row.keys():
                check.add("divided", f"{location}.{field}", "This lesson has small steps instead.")
        elif not isinstance(example, Mapping):
            check.add("example", f"{location}.example", "Expected a worked example.")
        else:
            check.text(example, "prompt", f"{location}.example")
            check.texts(example, "steps", f"{location}.example", 2)
            if _text(example.get("prompt")):
                prompt = _canonical_text(example["prompt"])
                if prompt in check.prompt_texts:
                    check.add("worked-example-reuse", f"{location}.example.prompt",
                              f"Prompt already appears in {check.prompt_texts[prompt]}.")
                check.example_texts[prompt] = f"{location}.example"
        practice = row.get("practice")
        if not isinstance(practice, list) or len(practice) < minimum_practice:
            check.add("practice-bank", f"{location}.practice",
                      f"Expected at least {minimum_practice} initial practice questions.")
        if isinstance(practice, list):
            for index, question in enumerate(practice):
                check.question(question, f"{location}.practice[{index}]",
                               require_id=require_question_ids)
        for field in ("review", "diagnostic"):
            check.question(row.get(field), f"{location}.{field}", require_id=require_question_ids)
    check.finish()


def wrong_answers(check, card, location):
    """With two wrong answers the app checks a card itself."""
    wrong = card.get("wrong")
    if "wrong" in card and not (isinstance(wrong, list) and len(wrong) == 2 and all(map(_text, wrong))):
        check.add("wrong-answers", f"{location}.wrong", "Expected two wrong answers.")


def validate_flashcards(bank, *, prerequisite_ids=()):
    """Validate a schemaVersion 1.0 bank or raw flashcard rows.

    prerequisite_ids admits lesson/skill IDs as terminal nodes. Card IDs must
    not collide with them. A translation may declare both language tags or
    neither, but never only one or two equivalent tags.
    """
    if isinstance(prerequisite_ids, str):
        raise ValueError("prerequisite_ids must be an iterable of identifiers, not a string.")
    prerequisite_ids = tuple(prerequisite_ids)
    if any(not isinstance(key, str) or not _ID.fullmatch(key) for key in prerequisite_ids):
        raise ValueError("prerequisite_ids must contain stable lowercase identifiers.")
    check = _Check(prerequisite_ids)
    if isinstance(bank, Mapping):
        if bank.get("schemaVersion") != "1.0":
            check.add("schema", "schemaVersion", "Expected version 1.0.")
        bank = bank.get("cards")
    for i, row in _entries(bank, check, "cards"):
        location = f"cards[{i}]"
        if not isinstance(row, Mapping):
            check.add("card", location, "Expected a card object.")
            continue
        check.record_node(row, location)
        kind = row.get("kind")
        if not isinstance(kind, str) or kind not in _KINDS:
            check.add("card-kind", f"{location}.kind",
                      "Expected definition, theorem or translation.")
        check.text(row, "front", location)
        check.text(row, "back", location)
        wrong_answers(check, row, location)
        check.source(row, location)
        if kind == "translation":
            source, target = row.get("sourceLanguage"), row.get("targetLanguage")
            if "sourceLanguage" in row or "targetLanguage" in row:
                if (not isinstance(source, str) or not _LANG.fullmatch(source)
                        or not isinstance(target, str) or not _LANG.fullmatch(target)
                        or source.casefold() == target.casefold()):
                    check.add("translation-languages", location,
                              "Use distinct valid sourceLanguage and targetLanguage tags.")
        elif "sourceLanguage" in row or "targetLanguage" in row:
            check.add("translation-languages", location, "Language pairs are for translation cards.")
        if _text(row.get("front")):
            front = _canonical_text(row["front"])
            languages = ()
            if kind == "translation":
                # A word may have different meanings in two source languages.
                languages = tuple(str(row.get(field, "")).casefold()
                                  for field in ("sourceLanguage", "targetLanguage"))
            key = (front, languages)
            if key in check.prompt_texts:
                check.add("duplicate-front", f"{location}.front",
                          f"Card front already appears in {check.prompt_texts[key]}.")
            else:
                check.prompt_texts[key] = location
    check.finish()


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}.")
        result[key] = value
    return result


def _load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=_unique_pairs)


def _course_rows(paths):
    rows = []
    for path in paths:
        bank = _load(path)
        if not isinstance(bank, list) or not bank:
            raise ValueError(f"{path}: expected a nonempty lesson array.")
        rows.extend(bank)
    return rows


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    course = modes.add_parser("course")
    course.add_argument("paths", nargs="+")
    course.add_argument("--minimum-practice", type=int, default=3)
    course.add_argument("--require-question-ids", action="store_true")
    cards = modes.add_parser("flashcards")
    cards.add_argument("path")
    cards.add_argument("--course", action="append", default=[],
                       help="Authored lesson array supplying existing learning IDs; repeat if needed.")
    cards.add_argument("--prerequisite-id", action="append", default=[],
                       help="Admit an external lesson or skill identifier; repeat if needed.")
    args = parser.parse_args(argv)
    try:
        if args.mode == "course":
            rows = _course_rows(args.paths)
            validate_course(rows, minimum_practice=args.minimum_practice,
                            require_question_ids=args.require_question_ids)
            print(f"Structural checks passed for {len(rows)} lessons.")
        else:
            external = args.prerequisite_id
            if args.course:
                rows = _course_rows(args.course)
                validate_course(rows)
                external.extend(row["id"] for row in rows)
            validate_flashcards(_load(args.path), prerequisite_ids=external)
            print("Flashcard structural checks passed.")
    except (ValueError, OSError) as exc:
        print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
