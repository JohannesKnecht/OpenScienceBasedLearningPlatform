"""Let a fresh reader go through all finished lessons before they are published.

The test of a module ends before the last repairs, and after them nobody reads the lessons as a whole. This step does. A reader
takes a few neighbouring lessons at a time, as a teacher and as a beginner, and proposes exact replacements. A separate run tries
to refute each one. Rules put the rest into the draft, and the author repairs what breaks a rule. Then the changed lessons are
read once more.
"""
from collections import defaultdict
from copy import deepcopy

from . import term_records
from .course_extend import dump
from .course_mend import LATE, UNCLEAR
from .course_text import fail, paragraphs, style

PACKET, TURNS = 4, 2  # Lessons per request. A reader of eight lessons finds a third less. The skeptic takes two packets.
KINDS = {"wrong", "unfair task", "missing answer", "unexplained", "confusing", "contradiction", "gives the answer away", "disconnected"}
RANKS, PLACES = ("must", "should"), ("primer", "lesson", "insight")
FIXED = {"title", "answers", "review"}  # Learners know these parts of a published lesson.
HIDDEN = {"checks", "keep", "terms"}    # The readers need no bookkeeping.


def spot(shown, at):
    """The object and the key that a way such as lessons/old-keys/steps/1/0 names."""
    box, *way, last = shown, *at.strip("/").split("/")
    for step in way:
        box = box[int(step)] if isinstance(box, list) else box[step]
    return box, int(last) if isinstance(box, list) else last


def misfit(shown, change):
    """Why a change does not fit the text. None means that it does."""
    if set(change) != {"at", "old", "new"} or not all(isinstance(v, str) for v in change.values()):
        return "a change has exactly at, old and new"
    at, old, new = change["at"], change["old"], change["new"]
    way = at.strip("/").split("/")
    try:
        box, key = spot(shown, at)
        text = box[key]
    except (KeyError, IndexError, ValueError, TypeError):
        return f"{at} names no text of these lessons"
    if way[0] == "lessons" and (len(way) < 3 or way[2] in HIDDEN | {"known", "published"}):
        return f"{at} names no text of these lessons"
    if way[0] == "lessons" and shown["lessons"][way[1]].get("published") and way[2] in FIXED:
        return f"{at}: this part of a published lesson stays"
    if key == "answers":
        return None if not old and new.strip() and new not in text else f"{at}: leave old empty and give a new spelling"
    if not isinstance(text, str):
        return f"{at} is not a single text"
    if not old.strip() or text.count(old) != 1:
        return f"{at}: old must stand there exactly once word for word: {old[:80]}"
    return f"{at}: old and new are the same" if old == new else None


def reworded(text, start, stop, terms, old):
    """The first sentence in a replaced part of a text that names all of these terms. It takes the place of the old one."""
    at = 0
    for sentence, _ in term_records.sentences(text):
        at = text.index(sentence, at)
        if at < stop and at + len(sentence) > start and terms and all(term_records.locate(t, sentence) is not None for t in terms):
            return sentence
        at += len(sentence)
    return old


def changed(shown, changes, named):
    """The lessons and tasks with these changes. A list of sentences that term records quote follows each new wording.

    `named` gives the terms that a sentence of a lesson explains."""
    shown = deepcopy(shown)
    for change in changes:
        (box, key), way = spot(shown, change["at"]), change["at"].strip("/").split("/")
        if key == "answers":
            box[key].append(change["new"])
            continue
        start = box[key].index(change["old"])
        stop = start + len(change["new"])
        was, box[key] = box[key], box[key][:start] + change["new"] + box[key][start + len(change["old"]):]
        if way[0] != "lessons" or key not in PLACES:
            continue
        for term in box["terms"]:
            if (old := term.get("sentence", "")) and old in was and old not in box[key]:
                term["sentence"] = reworded(box[key], start, stop, [term], old)
        # Other courses may quote a published lesson, so its sentences stay.
        if "keep" in box and not box.get("published"):
            box["keep"] = [reworded(box[key], start, stop, named(way[1], old), old) if old in was and old not in box[key] else old
                           for old in box["keep"]]
    return shown


