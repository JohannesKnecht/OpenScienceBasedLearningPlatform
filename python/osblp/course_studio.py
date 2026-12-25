"""Prepare original teaching briefs, audit a draft, and issue blind transfer checks.

The LLM is the caller's authoring assistant. No model credentials or learner data
are needed. Only the brief and prepare commands without --research contact Wikipedia.
"""
import argparse
from difflib import SequenceMatcher
from hashlib import sha256
import json
from pathlib import Path
import random

from .course_review import agrees, lesson_items, load_courses
from .course_workspace import prepare, review_plan
from .course_term_audit import audit_course_terms
from .curriculum import compile_file
from .programs import prompt_shape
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
            "Teach each technical term before it is needed. Walk every prerequisite path in learning "
            "order, including card prompts, worked steps, solutions and delayed tasks. Register the "
            "first teaching passage and aliases in the terminology bank, then run osblp.path_terms "
            "with --all-courses --nlp. Investigate every new first mention and review notation manually.",
            "Inspect the depth report. Find an outcome with no independent transfer task, missing "
            "delayed variant or unanchored vocabulary. Teach and test the missing reasoning. Rerun "
            "the report and review the actual work against the original outcome.",
            "Write one bank at a time using docs/curriculum-workflow.md. Define symbols and terms in order. "
            "Derive a rule, give its valid range, then solve a fresh case step by step.",
            "Separate concept, worked example and independent practice. Explain the mechanism "
            "before any calculation. For study modules add tutorial.insight, a fresh prompt, two "
            "to five [action, reason] pairs in steps and an independent check. Ask a reader to "
            "explain why each move is valid and predict what changes in a boundary case.",
            "Write one recall question per definition. Put the conditions on the front. Keep the answer "
            "to one fact. Separate examples and explanations from the card. Test the first step as a beginner.",
            "Ask one self-contained question per item. Vary direction, representation and boundary case. "
            "Make wrong choices diagnose different errors. Explain the solution after the attempt.",
            "Reserve new retrieval and placement prompts. Write a delayed short-answer application "
            "for each skill with accepted answers and worked feedback. Check transfer with graded problems and a "
            "practical task whose outcome can be checked independently of quiz scores.",
            "Use docs/course-quality.md to specify independent transfer challenges with anchor "
            "skills, a glossary, entry assumptions and worked checks. Write one prediction and a "
            "plausible misconception per worked step. Run osblp.course_quality with --strict.",
            "For public courses, link existing course IDs in suitable first-semester fields. Provide at "
            "least two transfer tasks and a four-part final with separately checkable solutions. Test "
            "assumptions, derivation, a limiting case and a generalization. Solve the final independently.",
            "Check every important decision under changed assumptions. Teach a contrasting case "
            "and explain why the same rule fails or needs modification. Require a later unaided attempt.",
            "Run the compiler and terminology audit, then give a separate solver only the blind packet. "
            "Repair disagreements and obtain subject review before claiming validation.",
            "Turn each confirmed defect into a failing test, including the counterexample and the "
            "corrected case. Reissue affected review packets. Compare both drafts using the same "
            "course_lab goal and run the changed rule on a second discipline.",
        ],
        "deliverables": ["claim ledger", "workspace.json and module banks", "application bank", "concepts.json",
                         "challenges.json", "edge witnesses", "tested assignments and rubric", "limitations"],
        "existingSkills": [{"id": l["id"], "objective": l["objective"]}
                           for l in (catalog or {}).get("lessons", [])],
        "leads": leads, "warnings": research.get("warnings", []),
    }


def rows_for(path, course_id):
    catalog = compile_file(path, learner=True)
    for course in catalog.get("degreeModules", []):
        if course["id"] == course_id:
            if not course.get("units"):
                raise ValueError(f"{course_id} has no typed exercises")
            return course["units"]
    return load_courses(path, course_id)[course_id]


def questions(rows):
    for row in rows:
        if "task" in row and "answers" in row:
            for kind, exercise in (("practice", row), ("review", row.get("review"))):
                if exercise:
                    yield f"{row['id']}/{kind}", dict(prompt=exercise["task"],
                        acceptedAnswers=exercise["answers"], explanation=exercise["solution"])
            continue
        for kind, item in lesson_items(row).items():
            yield f"{row['id']}/{kind}", item


def audit(path, course, concepts, nlp=None):
    return audit_loaded(load_courses(path, course), course, concepts, nlp)


