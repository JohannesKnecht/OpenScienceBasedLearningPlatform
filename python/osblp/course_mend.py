"""Test written modules like a learner and let the author change exactly what the test found.

`Mending` is the part of a course run that follows the writing. One separate run reads, solves and
checks each module and rewrites what a beginner cannot follow. The author answers its findings with
single changed fields, and only changed lessons are solved again. At the end the whole draft is installed on trial, and the author removes what is left.
"""
from collections import defaultdict
from copy import deepcopy
from functools import cached_property
import json
import re
from types import SimpleNamespace

from . import term_records
from .audit import digest
from .course_extend import TEXT, Workspace, correct, dump, inspect, install
from .course_text import fail

GUIDE = ("primer", "insight", "prompt", "steps", "check")
WRITTEN = ("title", "lesson", "cards", "task", "answers", "solution", "review", "checks")
ROUNDS, TRIALS = 3, 3
LATE = "repaired after the last blind solution"
UNCLEAR = "found in the clearer text"  # The author gets each of these points at the end.


SAY = [(re.compile(p), text) for p, text in (
    (r"^(\S+) \[(.+)\] uses the term before (\S+) explains it$",
     "{0}: this lesson uses the word “{1}”, but only the later lesson {2} explains it. Use another word. "
     "If you mean something else here, keep it and add it to `terms` with a note"),
    (r"^(\S+) \[(.+)\] is used before its explanation$",
     "{0}: this lesson uses “{1}” before the sentence that explains it. Move the sentence or use another word before it"),
    (r"^(\S+) \[(.+)\] quotes a sentence that is not in a teaching passage of \S+$",
     "{0}: this lesson uses “{1}”, but no sentence explains it any more. Add it to `terms` with the sentence that explains it, or use another word"),
    (r"^(\S+) (\S+): (.+) used before introduction \(([\s\S]*)\)$",
     "{0} {1}: “{2}” is used before a lesson explains it, here: {3}"),
    (r"^(\S+) repeats the form of (\S+)$",
     "{0}: this prompt has almost the same wording as {1}. Give it another situation or question"))]


def blocks(text):
    """The words of a finding that can be lesson IDs."""
    return re.findall(r"[a-z0-9][a-z0-9-]*", text)


def say(text, course):
    """An error of the installation as an instruction that names the word and the place."""
    text = text.replace(f"{course}:", "")
    for pattern, line in SAY:
        if match := pattern.match(text):
            return line.format(*match.groups())
    return text


