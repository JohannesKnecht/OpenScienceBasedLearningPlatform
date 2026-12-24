"""Build a whole course from one command. Models answer request files, this module checks every reply.

start DIR WORKSPACE COURSE   collect what is published and what the learner already knows
next DIR                     check the new replies and write every request that is now possible
links DIR                    check that the source articles in draft.json exist
run DIR --agent CMD          repeat `next` and answer the requests with a command until the draft is done

A request is a complete Markdown prompt. It names the file for its reply. Its name carries a digest of
the input, so a stopped run resumes and a changed prompt or draft asks again. `next` ends with
draft.json and rows.json for `course_extend apply`.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

from . import answer_checks, term_records
from .audit import digest
from .course_builder import identifier
from .course_extend import CARDS, Workspace, brief, dump, install, similar
from .graph import prerequisite_closure
from .path_terms import audit_paths
from .programs import prompt_shape, recall_flags, validate_review, validate_tutorial, validate_unit
from .recall_checks import _leak

PROMPTS = Path(__file__).parents[2] / "factory/prompts"
ATTEMPTS, ROUNDS = 5, 3
ENTRY = "reads everyday English and can add, subtract and multiply small numbers"
UNIT = {"id", "title", "source", "lesson", "cards", "task", "answers", "solution", "tutorial", "review", "checks"}
CHANGE = {"cards", "tutorial", "review", "checks"}
CODE = re.compile(r"`[^`]*`|\$\$.*?\$\$|\$[^$]*\$", re.S)


class Pending(Exception):
    """A reply is missing. Everything that does not depend on it goes on."""


def fail(errors):
    return errors, []


def words(text):
    return len(CODE.sub("x", text).split())


def texts(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for k, v in value.items():
            if k not in ("source", "checks", "id"):
                yield from texts(v)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from texts(v)


def style(value):
    """Only prose. Code, formulas and accepted answers keep their characters."""
    for text in texts(value):
        prose = CODE.sub(" ", text)
        if match := re.search(r".{0,25}(?:[;—–]|https?://).{0,25}", prose):
            yield f"remove the semicolon, dash or link in “{match[0].strip()}”"
        if text.count("$") % 2 and "\\$" not in text:
            yield f"unbalanced $ in “{text[:50]}”"
        if re.search(r"[\x00-\x09\x0b-\x1f]", text):
            yield f"control character in “{text[:50]!r}”. Write \\\\ for a backslash in JSON"


class Run:
    def __init__(self, root):
        self.root = Path(root)
        self.scope = json.loads((self.root / "scope.json").read_text(encoding="utf-8"))
        self.course = self.scope["course"]
        self.waiting, self.open = [], []

    # Requests and replies

    def ask(self, name, prompt, data, check, draft=None):
        """Return a reply that passes its checks. Soft findings get one revision."""
        body = (PROMPTS / f"{prompt}.md").read_text(encoding="utf-8")
        key, faults, last, shown = digest([body, data, draft])[:10], None, None, False
        for attempt in range(ATTEMPTS):
            stem = f"{name}-{key}" + (f"-{attempt + 1}" if attempt else "")
            reply = (self.root / "replies" / f"{stem}.json").resolve()
            source = last or draft and self.keep(f"{name}-{key}-draft", draft)
            if not reply.exists():
                self.request(stem, body, data, reply, source, faults)
                raise Pending
            try:
                value = json.loads(reply.read_text(encoding="utf-8"))
                hard, soft = check(value)
            except (ValueError, KeyError, TypeError, AttributeError, IndexError) as error:
                value, hard, soft = None, [f"{type(error).__name__}: {error}"], []
            if not hard and (not soft or shown):
                self.open.extend(f"{name}: {x}" for x in soft)
                return value
            shown = shown or bool(soft)
            faults, last = (hard, soft), reply
        raise ValueError(f"{name}: no valid reply after {ATTEMPTS} attempts: {faults}")

    def keep(self, stem, value):
        path = (self.root / "requests" / f"{stem}.json").resolve()
        if not path.exists():
            path.write_text(dump(value), encoding="utf-8")
        return path

    def request(self, stem, body, data, reply, source, faults):
        parts = [body.strip(), "# Data"]
        for title, value in data.items():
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

    def check_module(self, module, glossary):
        old = {u["id"]: u for u in self.scope["published"]}
        fresh = [r["id"] for r in module["lessons"] if r["id"] not in old]
        repair = {r["id"]: old[r["id"]]["gaps"] for r in module["lessons"] if r["id"] in old}
        cues = set(self.scope["cues"])

        def problems(at, unit, tutorial, review, checks):
            errors = []
            if review:
                validate_review(at, review)
            if tutorial:
                validate_tutorial(at, {**unit, "tutorial": tutorial, **({"review": review} if review else {})})
            for kind, item in (("practice", unit), ("review", review)):
                if kind in checks and (issue := answer_checks.mismatch(checks[kind], item["answers"])):
                    errors.append(f"{at}/{kind}: {issue}")
            return errors

        def cards(at, rows, first):
            shown = [{"id": f"{at} card {i}", "kind": "theorem", "front": q, "back": a}
                     for i, (q, a) in enumerate(rows, first)]
            errors = [f"{f['card']}: {f['check']}" for f in recall_flags([], shown)]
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
                    if set(unit["checks"]) != {"practice", "review"} or "primer" not in unit["tutorial"]:
                        raise ValueError(f"{at}: give a primer and checks for practice and review")
                    errors += problems(at, core, unit["tutorial"], unit["review"], unit["checks"])
                except ValueError as error:
                    errors.append(str(error))
                    continue
                if len(unit["cards"]) != CARDS:
                    errors.append(f"{at}: give exactly {CARDS} cards")
                errors += cards(at, unit["cards"], 1)
                errors += [f"{at}: {x}" for x in style({k: v for k, v in unit.items() if k != "answers"})]
                for item in glossary[at]:
                    found = unit["tutorial"]["primer"].find(item["sentence"])
                    use = term_records.locate(item, without_longer(item, glossary[at], unit["tutorial"]["primer"]))
                    if found < 0 or unit["tutorial"]["primer"].count(item["sentence"]) != 1:
                        errors.append(f"{at}: the primer needs this sentence once word for word: {item['sentence']}")
                    elif use is not None and use < found:
                        errors.append(f"{at}: the primer uses {item['term']} before the sentence that explains it")
                if not 40 <= words(unit["lesson"]) <= 130:
                    errors.append(f"{at}: the lesson has {words(unit['lesson'])} words. Use 50 to 110")
            revise = reply.get("revise", {})
            for key, gaps in repair.items():
                need = {g for g in gaps if g in ("cards", "tutorial", "review")}
                row = revise.get(key, {})
                if set(row) - CHANGE or need - set(row) or set(row) - need - {"checks"}:
                    errors.append(f"revise {key}: give exactly {sorted(need)} and checks")
                    continue
                unit = {k: old[key][k] for k in ("lesson", "task", "answers", "solution")}
                review = row.get("review")
                try:
                    if "tutorial" in row and "primer" not in row["tutorial"]:
                        raise ValueError(f"{key}: the guided example needs a primer")
                    errors += problems(key, unit, row.get("tutorial"), review, row.get("checks", {}))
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
        outline = [f"{i}. {r['id']}: {r['title']}. New: {r['new']}" for i, r in enumerate(self.rows, 1)]
        return {"Course": self.scope["about"], "What the learner knew before the course": self.scope["entry"],
                "Known terms": ", ".join([*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in glossary[k])]),
                "Outline of the whole course": "\n".join(outline), "Module": {"title": module["title"], "decision": module["decision"]},
                "Lessons": lessons}

    def blind(self, module, reply, glossary, wanted):
        """The learner's view without answers, solutions or checks."""
        old = {u["id"]: u for u in self.scope["published"]}
        fresh = {u["id"]: u for u in reply["units"]}
        rows = []
        for row in module["lessons"]:
            key = row["id"]
            unit = fresh.get(key) or old[key]
            change = reply.get("revise", {}).get(key, {})
            guide = change.get("tutorial") or unit.get("tutorial") or {}
            review = change.get("review") or unit.get("review")
            rows.append({"lesson": key, "title": unit["title"], "primer": guide.get("primer", ""), "text": unit["lesson"],
                         **{k: guide[k] for k in ("insight", "prompt", "steps", "check") if k in guide},
                         "cards": unit["cards"] + change.get("cards", []) if key in fresh or change.get("cards") else [],
                         "practice": unit["task"], "review": review and review["task"]})
        start = self.order.index(module["lessons"][0]["id"])
        outline = [f"{i}. {r['title']}. {r['new']}" for i, r in enumerate(self.rows[:start], 1)]
        return {"Course": self.scope["about"], "What the learner knew before the course": self.scope["entry"],
                "Known terms": ", ".join([*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in glossary[k])]),
                "Earlier lessons of the course": "\n".join(outline) or "none", "Lessons": rows,
                "Transfer tasks": reply["challenges"], "Tasks to solve": wanted}

    def compare(self, module, reply, solved):
        old = {u["id"]: u for u in self.scope["published"]}
        keys = {}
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
        return out + [f"{k}/review" for k, row in reply.get("revise", {}).items() if "review" in row and row != past.get(k)]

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
            if turn == ROUNDS:
                # The last look is a report. A disputed answer must not reach a learner unseen.
                self.open.extend(f"{name} after {ROUNDS} rounds: {x}" for x in found)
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
        old = {u["id"]: u for u in self.scope["published"]}
        fresh = {u["id"]: u for d in drafts for u in d["units"]}
        units, revise, last = [], {}, ""
        for key in self.order:
            terms = [{"term": i["term"], "aliases": i.get("aliases", []), "evidence": i["sentence"]} for i in glossary[key]]
            if key in fresh:
                units.append({**deepcopy(fresh[key]), "concepts": terms, "after": last})
            else:
                row = next((deepcopy(d["revise"][key]) for d in drafts if d.get("revise", {}).get(key)), {})
                shown = (row.get("tutorial") or {}).get("primer", old[key]["primer"]) + "\n" + old[key]["lesson"]
                extra = " ".join(i["sentence"] for i in glossary[key] if i["sentence"] not in shown)
                if extra and "tutorial" in row:
                    row["tutorial"]["primer"] = extra + " " + row["tutorial"]["primer"]
                elif extra:
                    row["opening"] = extra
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
        return draft

    def install(self, draft):
        space = Workspace(self.scope["workspace"])
        install(space, draft)
        return space

    def concepts(self, draft):
        """Register a term only where no earlier lesson of the course uses the word. Its term record stays."""
        space = self.install(draft)
        late = {(e["term"], e["node"]) for e in audit_paths(space.compile(), space.policy)["errors"] if e["course"] == self.course}
        names = {term for term, _ in late}
        for key, row in [*((u["id"], u) for u in draft["units"]), *draft["revise"].items()]:
            if row.get("concepts"):
                kept = [c for c in row["concepts"] if c["term"] not in names]
                if not kept:
                    self.open.append(f"{key}: an earlier lesson uses every term that this one explains: "
                                     + ", ".join(sorted(f"{t} in {n}" for t, n in late if t in {c['term'] for c in row['concepts']})))
                row["concepts"] = kept or row["concepts"]

    def terms(self, modules, draft, glossary):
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
        for turn in range(1, ROUNDS + 2):
            lessons = term_records.Lessons(self.install(draft).compile())
            for node in rows:
                own = [(n, r) for n in rows for r in rows[n] if r.get("quote") and "from" not in r]
                rows[node] = [settle(lessons, node, r, known + own) for r in rows[node]]
            ask = self.disputes(lessons, rows, records, legacy, todo)
            if not ask:
                return rows
            if turn > ROUNDS:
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
            for reply in self.each(range(len(groups)), decide):
                for r in reply.get("settled", []):
                    node = r["lesson"]
                    row = {k: v for k, v in r.items() if k not in ("lesson", "gap")}
                    if "gap" in r:
                        insert(draft, node.split(":")[-1], r)
                        row["quote"] = r["gap"]
                    rows[node] = [x for x in rows[node] if x["term"].casefold() != row["term"].casefold()] + [row]

    def disputes(self, lessons, rows, records, legacy, todo):
        """Terms without a valid row, then terms used before a later lesson explains them."""
        asked = {n: v for n, v in term_records.look_up(lessons, rows).items()}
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
        for node, items in course.items():
            for row in items["terms"]:
                if "quote" not in row or "from" in row:
                    continue
                forms = {w.casefold() for w in [row["term"], *row.get("aliases", [])]}
                for earlier in lessons.known[node] & rows.keys():
                    listed = {w.casefold() for r in rows[earlier] for w in [r["term"], *r.get("aliases", [])]}
                    if not forms & listed and lessons.first_use(earlier, row) is not None:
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
        glossary = self.glossary(modules)
        first = self.each(modules, lambda m: self.ask(f"{m['id']}-write", "write", self.module(m, glossary), self.check_module(m, glossary)))
        crossed = self.crossings(modules, first, glossary)
        pairs = list(zip(modules, first))
        drafts = self.each(pairs, lambda p: self.finish(p[0], p[1], glossary, crossed[p[0]["id"]]))
        final = self.final(modules, drafts)
        draft = self.assemble(modules, drafts, glossary, final)
        rows = self.terms(modules, draft, glossary)
        self.concepts(draft)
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


