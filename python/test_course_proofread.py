"""Fresh readers correct the finished lessons of a course. Every correction must hold up and keep all rules."""
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase, mock

from osblp import course_proofread, course_run
from osblp.course_mend import LATE
from test_course_run import GLOSSARY, MODULE, REPLY, SCOPE, lesson as written

ROW = GLOSSARY["first"][0]["sentence"]
OLD = {**written("old"), "primer": "A stack is a pile of trays. Each tray holds rows.", "gaps": [], "explained": [],
       "task": "A stack has four trays with two rows each. How many rows are there?", "answers": ["8"], "checks": {}}


def finding(at, old, new, severity="must", **more):
    return {"severity": severity, "kind": "wrong", "problem": "The learner counts too few cups.", "changes": [{"at": at, "old": old, "new": new}], **more}


class ProofreadTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.run = object.__new__(course_run.Run)
        self.run.root, self.run.course, self.run.open = Path(folder.name), "cups", []
        self.run.scope, self.run.words = {**deepcopy(SCOPE), "published": [deepcopy(OLD)]}, {**GLOSSARY, "old": []}
        self.modules = [MODULE, {"id": "stacks", "title": "Stacks", "decision": "Count.", "lessons": [
            {"id": "old", "title": "old", "task": "t", "new": "n", "after": []}]}]
        self.run.rows = [r for m in self.modules for r in m["lessons"]]
        self.run.order = [r["id"] for r in self.run.rows]
        self.run.bank = SimpleNamespace(records={"cups:old": {"terms": [{"term": "cup", "quote": "A cup is a small vessel.", "from": "seats:one"}]}},
                                        first={}, quoted={})
        self.run.each = lambda items, action: [action(i) for i in items]
        self.draft = {"units": [{**u, "concepts": []} for u in deepcopy(REPLY["units"])], "revise": {}, "challenges": deepcopy(REPLY["challenges"])}
        self.rows = {"cups:first": [{"term": "tray row", "quote": ROW}], "cups:second": []}
        self.sizes, self.asked = [1, 0], []
        self.run.last = mock.Mock()

    def read(self, *replies):
        """Each reply is a list of findings for a reader or a list of verdicts for a skeptic. Return the report."""
        left = list(replies)

        def ask(name, prompt, data, check, rest):
            # Without a valid reply nothing changes.
            self.assertFalse(any(v["keep"] for v in rest({}).get("verdicts", [])) or rest({}).get("findings"))
            reply = {"findings" if prompt == "proofread" else "verdicts": left.pop(0) if left else []}
            hard, soft = check(reply)
            self.assertEqual([], hard, name)
            self.asked.append((name, prompt, json.loads(json.dumps(data)), soft))
            return reply
        self.run.ask = ask
        course_proofread.proofread(self.run, self.modules, self.sizes, self.draft, self.rows)
        return json.loads((self.run.root / "proofread.json").read_text())

    @staticmethod
    def keep(number=1, severity="must", **more):
        return {"finding": number, "keep": True, "severity": severity, "reason": "The learner would get it wrong.", **more}

    def test_a_correction_that_the_skeptic_confirms_enters_the_draft(self):
        changes = [{"at": "lessons/first/primer", "old": "line of cups", "new": "straight line of cups"}]
        report = self.read([finding("lessons/first/primer", "line of cups", "line"), finding("transfer/0/checks/1", "The rest is", "The rest and the spare cup are"),
                           finding("lessons/second/answers", "", "29 plates", kind="missing answer"), finding("lessons/first/task", "six rows", "6 rows")],
                          [self.keep(changes=changes), self.keep(2, "should"), self.keep(3, "should"), {**self.keep(4), "keep": False}])
        better = "A tray row is a straight line of cups."
        self.assertEqual(f"{better} Rows stand behind each other.", self.draft["units"][0]["tutorial"]["primer"])
        self.assertEqual("The rest and the spare cup are added.", self.draft["challenges"][0]["checks"][1])
        self.assertEqual(["29", "29 plates"], self.draft["units"][1]["answers"])
        self.assertIn("six rows", self.draft["units"][0]["task"])
        # The term record follows the new wording of the explanation.
        self.assertEqual({"cups:first": [{"term": "tray row", "quote": better}], "cups:second": []}, self.rows)
        (_, _, first, _), (_, prompt, second, soft), (_, _, again, _) = self.asked
        self.assertEqual((["first", "second", "old"], ["0"]), (list(first["Lessons"]), list(first["Transfer tasks"])))
        self.assertEqual("refute", prompt)
        self.assertEqual([], soft)
        self.assertEqual({"cup": "A cup is a small vessel."}, first["Lessons"]["old"]["known"])
        self.assertTrue(first["Lessons"]["old"]["published"])
        self.assertFalse({"checks", "terms", "keep"} & first["Lessons"]["first"].keys())
        # The skeptic sees whole lessons, but only those that a finding names.
        self.assertEqual(["first", "second"], list(second["Lessons"]))
        # Each lesson that changed gets one more reader. So does the last lesson of a changed transfer task.
        self.assertEqual((["first", "second"], ["0"]), (list(again["Lessons"]), list(again["Transfer tasks"])))
        self.assertEqual([(3, 1, 3), (2, 1, 0)], [(r["lessons"], r["transfer"], len(r["findings"])) for r in report])
        self.assertFalse(any("issue" in f for f in report[0]["findings"]))

    def test_one_finding_can_correct_lessons_of_two_modules(self):
        both = finding("lessons/old/task", "four trays", "4 trays")
        both["changes"].append({"at": "lessons/second/insight", "old": "odd one last", "new": "odd one at the end"})
        self.assertEqual(1, len(self.read([both], [self.keep()])[0]["findings"]))
        self.assertEqual("Handle the odd one at the end.", self.draft["units"][1]["tutorial"]["insight"])
        # The published text gets a correction, and the lesson brings its term record along.
        self.assertEqual({"corrections": [[OLD["task"], OLD["task"].replace("four", "4")]]}, self.draft["revise"]["old"])
        self.assertEqual(self.run.bank.records["cups:old"]["terms"], self.rows["cups:old"])

    def test_a_row_follows_the_new_wording_of_a_sentence_in_the_text(self):
        quote = "This works because every row holds the same number of cups."
        self.rows["cups:first"].append({"term": "works", "quote": quote})
        self.rows["cups:second"] = [{"term": "works", "quote": quote, "from": "cups:first"}]
        self.read([finding("lessons/first/lesson", "This works because", "The product works because")], [self.keep()])
        better = quote.replace("This", "The product")
        self.assertIn(better, self.draft["units"][0]["lesson"])
        self.assertEqual([better, better], [self.rows["cups:first"][1]["quote"], self.rows["cups:second"][0]["quote"]])
        self.assertEqual([], self.run.open)
        # Without its word the sentence explains nothing. The author has to decide.
        self.read([finding("lessons/first/lesson", "The product works", "The product is right")], [self.keep()])
        self.assertIn(better, self.draft["units"][0]["lesson"])
        self.assertIn(f"keep this sentence word for word: {better}", self.run.open[0])

    def view(self):
        return course_proofread.Reading(self.run, self.modules, self.sizes, self.draft, self.rows).view()

    def test_a_change_must_name_one_text_and_hit_it_once(self):
        shown = self.view()
        for at, old, new, part in (
                ("lessons/first/primer", "Rows stand", "They stand", None),
                ("lessons/first/cards/0/1", "A line", "One line", None),
                ("lessons/first/steps/1/0", "10", "ten", None),
                ("lessons/first/answers", "", "18 cups", None),
                ("lessons/first/answers", "", "18", "give a new spelling"),
                ("lessons/first/primer", "e", "a", "exactly once"),
                ("lessons/first/terms/0/sentence", "line", "row", "names no text"),
                ("lessons/first/checks/practice", "6", "7", "names no text"),
                ("lessons/first/primer", "Rows stand", "Rows stand", "are the same"),
                ("lessons/first/cards/9/1", "A line", "One line", "names no text"),
                ("lessons/first/cards", "A line", "One line", "not a single text"),
                ("lessons/none/primer", "A line", "One line", "names no text"),
                ("lessons/old/title", "Lesson", "The lesson", "of a published lesson stays"),
                ("lessons/old/review/task", "Ten", "10", "of a published lesson stays"),
                ("transfer/7/task", "Plan", "Draw", "names no text")):
            with self.subTest(at, new=new):
                reason = course_proofread.misfit(shown, {"at": at, "old": old, "new": new})
                self.assertIn(part, reason) if part else self.assertIsNone(reason)
        self.assertIn("exactly at, old and new", course_proofread.misfit(shown, {"at": "lessons/first/primer", "new": "x"}))

    def test_a_correction_that_breaks_a_rule_stays_out_and_visible(self):
        rows = [finding("lessons/first/review/solution", "is five", "is 5"), finding("lessons/first/primer", ROW, "Look at the tray.")]
        report = self.read(rows, [self.keep(1), self.keep(2)])
        self.assertEqual([False, True], ["issue" in f for f in report[0]["findings"]])
        self.assertEqual("Half of ten is 5.", self.draft["units"][0]["review"]["solution"])
        self.assertIn(ROW, self.draft["units"][0]["tutorial"]["primer"])
        self.assertIn("the primer needs this sentence", self.asked[1][3][0])  # The skeptic hears of it first.
        self.assertEqual(1, len(self.run.open))
        # The author gets the finding with the broken rule at the end.
        self.assertRegex(self.run.open[0], "^rows: found in the clearer text. The learner counts .* Suggested change: lessons/first/primer.* breaks a rule: first: ")

    def long(self, count, challenges=()):
        """One module with many lessons."""
        keys = [f"l{i}" for i in range(count)]
        self.modules, self.run.order = [{**MODULE, "lessons": [{**MODULE["lessons"][0], "id": k} for k in keys]}], keys
        self.rows, self.run.words = {}, {k: [] for k in keys}
        self.draft = {"units": [{**written(k), "concepts": []} for k in keys], "revise": {},
                      "challenges": [{**deepcopy(REPLY["challenges"][0]), "targets": t} for t in challenges]}
        self.sizes = [len(challenges)]
        return course_proofread.Reading(self.run, self.modules, self.sizes, self.draft, self.rows)

    def test_a_reader_gets_neighbouring_lessons_and_the_tasks_that_end_with_them(self):
        reading = self.long(10, [["l1", "l9"], ["l6", "l2"]])
        self.assertEqual([(["l0", "l1", "l2", "l3"], []), (["l4", "l5", "l6", "l7"], ["1"]), (["l8", "l9"], ["0"])],
                         list(reading.packets(self.run.order, ["0", "1"])))
        # A task that changed alone still comes with its last lesson.
        self.assertEqual([(["l3", "l6"], ["1"])], list(reading.packets(["l3"], ["1"])))

    def test_one_skeptic_judges_the_findings_of_two_readers(self):
        self.long(9)
        fault = [finding(f"lessons/l{i}/insight", "equal steps", "steps of one size") for i in range(9)]
        self.read([fault[0]], [fault[4], fault[5]], [self.keep(1), {**self.keep(2), "keep": False}, self.keep(3)])
        self.assertEqual(["proofread-1-l0", "proofread-1-l4", "refute-1-l0", "proofread-1-l8", "proofread-2-l0"], [name for name, *_ in self.asked])
        self.assertEqual([1, 2, 3], [f["finding"] for f in self.asked[2][2]["Findings"]])
        self.assertEqual([0, 5], [i for i, u in enumerate(self.draft["units"]) if "one size" in u["tutorial"]["insight"]])
        self.assertEqual(["l0", "l5"], list(self.asked[-1][2]["Lessons"]))

    def test_the_last_round_ends_the_reading(self):
        reports = self.read([finding("lessons/first/task", "six rows", "6 rows")], [self.keep()], [finding("lessons/first/task", "6 rows", "six rows")], [self.keep()])
        self.assertEqual((course_proofread.TURNS, 4), (len(reports), len(self.asked)))
        # The author works after each round that found something.
        self.assertEqual(2, self.run.last.call_count)

    def test_nobody_has_to_look_again_at_a_text_that_was_read(self):
        self.run.open = [f"rows: {LATE}. first/practice: the answers differ", "refute-1-first-0123456789: finding 1: too long", "glossary: a note"]
        self.assertEqual([{"lessons": 3, "transfer": 1, "findings": []}], self.read())
        self.assertEqual(["glossary: a note"], self.run.open)
        self.run.last.assert_not_called()

    def test_the_author_repairs_first(self):
        steps = mock.Mock()
        self.run.last = steps.last
        with mock.patch.object(course_proofread, "proofread", steps.proofread), mock.patch.object(course_proofread, "layout", steps.layout):
            course_proofread.close(self.run, self.modules, self.sizes, self.draft, self.rows)
        self.assertEqual(["last", "proofread", "layout"], [name for name, *_ in steps.mock_calls])

    def test_a_long_paragraph_is_divided_in_new_and_published_lessons(self):
        count = " ".join(["Eight rows of cups stand on one tray."] * 6)
        text, sentence = f"{count} It is full. Now take a new tray. {count}", "Now take a new tray. Eight rows of cups stand on one tray."
        old = {**OLD, "tutorial": {**OLD["tutorial"], "primer": text}}
        units = [{**self.draft["units"][0], "tutorial": {**self.draft["units"][0]["tutorial"], "primer": text}}, {**self.draft["units"][1], "lesson": count}, old]
        self.run.install = lambda draft: SimpleNamespace(compile=lambda: {"degreeModules": [{"id": "cups", "units": units}]})
        course_proofread.layout(self.run, self.draft, self.rows)
        parts = f"{count} It is full.\n\nNow take a new tray. {count}"
        self.assertEqual(parts, self.draft["units"][0]["tutorial"]["primer"])
        self.assertEqual({"old": {"text": {"primer": parts, "lesson": OLD["lesson"]}}}, self.draft["revise"])
        # The record of a published lesson comes along, because its text gets a new stamp.
        self.assertEqual(self.run.bank.records["cups:old"]["terms"], self.rows["cups:old"])
        # A sentence that explains a term stays in one piece.
        self.run.bank.quoted, self.draft["revise"] = {}, {}
        self.rows["cups:late"] = [{"term": "tray", "quote": sentence, "from": "cups:old"}]
        course_proofread.layout(self.run, self.draft, self.rows)
        self.assertIn(sentence, self.draft["revise"]["old"]["text"]["primer"])
        # A lesson without a guided example has no introduction yet.
        old.pop("tutorial"), self.draft["revise"].clear()
        course_proofread.layout(self.run, self.draft, self.rows)
        self.assertEqual({}, self.draft["revise"])
