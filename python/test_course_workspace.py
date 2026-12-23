"""Offline regression fixtures for the research-to-plan CLI, not evidence of subject review."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from osblp.course_workspace import prepare, review_plan


def fixture(topic, course, prerequisite, consumer):
    # Synthetic sources and deliberately small plans; no real claims are asserted.
    audience = "Beginners"
    revision = "https://en.wikipedia.org/w/index.php?oldid=123"
    research = {"kind": "wikipedia-research-map", "topic": topic,
                "pages": [{"title": topic, "revision_url": revision,
                           "bibliography_candidates": [{"url": "https://example.org/reference"}]}],
                "discovery_edges": []}
    plan = {"course": course, "audience": audience,
            "goals": [{"id": "outcome", "decision": "Solve a new case.", "skills": [consumer]}],
            "skills": [{"id": prerequisite, "decision": "Identify the initial input.", "needs": []},
                       {"id": consumer, "decision": "Use the input to solve the case.",
                        "needs": [prerequisite]}]}
    evidence = {"topic": topic, "course": course, "audience": audience, "claims": [
        {"id": "claim-" + skill, "claim": "Synthetic test claim for " + skill, "skills": [skill],
         "discovery": revision, "reference": "https://example.org/reference",
         "locator": "Section X", "check": "Fixture record only", "limit": "Not factual evidence",
         "status": "checked"} for skill in (prerequisite, consumer)],
        "edgeWitnesses": [{"prerequisite": prerequisite, "consumer": consumer,
                           "blockedStep": "Cannot choose the input until it is identified."}],
        "openQuestions": []}
    return research, plan, evidence


def invoke(*args):
    return subprocess.run([sys.executable, "-m", "osblp.course_studio", *map(str, args)],
                          capture_output=True, text=True)


class WorkspaceTest(unittest.TestCase):
    def test_prepare_and_review_actual_cli_on_two_subjects(self):
        for topic, course, prereq, consumer in (
            ("Acoustics", "acoustics", "amplitude", "attenuation"),
            ("Botany", "botany", "leaf", "transpiration"),
        ):
            with self.subTest(topic=topic), TemporaryDirectory() as d:
                research, plan, evidence = fixture(topic, course, prereq, consumer)
                root = Path(d)
                research_path = root / "input.json"
                research_path.write_text(json.dumps(research))
                folder = root / course
                args = ("prepare", topic, "--course", course, "--audience", plan["audience"],
                        "--research", research_path, "--out", folder)
                result = invoke(*args)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(set(p.name for p in folder.iterdir()),
                                 {"research.json", "brief.json", "planner.json", "evidence.json"})
                request = json.loads((folder / "planner.json").read_text())
                self.assertEqual(request["response"]["course"], course)
                self.assertEqual(request["researchBrief"]["leads"][0]["unverifiedLinks"],
                                 ["https://example.org/reference"])
                original = (folder / "planner.json").read_bytes()
                (folder / "plan.json").write_text(json.dumps(plan))
                incomplete = invoke("review-plan", folder, "--strict")
                self.assertEqual(incomplete.returncode, 1)
                report = json.loads(incomplete.stdout)
                self.assertFalse(report["complete"])
                self.assertEqual(set(report["skillsWithoutRecordedCheck"]), {prereq, consumer})
                self.assertEqual(len(report["edgesWithoutWitness"]), 1)
                (folder / "evidence.json").write_text(json.dumps(evidence))
                completed = invoke("review-plan", folder, "--strict")
                self.assertEqual(completed.returncode, 0, completed.stderr)
                self.assertTrue(json.loads(completed.stdout)["complete"])
                self.assertNotEqual(invoke(*args).returncode, 0)
                self.assertEqual((folder / "planner.json").read_bytes(), original)
                self.assertEqual(json.loads((folder / "evidence.json").read_text()), evidence)

    def test_unverified_claims_and_open_questions_do_not_pass(self):
        research, plan, evidence = fixture("Acoustics", "acoustics", "amplitude", "attenuation")
        evidence["claims"][0].update(status="pending", reference="", locator="", check="", limit="")
        evidence["openQuestions"] = ["Find a direct reference."]
        report = review_plan(plan, evidence, research)
        self.assertFalse(report["complete"])
        self.assertEqual(report["pendingClaims"], ["claim-amplitude"])
        self.assertEqual(report["skillsWithoutRecordedCheck"], ["amplitude"])
        self.assertEqual(report["openQuestions"], evidence["openQuestions"])

    def test_new_unknown_prerequisite_never_counts_as_taught(self):
        research, plan, evidence = fixture("Acoustics", "acoustics", "amplitude", "attenuation")
        plan["skills"][0]["needs"] = ["frequency"]
        report = review_plan(plan, evidence, research)
        self.assertFalse(report["complete"])
        self.assertEqual(report["undeclaredSkills"], ["frequency"])
        self.assertEqual(report["edgesWithoutWitness"],
                         [{"prerequisite": "frequency", "consumer": "amplitude"}])

    def test_invalid_claims_and_stale_edges_rejected(self):
        research, plan, evidence = fixture("Acoustics", "acoustics", "amplitude", "attenuation")
        for field, value in (("skills", ["unknown"]), ("locator", ""), ("limit", " "),
                             ("discovery", "https://example.org/unrecorded"),
                             ("reference", "https://en.wikipedia.org/wiki/Sound"),
                             ("reference", "https://"), ("reference", "https://name:password@example.org"),
                             ("status", "verified")):
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                bad = deepcopy(evidence)
                bad["claims"][0][field] = value
                review_plan(plan, bad, research)
        for key in ("claims", "edgeWitnesses"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                bad = deepcopy(evidence)
                bad[key].append(bad[key][0])
                review_plan(plan, bad, research)
        plan["skills"][1]["needs"] = []
        plan["goals"][0]["skills"].append("amplitude")
        with self.assertRaisesRegex(ValueError, "edge"):
            review_plan(plan, evidence, research)

    def test_scope_and_existing_output_protected(self):
        research, plan, evidence = fixture("Acoustics", "acoustics", "amplitude", "attenuation")
        with self.assertRaises(ValueError):
            review_plan(plan, {**evidence, "topic": "Botany"}, research)
        with self.assertRaises(ValueError):
            review_plan(plan, {**evidence, "course": "botany"}, research)
        with TemporaryDirectory() as d:
            folder = Path(d) / "draft"
            with self.assertRaises(ValueError):
                prepare(folder, topic="Wrong topic", course=plan["course"],
                        audience=plan["audience"], research=research)
            self.assertFalse(folder.exists())


if __name__ == "__main__":
    unittest.main()
