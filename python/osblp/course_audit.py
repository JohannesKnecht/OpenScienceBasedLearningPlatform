"""Inspect every course and generate a review queue. Never estimate degree equivalence."""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import json

from . import depth, lesson_checks, practice_checks, recall_checks
from .audit import digest
from .curriculum import compile_file
from . import course_inventory as inventory
from .path_terms import stored_records

# A missing component is observable. A possible teaching defect needs a reader.
STRUCTURE = {
    "missingAnchor": ("introduction", "Mark and verify the first explanation of the new idea."),
    "missingTutorial": ("example", "Explain the decision, demonstrate two to five justified moves and check the result."),
    "missingVariant": ("review", "Test the same skill later with a new decision and the example closed."),
    "outsideTransfer": ("transfer", "Design a new use of this skill and check which move actually needs it."),
}


def analyse(doc, policy, records=None):
    courses = depth.inspect(doc, policy, records)
    return report(courses, {
        "lesson": lesson_checks.inspect(doc, policy),
        "practice": practice_checks.inspect(doc),
        "recall": recall_checks.inspect(doc, policy),
    })


def report(courses, inspections):
    """Keep distinct questions separate. A count of cards cannot offset a missing review."""
    by_course = {row["id"]: row for row in courses}
    if not courses or len(by_course) != len(courses):
        raise ValueError("Check course identities")
    queue = defaultdict(list)

    def add(category, issue):
        course = issue["course"]
        if course not in by_course or not all(isinstance(issue.get(k), str) and issue[k].strip()
                                              for k in ("node", "rule", "evidence", "repair")):
            raise ValueError(f"Unknown or incomplete finding {issue}")
        fingerprint = digest([category, course, issue["node"], issue["rule"], issue["evidence"]])
        queue[course].append({**issue, "category": category, "id": fingerprint})

    for course, row in by_course.items():
        for key, (name, repair) in STRUCTURE.items():
            for lesson in row[key]:
                node = lesson if row["field"] == "shared courses" else f"{course}:{lesson}"
                add("structure", {"course": course, "node": node, "rule": name,
                                  "evidence": key, "repair": repair})
    for category, issues in inspections.items():
        for item in issues:
            add(category, item)

    # Every course, including courses without current alerts, is present.
    inventory = []
    fields = defaultdict(list)
    for course, row in by_course.items():
        issues = sorted(queue[course], key=lambda x: (x["node"], x["rule"], x["id"]))
        counts = Counter(i["category"] for i in issues)
        evidence = {k: row[k] for k in ("field", "id", "title", "lessons", "cards", "guidedLessons",
                                          "reviewVariants", "targetedLessons", "transferTasks", "lessonIds")}
        ready = set(row["lessonIds"]).difference(*(row[key] for key in STRUCTURE))
        record = {**evidence, "withAllComponents": sorted(ready), "flags": dict(counts), "inspect": issues}
        fields[row["field"]].append(record)
        inventory.append(record)
    return {
        "format": "course-audit-1",
        "scope": "A structural inventory and review suggestions. A clean row does not establish accuracy, sufficient scope or student mastery.",
        "totals": totals(inventory),
        "fields": {name: totals(rows) for name, rows in sorted(fields.items())},
        "courses": inventory,
    }


def totals(rows):
    return {
        **inventory.summary(rows),
        "shortest": min(r["lessons"] for r in rows),
        "most": max(r["lessons"] for r in rows),
        "completeRows": sum(len(r["withAllComponents"]) for r in rows),
        "flags": dict(Counter(f["category"] for r in rows for f in r["inspect"])),
    }


