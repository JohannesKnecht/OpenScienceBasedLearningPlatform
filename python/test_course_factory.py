"""Contract coverage, hidden exercises and no-regression optimization."""
from copy import deepcopy
from unittest import TestCase
from pathlib import Path
from tempfile import TemporaryDirectory

from osblp import course_factory as factory
from test_course_builder import plan, writer


def inputs():
    proposal = plan()
    proposal["skills"][0]["needs"] = []
    scope = plan()
    scope["skills"].append({"id": "row", "decision": "Identify a row.", "needs": []})
    exam = {
        "row": {"task": "A bead line has one gap. Two lie to its left and three to its right. How many beads?",
                "answers": ["5"], "solution": "Put together the two pieces. Two plus three gives five."},
        "rectangle": {"task": "A board has six rows of two tiles. Three rows are covered. How many tiles can you see?",
                      "answers": ["6"], "solution": "Three rows remain visible. Twice three gives six."},
    }
    return proposal, scope, exam


def model(packet):
    if packet["role"] in ("writer", "prerequisite"):
        result = writer(packet)
        if "revisionRequest" in packet:
            result["unit"]["tutorial"]["check"] = "Walk along the same tiles from the other end and verify the total."
        return result
    row = "horizontal line" in packet["teaching"]["lesson"]
    response = deepcopy(packet["response"])
    response["reviewer"] = packet["role"]
    if packet["role"] == "learner":
        for key, answer in zip(response["attempts"], ["3", "3", "5"] if row else ["20", "4", "6"], strict=True):
            response["attempts"][key].update(answer=answer, reason="Count by rows.", evidence=["lesson"])
    else:
        for record in response["checks"].values():
            record.update(verdict="pass", evidence=["lesson"], reason="A complete demonstration.")
        for record in response["coverage"].values():
            record.update(status="direct", card="card.1", reason="The name is asked for.")
    return response