def settle(lessons, node, row, known):
    """Point to the lesson of this course that explains the term. The learner has read it."""
    if not term_records.fault(lessons, node, row):
        return row
    forms = {w.casefold() for w in [row["term"], *row.get("aliases", [])]}
    for source, item in known:
        others = {w.casefold() for w in [item["term"], *item.get("aliases", [])]}
        if not {f.rstrip("s") for f in forms} & {o.rstrip("s") for o in others}:
            continue
        extra = [w for w in [item["term"], *item.get("aliases", [])] if w.casefold() != row["term"].casefold()]
        new = {"term": row["term"], **({"aliases": extra} if extra else {}), "quote": item["quote"],
               **({"from": source} if source != node else {})}
        if not term_records.fault(lessons, node, new):
            return new
    return row


def insert(draft, key, row):
    """Explain a missing term right before the primer first needs it."""
    unit = next((u for u in draft["units"] if u["id"] == key), None) or draft["revise"].setdefault(key, {})
    if "tutorial" not in unit:
        unit["opening"] = " ".join(filter(None, [unit.get("opening"), row["gap"]]))
        return
    parts = term_records.SENTENCE.split(unit["tutorial"]["primer"])
    at = next((i for i, text in enumerate(parts) if term_records.locate(row, text) is not None), len(parts))
    unit["tutorial"]["primer"] = " ".join([*parts[:at], row["gap"], *parts[at:]])


