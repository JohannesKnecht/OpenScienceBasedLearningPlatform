"""Audit a whole workspace against authored transfer tasks. Offline by default."""
import argparse
import json
from pathlib import Path
import re

from .course_review import _load_under, lesson_items, load_courses
from .course_studio import audit_loaded, prompt_shape
from .course_terms import term_reporter
from .graph import prerequisite_closure
from .language import load_nlp


def challenge_path(targets, ancestors):
    """Include just the dependencies of the terminal skills, across courses."""
    return set(targets).union(*(ancestors[key] for key in targets))


def recall_flags(rows, cards):
    """Check the same cues and answers shown by the browser, including previews."""
    seen = {}

    def check(key, front, back, *, translation=False):
        if not front:
            yield {"card": key, "check": "missing recall question"}
            return
        text = re.sub(r"`[^`]*`", "code", front.strip())
        if not translation and (text.count("?") != 1 or not text.endswith("?")
                                or re.search(r"\band (?:what|which|why|how|when|where)\b", text, re.I)):
            yield {"card": key, "check": "ask one question"}
        if len(front.split()) > 24:
            yield {"card": key, "check": "shorten or split the question"}
        # Ignore syntax inside code spans and decimal points.
        answer = re.sub(r"`[^`]*`", "code", back.strip())
        if len(back.split()) > 18 or re.search(
            r"[.!?]\s+\S|;\s+|\n|\b(for example|for instance|such as|e\.g\.)", answer, re.I
        ):
            yield {"card": key, "check": "keep one answer and move examples into the lesson"}
        cue = " ".join(front.casefold().replace("`", "").split())
        if cue in seen:
            yield {"card": key, "check": "repeated recall question", "similarTo": seen[cue]}
        seen[cue] = key

    for row in rows:
        for definition in row["definitions"]:
            key = f'definition:{row["id"]}:{definition["term"]}'
            yield from check(key, definition.get("question"),
                             definition.get("answer", definition["meaning"]))
    for card in cards:
        yield from check(card["id"], card["front"], card["back"],
                         translation=card["kind"] == "translation")


def teaching_flags(rows):
    """Flag omitted retrieval and repeated prose or exercises across lessons."""
    def words(text):
        return re.findall(r"\w+", text.casefold())

    seen = {}
    for row in rows:
        key = row["id"]
        if not row["example"].get("trace"):
            yield {"lesson": key, "check": "no guided prediction in worked example"}
        if "application" not in row:
            yield {"lesson": key, "check": "missing written application"}
        # Match a complete objective repeated as the opening of a teaching paragraph.
        objective = words(row["objective"])
        for i, line in enumerate(row["explanation"], 1):
            if len(objective) >= 6 and words(line)[:len(objective)] == objective:
                yield {"lesson": key, "field": f"explanation:{i}", "check": "restates objective"}
        for role, item in {"example": row["example"], **lesson_items(row)}.items():
            shape = tuple(prompt_shape(item["prompt"]))
            if "#" not in shape or len(shape) < 8:
                continue
            location = f"{key}/{role}"
            if shape in seen:
                yield {"item": location, "similarTo": seen[shape], "check": "numeric variant"}
            else:
                seen[shape] = location


