"""Build a whole course from one command. Models answer request files, this module checks every reply.

start DIR WORKSPACE COURSE   collect what is published and what the learner already knows
next DIR                     check the new replies and write every request that is now possible
queue WORKSPACE              list the courses that still need a run, foundations first
links DIR                    check that the source articles in draft.json exist
run DIR... --agent CMD       repeat `next` for one or more courses and answer the requests with a command
line LIST RUNS WORKSPACE     the same for a list of courses. The next one starts when another is ready

A request is a complete Markdown prompt. It names the file for its reply. Its name carries a digest of
the input, so a stopped run resumes and a changed prompt or draft asks again. `next` ends with
draft.json and rows.json for `course_extend apply`.
"""
import argparse
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from copy import deepcopy
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

from . import answer_checks, term_records
from .audit import digest
from .course_builder import identifier
from .course_extend import CARDS, TEXT, Workspace, brief, correct, dump, install, similar
from .graph import prerequisite_closure
from .path_terms import audit_paths, normalize, phrase, token_line
from .course_mend import UNCLEAR, Mending
from .course_text import CODE, TABLE, fail, style, tables, texts, tidy, without_longer, words
from .programs import prompt_shape, recall_flags, validate_review, validate_tutorial, validate_unit
from .recall_checks import _leak

