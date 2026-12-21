"""Copy reviewed modules from this checkout to an offline consumer."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("feature", choices=["cards", "audit"])
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    target = args.destination / "osblp"
    if target.resolve() == root / "osblp":
        parser.error("Choose a separate consumer directory")
    modules = ["__init__"] + (["graph", "cards"] if args.feature == "cards"
                             else ["audit", "language", "vocabulary"])
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
    target.mkdir(parents=True, exist_ok=True)
    hashes = {}
    for module in modules:
        name = module + ".py"
        blob = subprocess.check_output(["git", "show", f"{commit}:python/osblp/{name}"], cwd=root)
        hashes[name] = hashlib.sha256(blob).hexdigest()
        (target / name).write_bytes(blob)
    lock = dict(source="JohannesKnecht/OpenScienceBasedLearningPlatform", commit=commit,
                feature=args.feature, sha256=hashes)
    (target / "upstream.json").write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
