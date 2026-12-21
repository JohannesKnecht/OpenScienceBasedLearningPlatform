from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from osblp.course_studio import challenge, solutions, verify
from osblp.depth import inspect, main, summary


class CourseDepth(unittest.TestCase):
    def setUp(self):
        self.body = "A span is a linear combination space."
        self.lesson = {"id": "space", "lesson": self.body, "task": "Enter 23 columns.",
                       "cards": [["What?", "A."]], "answers": ["23"], "solution": "Secret explanation.",
                       "review": {"task": "Enter 8 columns.", "answers": ["8"], "solution": "Secret result."}}
        self.course = {"id": "algebra", "fieldId": "math", "title": "Spaces", "requires": [],
                       "lesson": "A closing case.", "units": [self.lesson], "task": "Apply the theorem.",
                       "solution": "Example.", "cards": [], "challenges": [{"targets": ["space"]}]}
        self.policy = {"concepts": [{"term": "span", "introducedBy": "algebra:space", "evidence": self.body}]}
        self.doc = {"lessons": [], "modules": [], "courses": [], "assessments": [], "degreeModules": [self.course]}

    def test_comparing_one_course_does_not_remove_the_rest_of_the_catalog(self):
        rows = inspect(self.doc, self.policy)
        with TemporaryDirectory() as tmp:
            manifest = Path(tmp) / "workspace.json"
            manifest.write_text(json.dumps({"terminology": "terms.json"}))
            (manifest.parent / "terms.json").write_text(json.dumps(self.policy))
            before = manifest.parent / "before.json"
            before.write_text(json.dumps({"courses": [*rows, dict(rows[0], id="geometry")]}))
            out = StringIO()
            args = ["depth", str(manifest), "--course", "algebra", "--compare", str(before)]
            with patch("sys.argv", args), patch("osblp.depth.compile_file", return_value=self.doc), redirect_stdout(out):
                main()
            result = json.loads(out.getvalue())
            self.assertEqual(result["removed"], [])
            self.assertEqual(result["changes"], {})
            self.assertEqual(result["new"], [])

    def test_numeric_reskin_does_not_count_as_a_separate_variant(self):
        rows = inspect(self.doc, self.policy)
        self.assertEqual(rows[0]["sameQuestionShape"], ["space"])
        self.assertEqual(rows[0]["missingVariant"], ["space"])
        self.assertEqual(rows[0]["outsideTransfer"], [])
        self.assertEqual(list(summary(rows))[0]["anchoredLessons"], 1)
        self.lesson["review"]["task"] = "Find the smallest sufficient dimension."
        self.assertEqual(inspect(self.doc, self.policy)[0]["reviewVariants"], 1)

    def test_blind_packets_cover_initial_and_delayed_questions_without_teaching_text(self):
        units = [self.lesson]
        packet = challenge(units)
        self.assertNotIn("Secret", json.dumps(packet))
        self.assertNotIn("linear combination", json.dumps(packet))
        answers = {x["id"]: x["acceptedAnswers"][0] for x in solutions(units)["items"]}
        self.assertEqual(set(answers), {"space/practice", "space/review"})
        for item in packet["items"]:
            item.update(answer=answers[item["id"]], reason="Checked by enumeration.", ambiguous=False)
        self.assertEqual(verify(units, packet)["agreedItems"], 2)
        self.lesson["review"]["task"] += " Explain."
        with self.assertRaisesRegex(ValueError, "Stale"):
            verify(units, packet)