PROMPTS = Path(__file__).parents[2] / "factory/prompts"
ATTEMPTS, ROUNDS, TERM_ROUNDS, NEAR = 5, 3, 7, 60
READERS = max(1, (os.cpu_count() or 2) // 2)  # So many courses are read at once. The other half of the computer stays free.
# A correction needs the rules and the last reply. These parts would only make it dearer.
WIDE = {"What the learner knew before the course", "Outline of the whole course", "Earlier lessons of the course"}
ENTRY = "reads everyday English and remembers nothing from school"
UNIT = {"id", "title", "source", "lesson", "cards", "task", "answers", "solution", "tutorial", "review", "checks"}
CHANGE = {"cards", "tutorial", "review", "checks", "corrections"}
LIMITS = {"shorten or split the question": ". It may have 24 words", "keep one answer and move examples into the lesson":
          ". Write one sentence of at most 18 words without “such as” or “for example”"}


class Pending(Exception):
    """A reply is missing. Everything that does not depend on it goes on."""


class Run(Mending):
    def __init__(self, root):
        self.root = Path(root)
        self.scope = json.loads((self.root / "scope.json").read_text(encoding="utf-8"))
        self.course = self.scope["course"]
        self.waiting, self.open = [], []

    # Requests and replies

    def ask(self, name, prompt, data, check, draft=None, rest=None):
        """Return a reply that passes its checks. Soft findings get one revision.

        Some steps only improve a finished text. If every attempt fails there, `rest` picks what to use of the last reply,
        and the course goes on."""
        # A run keeps the prompts it started with, so the factory can improve meanwhile.
        folder = self.root / "prompts"
        body = (own if (own := folder / f"{prompt}.md").exists() else PROMPTS / own.name).read_text(encoding="utf-8")
        key, faults, last, shown = digest([body, data, draft])[:10], None, None, False
        # An accepted reply stays accepted. A changed rule must not order finished work again.
        mark = self.root / "accepted" / f"{name}-{key}.json"
        if mark.exists():
            row = json.loads(mark.read_text(encoding="utf-8"))
            if (reply := self.root / "replies" / row["reply"]).exists():
                self.open.extend(row["open"])
                value = json.loads(reply.read_text(encoding="utf-8"))
                return tidy(value) if self.scope.get("tidy") else value
        for attempt in range(ATTEMPTS):
            stem = f"{name}-{key}" + (f"-{attempt + 1}" if attempt else "")
            reply = (self.root / "replies" / f"{stem}.json").resolve()
            source = last or draft and self.keep(f"{name}-{key}-draft", draft)
            if not reply.exists():
                self.request(stem, body, data, reply, source, faults)
                raise Pending
            try:
                value = json.loads(reply.read_text(encoding="utf-8"))
                value = tidy(value) if self.scope.get("tidy") else value
                hard, soft = check(value)
            except (ValueError, KeyError, TypeError, AttributeError, IndexError) as error:
                value, hard, soft = None, [f"{type(error).__name__}: {error}"], []
            # The settling of all terms decides about early uses with the final text. They need no revision of their own.
            if not hard and (shown or all("Reword it unless" in x for x in soft)):
                left = [f"{name}: {x}" for x in soft if "Reword it unless" not in x]
                mark.parent.mkdir(exist_ok=True)
                mark.write_text(json.dumps({"reply": reply.name, "open": left}, ensure_ascii=False), encoding="utf-8")
                self.open.extend(left)
                return value
            shown = shown or bool(soft)
            faults, last = (hard, soft), reply
        if rest:
            self.open.append(f"{name}: no valid reply after {ATTEMPTS} attempts. {' '.join(faults[0])}")
            return rest(value or {})
        raise ValueError(f"{name}: no valid reply after {ATTEMPTS} attempts: {faults}")

    def keep(self, stem, value):
        path = (self.root / "requests" / f"{stem}.json").resolve()
        if not path.exists():
            path.write_text(dump(value), encoding="utf-8")
        return path

    def request(self, stem, body, data, reply, source, faults):
        parts = [body.strip(), "# Data"]
        for title, value in data.items():
            if faults and title in WIDE:
                continue
            parts.append(f"## {title}\n\n" + (value if isinstance(value, str) else
                         "```json\n" + json.dumps(value, ensure_ascii=False, indent=1) + "\n```"))
        if source and not faults:
            parts.append(f"# Draft\n\nThe current draft is in `{source}`.")
        if faults:
            parts.append("# Correct your last reply\n\nYour last reply is in "
                         f"`{source}`. Copy it to the reply path, correct the points below there and keep the rest.\n\n"
                         + "\n".join(f"- {x}" for x in faults[0])
                         + ("\n\nThese points may be fine. Change them only where they are justified.\n\n"
                            + "\n".join(f"- {x}" for x in faults[1]) if faults[1] else ""))
        parts.append(f"# Where to write\n\nWrite only the JSON reply to `{reply}`. Make sure that it parses. "
                     "Do not read other files of the project or of this run. Answer with one short line when you are done.")
        path = self.root / "requests" / f"{stem}.md"
        path.write_text("\n\n".join(parts) + "\n", encoding="utf-8")
        self.waiting.append(path.resolve())

    def each(self, items, action):
        """Try every item, so that all independent requests are written at once."""
        done, missing = [], False
        for item in items:
            try:
                done.append(action(item))
            except Pending:
                missing = True
        if missing:
            raise Pending
        return done

    # Stage 1: the plan

    def plan(self):
        published = [u["id"] for u in self.scope["published"]]
        data = {"Course": self.scope["about"], "What the learner already knows": self.scope["entry"],
                "Published lessons": [{k: u[k] for k in ("id", "title", "lesson", "task")} for u in self.scope["published"]]}
        if self.scope.get("aims"):
            data["How the course ends"] = self.scope["ending"]
        size = self.scope.get("size")
        if size:
            data["Size"] = f"About {size} lessons."

        def check(reply):
            errors, soft, seen = [], [], []
            titles = set()
            for module in reply["modules"]:
                identifier(module["id"])
                if not module["title"].strip() or not module["decision"].strip():
                    errors.append(f"{module['id']}: give a title and a decision")
                if not 3 <= len(module["lessons"]) <= 9:
                    errors.append(f"{module['id']}: {len(module['lessons'])} lessons. Use 4 to 8")
                for row in module["lessons"]:
                    identifier(row["id"])
                    if row["id"] in seen or row["title"].casefold() in titles:
                        errors.append(f"{row['id']}: repeated ID or title")
                    errors.extend(f"{row['id']}: {p} is not an earlier lesson" for p in row["after"] if p not in seen)
                    if not all(row[k].strip() for k in ("title", "task", "new")):
                        errors.append(f"{row['id']}: empty field")
                    if bool(row.get("published")) != (row["id"] in published):
                        errors.append(f"{row['id']}: published is wrong")
                    seen.append(row["id"])
                    titles.add(row["title"].casefold())
            if [x for x in seen if x in published] != published:
                errors.append(f"keep every published lesson in this order: {published}")
            if size and not 0.75 * size <= len(seen) <= 1.3 * size:
                errors.append(f"the plan has {len(seen)} lessons. Plan about {size}")
            return errors, soft

        first = self.ask("plan", "plan", data, check)
        review = self.ask("plan-review", "plan-review", {**data, "Plan": first}, lambda r: fail(
            [] if isinstance(r["faults"], list) and all({"where", "problem", "fix"} <= set(x) for x in r["faults"])
            else ["give where, problem and fix for each fault"]))
        if not review["faults"]:
            return first["modules"]
        return self.ask("plan-final", "plan", {**data, "Faults that a separate reviewer found in the draft":
                        review["faults"]}, check, first)["modules"]

    # Stage 2: the glossary

    def glossary(self, modules):
        rows = [row for m in modules for row in m["lessons"]]
        order = [row["id"] for row in rows]
        old = {u["id"]: u for u in self.scope["published"]}
        known = {t.casefold() for t in self.scope["terms"]}
        data = {"Course": self.scope["about"], "Terms known before the course": ", ".join(self.scope["terms"]),
                "Plan": [{k: row[k] for k in ("id", "title", "task", "new")} | (
                    {"published": {k: old[row["id"]][k] for k in ("primer", "lesson", "task", "solution", "explained")}}
                    if row["id"] in old else {}) for row in rows]}

        def check(reply):
            errors, soft, seen = [], [], []
            if list(reply) != order:
                errors.append(f"List every lesson once in this order. Wrong: {sorted(set(order) ^ set(reply))[:20]}")
            for key in order:
                for item in reply.get(key, []):
                    if set(item) - {"term", "aliases", "sentence"}:
                        errors.append(f"{key}: unexpected field in {item['term']}")
                    term, line = item["term"].casefold(), item["sentence"]
                    if term in {t for t, *_ in seen}:
                        errors.append(f"{key}: {term} is already explained")
                    if term in known:
                        soft.append(f"{key}: {term} is known before the course. Keep it only for a different meaning")
                    if term_records.locate(item, line) is None:
                        errors.append(f"{key}: the sentence for {term} does not contain the term or an alias")
                    published = key in old and line in old[key]["primer"] + "\n" + old[key]["lesson"]
                    if not published:
                        if words(line) > 28 or words(line) < 4 or not line.endswith("."):
                            errors.append(f"{key}: use one full sentence of 4 to 22 words for {term}")
                        errors.extend(f"{key}/{term}: {x}" for x in style(line))
                    seen.append((term, key, item))
            for i, (_, key, item) in enumerate(seen):
                for term, later, other in seen[i + 1:]:
                    # The sentences of one lesson stand together, so their order inside it matters less.
                    if later != key and len(term) > 3 and term_records.locate(other, item["sentence"]) is not None \
                            and term not in item["term"].casefold():
                        soft.append(f"{key}: the sentence for {item['term']} uses {term}, explained later in {later}")
            for key, unit in old.items():
                if not reply.get(key) and not unit["explained"]:
                    errors.append(f"{key}: list at least one term that this published lesson explains")
            return errors, soft

        return self.ask("glossary", "glossary", data, check)

    # Stage 3: write, solve and repair each module

    def check_module(self, module, glossary, limits=(40, 170), facts=False):
        """With `facts` the author only notes what a new lesson says. Its texts follow after the first test."""
        old = {u["id"]: u for u in self.scope["published"]}
        fresh = [r["id"] for r in module["lessons"] if r["id"] not in old]
        repair = {r["id"]: old[r["id"]]["gaps"] for r in module["lessons"] if r["id"] in old}
        cues = set(self.scope["cues"])

        def problems(at, unit, tutorial, review, checks, shown=None):
            errors = []
            if review:
                validate_review(at, review)
            if tutorial:
                validate_tutorial(at, {**unit, "tutorial": tutorial, **({"review": review} if review else {})})
            for kind, item in (("practice", unit), ("review", review or shown)):
                if kind in checks and (issue := answer_checks.mismatch(checks[kind], item["answers"])):
                    errors.append(f"{at}/{kind}: {issue}")
            return errors

        def cards(at, rows, first):
            shown = [{"id": f"{at} card {i}", "kind": "theorem", "front": q, "back": a}
                     for i, (q, a) in enumerate(rows, first)]
            errors = [f"{f['card']}: {f['check']}{LIMITS.get(f['check'], '')}" for f in recall_flags([], shown)]
            for c in shown:
                if _leak(c["front"], c["back"]):
                    errors.append(f"{c['id']}: the question already gives the answer")
                if " ".join(c["front"].casefold().split()) in cues:
                    errors.append(f"{c['id']}: another lesson asks the same question")
            return errors

        def check(reply):
            errors, soft = [], []
            if [u["id"] for u in reply["units"]] != fresh:
                errors.append(f"units must be exactly {fresh}")
            for unit in reply["units"]:
                at = unit["id"]
                if set(unit) != UNIT:
                    errors.append(f"{at}: missing {sorted(UNIT - set(unit))}, unexpected {sorted(set(unit) - UNIT)}")
                    continue
                try:
                    core = {k: unit[k] for k in UNIT - {"review", "checks"}}
                    list(validate_unit(self.course, core))
                    if set(unit["checks"]) != {"practice", "review"} or ("primer" in unit["tutorial"]) == facts:
                        raise ValueError(f"{at}: give {'no' if facts else 'a'} primer and checks for practice and review")
                    errors += problems(at, core, unit["tutorial"], unit["review"], unit["checks"])
                except ValueError as error:
                    errors.append(str(error))
                    continue
                if len(unit["cards"]) != CARDS:
                    errors.append(f"{at}: give exactly {CARDS} cards")
                errors += cards(at, unit["cards"], 1)
                errors += [f"{at}: {x}" for x in style({k: v for k, v in unit.items() if k != "answers"})]
                for item in [] if facts else glossary[at]:
                    found = unit["tutorial"]["primer"].find(item["sentence"])
                    use = term_records.locate(item, without_longer(item, glossary[at], unit["tutorial"]["primer"]))
                    if found < 0 or unit["tutorial"]["primer"].count(item["sentence"]) != 1:
                        errors.append(f"{at}: the primer needs this sentence once word for word: {item['sentence']}")
                    elif use is not None and use < found:
                        errors.append(f"{at}: the primer uses {item['term']} before the sentence that explains it")
                if not limits[0] <= words(unit["lesson"]) <= limits[1]:
                    errors.append(f"{at}: the lesson has {words(unit['lesson'])} words. Use {limits[0] + 10} to {limits[1] - 20}")
            revise = reply.get("revise", {})
            for key, gaps in repair.items():
                need = {g for g in gaps if g in ("cards", "tutorial", "review")}
                row = revise.get(key, {})
                if set(row) - CHANGE or need - set(row) or set(row) - need - {"checks", "corrections"}:
                    errors.append(f"revise {key}: give exactly {sorted(need)} and checks. Change published text only through corrections")
                    continue
                review = row.get("review")
                try:
                    unit = {k: v for k, v in correct(old[key], row.get("corrections", [])).items()
                            if k in ("lesson", "task", "answers", "solution")}
                    if "tutorial" in row and "primer" not in row["tutorial"]:
                        raise ValueError(f"{key}: `tutorial` needs a `primer`, an easy introduction, next to its steps")
                    errors += problems(key, unit, row.get("tutorial"), review, row.get("checks", {}), old[key]["review"])
                except ValueError as error:
                    errors.append(str(error))
                if "review" in need and "review" not in row.get("checks", {}):
                    errors.append(f"revise {key}: give a check for the review")
                if "cards" in need and len(old[key]["cards"]) + len(row["cards"]) < CARDS:
                    errors.append(f"revise {key}: together with the published cards give {CARDS}")
                errors += cards(key, row.get("cards", []), len(old[key]["cards"]) + 1)
                errors += [f"revise {key}: {x}" for x in style(row)]
            if set(revise) - set(repair):
                errors.append(f"revise: unknown {sorted(set(revise) - set(repair))}")
            aimed = set()
            for i, row in enumerate(reply["challenges"], 1):
                if set(row) != {"title", "targets", "task", "checks"} or len(row["checks"]) < 2 or len(row["targets"]) < 2:
                    errors.append(f"transfer {i}: needs title, two or more targets, task and two or more checks")
                    continue
                aimed |= set(row["targets"])
                errors += [f"transfer {i}: {x}" for x in style(row)]
            goal = {r["id"] for r in module["lessons"] if r["id"] in fresh or "transfer" in repair.get(r["id"], [])}
            if goal - aimed:
                errors.append(f"no transfer task targets {sorted(goal - aimed)}")
            if aimed - set(self.order[:self.order.index(module["lessons"][-1]["id"]) + 1]):
                errors.append("a transfer task targets a later or unknown lesson")
            fresh_units = [{**u, "review": u.get("review")} for u in reply["units"]]
            errors += [f"{b} repeats the form of {a}" for a, b in similar({"units": fresh_units})]
            later = self.order[self.order.index(module["lessons"][-1]["id"]) + 1:]
            soft += self.early(reply["units"], glossary, later)
            return errors, soft

        return check

    def early(self, units, glossary, later):
        """Terms that a later lesson explains. Everyday uses are fine, so a person or model decides."""
        rows = [(key, item) for key in later for item in glossary[key] if len(item["term"]) > 3]
        for unit in units:
            seen = "\n".join(texts({k: v for k, v in unit.items() if k != "answers"}))
            for key, item in rows:
                if term_records.locate(item, seen) is not None:
                    yield f"{unit['id']}: uses “{item['term']}” before {key} explains it. Reword it unless it is everyday language"

    def module(self, module, glossary):
        old = {u["id"]: u for u in self.scope["published"]}
        ids = [r["id"] for r in module["lessons"]]
        start = self.order.index(ids[0])
        lessons = []
        for row in module["lessons"]:
            entry = {**{k: row[k] for k in ("id", "title", "task", "new", "after")}, "glossary": glossary[row["id"]]}
            if row["id"] in old:
                unit = old[row["id"]]
                entry["published"] = {k: unit[k] for k in ("primer", "lesson", "cards", "task", "answers", "solution")}
                entry["missing"] = [g for g in unit["gaps"] if g in ("cards", "tutorial", "review", "transfer")]
            lessons.append(entry)
        outline = self.outline(self.rows, start, lambda r: f"{r['id']}: {r['title']}", "New: ")
        return {"Course": self.scope["about"], "What the learner knew before the course": self.scope["entry"],
                "Known terms": ", ".join([*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in glossary[k])]),
                "Outline of the whole course": "\n".join(outline), "Module": {"title": module["title"], "decision": module["decision"]},
                "Lessons": lessons}

    def outline(self, rows, start, name, mark=""):
        """Numbered lessons. Far from the module only the names, because each request pays for the whole list."""
        far = NEAR if self.scope.get("short") else len(self.rows)
        return [f"{i}. {name(r)}. {mark}{r['new']}" if abs(i - 1 - start) <= far else f"{i}. {name(r)}" for i, r in enumerate(rows, 1)]

    def blind(self, module, reply, glossary, wanted, only=None):
        """The learner's view without answers, solutions or checks. `only` names the lessons to show."""
        old = {u["id"]: u for u in self.scope["published"]}
        fresh = {u["id"]: u for u in reply["units"]}
        rows = []
        for row in [r for r in module["lessons"] if only is None or r["id"] in only]:
            key = row["id"]
            change = reply.get("revise", {}).get(key, {})
            unit = fresh.get(key) or correct(old[key], change.get("corrections", []))
            guide = {**(change.get("tutorial") or unit.get("tutorial") or {}), **change.get("text", {})}
            review = change.get("review") or unit.get("review")
            rows.append({"lesson": key, "title": unit["title"], "primer": guide.get("primer", ""),
                         "text": guide.get("lesson") or unit["lesson"],
                         **{k: guide[k] for k in ("insight", "prompt", "steps", "check") if k in guide},
                         "cards": unit["cards"] + change.get("cards", []) if key in fresh or change.get("cards") or only else [],
                         "practice": unit["task"], "review": review and review["task"]})
        start = self.order.index(module["lessons"][0]["id"])
        outline = self.outline(self.rows[:start], start, lambda r: r["title"])
        return {"Course": self.scope["about"], "What the learner knew before the course": self.scope["entry"],
                "Known terms": ", ".join([*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in glossary[k])]),
                "Earlier lessons of the course": "\n".join(outline) or "none", "Lessons": rows,
                "Transfer tasks": reply["challenges"], "Tasks to solve": wanted}

    def compare(self, module, reply, solved, keys=None):
        old = {u["id"]: u for u in self.scope["published"]}
        keys = dict(keys or {})
        for unit in reply["units"]:
            keys[f"{unit['id']}/practice"], keys[f"{unit['id']}/review"] = unit["answers"], unit["review"]["answers"]
        for key in (r["id"] for r in module["lessons"] if r["id"] in old):
            keys[f"{key}/practice"] = old[key]["answers"]
            review = reply.get("revise", {}).get(key, {}).get("review") or old[key]["review"]
            if review:
                keys[f"{key}/review"] = review["answers"]
        for at, answer in solved["answers"].items():
            if not agrees(answer, keys[at]):
                yield f"{at}: the reviewer answered “{answer}”, the key says “{keys[at][0]}”"
        for row in solved["faults"]:
            yield f"{row['lesson']} {row['where']}: {row['problem']} Suggested: {row['fix']}"

    def wanted(self, reply, before=None):
        """Every new or changed task. An unchanged one was already solved."""
        done = {u["id"]: u for u in before["units"]} if before else {}
        out = [f"{u['id']}/{kind}" for u in reply["units"] if u != done.get(u["id"]) for kind in ("practice", "review")]
        past = (before or {}).get("revise", {})
        for key, row in reply.get("revise", {}).items():
            if row != past.get(key):
                out += [f"{key}/{kind}" for kind, field in (("practice", "corrections"), ("review", "review")) if row.get(field)]
        return out

    def finish(self, module, reply, glossary, crossed):
        """Solve blind, repair and solve again until nothing is disputed."""
        check, before = self.check_module(module, glossary), None
        name = module["id"]
        for turn in range(1, ROUNDS + 1):
            wanted = self.wanted(reply, before)
            changed = wanted or before is None or reply["challenges"] != before["challenges"]
            found = list(crossed) if turn == 1 else []
            if changed:
                def solved_check(r, wanted=wanted):
                    if set(r["answers"]) != set(wanted):
                        return fail([f"answer exactly these tasks: {wanted}"])
                    return fail([] if all({"lesson", "where", "problem", "fix"} <= set(x) for x in r["faults"])
                                else ["give lesson, where, problem and fix for each fault"])
                solved = self.ask(f"{name}-solve-{turn}", "solve", self.blind(module, reply, glossary, wanted), solved_check)
                found += list(self.compare(module, reply, solved))
            if not found:
                return reply
            data = {**self.module(module, glossary), "Findings": [f"{i}. {x}" for i, x in enumerate(found, 1)]}

            def repaired(r, count=len(found)):
                hard, soft = check(r)
                if [d["finding"] for d in r["decisions"]] != list(range(1, count + 1)):
                    hard.append(f"decisions must cover the findings 1 to {count} in order")
                return hard, []
            draft = {k: v for k, v in reply.items() if k != "decisions"}
            before, reply = draft, self.ask(f"{name}-repair-{turn}", "repair", data, repaired, draft)
            reply = {k: v for k, v in reply.items() if k != "decisions"}
        # The last repair has no blind solution. A person should look at exactly these lessons.
        self.open.extend(f"{name}: repaired after the last blind solution. {x}" for x in found)
        return reply

    def crossings(self, modules, drafts, glossary):
        """What only shows once all modules stand side by side."""
        found, cues, shapes = {m["id"]: [] for m in modules}, {}, {}
        for module, draft in zip(modules, drafts):
            add = found[module["id"]].append
            rows = [(u["id"], q) for u in draft["units"] for q, _ in u["cards"]]
            rows += [(k, q) for k, r in draft.get("revise", {}).items() for q, _ in r.get("cards", [])]
            for key, front in rows:
                cue = " ".join(front.casefold().replace("`", "").split())
                if cue in cues:
                    add(f"{key}: the card “{front}” also stands in {cues[cue]}. Ask something else")
                cues[cue] = key
            for unit in draft["units"]:
                for kind, text in (("example", unit["tutorial"]["prompt"]), ("practice", unit["task"]), ("review", unit["review"]["task"])):
                    shape = tuple(prompt_shape(text))
                    if shapes.get(shape, unit["id"]) != unit["id"]:
                        add(f"{unit['id']} {kind}: only the numbers differ from a task in {shapes[shape]}. Use another decision")
                    shapes[shape] = unit["id"]
        return found

    # Stage 4: a closing problem

    def final(self, modules, drafts):
        if self.scope["final"]:
            return None
        data = {"Course": self.scope["about"], "Lessons": "\n".join(f"{r['id']}: {r['title']}. {r['new']}" for r in self.rows),
                "Transfer tasks already used": [c["task"] for d in drafts for c in d["challenges"]]}

        def check(reply):
            errors = list(style(reply))
            if set(reply) != {"title", "task", "targets", "parts"} or len(reply["parts"]) != 4 \
                    or any(set(p) != {"prompt", "solution"} for p in reply["parts"]):
                errors.append("give title, task, targets and four parts with prompt and solution")
            errors += [f"unknown lesson {t}" for t in reply["targets"] if t not in self.order]
            return fail(errors)
        reply = self.ask("final", "final", data, check)
        for turn in range(1, ROUNDS + 1):
            faults = self.ask(f"final-review-{turn}", "final-review", {**data, "Final problem": reply},
                              lambda r: fail([] if isinstance(r["faults"], list) else ["give a list of faults"]))["faults"]
            if not faults:
                return reply
            if turn == ROUNDS:
                self.open.extend(f"final: {x}" for x in faults)
                return reply
            reply = self.ask(f"final-repair-{turn}", "final", {**data, "Faults that a separate reviewer found": faults}, check, reply)

    # Stage 5: one draft and its term records

    def assemble(self, modules, drafts, glossary, final):
        # The bank may have been corrected since the run began.
        catalog = Workspace(self.scope["workspace"]).compile()
        old = {u["id"]: u for u in next(m for m in catalog["degreeModules"] if m["id"] == self.course)["units"]}
        fresh = {u["id"]: u for d in drafts for u in d["units"]}
        units, revise, last = [], {}, ""
        for key in self.order:
            terms = [{"term": i["term"], "aliases": i.get("aliases", []), "evidence": i["sentence"]} for i in glossary[key]
                     if teaches(i)]
            if key in fresh:
                units.append({**deepcopy(fresh[key]), "concepts": terms, "after": last})
            else:
                row = next((deepcopy(d["revise"][key]) for d in drafts if d.get("revise", {}).get(key)), {})
                now = correct(old[key], row.get("corrections", []))
                shown = (row.get("tutorial") or now.get("tutorial") or {}).get("primer", "") + "\n" + now["lesson"]
                extra = " ".join(i["sentence"] for i in glossary[key] if i["sentence"] not in shown and "text" not in row)
                if extra and "tutorial" in row:
                    row["tutorial"]["primer"] = extra + " " + row["tutorial"]["primer"]
                elif extra:
                    row["opening"] = extra
                terms += [t for t in row.pop("evidence", []) if t["term"].casefold() not in {x["term"].casefold() for x in terms}]
                if terms:
                    row["concepts"] = terms
                if row:
                    revise[key] = row
            last = key
        draft = {"course": self.course, "units": units, "revise": revise,
                 "challenges": [c for d in drafts for c in d["challenges"]],
                 "sections": [{"title": m["title"], "from": m["lessons"][0]["id"]} for m in modules],
                 "goals": {"course": self.course, "audience": self.scope["audience"], "outcomes": [
                     {"id": m["id"], "decision": m["decision"], "lessons": [r["id"] for r in m["lessons"]]} for m in modules]}}
        if final:
            draft["final"] = final
        taken = [s for s in Workspace(self.scope["workspace"]).policy["concepts"] if
                 self.course in s.get("courses", [s["introducedBy"].split(":")[0]])]
        distinct([row for row in [*units, *revise.values()] if row.get("concepts")], taken)
        return draft

    def renew(self, draft):
        """Another course may have published the same card question since this run began. The author asks in another way."""
        def cue(text):
            return " ".join(text.casefold().replace("`", "").split())
        catalog = Workspace(self.scope["workspace"]).compile()
        taken = {cue(q) for m in catalog["degreeModules"] for u in [*m["units"], m] for q, _ in u["cards"]}
        taken |= {cue(c["front"]) for c in catalog["flashcards"]}
        rows = [(u["id"], u, i) for u in [*draft["units"], *({**r, "id": k, "cards": r["cards"]} for k, r in draft["revise"].items() if r.get("cards"))]
                for i, (q, _) in enumerate(u["cards"]) if cue(q) in taken]
        if not rows:
            return
        used = taken | {cue(q) for u in [*draft["units"], *draft["revise"].values()] for q, _ in u.get("cards", [])}
        titles = {r["id"]: r["title"] for r in self.rows}
        data = [{"number": n, "lesson": titles[key], "question": u["cards"][i][0], "answer": u["cards"][i][1],
                 "others": [q for j, (q, _) in enumerate(u["cards"]) if j != i]} for n, (key, u, i) in enumerate(rows, 1)]

        def check(reply):
            if list(reply) != [str(r["number"]) for r in data]:
                return fail(["give every number once and in order"])
            shown = [{"id": f"card {n}", "kind": "theorem", "front": q, "back": a} for n, (q, a) in reply.items()]
            return fail([f"{f['card']}: {f['check']}{LIMITS.get(f['check'], '')}" for f in recall_flags([], shown)]
                        + [f"{c['id']}: the question already gives the answer" for c in shown if _leak(c["front"], c["back"])]
                        + [f"{c['id']}: another card asks the same question" for c in shown if cue(c["front"]) in used]
                        + [f"{c['id']}: {x}" for c in shown for x in style(c)])
        for (_, unit, i), card in zip(rows, self.ask("cards", "cards", {"Course": self.scope["about"], "Cards": data}, check).values()):
            unit["cards"][i] = card

    def install(self, draft):
        space = Workspace(self.scope["workspace"])
        install(space, draft)
        return space

    def unexplained(self, draft, rows):
        """Uses of a registered word before its first explanation that no term record settles."""
        space = self.install(draft)
        records = {**space.read(term_records.RECORDS), **{n: {"terms": r} for n, r in rows.items()}}
        return audit_paths(space.compile(), space.policy, records=records, only={self.course})["errors"]

    def concepts(self, draft, rows):
        """Register a term only where no earlier lesson of the course uses the word. Its term record stays."""
        late = {(e["term"], e["node"]) for e in self.unexplained(draft, rows)}
        names = {term for term, _ in late}
        # A clearer text replaced the old sentence of these terms, so they need their new one.
        fixed = {(s["term"], s["introducedBy"]) for s in Workspace(self.scope["workspace"]).policy["concepts"]}
        for key, row in [*((u["id"], u) for u in draft["units"]), *draft["revise"].items()]:
            if row.get("concepts"):
                row["concepts"] = [c for c in row["concepts"] if c["term"] not in names or (c["term"], f"{self.course}:{key}") in fixed]

    def anchors(self, draft, rows):
        """A lesson that trains a method still needs a named first explanation, or nothing shows what is new in it."""
        lacking = [u for u in draft["units"] if not u.get("concepts")]
        if not lacking:
            return
        aims = {r["id"]: r.get("skill", "") for r in self.rows}

        def trial(reply):
            new = deepcopy(draft)
            for unit in new["units"]:
                if row := reply.get(unit["id"]):
                    insert(new, unit["id"], {**row, "gap": row["sentence"]})
                    unit["concepts"] = [{"term": row["term"], "aliases": row.get("aliases", []), "evidence": row["sentence"]}]
            return new

        def check(reply):
            errors = [f"list every lesson once: {x}" for x in sorted(set(reply) ^ {u["id"] for u in lacking})]
            for key, row in reply.items():
                if len(row["term"].split()) < 2 or term_records.locate({"term": row["term"]}, row["sentence"]) is None:
                    errors.append(f"{key}: the name needs two words and must appear in the sentence")
                if not 4 <= len(row["sentence"].split()) <= 24 or not row["sentence"].endswith("."):
                    errors.append(f"{key}: write one sentence of at most 22 words that ends with a period")
                errors += [f"{key}: {x}" for x in style(row["sentence"])]
            if errors:
                return fail(errors)
            names = {row["term"] for row in reply.values()}
            return fail([f"{e['node']}: “{e['term']}” is {e['reason']}, so choose another name"
                         for e in self.unexplained(trial(reply), rows) if e["term"] in names])
        reply = self.ask("anchors", "anchors", {"Lessons": [
            {"id": u["id"], "title": u["title"], "skill": aims[u["id"]], "primer": u["tutorial"]["primer"], "lesson": u["lesson"]}
            for u in lacking]}, check)
        draft["units"] = trial(reply)["units"]
        for key, row in reply.items():
            node = f"{self.course}:{key}"
            rows[node] = [r for r in rows.get(node, []) if r["term"].casefold() != row["term"].casefold()] + [
                {"term": row["term"], **({"aliases": row["aliases"]} if row.get("aliases") else {}), "quote": row["sentence"]}]

    def clear(self, modules, drafts, glossary, final):
        """A beginner reads each lesson, then an author makes it easy to understand and the tasks are solved again."""
        draft = self.assemble(modules, drafts, glossary, final)
        space = self.install(draft)
        units = {u["id"]: u for u in next(m for m in space.compile()["degreeModules"] if m["id"] == self.course)["units"]}
        # Keep the first list. A later version of the rules must not ask for every lesson again.
        kept = self.root / f"explain-{digest([drafts, glossary])[:10]}.json"
        if not kept.exists():
            kept.write_text(dump(self.terms(modules, draft, glossary, probe=True)), encoding="utf-8")
        missing = json.loads(kept.read_text(encoding="utf-8"))
        policy, quoted = {}, {}
        for spec in Workspace(self.scope["workspace"]).policy["concepts"]:
            policy.setdefault(spec["introducedBy"], []).append(spec)
        for node, record in space.read(term_records.RECORDS).items():
            for row in record["terms"]:
                if row.get("from", "").startswith(f"{self.course}:") and node.split(":")[0] != self.course:
                    quoted.setdefault(row["from"], set()).add(row["quote"])

        def improve(at):
            module, reply = modules[at], drafts[at]
            ids = [r["id"] for r in module["lessons"]]
            start = self.order.index(ids[0])
            context = {"Course": self.scope["about"], "What the learner knew before the course": self.scope["entry"],
                       "Known terms": ", ".join([*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in glossary[k])]),
                       "Earlier lessons of the course": "\n".join(r["title"] for r in self.rows[:start]) or "none"}
            shown, rows = [], []
            for key in ids:
                unit, node = units[key], f"{self.course}:{key}"
                text = {"primer": "", **unit["tutorial"], "lesson": unit["lesson"]}
                shown.append({"id": key, "title": unit["title"], **{k: text[k] for k in ("primer", "lesson", "insight", "prompt", "steps", "check")},
                              "exercise": unit["task"], "cards": unit["cards"]})
                terms = [{k: i[k] for k in ("term", "aliases", "sentence") if k in i} for i in glossary[key]]
                have = {i["term"].casefold() for i in terms}
                terms += [{"term": s["term"], "aliases": s.get("aliases", []), "sentence": s["evidence"]}
                          for s in policy.get(node, []) if s["term"].casefold() not in have]
                rows.append({**shown[-1], "task": unit["task"], "answers": unit["answers"], "solution": unit["solution"], "review": unit["review"],
                             "terms": terms, "explain": [x["term"] for x in missing.get(node, [])], "keep": sorted(quoted.get(node, ()))})
                rows[-1].pop("exercise")

            def read_check(r):
                return fail([] if set(r["lessons"]) == set(ids) else [f"list exactly {ids}"])
            report = self.ask(f"{module['id']}-read", "read", {**context, "Lessons": shown}, read_check)["lessons"]
            for row in rows:
                row["reader"] = {k: report[row["id"]].get(k) for k in ("stumbles", "useless", "best_fix")}
            check = self.check_clear(rows)
            data = {**context, "Lessons": rows}
            better = self.ask(f"{module['id']}-clear", "clear", data, check)
            new, words_ = self.merge(reply, better, rows)
            both = {**glossary, **words_}
            wanted = [f"{k}/{kind}" for k in ids for kind in ("practice", "review")]

            def solved_check(r):
                return fail([] if set(r["answers"]) == set(wanted) else [f"answer exactly these tasks: {wanted}"])
            solved = self.ask(f"{module['id']}-clear-solve", "solve", self.blind(module, new, both, wanted), solved_check)
            if found := list(self.compare(module, new, solved)):
                better = self.ask(f"{module['id']}-clear-repair", "clear", {**data, "Findings of a separate reviewer": [
                    "Correct a finding if it concerns a text that you may change. Leave the others.", *found]}, check, better)
                new, words_ = self.merge(reply, better, rows)
                self.open.extend(f"{module['id']}: {UNCLEAR}. {x}" for x in found)
            return new, words_
        done = self.each(range(len(modules)), improve)
        glossary = {**glossary, **{k: v for _, part in done for k, v in part.items()}}
        return [new for new, _ in done], glossary

    def check_clear(self, rows):
        """The clearer text still explains the same terms, keeps quoted sentences and fits a phone."""
        def check(reply):
            errors = [f"list every lesson once: {k}" for k in sorted(set(reply) ^ {r["id"] for r in rows})]
            for row in rows:
                new, at = reply.get(row["id"]), row["id"]
                if not new:
                    continue
                if set(new) - TEXT - {"terms"} or not {"primer", "terms"} <= set(new):
                    errors.append(f"{at}: give primer and terms and only the listed fields")
                    continue
                text = {**{k: row[k] for k in TEXT}, **{k: v for k, v in new.items() if k in TEXT}}
                errors += [f"{at}: {x}" for x in style({k: new[k] for k in new})]
                errors += [f"{at}: {x}" for field in ("primer", "lesson", "insight", "prompt", "check") for x in tables(text[field])]
                try:
                    validate_tutorial(at, {**row, "lesson": text["lesson"], "tutorial": {k: text[k] for k in TEXT - {"lesson"}}})
                except ValueError as error:
                    errors.append(str(error))
                for field, low, high in (("primer", 30, 240), ("lesson", 30, 200)):
                    size = words(TABLE.sub(" ", text[field]))
                    if not low <= size <= high:
                        errors.append(f"{at}: the {field} has {size} words outside of tables. Use {low} to {high}")
                listed = {t["term"].casefold(): t for t in new["terms"]}
                for term in row["terms"]:
                    if term["term"].casefold() not in listed:
                        errors.append(f"{at}: explain {term['term']} and list it under terms")
                for item in new["terms"]:
                    found = text["primer"].find(item["sentence"])
                    if found < 0 or text["primer"].count(item["sentence"]) != 1 or "\n" in item["sentence"]:
                        errors.append(f"{at}: the sentence for {item['term']} must stand in the primer once word for word")
                    elif not 4 <= words(item["sentence"]) <= 40 or term_records.locate(item, item["sentence"]) is None:
                        errors.append(f"{at}: the sentence for {item['term']} needs the term and at least 4 words")
                    else:
                        use = term_records.locate(item, without_longer(item, new["terms"], text["primer"]))
                        if use is not None and use < found:
                            errors.append(f"{at}: the primer uses {item['term']} before the sentence that explains it")
                errors += [f"{at}: keep this sentence word for word: {x}" for x in row["keep"]
                           if x not in text["primer"] and x not in text["lesson"]]
            return fail(errors)
        return check

    def merge(self, reply, better, rows):
        """Put the clearer texts into the reply of the module and the new sentences into the glossary."""
        new, sentences = deepcopy(reply), {}
        fresh = {u["id"]: u for u in new["units"]}
        for row in rows:
            key, change = row["id"], better[row["id"]]
            text = {k: v for k, v in change.items() if k in TEXT}
            if key in fresh:
                box = fresh[key]
                box["lesson"] = text.get("lesson", box["lesson"])
                box["tutorial"].update({k: v for k, v in text.items() if k != "lesson"})
            else:
                box = new.setdefault("revise", {}).setdefault(key, {})
                box["text"] = text
                box["evidence"] = [{"term": t["term"], "aliases": t.get("aliases", []), "evidence": t["sentence"]} for t in change["terms"]
                                   if t["term"].casefold() in {x["term"].casefold() for x in row["terms"]}]
            sentences[key] = change["terms"]
        return new, sentences

    def terms(self, modules, draft, glossary, probe=False):
        """One run lists the terms, rules settle the known ones and a separate run decides the rest."""
        lessons = term_records.Lessons(self.install(draft).compile())
        space = Workspace(self.scope["workspace"])
        records, legacy = space.read(term_records.RECORDS), space.read(term_records.LEGACY)
        todo = [n for n in term_records.pending(lessons, records, legacy) if n.split(":")[0] == self.course]

        def chunk(module):
            return [n for n in todo if n.split(":")[-1] in {r["id"] for r in module["lessons"]}]
        groups = [g for m in modules if (g := chunk(m))]
        rest = [n for n in todo if ":" not in n]
        if rest:
            groups.append(rest)
        names = [g[0].split(":")[-1] for g in groups]

        def extract(i):
            nodes = groups[i]

            def check(reply):
                bad = sorted(set(reply) ^ set(nodes))
                rows_ok = all(isinstance(r.get("term"), str) and r["term"].strip() for v in reply.values() for r in v)
                return fail(([f"list every lesson of the packet once: {bad}"] if bad else [])
                            + ([] if rows_ok else ["every row needs a term"]))
            return self.ask(f"terms-{names[i]}", "terms", {"Packet": term_records.packet(lessons, nodes)}, check)
        found = self.each(range(len(groups)), extract)
        rows = {n: [] for n in todo}
        for reply in found:
            for node, items in reply.items():
                for item in items:
                    row = {"term": item["term"], **({"aliases": item["aliases"]} if item.get("aliases") else {}),
                           **({"quote": item["quote"]} if item.get("quote") else {})}
                    if lessons.first_use(node, row) is not None and all(
                            r["term"].casefold() != row["term"].casefold() for r in rows[node]):
                        rows[node].append(row)
        known = [(f"{self.course}:{k}", {**i, "quote": i["sentence"]}) for k in self.order for i in glossary[k]]
        for turn in range(1, TERM_ROUNDS + 1):
            lessons = term_records.Lessons(self.install(draft).compile())
            for node in rows:
                own = [(r.get("from", n), r) for n in rows for r in rows[n] if r.get("quote")]
                rows[node] = [settle(lessons, node, r, known + own) for r in rows[node]]
            self.once(lessons, rows)
            wanted = self.disputes(lessons, rows, records, legacy, todo)
            ask = self.first(wanted)
            if probe:
                return ask
            if not ask:
                return rows
            if turn == TERM_ROUNDS:
                self.open.extend(f"term {n}: {x['term']} {x['issue']}" for n, v in ask.items() for x in v)
                return rows

            def decide(i, lessons=lessons, ask=ask, turn=turn):
                items = {n: ask[n] for n in groups[i] if n in ask}
                if not items:
                    return {}

                def check(reply):
                    errors = []
                    if {(n, x["term"]) for n in items for x in items[n]} != {(r["lesson"], r["term"]) for r in reply["settled"]}:
                        errors.append("settle every listed term exactly once and no other")
                    for r in reply["settled"]:
                        if "gap" in r:
                            if term_records.locate(r, r["gap"]) is None or not r["gap"].endswith("."):
                                errors.append(f"{r['lesson']} {r['term']}: the new sentence must contain the term and end with a period")
                            errors += [f"{r['term']}: {x}" for x in style(r["gap"])]
                        elif issue := term_records.fault(lessons, r["lesson"], {k: v for k, v in r.items() if k != "lesson"}):
                            errors.append(f"{r['lesson']} {r['term']}: {issue}")
                    return fail(errors)
                return self.ask(f"settle-{turn}-{names[i]}", "settle",
                                {"Packet": term_records.packet(lessons, [n for n in groups[i] if n in items]), "Terms to settle": items}, check)
            notes = {}
            for reply in self.each(range(len(groups)), decide):
                for r in reply.get("settled", []):
                    node = r["lesson"]
                    row = {k: v for k, v in r.items() if k not in ("lesson", "gap")}
                    if "gap" in r:
                        home = f"{self.course}:{self.home(draft, r)}" if ":" not in node else node
                        insert(draft, home.split(":")[-1], r)
                        row["quote"] = r["gap"]
                        if home != node:
                            # A lesson that did not change until now still has its rows in the bank.
                            have = rows[home] if home in rows else deepcopy(records.get(home, {}).get("terms", []))
                            rows[home] = [x for x in have if x["term"].casefold() != row["term"].casefold()] + [dict(row)]
                            row["from"] = home
                    rows[node] = [x for x in rows[node] if x["term"].casefold() != row["term"].casefold()] + [row]
                    if "note" in r:
                        notes[stem(r["term"])] = r["note"]
            for node, items in wanted.items():
                for word in [x["term"] for x in items if stem(x["term"]) in notes and x not in ask.get(node, [])]:
                    rows[node] = [x for x in rows[node] if x["term"].casefold() != word.casefold()] \
                        + [{"term": word, "note": notes[stem(word)]}]

    def once(self, lessons, rows):
        """The first explanation of the course counts. Later ones repeat it and point there."""
        seen = {}
        for node in [f"{self.course}:{k}" for k in self.order] + [self.course]:
            for i, row in enumerate(rows.get(node, [])):
                if not row.get("quote") or "from" in row:
                    continue
                source = seen.get(row["term"].casefold())
                if source:
                    new = {"term": row["term"], "quote": source[1]["quote"], "from": source[0]}
                    if others := [w for w in [source[1]["term"], *source[1].get("aliases", [])] if w.casefold() != row["term"].casefold()]:
                        new["aliases"] = others
                    if not term_records.fault(lessons, node, new):
                        rows[node][i] = new
                        continue
                for word in [row["term"], *row.get("aliases", [])]:
                    seen.setdefault(word.casefold(), (node, row))

    def first(self, ask):
        """Ask for each term only where the course first uses it. Later lessons can then point there."""
        seen, out = set(), {}
        for node in sorted(ask, key=lambda n: self.order.index(n.split(":")[-1]) if ":" in n else len(self.order)):
            fresh = [x for x in ask[node] if stem(x["term"]) not in seen]
            seen |= {stem(x["term"]) for x in fresh}
            if fresh:
                out[node] = fresh
        return out

    def home(self, draft, row):
        """A term of a closing task is explained in the lesson with the closest topic among those the task builds on."""
        tasks = [*draft["challenges"], *([draft["final"]] if draft.get("final") else [])]
        aims = {t for task in tasks if term_records.locate(row, "\n".join([*texts(task), *task.get("checks", [])])) is not None
                for t in task["targets"]}
        words = {u["id"]: {stem(w) for w in re.findall(r"[A-Za-z]{3,}", " ".join(texts(u)))}
                 for u in [*draft["units"], *self.scope["published"]] if u["id"] in self.order}
        spread = Counter(w for found in words.values() for w in found)
        cue = {stem(w) for w in re.findall(r"[A-Za-z]{3,}", f"{row['term']} {row['gap']}")}
        return max(sorted(aims or self.order, key=self.order.index),
                   key=lambda k: sum(1 / spread[w] for w in cue & words.get(k, set())))

    def disputes(self, lessons, rows, records, legacy, todo):
        """Terms without a valid row, then terms used before a later lesson explains them."""
        asked = {n: v for n, v in term_records.look_up(lessons, rows, records).items()}
        if asked:
            return asked
        kept, left = deepcopy(records), dict(lessons.stamps)
        faults = term_records.store(lessons, kept, left, rows)
        if faults:
            raise ValueError(faults[:5])
        for node in kept:
            left.pop(node, None)
        # Compare only this course. The caller's full audit covers the rest.
        course = {n: r for n, r in kept.items() if n.split(":")[0] == self.course}
        listed = {n: {w.casefold() for r in v for w in [r["term"], *r.get("aliases", [])]} for n, v in rows.items()}
        for node, items in course.items():
            for row in items["terms"]:
                if "quote" not in row or "from" in row:
                    continue
                forms = {w.casefold() for w in [row["term"], *row.get("aliases", [])]}
                for earlier in sorted(lessons.known[node] & rows.keys()):
                    if not forms & listed[earlier] and lessons.first_use(earlier, row) is not None:
                        form = min((w for w in [row["term"], *row.get("aliases", [])] if lessons.first_use(earlier, {"term": w})),
                                   key=lambda w: lessons.first_use(earlier, {"term": w}))
                        block, at = lessons.first_use(earlier, {"term": form})
                        text = lessons.blocks[earlier][block].text
                        if all(x["term"].casefold() != form.casefold() for x in asked.get(earlier, [])):
                            asked.setdefault(earlier, []).append({"term": form, "issue": f"{node} explains this term later",
                                "use": text[max(0, at - 80):at + 80], "later": row["quote"]})
        return asked

    def advance(self):
        modules = self.plan()
        self.rows = [row for m in modules for row in m["lessons"]]
        self.order = [row["id"] for row in self.rows]
        self.words = glossary = self.glossary(modules)
        facts = {"limits": (10, 80), "facts": True} if self.scope.get("facts") else {}
        first = self.each(modules, lambda m: self.ask(f"{m['id']}-write", "write", self.module(m, glossary), self.check_module(m, glossary, **facts)))
        crossed = self.crossings(modules, first, glossary)
        pairs = list(zip(modules, first))
        if self.scope.get("tested"):
            done = self.each(pairs, lambda p: self.improve(p[0], p[1], crossed[p[0]["id"]], glossary))
            drafts, glossary = [new for new, _ in done], {**glossary, **{k: v for _, part in done for k, v in part.items()}}
            final = self.final(modules, drafts)
        else:
            drafts = self.each(pairs, lambda p: self.finish(p[0], p[1], glossary, crossed[p[0]["id"]]))
            final = self.final(modules, drafts)
            drafts, glossary = self.clear(modules, drafts, glossary, final)
        draft = self.assemble(modules, drafts, glossary, final)
        from .course_ending import reword  # These steps build on this module.
        from .course_join import close, join
        reword(self, draft, glossary)
        self.renew(draft)
        rows = self.terms(modules, draft, glossary)
        self.concepts(draft, rows)
        self.anchors(draft, rows)
        join(self, draft, rows)
        close(self, modules, [len(d["challenges"]) for d in drafts], draft, rows)
        (self.root / "draft.json").write_text(dump(draft), encoding="utf-8")
        (self.root / "rows.json").write_text(dump(rows), encoding="utf-8")
        (self.root / "open.json").write_text(dump(self.open), encoding="utf-8")
        return draft


