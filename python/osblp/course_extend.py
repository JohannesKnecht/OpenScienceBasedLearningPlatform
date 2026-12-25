"""Extend a published course: brief the author, check a whole draft at once, then install it.

The factory writes new material. This module knows what is already published. It
never removes a lesson, renumbers a card or changes an ID, so saved progress stays valid.
"""
import argparse
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path

from . import answer_checks, course_audit, course_inventory, steps, term_records
from .audit import digest
from .course_quality import delayed_practice_flags
from .curriculum import compile_workspace
from .path_terms import audit_paths, path_blocks
from .graph import prerequisite_closure
from .programs import prompt_shape

CARDS = 3
UNIT = {"id", "title", "source", "lesson", "cards", "task", "answers", "solution", "tutorial"}
NEW = UNIT | {"review", "concepts", "checks"}
CHANGE = {"text", "cards", "tutorial", "review", "concepts", "checks", "note", "opening", "corrections"}
DRAFT = {"course", "units", "revise", "challenges", "final", "ending", "goals", "sections"}
ENDING = {"lesson", "cards", "task", "solution", "challenges"}
CHECKS = "answer-checks.json"
COMPACT = "compact-lessons.json"


def dump(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


class Workspace:
    """All banks in memory. Nothing reaches the disk until save()."""
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.root = self.path.parent
        self.banks, self.raw = {}, {}
        self.manifest = self.read(self.path.name)
        self.policy = self.read(self.manifest["terminology"])

    def read(self, name):
        if name not in self.banks:
            child = (self.root / name).resolve()
            if not child.is_relative_to(self.root):
                raise ValueError("Bank paths must stay inside the manifest directory")
            self.raw[name] = child.read_text(encoding="utf-8") if child.exists() else ""
            self.banks[name] = json.loads(self.raw[name] or "{}")
        return self.banks[name]

    def compile(self):
        return compile_workspace(self.manifest, self.read, learner=True)

    def locate(self, course):
        for field, name in self.manifest["bachelor"].items():
            if course in self.read(name):
                return field, self.read(name)[course]
        raise ValueError(f"Unknown study module {course}")

    def exams(self, course):
        """The bank holding this course, or the bank for its field."""
        field = self.locate(course)[0].removeprefix("field-")
        names = self.manifest["programExams"]
        for name in names:
            if course in self.read(name):
                return self.read(name)
        return self.read(next(n for n in names if Path(n).stem == field))

    def save(self):
        changed = []
        for name, data in self.banks.items():
            text = compact_text(data) if name == COMPACT else steps.encode(data) if name in self.manifest.get("steps", {}).values() else (
                term_records.encode(data) if name in (term_records.RECORDS, term_records.LEGACY) else dump(data))
            if self.raw[name] and json.loads(self.raw[name]) == data:
                continue
            if not self.raw[name] and not data:
                continue
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text, encoding="utf-8")
            changed.append(name)
        return changed


def compact_text(data):
    return "{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(data.items())) + "\n}\n"


def gaps(course, exams, policy):
    """List exact missing evidence, so a course cannot be padded without repairing it."""
    key = course["id"]
    anchored = {c["introducedBy"] for c in policy["concepts"]}
    targeted = {t for task in exams.get(key, []) for t in task["targets"]}
    rows = {}
    for unit in course["units"]:
        lack = [name for name, missing in (
            ("tutorial", "tutorial" not in unit),
            ("review", not unit.get("review")),
            ("concepts", f"{key}:{unit['id']}" not in anchored),
            ("transfer", unit["id"] not in targeted),
            ("cards", len(unit["cards"]) < CARDS)) if missing]
        if lack:
            rows[unit["id"]] = lack
    return rows


