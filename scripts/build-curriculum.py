"""Build the bundled public courses using the shared OSBLP compiler."""

import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/src/content/curriculum.json"
sys.path.insert(0, str(ROOT / "python"))
from osblp.curriculum import compile_file, encode_curriculum  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = encode_curriculum(compile_file(ROOT / "content/workspace.json", learner=True))
    if args.check:
        if not OUT.is_file() or OUT.read_bytes() != data:
            parser.exit(1, "Curriculum is stale. Run npm run content:generate in frontend/.\n")
    else:
        OUT.write_bytes(data)


if __name__ == "__main__":
    main()
