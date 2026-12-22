"""Mutation checks using introductory lessons from two subjects."""
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from osblp.curriculum import compile_file
from osblp.course_lab import evaluate, compare
from osblp.intro_depth import inspect_intro


class TestIntroDepth(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = Path(__file__).resolve().parents[1] / "content"
        cls.doc = compile_file(source / "workspace.json", learner=True)
        cls.policy = json.loads((source / "terminology.json").read_text())
        cls.before = {r["id"]: r for r in inspect_intro(cls.doc, cls.policy)}

    def lesson(self, name):
        return next(r for r in self.doc["lessons"] if r["id"] == name)

    def test_existing_courses(self):
        for course in ["linear-algebra", "chemistry"]:
            self.assertEqual(self.before[course]["missingTutorial"], [])
            self.assertEqual(self.before[course]["missingVariant"], [])
            self.assertEqual(self.before[course]["missingAnchor"], [])
        self.assertNotIn("la-combinations", self.before["linear-algebra"]["outsideTransfer"])
        self.assertNotIn("la-span", self.before["linear-algebra"]["outsideTransfer"])

    def test_missing_reason(self):
        for course, lid in [("linear-algebra", "la-span"), ("chemistry", "chem-atom")]:
            example = self.lesson(lid)["workedExamples"][0]
            empty = [frame["result"] for frame in example["trace"]]
            with patch.dict(example, steps=empty):
                after = next(r for r in inspect_intro(self.doc, self.policy) if r["id"] == course)
            self.assertEqual(after["missingTutorial"], [lid])
            goal = dict(course=course, audience="Beginners",
                        outcomes=[dict(id="new", decision="Check the example", lessons=[lid])])
            initial = evaluate(goal, dict(courses=[self.before[course]]))
            changed = evaluate(goal, dict(courses=[after]))
            result = compare(initial, changed)
            self.assertEqual(result["result"], "regression")
            self.assertIn(["new", "explained", lid], result["lostLessons"])

    def test_review_with_numbers_only_changed(self):
        for cid, lid in [("linear-algebra", "la-combinations"), ("chemistry", "chem-atom")]:
            banks = {a["type"]: a for a in self.doc["assessments"]
                     if lid in a["skillIds"] and a["type"] in ("review", "lesson-check")}
            review = banks["review"]["items"][0]
            with patch.dict(banks["lesson-check"]["items"][0], prompt="What follows from $2+1$?"):
                with patch.dict(review, prompt="What follows from $9+6$?"):
                    row = next(r for r in inspect_intro(self.doc, self.policy) if r["id"] == cid)
            self.assertEqual(row["missingVariant"], [lid])
            self.assertEqual(row["sameQuestionShape"], [lid])
            with patch.dict(banks["review"], application=None):
                row = next(r for r in inspect_intro(self.doc, self.policy) if r["id"] == cid)
            self.assertEqual(row["missingVariant"], [lid])


if __name__ == "__main__":
    unittest.main()
