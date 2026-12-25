"""Compile validated curriculum source banks for an independently hosted workspace."""

import argparse
import json
import re
from pathlib import Path
from zlib import crc32

from . import steps
from .content import validate_course, validate_flashcards
from .graph import prerequisite_closure
from .programs import compile_programs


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


def _challenges(bank, courses, banks, questions):
    """Check declared dependencies against the actual, possibly cross-course, graph."""
    if not isinstance(bank, dict) or set(bank) - {course["id"] for course in courses}:
        raise ValueError("Challenge bank must be keyed by known course IDs")
    graph = {row["id"]: row["prerequisites"] for rows in banks.values() for row in rows}
    ancestors = prerequisite_closure(graph)
    result = {}
    for course in courses:
        cid = course["id"]
        if cid not in bank:
            continue
        owned = {row["id"] for module in course["modules"] for row in banks[module["file"]]}
        spec = bank[cid]
        if (not isinstance(spec, dict) or not isinstance(spec.get("challenges"), list)
                or not spec["challenges"] or not isinstance(spec.get("entry"), str)
                or not spec["entry"].strip()):
            raise ValueError(f"{cid}: provide entry assumptions and transfer challenges")
        result[cid] = []
        titles = set()
        for i, task in enumerate(spec["challenges"], 1):
            where = f"{cid} challenge {i}"
            if (not isinstance(task, dict)
                    or not all(isinstance(task.get(k), str) and task[k].strip() for k in ("title", "task"))
                    or not isinstance(task.get("targets"), dict) or not task["targets"]):
                raise ValueError(f"{where}: provide a task, targets and worked checks")
            if "parts" in task:
                parts = task["parts"]
                if ("checks" in task or not isinstance(parts, list) or len(parts) < 3
                        or i != len(spec["challenges"])):
                    raise ValueError(f"{where}: put one final problem last with at least three parts")
                for part in parts:
                    if not isinstance(part, dict) or not all(
                        isinstance(part.get(k), str) and part[k].strip() for k in ("prompt", "solution")
                    ):
                        raise ValueError(f"{where}: each part needs a prompt and a worked solution")
                    cue = normalize_prompt(part["prompt"])
                    if cue in questions:
                        raise ValueError(f"{where}: repeated final problem part")
                    questions.add(cue)
            elif (not isinstance(task.get("checks"), list) or len(task["checks"]) < 2
                  or not all(isinstance(c, str) and c.strip() for c in task["checks"])):
                raise ValueError(f"{where}: provide at least two worked checks")
            title = normalize_prompt(task["title"])
            if title in titles:
                raise ValueError(f"{where}: duplicate challenge title")
            titles.add(title)
            prompt = normalize_prompt(task["task"])
            if prompt in questions:
                raise ValueError(f"{where}: transfer task repeats an existing prompt")
            questions.add(prompt)
            for skill, required in task["targets"].items():
                if (skill not in owned or not isinstance(required, list)
                        or not all(isinstance(parent, str) for parent in required)):
                    raise ValueError(f"{where}: invalid target {skill} or prerequisites")
                missing = set(required) - ancestors[skill]
                if missing:
                    raise ValueError(f"{where}: {skill} no longer builds on {sorted(missing)}")
            result[cid].append(dict(title=task["title"], task=task["task"],
                                    targets=list(task["targets"]), checks=task.get("checks", [])))
            if "parts" in task:
                result[cid][-1]["parts"] = [{"prompt": p["prompt"], "solution": p["solution"]}
                                            for p in task["parts"]]
    return result