def begin(root, workspace, course):
    """Freeze the published state, so a run does not change its inputs halfway."""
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
    audience = f"Motivated beginners in this subject. The learner {ENTRY} and has completed the earlier lessons listed below."
    scope = {"course": course, "workspace": str(Path(workspace).resolve()), "audience": audience,
             "about": {"title": row["title"], "outcome": row["outcome"], "audience": audience},
             "entry": {"foundations": shared, "earlier courses": entry}, "terms": sorted(terms, key=str.casefold),
             "published": published, "final": bool(row.get("challenges")), "cues": sorted(cues)}
    root = Path(root)
    for name in ("requests", "replies"):
        (root / name).mkdir(parents=True, exist_ok=True)
    with (root / "scope.json").open("x", encoding="utf-8") as file:
        file.write(dump(scope))


def advance(root):
    """Return the requests that wait for a reply. An empty list means the draft is ready."""
    run = Run(root)
    try:
        run.advance()
    except Pending:
        pass
    return run


def without_longer(item, terms, text):
    """Blank out longer terms, so that "buffer" is not found inside "buffer frame". Positions stay the same."""
    own = [n.casefold() for n in [item["term"], *item.get("aliases", [])]]
    names = [n for t in terms if t is not item for n in [t["term"], *t.get("aliases", [])]
             if any(o != n.casefold() and re.search(rf"\b{re.escape(o)}\b", n.casefold()) for o in own)]
    for name in sorted(names, key=len, reverse=True):
        text = re.sub(rf"\b{re.escape(name)}\b", lambda m: "_" * len(m[0]), text, flags=re.I)
    return text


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
    with urlopen(Request(url, headers={"User-Agent": "osblp-link-check"}), timeout=30) as reply:
        return json.load(reply)


