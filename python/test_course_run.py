"""A course run must resume, reject faulty replies and never hide a disputed answer."""
from contextlib import redirect_stdout
from copy import deepcopy
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from osblp import course_run, programs


def lesson(key, **changes):
    row = {
        "id": key, "title": f"Lesson {key}", "source": "https://en.wikipedia.org/wiki/Set",
        "lesson": "A tray row holds cups side by side. Count the cups of one row and multiply by the number of rows. "
                  "This works because every row holds the same number of cups. If one row is shorter, add the rows one by one instead.",
        "cards": [["What is a tray row?", "A line of cups on a tray."],
                  ["When may you multiply rows by cups?", "When every row holds equally many cups."],
                  ["Which operation handles uneven rows?", "Addition."]],
        "task": "A tray holds six rows of three cups. How many cups are there?", "answers": ["18"],
        "solution": "Six rows of three cups give $6\\cdot 3=18$ cups.",
        "tutorial": {"primer": "A tray row is a line of cups. Rows stand behind each other.", "insight": "Think of rows as equal steps.",
                     "prompt": "A shelf has two rows of five jars. Find all jars.", "steps": [["One row has 5 jars.", "Count along."],
                     ["Two rows have 10 jars.", "Take the row twice."]], "check": "Counting one by one gives ten."},
        "review": {"task": "Ten mugs fill two equal rows. How many mugs stand in each?", "answers": ["5"], "solution": "Half of ten is five."},
        "checks": {"practice": "6*3", "review": "10/2"}}
    return {**row, **changes}


SCOPE = {"course": "cups", "workspace": "unused", "audience": "Beginners.", "about": {"title": "Cups"}, "entry": {}, "terms": ["jar"],
         "published": [], "final": False, "cues": ["what is a mug?"]}
MODULE = {"id": "rows", "title": "Rows", "decision": "Count rows.", "lessons": [
    {"id": k, "title": k, "task": "t", "new": "n", "after": []} for k in ("first", "second")]}
GLOSSARY = {"first": [{"term": "tray row", "sentence": "A tray row is a line of cups."}], "second": [], "third": [
    {"term": "side by side", "sentence": "Cups stand side by side when they touch."}]}
SECOND = {"cards": [["What does an empty row add?", "Nothing."], ["Why count a short row alone?", "It breaks the equal pattern."],
                    ["Which row should you check first?", "The last one."]],
          "task": "Four rows hold seven plates each and one more plate stands alone. Enter the number of plates.", "answers": ["29"],
          "review": {"task": "Someone counts 12 forks in rows of 4 and says there are 4 rows. Enter the right number of rows.",
                     "answers": ["3"], "solution": "Three fours are twelve."}, "checks": {"practice": "4*7+1", "review": "12/4"},
          "tutorial": {"primer": "Rows can be uneven.", "insight": "Handle the odd one last.", "prompt": "Three rows of two bowls and a spare bowl.",
                       "steps": [["The rows give 6.", "Multiply first."], ["All give 7.", "Add the spare."]], "check": "Remove one bowl and the rows are equal again."}}
REPLY = {"units": [lesson("first"), lesson("second", **SECOND)], "revise": {}, "challenges": [
    {"title": "Party", "targets": ["first", "second"], "task": "Plan the cups for a party.", "checks": ["Rows are equal.", "The rest is added."]}]}


class RunTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ("requests", "replies"):
            (self.root / name).mkdir()
        (self.root / "scope.json").write_text(json.dumps(SCOPE))
        self.run = course_run.Run(self.root)
        self.run.rows = [*MODULE["lessons"], {"id": "third", "title": "t", "new": "n"}]
        self.run.order = ["first", "second", "third"]

    def reply(self, value):
        path = self.run.waiting.pop()
        (self.root / "replies" / f"{path.stem}.json").write_text(value if isinstance(value, str) else json.dumps(value))
        return path

    def ask(self, check, data=None):
        return self.run.ask("step", "solve", data or {"Data": "x"}, check)

    def test_a_faulty_reply_is_asked_again_with_its_faults_and_then_accepted(self):
        check = lambda r: ([] if r["n"] == 2 else ["n must be 2"], [])
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.reply("not JSON")
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.reply({"n": 1})
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.assertIn("n must be 2", self.reply({"n": 2}).read_text())
        self.assertEqual({"n": 2}, self.ask(check))
        # A changed input is a new request. The old reply must not answer it.
        with self.assertRaises(course_run.Pending):
            self.ask(check, {"Data": "y"})

    def test_a_soft_point_gets_one_revision_and_then_stays_visible(self):
        check = lambda r: ([], ["may be odd"])
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.ask(check)
            self.reply({})
        self.assertEqual({}, self.ask(check))
        self.assertEqual(["step: may be odd"], self.run.open)

    def test_a_good_module_passes_and_each_defect_is_named(self):
        check = self.run.check_module(MODULE, GLOSSARY)
        errors, soft = check(deepcopy(REPLY))
        self.assertEqual([], errors)
        self.assertTrue(any("side by side" in x for x in soft))

        def broken(change):
            reply = deepcopy(REPLY)
            change(reply)
            return "\n".join(check(reply)[0])
        first = lambda r: r["units"][0]
        cases = {
            "Recalculated 18": lambda r: first(r).update(answers=["17"]),
            "word for word": lambda r: first(r)["tutorial"].update(primer="Rows stand there."),
            "before the sentence": lambda r: first(r)["tutorial"].update(primer="Take a tray row. A tray row is a line of cups."),
            "same question": lambda r: first(r)["cards"].__setitem__(0, ["What is a mug?", "A cup."]),
            "ask one question": lambda r: first(r)["cards"].__setitem__(0, ["Rows are what?  And why?", "Lines."]),
            "semicolon": lambda r: first(r).update(solution="Six rows; three cups."),
            "no transfer task targets": lambda r: r["challenges"][0].update(targets=["first", "first"]),
            "units must be exactly": lambda r: r["units"].pop(),
            "repeats the form": lambda r: r["units"][1].update(task="A tray holds nine rows of three cups. How many cups are there?",
                                                              answers=["27"], checks={"practice": "9*3", "review": "12/4"}),
        }
        for text, change in cases.items():
            with self.subTest(text):
                self.assertIn(text, broken(change))

    def test_a_blind_request_shows_no_answer(self):
        data = json.dumps(self.run.blind(MODULE, REPLY, GLOSSARY, []))
        self.assertIn("How many cups are there?", data)
        for secret in ("6*3", "Half of ten", "Four rows give", '"answers"'):
            self.assertNotIn(secret, data)

    def test_a_disputed_answer_is_a_finding_and_an_equal_one_is_not(self):
        answers = {"first/practice": "18.0", "first/review": "$5$", "second/practice": "28", "second/review": "3"}
        found = list(self.run.compare(MODULE, REPLY, {"answers": answers, "faults": []}))
        self.assertEqual(1, len(found))
        self.assertIn("“28”", found[0])

    def test_only_changed_lessons_are_solved_again(self):
        after = deepcopy(REPLY)
        after["units"][1]["task"] += " Count twice."
        self.assertEqual(["second/practice", "second/review"], self.run.wanted(after, REPLY))

    def test_repeated_cards_and_number_variants_across_modules_are_found(self):
        other = {"units": [lesson("third")]}
        found = self.run.crossings([MODULE, {"id": "more"}], [REPLY, other], GLOSSARY)
        self.assertEqual([], found["rows"])
        self.assertTrue(any("also stands in first" in x for x in found["more"]))
        self.assertTrue(any("only the numbers differ" in x for x in found["more"]))

    def test_a_missing_explanation_goes_before_the_first_use(self):
        draft = {"units": [lesson("first")], "revise": {}}
        course_run.insert(draft, "first", {"term": "stand", "aliases": ["stand behind"], "gap": "To stand is to be upright."})
        self.assertEqual("A tray row is a line of cups. To stand is to be upright. Rows stand behind each other.",
                         draft["units"][0]["tutorial"]["primer"])
        course_run.insert(draft, "old", {"term": "x", "gap": "An x is a mark."})
        self.assertEqual("An x is a mark.", draft["revise"]["old"]["opening"])

    def test_the_plan_keeps_published_lessons_and_known_prerequisites(self):
        self.run.scope["published"] = [{"id": "old", "title": "Old", "lesson": "l", "task": "t"}]
        rows = [{"id": k, "title": k, "task": "t", "new": "n", "after": a} for k, a in (("one", []), ("two", ["three"]), ("three", []))]
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.run.plan()
            path = self.reply({"modules": [{"id": "m", "title": "M", "decision": "d", "lessons": rows}]})
        text = path.read_text()
        self.assertIn("three is not an earlier lesson", text)
        self.assertIn("keep every published lesson", text)

    def test_a_short_alias_is_not_found_inside_a_longer_term(self):
        pool = {"term": "buffer pool", "aliases": ["buffer"], "sentence": "x"}
        frame = {"term": "buffer frame", "aliases": ["buffer frames"], "sentence": "x"}
        text = "A buffer frame holds a page. A buffer pool holds frames."
        found = course_run.term_records.locate(pool, course_run.without_longer(pool, [frame, pool], text))
        self.assertEqual(text.index("buffer pool"), found)
        early = "The buffer is full. " + text
        self.assertEqual(4, course_run.term_records.locate(pool, course_run.without_longer(pool, [frame, pool], early)))

    def test_an_invented_article_is_named(self):
        units = [{"id": "a", "source": "https://en.wikipedia.org/wiki/Hash_join"}, {"id": "b", "source": "https://en.wikipedia.org/wiki/No_such"}]
        reply = {"query": {"pages": {"1": {"title": "Hash join"}, "-1": {"title": "No such", "missing": ""}}}}
        self.assertEqual(["b: No such"], course_run.absent(units, lambda url: reply))

    def test_the_command_reports_open_requests(self):
        with redirect_stdout(io.StringIO()) as out:
            course_run.main(["next", str(self.root)])
        self.assertIn("1 requests wait", out.getvalue())


class SectionTests(TestCase):
    def test_sections_cover_the_course_in_order(self):
        course = {"units": [{"id": k} for k in "abc"]}
        programs.validate_sections("c", {**course, "sections": [{"title": "One", "from": "a"}, {"title": "Two", "from": "c"}]})
        for rows in ([], [{"title": "Late", "from": "b"}], [{"title": "One", "from": "a"}, {"title": "one", "from": "b"}],
                     [{"title": "One", "from": "a"}, {"title": "Two", "from": "x"}],
                     [{"title": "One", "from": "a"}, {"title": "Two", "from": "c"}, {"title": "Three", "from": "b"}]):
            with self.subTest(rows), self.assertRaises(ValueError):
                programs.validate_sections("c", {**course, "sections": rows})
