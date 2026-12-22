import unittest

from osblp.path_terms import changed_nodes, review_queue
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

    def test_reviewing_an_existing_mention_never_clears_an_unrelated_new_one(self):
        current = dict(candidates=[self.old, self.new], discovery="spaCy", errors=[])
        decisions = {"a": "The box is measured from the left to the right edge."}
        with self.assertRaisesRegex(ValueError, "unrelated"):
            reconcile(self.before, self.queue, self.policy, current, decisions)
        result = reconcile(self.before, self.queue, self.policy, current, decisions, resolve_open=True)
        self.assertEqual(result["queue"], {})
        self.assertEqual(result["decisions"], [dict(id="a", reason=decisions["a"])])
        self.assertEqual(result["pending"], [self.new])
        current.update(candidates=[self.new], errors=[self.old])
        with self.assertRaisesRegex(ValueError, "unrelated"):
            reconcile(self.before, self.queue, self.policy, current, decisions, resolve_open=True)

    def test_imported_review_retires_only_the_identical_open_occurrence(self):
        # A reviewed module can land after the catalog baseline was taken.
        self.policy["decisions"].append({"id": "a", "reason": "The diagram defines the width."})
        result = self.run_review([self.old, self.new])
        self.assertEqual(result["queue"], {})
        self.assertEqual(result["pending"], [self.new])
        self.assertEqual(result["decisions"], self.policy["decisions"][1:])
        self.assertEqual(changed_nodes([], self.queue), ["area"])

    def test_a_merged_decision_does_not_remove_other_mentions_on_the_same_node(self):
        self.before["candidates"].append(self.new)
        self.queue = review_queue(self.before["candidates"])
        self.policy["decisions"].append({"id": "a", "reason": "The diagram defines the width."})
        result = self.run_review([self.old, self.new])
        self.assertEqual(result["queue"], review_queue([self.new]))
        self.assertEqual(changed_nodes([self.new], result["queue"]), [])