def brief(space, course):
    """Give an author what the learner already has: lessons, terms on the path and open gaps."""
    catalog = space.compile()
    row = next(m for m in catalog["degreeModules"] if m["id"] == course)
    space.locate(course)
    graph, blocks = path_blocks(catalog)
    known = prerequisite_closure(graph)[course]
    concepts = {}
    for spec in space.policy["concepts"]:
        owner = spec["introducedBy"].split(":")[0]
        if spec["introducedBy"] in known and course in spec.get("courses", [owner]):
            concepts.setdefault(spec["introducedBy"], []).append(spec["term"])
    teachable = {b.node for b in blocks if b.teaches}
    siblings = {m["id"]: m for m in catalog["degreeModules"]}
    upstream = [key for key in siblings if key != course and key in known]
    return {
        "course": course, "title": row["title"], "outcome": row["outcome"], "requires": row["requires"],
        "lessonsToAdd": max(0, course_inventory.FLOOR - len(row["units"])),
        "gaps": gaps(row, space.exams(course) and {course: row.get("challenges", [])}, space.policy),
        "lessons": [{"id": u["id"], "title": u["title"], "lesson": u["lesson"],
                     "primer": u.get("tutorial", {}).get("primer", ""), "cards": u["cards"],
                     "task": u["task"], "review": (u.get("review") or {}).get("task", "")} for u in row["units"]],
        "closingCase": {k: row[k] for k in ("caseTitle", "lesson", "cards", "task")},
        "challenges": [{"title": c["title"], "targets": c["targets"]} for c in row.get("challenges", [])],
        "termsInScope": concepts,
        "earlierCourses": {key: [u["title"] for u in siblings[key]["units"]] for key in upstream},
        "earlierSharedLessons": sorted(k for k in known if k in teachable and ":" not in k and k not in siblings),
    }


def fields(row, allowed, needed, at):
    if not isinstance(row, dict) or set(row) - allowed or needed - set(row):
        found = set(row) if isinstance(row, dict) else set()
        raise ValueError(f"{at}: missing {sorted(needed - found)}, unexpected {sorted(found - allowed)}")


def correct(unit, pairs):
    """Replace a faulty passage of a published lesson. Its title and answers stay, and a card keeps its place and meaning."""
    out = deepcopy(unit)
    spots = [(out, k) for k in ("lesson", "task", "solution")]
    guide = out.get("tutorial") or {}
    spots += [(guide, k) for k in ("primer", "insight", "prompt", "check") if k in guide]
    spots += [(step, i) for step in guide.get("steps", []) for i in range(len(step))]
    spots += [(card, i) for card in out.get("cards", []) for i in range(len(card))]
    for old, new in pairs:
        # A whole field wins over the same words inside another one.
        hits = [(box, k) for box, k in spots if old.strip() and old == box[k]] or [(box, k) for box, k in spots if old.strip() and old in box[k]]
        if len(hits) != 1 or hits[0][0][hits[0][1]].count(old) != 1:
            raise ValueError(f"{unit['id']}: the passage “{old[:60]}” must stand in the published lesson exactly once")
        box, k = hits[0]
        box[k] = box[k].replace(old, new)
    return out


TEXT = {"primer", "lesson", "insight", "prompt", "steps", "check"}


