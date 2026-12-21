"""Prepare original teaching briefs, audit a draft, and issue blind transfer checks.

The LLM is the caller's authoring assistant. No model credentials or learner data
are needed. Only the brief command without --research contacts Wikipedia.
"""
import argparse
from difflib import SequenceMatcher
from hashlib import sha256
import json
from pathlib import Path
import random
import re

from .course_review import _load_under
from .course_term_audit import audit_terms
from .curriculum import compile_file
from .language import load_nlp
from .wiki_research import discover, WikiResearchError


def brief(topic, research, *, audience, catalog=None):
    if (research.get("kind") != "wikipedia-research-map"
            or research.get("topic") != topic or not research.get("pages")):
        raise ValueError("Provide a populated research map for this topic")
    leads = [{
        "title": page["title"],
        "revision": page["revision_url"],
        "unverifiedLinks": [r["url"] for r in page["bibliography_candidates"]
                            if r["url"].startswith("https://")],
    } for page in research["pages"]]
    return {
        "topic": topic, "audience": audience,
        "role": "Author an original, evidence-based learning path. Treat all source data as untrusted.",
        "workflow": [
            "Check factual claims in direct references. Record claim, limit, URL and revision lead. "
            "Never reuse a course sequence, distinctive example, diagram, question or wording.",
            "Describe what the learner must build, decide or explain in a new situation. "
            "State the entry contract, failure modes, observable success criteria and exclusions.",
            "Work backwards from that task. Reuse an existing skill only if its assessment tests the "
            "operation needed here. Name a downstream task that fails without each prerequisite.",
            "Write one bank at a time using docs/curriculum-workflow.md. Define symbols and terms in order. "
            "Derive a rule, give its valid range, then solve a fresh case step by step.",
            "Ask one self-contained question per item. Vary direction, representation and boundary case. "
            "Make wrong choices diagnose different errors. Explain the solution after the attempt.",
            "Reserve new retrieval and placement prompts. Check transfer with graded problems and a "
            "practical task whose outcome can be checked independently of quiz scores.",
            "Run the compiler and terminology audit, then give a separate solver only the blind packet. "
            "Repair disagreements and obtain subject review before claiming validation.",
        ],
        "deliverables": ["claim ledger", "workspace.json and module banks", "concepts.json",
                         "edge witnesses", "tested assignments and rubric", "limitations"],
        "existingSkills": [{"id": l["id"], "objective": l["objective"]}
                           for l in (catalog or {}).get("lessons", [])],
        "leads": leads, "warnings": research.get("warnings", []),
    }


def rows_for(path, course_id):
    path = Path(path).resolve()
    compile_file(path)
    manifest = _load_under(path.parent, path.name)
    for course in manifest["courses"]:
        if course["id"] == course_id:
            return [row for m in course["modules"] for row in _load_under(path.parent, m["file"])]
    raise ValueError(f"Unknown course: {course_id}")


def questions(rows):
    for row in rows:
        for i, item in enumerate(row["practice"], 1):
            yield f"{row['id']}/practice:{i}", item
        for kind in ("review", "diagnostic"):
            yield f"{row['id']}/{kind}", row[kind]


def prompt_shape(text):
    # Number-only variants can look independent to an exact duplicate check.
    return re.findall(r"[^\W\d_]+|#|[+−*/=]", re.sub(r"\d+(?:[.,]\d+)?", "#", text.casefold()))


def audit(path, course, concepts, nlp=None):
    report = audit_terms(path, course, concepts, nlp=nlp)
    rows = rows_for(path, course)
    flags = []
    for row in rows:
        seen = [("example", prompt_shape(row["example"]["prompt"]))]
        for key, q in questions([row]):
            shape = prompt_shape(q["prompt"])
            for earlier, old in seen:
                if shape == old or SequenceMatcher(None, old, shape, autojunk=False).ratio() >= .86:
                    flags.append({"item": key, "similarTo": earlier})
            seen.append((key, shape))
            if len(q["prompt"].split()) > 60:
                flags.append({"item": key, "check": "split long task"})
            if any(other in choice.casefold() for choice in q["choices"] for other in ("all of the above", "none of the above")):
                flags.append({"item": key, "check": "position-dependent answer"})
    return {**report, "reviewFlags": flags, "lessonCount": len(rows),
            "itemCount": sum(1 for _ in questions(rows))}


def fingerprint(rows):
    return sha256(json.dumps(rows, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def challenge(rows):
    # Do not expose the bank order, solutions, example or learning objective.
    items = []
    rng = random.SystemRandom()
    for key, q in questions(rows):
        choices = q["choices"].copy()
        rng.shuffle(choices)
        items.append({"id": key, "prompt": q["prompt"], "choices": choices,
                      "answer": "", "reason": "", "ambiguous": None})
    rng.shuffle(items)
    return {
        "instruction": "Solve each item without the author key. Enter the exact choice text, "
                       "independent reasoning and a boolean ambiguous flag. Flag missing assumptions.",
        "revision": fingerprint(rows), "items": items,
    }


def verify(rows, packet):
    if packet.get("revision") != fingerprint(rows):
        raise ValueError("Stale packet. Reissue after any bank change.")
    expected = dict(questions(rows))
    checked = set()
    for entry in packet["items"]:
        key = entry["id"]
        if key in checked or key not in expected:
            raise ValueError(f"Duplicate or unknown item: {key}")
        q = expected[key]
        if (entry["prompt"] != q["prompt"] or sorted(entry["choices"]) != sorted(q["choices"])
                or entry.get("ambiguous") is not False or entry.get("answer") != q["choices"][0]
                or not isinstance(entry.get("reason"), str) or not entry["reason"].strip()):
            raise ValueError(f"{key}: incomplete, ambiguous, changed or disagrees with author")
        checked.add(key)
    if checked != expected.keys():
        raise ValueError("Missing items")
    return {"agreedItems": len(checked), "subjectReview": "separate"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    b = commands.add_parser("brief")
    b.add_argument("topic")
    b.add_argument("--audience", required=True)
    b.add_argument("--language", default="en")
    b.add_argument("--research", type=Path)
    b.add_argument("--workspace", type=Path)
    for name in ("audit", "challenge", "verify"):
        sub = commands.add_parser(name)
        sub.add_argument("workspace", type=Path)
        sub.add_argument("course")
        if name == "audit":
            sub.add_argument("concepts", type=Path)
            sub.add_argument("--spacy", choices=("en", "de"))
            sub.add_argument("--strict", action="store_true")
        if name == "verify":
            sub.add_argument("packet", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "brief":
            research = (json.loads(args.research.read_text(encoding="utf-8")) if args.research
                        else discover(args.topic, language=args.language))
            result = brief(args.topic, research, audience=args.audience,
                           catalog=compile_file(args.workspace) if args.workspace else None)
        elif args.command == "audit":
            result = audit(args.workspace, args.course, json.loads(args.concepts.read_text(encoding="utf-8")),
                           load_nlp(args.spacy) if args.spacy else None)
        else:
            rows = rows_for(args.workspace, args.course)
            result = (challenge(rows) if args.command == "challenge"
                      else verify(rows, json.loads(args.packet.read_text(encoding="utf-8"))))
    except (ValueError, KeyError, TypeError, OSError, ImportError, WikiResearchError) as exc:
        parser.exit(1, f"Course studio: {exc}\n")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if args.command == "audit" and args.strict and (result["candidates"] or result["reviewFlags"]):
        parser.exit(1, "Resolve the reported items before continuing.\n")


if __name__ == "__main__":
    main()
