"""Compile validated curriculum source banks for an independently hosted workspace."""

import argparse
import json
from pathlib import Path

from .content import validate_course, validate_flashcards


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


def compile_workspace(manifest, read):
    """Compile a workspace manifest using a host-provided JSON reader."""
    if manifest.get("schemaVersion") != 1:
        raise ValueError("Unsupported workspace manifest schema")
    track = manifest["track"]
    track_id = track["id"]
    courses = manifest["courses"]
    if not courses or any(not course["modules"] for course in courses):
        raise ValueError("A workspace needs at least one course and each course needs modules")
    course_ids = [course["id"] for course in courses]
    module_ids = [m["id"] for c in courses for m in c["modules"]]
    if len(set(course_ids)) != len(course_ids) or len(set(module_ids)) != len(module_ids):
        raise ValueError("Course and module IDs must be unique within their own types")
    placement = manifest.get("placement", {"id": f"{track_id}-placement", "title": "Placement"})
    placement_id = placement["id"]
    banks = {m["file"]: read(m["file"]) for c in courses for m in c["modules"]}
    result = {
        "schemaVersion": "1.1",
        "metadata": manifest["metadata"],
        "tracks": [{**track, "courseIds": course_ids}],
        "courses": [], "modules": [], "lessons": [], "skills": [], "assessments": [], "reviews": [],
        "xp": {"events": {"diagnosticComplete": 10, "lessonComplete": 10, "skillMastery": 5, "reviewSuccess": 4}},
    }
    diagnostics = []
    seen = set()
    authored = [row for c in courses for m in c["modules"] for row in banks[m["file"]]]
    validate_course(authored)
    for row in authored:
        example = row["example"]
        if "trace" not in example:
            continue
        trace = example["trace"]
        if not isinstance(trace, list) or not trace or len(trace) != len(example["steps"]):
            raise ValueError(f"{row['id']}: provide one trace per worked step")
        for frame in trace:
            if (not isinstance(frame, dict)
                    or any(not isinstance(frame.get(key), str) or not frame[key].strip()
                           for key in ("instruction", "label", "result", "alternative"))
                    or frame["result"].strip() == frame["alternative"].strip()):
                raise ValueError(f"{row['id']}: invalid trace choices")
    if manifest.get("flashcards"):
        validate_flashcards(
            read(manifest["flashcards"]), prerequisite_ids=[row["id"] for row in authored],
        )
    prompts = {normalize_prompt(question["prompt"]) for row in authored
               for question in [*row["practice"], row["review"], row["diagnostic"]]}
    for course in courses:
        course_id, course_title, description, modules = (
            course["id"], course["title"], course["description"], course["modules"],
        )
        result["courses"].append({
            "id": course_id, "trackId": track_id, "title": course_title, "tagline": description,
            "description": description, "moduleIds": [m["id"] for m in modules],
            "entryAssessmentId": placement_id, "dailyXpGoal": 20, "weeklyStudyDays": 5,
        })
        for module in modules:
            module_id, module_title = module["id"], module["title"]
            rows = banks[module["file"]]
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
                check_id, review_id, review_ass = f"{key}-check", f"{key}-review", f"{key}-review-check"
                result["skills"].append({
                    "id": key, "title": row["title"], "description": row["objective"],
                    "prerequisiteSkillIds": parents, "lessonIds": [key],
                    "masteryAssessmentIds": [check_id], "reviewIds": [review_id],
                    "metadata": {"domain": course_id, "difficulty": 1, "tags": track["tags"]},
                })
                result["lessons"].append({
                    "id": key, "moduleId": module_id, "title": row["title"],
                    "summary": row["objective"], "objective": row["objective"],
                    "estimatedMinutes": row.get("estimatedMinutes", 5),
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
                if "shortTitle" in row:
                    result["lessons"][-1]["shortTitle"] = row["shortTitle"]
                if "project" in row:
                    result["lessons"][-1]["metadata"]["project"] = row["project"]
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

    if manifest.get("applications"):
        applications = read(manifest["applications"])
        by_skill = {a["skillIds"][0]: a for a in result["assessments"] if a["type"] == "review"}
        for key, task in applications.items():
            answers = task.get("acceptedAnswers")
            prompt = normalize_prompt(task.get("prompt", ""))
            if (key not in by_skill or not prompt or prompt in prompts
                    or not isinstance(answers, list) or not answers
                    or not all(isinstance(a, str) and a.strip() for a in answers)
                    or len(task.get("explanation", "").strip()) < 12):
                raise ValueError(f"{key}: invalid or repeated application task")
            prompts.add(prompt)
            by_skill[key]["application"] = {
                "id": f"{key}-application", "skillId": key, "type": "text",
                "prompt": task["prompt"], "placeholder": "Enter your answer",
                "acceptedAnswers": answers, "explanation": task["explanation"],
            }

    if manifest.get("warmup"):
        target = manifest["warmup"]["skillId"]
        if target not in seen:
            raise ValueError(f"Unknown warm-up skill: {target}")
        warmup = read(manifest["warmup"]["file"])
        if normalize_prompt(warmup["prompt"]) in prompts:
            raise ValueError("Warm-up must be independent of mastery, review and placement items")
        result["warmup"] = item(target, "warmup", warmup, 0)
    result["assessments"].insert(0, assessment(
        placement_id, "diagnostic", placement["title"],
        "Answer only what you already know. Leave unfamiliar questions blank.", diagnostics, 1,
    ))
    return result



def compile_file(manifest_path):
    path = Path(manifest_path).resolve()
    root = path.parent

    def read(filename):
        child = (root / filename).resolve()
        if not child.is_relative_to(root):
            raise ValueError("Bank paths must stay inside the manifest directory")
        return json.loads(child.read_text(encoding="utf-8"))

    return compile_workspace(read(path.name), read)


def encode_curriculum(curriculum):
    return (json.dumps(curriculum, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--check", action="store_true", help="Check output without writing files")
    args = parser.parse_args()
    expected = encode_curriculum(compile_file(args.manifest))
    if args.check:
        if not args.out.is_file() or args.out.read_bytes() != expected:
            parser.exit(1, f"Curriculum is stale: {args.out}\n")
    else:
        args.out.write_bytes(expected)


if __name__ == "__main__":
    main()
