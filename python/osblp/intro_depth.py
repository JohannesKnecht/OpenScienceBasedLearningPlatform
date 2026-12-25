"""Measure existing introductory courses on Course Lab's five criteria.

Evaluate the compiled learner catalog after the same point-of-use audit used for
degree modules.  Challenge credit requires a direct target.  An item selected
only as a prerequisite does not receive transfer credit.
"""
from collections import defaultdict

from .programs import prompt_shape
from .screens import COUNT as CARDS
from .steps import keys


def _guided(lesson):
    for example in lesson["workedExamples"]:
        steps = example.get("steps", [])
        trace = example.get("trace", [])
        if not (2 <= len(steps) == len(trace) <= 5):
            continue
        if all(
            frame["result"].strip() != frame["alternative"].strip()
            and step.strip() not in {frame[k].strip() for k in ("instruction", "label", "result")}
            and all(frame[k].strip() for k in ("instruction", "label", "result", "alternative"))
            for frame, step in zip(trace, steps)
        ):
            return True
    return False


def inspect_intro(catalog, policy):
    """Call after validating the learner catalog against the supplied policy."""
    anchors = {item["introducedBy"] for item in policy["concepts"]}
    groups = defaultdict(list)
    module_owner = {m["id"]: m["courseId"] for m in catalog["modules"]}
    lesson_by_skill = {}
    for lesson in catalog["lessons"]:
        cid = module_owner[lesson["moduleId"]]
        groups[cid].append(lesson)
        for skill in lesson["skillIds"]:
            lesson_by_skill[skill] = lesson["id"]

    # Collect by lesson because a placement exam spans multiple courses.
    prompts = defaultdict(lambda: defaultdict(list))
    for bank in catalog["assessments"]:
        for item in bank["items"]:
            lid = lesson_by_skill[item["skillId"]]
            prompts[lid][bank["type"]].append(prompt_shape(item["prompt"]))
        if bank.get("application"):
            app = bank["application"]
            lid = lesson_by_skill[app["skillId"]]
            prompts[lid]["application"].append(prompt_shape(app["prompt"]))

    # Additional theorem cards count once, including cards with multiple prerequisites.
    facts = defaultdict(set)
    for card in catalog.get("flashcards", []):
        for skill in card["prerequisites"]:
            if skill in lesson_by_skill:
                facts[lesson_by_skill[skill]].add(card["id"])

    result = []
    for course in catalog["courses"]:
        cid = course["id"]
        lessons = groups[cid]
        ids = [row["id"] for row in lessons]
        outside = sorted({lesson_by_skill[k] for row in lessons for k in row["prerequisiteSkillIds"]} - set(ids))
        tasks = course.get("challenges", [])
        targets = {lesson_by_skill[k] for task in tasks for k in task["targets"]}
        guided = {row["id"] for row in lessons if "steps" in row or _guided(row)}
        numbered, varied, small = set(), set(), sum(len(row.get("steps", [])) for row in lessons)
        for row in lessons:
            lid = row["id"]
            items = prompts[lid]
            tests = [*items["review"], *items["application"]]
            previous = [*items["lesson-check"], *items["diagnostic"],
                        *(prompt_shape(ex["prompt"]) for ex in row["workedExamples"])]
            if any(shape in previous + tests[:j] for j, shape in enumerate(tests)):
                numbered.add(lid)
            elif items["lesson-check"] and items["review"] and items["application"]:
                varied.add(lid)

        result.append({
            "field": "shared courses", "id": cid, "title": course["title"],
            "outcome": course["description"], "requires": outside,
            "lessonIds": [k for row in lessons for k in keys(row)], "lessons": len(ids) + small,
            "cards": CARDS * small + sum(len(row["definitions"]) for row in lessons)
                     + len({card for lid in ids for card in facts[lid]}),
            "guidedLessons": small + len(guided),
            "missingTutorial": [lid for lid in ids if lid not in guided],
            "anchoredLessons": small + len(anchors.intersection(ids)),
            "reviewVariants": small + len(varied), "transferTasks": len(tasks),
            "targetedLessons": small + len(targets.intersection(ids)),
            "missingAnchor": [row["id"] for row in lessons if row["id"] not in anchors and "steps" not in row],
            "missingVariant": [lid for lid in ids if lid not in varied],
            "sameQuestionShape": sorted(numbered),
            "outsideTransfer": [lid for lid in ids if lid not in targets],
        })
    return result
