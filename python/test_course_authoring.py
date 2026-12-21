"""End-to-end guards using the original electrical-foundations authoring pilot."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from osblp.course_review import review_course
from osblp.course_term_audit import audit_terms

PILOT = Path(__file__).resolve().parents[1] / "examples/course-authoring/electrical-foundations"
COURSE = "electrical-foundations"


class CourseAuthoringTest(unittest.TestCase):
    def setUp(self):
        self.review = json.loads((PILOT / "review.json").read_text())
        self.concepts = json.loads((PILOT / "concepts.json").read_text())

    def test_pilot_review_and_exact_audit(self):
        self.assertEqual(review_course(PILOT / "workspace.json", COURSE, self.review), {
            "course": COURSE, "reviewedLessons": 2, "reviewedEdges": 1, "reviewedItems": 10,
        })
        result = audit_terms(PILOT / "workspace.json", COURSE, self.concepts)
        self.assertGreater(result["fieldsScanned"], 50)
        self.assertEqual(result["candidates"], [])

    def test_missing_prerequisite_yields_candidate_without_editing_the_draft(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "workspace.json").write_bytes((PILOT / "workspace.json").read_bytes())
            lessons = json.loads((PILOT / "lessons.json").read_text())
            lessons[1]["prerequisites"] = []
            text = json.dumps(lessons)
            path = root / "lessons.json"
            path.write_text(text)
            result = audit_terms(root / "workspace.json", COURSE, self.concepts)
            self.assertTrue(any(c["lesson"] == "junction-current" and c["field"] == "practice:3.prompt"
                                and c["concept_ids"] == ["electric-charge"] for c in result["candidates"]))
            self.assertEqual(path.read_text(), text)
            with self.assertRaisesRegex(ValueError, "current direct prerequisite"):
                review_course(root / "workspace.json", COURSE, self.review)

    def test_stale_review_and_disagreement_block_review(self):
        before = copy.deepcopy(self.review)
        item = self.review["lessons"]["junction-current"]["items"]["practice:3"]
        item["solvedAnswer"] = "4 A out"
        with self.assertRaisesRegex(ValueError, "solved answer disagrees"):
            review_course(PILOT / "workspace.json", COURSE, self.review)
        before["lessons"]["junction-current"]["prerequisites"]["electric-current"]["prompt"] = "Old task"
        with self.assertRaisesRegex(ValueError, "stale or unknown task witness"):
            review_course(PILOT / "workspace.json", COURSE, before)

    def test_source_links_must_be_reviewed_and_versioned_with_content(self):
        self.review["lessons"]["electric-current"]["source"]["url"] = "https://example.org/stale"
        with self.assertRaisesRegex(ValueError, "source URL changed"):
            review_course(PILOT / "workspace.json", COURSE, self.review)


if __name__ == "__main__":
    unittest.main()