def install(space, draft):
    """Merge the draft in memory. Existing text and card positions stay as published."""
    fields(draft, DRAFT, {"course"}, "draft")
    course = draft["course"]
    field, bank = space.locate(course)
    reviews = space.read(space.manifest["reviewProblems"])
    checks = space.read(CHECKS)
    compact = space.read(COMPACT)
    units = bank["units"]
    known = {u["id"]: u for u in units}
    listed = {}
    for spec in space.policy["concepts"]:
        listed.setdefault((spec["introducedBy"], spec["term"]), spec)

    def concept(node, rows):
        for row in rows:
            # A new guided example may define a term before the published sentence that introduced it.
            if old := listed.get((node, row["term"])):
                old["evidence"] = row["evidence"]
                continue
            new = {"term": row["term"], "aliases": row.get("aliases", []), "introducedBy": node, "evidence": row["evidence"],
                   **({"courses": row["courses"]} if "courses" in row else {})}
            space.policy["concepts"].append(new)
            listed[node, row["term"]] = new

    def verify(node, unit, rules):
        pairs = {"practice": unit, "review": reviews.get(node)}
        for kind, rule in rules.items():
            if not pairs.get(kind):
                raise ValueError(f"{node}: no {kind} problem to check")
            checks[f"{node}/{kind}"] = {"stamp": answer_checks.stamp(pairs[kind]), "check": rule}

    for row in draft.get("units", []):
        fields(row, NEW | {"after"}, NEW, f"{course}:{row.get('id')}")
        if row["id"] in known:
            raise ValueError(f"{course}: {row['id']} is already published. Use revise")
        unit = {k: deepcopy(row[k]) for k in ("id", "title", "source", "lesson", "cards", "task",
                                              "answers", "solution", "tutorial")}
        after = row.get("after")
        if after and after not in known:
            raise ValueError(f"{course}: unknown position after {after}")
        # An empty string puts the lesson in front of the course.
        units.insert(units.index(known[after]) + 1 if after else len(units) if after is None else 0, unit)
        known[row["id"]] = unit
        node = f"{course}:{row['id']}"
        reviews[node] = deepcopy(row["review"])
        concept(node, row["concepts"])
        verify(node, unit, row["checks"])
    for key, row in draft.get("revise", {}).items():
        if key not in known:
            raise ValueError(f"{course}: cannot revise unknown lesson {key}")
        node = f"{course}:{key}"
        fields(row, CHANGE, set(), node)
        unit = known[key]
        if pairs := row.get("corrections"):
            unit.update(correct(unit, pairs))
            for spec in space.policy["concepts"]:
                if spec["introducedBy"] == node:
                    for old, new in pairs:
                        spec["evidence"] = spec["evidence"].replace(old, new)
        if "tutorial" in row:
            if "tutorial" in unit:
                raise ValueError(f"{node}: a guided example is already published")
            unit["tutorial"] = deepcopy(row["tutorial"])
            left = [u for u in compact.get(course, []) if u != key]
            compact.pop(course, None)
            if left:
                compact[course] = left
        if text := row.get("text"):
            # A clearer explanation of the same facts. Tasks, answers and cards stay as learners know them.
            fields(text, TEXT, {"primer"}, node)
            if "tutorial" not in unit:
                raise ValueError(f"{node}: put the explanation into the new guided example")
            unit["lesson"] = text.get("lesson", unit["lesson"])
            unit["tutorial"].update({k: deepcopy(v) for k, v in text.items() if k != "lesson"})
        # Card positions are schedule IDs. Only new positions may be added.
        unit["cards"].extend(deepcopy(row.get("cards", [])))
        if "note" in row or "opening" in row:
            # Explain a missing term before or after the primer without touching the published wording.
            guide = unit.get("tutorial")
            if not guide or "tutorial" in row:
                raise ValueError(f"{node}: put the explanation into the new guided example")
            guide["primer"] = " ".join(filter(None, [row.get("opening"), guide.get("primer"), row.get("note")]))
        if "review" in row:
            if node in reviews:
                raise ValueError(f"{node}: a review is already published")
            reviews[node] = deepcopy(row["review"])
        concept(node, row.get("concepts", []))
        verify(node, unit, row.get("checks", {}))
    if "sections" in draft:
        bank["sections"] = deepcopy(draft["sections"])
    if ending := draft.get("ending"):
        # The case study and the published tasks in clearer words. Their titles, targets and places stay.
        fields(ending, ENDING, ENDING, f"{course}: ending")
        tasks = space.exams(course).get(course, [])
        if [set(new) for new in ending["challenges"]] != [set(old) - {"title", "targets"} for old in tasks]:
            raise ValueError(f"{course}: the ending needs a text for each published task")
        case = next(r for r in space.read(space.manifest["programs"][field]) if r["id"] == course)
        case.update({k: deepcopy(v) for k, v in ending.items() if k != "challenges"})
        for old, new in zip(tasks, ending["challenges"]):
            old.update(deepcopy(new))
    if draft.get("challenges") or draft.get("final"):
        exams = space.exams(course)
        rows = exams.setdefault(course, [])
        final = [rows.pop()] if rows else []
        if final and draft.get("final"):
            raise ValueError(f"{course}: a final problem is already published")
        rows.extend(deepcopy(draft.get("challenges", [])))
        rows.extend(final or [deepcopy(draft["final"])] if final or draft.get("final") else [])
    return course


