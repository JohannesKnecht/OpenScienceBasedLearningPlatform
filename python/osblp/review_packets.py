"""Split blind degree exercises for parallel review or verify the completed JSON files."""
import argparse
import json
from pathlib import Path

from .course_studio import challenge, fingerprint, verify
from .curriculum import compile_file


def select_courses(catalog, course_ids, field):
    modules = {m["id"]: m for m in catalog.get("degreeModules", [])}
    if field is not None:
        course_ids = [key for key, module in modules.items() if module["fieldId"] == field]
        if not course_ids:
            raise ValueError(f"No degree courses in field {field}")
    if len(set(course_ids)) != len(course_ids):
        raise ValueError("Select each course only once")
    selected = {}
    for key in course_ids:
        if key not in modules:
            raise ValueError(f"Unknown degree course: {key}")
        if not modules[key].get("units"):
            raise ValueError(f"{key} has no typed exercises")
        selected[key] = modules[key]["units"]
    return selected


def issue(courses, directory, size):
    if size < 1:
        raise ValueError("Packet size must be positive")
    directory.mkdir(parents=True, exist_ok=False)
    report = {}
    for key, rows in courses.items():
        packet = challenge(rows)
        items = packet.pop("items")
        starts = range(0, len(items), size)
        for number, start in enumerate(starts, 1):
            part = {"course": key, **packet, "items": items[start:start + size]}
            with (directory / f"{key}-{number:03d}.json").open("x", encoding="utf-8") as file:
                json.dump(part, file, ensure_ascii=False, indent=2)
                file.write("\n")
        report[key] = {"packets": len(starts), "items": len(items)}
    return report


def verify_directory(courses, directory):
    """Check every part before letting the studio verify each entire course."""
    merged = {key: {"revision": fingerprint(rows), "items": []} for key, rows in courses.items()}
    for path in sorted(directory.iterdir()):
        if path.suffix != ".json":
            continue
        packet = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(packet, dict) or packet.get("course") not in merged:
            raise ValueError(f"{path.name}: missing or unexpected course")
        course = merged[packet["course"]]
        if packet.get("revision") != course["revision"]:
            raise ValueError(f"{path.name}: stale packet. Reissue after any bank change.")
        items = packet.get("items")
        if not isinstance(items, list) or not items or not all(isinstance(i, dict) for i in items):
            raise ValueError(f"{path.name}: expected a nonempty list of items")
        course["items"].extend(items)
    report = {}
    for key, rows in courses.items():
        try:
            report[key] = verify(rows, merged[key])
        except ValueError as exc:
            raise ValueError(f"{key}: {exc}") from exc
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    scope = parser.add_mutually_exclusive_group(required=True)
    scope.add_argument("--course", action="append", help="Degree course ID (repeatable)")
    scope.add_argument("--field", help="Include every degree course with this field ID")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--out", type=Path, metavar="DIR", help="Create a new packet directory")
    mode.add_argument("--verify", type=Path, metavar="DIR", help="Check all completed JSON packets")
    parser.add_argument("--size", type=int, help="Maximum prompts per output file (default 15)")
    args = parser.parse_args(argv)
    if args.verify and args.size is not None:
        parser.error("--size applies only to --out")
    try:
        catalog = compile_file(args.workspace, learner=True)
        courses = select_courses(catalog, args.course, args.field)
        if args.out:
            report = issue(courses, args.out, 15 if args.size is None else args.size)
        else:
            report = verify_directory(courses, args.verify)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(1, f"Review packets: {exc}\n")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
