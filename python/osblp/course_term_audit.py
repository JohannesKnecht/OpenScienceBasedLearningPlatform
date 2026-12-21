"""Flag concept uses in a draft bank using its prerequisite graph and glossary."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

from .course_review import _load_under
from .course_terms import term_reporter
from .curriculum import compile_workspace
from .graph import prerequisite_closure
from .language import load_nlp


def audit_terms(manifest_path, course_id, concepts, *, nlp=None):
    """Report lexical candidates; does not decide which edges should exist."""
    path = Path(manifest_path).resolve()
    read = lambda name: _load_under(path.parent, name)
    manifest = read(path.name)
    compile_workspace(manifest, read)
    if not isinstance(concepts, list) or not concepts or not all(isinstance(c, dict) for c in concepts):
        raise ValueError("Provide a nonempty array of concept records")
    target = next((course for course in manifest["courses"] if course["id"] == course_id), None)
    if target is None:
        raise ValueError(f"Unknown course: {course_id}")
    courses = {
        course["id"]: [row for m in course["modules"] for row in read(m["file"])]
        for course in manifest["courses"]
    }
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
            known.update(local)
        scan(row, "introduction", row["introduction"], known)
        for i, line in enumerate(row["explanation"]):
            scan(row, f"explanation:{i + 1}", line, known)
        scan(row, "example", row["example"]["prompt"], known)
        for i, step in enumerate(row["example"]["steps"]):
            scan(row, f"example:step:{i + 1}", step, known)
        items = {**{f"practice:{i}": item for i, item in enumerate(row["practice"], 1)},
                 "review": row["review"], "diagnostic": row["diagnostic"]}
        for key, item in items.items():
            scan(row, f"{key}.prompt", item["prompt"], known)
            for i, choice in enumerate(item["choices"]):
                scan(row, f"{key}.choice:{i + 1}", choice, known)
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