def agrees(answer, accepted):
    """A looser reading than the learner's form, because a reviewer adds units and formulas."""
    def plain(text):
        return re.sub(r"[\s$`'\"“”.{}\\]|(?<=\d),(?=\d{3})", "", str(text)).casefold()
    given = answer_checks.number(str(answer).strip(" $"))
    for other in accepted:
        value = answer_checks.number(other)
        if plain(answer) == plain(other) or given is not None and value is not None and abs(given - value) < 1e-9:
            return True
    return False


@lru_cache(100_000)
def stem(word):
    """Match forms such as satisfies and satisfy, child and children or tends to and tend to. Symbols stay as they are."""
    word = word.casefold()
    if not re.fullmatch(r"[a-z][a-z' -]*", word):
        return word
    word = re.sub(r"(?:ies|ied)\b", "y", word)
    return re.sub(r"(?<=[a-z]{3})(?:ren|ing|ed|es|s|e)\b", "", word)


def settle(lessons, node, row, known):
    """Point to the lesson of this course that explains the term. The learner has read it."""
    if not term_records.fault(lessons, node, row):
        return row
    forms = {w.casefold() for w in [row["term"], *row.get("aliases", [])]}
    for source, item in known:
        others = {w.casefold() for w in [item["term"], *item.get("aliases", [])]}
        if not {stem(f) for f in forms} & {stem(o) for o in others}:
            continue
        extra = [w for w in [item["term"], *item.get("aliases", [])] if w.casefold() != row["term"].casefold()]
        new = {"term": row["term"], **({"aliases": extra} if extra else {}), "quote": item["quote"],
               **({"from": source} if source != node else {})}
        if not term_records.fault(lessons, node, new):
            return new
    return row


