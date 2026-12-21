"""Compile the original public programming curriculum from checked authoring files."""

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CURRICULUM = ROOT / "frontend/src/content/curriculum.json"
COURSES = [
    (
        "programming-basics", "Programming Basics",
        "Read, trace and build short Python 3 programs, then complete a small project.",
        [
            ("programming-foundations", "Core Python", "foundations.json"),
            ("programming-projects", "Build small programs", "core-programming.json"),
        ],
    ),
    (
        "software-basics", "Software Development Basics",
        "Make small changes with confidence: reproduce bugs, write tests and use Git.",
        [("software-basics", "Test, debug and change code", "software-development.json")],
    ),
]
TRACK = "software-demo"


def read_module(filename):
    return json.loads((ROOT / "content" / filename).read_text(encoding="utf-8"))


def item(key, kind, question, index):
    choices = question["choices"]
    if len(choices) != 3 or len(set(choices)) != 3:
        raise ValueError(f"{key} {kind}: use three distinct choices")
    if len(question["explanation"].strip()) < 12:
        raise ValueError(f"{key} {kind}: explain the concrete solution")
    offset = index % len(choices)
    return {
        "id": f"{key}-{kind}-item",
        "skillId": key,
        "type": "multiple-choice",
        "prompt": question["prompt"],
        "options": choices[offset:] + choices[:offset],
        "correctAnswer": choices[0],
        "explanation": question["explanation"],
    }


def assessment(key, kind, title, description, items, min_correct, lesson_id=None):
    value = {
        "id": key, "type": kind, "title": title, "description": description,
        "skillIds": list(dict.fromkeys(i["skillId"] for i in items)),
        "items": items, "passRule": {"minCorrect": min_correct},
        "metadata": {"difficulty": 1, "calculatorAllowed": False},
    }
    if lesson_id:
        value["lessonId"] = lesson_id
    return value


def normalize_prompt(prompt):
    return " ".join(prompt.casefold().split())


def build():
    result = {
        "schemaVersion": "1.1",
        "metadata": {
            "projectName": "Open Science Based Learning Platform",
            "defaultLocale": "en", "contributionModel": "github",
        },
        "tracks": [{
            "id": TRACK, "title": "Programming and software development",
            "tagline": "From reading Python to making reliable changes",
            "description": "Original, mobile-first introductory teaching.",
            "courseIds": [c[0] for c in COURSES], "tags": ["demo", "programming"],
        }],
        "courses": [], "modules": [], "lessons": [], "skills": [], "assessments": [], "reviews": [],
        "xp": {"events": {"diagnosticComplete": 10, "lessonComplete": 10, "skillMastery": 5, "reviewSuccess": 4}},
    }
    diagnostics = []
    seen = set()
    prompts = set()
    prereqs = {}
    for course_id, course_title, description, modules in COURSES:
        result["courses"].append({
            "id": course_id, "trackId": TRACK, "title": course_title, "tagline": description,
            "description": description, "moduleIds": [m[0] for m in modules],
            "entryAssessmentId": "demo-diagnostic", "dailyXpGoal": 20, "weeklyStudyDays": 5,
        })
        for module_id, module_title, filename in modules:
            rows = read_module(filename)
            keys = [row["id"] for row in rows]
            result["modules"].append({
                "id": module_id, "courseId": course_id, "badge": f"{len(result['modules']) + 1:02}",
                "title": module_title, "summary": description, "lessonIds": keys, "skillIds": keys,
            })
            for row in rows:
                key = row["id"]
                if key in seen:
                    raise ValueError(f"Duplicate lesson: {key}")
                i = len(seen)
                parents = row["prerequisites"]
                if not set(parents) <= seen:
                    raise ValueError(f"{key}: teach prerequisites first, missing {set(parents) - seen}")
                seen.add(key)
                prereqs[key] = set(parents)
                if len(row["practice"]) < 3 or len(row["example"]["steps"]) < 2:
                    raise ValueError(f"{key}: need three practice variants and a worked reasoning example")
                if not row["definitions"] or not row["explanation"] or not row["introduction"].strip():
                    raise ValueError(f"{key}: missing original teaching material")
                if not row["source"]["url"].startswith("https://"):
                    raise ValueError(f"{key}: add an HTTPS background source")
                for q in [*row["practice"], row["review"], row["diagnostic"]]:
                    normalized = normalize_prompt(q["prompt"])
                    if normalized in prompts:
                        raise ValueError(f"{key}: reused a prompt verbatim")
                    prompts.add(normalized)

                check_id, review_id, review_ass = f"{key}-check", f"{key}-review", f"{key}-review-check"
                result["skills"].append({
                    "id": key, "title": row["title"], "description": row["objective"],
                    "prerequisiteSkillIds": parents, "lessonIds": [key],
                    "masteryAssessmentIds": [check_id], "reviewIds": [review_id],
                    "metadata": {"domain": course_id, "difficulty": 1, "tags": ["demo"]},
                })
                result["lessons"].append({
                    "id": key, "moduleId": module_id, "title": row["title"],
                    "summary": row["objective"], "objective": row["objective"],
                    "estimatedMinutes": 8 if "capstone" in key else 5,
                    "skillIds": [key], "prerequisiteSkillIds": parents,
                    "definitions": row["definitions"],
                    "sections": [
                        {"id": f"{key}-intro", "title": "Introduction", "body": [row["introduction"]]},
                        {"id": f"{key}-lesson", "title": "Knowledge Point", "body": row["explanation"]},
                    ],
                    "workedExamples": [{"id": f"{key}-example", **row["example"]}],
                    "assessmentId": check_id,
                    "metadata": {"author": "OSBLP", "status": "introductory", "source": row["source"]},
                })
                result["assessments"].extend([
                    assessment(check_id, "lesson-check", row["title"], "Get two different questions right in a row.",
                               [item(key, "check" if j == 0 else f"practice-{j+1}", q, i+j)
                                for j, q in enumerate(row["practice"])], 2, key),
                    assessment(review_ass, "review", f"Review: {row['title']}", "Recall before reopening the lesson.",
                               [item(key, "review", row["review"], i+1)], 1),
                ])
                result["reviews"].append({"id": review_id, "skillId": key, "title": row["title"],
                                          "assessmentId": review_ass, "initialIntervalDays": 2})
                diagnostics.append(item(key, "diagnostic", row["diagnostic"], i+2))

    # Catch redundant direct edges; a transitive prerequisite already gates the learner.
    closure = {}
    for node, parents in prereqs.items():
        reachable = set().union(*(closure[p] for p in parents)) if parents else set()
        if parents & reachable:
            raise ValueError(f"{node}: redundant prerequisite {parents & reachable}")
        closure[node] = parents | reachable
    warmup = json.loads((ROOT / "content" / "warmup.json").read_text(encoding="utf-8"))
    if normalize_prompt(warmup["prompt"]) in prompts:
        raise ValueError("Warm-up must be independent of mastery, review and placement items")
    result["warmup"] = item("assignment", "warmup", warmup, 0)
    result["assessments"].insert(0, assessment(
        "demo-diagnostic", "diagnostic", "Optional programming placement",
        "Answer only what you already know. Leave unfamiliar questions blank.", diagnostics, 1,
    ))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check JSON without writing files.")
    args = parser.parse_args()
    expected = (json.dumps(build(), indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        if not CURRICULUM.is_file() or CURRICULUM.read_bytes() != expected:
            parser.exit(1, "Curriculum is stale. Run npm run content:generate in frontend/.\n")
    else:
        CURRICULUM.write_bytes(expected)
