"""The author changes only what a separate run found, and saved progress stays valid."""
from copy import deepcopy
import json
from types import SimpleNamespace
from unittest import TestCase, mock

from osblp import course_mend, course_run, term_records
from osblp.course_extend import correct
from test_course_run import GLOSSARY, MODULE, REPLY, SCOPE, lesson as written
from test_path_terms import course, lesson, workspace

CLEAR = {"stumbles": [], "clear": 5}
OLD = {**written("first"), "primer": "A tray row is a line of cups. Rows stand behind each other.", "gaps": [], "explained": []}


class MendTests(TestCase):
    def setUp(self):
        self.run = object.__new__(course_run.Run)
        self.run.scope, self.run.course, self.run.open, self.run.words = deepcopy(SCOPE), "cups", [], GLOSSARY
        self.run.rows = MODULE["lessons"]
        self.run.order = [r["id"] for r in self.run.rows]
        self.run.bank = SimpleNamespace(records={}, first={}, quoted={})
        self.asked = []

    def answers(self, *replies):
        """Each reply is a function of the draft that the request shows."""
        left = list(replies)

        def ask(name, prompt, data, check, draft=None, rest=None):
            reply = left.pop(0)(deepcopy(draft))
            hard, _ = check(reply)
            self.assertEqual([], hard, name)
            self.asked.append((name, prompt, data))
            return reply
        self.run.ask = ask

    def improve(self, reply=None):
        return self.run.improve(MODULE, deepcopy(reply or REPLY), [], GLOSSARY)

    @staticmethod
    def solved(**changes):
        answers = {"first/practice": "18", "first/review": "5", "second/practice": "29", "second/review": "3"}
        return lambda _: {"answers": answers | changes, "faults": [], "reader": {"first": CLEAR, "second": CLEAR}}

    def test_a_clear_and_correct_module_needs_no_author(self):
        self.answers(self.solved())
        self.assertEqual(REPLY, self.improve()[0])
        self.assertEqual(["rows-review-1"], [name for name, *_ in self.asked])

    def test_only_a_changed_lesson_is_solved_again(self):
        def repair(draft):
            draft["lessons"]["second"]["task"] = "Four rows hold seven plates each and one more plate stands alone. Enter the total number of plates."
            return {**draft, "decisions": [{"finding": 1, "change": "The task now asks for the total."}]}
        self.answers(self.solved(**{"second/practice": "28"}), repair, lambda _: {"answers": {"second/practice": "29", "second/review": "3"}, "faults": []})
        new, _ = self.improve()
        self.assertIn("total number", new["units"][1]["task"])
        self.assertEqual(REPLY["units"][0], new["units"][0])
        names, prompts, data = zip(*self.asked)
        self.assertEqual(("review", "mend", "solve"), prompts)
        self.assertEqual(["second"], [row["lesson"] for row in data[2]["Lessons"]])
        self.assertIn("answered “28”", data[1]["Findings"][0])
        self.assertEqual([], self.run.open)

    def test_a_note_of_the_beginner_reaches_the_author_without_a_finding(self):
        lost = {**CLEAR, "clear": 2, "stumbles": [{"quote": "Rows stand behind", "why": "No link to cups."}]}

        def reader(_):
            return {**self.solved()(None), "reader": {"first": lost, "second": CLEAR}}
        self.answers(reader, lambda draft: {**draft, "decisions": []})
        self.improve()
        self.assertEqual({"first": lost}, self.asked[1][2]["Notes of the beginner"])

    def test_a_clearer_text_of_the_reader_enters_the_lesson_and_is_solved_again(self):
        sentence = "A tray row is a line of cups on one tray."
        text = f"Look at a tray with six lines of cups. {sentence} So this tray has six rows, one behind the other, and each row looks the same."

        def reader(_):
            return {**self.solved()(None), "better": {"first": {"primer": text, "terms": [{"term": "tray row", "sentence": sentence}]}}}
        self.answers(reader, lambda _: {"answers": {"first/practice": "18", "first/review": "5"}, "faults": []})
        new, taught = self.improve()
        self.assertEqual(["review", "solve"], [prompt for _, prompt, _ in self.asked])
        self.assertEqual(sentence, self.asked[0][2]["Lessons"][0]["terms"][0]["sentence"].replace("cups.", "cups on one tray."))
        self.assertEqual(text, new["units"][0]["tutorial"]["primer"])
        self.assertEqual(sentence, taught["first"][0]["sentence"])
        self.assertEqual(REPLY["units"][0]["task"], new["units"][0]["task"])

    def test_the_first_reader_writes_every_text_that_is_still_missing(self):
        self.run.scope["facts"] = True
        reply, texts = deepcopy(REPLY), {}
        for unit in reply["units"]:
            texts[unit["id"]] = {"primer": unit["tutorial"].pop("primer"), "lesson": unit["lesson"]}
            unit["lesson"] = "All rows hold the same number of cups, so multiply. Add a shorter row alone."
        seen = []

        def ask(name, prompt, data, check, draft=None, rest=None):
            answers = {t: a[0] for t, a in self.run.keys(MODULE, reply).items()}
            if prompt == "review":
                seen.extend(check({"answers": answers, "faults": [], "better": {"first": texts["first"], "second": {"lesson": "x"}}})[0])
            answer = {"answers": answers, "faults": [], **({"better": texts} if prompt == "review" else {})}
            self.assertEqual([], check(answer)[0], name)
            return answer
        self.run.ask = ask
        new, _ = self.improve(reply)
        self.assertEqual(["better needs a primer and a lesson for ['second']"], seen)
        self.assertEqual([texts["first"], texts["second"]],
                         [{"primer": u["tutorial"]["primer"], "lesson": u["lesson"]} for u in new["units"]])

    def test_the_author_may_not_leave_a_new_lesson_without_its_texts(self):
        self.run.scope["facts"] = True
        reply = deepcopy(REPLY)
        primer = reply["units"][0]["tutorial"].pop("primer")
        errors = []

        def ask(name, prompt, data, check, draft=None, rest=None):
            draft = deepcopy(draft)
            for text in ("", primer):
                draft["lessons"]["first"]["primer"] = text
                errors.append(check({**draft, "decisions": []})[0])
            draft["lessons"]["first"]["lesson"] += " Look at each row again."
            errors.append(check({**draft, "decisions": []})[0])
            return {**draft, "decisions": []}
        self.run.ask = ask
        new, *_ = self.run.mend("x", MODULE, reply, self.run.taught(MODULE, reply, GLOSSARY), [], {"first": CLEAR})
        for found in errors[:2]:
            self.assertIn("first: write the primer and the lesson", found)
        self.assertEqual([], errors[2])
        self.assertEqual(primer, new["units"][0]["tutorial"]["primer"])

    def test_a_clearer_text_that_breaks_a_rule_goes_to_the_author_with_the_reason(self):
        broken = {"first": {"primer": "Look at the tray; it holds six lines of cups. Each line has three cups."}}

        def repair(draft):
            draft["lessons"]["first"]["insight"] = "A row is counted once, like a line of people."
            return {**draft, "decisions": []}
        self.answers(lambda _: {**self.solved()(None), "better": broken}, repair,
                     lambda _: {"answers": {"first/practice": "18", "first/review": "5"}, "faults": []})
        self.improve()
        note = self.asked[1][2]["Notes of the beginner"]["first"]
        self.assertEqual(broken["first"], note["suggested"])
        self.assertIn("semicolon", " ".join(note["broken rules"]))

    def test_a_dispute_after_the_last_round_stays_visible(self):
        def repair(draft):
            draft["lessons"]["second"]["solution"] += " Check it."
            return {**draft, "decisions": [{"finding": 1, "change": "More words."}]}
        wrong = lambda _: {"answers": {"second/practice": "28", "second/review": "3"}, "faults": []}
        self.answers(self.solved(**{"second/practice": "28"}), repair, wrong, repair, wrong, repair)
        self.improve()
        self.assertEqual(1, len(self.run.open))
        self.assertIn("after the last blind solution", self.run.open[0])

    def test_the_author_must_decide_each_finding_and_keep_quoted_sentences(self):
        self.run.bank.quoted["cups:first"] = {"Rows stand behind each other."}
        taught = self.run.taught(MODULE, REPLY, GLOSSARY)
        errors = []

        def ask(name, prompt, data, check, draft=None, rest=None):
            errors.append(check({**draft, "decisions": []})[0])
            broken = deepcopy(draft)
            broken["lessons"]["first"]["primer"] = "A tray row is a line of cups. Count it from left to right."
            errors.append(check({**broken, "decisions": [{"finding": 1, "change": "Shorter."}]})[0])
            return {**draft, "decisions": [{"finding": 1, "change": "No change. The answer is right."}]}
        self.run.ask = ask
        self.run.mend("x", MODULE, REPLY, taught, ["first/practice: unclear"])
        self.assertIn("decisions must cover the findings 1 to 1", errors[0][0])
        self.assertTrue(any("keep this sentence word for word: Rows stand" in e for e in errors[1]))

    def test_a_repair_in_an_unknown_field_is_not_lost(self):
        errors = []

        def ask(name, prompt, data, check, draft=None, rest=None):
            errors.extend(check({**draft, "units": {"second": {"task": "A better task."}}, "decisions": [{"finding": 1, "change": "Better."}]})[0])
            return {**draft, "decisions": [{"finding": 1, "change": "Nothing."}]}
        self.run.ask = ask
        self.run.mend("rows-mend-1", MODULE, deepcopy(REPLY), {k: [] for k in ("first", "second")}, ["second: The task is unclear."])
        self.assertEqual(["give only lessons, transfer and decisions, not ['units']"], errors)

    def test_an_older_fault_elsewhere_does_not_block_a_repair(self):
        reply = deepcopy(REPLY)
        reply["units"][1]["lesson"] = "Too short."
        self.answers(lambda draft: {**draft, "decisions": [{"finding": 1, "change": "Nothing."}]})
        self.run.mend("x", MODULE, reply, self.run.taught(MODULE, reply, GLOSSARY), ["first/practice: unclear"])

    def test_a_published_lesson_changes_only_where_progress_stays_valid(self):
        self.run.scope["published"] = [OLD]
        reply = {**deepcopy(REPLY), "units": deepcopy(REPLY["units"][1:])}
        taught = {"first": [], "second": []}
        before = self.run.flat(MODULE, reply, taught, ["first"])
        after = deepcopy(before)
        after["lessons"]["first"]["cards"][0] = ["What do we call a line of cups on a tray?", "A tray row."]
        after["lessons"]["first"]["primer"] = "Look at the tray. " + OLD["primer"]
        new, _, errors = self.run.unflat(MODULE, reply, before, after)
        self.assertEqual([], errors)
        row = new["revise"]["first"]
        self.assertTrue(row["text"]["primer"].startswith("Look at"))
        self.assertEqual(["What do we call a line of cups on a tray?", "A tray row."], correct(OLD, row["corrections"])["cards"][0])
        self.assertEqual(OLD["cards"][1:], correct(OLD, row["corrections"])["cards"][1:])
        for field, value in (("answers", ["19"]), ("title", "New"), ("cards", OLD["cards"][:2]), ("review", None)):
            broken = deepcopy(before)
            broken["lessons"]["first"][field] = value
            self.assertTrue(self.run.unflat(MODULE, reply, before, broken)[2], field)

    def test_a_glossary_sentence_that_no_reader_would_see_enters_the_published_text(self):
        self.run.scope["published"] = [{**OLD, "tutorial": {**OLD["tutorial"], "primer": "Cups stand on a tray."}, "primer": "Cups stand on a tray."}]
        reply = {**deepcopy(REPLY), "units": deepcopy(REPLY["units"][1:])}
        new = self.run.fill(MODULE, reply, self.run.taught(MODULE, reply, GLOSSARY))
        self.assertEqual("A tray row is a line of cups. Cups stand on a tray.", new["revise"]["first"]["text"]["primer"])

    def test_an_error_becomes_an_instruction_with_the_word_and_the_place(self):
        for text, parts in (
                ("cups:first [certain] uses the term before cups:third explains it", ("first:", "“certain”", "third", "note")),
                ("cups:first [split] is used before its explanation", ("first:", "“split”", "before the sentence")),
                ("cups:first primer.1: high input used before introduction (the high input bits)", ("first primer.1", "“high input”")),
                ("second/example repeats the form of first/example", ("second/example:", "first/example")),
                ("cups:first [split] quotes a sentence that is not in a teaching passage of cups:first", ("first:", "“split”", "no sentence", "`terms`")),
                ("compile: unknown", ("compile: unknown",))):
            line = course_mend.say(text, "cups")
            for part in parts:
                self.assertIn(part, line)

    def test_a_reworded_explanation_moves_with_every_row_that_quotes_it(self):
        old, better = "A tray row is a line of cups.", "A tray row is a line of cups on one tray."
        draft = {**deepcopy(REPLY), "units": [{**u, "concepts": []} for u in deepcopy(REPLY["units"])]}
        draft["units"][0]["concepts"] = [{"term": "tray row", "evidence": old}]
        rows = {"cups:first": [{"term": "tray row", "quote": old}], "cups:second": [{"term": "tray row", "quote": old, "from": "cups:first"}]}
        was = {"first": [{"term": "tray row", "sentence": old}], "second": []}
        now = {"first": [{"term": "tray row", "sentence": better}, {"term": "certain", "note": "Only the everyday sense here."}], "second": []}
        self.run.put(draft, rows, MODULE, range(0, 1), deepcopy(REPLY), was, now)
        self.assertEqual({better}, {r["quote"] for v in rows.values() for r in v if "quote" in r})
        self.assertEqual(better, draft["units"][0]["concepts"][0]["evidence"])
        self.assertIn({"term": "certain", "note": "Only the everyday sense here."}, rows["cups:first"])

    def test_a_short_form_that_earlier_lessons_use_for_something_else_is_dropped(self):
        early = [lesson(f"early-{n}", f"The factor {n} multiplies a length.") for n in range(3)]
        named = "A delay factor turns the rotating number."
        catalog = workspace(course("cups", *early, lesson("delay", f"{named} So each delay adds the factor. Each frame takes one ring factor.")))
        self.run.install = lambda _: SimpleNamespace(compile=lambda: catalog)
        rows = {f"cups:early-{n}": [{"term": "tray", "note": "This word was lost in a repair."}] for n in range(3)}
        late = "So each delay adds the factor."
        rows["cups:delay"] = [{"term": "delay factor", "quote": named, "aliases": ["factor"]}, {"term": "ring factor", "quote": late, "aliases": ["factor"]}]
        self.run.trim({}, rows)
        self.assertEqual([[], [], []], [rows[f"cups:early-{n}"] for n in range(3)])
        first, second = rows["cups:delay"]
        self.assertEqual({"term": "delay factor", "quote": named, "aliases": []}, first)
        self.assertNotIn("quote", second)
        self.assertIn(late, second["note"])
        lessons = term_records.Lessons(catalog)
        self.assertEqual([None, None], [term_records.fault(lessons, "cups:delay", r) for r in rows["cups:delay"]])

    def test_another_sentence_explains_a_word_whose_sentence_is_gone(self):
        gone, tends = "Values tend to a number when they come close.", "A quantity tends to a number when its values get closer and closer to it."
        whole, late = "An infinite radius means that the sum exists for every number.", "The radius of this sum is infinite."
        catalog = workspace(course("cups", lesson("limits", f"{tends} These values tend to five. A ghost value stays away."),
                                   lesson("radius", f"{whole} {late}", requires=["limits"]), lesson("sums", "The sums tend to ten.", requires=["radius"])))
        self.run.install = lambda _: SimpleNamespace(compile=lambda: catalog)
        ghost = {"term": "ghost value", "quote": "A ghost value is a number that never comes near."}
        rows = {"cups:limits": [{"term": "tend to", "quote": gone}, {"term": "tends to", "quote": tends}, dict(ghost)],
                "cups:radius": [{"term": "infinite", "quote": late}, {"term": "infinite radius", "quote": whole}],
                "cups:sums": [{"term": "tend to", "quote": gone, "from": "cups:limits"}]}
        draft = {"units": [{"id": "limits", "concepts": [{"term": "tend to", "evidence": gone}, {"term": "ghost value", "evidence": ghost["quote"]}]}], "revise": {}}
        self.run.trim(draft, rows)
        self.assertEqual({"term": "tend to", "aliases": ["tends to"], "quote": tends}, rows["cups:limits"][0])
        self.assertEqual({"term": "tend to", "aliases": ["tends to"], "quote": tends, "from": "cups:limits"}, rows["cups:sums"][0])
        self.assertEqual({"term": "infinite", "quote": whole}, rows["cups:radius"][0])
        self.assertEqual([{"term": "tend to", "aliases": ["tends to"], "evidence": tends}], draft["units"][0]["concepts"])
        lessons = term_records.Lessons(catalog)
        self.assertEqual(["ghost value"], [i["term"] for n in rows for i in term_records.check_rows(lessons, n, rows[n])])

    def test_the_trial_repeats_until_the_installation_accepts_the_draft(self):
        draft = {**deepcopy(REPLY), "units": [{**u, "concepts": []} for u in deepcopy(REPLY["units"])]}
        found = iter([["cups:second [plate] is used before its explanation"], [], []])
        self.run.open = ["rows: found in the clearer text. first card 1: unclear", "glossary: a note"]
        self.answers(lambda flat: {**flat, "decisions": [{"finding": n, "change": "Done."} for n in (1, 2)]})
        with mock.patch.object(course_run.Run, "trim"), mock.patch.object(course_run.Run, "trial", side_effect=lambda *_: next(found)), \
                mock.patch.object(course_run.Run, "each", lambda _, items, action: [action(x) for x in items]):
            self.run.last([MODULE], [1], draft, {})
        self.assertEqual("rows-last-1", self.asked[0][0])
        self.assertIn("“plate”", json.dumps(self.asked[0][2], ensure_ascii=False))
        self.assertEqual(["glossary: a note"], self.run.open)