class Reading:
    """The finished draft of a run, seen as whole lessons and transfer tasks."""

    def __init__(self, run, modules, sizes, draft, rows):
        self.run, self.draft, self.rows, self.modules = run, draft, rows, modules
        self.spans = run.spans(modules, sizes)
        self.home = {r["id"]: m for m in modules for r in m["lessons"]}

    def view(self):
        """All lessons and tasks as their reader needs them, with what earlier lessons explained."""
        lessons = {}
        for module in self.modules:
            keys = [r["id"] for r in module["lessons"]]
            part, taught, fixed = self.run.piece(module, self.draft, self.rows, self.spans[module["id"]])
            for key, row in self.run.flat(module, part, taught, keys, fixed)["lessons"].items():
                node = f"{self.run.course}:{key}"
                known = self.rows.get(node) or self.run.bank.records.get(node, {}).get("terms", [])
                lessons[key] = {**{k: v for k, v in row.items() if k not in HIDDEN}, "known": {r["term"]: r["quote"] for r in known if "from" in r}}
        return {"lessons": lessons, "transfer": {str(i): deepcopy(t) for i, t in enumerate(self.draft["challenges"])}}

    def changes(self, before):
        """The lessons and the transfer tasks that differ from an earlier view."""
        now = self.view()
        return ([k for k, v in now["lessons"].items() if any(v[f] != before["lessons"][k].get(f) for f in v if f != "known")],
                [i for i, t in now["transfer"].items() if t != before["transfer"][i]])

    def packets(self, keys, tasks):
        """Neighbouring lessons, and each transfer task together with the last lesson that it needs."""
        order = self.run.order.index
        last = {i: max(self.draft["challenges"][int(i)]["targets"], key=order) for i in tasks}
        keys = sorted({*keys, *last.values()}, key=order)
        for i in range(0, len(keys), PACKET):
            some = keys[i:i + PACKET]
            yield some, [t for t in tasks if last[t] in some]

    def read(self, turn, packets):
        """One reader for each packet and one skeptic for all of them. Return the findings that hold up."""
        run, view, about = self.run, self.view(), {"Course": self.run.scope["about"]}

        def misfits(rows, shown):
            return [f"finding {i}: {x}" for i, r in enumerate(rows, 1) for c in r.get("changes", []) if (x := misfit(shown, c))]

        def reader(packet):
            keys, tasks = packet
            shown = {"lessons": {k: view["lessons"][k] for k in keys}, "transfer": {t: view["transfer"][t] for t in tasks}}

            def errors(rows):
                return misfits(rows, shown) + [
                    f"finding {i}: give severity, kind, problem and at least one change" for i, r in enumerate(rows, 1)
                    if r.get("severity") not in RANKS or r.get("kind") not in KINDS or not r.get("problem") or not r.get("changes")]
            data = {**about, "Lessons": shown["lessons"], "Transfer tasks": shown["transfer"]}
            return run.ask(f"proofread-{turn}-{keys[0]}", "proofread", data, lambda reply: fail(errors(reply["findings"])),
                           rest=lambda reply: {"findings": [r for r in reply.get("findings", []) if not errors([r])]})["findings"]
        found = [f for part in run.each(packets, reader) for f in part]
        if not found:
            return []
        named = {c["at"].strip("/").split("/")[1] for r in found for c in r["changes"]}
        shown = {part: {k: v for k, v in rows.items() if k in named} for part, rows in view.items()}

        def check(reply):
            rows = reply["verdicts"]
            errors = misfits(rows, shown) + [f"finding {r['finding']}: give keep, severity and reason" for r in rows
                                             if not isinstance(r.get("keep"), bool) or r.get("severity") not in RANKS or not r.get("reason")]
            if [r["finding"] for r in rows] != list(range(1, len(found) + 1)):
                errors.append(f"give one verdict for each finding from 1 to {len(found)} in order")
            # A change that breaks a rule comes back once. After that the author gets it.
            return errors, [] if errors else [f"finding {i}: {x}" for i, x in self.take(held(found, reply), trial=True).items()]
        data = {**about, "Lessons": shown["lessons"], "Transfer tasks": shown["transfer"], "Findings": [{"finding": i, **r} for i, r in enumerate(found, 1)]}
        # Nothing changes without a verdict.
        nothing = {"verdicts": [{"keep": False, "severity": "should"}] * len(found)}
        return held(found, run.ask(f"refute-{turn}-{packets[0][0][0]}", "refute", data, check, rest=lambda _: nothing))

    def named(self, key, sentence):
        """The terms that a sentence of this lesson explains."""
        specs = [s for u in [*(u for u in self.draft["units"] if u["id"] == key), self.draft["revise"].get(key, {})] for s in u.get("concepts", [])]
        return [r for r in self.rows.get(f"{self.run.course}:{key}", []) if r.get("quote") == sentence and "from" not in r] \
            + [s for s in specs if s["evidence"] == sentence]

    def take(self, kept, trial=False):
        """Put each change that breaks no rule into the draft. Return the reasons that keep the others out."""
        draft, rows = (deepcopy(self.draft), deepcopy(self.rows)) if trial else (self.draft, self.rows)
        out = {}
        for row in kept:
            parts, done, issues = defaultdict(list), [], [f"{c['at']}: {x}" for c in row["changes"] for x in style(c["new"])]
            for change in row["changes"]:
                parts[self.place(change)["id"]].append(change)
            for module in (m for m in self.modules if m["id"] in parts):
                span, changes = self.spans[module["id"]], parts[module["id"]]
                part, taught, fixed = self.run.piece(module, draft, rows, span)
                keys = [r["id"] for r in module["lessons"] if any(c["at"].strip("/").split("/")[:2] == ["lessons", r["id"]] for c in changes)]
                before = self.run.flat(module, part, taught, keys, fixed)
                shown = {"lessons": before["lessons"], "transfer": dict(zip(map(str, span), before["transfer"]))}
                # An earlier finding may have changed the same words.
                if wrong := [x for c in changes if (x := misfit(shown, c))]:
                    issues += wrong
                    break
                after = changed(shown, changes, self.named)
                after["transfer"] = list(after["transfer"].values())
                new, now, errors = self.run.weigh(module, part, taught, before, after)
                issues += errors
                done.append((module, span, new, taught, now, before["lessons"], after["lessons"]))
            if issues:
                out[row["finding"]] = " ".join(issues)
                continue
            for module, span, new, taught, now, before, after in done:
                self.run.put(draft, rows, module, span, new, taught, now)
                for key in after:
                    for old, better in zip(before[key].get("keep", []), after[key].get("keep", [])):
                        self.run.requote(draft, rows, f"{self.run.course}:{key}", old, better)
        return out

    def place(self, change):
        """The module of a changed text."""
        kind, key = change["at"].strip("/").split("/")[:2]
        return self.home[key] if kind == "lessons" else next(m for m in self.modules if int(key) in self.spans[m["id"]])


