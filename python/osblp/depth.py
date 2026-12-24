"""Measure teaching and independent practice in each study path. Never estimate degree equivalence."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
from statistics import median

from .programs import prompt_shape
from .intro_depth import inspect_intro
from .curriculum import compile_file
from .path_terms import audit_paths, stored_records


def inspect(catalog, policy, records=None):
    """Report gaps by stable lesson ID so authors can check the actual reasoning."""
    verified = audit_paths(catalog, policy, records=records, require_coverage=True)
    if verified["errors"]:
        raise ValueError("Resolve the term audit before interpreting coverage")
    terms = defaultdict(set)
    for spec in policy["concepts"]:
        terms[spec["introducedBy"]].add(spec["term"])

    courses = []
    for course in catalog.get("degreeModules", []):
        key = course["id"]
        lessons = course.get("units", [])
        exercises = course.get("challenges", [])
        targets = {target for item in exercises for target in item["targets"]}
        independent = set()
        anchored = set()
        numbered = set()
        for unit in lessons:
            uid = unit["id"]
            if terms[f"{key}:{uid}"]:
                anchored.add(uid)
            if variant := unit.get("review"):
                if prompt_shape(variant["task"]) == prompt_shape(unit["task"]):
                    numbered.add(uid)
                else:
                    independent.add(uid)
        ids = [u["id"] for u in lessons]
        courses.append({
            "field": course["fieldId"], "id": key, "title": course["title"],
            "outcome": course.get("outcome"), "requires": course["requires"],
            "lessonIds": ids, "lessons": len(ids), "cards": len(course["cards"]) + sum(len(u["cards"]) for u in lessons),
            "guidedLessons": sum("tutorial" in u for u in lessons),
            "missingTutorial": [u["id"] for u in lessons if "tutorial" not in u],
            "anchoredLessons": len(anchored), "reviewVariants": len(independent),
            "transferTasks": len(exercises), "targetedLessons": len(targets),
            "missingAnchor": [i for i in ids if i not in anchored],
            "missingVariant": [i for i in ids if i not in independent],
            "sameQuestionShape": sorted(numbered),
            "outsideTransfer": [i for i in ids if i not in targets],
        })
    return courses + inspect_intro(catalog, policy)


def summary(courses):
    fields = defaultdict(list)
    for row in courses:
        fields[row["field"]].append(row)
    for field, modules in fields.items():
        total = sum(row["lessons"] for row in modules)
        yield {
            "field": field, "modules": len(modules), "lessons": total,
            "medianLessons": median(row["lessons"] for row in modules),
            **{name: sum(row[name] for row in modules) for name in
               ("cards", "anchoredLessons", "guidedLessons", "reviewVariants", "targetedLessons", "transferTasks")},
        }


def markdown(rows):
    yield "## Course depth by field"
    yield ""
    yield "Counts describe the available material. They cannot establish competence or degree equivalence."
    yield "The last four columns count lessons with a local term introduction, a guided example with reasons, a separate review question, or an explicit transfer target."
    yield ""
    yield "| Field | Modules | Lessons | Median lessons | Cards | Introductions | Guided examples | Review variants | Transfer targets |"
    yield "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    for row in summary(rows):
        yield ("| {field} | {modules} | {lessons} | {medianLessons:g} | {cards} | {anchoredLessons} | "
               "{guidedLessons} | {reviewVariants} | {targetedLessons} |").format(**row)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--course", help="Inspect a single study module")
    parser.add_argument("--markdown", action="store_true")
    parser.add_argument("--compare", type=Path, help="Previous full JSON report from this tool")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    policy = json.loads((args.manifest.parent / manifest["terminology"]).read_text())
    rows = inspect(compile_file(args.manifest, learner=True), policy, stored_records(args.manifest))
    if args.course:
        rows = [r for r in rows if r["id"] == args.course]
        if not rows:
            parser.error("Unknown study module")
    report = {"fields": list(summary(rows)), "courses": rows}
    if args.compare:
        old = json.loads(args.compare.read_text())
        previous = {row["id"]: row for row in old["courses"]
                    if not args.course or row["id"] == args.course}
        report["changes"] = {
            row["id"]: {k: row[k] - previous[row["id"]].get(k, 0) for k in
                        ("lessons", "cards", "anchoredLessons", "guidedLessons", "reviewVariants", "targetedLessons")}
            for row in rows if row["id"] in previous and row != previous[row["id"]]}
        report["new"] = sorted({row["id"] for row in rows} - previous.keys())
        report["removed"] = sorted(previous.keys() - {row["id"] for row in rows})
    if args.markdown:
        print("\n".join(markdown(rows)))
    else:
        print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