def audit_workspace(path, *, nlp=None):
    """Run after compilation. A path through a challenge is not proof of mastery."""
    path = Path(path).resolve()
    root = path.parent
    manifest = _load_under(root, path.name)
    courses = load_courses(path)
    plans = _load_under(root, manifest["challenges"]) if manifest.get("challenges") else {}
    rows = {r["id"]: r for bank in courses.values() for r in bank}
    graph = {uid: row["prerequisites"] for uid, row in rows.items()}
    ancestors = prerequisite_closure(graph)
    result = {"courses": {}, "flags": list(teaching_flags(rows.values()))}
    flags = result["flags"]
    cards = _load_under(root, manifest["flashcards"]) if manifest.get("flashcards") else []
    if isinstance(cards, dict):
        cards = cards["cards"]
    flags.extend(recall_flags(rows.values(), cards))
    result["cards"] = len(cards) + sum(len(row["definitions"]) for row in rows.values())
    impact = {key: {"dependsOn": parents, "neededBy": [], "tasks": []}
              for key, parents in graph.items()}
    for key, parents in graph.items():
        for parent in parents:
            impact[parent]["neededBy"].append(key)
    result["impact"] = impact
    for cid, bank in courses.items():
        spec = plans.get(cid, {})
        own = {row["id"] for row in bank}
        reached = set()
        summaries = []
        concepts = _load_under(root, spec["glossary"]) if spec.get("glossary") else []
        if not concepts:
            flags.append({"course": cid, "check": "missing concept glossary"})
        else:
            report = audit_loaded(courses, cid, concepts, nlp)
            for item in report["candidates"] + report["reviewFlags"]:
                flags.append({"course": cid, **item})
            scan = term_reporter(concepts, nlp=nlp)
        for task in spec.get("challenges", []):
            path_ids = challenge_path(task["targets"], ancestors)
            reached.update(path_ids)
            summaries.append({"title": task["title"], "targets": list(task["targets"]),
                              "pathSize": len(path_ids), "outsideCourse": sorted(path_ids - own)})
            for uid in path_ids:
                impact[uid]["tasks"].append(f"{cid}/{task['title']}")
            if concepts:
                known = {c["id"] for c in concepts if c.get("introducedBy") == "entry"
                         or c.get("introducedBy") in path_ids}
                # A word introduced elsewhere in the catalog is unavailable unless
                # its lesson is on the path needed for this specific challenge.
                fields = {"task": task["task"]}
                for i, check in enumerate(task.get("checks", []), 1):
                    fields[f"check:{i}"] = check
                for i, part in enumerate(task.get("parts", []), 1):
                    for key in ("prompt", "solution"):
                        fields[f"part:{i}.{key}"] = part[key]
                for field, text in fields.items():
                    for match in scan(text, known)["candidates"]:
                        flags.append({"course": cid, "challenge": task["title"],
                                      "field": field, **match})
        if own - reached:
            flags.append({"course": cid, "check": "no path to a transfer task",
                          "lessons": sorted(own - reached)})
        result["courses"][cid] = {
            "lessons": len(bank), "onTaskPaths": len(own & reached),
            "edges": sum(len(row["prerequisites"]) for row in bank),
            "predictions": sum(len(row["example"].get("trace", [])) for row in bank),
            "written": sum("application" in row for row in bank),
            "questions": sum(len(lesson_items(row)) for row in bank),
            "challenges": summaries,
        }
    return result


def markdown(report):
    yield "## Course quality checks"
    yield ""
    yield "| Course | Skills on task paths | Direct edges | Guided steps | Written tasks | Challenges |"
    yield "| --- | ---: | ---: | ---: | ---: | ---: |"
    for cid, c in report["courses"].items():
        yield (f"| {cid} | {c['onTaskPaths']}/{c['lessons']} | {c['edges']} | "
               f"{c['predictions']} | {c['written']} | {len(c['challenges'])} |")
    yield ""
    yield f"Recall cards checked: {report['cards']}."
    yield f"Items to inspect: {len(report['flags'])}. Coverage checks cannot establish subject correctness."
    for flag in report["flags"]:
        yield "- `" + json.dumps(flag, ensure_ascii=False).replace("`", "'") + "`"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    parser.add_argument("--strict", action="store_true", help="Exit 1 for unresolved review flags")
    parser.add_argument("--spacy", choices=("en", "de"), help="Also check inflected forms locally")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--markdown", action="store_true", help="Print a concise summary for CI")
    mode.add_argument("--impact", metavar="LESSON", help="Show immediate links and affected transfer tasks")
    args = parser.parse_args()
    try:
        report = audit_workspace(args.workspace, nlp=load_nlp(args.spacy) if args.spacy else None)
        if args.markdown:
            print("\n".join(markdown(report)))
        elif args.impact:
            if args.impact not in report["impact"]:
                raise ValueError(f"Unknown lesson: {args.impact}")
            print(json.dumps(report["impact"][args.impact], indent=2, ensure_ascii=False))
        else:
            print(json.dumps(report, indent=2, ensure_ascii=False))
    except (ValueError, KeyError, TypeError, OSError, ImportError) as exc:
        parser.exit(1, f"Course quality check failed: {exc}\n")
    if args.strict and report["flags"]:
        parser.exit(1, f"Review {len(report['flags'])} course quality flags.\n")


if __name__ == "__main__":
    main()
