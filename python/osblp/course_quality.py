"""Audit a whole workspace against authored transfer tasks. Offline by default."""
import argparse
import json
from pathlib import Path
import re

from .cards import validate_prompt
from .course_review import _load_under, lesson_items, load_courses
from .course_studio import audit_loaded, prompt_shape
from .course_terms import term_reporter
from .course_text import glued, texts
from .graph import prerequisite_closure
from .language import load_nlp, parse_texts
from .programs import recall_flags


def challenge_path(targets, ancestors):
    """Include just the dependencies of the terminal skills, across courses."""
    return set(targets).union(*(ancestors[key] for key in targets))


def module_repetitions(modules, nlp):
    """Compare entire prompts and teaching passages, without assuming a shared glossary."""
    fields = {}
    for row in modules:
        key = row["id"]
        for field in ("lesson", "task", "solution"):
            fields[f"module:{key}:{field}"] = row[field]
        for i, (front, *_) in enumerate(row["cards"], 1):
            fields[f"module:{key}:{i}"] = front
    seen = {}
    for field, doc in zip(fields, parse_texts(nlp, fields.values()), strict=True):
        # Preserve numeric inputs, operators and case-sensitive symbols.
        signature = tuple(t.lemma_.casefold() if t.text.isalpha() and len(t.text) > 1
                          and not t.text.isupper() else t.text for t in doc if not t.is_space)
        if signature in seen:
            yield {"item": field, "similarTo": seen[signature], "check": "repeated module text after lemmatization"}
        else:
            seen[signature] = field


def _statements(lines):
    """Compare prose, ignoring line wraps, markup and numeric substitutions."""
    for text in lines:
        # Ignore sentence punctuation inside code or math, keeping the operations.
        text = re.sub(r"`[^`]*`|\$\$.*?\$\$|\$[^$]*\$",
                      lambda m: re.sub(r"[.!?](?=\s)", " ", m[0]), text, flags=re.S)
        for part in re.split(r"(?<=[.!?])\s+", text.strip()):
            if not part.endswith("?") and (shape := prompt_shape(part.replace("-", "−"))):
                yield tuple(shape)


def _plain(text):
    # Preserve case and mathematical operators when comparing actual answers.
    return " ".join(text.replace("`", "").replace("$", "").split()).strip(" .")


def _section_flags(row):
    """Check observable omissions, without guessing whether an argument is true."""
    example, small = row.get("example", {"steps": []}), "example" not in row
    definitions = row["definitions"]
    if not small:
        borrowed = [row["objective"], row["introduction"], example["prompt"], *example["steps"]]
        borrowed.extend(d["meaning"] for d in definitions)
        unique = set(_statements(row["explanation"])) - set(_statements(borrowed))
        if len(unique) < 2:
            yield "explanation", "teach at least two distinct statements before the worked example"

    # Review-only lessons can introduce no terms. An explicit naming statement
    # with no definitions, however, leaves the new vocabulary out of retrieval.
    if not definitions and any(re.search(r"\b(?:is called|is defined as|we call)\b", line, re.I)
                               for line in row.get("explanation", [])):
        yield "definitions", "add a recall card for explicitly introduced vocabulary"
    for i, definition in enumerate(definitions, 1):
        term = _plain(definition["term"]).casefold()
        answer = _plain(definition.get("answer", definition["meaning"])).casefold()
        cue = _plain(definition.get("question", "")).casefold()
        if term == answer and re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", cue):
            yield f"definitions:{i}", "recall cue supplies the term used as its answer"

    seen = set()
    for i, (frame, step) in enumerate(zip(example.get("trace", []), example["steps"]), 1):
        action, label, result, other = (_plain(frame[k]) for k in ("instruction", "label", "result", "alternative"))
        if result == other:
            yield f"example.trace:{i}", "prediction choices display the same value"
        reason = _plain(step)
        bare = re.sub(r"^(?:the )?(?:correct )?(?:answer|result)(?: is|:) ", "", reason, flags=re.I)
        if reason in (action, label, f"{label}: {result}") or bare == result or reason == result:
            yield f"example.steps:{i}", "give a reason beyond the action or its answer"
        signature = (action, label, result, reason)
        if signature in seen:
            yield f"example.trace:{i}", "repeated guided prediction and reason"
        seen.add(signature)


def teaching_flags(rows):
    """Flag omitted retrieval and repeated prose or exercises across lessons."""
    def words(text):
        return re.findall(r"\w+", text.casefold())

    seen = {}
    for row in rows:
        key = row["id"]
        for field, check in _section_flags(row):
            yield {"lesson": key, "field": field, "check": check}
        # A lesson in small steps asks for a prediction on every screen.
        if "example" in row and not row["example"].get("trace"):
            yield {"lesson": key, "check": "no guided prediction in worked example"}
        if "application" not in row:
            yield {"lesson": key, "check": "missing written application"}
        # Match a complete objective repeated as the opening of a teaching paragraph.
        objective = words(row["objective"])
        for i, line in enumerate(row.get("explanation", []), 1):
            if len(objective) >= 6 and words(line)[:len(objective)] == objective:
                yield {"lesson": key, "field": f"explanation:{i}", "check": "restates objective"}
        for role, item in {**({"example": row["example"]} if "example" in row else {}), **lesson_items(row)}.items():
            shape = tuple(prompt_shape(item["prompt"]))
            if "#" not in shape or len(shape) < 8:
                continue
            location = f"{key}/{role}"
            if shape in seen:
                yield {"item": location, "similarTo": seen[shape], "check": "numeric variant"}
            else:
                seen[shape] = location


