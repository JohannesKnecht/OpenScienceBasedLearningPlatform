"""Count opportunities to practise in the installed English banks and their storage cost."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("checkout", type=Path, nargs="?", default=Path(__file__).resolve().parents[3],
                    help="A checkout of the measured revision containing both courses")
banks = parser.parse_args().checkout / "content/steps"
for course in ("school-math", "computer-science"):
    path = banks / f"{course}.json"
    if not path.exists():
        print(course, "has no small-lesson bank in this checkout")
        continue
    raw = path.read_bytes()
    topics = json.loads(raw)
    lessons = [lesson for topic in topics.values() for lesson in [*topic["steps"], topic]]
    screens = Counter(len(lesson["screens"]) for lesson in lessons)
    print(course)
    print("Topics", len(topics), "additional lessons", len(lessons) - len(topics))
    print("Total screens", sum(length * count for length, count in screens.items()), "distribution", dict(sorted(screens.items())))
    print("Review problems", sum(len(lesson["reviews"]) for lesson in lessons))
    print("Cards on additional lessons", sum(len(lesson.get("cards", [])) for lesson in lessons))
    print("Bytes", len(raw), "gzip -9", len(gzip.compress(raw, 9, mtime=0)))
