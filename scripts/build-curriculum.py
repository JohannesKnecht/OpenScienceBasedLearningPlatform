"""Build the bundled public courses using the shared OSBLP compiler."""

import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/src/content/curriculum.json"
sys.path.insert(0, str(ROOT / "python"))
from osblp.curriculum import compile_file, encode_curriculum  # noqa: E402
from osblp.entry_paths import check_starting_points  # noqa: E402
from osblp.path_terms import audit_paths, stored_records  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    path = ROOT / "content/workspace.json"
    manifest = json.loads(path.read_text())
    if set(manifest["bachelor"]) != set(manifest["programs"]):
        parser.error("Provide lessons for every field")
    catalog = compile_file(path, learner=True)
    try:
        check_starting_points(catalog, path.parent)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    # Everything added after the compact catalog must have an explanation,
    # worked reasoning and a check. Retire each legacy entry as it is expanded.
    compact = json.loads((path.parent / "compact-lessons.json").read_text())
    actual = {m["id"]: sorted(u["id"] for u in m["units"] if "tutorial" not in u)
              for m in catalog["degreeModules"] if any("tutorial" not in u for u in m["units"])}
    expected = {key: sorted(ids) for key, ids in compact.items()}
    if expected != actual:
        changed = sorted(key for key in expected.keys() | actual.keys() if expected.get(key) != actual.get(key))
        parser.error(f"Add guided examples for new units or retire expanded compact lessons in {changed}")
    policy = json.loads((path.parent / manifest["terminology"]).read_text())
    report = audit_paths(catalog, policy, records=stored_records(path), require_coverage=True)
    if report["errors"]:
        for row in report["errors"][:15]:
            print(row["node"], row["field"], row["reason"], row["term"], row["context"])
        parser.error("Resolve prerequisite errors before building")
    data = encode_curriculum(catalog)
    if args.check:
        if not OUT.is_file() or OUT.read_bytes() != data:
            parser.exit(1, "Curriculum is stale. Run npm run content:generate in frontend/.\n")
    else:
        OUT.write_bytes(data)


if __name__ == "__main__":
    main()