def compile_workspace(manifest, read, *, learner=False):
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
    # Semester tracks are curated views. A shared course keeps its identity,
    # skill edges and progress regardless of the programme it is viewed in.
    fields = manifest.get("fields", [])
    if not isinstance(fields, list):
        raise ValueError("fields must be an array of semester plans")
    track_ids = {track_id}
    for field in fields:
        if not isinstance(field, dict) or not all(isinstance(field.get(k), str) and field[k].strip()
                                                 for k in ("id", "title", "description")):
            raise ValueError("Each field needs an ID, title and description")
        group = field.get("courseIds")
        if (field["id"] in track_ids or not isinstance(group, list) or not group
                or any(c not in course_ids for c in group) or len(set(group)) != len(group)):
            raise ValueError(f"{field['id']}: duplicate field or invalid semester course list")
        track_ids.add(field["id"])
        plan = {
            "id": field["id"], "title": field["title"], "description": field["description"],
            "tagline": "Study plan", "courseIds": group, "tags": ["first-semester"],
        }
        if "grades" in field:
            grades = field["grades"]
            if (field["id"] != "field-school" or not isinstance(grades, dict)
                    or set(grades) != set(group)
                    or any(type(n) is not int or not 0 <= n <= 12 for n in grades.values())):
                raise ValueError(f"{field['id']}: assign each school course a grade from 0 to 12")
            plan["grades"] = dict(grades)
        if "semesters" in field:
            terms = field["semesters"]
            last = 12 if field["id"] == "field-med" else 10
            if (field["id"] == "field-school" or not isinstance(terms, dict)
                    or set(terms) != set(group)
                    or any(type(n) is not int or not 1 <= n <= last for n in terms.values())
                    or 1 not in terms.values()):
                raise ValueError(f"{field['id']}: assign each course a valid semester starting at 1")
            plan["semesters"] = dict(terms)
        result["tracks"].append(plan)
    diagnostics = []
    seen = set()
    authored = [row for c in courses for m in c["modules"] for row in banks[m["file"]]]
    # Lessons in small steps. Their screens stay in a bank per course, and the catalog only learns what each step teaches.
    divided = {key: read(name) for key, name in manifest.get("steps", {}).items()}
    validate_course(authored, divided={key for c in course_ids for key in divided.get(c, {})})
    for course in courses:
        steps.check(course["id"], {row["id"]: row for m in course["modules"] for row in banks[m["file"]]}, divided.get(course["id"], {}))
    # A later lesson in geometry can use division while a later arithmetic
    # lesson uses a grid. Check the lesson DAG, independent of course order.
    order = prerequisite_closure({row["id"]: row["prerequisites"] for row in authored})
    position = {key: i for i, key in enumerate(order)}
    # Earlier releases rotated all later choices after each insertion. Preserve
    # published positions only when they differ from the stable lesson ID rule.
    offsets = read(manifest["legacyChoiceOffsets"]) if "legacyChoiceOffsets" in manifest else {}
    if (not isinstance(offsets, dict) or offsets.keys() - order.keys()
            or any(type(value) is not int or value not in range(3) for value in offsets.values())):
        raise ValueError("legacyChoiceOffsets must map existing lesson IDs to 0, 1 or 2")
    for row in authored:
        example = row.get("example", {})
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
    cards = []
    if manifest.get("flashcards"):
        bank = read(manifest["flashcards"])
        validate_flashcards(bank, prerequisite_ids=[row["id"] for row in authored])
        cards = bank["cards"] if isinstance(bank, dict) else bank
    if "programs" in manifest:
        result["degreeModules"] = compile_programs(
            manifest["programs"], read, track_ids=track_ids, course_ids=set(course_ids),
            module_ids=module_ids, lessons=authored, cards=cards, bachelor=manifest.get("bachelor"),
            exams=manifest.get("programExams"),
            problems=read(manifest["reviewProblems"]) if manifest.get("reviewProblems") else None,
            divided={key: bank for key, bank in divided.items() if key not in course_ids},
        )
        # Plans with explicit terms must schedule every required course before
        # its dependent module. Older hosts may still omit a suggested schedule.
        plans = {f["id"]: f["semesters"] for f in fields if "semesters" in f}
        for unit in result["degreeModules"]:
            terms = plans.get(unit["fieldId"])
            if terms is None:
                continue
            for key in unit["requires"]:
                if key in course_ids and (key not in terms or terms[key] >= unit["semester"]):
                    raise ValueError(f"{unit['id']}: schedule {key} in an earlier semester of {unit['fieldId']}")
    prompts = {normalize_prompt(question["prompt"]) for row in authored
               for question in [*row["practice"], row["review"], row["diagnostic"]]}
    prompts.update(normalize_prompt(row["example"]["prompt"]) for row in authored if "example" in row)
    tasks = {}
    if manifest.get("challenges"):
        challenges = read(manifest["challenges"])
        tasks = _challenges(challenges, courses, banks, prompts)
    for course in courses:
        course_id, course_title, description, modules = (
            course["id"], course["title"], course["description"], course["modules"],
        )
        local_ids = {row["id"] for module in modules for row in banks[module["file"]]}
        result["courses"].append({
            **({"challenges": tasks[course_id], "entry": challenges[course_id]["entry"]}
               if course_id in tasks else {}),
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
                i = offsets.get(key, crc32(key.encode("utf-8")) % 3)
                parents = row["prerequisites"]
                if late := order[key].intersection(local_ids) - seen:
                    raise ValueError(f"{key}: teach prerequisites first, missing {late}")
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
                    **({"sections": [{"id": f"{key}-lesson", "title": "How it works", "body": [row["lesson"]]}], "workedExamples": [],
                        **steps.outline(divided[course_id][key])} if key in divided.get(course_id, {}) else {
                        "sections": [
                            {"id": f"{key}-intro", "title": "Introduction", "body": [row["introduction"]]},
                            {"id": f"{key}-lesson", "title": "How it works", "body": row["explanation"]},
                        ],
                        "workedExamples": [{"id": f"{key}-example", **row["example"]}]}),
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

    for collection in ("skills", "lessons"):
        result[collection].sort(key=lambda row: position[row["id"]])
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
            numeric = all(re.fullmatch(r"-?(0|[1-9][0-9]*)(\.[0-9]+)?", v) for v in answers)
            by_skill[key]["application"] = {
                "id": f"{key}-application", "skillId": key, "type": "text",
                "prompt": task["prompt"],
                "placeholder": "Number only, without units" if numeric else "Enter your answer",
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
    if learner:
        bundle = learner_bundle(result, cards)
        return {**bundle["curriculum"], "flashcards": bundle["cards"]}
    return result


def learner_bundle(curriculum, cards):
    """Keep authoring references out of browser data without changing the audit inputs."""
    def omit(row, *keys):
        return {key: value for key, value in row.items() if key not in keys}

    document = dict(curriculum)
    document["lessons"] = [
        {**lesson, "metadata": omit(lesson["metadata"], "source", "project")}
        for lesson in curriculum["lessons"]
    ]
    if "degreeModules" in curriculum:
        document["degreeModules"] = []
        for module in curriculum["degreeModules"]:
            item = omit(module, "source")
            if "units" in item:
                item["units"] = [omit(unit, "source") for unit in item["units"]]
            document["degreeModules"].append(item)
    return {"curriculum": document, "cards": [omit(card, "source") for card in cards]}


def compile_file(manifest_path, *, learner=False):
    path = Path(manifest_path).resolve()
    root = path.parent

    def read(filename):
        child = (root / filename).resolve()
        if not child.is_relative_to(root):
            raise ValueError("Bank paths must stay inside the manifest directory")
        return json.loads(child.read_text(encoding="utf-8"))

    return compile_workspace(read(path.name), read, learner=learner)


def encode_curriculum(curriculum):
    return (json.dumps(curriculum, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--learner", action="store_true", help="Include cards and omit authoring links")
    parser.add_argument("--check", action="store_true", help="Check output without writing files")
    args = parser.parse_args()
    expected = encode_curriculum(compile_file(args.manifest, learner=args.learner))
    if args.check:
        if not args.out.is_file() or args.out.read_bytes() != expected:
            parser.exit(1, f"Curriculum is stale: {args.out}\n")
    else:
        args.out.write_bytes(expected)


if __name__ == "__main__":
    main()