def compare(before, after):
    """Retain local regressions even if many other rows improved."""
    if before.get("format") != "course-audit-1" or before["format"] != after["format"]:
        raise ValueError("Use matching audit formats")
    previous, current = ({r["id"]: r for r in report["courses"]} for report in (before, after))
    removed = sorted(previous.keys() - current.keys())
    lost, added, resolved = [], [], []
    for key, course in current.items():
        prior = previous.get(key, {})
        for unit in sorted(set(prior.get("lessonIds", [])) - set(course["lessonIds"])):
            lost.append([key, unit])
        old = {item["id"] for item in prior.get("inspect", [])}
        new = {item["id"] for item in course["inspect"]}
        added.extend(sorted(new - old))
        # Deleting an entire lesson earns no credit for resolving its alerts.
        if set(prior.get("lessonIds", [])) <= set(course["lessonIds"]):
            resolved.extend(sorted(old - new))
    return {"removedCourses": removed, "removedLessons": lost,
            "newFlags": added, "clearedFlags": resolved, "inspect": bool(removed or lost or added)}


def markdown(data, detail=False):
    yield "# Teaching coverage"
    yield ""
    stats = data["totals"]
    yield (f"**{stats['underFloor']} of {stats['courses']} courses have fewer than {inventory.FLOOR} lessons.** "
           f"Those courses need at least {stats['lessonsToFloor']:,} additional lessons in total. "
           f"{stats['belowEvidenceFloor']} courses have fewer than {inventory.FLOOR} lessons with all four teaching components.")
    yield ""
    yield "The minimum sets a first milestone. A broad course needs its own independent list of learning goals and unfamiliar problems."
    yield ""
    yield data["scope"]
    yield ""
    yield "| Lessons in a course | Under 10 | 10–24 | 25–49 | 50–99 | 100–149 | 150–199 | 200+ |"
    yield "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    yield "| Courses | " + " | ".join(map(str, stats["sizeBands"])) + " |"
    yield ""
    yield "A lesson counts in the last column when it has a recorded introduction, a guided example, a separate review and an explicit application target. The target still requires a reader to verify the reasoning."
    yield ""
    yield "| Area | Courses | Under 10 | Lessons needed to reach 10 | Lessons | Median | Range | With all four components |"
    yield "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    for field, counts in [*data["fields"].items(), ("All", data["totals"])]:
        yield (f"| {field.removeprefix('field-')} | {counts['courses']} | "
               f"{counts['underFloor']} | {counts['lessonsToFloor']} | {counts['lessons']} | "
               f"{counts['medianLessons']:g} | {counts['shortest']}–{counts['most']} | {counts['completeRows']} |")
    if not detail:
        return
    yield ""
    yield "The final three columns count review suggestions. Inspect the specific evidence and proposed repair in the JSON report. A compact course may omit topics entirely. Compare its independent learning goals before assessing readiness."
    yield ""
    yield "| Course | Lessons | Guided | Separate review | Applied | Cards | Lesson flags | Exercise flags | Recall flags |"
    yield "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    for c in sorted(data["courses"], key=lambda x: (x["field"], x["id"])):
        flags = c["flags"]
        title = c["title"].replace("|", "&#124;")
        yield (f"| {title} | {c['lessons']} | {c['guidedLessons']} | {c['reviewVariants']} | "
               f"{c['targetedLessons']} | {c['cards']} | {flags.get('lesson', 0)} | "
               f"{flags.get('practice', 0)} | {flags.get('recall', 0)} |")


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("workspace", type=Path)
    cli.add_argument("--out", type=Path)
    cli.add_argument("--before", type=Path)
    cli.add_argument("--markdown", action="store_true")
    cli.add_argument("--details", action="store_true")
    cli.add_argument("--no-regression", action="store_true")
    args = cli.parse_args(argv)
    if args.no_regression and not args.before:
        cli.error("--no-regression requires --before")
    manifest = json.loads(args.workspace.read_text(encoding="utf-8"))
    policy = json.loads((args.workspace.parent / manifest["terminology"]).read_text(encoding="utf-8"))
    result = analyse(compile_file(args.workspace, learner=True), policy, stored_records(args.workspace))
    if args.before:
        result["comparison"] = compare(json.loads(args.before.read_text(encoding="utf-8")), result)
    if args.out or not args.markdown:
        data = json.dumps(result, indent=2, ensure_ascii=False)
        if args.out:
            args.out.write_text(data + "\n", encoding="utf-8")
        else:
            print(data)
    if args.markdown:
        print("\n".join(markdown(result, args.details)))
    if args.no_regression and result["comparison"]["inspect"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