def similar(course, limit=.86):
    """Near-duplicate prompts inside a course survive the exact and number-only checks."""
    from difflib import SequenceMatcher
    seen = []
    for unit in course["units"]:
        for kind, prompt in (("example", unit.get("tutorial", {}).get("prompt")), ("practice", unit["task"]),
                             ("review", (unit.get("review") or {}).get("task"))):
            if not prompt:
                continue
            shape = prompt_shape(prompt)
            match = SequenceMatcher(None, (), shape, autojunk=False)
            for name, other in seen:
                match.set_seq1(other)
                if match.real_quick_ratio() >= limit and match.quick_ratio() >= limit and match.ratio() >= limit:
                    yield name, f"{unit['id']}/{kind}"
            seen.append((f"{unit['id']}/{kind}", shape))


def findings(old, new, course, bank, policy):
    """Compare one course with its published version. The first failure must not hide the next ten."""
    errors, review = [], []
    published = {u["id"]: u for u in old["units"]}
    current = {u["id"]: u for u in new["units"]}
    for key, before, after in [*((k, u, current.get(k, {})) for k, u in published.items()), ("ending", old, new)]:
        was, cards = before.get("cards", []), after.get("cards", [])
        # A clearer wording stays in its place.
        if len(cards) < len(was) or any(now != card and (card in cards or now in was) for card, now in zip(was, cards)):
            errors.append(f"{key}: a published card changed position")
    for key, lack in gaps(new, {course: new.get("challenges", [])}, policy).items():
        (review if key in published else errors).append(f"{key}: missing {', '.join(lack)}")
    if len(new["units"]) < course_inventory.FLOOR:
        review.append(f"{course_inventory.FLOOR - len(new['units'])} more lessons to reach the milestone")
    added = [key for key in current if key not in published]
    errors.extend(f"{key}/{kind}: recalculate the answer or record a manual check"
                  for key in added for kind in ("practice", "review") if f"{course}:{key}/{kind}" not in bank)
    errors.extend(f"{b} repeats the form of {a}" for a, b in similar(new)
                  if {a.split("/")[0], b.split("/")[0]} & set(added))
    fresh = {key: current[key]["review"] for key in added if current[key].get("review")}
    errors.extend(f"{flag['unit']}: {flag['check']}" for flag in delayed_practice_flags([current[k] for k in fresh], fresh))
    return {"lessons": len(new["units"]), "added": added, "errors": errors, "review": review, "terms": []}


def neighbours(courses, records, policy, owner):
    """These courses and all others that quote them or rely on a term that they introduce."""
    return {*courses, *(owner[n] for n, row in records.items() if n in owner and any(owner.get(r.get("from")) in courses for r in row["terms"])),
            *(c for spec in policy["concepts"] if owner.get(spec["introducedBy"]) in courses for c in spec.get("courses", []))}