def distinct(rows, taken):
    """Within a course each word names one concept, so z and Z are one word. A term beats an alias, and a first alias a later one."""
    owner = {normalize(name): spec["term"] for spec in taken for name in [spec["term"], *spec.get("aliases", [])]}
    for row in rows:
        row["concepts"] = [c for c in row["concepts"] if owner.setdefault(normalize(c["term"]), c["term"]) == c["term"]]
    for row in rows:
        for item in row["concepts"]:
            item["aliases"] = [a for a in item.get("aliases", []) if owner.setdefault(normalize(a), item["term"]) == item["term"]]
        row["concepts"] = [c for c in row["concepts"] if teaches({**c, "sentence": c["evidence"]})]


def teaches(item):
    """The policy wants a full sentence that names the term outside of code. The term record keeps the others."""
    line = token_line(item["sentence"])
    return len(item["sentence"].split()) > 3 and any(
        re.search(rf"(?<!\w){phrase(name)}(?!\w)", line) for name in [item["term"], *item.get("aliases", [])])


def insert(draft, key, row):
    """Explain a missing term right before the primer first needs it. A table and a program stay whole."""
    unit = next((u for u in draft["units"] if u["id"] == key), None) or draft["revise"].setdefault(key, {})
    box, field = (unit[k], "primer") if (k := next((k for k in ("text", "tutorial") if k in unit), "")) else (unit, "opening")
    text = box.get(field) or ""
    use = term_records.locate(row, text)
    if use is None:
        # A sentence on the last line of a table or a program would break it on the screen.
        last = text.rstrip().rsplit("\n", 1)[-1]
        box[field] = ("\n" if last.startswith(("|", "```")) else " ").join(filter(None, [text.rstrip(), row["gap"]]))
        return
    starts = [m.end() for m in term_records.SENTENCE.finditer(text, 0, use)] + [m.end() for m in re.finditer("\n", text[:use])]
    at = max(starts, default=0)
    while text[at:at + 1] == "|" and at and text[(before := text.rfind("\n", 0, at - 1) + 1)] == "|":
        at = before
    at = next((m.start() for m in re.finditer(r"```.*?```", text, re.S) if m.start() <= use < m.end()), at)
    box[field] = text[:at] + row["gap"] + ("\n" if text.startswith(("|", "```"), at) else " ") + text[at:]