def audit_loaded(courses, course, concepts, nlp=None):
    """Audit the same validated snapshot used for other course quality checks."""
    if course not in courses:
        raise ValueError(f"Unknown course: {course}")
    report = audit_course_terms(courses, course, concepts, nlp=nlp)
    rows = courses[course]
    flags = []
    for row in rows:
        seen = [("example", prompt_shape(row["example"]["prompt"]))] if "example" in row else []
        for key, q in questions([row]):
            shape = prompt_shape(q["prompt"])
            for earlier, old in seen:
                if shape == old or SequenceMatcher(None, old, shape, autojunk=False).ratio() >= .86:
                    flags.append({"item": key, "similarTo": earlier})
            seen.append((key, shape))
            if len(q["prompt"].split()) > 60:
                flags.append({"item": key, "check": "split long task"})
            if any(other in choice.casefold() for choice in q.get("choices", [])
                   for other in ("all of the above", "none of the above")):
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
        item = {"id": key, "prompt": q["prompt"], "answer": "", "reason": "", "ambiguous": None}
        if "choices" in q:
            item["choices"] = q["choices"].copy()
            rng.shuffle(item["choices"])
        items.append(item)
    rng.shuffle(items)
    return {
        "instruction": "Solve each item without the author key. Enter the exact choice text when choices "
                       "are given. Otherwise write a short answer. Include independent reasoning and "
                       "a boolean ambiguous flag. Flag missing assumptions.",
        "revision": fingerprint(rows), "items": items,
    }


def solutions(rows):
    """Keep author answers out of the packet used by a blind reviewer."""
    items = []
    for key, q in questions(rows):
        answers = [q["choices"][0]] if "choices" in q else q["acceptedAnswers"]
        items.append({"id": key, "prompt": q["prompt"], "acceptedAnswers": answers,
                      "explanation": q["explanation"]})
    return {"instruction": "Author key. Keep separate from the blind packet.",
            "revision": fingerprint(rows), "items": items}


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
        if (entry.get("prompt") != q["prompt"] or ("choices" in entry) != ("choices" in q)
                or sorted(entry.get("choices", [])) != sorted(q.get("choices", []))
                or entry.get("ambiguous") is not False or not agrees(q, entry.get("answer"))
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
    p = commands.add_parser("prepare", help="Create a fresh course research workspace")
    p.add_argument("topic")
    p.add_argument("--course", required=True)
    p.add_argument("--audience", required=True)
    p.add_argument("--language", default="en")
    p.add_argument("--research", type=Path)
    p.add_argument("--workspace", type=Path)
    p.add_argument("--out", type=Path, required=True)
    e = commands.add_parser("review-plan", help="Check coverage of recorded claims and direct prerequisites")
    e.add_argument("directory", type=Path)
    e.add_argument("--strict", action="store_true")
    for name in ("audit", "challenge", "solutions", "verify"):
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
        if args.command in ("brief", "prepare"):
            if args.command == "prepare" and args.out.exists():
                raise ValueError(f"Output directory already exists: {args.out}")
            research = (json.loads(args.research.read_text(encoding="utf-8")) if args.research
                        else discover(args.topic, language=args.language))
            catalog = compile_file(args.workspace) if args.workspace else None
            if args.command == "prepare":
                result = prepare(args.out, topic=args.topic, course=args.course, audience=args.audience,
                                 research=research, catalog=catalog)
            else:
                result = brief(args.topic, research, audience=args.audience, catalog=catalog)
        elif args.command == "review-plan":
            def read(name):
                return json.loads((args.directory / (name + ".json")).read_text(encoding="utf-8"))
            result = review_plan(read("plan"), read("evidence"), read("research"))
        elif args.command == "audit":
            result = audit(args.workspace, args.course, json.loads(args.concepts.read_text(encoding="utf-8")),
                           load_nlp(args.spacy) if args.spacy else None)
        else:
            rows = rows_for(args.workspace, args.course)
            if args.command == "verify":
                result = verify(rows, json.loads(args.packet.read_text(encoding="utf-8")))
            else:
                result = challenge(rows) if args.command == "challenge" else solutions(rows)
    except (ValueError, KeyError, TypeError, OSError, ImportError, WikiResearchError) as exc:
        parser.exit(1, f"Course studio: {exc}\n")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if args.command == "review-plan" and args.strict and not result["complete"]:
        parser.exit(1, "Resolve the missing evidence records before authoring.\n")
    if args.command == "audit" and args.strict and (result["candidates"] or result["reviewFlags"]):
        parser.exit(1, "Resolve the reported items before continuing.\n")


if __name__ == "__main__":
    main()
