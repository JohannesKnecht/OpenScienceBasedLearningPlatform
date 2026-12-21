"""Protect beginner entry points and the prerequisite paths into each field."""
import argparse
import json
from pathlib import Path

from .curriculum import compile_file
from .graph import prerequisite_closure
from .path_terms import path_blocks


def check_entry_paths(catalog, policy):
    """Check exact roots and strict ancestry in the same graph as the term audit.

    A required skill can arrive through any prerequisite, including a different
    course. Neither earlier file position nor membership in a study plan counts.
    """
    if not isinstance(policy, dict) or set(policy) != {"roots", "requires"}:
        raise ValueError("Expected an entry policy with roots and requires")
    roots, requires = policy["roots"], policy["requires"]
    if not isinstance(roots, dict) or not roots or not isinstance(requires, dict) or not requires:
        raise ValueError("Entry policy needs nonempty roots and requires mappings")

    graph, _ = path_blocks(catalog)
    ancestors = prerequisite_closure(graph)
    actual = {node for node, parents in graph.items() if not parents}
    errors = []
    if unexpected := actual - roots.keys():
        errors.append(f"Unexpected independent starts: {sorted(unexpected)}")
    if obsolete := roots.keys() - actual:
        errors.append(f"Obsolete independent starts: {sorted(obsolete)}")
    for node, reason in roots.items():
        if not isinstance(reason, str) or not reason.strip():
            errors.append(f"{node} needs a reason why a beginner may start here")

    for target, needed in requires.items():
        if target not in graph:
            errors.append(f"Unknown entry path target: {target}")
        elif (not isinstance(needed, list) or not needed
              or not all(isinstance(node, str) and node for node in needed)
              or len(set(needed)) != len(needed)):
            errors.append(f"{target} needs a nonempty list of distinct prerequisite IDs")
        elif missing := set(needed) - ancestors[target]:
            errors.append(f"{target} is missing required ancestors: {sorted(missing)}")

    # Count actual units or module finals in a field, never an unrelated lesson
    # sharing a prefix with the field ID.
    fields, covered = set(), set()
    for module in catalog.get("degreeModules", []):
        field, base = module["fieldId"], module["id"]
        fields.add(field)
        if base in requires or any(base + ":" + unit["id"] in requires for unit in module.get("units", [])):
            covered.add(field)
    if unchecked := fields - covered:
        errors.append(f"Missing entry path checks in fields: {sorted(unchecked)}")

    if errors:
        raise ValueError("\n".join(errors))
    return dict(roots=len(roots), targets=len(requires),
                checks=sum(map(len, requires.values())), fields=len(fields))


def _unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate entry policy key: {key}")
        result[key] = value
    return result


def check_starting_points(catalog, content):
    policy = json.loads((content / "starting-points.json").read_text(encoding="utf-8"),
                        object_pairs_hook=_unique_keys)
    return check_entry_paths(catalog, policy)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    args = parser.parse_args()
    try:
        catalog = compile_file(args.workspace, learner=True)
        report = check_starting_points(catalog, args.workspace.parent)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(report))


if __name__ == "__main__":
    main()