def answer(command, path):
    """The command reads the request from standard input and writes the reply file or prints the JSON."""
    target = path.parent.parent / "replies" / f"{path.stem}.json"
    done = subprocess.run(command, shell=True, input=path.read_text(encoding="utf-8"), capture_output=True, text=True)
    if not target.exists():
        body = re.search(r"\{.*\}", done.stdout, re.S)
        if done.returncode or not body:
            raise ValueError(f"{path.name}: no reply. {done.stderr[-300:]}")
        target.write_text(body[0], encoding="utf-8")


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = cli.add_subparsers(dest="action", required=True)
    start = sub.add_parser("start")
    start.add_argument("dir", type=Path)
    start.add_argument("workspace", type=Path)
    start.add_argument("course")
    sub.add_parser("next").add_argument("dir", type=Path)
    sub.add_parser("links", help="Look up the source article of each lesson in draft.json").add_argument("dir", type=Path)
    loop = sub.add_parser("run")
    loop.add_argument("dir", type=Path)
    loop.add_argument("--agent", required=True)
    loop.add_argument("--jobs", type=int, default=4)
    args = cli.parse_args(argv)
    try:
        if args.action == "start":
            begin(args.dir, args.workspace, args.course)
        if args.action == "links":
            units = json.loads((args.dir / "draft.json").read_text(encoding="utf-8"))["units"]
            print("\n".join(absent(units, fetch)) or "Every article exists.")
            return
        while True:
            run = advance(args.dir)
            if args.action != "run" or not run.waiting:
                break
            with ThreadPoolExecutor(args.jobs) as pool:
                list(pool.map(lambda p: answer(args.agent, p), run.waiting))
    except (OSError, KeyError, TypeError, ValueError) as error:
        cli.exit(1, f"Course run failed: {type(error).__name__}: {error}\n")
    if run.waiting:
        print(f"{len(run.waiting)} requests wait for a reply:")
        print("\n".join(map(str, run.waiting)))
        return
    print(f"The draft is ready with {len(run.open)} open points in {args.dir / 'open.json'}. Inspect them, then install it:")
    print(f"python -m osblp.course_extend apply {run.scope['workspace']} {args.dir / 'draft.json'} --terms {args.dir / 'rows.json'}")


if __name__ == "__main__":
    main()