def held(found, reply):
    """The findings that the skeptic keeps, with the better changes."""
    return [{**row, "finding": i, "severity": v["severity"], "changes": v.get("changes") or row["changes"]}
            for i, (row, v) in enumerate(zip(found, reply["verdicts"]), 1) if v["keep"]]


def proofread(run, modules, sizes, draft, rows):
    """Correct what the readers find. The author gets each change that breaks a rule, and the installation on trial decides again."""
    reading, report = Reading(run, modules, sizes, draft, rows), []
    keys, tasks = run.order, [str(i) for i in range(len(draft["challenges"]))]
    for turn in range(1, TURNS + 1):
        before, packets = reading.view(), list(reading.packets(keys, tasks))
        pairs = [packets[i:i + 2] for i in range(0, len(packets), 2)]
        kept = [f for part in run.each(pairs, lambda pair, turn=turn: reading.read(turn, pair)) for f in part]
        kept = [{**f, "finding": i} for i, f in enumerate(kept, 1)]
        left = reading.take(kept)
        report.append({"lessons": len(keys), "transfer": len(tasks), "findings": [
            {**f, **({"issue": left[f["finding"]]} if f["finding"] in left else {})} for f in kept]})
        # Now somebody has read each lesson after its last repair, and the report above holds the rest.
        run.open = [x for x in run.open if LATE not in x and not x.startswith("refute-")]
        for f in (f for f in kept if f["finding"] in left):
            change = "; ".join(f"{c['at']}: “{c['old']}” becomes “{c['new']}”" for c in f["changes"])
            run.open.append(f"{reading.place(f['changes'][0])['id']}: {UNCLEAR}. {f['problem']} "
                            f"Suggested change: {change}. This breaks a rule: {left[f['finding']]}")
        if not kept:
            break
        run.last(modules, sizes, draft, rows)
        if not any(again := reading.changes(before)):
            break
        keys, tasks = again
    (run.root / "proofread.json").write_text(dump(report), encoding="utf-8")


def layout(run, draft, rows):
    """Divide the long paragraphs of all explanations. No word changes, so nobody has to read them again."""
    from .course_join import put  # It builds on this module.
    quotes = defaultdict(set)
    for node, items in {**{k: v["terms"] for k, v in run.bank.records.items()}, **rows}.items():
        for row in items:
            if "quote" in row:
                quotes[row.get("from", node)].add(row["quote"])
    course = next(m for m in run.install(draft).compile()["degreeModules"] if m["id"] == run.course)
    for unit in course["units"]:
        node, was = f"{run.course}:{unit['id']}", {"primer": (unit.get("tutorial") or {}).get("primer"), "lesson": unit["lesson"]}
        if was["primer"] and (now := {k: paragraphs(v, quotes[node]) for k, v in was.items()}) != was:
            put(draft, unit["id"], now)
            if node not in rows and node in run.bank.records:
                rows[node] = run.bank.records[node]["terms"]


def close(run, modules, sizes, draft, rows):
    """The last repairs, the last readers, the repairs that follow from them and the paragraphs."""
    run.last(modules, sizes, draft, rows)
    proofread(run, modules, sizes, draft, rows)
    layout(run, draft, rows)