def begin(root, workspace, course, size=None):
    """Freeze the published state, so a run does not change its inputs halfway."""
    from .course_ending import published as ending  # It builds on this module.
    space = Workspace(workspace)
    facts = brief(space, course)
    catalog = space.compile()
    row = next(m for m in catalog["degreeModules"] if m["id"] == course)
    lessons = term_records.Lessons(catalog)
    known = prerequisite_closure(lessons.graph)
    # Only what stands before the first lesson of the course counts as known.
    before = known[f"{course}:{row['units'][0]['id']}"]
    records = space.read(term_records.RECORDS)
    terms = {c["term"] for c in space.policy["concepts"] if c["introducedBy"] in before}
    terms |= {r["term"] for n in before & records.keys() for r in records[n]["terms"] if "quote" in r and "from" not in r}
    published = [{**{k: u[k] for k in ("id", "title", "lesson", "cards", "task", "answers", "solution")},
                  "primer": u.get("tutorial", {}).get("primer", ""), "tutorial": u.get("tutorial"), "review": u.get("review"),
                  "gaps": facts["gaps"].get(u["id"], []), "explained": facts["termsInScope"].get(f"{course}:{u['id']}", [])}
                 for u in row["units"]]
    titles = {m["id"]: m["title"] for m in catalog["degreeModules"]}
    entry = {titles[k]: v for k, v in facts["earlierCourses"].items()}
    shared = [x["title"] for x in catalog["lessons"] if x["id"] in facts["earlierSharedLessons"]]
    cues = {" ".join(q.casefold().split()) for m in catalog["degreeModules"] for u in [*m["units"], m] for q, _ in u["cards"]}
    cues |= {" ".join(c["front"].casefold().split()) for c in catalog["flashcards"]}
    audience = f"An average adult. The learner {ENTRY}, but has completed the earlier lessons listed below."
    scope = {"course": course, "workspace": str(Path(workspace).resolve()), "audience": audience,
             "about": {"title": row["title"], "outcome": row["outcome"], "audience": audience},
             "entry": {"foundations": shared, "earlier courses": entry}, "terms": sorted(terms, key=str.casefold),
             "published": published, "final": bool(row.get("challenges")), "cues": sorted(cues), "ending": ending(space, row),
             # The planner sees the ending. A run without this mark began earlier and keeps its plan.
             "aims": True, "tidy": True, "tested": True, "short": True, "facts": True, **({"size": size} if size else {})}
    root = Path(root)
    for name in ("requests", "replies"):
        (root / name).mkdir(parents=True, exist_ok=True)
    with (root / "scope.json").open("x", encoding="utf-8") as file:
        file.write(dump(scope))
    shutil.copytree(PROMPTS, root / "prompts")


