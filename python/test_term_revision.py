import unittest

from osblp.path_terms import review_queue
from osblp.term_revision import reconcile


def finding(key, term):
    return dict(id=key, field="lesson.1", node="area", term=term, start=0, end=len(term),
                context=term + " is used here.", reason="check first explanation")


class ReviewChanges(unittest.TestCase):
    def setUp(self):
        self.old = finding("a", "width")
        self.new = finding("b", "depth")
        self.before = dict(candidates=[self.old], discovery="spaCy", errors=[])
        self.queue = review_queue(self.before["candidates"])
        self.policy = {"decisions": [{"id": "retired", "reason": "A previous example."}]}

    def run_review(self, rows, decisions=None, errors=None):
        current = dict(candidates=rows, discovery="spaCy", errors=errors or [])
        return reconcile(self.before, self.queue, self.policy, current, decisions or {})

    def test_equal_counts_cannot_hide_a_new_word(self):
        result = self.run_review([self.new])
        self.assertEqual(result["queue"], {})
        self.assertEqual(result["retired"], ["retired"])
        self.assertEqual(result["pending"], [self.new])
        self.assertEqual(self.run_review([self.old])["queue"], self.queue)

    def test_declared_gaps_cannot_be_approved_through_discovery(self):
        self.assertEqual(self.run_review([], errors=[self.new])["errors"], [self.new])
        with self.assertRaisesRegex(ValueError, "unrelated"):
            self.run_review([], {"b": "Approved anyway."}, [self.new])

    def test_occurrence_needs_its_own_reason_and_a_matching_baseline(self):
        with self.assertRaisesRegex(ValueError, "specific"):
            self.run_review([self.new], {"b": " "})
        reason = "This is the depth of a box, explained in the same sentence."
        result = self.run_review([self.old, self.new], {"b": reason})
        self.assertEqual(result["pending"], [])
        self.assertEqual(result["decisions"], [{"id": "b", "reason": reason}])
        self.assertEqual(result["queue"], self.queue)
        self.before["candidates"] = []
        with self.assertRaisesRegex(ValueError, "matching"):
            self.run_review([])
