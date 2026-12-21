"""Copy reviewed modules from this checkout to an offline consumer."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


SOURCE = "JohannesKnecht/OpenScienceBasedLearningPlatform"
FEATURES = {
    "cards": ["graph", "cards", "content"],
    "audit": ["audit", "language", "vocabulary", "graph", "content"],
    "all": ["audit", "language", "vocabulary", "graph", "content", "cards"],
}


def verify(target: Path):
    """Check local snapshot integrity, not GitHub account or signature provenance."""
    lock = json.loads((target / "upstream.json").read_text(encoding="utf-8"))
    import re
    if lock["source"] != SOURCE or not re.fullmatch(r"[a-f0-9]{40}", lock["commit"]):
        raise ValueError("Invalid upstream identity or pin")
    expected = {"__init__.py", *(f"{name}.py" for name in FEATURES[lock["feature"]])}
    if set(lock["sha256"]) != expected or {p.name for p in target.glob("*.py")} != expected:
        raise ValueError("Unexpected vendored module set")
    for filename, digest in lock["sha256"].items():
        if hashlib.sha256((target / filename).read_bytes()).hexdigest() != digest:
            raise ValueError(f"{filename} differs from reviewed bytes")
    return lock["commit"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("feature", nargs="?", choices=FEATURES)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    target = args.destination / "osblp"
    if args.verify:
        print(verify(target))
        return
    if not args.feature:
        parser.error("Choose cards, audit, or all")
    if target.resolve() == root / "osblp":
        parser.error("Choose a separate consumer directory")
    modules = ["__init__", *FEATURES[args.feature]]
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
    target.mkdir(parents=True, exist_ok=True)
    hashes = {}
    for module in modules:
        name = module + ".py"
        blob = subprocess.check_output(["git", "show", f"{commit}:python/osblp/{name}"], cwd=root)
        hashes[name] = hashlib.sha256(blob).hexdigest()
        (target / name).write_bytes(blob)
    lock = dict(source=SOURCE, commit=commit, feature=args.feature, sha256=hashes)
    (target / "upstream.json").write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
