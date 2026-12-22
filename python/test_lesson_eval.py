"""Regression cases for evidence boundaries, blocked but correct guesses and calibration."""
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from osblp import eval_probes as probes
from osblp import lesson_eval as ev


def solve(lesson, role):
    packet = lesson.packet(role)
    answer = deepcopy(packet["response"])
    answer["reviewer"] = role
    if role == "learner":
        for key, attempt in answer["attempts"].items():
            attempt.update(answer=lesson.key[key]["acceptedAnswers"][0], evidence=["idea"],
                           reason="Apply the stated count to both terms.")
    else:
        for record in answer["checks"].values():
            record.update(verdict="pass", evidence=["idea", "q1"], reason="Tested against the rule.")
        for row in answer["coverage"].values():
            row.update(status="direct", card="card.1", reason="The name is asked for directly.")
    return answer


def fixture():
    lesson = next(probes.probes())[0]
    return lesson, solve(lesson, "learner"), solve(lesson, "critic")


class EvaluationTests(unittest.TestCase):
    def test_blind_packets_omit_private_key_and_critic_labels(self):
        lesson, _, _ = fixture()
        lesson.key["q2"]["explanation"] = "AUTHOR-ONLY"
        for role in ev.ROLE:
            packet = lesson.packet(role)
            self.assertNotIn("AUTHOR-ONLY", json.dumps(packet))
            self.assertNotIn("acceptedAnswers", json.dumps(packet))
            self.assertNotIn("node", packet)
        self.assertNotIn("rubric", lesson.packet("learner"))

    def test_a_lucky_guess_is_not_an_independent_pass(self):
        lesson, learner, critic = fixture()
        learner["attempts"]["q1"]["blocked"] = "What does this symbol mean?"
        result = ev.score(lesson, learner, critic)
        self.assertTrue(result["questions"]["q1"]["agrees"])
        self.assertFalse(result["attainment"]["passes"])
        self.assertEqual(result["attainment"]["firstObstacle"], "q1")
        self.assertEqual(result["result"], "revise")

    def test_lesson_pass_requires_two_consecutive_supportable_answers(self):
        lesson, _, _ = fixture()
        lesson.passes_after = 2
        lesson.questions["q3"] = lesson.questions["q1"]
        lesson.questions["q4"] = lesson.questions["q1"]
        rows = {k: {"agrees": k != "q3", "supported": True} for k in lesson.questions}
        self.assertFalse(ev.attainment(lesson, rows)["passes"])
        rows["q3"]["agrees"] = True
        rows["q1"]["agrees"] = False
        result = ev.attainment(lesson, rows)
        self.assertFalse(result["firstAttempt"])
        self.assertTrue(result["passes"])
        self.assertEqual(3, result["passAt"])
        self.assertTrue(result["alsoSolvesReview"])

    def test_missing_definition_card_blocks_a_perfect_solver(self):
        lesson, learner, critic = fixture()
        critic["coverage"]["stock"].update(status="missing", card="")
        result = ev.score(lesson, learner, critic)
        self.assertEqual(result["issues"][0]["at"], "stock")
        self.assertTrue(result["attainment"]["passes"])

    def test_fabricated_evidence_and_circular_justifications_fail(self):
        lesson, learner, critic = fixture()
        for value in (["imaginary"], [], ["q2"], ["q1"], ["q1", "q2", "idea"]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                learner["attempts"]["q1"]["evidence"] = value
                ev.score(lesson, learner, critic)

    def test_entire_rubric_is_required(self):
        for mutation in [
            lambda c: c["checks"].pop("load"),
            lambda c: c["coverage"].clear(),
            lambda c: c["coverage"]["stock"].update(card="card.404"),
            lambda c: c.update(reviewer=" LEARNER "),
            lambda c: c["checks"]["transfer"].update(verdict="uncertain"),
            lambda c: c["checks"]["validity"].update(evidence=["entry"]),
        ]:
            lesson, learner, critic = fixture()
            mutation(critic)
            with self.assertRaises(ValueError):
                ev.score(lesson, learner, critic)

    def test_stale_answers_and_stale_question_files_are_rejected(self):
        lesson, learner, critic = fixture()
        lesson.key["q1"]["acceptedAnswers"] = ["0"]
        with self.assertRaisesRegex(ValueError, "Stale"):
            ev.score(lesson, learner, critic)
        lesson, learner, critic = fixture()
        class Single:
            def lesson(self, name):
                return lesson
        with TemporaryDirectory() as d:
            root = Path(d)
            ev.issue([lesson], root / "sent")
            for role, reply in (("critic", critic), ("learner", learner)):
                folder = root / role
                folder.mkdir()
                ev.write(folder / "001.json", reply)
            self.assertEqual(ev.check_run(Single(), root / "sent", root)[0]["issues"], [])
            lesson.teaching["idea"] += " New."
            with self.assertRaisesRegex(ValueError, "changed"):
                ev.check_run(Single(), root / "sent", root)

    def test_an_unknown_answer_but_identified_obstacle_is_reviewable(self):
        lesson, learner, critic = fixture()
        learner["attempts"]["q1"].update(answer="", blocked="Unknown counting rule", evidence=["q1"])
        result = ev.score(lesson, learner, critic)
        self.assertEqual({q["type"] for q in result["issues"]}, {"answer", "prerequisites"})

    def test_adapter_accepts_json_only(self):
        lesson, learner, _ = fixture()
        with TemporaryDirectory() as directory:
            p = Path(directory) / "adapter"
            p.write_text("#!/usr/bin/env python3\nimport json,sys\n"
                         "assert json.load(sys.stdin)['role']=='learner'\n"
                         f"print({json.dumps(learner)!r})\n", encoding="utf-8")
            p.chmod(0o700)
            self.assertEqual(ev.run_adapter(p, lesson.packet("learner")), learner)

    def test_only_required_ancestors_teach(self):
        def unit(uid, parents):
            return {"id": uid, "moduleId": "base", "skillIds": [uid], "prerequisiteSkillIds": parents,
                    "definitions": [], "sections": [{"body": [uid + "-evidence"]}], "workedExamples": []}
        doc = {"courses": [{"id": "test"}], "modules": [{"id": "base", "courseId": "test"}],
               "lessons": [unit("seed", []), unit("sibling", []), unit("active", ["seed"]),
                           unit("future", ["active"])],
               "assessments": [{"id": "test", "type": "lesson-check", "passRule": {"minCorrect": 1},
                                "items": [{"id": "x", "skillId": "active", "prompt": "Compute this",
                                           "acceptedAnswers": ["42"], "explanation": "hidden-key"}]}],
               "flashcards": [{"id": "direct", "front": "F?", "back": "B", "prerequisites": ["active"]},
                              {"id": "also", "front": "FF?", "back": "BB", "prerequisites": ["direct"]}]}
        packet = ev.Catalog(doc, {"concepts": []}).lesson("active").packet("learner")
        self.assertEqual(set(packet["prior"]), {"seed"})
        self.assertEqual(len(packet["cards"]), 2)
        for word in ("sibling-evidence", "future-evidence", "hidden-key"):
            self.assertNotIn(word, json.dumps(packet))

    def test_control_edits_preserve_pairs_and_limit_false_credit(self):
        for examples in (probes.probes(), probes.held_out()):
            items = list(examples)
            self.assertEqual(len(items), 10)
            for i in range(0, 10, 2):
                (a, label), (b, mutation) = items[i:i+2]
                self.assertIsNone(label)
                self.assertIn(mutation, ev.RUBRIC)
                self.assertEqual(a.node, b.node)
                self.assertNotEqual(a.packet("critic"), b.packet("critic"))
        with TemporaryDirectory() as d:
            sent, received = Path(d) / "sent", Path(d) / "answers"
            probes.prepare(sent, True)
            received.mkdir()
            for name in ev.read(sent / "index.json"):
                packet = ev.read(sent / "critic" / name)
                reply = packet["response"]
                reply["reviewer"] = "constant-reject"
                for record in reply["checks"].values():
                    record.update(verdict="gap", evidence=["q1"], reason="Blind rejection", repair="Edit")
                for row in reply["coverage"].values():
                    row.update(status="missing", reason="No test")
                ev.write(received / name, reply)
            result = probes.calibrate(sent, received)
            self.assertEqual(5, len(result["detected"]))
            self.assertEqual(5, len(result["controlsToInspect"]))


if __name__ == "__main__":
    unittest.main()
