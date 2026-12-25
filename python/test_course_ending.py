"""The ending of a course gets the words of its lessons. Numbers, places and results stay."""
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase

from osblp import course_ending, course_join
from osblp.course_extend import Workspace

CONTENT = Path(__file__).resolve().parents[1] / "content"
OLD = {"lesson": "Trays under perpendicular loading hold $3\\cdot 4=12$ cups. A shorter row breaks the rule.",
       "cards": [["Which product counts equal rows?", "Rows times cups."], ["What breaks the rule?", "A shorter row."]],
       "task": "Normally loaded trays hold 5 rows of 4 cups. Infer the total.", "solution": "Multiplication gives $5\\cdot 4=20$ cups.",
       "challenges": [{"task": "A host needs 30 cups in rows of 6. Infer the rows.", "checks": ["Division gives 5 rows.", "A spare cup needs a new row."]},
                      {"task": "Plan a party.", "parts": [{"prompt": "Count 2 rows of 9 cups.", "solution": "Both rows hold 18 cups."}]}]}
PLAIN = {**deepcopy(OLD), "task": "Each tray holds 5 rows of 4 cups. How many cups stand on one tray?"}


class EndingTests(TestCase):
    def test_a_new_version_keeps_places_numbers_and_quoted_sentences(self):
        self.assertEqual([], list(course_ending.faults(OLD, PLAIN)))
        self.assertEqual(13, len(list(course_ending.spots(OLD))))
        for change, word in (
                ({"task": "Each tray holds five rows of cups. How many cups stand there?"}, "these numbers are missing: 4, 5"),
                ({"solution": "Take the 4 cups 5 times" + " and so on" * 40 + "."}, "words. Use at most 120"),
                ({"lesson": "Take 3 rows" + " and so on" * 60 + "."}, "words. Use at most 180"),
                ({"solution": "Multiply; that gives 20 cups."}, "semicolon"),
                ({"cards": OLD["cards"][:1]}, "every text keeps its place"),
                ({"cards": [["Which product counts equal rows, and why does it?", "Rows times cups."], OLD["cards"][1]]}, "ask one question"),
                ({"cards": [["What is a mug?", "A cup with a handle."], OLD["cards"][1]]}, "another card asks the same"),
                ({"lesson": "Trays hold $3\\cdot 4=12$ cups."}, "keep this sentence word for word")):
            points = list(course_ending.faults(OLD, {**PLAIN, **change}, {"what is a mug?"}, ["A shorter row breaks the rule."]))
            self.assertTrue(any(word in x for x in points), (word, points))
        # A step of a solution may use other numbers.
        self.assertEqual([], list(course_ending.faults(OLD, {**PLAIN, "solution": "Take two rows at a time: 8, 16 and 20 cups."})))

    def reword(self, *replies, scope=None):
        """Play the author and the second reader. Return the draft, the prompts that were asked and the open points."""
        left, asked = list(replies), []

        def ask(name, prompt, data, check, draft=None, rest=None):
            reply = left.pop(0)
            self.assertEqual([], check(reply)[0], name)
            asked.append((name, data))
            return reply
        course = {"id": "cups", "caseTitle": "Trays", "challenges": [{"title": "A host"}, {"title": "A party"}, {"title": "New"}],
                  "units": [{"id": "rows", "title": "Rows", "lesson": "Rows are equal.", "cards": [["What is a row?", "A line."]]}]}
        run = SimpleNamespace(course="cups", order=["rows"], open=[], ask=ask, bank=SimpleNamespace(records={}),
                              scope={"about": {"title": "Cups"}, "terms": ["cup"], "cues": [], "ending": OLD, **(scope or {})},
                              install=lambda draft: SimpleNamespace(compile=lambda: {"degreeModules": [course]}, policy={"concepts": [
                                  {"introducedBy": "cups", "evidence": "A shorter row breaks the rule."}]}))
        draft = {}
        course_ending.reword(run, draft, {"rows": [{"term": "row", "sentence": "A row is a line of cups."}]})
        self.assertEqual([], left)
        return draft, asked, run.open

    def test_a_second_reader_confirms_the_new_words(self):
        draft, asked, points = self.reword(PLAIN, {"faults": []})
        self.assertEqual(({"ending": PLAIN}, []), (draft, points))
        self.assertEqual(["ending", "ending-review-1"], [name for name, _ in asked])
        self.assertEqual(["Trays", "A host", "A party"], asked[0][1]["Course"]["titles of the ending"])
        self.assertEqual(({"row": "A row is a line of cups."}, ["A shorter row breaks the rule."]),
                         (asked[0][1]["Words that the lessons explain"], asked[0][1]["Keep word for word"]))
        self.assertEqual((OLD, PLAIN), (asked[1][1]["Before"], asked[1][1]["After"]))

    def test_a_course_without_an_ending_or_a_better_wording_stays_as_it_is(self):
        self.assertEqual(({}, [], []), self.reword(scope={"ending": None}))
        draft, asked, _ = self.reword(OLD)
        self.assertEqual(({}, 1), (draft, len(asked)))

    def test_a_text_that_stays_disputed_gets_its_old_words_back(self):
        new = deepcopy(PLAIN)
        new["cards"][0][0], new["challenges"][0]["task"] = "How do you count equal rows?", "A host needs 30 cups in rows of 6. Divide them."
        hint = {"faults": [{"at": "challenges/0/task", "problem": "It names the method.", "fix": "Ask for the rows."}]}
        draft, asked, points = self.reword(new, hint, new, hint, new, hint)
        self.assertEqual({**new, "challenges": OLD["challenges"]}, draft["ending"])
        self.assertEqual(["ending challenges/0/task: It names the method."], points)
        self.assertEqual(["ending-repair-2", "ending-review-3"], [name for name, _ in asked[-2:]])
        # The task, its solution and the worked example must agree, so they go back together. Each card stands alone.
        back = course_ending.restored(OLD, {**new, "lesson": "New."}, ["solution", "cards/0/1"])
        self.assertEqual({**OLD, "challenges": new["challenges"]}, back)

    def test_a_published_course_gets_a_new_ending_and_its_lessons_keep_their_records(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root, name = Path(folder.name) / "run", "math-probability"
        course_join.start(root, CONTENT / "workspace.json", name)
        old = json.loads((root / "scope.json").read_text())["ending"]
        new = {**old, "task": old["task"] + " Count each quorl."}
        node, spare = name, "A quorl is a small round token."
        replies = iter([new, {"faults": []}, {node: [{"term": "quorl", "quote": ""}]}, {"settled": [{"lesson": node, "term": "quorl", "gap": spare}]}])
        run = course_join.Joining(root)
        run.ask = lambda name, prompt, data, check, draft=None, rest=None: next(replies)
        draft, rows = {"course": name, "units": [], "revise": {}, "challenges": []}, {}
        run.reword(draft, rows)
        self.assertEqual(new, draft["ending"])
        (key, change), = draft["revise"].items()
        self.assertEqual({"opening": spare}, change)
        kept = Workspace(CONTENT / "workspace.json").read("term-records.json")[f"{name}:{key}"]["terms"]
        self.assertEqual([*kept, {"term": "quorl", "quote": spare}], rows[f"{name}:{key}"])
        self.assertEqual([{"term": "quorl", "quote": spare, "from": f"{name}:{key}"}], rows[node])
