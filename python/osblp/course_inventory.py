"""Protect published lesson IDs and teaching evidence, and measure short courses.

Counts are for triage. No count can certify the scope or correctness of a course.
"""
import argparse
from collections import Counter
import json
from math import isfinite
from pathlib import Path
from statistics import median

FLOOR = 10
COMPONENTS = ("introduction", "example", "review", "transfer")
BANDS = (10, 25, 50, 100, 150, 200)


def summary(rows):
    counts = [r["lessons"] for r in rows]
    if not counts:
        raise ValueError("Provide at least one course")
    bands = Counter(sum(n >= b for b in BANDS) for n in counts)
    return {
        "courses": len(counts),
        "lessons": sum(counts),
        "medianLessons": median(counts),
        "underFloor": bands[0],
        "lessonsToFloor": sum(max(0, FLOOR - n) for n in counts),
        "belowEvidenceFloor": sum(len(r["withAllComponents"]) < FLOOR for r in rows),
        "sizeBands": [bands[i] for i in range(len(BANDS) + 1)],
    }


def snapshot(audit):
    """Use actual local identities. Keep different defects on the same lesson separate."""
    if audit.get("format") != "course-audit-1" or not audit.get("courses"):
        raise ValueError("Expected a complete course audit")
    courses = {}
    for row in audit["courses"]:
        key, ids = row["id"], row["lessonIds"]
        if (not key or key in courses or not ids or not all(isinstance(s, str) and s for s in ids)
                or len(ids) != len(set(ids)) or len(ids) != row["lessons"]):
            raise ValueError(f"{key}: inconsistent identities or counts")
        known = set(ids)
        gaps = {}
        for defect in row["inspect"]:
            if defect["category"] != "structure":
                continue
            node, component = defect["node"], defect["rule"]
            if row["field"] != "shared courses":
                if not node.startswith(key + ":"):
                    raise ValueError(f"{key}: unexpected lesson owner")
                node = node[len(key) + 1:]
            if node not in known or component not in COMPONENTS:
                raise ValueError(f"{key}: unknown lesson or teaching component")
            gaps.setdefault(node, []).append(component)
        if sorted(known - gaps.keys()) != sorted(row["withAllComponents"]):
            raise ValueError(f"{key}: inconsistent evidence")
        courses[key] = {"ids": sorted(ids), "missing": {u: sorted(v) for u, v in sorted(gaps.items())}}
    return courses


def regressions(earlier, current):
    """Retire existing shortfalls without allowing another course to inherit one."""
    issues = [f"{key} removed" for key in sorted(earlier.keys() - current.keys())]
    for key, row in sorted(current.items()):
        prior = earlier.get(key, {"ids": [], "missing": {}})
        ids = set(row["ids"])
        if key not in earlier and len(ids) < FLOOR:
            lack = FLOOR - len(ids)
            issues.append(f"{key} needs {lack} more lesson{'s' if lack != 1 else ''} to reach {FLOOR}")
        for lesson in sorted(set(prior["ids"]) - ids):
            issues.append(f"{key} lost {lesson}")
        for lesson, gaps in sorted(row["missing"].items()):
            for gap in sorted(set(gaps) - set(prior["missing"].get(lesson, []))):
                issues.append(f"{key}/{lesson} lacks {gap}")
    return issues


def compare_sizes(audit, stats):
    """Accept aggregate statistics only. Outlines and individual records cannot enter here."""
    keys = {"sample", "minimum", "maximum", "mean", "quartiles"}
    if (not isinstance(stats, dict) or set(stats) != keys or type(stats["sample"]) is not int
            or stats["sample"] < 1 or not isinstance(stats["quartiles"], list)
            or len(stats["quartiles"]) != 3):
        raise ValueError("Supply the sample size, minimum, maximum, mean and three quartiles only")
    sequence = [stats["minimum"], *stats["quartiles"], stats["maximum"]]
    if (not all(type(n) in (float, int) and isfinite(n) and n >= 0 for n in [*sequence, stats["mean"]])
            or sequence != sorted(sequence) or not sequence[0] <= stats["mean"] <= sequence[-1]):
        raise ValueError("Check the range and order of the numeric summaries")
    snapshot(audit)
    rows = audit["courses"]
    a, _, b = stats["quartiles"]
    return {
        "reference": stats, "ours": summary(rows),
        "below": sum(r["lessons"] < a for r in rows),
        "within": sum(a <= r["lessons"] <= b for r in rows),
        "above": sum(b < r["lessons"] for r in rows),
        "interpretation": "These populations may count different units. Review the breadth of the decisions separately.",
    }


def encode(data):
    """A stable line per course keeps independent revisions easy to review."""
    return "{\n" + ",\n".join(
        "  " + json.dumps(key) + ": " + json.dumps(data[key], ensure_ascii=False)
        for key in sorted(data)) + "\n}\n"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("audit", type=Path, help="Full JSON report from osblp.course_audit")
    cli.add_argument("record", type=Path, help="Tracked inventory of lessons and outstanding gaps")
    cli.add_argument("--previous", type=Path, help="Previous revision of the inventory, for CI")
    cli.add_argument("--advance", action="store_true", help="Update the inventory only after a passing comparison")
    cli.add_argument("--reference", type=Path, help="Local numerical summary for optional size comparison")
    args = cli.parse_args(argv)
    audit = read(args.audit)
    result = snapshot(audit)
    checked = read(args.record) if args.record.exists() else {}
    previous = read(args.previous) if args.previous else checked
    issues = regressions(previous, result)
    if args.advance and args.previous:
        issues.extend(regressions(checked, result))
    if args.reference:
        print(json.dumps(compare_sizes(audit, read(args.reference)), indent=2))
    if issues:
        print("\n".join(issues))
        raise SystemExit(1)
    if args.advance:
        args.record.write_text(encode(result), encoding="utf-8")
    elif checked != result:
        print("Regenerate the reviewed course inventory with --advance")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