class Mending:
    """Expects the plan, the checks and `ask` of a course run."""

    def published(self):
        return {u["id"]: u for u in self.scope["published"]}

    def taught(self, module, reply, glossary):
        """The sentences that explain the terms of each lesson. Published lessons bring the ones that learners read."""
        old, out = self.published(), {}
        for key in (r["id"] for r in module["lessons"]):
            out[key] = [{k: i[k] for k in ("term", "aliases", "sentence") if k in i} for i in glossary[key]]
            if key in old:
                have = {i["term"].casefold() for i in out[key]}
                out[key] += [{"term": s["term"], "aliases": s.get("aliases", []), "sentence": s["evidence"]}
                             for s in self.bank.first.get(f"{self.course}:{key}", []) if s["term"].casefold() not in have]
        return out

    @cached_property
    def bank(self):
        """The first explanations and term records that are published, and the sentences that other courses quote."""
        space = Workspace(self.scope["workspace"])
        records, first, quoted = space.read(term_records.RECORDS), defaultdict(list), defaultdict(set)
        for spec in space.policy["concepts"]:
            first[spec["introducedBy"]].append(spec)
        for node, record in records.items():
            for row in record["terms"]:
                if row.get("from", "").startswith(f"{self.course}:") and node.split(":")[0] != self.course:
                    quoted[row["from"]].add(row["quote"])
        return SimpleNamespace(records=records, first=first, quoted=quoted)

    def fill(self, module, reply, taught):
        """Put the missing sentences of the glossary in front of a published introduction, so that a reader sees them."""
        reply, old = deepcopy(reply), self.published()
        for key in (r["id"] for r in module["lessons"] if r["id"] in old):
            row = reply.setdefault("revise", {}).setdefault(key, {})
            now = self.flat(module, reply, {key: []}, [key])["lessons"][key]
            shown = now["primer"] + "\n" + now["lesson"]
            if extra := [i["sentence"] for i in taught[key] if i["sentence"] not in shown]:
                self.rewrite(row, {**now, "primer": " ".join([*extra, now["primer"]]).strip()}, taught[key])
        return reply

    def rewrite(self, row, now, terms):
        row["text"] = {k: now[k] for k in TEXT if k in now}
        row["evidence"] = [{"term": t["term"], "aliases": t.get("aliases", []), "evidence": t["sentence"]}
                           for t in terms if "sentence" in t]
        row.pop("opening", None), row.pop("note", None)

    def flat(self, module, reply, taught, keys, fixed=None):
        """One flat object per lesson, so that a change names a short way such as lessons/old-keys/primer.

        `fixed` holds more sentences that a term record or the word list quotes."""
        old, fresh, out = self.published(), {u["id"]: u for u in reply["units"]}, {}
        for key in keys:
            row = reply.get("revise", {}).get(key, {})
            unit = fresh.get(key) or correct(old[key], row.get("corrections", []))
            guide = {**(unit.get("tutorial") or {}), **(row.get("tutorial") or {}), **row.get("text", {})}
            primer = " ".join(filter(None, [row.get("opening"), guide.get("primer"), row.get("note")]))
            keep = sorted({*self.bank.quoted.get(f"{self.course}:{key}", ()), *(fixed or {}).get(key, ())})
            out[key] = {"title": unit["title"], **({"published": True} if key in old else {}), "primer": primer,
                        "lesson": guide.get("lesson") or unit["lesson"], **{k: guide[k] for k in GUIDE[1:] if k in guide},
                        "cards": unit["cards"] + row.get("cards", []), "task": unit["task"], "answers": unit["answers"],
                        "solution": unit["solution"], "review": row.get("review") or unit.get("review"),
                        "checks": unit.get("checks") or row.get("checks", {}), "terms": taught[key],
                        **({"keep": keep} if keep else {})}
        return deepcopy({"lessons": out, "transfer": reply["challenges"]})

    def unflat(self, module, reply, before, after):
        """Write changed objects back. Published material changes only where saved progress stays valid."""
        new, old, taught, errors = deepcopy(reply), self.published(), {}, []
        if not isinstance(after.get("lessons"), dict) or after["lessons"].keys() != before["lessons"].keys():
            return new, taught, [f"give exactly these lessons: {list(before['lessons'])}"]
        new["challenges"] = after.get("transfer", before["transfer"])
        fresh = {u["id"]: u for u in new["units"]}
        for key, now in after["lessons"].items():
            was = before["lessons"][key]
            if set(now) != set(was):
                errors.append(f"{key}: keep exactly these fields: {sorted(was)}")
                continue
            taught[key] = now["terms"]
            if now == was:
                continue
            if key in fresh:
                fresh[key].update({k: now[k] for k in WRITTEN})
                fresh[key]["tutorial"] = {k: now[k] for k in GUIDE if k in now}
                continue
            row, count = new.setdefault("revise", {}).setdefault(key, {}), len(old[key]["cards"])
            if any(now[k] != was[k] for k in ("title", "answers", "published")) or len(now["cards"]) != len(was["cards"]) \
                    or now["review"] != was["review"] and "review" not in row or now.get("keep") != was.get("keep"):
                errors.append(f"{key}: the title, answers, review, number of cards and kept sentences of a published lesson stay")
                continue
            places = [(old[key][f], was[f], now[f]) for f in ("task", "solution")]
            places += [(old[key]["cards"][i][j], was["cards"][i][j], now["cards"][i][j]) for i in range(count) for j in (0, 1)]
            pairs = row.get("corrections", [])
            for first, last, text in places:
                if text != last:
                    pairs = [p for p in pairs if p[0] not in first] + [[first, text]]
            for field, value in (("corrections", pairs), ("cards", now["cards"][count:]), ("checks", now["checks"])):
                if value:
                    row[field] = value
            if "review" in row:
                row["review"] = now["review"]
            if any(now.get(k) != was.get(k) for k in TEXT) or now["terms"] != was["terms"] and "text" in row:
                self.rewrite(row, now, now["terms"])
        return new, taught, errors

    def mend(self, name, module, reply, taught, found, notes=None, fixed=None):
        """Only lessons that a finding or note names are sent, and only changed fields come back."""
        ids, notes = [r["id"] for r in module["lessons"]], notes or {}
        named = [k for k in ids if k in notes or any(k in blocks(x) for x in found)]
        before = self.flat(module, reply, taught, named or ids, fixed)
        start = self.order.index(ids[0])
        known = [*self.scope["terms"], *(i["term"] for k in self.order[:start] for i in self.words.get(k, []))]
        data = {"Course": self.scope["about"], "Known terms": ", ".join(known),
                "Findings": [f"{i}. {x}" for i, x in enumerate(found, 1)] or "none", "Notes of the beginner": notes or "none"}

        def check(answer):
            errors = self.weigh(module, reply, taught, before, answer)[2]
            if odd := set(answer) - {"lessons", "transfer", "decisions"}:
                errors.append(f"give only lessons, transfer and decisions, not {sorted(odd)}")
            errors += [f"{u['id']}: write the primer and the lesson" for u in reply["units"] if "primer" not in u["tutorial"]
                       and (now := answer["lessons"].get(u["id"], {})) and (not now["primer"].strip() or now["lesson"] == u["lesson"])]
            if [d.get("finding") for d in answer.get("decisions", [])] != list(range(1, len(found) + 1)):
                errors.append(f"decisions must cover the findings 1 to {len(found)} in order")
            return fail(errors)
        # A complete module may stay as it was.
        stay = {**before, "decisions": [{"change": "none"} for _ in found]} if all("primer" in u["tutorial"] for u in reply["units"]) else None
        answer = self.ask(name, "mend", data, check, before, stay and (lambda _: stay))
        new, part, _ = self.unflat(module, reply, before, answer)
        return new, {**taught, **part}, [d["change"] for d in answer["decisions"]]

    def weigh(self, module, reply, taught, before, answer):
        """The module with the changed objects, its new sentences and every rule that the change breaks."""
        new, part, errors = self.unflat(module, reply, before, answer)
        if errors:
            return new, part, errors
        # A fault that stood there before must not stop the repair of another lesson.
        start, sentences = ({k: [t for t in v if "sentence" in t] for k, v in x.items()} for x in (taught, {**taught, **part}))
        earlier = self.check_module(module, {**self.words, **start}, (30, 200))(self.plain(reply))[0]
        hard, _ = self.check_module(module, {**self.words, **sentences}, (30, 200))(self.plain(new))
        hard = [x for x in hard if x not in earlier]
        hard += [f"{k}: keep this sentence word for word: {x}" for k, now in answer["lessons"].items() for x in now.get("keep", [])
                 if not any(x in now.get(field, "") for field in ("primer", "lesson", "insight"))]
        rows = [{"id": k, **before["lessons"][k], "terms": start[k], "keep": []}
                for k in answer["lessons"] if new.get("revise", {}).get(k, {}).get("text")]
        hard += self.check_clear(rows)({r["id"]: {**{k: v for k, v in answer["lessons"][r["id"]].items() if k in TEXT},
                                                  "terms": sentences[r["id"]]} for r in rows})[0]
        hard += [f"{k}: the note for {t.get('term')} needs a reason of three or more words" for k, v in part.items() for t in v
                 if "sentence" not in t and len(str(t.get("note", "")).split()) < 3]
        return new, part, hard

    def edit(self, module, reply, taught, better):
        """Take the clearer texts of the first reader. One that breaks a rule goes to the author with the reason."""
        left = {}
        for key, texts in better.items():
            before = self.flat(module, reply, taught, [key])
            after = deepcopy(before)
            now, named = after["lessons"][key], {t["term"].casefold(): t for t in texts.get("terms", [])}
            now.update({k: v for k, v in texts.items() if k in TEXT})
            now["terms"] = [{**t, **named.pop(t["term"].casefold(), {})} for t in now["terms"]] + list(named.values())
            new, part, errors = self.weigh(module, reply, taught, before, after)
            if errors:
                left[key] = {"suggested": texts, "broken rules": errors}
            else:
                reply, taught = new, {**taught, **part}
        return reply, taught, left

    def plain(self, reply):
        """What the check of a freshly written module knows."""
        out = deepcopy(reply)
        gaps = {k: {g for g in u["gaps"] if g in ("cards", "tutorial", "review")} for k, u in self.published().items()}
        out["revise"] = {k: {f: v for f, v in row.items() if f in {"checks", "corrections"} | gaps.get(k, set())}
                         for k, row in reply.get("revise", {}).items()}
        out["revise"] = {k: row for k, row in out["revise"].items() if row or gaps.get(k)}
        return out

    def improve(self, module, reply, crossed, glossary):
        """Take the module, correct it and take the changed lessons again until nothing is disputed."""
        name, ids = module["id"], [r["id"] for r in module["lessons"]]
        taught = self.taught(module, reply, glossary)
        reply = self.fill(module, reply, taught)
        found, shown = list(crossed), ids
        bare = {u["id"] for u in reply["units"] if "primer" not in u["tutorial"]}
        for turn in range(1, ROUNDS + 1):
            keys = self.keys(module, reply)
            wanted = [t for t in keys if t.split("/")[0] in shown]

            def solved(r, wanted=wanted, notes=turn == 1):
                errors = [] if set(r["answers"]) == set(wanted) else [f"answer exactly these tasks: {wanted}"]
                if not all({"lesson", "where", "problem", "fix"} <= set(x) for x in r["faults"]):
                    errors.append("give lesson, where, problem and fix for each fault")
                if notes and set(r.get("reader", {})) != set([] if self.scope.get("facts") else ids):
                    errors.append(f"give notes for exactly these lessons: {ids}")
                if notes and (left := [k for k in ids if k in bare and not {"primer", "lesson"} <= set(r.get("better", {}).get(k, {}))]):
                    errors.append(f"better needs a primer and a lesson for {left}")
                if notes and (odd := set(r.get("better", {})) - set(ids)):
                    errors.append(f"better names unknown lessons: {sorted(odd)}")
                return fail(errors)
            data, start = self.blind(module, reply, {**glossary, **taught}, wanted, shown), reply
            if turn == 1:
                for row, now in zip(data["Lessons"], self.flat(module, reply, taught, ids)["lessons"].values()):
                    row.update({"terms": now["terms"], **({"keep": now["keep"]} if "keep" in now else {})})
            result = self.ask(f"{name}-{'review' if turn == 1 else 'solve'}-{turn}", "review" if turn == 1 else "solve", data, solved)
            found += self.compare(module, reply, result, keys)
            better = result.get("better", {})
            reply, taught, left = self.edit(module, reply, taught, better)
            notes = {k: v for k, v in result.get("reader", {}).items() if k not in better and v.get("clear", 5) < 4}
            if found or notes or left:
                reply, taught, _ = self.mend(f"{name}-mend-{turn}", module, reply, taught, found, {**notes, **left})
            before, after = (self.flat(module, r, taught, ids) for r in (start, reply))
            shown = [k for k in ids if before["lessons"][k] != after["lessons"][k]]
            last, found = found, []
            if not shown:
                return reply, taught
        # The last changes have no blind solution. A person should look at exactly these lessons.
        self.open.extend(f"{name}: {LATE}. {x}" for x in last)
        return reply, taught

    def keys(self, module, reply):
        """The accepted answers of every task that a learner of this module meets."""
        old, out = self.published(), {}
        fresh = {u["id"]: u for u in reply["units"]}
        for key in (r["id"] for r in module["lessons"]):
            unit = fresh.get(key) or old[key]
            review = reply.get("revise", {}).get(key, {}).get("review") or unit["review"]
            out[f"{key}/practice"] = unit["answers"]
            if review:
                out[f"{key}/review"] = review["answers"]
        return out

    # The whole draft

    def trial(self, draft, rows):
        """Everything that would stop the installation. The result is kept, because the full check takes a while."""
        path = self.root / "trials" / f"{digest([draft, rows])[:12]}.json"
        if not path.exists():
            before, after = (Workspace(self.scope["workspace"]) for _ in range(2))
            try:
                install(after, draft)
                report = inspect(before, after, [self.course], terms=rows, hints=False, nearby=True)[self.course]
                errors = report["errors"] + [f"{n} has no term record" for n in report["terms"]
                                              if n.split(":")[0] == self.course and n not in rows]
            except (KeyError, TypeError, ValueError) as error:
                errors = [str(error)]
            path.parent.mkdir(exist_ok=True)
            path.write_text(dump(errors), encoding="utf-8")
        return json.loads(path.read_text(encoding="utf-8"))

    @staticmethod
    def spans(modules, sizes):
        """The places of the transfer tasks of each module in the list of the course."""
        return {m["id"]: range(sum(sizes[:i]), sum(sizes[:i + 1])) for i, m in enumerate(modules)}

    def piece(self, module, draft, rows, span):
        """The part of a finished draft that belongs to one module, the sentences that explain its words and others that must stay."""
        ids = [r["id"] for r in module["lessons"]]
        part = {"units": [{k: v for k, v in u.items() if k not in ("concepts", "after")} for u in draft["units"] if u["id"] in ids],
                "revise": {k: {f: v for f, v in r.items() if f != "concepts"} for k, r in draft["revise"].items() if k in ids},
                "challenges": [draft["challenges"][i] for i in span]}
        shown = self.flat(module, part, {k: [] for k in ids}, ids)["lessons"]
        own = {k: [r for r in rows.get(f"{self.course}:{k}", []) if r.get("quote") and "from" not in r] for k in ids}
        taught = {k: [{"term": r["term"], "aliases": r.get("aliases", []), "sentence": r["quote"]}
                      for r in own[k] if r["quote"] in shown[k]["primer"]] for k in ids}
        return part, taught, {k: self.quotes(draft, k, own[k], taught[k], shown[k]) for k in ids}

    def last(self, modules, sizes, draft, rows):
        """The author removes what the last reviewers and the installation on trial still found."""
        home, spans = {r["id"]: m["id"] for m in modules for r in m["lessons"]}, self.spans(modules, sizes)
        left = [x for x in self.open if UNCLEAR in x]
        others = [x for x in self.open if x not in left and not x.startswith("trial: ")]
        for turn in range(1, TRIALS + 1):
            self.trim(draft, rows)
            errors = self.trial(draft, rows)
            found = {m["id"]: [x.split(": ", 1)[1] for x in left if x.startswith(f"{m['id']}: ")] for m in modules}
            for text in (say(x, self.course) for x in errors):
                if key := next((w for w in blocks(text) if w in home), None):
                    found[home[key]].append(text)
            todo = [m for m in modules if found[m["id"]]]
            if not todo:
                break

            def fix(module, found=found, turn=turn):
                part, taught, fixed = self.piece(module, draft, rows, spans[module["id"]])
                return module, part, taught, self.mend(f"{module['id']}-last-{turn}", module, part, taught, found[module["id"]], fixed=fixed)
            for module, _, was, (new, now, _) in self.each(todo, fix):
                self.put(draft, rows, module, spans[module["id"]], new, was, now)
            left = []
        self.trim(draft, rows)
        self.open = others + left + [f"trial: {x}" for x in self.trial(draft, rows)]

    def trim(self, draft, rows):
        """A repaired lesson may have lost a word. Its row then settles nothing.

        A short form that several earlier lessons use, such as factor for delay factor, names something else there. If only this
        form links the term to its sentence, a note keeps that sentence."""
        lessons = term_records.Lessons(self.install(draft).compile())
        for node in rows:
            rows[node] = [r for r in rows[node] if lessons.first_use(node, r) is not None]
        for node, row in [(n, r) for n in rows for r in rows[n] if r.get("quote") and "from" not in r and r.get("aliases")]:
            for name in list(row["aliases"]):
                early = [n for n in lessons.known[node] & rows.keys() if lessons.first_use(n, {"term": name}) is not None]
                if len(early) < 3 or lessons.first_use(node, {"term": row["term"]}) is None:
                    continue
                row["aliases"] = [a for a in row["aliases"] if a != name]
                if "quote" in row and term_records.fault(lessons, node, row) is not None:
                    row["note"] = f"The lesson explains it with the shorter word {name}: {row.pop('quote')}"
        self.follow(lessons, draft, rows)

    def follow(self, lessons, draft, rows):
        """An author may drop, move or merge the sentence that a row quotes. Another sentence that explains the word takes its place.

        Every lesson first looks for it in its own text. Then the later lessons follow."""
        from .course_run import settle, stem  # The run builds on this module.

        def kin(row, other):
            """One of the two terms must be a name of the other one. Two terms can share a short form such as factor."""
            mine, names = ([stem(w) for w in [r["term"], *r.get("aliases", [])]] for r in (row, other))
            return mine[0] in names or names[0] in mine
        for cited in (False, True):
            known = [(n, r) for n in rows for r in rows[n] if r.get("quote") and "from" not in r and not term_records.fault(lessons, n, r)]
            for node, i, row in [(n, i, r) for n in rows for i, r in enumerate(rows[n]) if "quote" in r and ("from" in r) == cited]:
                if not term_records.fault(lessons, node, row):
                    continue
                near = sorted((x for x in known if kin(row, x[1])), key=lambda x, node=node, row=row: (x[0] != node, x[0] != row.get("from")))
                new = settle(lessons, node, row, near)
                if new is row:
                    # The word may stand first in the sentence that explains a longer term.
                    whole = ({"term": row["term"], "quote": r["quote"]} for n, r in known if n == node)
                    new = next((r for r in whole if not term_records.fault(lessons, node, r)), row)
                rows[node][i] = new
        for key, unit in [*((u["id"], u) for u in draft.get("units", [])), *draft.get("revise", {}).items()]:
            node, keep = f"{self.course}:{key}", []
            for spec in unit.get("concepts", []):
                if lessons.explanation(node, spec["evidence"]) is None:
                    row = next((r for r in rows.get(node, []) if r["term"] == spec["term"] and "from" not in r), {})
                    if "quote" not in row or term_records.fault(lessons, node, row):
                        continue
                    spec = {**spec, **{k: row[k] for k in ("aliases",) if k in row}, "evidence": row["quote"]}
                keep.append(spec)
            if "concepts" in unit:
                unit["concepts"] = keep

    def quotes(self, draft, key, own, taught, shown):
        """Sentences that the word list or a term record needs, although they are not listed as explanations."""
        specs = next((x.get("concepts", []) for x in [*[u for u in draft["units"] if u["id"] == key], draft["revise"].get(key, {})] if x), [])
        named = {s["term"] for s in specs}
        needed = [r["quote"] for r in own] + [s["evidence"] for s in specs] \
            + [s["evidence"] for s in self.bank.first.get(f"{self.course}:{key}", []) if s["term"] not in named]
        text = "\n".join(shown.get(k, "") for k in ("primer", "lesson", "insight"))
        return {x for x in needed if x in text} - {t["sentence"] for t in taught}

    @staticmethod
    def requote(draft, rows, node, old, new):
        """Every row and every first explanation that quoted a sentence of this lesson follows its new wording."""
        for place, items in rows.items():
            for row in items:
                if row.get("quote") == old and row.get("from", place) == node:
                    row["quote"] = new
        for unit in [*draft["units"], *draft["revise"].values()]:
            for spec in unit.get("concepts", []):
                if spec["evidence"] == old:
                    spec["evidence"] = new

    def put(self, draft, rows, module, span, new, was, now):
        """Write a repaired module into the draft and renew the quotes of its terms everywhere."""
        fresh = {u["id"]: u for u in new["units"]}
        for unit in draft["units"]:
            unit.update(fresh.get(unit["id"], {}))
        for key, row in new["revise"].items():
            node, old = f"{self.course}:{key}", draft["revise"].get(key, {})
            draft["revise"][key] = {**{k: v for k, v in row.items() if k != "evidence"}, **{k: v for k, v in old.items() if k == "concepts"}}
            if draft["revise"][key] != old and node not in rows and node in self.bank.records:
                # This lesson did not change until now, so its rows are still in the bank.
                rows[node] = deepcopy(self.bank.records[node]["terms"])
        draft["challenges"][span.start:span.stop] = new["challenges"]
        for key, terms in now.items():
            node = f"{self.course}:{key}"
            old = {t["term"].casefold(): t["sentence"] for t in was[key]}
            for term in terms:
                name, sentence = term["term"].casefold(), term.get("sentence")
                if sentence and old.get(name) == sentence:
                    continue
                if sentence and name in old:
                    self.requote(draft, rows, node, old[name], sentence)
                    continue
                row = {"term": term["term"], **({"aliases": term["aliases"]} if term.get("aliases") else {}),
                       **({"quote": sentence} if sentence else {"note": term["note"]})}
                rows[node] = [r for r in rows.get(node, []) if r["term"].casefold() != name] + [row]
