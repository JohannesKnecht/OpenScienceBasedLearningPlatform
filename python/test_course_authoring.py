"""End-to-end guards using the original electrical-foundations authoring pilot."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from osblp.course_review import review_course
from osblp.course_studio import audit, challenge, rows_for, solutions, verify
from osblp.course_term_audit import audit_terms

PILOT = Path(__file__).resolve().parents[1] / "examples/course-authoring/electrical-foundations"
COURSE = "electrical-foundations"


class CourseAuthoringTest(unittest.TestCase):
    def setUp(self):
        self.review = json.loads((PILOT / "review.json").read_text())
        self.concepts = json.loads((PILOT / "concepts.json").read_text())

    def with_application(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        path = root / "workspace.json"
        manifest = json.loads((PILOT / path.name).read_text())
        path.write_text(json.dumps({**manifest, "applications": "written.json"}))
        (root / "lessons.json").write_bytes((PILOT / "lessons.json").read_bytes())
        task = {"prompt": "The missing current balances 8 A entering and 3 A leaving. Give its magnitude in A.",
                "acceptedAnswers": ["5", "5 A"],
                "explanation": "A further 5 A must leave to match the total of 8 A."}
        (root / "written.json").write_text(json.dumps({"junction-current": task}))
        return path, task

    def test_application_witness_and_stale_solution_sheet(self):
        path, task = self.with_application()
        entry = self.review["lessons"]["junction-current"]
        with self.assertRaisesRegex(ValueError, "application"):
            review_course(path, COURSE, self.review)
        record = entry["items"]["application"] = dict(task, solvedAnswer="5 A", reason="8 minus 3")
        entry["prerequisites"]["electric-current"] = dict(
            item="application", prompt=task["prompt"], reason="Use directed currents.")
        self.assertEqual(review_course(path, COURSE, self.review)["reviewedItems"], 11)
        for field, value in (("acceptedAnswers", ["5"]), ("solvedAnswer", "11"),
                             ("prompt", "old"), ("explanation", "old"), ("reason", " ")):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "application"):
                entry["items"]["application"] = {**record, field: value}
                review_course(path, COURSE, self.review)

    def test_application_audit_checks_terms_and_similarity(self):
        path, task = self.with_application()
        written = path.parent / "written.json"
        task.update(prompt="Compute the phasor.", acceptedAnswers=["phasor"],
                    explanation="Explain the phasor using the specified convention.")
        written.write_text(json.dumps({"junction-current": task}))
        report = audit(path, COURSE, [*self.concepts, dict(id="phasor", label="phasor")])
        self.assertEqual(report["itemCount"], 11)
        self.assertEqual([match["field"] for match in report["candidates"]],
                         ["application.prompt", "application.answer:1", "application.explanation"])
        original = self.review["lessons"]["junction-current"]["items"]["practice:3"]["prompt"]
        task.update(prompt=original + " Please.")
        written.write_text(json.dumps({"junction-current": task}))
        report = audit(path, COURSE, self.concepts)
        self.assertIn({"item": "junction-current/application",
                       "similarTo": "junction-current/practice:3"}, report["reviewFlags"])

    def test_trace_fields_are_checked_for_undefined_terms(self):
        path, _ = self.with_application()
        bank = path.parent / "lessons.json"
        lessons = json.loads(bank.read_text())
        example = lessons[0]["example"]
        example["trace"] = [
            dict(instruction="Find the phasor", label="Phasor", result="First phasor",
                 alternative="Second phasor") for step in example["steps"]
        ]
        bank.write_text(json.dumps(lessons))
        report = audit_terms(path, COURSE, [dict(id="phasor", label="phasor")])
        self.assertEqual([match["field"] for match in report["candidates"]], [
            f"example:trace:{i}.{field}" for i in range(1, len(example["steps"]) + 1)
            for field in ("instruction", "label", "result", "alternative")
        ])

    def test_manifest_application_enters_blind_packet_and_invalidates_old_revision(self):
        path, task = self.with_application()
        rows = rows_for(path, COURSE)
        packet = challenge(rows)
        sheet = solutions(rows)
        self.assertEqual(packet["revision"], sheet["revision"])
        by_id = {q["id"]: q for q in sheet["items"]}
        self.assertEqual(len(by_id), 11)
        key = "junction-current/application"
        self.assertEqual(by_id[key], {"id": key, **task})
        items = {q["id"]: q for q in packet["items"]}
        self.assertEqual(items[key], dict(id=key, prompt=task["prompt"], answer="", reason="", ambiguous=None))
        self.assertNotIn("acceptedAnswers", json.dumps(packet))
        self.assertNotIn(task["explanation"], json.dumps(packet))
        for uid, item in items.items():
            item.update(answer=by_id[uid]["acceptedAnswers"][-1], ambiguous=False,
                        reason="Synthetic response for the test.")
        self.assertEqual(verify(rows, packet)["agreedItems"], 11)
        for field, value in (("answer", "11"), ("choices", ["5", "11"]), ("reason", "")):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "application"):
                changed = copy.deepcopy(items)
                changed[key][field] = value
                verify(rows, dict(packet, items=list(changed.values())))
        task["acceptedAnswers"].append("5.0 A")
        (path.parent / "written.json").write_text(json.dumps({"junction-current": task}))
        with self.assertRaisesRegex(ValueError, "Stale packet"):
            verify(rows_for(path, COURSE), packet)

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
