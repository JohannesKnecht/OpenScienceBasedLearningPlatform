"""Review just the new first mentions after changing lessons or their prerequisite paths."""
import argparse
import json
from pathlib import Path

from .curriculum import compile_file
from .language import load_nlp
from .path_terms import audit_paths, review_queue


def reconcile(previous, queue, policy, current, decisions, *, resolve_open=False):
    """Preserve exact open occurrences, never add new debt and retire obsolete decisions."""
    if (previous.get("discovery") != "spaCy" or current.get("discovery") != "spaCy"
            or previous.get("errors") or review_queue(previous["candidates"]) != queue):
        raise ValueError("Use the last passing full NLP report matching this review queue")
    if not isinstance(decisions, dict) or any(not isinstance(reason, str) or not reason.strip()
                                               for reason in decisions.values()):
        raise ValueError("Provide a specific reason for each reviewed occurrence")
    existing = {item["id"]: item["reason"] for item in policy.get("decisions", [])}
    active = {item["id"] for item in current["candidates"] + current["errors"]}
    prior = {item["id"] for item in previous["candidates"]}
    open_items = [item for item in current["candidates"] if item["id"] in prior]
    new_items = [item for item in current["candidates"] if item["id"] not in prior
                 and item["id"] not in existing]
    eligible = new_items + open_items if resolve_open else new_items
    if decisions.keys() - {item["id"] for item in eligible}:
        raise ValueError("Stale or unrelated decision in the new review file")
    retained = {key: value for key, value in existing.items() if key in active}
    retained.update(decisions)
    return {
        "errors": [item for item in current["errors"] if item["id"] not in existing],
        "pending": [item for item in new_items if item["id"] not in decisions],
        "retired": sorted(existing.keys() - active),
        "decisions": [{"id": key, "reason": retained[key]} for key in sorted(retained)],
        "queue": review_queue([item for item in open_items if item["id"] not in decisions]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--parse-cache", type=Path, help="Reuse local extraction from path_terms")
    parser.add_argument("--before", type=Path, required=True, help="Previous full path_terms JSON report")
    parser.add_argument("--review", type=Path, required=True, help="New issue report outside the catalog")
    parser.add_argument("--decisions", type=Path, help="New occurrence IDs mapped to individual review reasons")
    parser.add_argument("--resolve-open", action="store_true",
                        help="Also accept individual reasons for still-current baseline mentions")
    parser.add_argument("--apply", action="store_true", help="Update policy and reduce the queue when complete")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    bank = args.manifest.parent / manifest["terminology"]
    debt = args.manifest.parent / "open-terms.json"
    if args.review.resolve() in {p.resolve() for p in (bank, debt, args.before, args.manifest, args.decisions) if p}:
        parser.error("Choose a separate output file for the review")
    policy = json.loads(bank.read_text())
    current = audit_paths(compile_file(args.manifest, learner=True), {"concepts": policy["concepts"]},
                          require_coverage=True, nlp=load_nlp("en"), parse_cache=args.parse_cache)
    result = reconcile(json.loads(args.before.read_text()), json.loads(debt.read_text()), policy,
                       current, json.loads(args.decisions.read_text()) if args.decisions else {},
                       resolve_open=args.resolve_open)
    output = {key: result[key] for key in ("errors", "pending", "retired")}
    args.review.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(output['errors'])} missing introductions, {len(output['pending'])} new mentions, "
          f"{len(output['retired'])} obsolete decisions.")
    if output["errors"] or output["pending"]:
        raise SystemExit(1)
    if args.apply:
        policy["decisions"] = result["decisions"]
        bank.write_text(json.dumps(policy, ensure_ascii=False, indent=2) + "\n")
        debt.write_text(json.dumps(result["queue"], ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
