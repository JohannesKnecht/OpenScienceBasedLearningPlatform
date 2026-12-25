"""Compile the public courses for the browser. The result is not part of the repository."""

import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/src/content/curriculum.json"
BANKS = ROOT / "content/workspace.json"
sys.path.insert(0, str(ROOT / "python"))
from osblp.curriculum import compile_file, encode_curriculum  # noqa: E402


def check(catalog):
    """Stop at the first fault that a learner would meet."""
    from osblp.entry_paths import check_starting_points
    from osblp.path_terms import audit_paths, stored_records
    manifest = json.loads(BANKS.read_text())
    if set(manifest["bachelor"]) != set(manifest["programs"]):
        raise ValueError("Provide lessons for every field")
    check_starting_points(catalog, BANKS.parent)
    # Everything added after the compact catalog must have an explanation,
    # worked reasoning and a check. Retire each legacy entry as it is expanded.
    compact = json.loads((BANKS.parent / "compact-lessons.json").read_text())
    actual = {m["id"]: sorted(u["id"] for u in m["units"] if "tutorial" not in u)
              for m in catalog["degreeModules"] if any("tutorial" not in u for u in m["units"])}
    expected = {key: sorted(ids) for key, ids in compact.items()}
    if expected != actual:
        changed = sorted(key for key in expected.keys() | actual.keys() if expected.get(key) != actual.get(key))
        raise ValueError(f"Add guided examples for new units or retire expanded compact lessons in {changed}")
    policy = json.loads((BANKS.parent / manifest["terminology"]).read_text())
    errors = audit_paths(catalog, policy, records=stored_records(BANKS), require_coverage=True)["errors"]
    if errors:
        rows = "\n".join(" ".join(str(row[k]) for k in ("node", "field", "reason", "term", "context")) for row in errors[:15])
        raise ValueError(f"Resolve prerequisite errors before building\n{rows}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the lessons and their prerequisites as well")
    args = parser.parse_args()
    catalog = compile_file(BANKS, learner=True)
    if args.check:
        try:
            check(catalog)
        except (OSError, ValueError) as error:
            parser.exit(1, f"{error}\n")
    data = encode_curriculum(catalog)
    if not OUT.is_file() or OUT.read_bytes() != data:
        OUT.write_bytes(data)


if __name__ == "__main__":
    main()
