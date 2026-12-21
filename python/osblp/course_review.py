"""Check an authored course review against the current OSBLP lesson banks.

This offline command checks completeness and staleness of review records, not
whether the reviewer is correct, independent, or a subject-matter expert.
"""
import argparse
from decimal import Decimal
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from .curriculum import compile_workspace


def _load_under(root, name):
    path = (root / name).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Bank paths must stay inside the manifest directory")
    return json.loads(path.read_text(encoding="utf-8"))


def load_courses(manifest_path, course_id=None):
    """Load one validated snapshot including cross-course prerequisites and written tasks."""
    path = Path(manifest_path).resolve()
    root = path.parent
    banks = {}

    def read(name):
        if name not in banks:
            banks[name] = _load_under(root, name)
        return banks[name]

    manifest = read(path.name)
    compile_workspace(manifest, read)
    applications = read(manifest["applications"]) if manifest.get("applications") else {}
    courses = {}
    for course in manifest["courses"]:
        rows = []
        for module in course["modules"]:
            for lesson in read(module["file"]):
                row = dict(lesson)
                # Only the manifest's application bank supplies a written review.
                row.pop("application", None)
                if row["id"] in applications:
                    task = applications[row["id"]]
                    row["application"] = {key: task[key] for key in ("prompt", "acceptedAnswers", "explanation")}
                rows.append(row)
        courses[course["id"]] = rows
    if course_id is not None and course_id not in courses:
        raise ValueError(f"Unknown course: {course_id}")
    return courses


def lesson_items(row):
    items = {f"practice:{i}": item for i, item in enumerate(row["practice"], start=1)}
    items.update(review=row["review"], diagnostic=row["diagnostic"])
    if "application" in row:
        items["application"] = row["application"]
    return items


def agrees(question, answer):
    """Keep exact choice text, and allow the learner's short-answer formats."""
    if "choices" in question:
        return answer == question["choices"][0]
    if not isinstance(answer, str) or not answer.strip():
        return False
    value = re.sub("^−", "-", answer.strip().lower())
    for expected in question["acceptedAnswers"]:
        if value == expected.strip().lower():
            return True
        # A leading zero in an authored code (e.g. 037) is meaningful.
        if (re.fullmatch(r"-?(0|[1-9][0-9]*)(\.[0-9]+)?", expected)
                and re.fullmatch(r"[+-]?[0-9]+([.,][0-9]+)?", value)
                and Decimal(expected) == Decimal(value.replace(",", "."))):
            return True
    return False


def review_course(manifest_path, course_id, review):
    """Raise on stale or incomplete edge, source, answer and practical-work review."""
    courses = load_courses(manifest_path, course_id)
    rows = {lesson["id"]: lesson for lesson in courses[course_id]}
    if not isinstance(review, dict) or review.get("course") != course_id:
        raise ValueError("Review must name the course it covers")
    entries = review.get("lessons", {})
    if not isinstance(entries, dict) or set(entries) != set(rows):
        raise ValueError("Review must cover exactly the current course lesson IDs")

    def require_text(value, location):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{location}: expected a nonempty reviewer note")

    for lesson_id, row in rows.items():
        entry = entries[lesson_id]
        if not isinstance(entry, dict):
            raise ValueError(f"{lesson_id}: expected a lesson review")
        source = entry.get("source", {})
        if not isinstance(source, dict) or source.get("url") != row["source"]["url"]:
            raise ValueError(f"{lesson_id}: source URL changed or not reviewed")
        host = urlsplit(source["url"]).hostname.casefold().rstrip(".")
        if host == "wikipedia.org" or host.endswith(".wikipedia.org"):
            raise ValueError(f"{lesson_id}: verify against a direct reference, not Wikipedia")
        require_text(source.get("checked"), f"{lesson_id}.source.checked")
        questions = lesson_items(row)
        check = entry.get("items", {})
        if not isinstance(check, dict) or set(check) != set(questions):
            raise ValueError(f"{lesson_id}: review all current practice, review, diagnostic and application items")
        witnesses = {"example": row["example"]["prompt"],
                     **{key: item["prompt"] for key, item in questions.items()}}
        for name, question in questions.items():
            item = check[name]
            if not isinstance(item, dict) or item.get("prompt") != question["prompt"]:
                raise ValueError(f"{lesson_id}.{name}: prompt changed or not reviewed")
            key = "acceptedAnswers" if name == "application" else "choices"
            if item.get(key) != question[key] or item.get("explanation") != question["explanation"]:
                raise ValueError(f"{lesson_id}.{name}: {key} or feedback changed. Recheck the question.")
            if not agrees(question, item.get("solvedAnswer")):
                raise ValueError(f"{lesson_id}.{name}: independently solved answer disagrees")
            require_text(item.get("reason"), f"{lesson_id}.{name}.reason")
        edges = entry.get("prerequisites", {})
        if not isinstance(edges, dict) or set(edges) != set(row["prerequisites"]):
            raise ValueError(f"{lesson_id}: witness each current direct prerequisite")
        for prerequisite, evidence in edges.items():
            if not isinstance(evidence, dict):
                raise ValueError(f"{lesson_id} <- {prerequisite}: expected edge evidence")
            item = evidence.get("item")
            if (not isinstance(item, str) or item not in witnesses
                    or evidence.get("prompt") != witnesses[item]):
                raise ValueError(f"{lesson_id} <- {prerequisite}: stale or unknown task witness")
            require_text(evidence.get("reason"), f"{lesson_id} <- {prerequisite}.reason")
    practical = review.get("practical")
    if not isinstance(practical, dict):
        raise ValueError("Record a practical assignment and how its result was checked")
    for key in ("assignment", "verification"):
        require_text(practical.get(key), f"practical.{key}")
    skills = practical.get("skills")
    if (not isinstance(skills, list) or not skills or not all(isinstance(s, str) and s in rows for s in skills)
            or len(set(skills)) != len(skills)):
        raise ValueError("Practical assignment must name distinct course skills")
    return {"course": course_id, "reviewedLessons": len(rows),
            "reviewedEdges": sum(len(row["prerequisites"]) for row in rows.values()),
            "reviewedItems": sum(len(lesson_items(row)) for row in rows.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("course")
    parser.add_argument("review", type=Path)
    args = parser.parse_args()
    try:
        result = review_course(args.manifest, args.course, json.loads(args.review.read_text(encoding="utf-8")))
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(1, f"Course review failed: {exc}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
