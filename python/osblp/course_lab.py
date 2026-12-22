"""Prioritize missing evidence against the same independent learning goals across revisions."""
import argparse
from collections import Counter
import json
from pathlib import Path

from .audit import digest


def evaluate(goal, report):
    """Each outcome counts once. More unrelated material cannot improve the result."""
    if set(goal) != {"course", "audience", "outcomes"} or not goal["outcomes"] or not goal["audience"].strip():
        raise ValueError("Provide course, audience and a nonempty list of outcomes")
    row = next((r for r in report["courses"] if r["id"] == goal["course"]), None)
    if row is None:
        raise ValueError("Course missing from depth report")
    present = set(row["lessonIds"])
    distinct = set()
    evidence = {}
    details = {}
    tasks = {}
    used = set()
    for outcome in goal["outcomes"]:
        if set(outcome) != {"id", "decision", "lessons"} or not outcome["decision"].strip():
            raise ValueError("Each outcome needs an ID, a decision and lesson IDs")
        key = outcome["id"]
        lessons = outcome["lessons"]
        if (not key or key in evidence or not isinstance(lessons, list) or not lessons
                or len(set(lessons)) != len(lessons) or not all(isinstance(s, str) and s for s in lessons)
                or frozenset(lessons) in distinct):
            raise ValueError("Each outcome needs a unique ID and a distinct nonempty set of lesson IDs")
        distinct.add(frozenset(lessons))
        used.update(lessons)
        available = set(lessons) & present
        gaps = {
            "teach": sorted(set(lessons) - present),
            "introduce": sorted(available.intersection(row["missingAnchor"])),
            # Reports predating guided practice provide no evidence for this criterion.
            "explain": sorted(available.intersection(row.get("missingTutorial", present))),
            "vary": sorted(available.intersection(row["missingVariant"])),
        }
        targets = sorted(available.difference(row["outsideTransfer"]))
        # Test separate claims. A missing lesson can never count as
        # reviewed or explained. A transfer link is a reason to inspect the task.
        evidence[key] = {
            "taught": not gaps["teach"],
            "introduced": not gaps["teach"] and not gaps["introduce"],
            "explained": not gaps["teach"] and not gaps["explain"],
            "varied": not gaps["teach"] and not gaps["vary"],
            "transfer": bool(targets),
        }
        details[key] = {"taught": sorted(available),
                        "introduced": sorted(available - set(gaps["introduce"])),
                        "explained": sorted(available - set(gaps["explain"])),
                        "varied": sorted(available - set(gaps["vary"])), "transfer": targets}
        for kind, ids in gaps.items():
            for lesson in ids:
                tasks.setdefault((kind, lesson), []).append(key)
        if not targets:
            tasks[("apply", key)] = [key]
    priorities = {"teach": 0, "introduce": 1, "explain": 2, "vary": 3, "apply": 4}
    next_steps = [{"action": kind, "target": name, "outcomes": affected}
                  for (kind, name), affected in sorted(tasks.items(),
                     key=lambda item: (priorities[item[0][0]], -len(item[1]), item[0][1]))]
    counts = Counter(k for checks in evidence.values() for k, ok in checks.items() if ok)
    return {
        "course": goal["course"], "goalRevision": digest(goal), "outcomes": len(evidence),
        "counts": {k: counts[k] for k in ("taught", "introduced", "explained", "varied", "transfer")},
        "evidence": evidence, "lessons": details, "nextSteps": next_steps,
        "outsideGoal": sorted(present - used),
    }


def compare(before, after):
    if before["goalRevision"] != after["goalRevision"]:
        raise ValueError("Different goal revisions. Re-evaluate both drafts against the same goal.")
    changes = {"gained": [], "lost": [], "gainedLessons": [], "lostLessons": []}
    for key, checks in before["evidence"].items():
        for label, initial in checks.items():
            current = after["evidence"][key][label]
            previous_ids = set(before["lessons"][key][label])
            current_ids = set(after["lessons"][key][label])
            for lost in sorted(previous_ids - current_ids):
                changes["lostLessons"].append([key, label, lost])
            for gained in sorted(current_ids - previous_ids):
                changes["gainedLessons"].append([key, label, gained])
            if initial != current:
                changes["gained" if current else "lost"].append([key, label])
    # Never trade a regression in one goal for a better aggregate elsewhere.
    changes["result"] = ("regression" if changes["lost"] or changes["lostLessons"] else
                         "improved" if changes["gained"] or changes["gainedLessons"] else "unchanged")
    return changes


def check_directory(folder, report):
    """Load the catalog once while checking every independent course contract."""
    results = {}
    for file in sorted(folder.glob("*.json")):
        goal = json.loads(file.read_text(encoding="utf-8"))
        key = goal["course"]
        if key in results:
            raise ValueError(f"{file.name}: duplicate goal specification for {key}")
        results[key] = evaluate(goal, report)
    if not results:
        raise ValueError("The goal directory is empty")
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("goal", type=Path)
    parser.add_argument("report", type=Path, help="Full JSON report from osblp.depth")
    parser.add_argument("--before", type=Path, help="Earlier depth report, evaluated with the same goal")
    parser.add_argument("--strict", action="store_true", help="Require all five checks for every outcome")
    args = parser.parse_args()
    if args.goal.is_dir():
        if args.before:
            parser.error("Choose one goal file when comparing two revisions")
        results = check_directory(args.goal, json.loads(args.report.read_text(encoding="utf-8")))
        gaps = {key: value["nextSteps"] for key, value in results.items() if value["nextSteps"]}
        print(json.dumps({"courses": len(results), "outcomes": sum(v["outcomes"] for v in results.values()),
                          "nextSteps": gaps}, indent=2))
        if args.strict and gaps:
            raise SystemExit(1)
        return
    goal = json.loads(args.goal.read_text())
    result = evaluate(goal, json.loads(args.report.read_text()))
    if args.before:
        before = evaluate(goal, json.loads(args.before.read_text()))
        result["previousCounts"] = before["counts"]
        result["comparison"] = compare(before, result)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if (args.strict and result["nextSteps"]) or result.get("comparison", {}).get("result") == "regression":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