def delayed_practice_flags(units, variants):
    """Check that the next attempt tests a fresh decision after guided practice."""
    for unit in units:
        # Legacy lessons are tracked in compact-lessons.json until expanded.
        if "tutorial" not in unit:
            continue
        key = unit["id"]
        review = variants.get(key)
        if not review:
            yield {"unit": key, "check": "guided lesson has no separate delayed problem"}
            continue
        # At review time, the learner has no access to the worked example.
        if re.search(r"\b(?:as (?:shown |seen |used )?(?:above|earlier|before)|"
                     r"the (?:stated|previous) (?:[\w-]+ )?(?:convention|example|solution)|"
                     r"from the (?:example|lesson|previous exercise))\b", review["task"], re.I):
            yield {"unit": key, "check": "state the assumptions in the delayed problem itself"}
        for kind, task in (("practice", unit["task"]), ("example", unit["tutorial"]["prompt"])):
            if prompt_shape(task) == prompt_shape(review["task"]):
                yield {"unit": key, "check": f"delayed problem repeats the {kind} or changes only numbers"}


def fact_flags(rows, cards):
    """Enforce the public catalog's first-card identities without constraining other hosts."""
    bank = {card["id"]: card for card in cards}
    for row in rows:
        uid = row["id"]
        key = f"fact-{uid}"
        fact = bank.get(key)
        if not fact:
            yield {"card": key, "check": "give the first fact this stable ID before numbering any extra cards"}
        elif fact["kind"] != "theorem" or fact["prerequisites"] != [uid]:
            yield {"card": key, "check": f"attach a theorem card to {uid} alone"}
        elif fact["front"] in {d.get("question") for d in row["definitions"]}:
            yield {"card": key, "check": "ask for a fact distinct from the definition"}
    for card in cards:
        try:
            validate_prompt(card["kind"], card["front"], source_language=card.get("sourceLanguage"),
                            target_language=card.get("targetLanguage"))
        except ValueError as exc:
            yield {"card": card["id"], "check": str(exc)}


def table_flags(rows):
    """A sentence on the first or the last line of a table breaks the table on the screen."""
    for row in rows:
        for text in texts({k: v for k, v in row.items() if k not in ("id", "source")}):
            for line in glued(text):
                yield {"lesson": row["id"], "check": "a sentence stands on a line of a table", "text": line[:160]}


def audit_workspace(path, *, nlp=None, require_facts=False):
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
    if require_facts:
        flags.extend(fact_flags(rows.values(), cards))
    result["cards"] = len(cards) + sum(len(row["definitions"]) for row in rows.values())
    if "programs" in manifest:
        # load_courses already compiled the banks, validating all cards in context.
        modules = [row for file in manifest["programs"].values() for row in _load_under(root, file)]
        result["degreeModules"] = len(modules)
        expansions = {key: course for file in manifest.get("bachelor", {}).values()
                      for key, course in _load_under(root, file).items()}
        units = [{**unit, "id": f'{key}:{unit["id"]}'}
                 for key, course in expansions.items() for unit in course["units"]]
        result["taughtCourses"] = len(expansions)
        result["courseUnits"] = len(units)
        variants = _load_under(root, manifest["reviewProblems"]) if manifest.get("reviewProblems") else {}
        result["reviewVariants"] = len(variants)
        small = {f"{key}:{unit}" for key, file in manifest.get("steps", {}).items() for unit in _load_under(root, file)}
        result["guidedUnits"] = sum("tutorial" in u or u["id"] in small for u in units)
        flags.extend(delayed_practice_flags(units, variants))
        flags.extend(table_flags(units))
        modules.extend(units)
        result["moduleCards"] = sum(len(row["cards"]) for row in modules)
        result["cards"] += result["moduleCards"]
        if nlp is not None:
            flags.extend(module_repetitions(modules, nlp))
            result["moduleNlp"] = {"questions": result["moduleCards"], "tasks": len(modules),
                                   "lessons": len(modules), "solutions": len(modules)}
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
            "predictions": sum(len(row.get("example", {}).get("trace", [])) for row in bank),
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
    if "degreeModules" in report:
        yield (f"Checked {report['degreeModules']} programme cases and "
               f"{report['courseUnits']} units in {report['taughtCourses']} courses with "
               f"{report['moduleCards']} recall cards.")
    if "moduleNlp" in report:
        counts = ", ".join(f"{count} {key}" for key, count in report["moduleNlp"].items())
        yield f"The NLP scan compared {counts} for repeated wording."
    if report.get("courseUnits"):
        yield f"Guided lessons: {report['guidedUnits']} of {report['courseUnits']}."
    if report.get("reviewVariants"):
        yield f"Independent delayed problem variants: {report['reviewVariants']}."
    yield f"Recall cards checked: {report['cards']}."
    yield f"Items to inspect: {len(report['flags'])}. Coverage checks cannot establish subject correctness."
    for flag in report["flags"]:
        yield "- `" + json.dumps(flag, ensure_ascii=False).replace("`", "'") + "`"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    parser.add_argument("--require-facts", action="store_true",
                        help="Check direct recall prompts and require a fact-<lesson ID> card for each shared lesson")
    parser.add_argument("--strict", action="store_true", help="Exit 1 for unresolved review flags")
    parser.add_argument("--spacy", choices=("en", "de"), help="Also check inflected forms locally")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--markdown", action="store_true", help="Print a concise summary for CI")
    mode.add_argument("--impact", metavar="LESSON", help="Show immediate links and affected transfer tasks")
    args = parser.parse_args()
    try:
        report = audit_workspace(args.workspace, nlp=load_nlp(args.spacy) if args.spacy else None,
                                 require_facts=args.require_facts)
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
