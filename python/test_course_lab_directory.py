"""Check independent goals for a full release in a single process."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from osblp.course_lab import check_directory


class CourseDirectory(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name)
        self.goal = {
            "course": "calculus", "audience": "Learners who can evaluate functions.",
            "outcomes": [{"id": "test", "decision": "Check both sides of a candidate limit.",
                          "lessons": ["left", "right"]}],
        }
        self.row = {
            "id": "calculus", "lessonIds": ["left", "right"], "missingAnchor": [], "missingVariant": [],
            "missingTutorial": [], "outsideTransfer": [],
        }

    def check(self, **kw):
        return check_directory(self.folder, {"courses": [self.row | kw]})

    def test_batch_surfaces_an_individual_failure(self):
        (self.folder / "calculus.json").write_text(json.dumps(self.goal))
        self.assertEqual(self.check()["calculus"]["nextSteps"], [])
        gap, = self.check(missingTutorial=["left"])["calculus"]["nextSteps"]
        self.assertEqual((gap["action"], gap["target"]), ("explain", "left"))

    def test_empty_or_duplicate_input_fails_without_overwriting_a_course(self):
        with self.assertRaises(ValueError):
            self.check()
        (self.folder / "calculus-i.json").write_text(json.dumps(self.goal))
        self.assertIn("calculus", self.check())
        (self.folder / "other.json").write_text(json.dumps(self.goal))
        with self.assertRaises(ValueError):
            self.check()
