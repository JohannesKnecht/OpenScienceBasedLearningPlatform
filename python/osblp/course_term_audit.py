"""Flag concept uses in a draft bank using its prerequisite graph and glossary."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

from .course_review import lesson_items, load_courses
from .course_terms import term_reporter
from .graph import prerequisite_closure
from .language import load_nlp


def audit_terms(manifest_path, course_id, concepts, *, nlp=None):
    """Report lexical candidates; does not decide which edges should exist."""
    return audit_course_terms(load_courses(manifest_path, course_id), course_id, concepts, nlp=nlp)


def audit_course_terms(courses, course_id, concepts, *, nlp=None):
    if not isinstance(concepts, list) or not concepts or not all(isinstance(c, dict) for c in concepts):
        raise ValueError("Provide a nonempty array of concept records")
    by_id = {row["id"]: row for rows in courses.values() for row in rows}
    ancestry = prerequisite_closure({uid: row["prerequisites"] for uid, row in by_id.items()})
    definitions = defaultdict(lambda: defaultdict(set))
    # Declaration is explicit: a concept points at the exact definition it
    # claims to introduce, not merely a title or a coincident word occurrence.
    for concept in concepts:
        origin = concept.get("introducedBy")
        if origin is None:
            continue  # discovered candidate not taught or assumed yet
        if origin == "entry":
            definitions["entry"][""].add(concept["id"])
            continue
        if not isinstance(origin, str) or origin not in by_id:
            raise ValueError(f"{concept.get('id')}: unknown introducing lesson {origin!r}")
        term = concept.get("definition", concept.get("label"))
        if term not in [definition["term"] for definition in by_id[origin]["definitions"]]:
            raise ValueError(f"{concept.get('id')}: missing declared definition in {origin}")
        definitions[origin][term].add(concept["id"])

    report = term_reporter(concepts, nlp=nlp)
    candidates = []
    fields_scanned = 0

    def scan(row, field, content, known):
        nonlocal fields_scanned
        fields_scanned += 1
        for match in report(content, known)["candidates"]:
            candidates.append({"lesson": row["id"], "field": field, **match})

    for row in courses[course_id]:
        uid = row["id"]
        known = set(definitions["entry"][""])
        for ancestor in ancestry[uid]:
            for terms in definitions[ancestor].values():
                known.update(terms)
        for i, definition in enumerate(row["definitions"]):
            local = definitions[uid][definition["term"]]
            scan(row, f"definitions:{i + 1}", definition["meaning"], known | local)
            for key in ("question", "answer"):
                if key in definition:
                    scan(row, f"definitions:{i + 1}.{key}", definition[key], known | local)
            known.update(local)
        example = row.get("example", {"steps": []})
        for field, text in (("introduction", row.get("introduction")), ("lesson", row.get("lesson"))):
            if text:
                scan(row, field, text, known)
        for i, line in enumerate(row.get("explanation", [])):
            scan(row, f"explanation:{i + 1}", line, known)
        if "prompt" in example:
            scan(row, "example", example["prompt"], known)
        for i, step in enumerate(example["steps"]):
            scan(row, f"example:step:{i + 1}", step, known)
        for i, frame in enumerate(example.get("trace", []), 1):
            for field in ("instruction", "label", "result", "alternative"):
                scan(row, f"example:trace:{i}.{field}", frame[field], known)
        for key, item in lesson_items(row).items():
            scan(row, f"{key}.prompt", item["prompt"], known)
            for i, choice in enumerate(item.get("choices", [])):
                scan(row, f"{key}.choice:{i + 1}", choice, known)
            for i, answer in enumerate(item.get("acceptedAnswers", [])):
                scan(row, f"{key}.answer:{i + 1}", answer, known)
            scan(row, f"{key}.explanation", item["explanation"], known)
    return {"course": course_id, "mode": "exact+lemma" if nlp is not None else "exact",
            "fieldsScanned": fields_scanned, "candidates": candidates}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("course")
    parser.add_argument("concepts", type=Path)
    parser.add_argument("--spacy", choices=("en", "de"))
    args = parser.parse_args()
    try:
        concepts = json.loads(args.concepts.read_text(encoding="utf-8"))
        report = audit_terms(args.manifest, args.course, concepts,
                             nlp=load_nlp(args.spacy) if args.spacy else None)
    except (ValueError, KeyError, TypeError, OSError, ImportError) as exc:
        parser.exit(1, f"Course terminology audit failed: {exc}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