def queue(catalog, fields=()):
    """Courses without modules. The given fields come first, then the courses that most others build on."""
    rows = {m["id"]: m for m in catalog["degreeModules"]}
    later = {key: set() for key in rows}
    for key, row in rows.items():
        stack = [r for r in row["requires"] if r in rows]
        while stack:
            if key not in later[base := stack.pop()]:
                later[base].add(key)
                stack += [r for r in rows[base]["requires"] if r in rows]
    order = {f: i for i, f in enumerate(fields)}
    todo = [m for m in rows.values() if not m.get("sections")]
    todo.sort(key=lambda m: (order.get(m["fieldId"].removeprefix("field-"), len(order)), -len(later[m["id"]]), m["id"]))
    return [(m["id"], m["fieldId"], len(m["units"]), len(later[m["id"]])) for m in todo]


def advance(root):
    """Return the requests that wait for a reply. An empty list means the draft is ready."""
    run = Run(root)
    if "language" in run.scope:
        from .course_translate import Translation  # It builds on this module.
        run = Translation(root)
    if "join" in run.scope:
        from .course_join import Joining
        run = Joining(root)
    if "steps" in run.scope:
        from .course_steps import Steps
        run = Steps(root)
    try:
        run.advance()
    except Pending:
        pass
    return run