def inspect(before, after, courses, *, terms=None, hints=True, nearby=False):
    """Collect every finding for all drafts in one pass over the catalog.

    ``terms`` holds the extracted rows for each new or changed lesson. ``nearby`` leaves out the terms of courses that do not
    use these, because a change cannot reach them. A trial needs this, since the whole library takes a minute.
    """
    try:
        catalog = after.compile()
    except (ValueError, KeyError, TypeError) as error:
        return {c: {"errors": [f"compile: {error}"], "review": [], "terms": []} for c in courses}
    previous = before.compile()
    old, new = ({m["id"]: m for m in doc["degreeModules"]} for doc in (previous, catalog))
    bank = after.read(CHECKS)
    report = {c: findings(old[c], new[c], c, bank, after.policy) for c in courses}

    def add(course, kind, text):
        # A change can also disturb a later course. Report it with the first draft.
        if course in report:
            report[course][kind].append(text)
        else:
            report[courses[0]][kind].append(f"[{course}] {text}")

    for item in answer_checks.audit(catalog, bank)["issues"]:
        add(item["at"].split(":")[0], "errors", f"{item['at']}: {item['issue']}")
    lessons = term_records.Lessons(catalog)
    records, legacy = after.read(term_records.RECORDS), after.read(term_records.LEGACY)
    owner = {node: rows[0].owner for node, rows in lessons.blocks.items()}
    term_records.renew(lessons, records, terms or {})
    for node, found in (terms or {}).items():
        for item in term_records.store(lessons, records, legacy, {node: found}):
            add(owner.get(node, courses[0]), "errors", f"{node} [{item['term']}] {item['issue']}")
    open_lessons = term_records.pending(lessons, records, legacy)
    for node in open_lessons:
        report[owner[node] if owner[node] in report else courses[0]]["terms"].append(node)
    only = neighbours(set(courses), records, after.policy, owner) if nearby else None
    # An open lesson is listed above. It must not hide the faults of the others.
    for item in [x for x in term_records.audit(catalog, records, legacy, only=only)["issues"] if x["node"] not in open_lessons]:
        add(owner.get(item["node"], courses[0]), "errors", f"{item['node']} [{item['term']}] {item['issue']}")
    try:
        # One faulty row must not hide what the other new rows settle.
        settled = {**records, **{n: {"terms": r} for n, r in (terms or {}).items() if n in owner}}
        gaps_found = audit_paths(catalog, after.policy, records=settled, only=only)["errors"]
    except ValueError as error:
        add(courses[0], "errors", f"terms: {error}")
        return report
    for row in gaps_found:
        add(row["course"], "errors", f"{row['node']} {row['field']}: {row['term']} {row['reason']} ({row['context']})")
    if gaps_found:
        add(courses[0], "review", "Teaching flags are listed once the missing introductions are resolved")
        return report
    if not hints:
        return report
    known = {i["id"] for c in course_audit.analyse(previous, before.policy, before.read(term_records.RECORDS))["courses"] for i in c["inspect"]}
    for row in course_audit.analyse(catalog, after.policy, settled)["courses"]:
        for item in row["inspect"]:
            if item["id"] not in known and item["category"] != "structure":
                add(row["id"], "review", f"{item['node']} {item['rule']}: {item['evidence']}")
    return report


def from_bundle(bundle, *, challenges=(), final=None):
    """Turn a finished factory draft into an extension of its published course."""
    plan = bundle["plan"]
    concepts = {}
    for row in bundle["concepts"]:
        concepts.setdefault(row["introducedBy"], []).append({k: row[k] for k in ("term", "evidence")})
    units = []
    for unit in bundle["units"]:
        node = f"{plan['course']}:{unit['id']}"
        units.append({**deepcopy(unit), "review": bundle["reviewProblems"][node],
                      "concepts": concepts.get(node, []), "checks": bundle.get("checks", {}).get(unit["id"], {})})
    draft = {"course": plan["course"], "units": units, "goals": bundle["goals"],
             "challenges": list(bundle.get("challenges", challenges))}
    if final := bundle.get("final", final):
        draft["final"] = final
    return draft


