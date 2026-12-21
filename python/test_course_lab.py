import unittest

from osblp.course_lab import compare, evaluate


class GoalChecks(unittest.TestCase):
    def setUp(self):
        self.goal = dict(course="waves", audience="Students", outcomes=[
            dict(id="speed", decision="Predict delay.", lessons=["speed", "path"]),
            dict(id="pulse", decision="Predict arrival.", lessons=["pulse", "path"]),
        ])
        self.row = dict(id="waves", lessonIds=["speed", "pulse"], missingAnchor=["speed"],
                        missingTutorial=["speed"], missingVariant=["pulse"], outsideTransfer=["speed"])
        self.report = {"courses": [self.row]}

    def run_lab(self):
        return evaluate(self.goal, self.report)

    def test_missing_knowledge_never_counts_and_shared_prerequisites_come_first(self):
        a = self.run_lab()
        self.assertEqual(a["counts"], dict(taught=0, introduced=0, explained=0, varied=0, transfer=1))
        self.assertEqual(a["nextSteps"][0], dict(action="teach", target="path", outcomes=["speed", "pulse"]))
        self.row["lessonIds"].extend(["unrelated", "unrelated2"])
        self.assertEqual(compare(a, self.run_lab())["result"], "unchanged")
        self.row["lessonIds"].append("path")
        self.row["outsideTransfer"].append("path")
        self.assertEqual(compare(a, self.run_lab())["result"], "improved")

    def test_no_hidden_trade_off_or_changing_the_goal(self):
        self.row["lessonIds"].append("path")
        a = self.run_lab()
        self.row["missingAnchor"] = []
        self.row["missingVariant"] = ["speed"]
        b = self.run_lab()
        self.assertEqual(compare(a, b)["lost"], [["speed", "varied"]])
        self.assertEqual(compare(a, b)["result"], "regression")
        self.goal["audience"] = "Specialists"
        with self.assertRaisesRegex(ValueError, "goal revisions"):
            compare(a, self.run_lab())

    def test_duplicate_outcomes_do_not_create_more_credit(self):
        self.goal["outcomes"].append(dict(id="copy", decision="Same", lessons=["path", "speed"]))
        with self.assertRaisesRegex(ValueError, "distinct"):
            self.run_lab()

    def test_partial_loss_is_visible_while_an_outcome_is_still_incomplete(self):
        self.row["lessonIds"].append("path")
        before = self.run_lab()
        self.row["missingTutorial"].append("path")
        after = self.run_lab()
        change = compare(before, after)
        self.assertFalse(before["evidence"]["speed"]["explained"])
        self.assertFalse(after["evidence"]["speed"]["explained"])
        self.assertIn(["speed", "explained", "path"], change["lostLessons"])
        self.assertEqual(change["result"], "regression")

    def test_a_vocabulary_anchor_is_not_a_worked_explanation(self):
        self.row["lessonIds"].append("path")
        del self.row["missingTutorial"]
        self.row["missingAnchor"] = []
        old = self.run_lab()
        self.assertEqual(old["counts"]["introduced"], 2)
        self.assertEqual(old["counts"]["explained"], 0)
        self.row["missingTutorial"] = ["speed"]
        new = self.run_lab()
        self.assertEqual(compare(old, new)["gained"], [["pulse", "explained"]])
        self.assertIn({"action": "explain", "target": "speed", "outcomes": ["speed"]}, new["nextSteps"])