class FactoryTests(TestCase):
    def test_fill_an_independently_specified_gap_before_releasing_any_candidate(self):
        proposal, scope, exam = inputs()
        seen = []
        def check(packet):
            if packet["role"] == "writer":
                seen.append(packet["step"]["id"])
                for challenge in exam.values():
                    self.assertNotIn(challenge["task"], str(packet))
            result = model(packet)
            if packet["role"] == "critic" and packet["teaching"]["check"].startswith("Count back"):
                result["checks"]["load"].update(verdict="gap", repair="Explain the checking method.")
            return result
        result = factory.optimize(proposal, scope, exam, check)
        self.assertEqual(["row"], result["scopeGapsOnInput"])
        self.assertEqual(seen, ["row", "rectangle", "row", "rectangle"])
        self.assertFalse(result["rounds"][0]["result"]["readyForSubjectReview"])
        self.assertEqual(result["rounds"][1]["comparison"]["verdict"], "improved")
        self.assertTrue(result["readyForSubjectReview"])

    def test_compensating_a_loss_in_an_earlier_skill_is_forbidden(self):
        proposal, scope, exam = inputs()
        def judge(packet):
            result = model(packet)
            if packet["role"] == "critic":
                if "rectangle" in packet["teaching"]["lesson"]:
                    result["checks"]["recall"].update(verdict="gap", repair="Separate the cues.")
                if "Walk along" in packet["teaching"]["check"]:
                    result["checks"]["recall"].update(verdict="pass", repair="")
                    result["checks"]["validity"].update(verdict="gap", repair="Check the count.")
            return result
        result = factory.optimize(proposal, scope, exam, judge, rounds=2)
        self.assertEqual("regression", result["rounds"][1]["comparison"]["verdict"])
        self.assertFalse(result["rounds"][1]["kept"])
        self.assertEqual(result["rounds"][0]["draft"], result["selected"])
        self.assertFalse(result["readyForSubjectReview"])

    def test_the_writer_learns_which_evidence_the_last_revision_lost(self):
        proposal, scope, exam = inputs()
        requests = []
        def judge(packet):
            result = model(packet)
            if "revisionRequest" in packet:
                requests.append(packet["revisionRequest"])
                self.assertNotIn(exam["rectangle"]["task"], str(packet))
                if "lostInLastAttempt" in packet["revisionRequest"]:
                    result["unit"]["tutorial"]["check"] = "Cover each tile once with a coin and compare the piles."
            if packet["role"] == "critic":
                check = packet["teaching"]["check"]
                if "rectangle" in packet["teaching"]["lesson"] and check.startswith("Count back"):
                    result["checks"]["recall"].update(verdict="gap", repair="Separate the cues.")
                if "Walk along" in check:
                    result["checks"]["validity"].update(verdict="gap", repair="Check the count.")
            return result
        result = factory.optimize(proposal, scope, exam, judge, rounds=3)
        self.assertNotIn("lostInLastAttempt", requests[0])
        self.assertIn({"lesson": "rectangle", "evidence": "check", "label": "validity"},
                      requests[1]["lostInLastAttempt"])
        self.assertTrue(result["readyForSubjectReview"])

    def test_malformed_reviews_are_returned_for_correction(self):
        seen = []
        def sloppy(packet):
            reply = model(packet)
            if packet["role"] == "critic" and "rejected" not in packet:
                reply["checks"].pop("load")
            elif packet["role"] == "critic":
                seen.append(packet["rejected"]["attempt"])
            return reply
        self.assertTrue(factory.optimize(*inputs(), sloppy)["readyForSubjectReview"])
        self.assertEqual({1}, set(seen))

    def test_challenge_errors_cannot_be_offset_by_perfect_lesson_passes(self):
        proposal, scope, exam = inputs()
        def confused(packet):
            response = model(packet)
            if packet["role"] == "learner":
                response["attempts"]["q3"].update(answer="17")
            return response
        result = factory.optimize(proposal, scope, exam, confused, rounds=1)
        self.assertFalse(result["readyForSubjectReview"])
        row = result["rounds"][0]["result"]
        self.assertEqual(["rectangle", "row"], row["coverage"]["total"]["inspect"])
        self.assertTrue(row["lessons"]["row"]["attainment"]["passes"])
        self.assertFalse(row["lessons"]["row"]["attainment"]["challenge"])

    def test_do_not_release_a_recycled_or_missing_test(self):
        proposal, scope, exam = inputs()
        # A numeric replacement is caught even with different digits.
        def author(packet):
            result = model(packet)
            if packet["role"] == "writer" and packet["step"]["id"] == "row":
                result["unit"]["task"] = "How many tiles in one line of 3?"
            return result
        exam["row"]["task"] = "How many tiles in one line of 50?"
        with self.assertRaisesRegex(ValueError, "exposed"):
            factory.optimize(proposal, scope, exam, author)
        exam.pop("row")
        with self.assertRaisesRegex(ValueError, "independent"):
            factory.optimize(proposal, scope, exam, author)

    def test_scope_and_budget_cannot_be_bypassed(self):
        proposal, scope, exam = inputs()
        with self.assertRaisesRegex(ValueError, "budget"):
            factory.optimize(proposal, scope, exam, model, budget=1)
        with self.assertRaisesRegex(ValueError, "Changed scope"):
            factory.compare({"contract": "old"}, {"contract": "changed"})
        with self.assertRaisesRegex(ValueError, "Mismatched"):
            factory.contract(proposal, {**scope, "course": "another"})

    def test_issue_all_blind_jobs_before_the_first_manual_review(self):
        proposal, scope, exam = inputs()
        with TemporaryDirectory() as scratch:
            root = Path(scratch)
            def prepare(draft, exam):
                factory.review_queue(root, draft, exam, ("learner", "critic"))
            def inspect(packet):
                if packet["role"] in ("learner", "critic"):
                    for role in ("learner", "critic"):
                        paths = list((root / role).glob("*/request.json"))
                        self.assertEqual(len(paths), 2)
                        for path in paths:
                            self.assertEqual(factory.read(path)["role"], role)
                            self.assertNotIn("acceptedAnswers", path.read_text())
                return model(packet)
            result = factory.optimize(proposal, scope, exam, inspect, prepare=prepare)
            self.assertTrue(result["readyForSubjectReview"])

    def test_a_promised_definition_cannot_be_dismissed_as_background(self):
        def critic(packet):
            response = model(packet)
            if packet["role"] == "critic" and "row" in response["coverage"]:
                response["coverage"]["row"].update(status="context", card="")
            return response
        result = factory.optimize(*inputs(), critic, rounds=1)
        self.assertFalse(result["readyForSubjectReview"])
        report = result["rounds"][0]["result"]
        self.assertEqual(["recall"], report["revise"]["row"])
        self.assertEqual("revise", report["lessons"]["row"]["result"])