def refresh(space, root):
    """Rebuild every tracked summary from the installed banks."""
    from .curriculum import encode_curriculum
    catalog = space.compile()
    audit = course_audit.analyse(catalog, space.policy, space.read(term_records.RECORDS))
    record = space.root / "course-inventory.json"
    result = course_inventory.snapshot(audit)
    issues = course_inventory.regressions(course_inventory.read(record), result)
    if issues:
        raise ValueError("; ".join(issues))
    record.write_text(course_inventory.encode(result), encoding="utf-8")
    (root / "docs/teaching-coverage.md").write_text(
        "\n".join(course_audit.markdown(audit, True)) + "\n", encoding="utf-8")
    (root / "frontend/src/content/curriculum.json").write_bytes(encode_curriculum(catalog))


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    ask = sub.add_parser("brief", help="Show the existing path, the open gaps and the terms in scope")
    ask.add_argument("workspace", type=Path)
    ask.add_argument("course")
    ask.add_argument("--out", type=Path)
    convert = sub.add_parser("convert", help="Turn a finished factory draft into an extension")
    convert.add_argument("bundle", type=Path)
    convert.add_argument("--out", type=Path, required=True)
    for name, text in (("check", "Report every problem without writing"), ("apply", "Install a passing draft")):
        action = sub.add_parser(name, help=text)
        action.add_argument("workspace", type=Path)
        action.add_argument("draft", type=Path, nargs="+")
        action.add_argument("--terms", type=Path, help="Extracted rows for each new or changed lesson")
        action.add_argument("--evidence", type=Path, help="Look up unsettled terms in earlier lessons and write them here")
        action.add_argument("--packet", type=Path, help="Write the lessons that still need an extraction here")
    sub.choices["apply"].add_argument("--reviewed", action="store_true",
                                      help="Confirm that you inspected every item listed under review")
    args = cli.parse_args(argv)
    try:
        if args.action == "brief":
            text = dump(brief(Workspace(args.workspace), args.course))
            args.out.write_text(text, encoding="utf-8") if args.out else print(text, end="")
            return
        if args.action == "convert":
            args.out.write_text(dump(from_bundle(json.loads(args.bundle.read_text(encoding="utf-8")))),
                                encoding="utf-8")
            return
        before, after = Workspace(args.workspace), Workspace(args.workspace)
        drafts = [json.loads(p.read_text(encoding="utf-8")) for p in args.draft]
        courses = [install(after, draft) for draft in drafts]
        if len(set(courses)) != len(courses):
            raise ValueError("Give one draft per course")
        rows = json.loads(args.terms.read_text(encoding="utf-8")) if args.terms else {}
        # The hints cost more time than all other checks together. Nobody needs them again after the review.
        report = inspect(before, after, courses, terms=rows, hints=not getattr(args, "reviewed", False))
        lessons = term_records.Lessons(after.compile()) if args.packet or args.evidence else None
        if args.evidence:
            args.evidence.write_text(dump(term_records.look_up(lessons, rows)), encoding="utf-8")
        if args.packet and any(r["terms"] for r in report.values()):
            args.packet.write_text(term_records.packet(lessons, [n for r in report.values() for n in r["terms"]]),
                                   encoding="utf-8")
        print(dump(report), end="")
        if any(r["errors"] for r in report.values()):
            raise SystemExit(1)
        if args.action == "apply":
            if any(r["terms"] for r in report.values()):
                raise ValueError("Extract the terms of every lesson listed under terms, then pass them with --terms")
            if any(r["review"] for r in report.values()) and not args.reviewed:
                cli.error("Inspect the review items, then repeat with --reviewed")
            goals = after.root.parent / "examples/course-authoring/goals"
            for draft in drafts:
                if "goals" in draft and goals.is_dir():
                    (goals / f"{draft['course']}.json").write_text(dump(draft["goals"]), encoding="utf-8")
            after.save()
            refresh(after, after.root.parent)
    except (OSError, KeyError, TypeError, ValueError, StopIteration) as error:
        cli.exit(1, f"Course extension failed: {error}\n")


if __name__ == "__main__":
    main()