def batches(root, waiting, count):
    """Lists of requests with about the same amount of text, one list per model run."""
    bins = [[0, []] for _ in range(min(count, len(waiting)))]
    for path in sorted(waiting, key=lambda p: -p.stat().st_size):
        smallest = min(bins, key=lambda b: b[0])
        smallest[0] += path.stat().st_size
        smallest[1].append(str(path))
    folder = root / "batches"
    folder.mkdir(exist_ok=True)
    out = []
    for _, names in bins:
        out.append(folder / f"{digest(names)[:8]}.txt")
        out[-1].write_text("\n".join(names) + "\n", encoding="utf-8")
    return out


def absent(units, fetch):
    """Articles that do not exist. Models recall titles from memory, so each one needs a look."""
    titles = {unquote(u["source"].rsplit("/wiki/", 1)[1]).split("#")[0].replace("_", " "): u["id"] for u in units}
    names, out = sorted(titles), []
    for i in range(0, len(names), 40):
        query = urlencode({"action": "query", "format": "json", "redirects": 1, "titles": "|".join(names[i:i + 40])})
        result = fetch("https://en.wikipedia.org/w/api.php?" + query)["query"]
        origin = {r["to"]: r["from"] for key in ("normalized", "redirects") for r in result.get(key, [])}
        for page in result["pages"].values():
            if "missing" in page or "invalid" in page:
                name = page["title"]
                while name not in titles and name in origin:
                    name = origin[name]
                out.append(f"{titles.get(name, '?')}: {name}")
    return out


def fetch(url):
    """Wait as long as the server asks. It limits how many requests one address may send."""
    for pause in (10, 30, 60):
        try:
            return load(url)
        except HTTPError as error:
            if error.code != 429:
                raise
            asked = error.headers.get("Retry-After", "")
            time.sleep(max(pause, int(asked) if asked.isdigit() else 0))
    return load(url)


def load(url):
    with urlopen(Request(url, headers={"User-Agent": "osblp-link-check"}), timeout=30) as reply:
        return json.load(reply)


def patch(value, changes):
    """Apply {"at": "units/lesson-id/cards/0", "value": ...}. A list entry is named by its ID or its position from 0.

    An author may name a list that this file does not have. Then the ID of the lesson tells where the change belongs."""
    def home(name):
        return next((k for k, v in value.items() if (name in v if isinstance(v, dict) else isinstance(v, list)
                     and any(isinstance(x, dict) and x.get("id") == name for x in v))), None)

    value = deepcopy(value)
    for change in changes:
        if isinstance(value, dict) and change["at"] in value:  # a translation uses the whole way as its key
            value[change["at"]] = change["value"]
            continue
        steps = change["at"].strip("/").split("/")
        if isinstance(value, dict) and len(steps) > 1 and steps[0] not in value:
            steps = steps[1:] if steps[1] in value else next(([k, *steps[n:]] for n in (1, 0) if (k := home(steps[n]))), steps)
        box = value
        for n, step in enumerate(steps):
            if isinstance(box, list):
                named = [i for i, x in enumerate(box) if isinstance(x, dict) and x.get("id") == step]
                step = named[0] if named else int(step)
                if step == len(box) and n == len(steps) - 1:
                    box.append(None)
            if n == len(steps) - 1:
                box[step] = change["value"]
            else:
                box = box.setdefault(step, {}) if isinstance(box, dict) else box[step]
    return value


ALONE = """# You have no tools

You cannot read or write files. Every file you need is printed here. Print the JSON reply itself and nothing else. The first character is `{` and the last one is `}`. Double each backslash inside a JSON string.

Think only about what needs a calculation or a decision. Do not draft the reply beforehand, because a draft costs as much as the reply itself."""
CHANGES = """You can print only what differs from the file above. Everything else is copied. Then the reply is

```json
{"changes": [{"at": "PLACE", "value": "the complete new value of this field"}]}
```

`at` names the way through this file, as the example does. A list entry is named by its `id`, or by its position counted from 0 if it has none. So `cards/2/1` inside a lesson is the answer of its third card. A field that does not exist yet is added, for example `decisions`."""


def place(value):
    """The way to the first text of a file. As an example it shows the real names of its fields."""
    if isinstance(value, str):
        return "" if " " in value else None
    pairs = value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ()
    for key, item in pairs:
        if (rest := place(item)) is not None:
            name = item.get("id", key) if isinstance(value, list) and isinstance(item, dict) else key
            return f"{name}/{rest}".strip("/")
    return None


def replied(path):
    """The place for the reply to a request, if it is there."""
    target = path.parent.parent / "replies" / f"{path.stem}.json"
    return target if target.exists() else None


def mended(text):
    """A model can leave a stray word or one comma too many between the parts of a JSON text. A new reply would cost as much
    as the first, so drop it. No word inside of a string changes."""
    given = text
    for _ in range(20):
        try:
            json.loads(text)
        except json.JSONDecodeError as error:
            at = error.pos
            if stray := error.msg.startswith("Expecting ',' delimiter") and re.compile(r'[^\s,:"\[\]{}]+').match(text, at):
                text = text[:at] + text[stray.end():]
            # The message and the place of this fault differ between the versions of Python.
            elif (comma := re.compile(r",\s*[\]}]").match(text, max(0, text.rfind(",", 0, at + 1)))) and comma.end() > at:
                text = text[:comma.start()] + text[comma.start() + 1:]
            elif error.msg.startswith("Invalid \\escape"):
                text = text[:at] + "\\" + text[at:]
            else:
                return given
        else:
            return text
    return given


def answer(command, path):
    """The command reads the request from standard input and writes the reply file or prints the JSON."""
    target = path.parent.parent / "replies" / f"{path.stem}.json"
    text, base = path.read_text(encoding="utf-8"), None
    if source := re.search(r"^(?:The current draft|Your last reply) is in `([^`]+)`", text, re.M):
        old = Path(source[1]).read_text(encoding="utf-8")
        try:
            base = json.loads(old)
        except ValueError:
            pass
        text += f"\n# The file `{Path(source[1]).name}`\n\n```json\n{old.strip()}\n```\n" + (f"\n{CHANGES.replace('PLACE', place(base) or 'field')}\n" if base else "")
        if base and "changes" in base:
            text += "\nThe fields of your last reply stand in a list named `changes` too. So `changes/0/new/ask` is a text in its first entry.\n"
    # One run may answer with files, another one only prints.
    done = subprocess.run(command, shell=True, input=f"{text}\n{ALONE}\n", capture_output=True, text=True,
                          env={**os.environ, "OSBLP_RUN": str(path.parent.parent), "OSBLP_REQUEST": path.stem})
    if target.exists():
        return
    body = re.search(r"\{.*\}", done.stdout, re.S)
    if done.returncode or not body:
        raise ValueError(f"{path.name}: no reply. {(done.stderr or done.stdout)[-300:]}")
    out = mended(body[0])
    try:
        value = json.loads(out)
        if base and "changes" in value and ("changes" not in base or all(set(c) == {"at", "value"} for c in value["changes"])):
            out = dump(patch(base, value["changes"]))
    except (ValueError, KeyError, TypeError, IndexError):
        pass  # The next check names the fault and asks again.
    target.write_text(out, encoding="utf-8")


def snapshot(workspace, folder):
    """Copy the banks, because a run must not see courses that are installed while it works."""
    source = Path(workspace).resolve().parent
    files = sorted(p for p in source.rglob("*") if p.is_file())
    name = hashlib.sha256(b"".join(hashlib.sha256(p.read_bytes()).digest() for p in files)).hexdigest()[:10]
    target = Path(folder).resolve() / "banks" / name
    if not target.exists():
        # Two runs may start at the same moment. Each makes its own copy, and the first one stays.
        target.parent.mkdir(parents=True, exist_ok=True)
        part = Path(tempfile.mkdtemp(prefix=f"{name}.", dir=target.parent))
        shutil.copytree(source, part / source.name)
        try:
            part.rename(target)
        except OSError:
            if not target.exists():
                raise
            shutil.rmtree(part, ignore_errors=True)
    return target / source.name / Path(workspace).name


def supply(names, folder, workspace, count):
    """Return a function that names the next runs, so that `count` courses are under way.

    Each line of the file `names` holds a course and, if wanted, its size, the word `steps` for small lessons, `de` for a
    translation or `join` for better introductions. The file is read again each time, so it can change at any moment. A
    finished draft is skipped.

    Small lessons and translations go into the workspace as soon as they are finished, because later courses build on them. A
    course waits for every course above it that it builds on, and its translation waits for its own small lessons too."""
    needs, tried = {}, set()

    def more(left, seen):
        found, open_ = [], {"steps": set(), "de": set()}
        for row in names.read_text(encoding="utf-8").splitlines():
            course, *extra = row.split("#")[0].split() or [None]
            kind = extra[0] if extra in (["de"], ["join"], ["steps"]) else ""
            root = folder / (f"{course}-{kind}" if kind else str(course))
            if kind in open_:
                from . import course_steps, course_translate
                done = (lambda: course_steps.divided(workspace, course)) if kind == "steps" else (root / "installed").exists
                if (root / "draft.json").exists() and root not in tried and not done():
                    tried.add(root)
                    tool = course_steps if kind == "steps" else course_translate
                    print(f"{root.name}: {tool.shelve(workspace, root)}", flush=True)
                if done():
                    continue
                needs.update({} if needs else course_steps.builds_on(course_steps.Workspace(workspace).compile()))
                wait = needs.get(course, set()) & open_[kind] or kind == "de" and course in open_["steps"]
                open_[kind].add(course)
                if wait:
                    continue
            if not course or root in seen or (root / "draft.json").exists():
                continue
            if len(left) + len(found) >= count:
                break
            if not (root / "scope.json").exists():
                banks = workspace if kind in open_ else snapshot(workspace, folder)
                try:
                    if kind == "de":
                        course_translate.begin(root, banks.parents[1], course)
                    elif kind == "join":
                        from .course_join import start
                        start(root, banks, course)
                    elif kind == "steps":
                        course_steps.begin(root, banks, course)
                    else:
                        begin(root, banks, course, int(extra[0]) if extra else None)
                except (OSError, KeyError, TypeError, ValueError, StopIteration) as error:
                    print(f"{root.name}: cannot start. {type(error).__name__}: {error}", flush=True)
                    seen.add(root)
                    continue
                print(f"{root.name}: started", flush=True)
            found.append(root)
        return found
    return more


def look(root):
    """The requests of a course that wait for a reply. A process of its own reads the course, so several can be read at once."""
    done = subprocess.run([sys.executable, "-m", "osblp.course_run", "next", str(root), "--json"], capture_output=True, text=True)
    if done.returncode:
        raise ValueError(done.stderr.strip()[-500:] or f"exit {done.returncode}")
    return [Path(p) for p in json.loads(done.stdout)]


def work(roots, command, jobs, more=None):
    """Keep all jobs busy over several courses. Earlier courses go first, and a stuck course does not stop the others.

    A file named "stop" in a run folder lets the running requests of that course finish and starts no new ones.
    `more` names further runs as soon as there is room for them."""
    left, flying, reading, stuck, tried = {Path(r): [] for r in roots}, {}, {}, {}, {}
    seen, changed = set(left), set(left)

    def give_up(root, reason):
        # A line of courses runs for days, so nobody should have to wait for its end to hear of this.
        print(f"{root.name} needs a look: {reason}", flush=True)
        stuck[root] = reason
        left.pop(root, None)

    with ThreadPoolExecutor(jobs) as pool, ThreadPoolExecutor(READERS) as readers:
        while True:
            fresh = more(left, seen) if more else []
            left.update({root: [] for root in fresh})
            seen.update(fresh)
            changed.update(fresh)
            if not left:
                break
            for root in list(left):
                if (root / "stop").exists():
                    if root not in reading.values() and not any(p.parent.parent == root.resolve() for p in flying.values()):
                        print(f"{root.name}: stopped", flush=True)
                        (root / "stop").unlink()
                        del left[root]
                    continue
                while len(flying) < jobs and left[root]:
                    path = left[root].pop(0)
                    flying[pool.submit(answer, command, path)] = path
                # Reading a large course again takes a minute. Do it only when all known requests have started.
                if len(flying) < jobs and root in changed and root not in reading.values():
                    changed.discard(root)
                    reading[readers.submit(look, root)] = root
            if not flying and not reading:
                if left:
                    break
                continue
            done, _ = wait([*flying, *reading], return_when=FIRST_COMPLETED)
            for item in done:
                if item in reading:
                    root = reading.pop(item)
                    if root not in left:
                        continue
                    if error := item.exception():
                        give_up(root, str(error))
                    elif waiting := item.result():
                        # Some of these got their reply while the course was read.
                        left[root] = [p for p in waiting if p not in flying.values() and not replied(p)]
                    else:
                        print(f"{root.name}: the draft is ready", flush=True)
                        del left[root]
                    continue
                path = flying.pop(item)
                root = next(r for r in seen if r.resolve() == path.parent.parent)
                error = item.exception()
                print(f"{root.name} {path.stem}: {error or 'answered'}", flush=True)
                changed.add(root)
                tried[path] = tried.get(path, 0) + bool(error)
                if tried[path] > 2:
                    give_up(root, str(error))
    return stuck


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = cli.add_subparsers(dest="action", required=True)
    start = sub.add_parser("start")
    start.add_argument("dir", type=Path)
    start.add_argument("workspace", type=Path)
    start.add_argument("course")
    start.add_argument("--size", type=int, help="Lessons of this round, for example 60. Without it the plan covers the whole subject")
    line = sub.add_parser("queue")
    line.add_argument("workspace", type=Path)
    line.add_argument("--fields", nargs="*", default=[], help="Fields that come first, for example cs math ee")
    step = sub.add_parser("next")
    step.add_argument("dir", type=Path)
    step.add_argument("--batches", type=int, default=0, help="Write that many list files instead of naming every request")
    step.add_argument("--json", action="store_true", help="Print only a JSON list of the open requests")
    sub.add_parser("links", help="Look up the source article of each lesson in draft.json").add_argument("dir", type=Path)
    loop = sub.add_parser("run")
    loop.add_argument("dirs", type=Path, nargs="+")
    loop.add_argument("--agent", required=True)
    loop.add_argument("--jobs", type=int, default=4)
    row = sub.add_parser("line", help="Work through a list of courses, one after the other or several at once")
    row.add_argument("names", type=Path, help="A file with one course per line and, if wanted, its size or de for a translation")
    row.add_argument("dir", type=Path, help="The folder that holds the run folders")
    row.add_argument("workspace", type=Path)
    row.add_argument("--agent", required=True)
    row.add_argument("--jobs", type=int, default=4)
    row.add_argument("--courses", type=int, default=4, help="How many courses are under way at once")
    args = cli.parse_args(argv)
    try:
        if args.action == "queue":
            for key, field, count, later in queue(Workspace(args.workspace).compile(), args.fields):
                print(f"{key}\t{field}\t{count} lessons\t{later} later courses")
            return
        if args.action == "start":
            begin(args.dir, args.workspace, args.course, args.size)
        if args.action == "links":
            units = json.loads((args.dir / "draft.json").read_text(encoding="utf-8"))["units"]
            print("\n".join(absent(units, fetch)) or "Every article exists.")
            return
        if args.action in {"run", "line"}:
            more = supply(args.names, args.dir, args.workspace, args.courses) if args.action == "line" else None
            work(getattr(args, "dirs", []), args.agent, args.jobs, more)
            return
        run = advance(args.dir)
    except (OSError, KeyError, TypeError, ValueError) as error:
        cli.exit(1, f"Course run failed: {type(error).__name__}: {error}\n")
    if getattr(args, "json", False):
        print(json.dumps([str(p) for p in run.waiting]))
        return
    if run.waiting:
        print(f"{len(run.waiting)} requests wait for a reply:")
        count = getattr(args, "batches", 0)
        print("\n".join(map(str, batches(args.dir, run.waiting, count) if count else run.waiting)))
        return
    print(f"The draft is ready with {len(run.open)} open points in {args.dir / 'open.json'}. Inspect them, then install it:")
    print(f"python -m osblp.course_extend apply {run.scope['workspace']} {args.dir / 'draft.json'} --terms {args.dir / 'rows.json'}")


if __name__ == "__main__":
    # A translation imports this module by its name. Both must share one Pending class.
    from osblp.course_run import main as command
    command()
