"""The production quality policy should catch plausible changes to a valid bank."""
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from osblp.course_quality import audit_workspace, markdown, recall_flags, table_flags
from osblp.curriculum import compile_workspace
from osblp.course_review import load_courses
from osblp.course_term_audit import audit_course_terms


ROOT = Path(__file__).resolve().parents[1] / "content"


class CourseQuality(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for src in ROOT.rglob("*.json"):
            path = self.root / src.relative_to(ROOT)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(src.read_bytes())
        self.path = self.root / "workspace.json"

    def read(self, name):
        return json.loads((self.root / name).read_text(encoding="utf-8"))

    def write(self, name, data):
        (self.root / name).write_text(json.dumps(data), encoding="utf-8")

    def test_a_sentence_on_a_line_of_a_table_is_found(self):
        table = "| cup | saucer |\n| 1 | 2 |"
        for text, wrong in ((f"Look here.\n{table}\nDone.", 0), (table, 0), (f"{table} Done.", 1), (f"Look here. {table}", 1),
                            ("|a - L|.", 0), ("The value\n|x| is never negative.", 0), ("```\na | b | c\n```", 0),
                            (f"{table}\n| `a | b` | 3 |", 0)):
            with self.subTest(text):
                self.assertEqual(wrong, len(list(table_flags([{"id": "cups", "tutorial": {"primer": text}}]))))

    def test_recall_separates_the_fact_from_the_example(self):
        definition = {"term": "Sensor", "question": "What does a sensor detect?",
                      "meaning": "A physical quantity. A thermometer senses temperature."}
        rows = [{"id": "devices", "definitions": [definition]}]
        self.assertIn("one answer", next(recall_flags(rows, []))["check"])
        definition["answer"] = "A physical quantity."
        self.assertEqual(list(recall_flags(rows, [])), [])
        card = {"kind": "definition", "id": "device", "front": definition["question"],
                "back": "A physical quantity, for example temperature."}
        issues = list(recall_flags(rows, [card]))
        self.assertIn("one answer", issues[0]["check"])
        self.assertIn("repeated", issues[1]["check"])
        definition["question"] = "What does a sensor detect and how does it work?"
        self.assertIn("one question", next(recall_flags(rows, []))["check"])

    def test_degree_counts_and_inflected_recall_cues(self):
        class Lemmatizer:
            def pipe(self, texts, batch_size):
                for text in texts:
                    yield [SimpleNamespace(text=t, is_space=False, lemma_=t.replace("units", "unit"))
                           for t in text.split()]

        # Use a small starter workspace without any challenge glossary.
        for src in (ROOT.parent / "examples/school/content").glob("*.json"):
            (self.root / src.name).write_bytes(src.read_bytes())
        before = audit_workspace(self.path)
        self.assertNotIn("degreeModules", before)
        manifest = self.read("workspace.json")
        manifest["programs"] = {"science": "rates.json"}
        self.write("workspace.json", manifest)
        self.write("rates.json", [{
            "id": "rain-rates", "title": "Rates", "semester": 2, "requires": ["weather"],
            "source": "https://en.wikipedia.org/wiki/Rain",
            "lesson": "Divide the accumulated depth by elapsed time.",
            "task": "Find the mean rate for 6 mm over 2 h.",
            "solution": "The ratio is 6 mm / 2 h = 3 mm/h.",
            "cards": [["Which unit can express depth?", "mm."], ["Which units can express depth?", "mm."],
                      ["What rate gives 2 mm in one hour?", "2 mm/h."],
                      ["What rate gives 3 mm in one hour?", "3 mm/h."]],
        }])
        report = audit_workspace(self.path)
        self.assertEqual(report["flags"], before["flags"])
        self.assertNotIn("moduleNlp", report)
        self.assertEqual((report["degreeModules"], report["moduleCards"]), (1, 4))
        self.assertEqual(report["cards"], before["cards"] + 4)
        report = audit_workspace(self.path, nlp=Lemmatizer())
        self.assertEqual(report["moduleNlp"], {"questions": 4, "tasks": 1, "lessons": 1, "solutions": 1})
        self.assertIn("4 questions", "\n".join(markdown(report)))
        self.assertEqual([(f["item"], f["similarTo"]) for f in report["flags"] if "item" in f],
                         [("module:rain-rates:2", "module:rain-rates:1")])

    def test_final_problems_require_distinct_parts_with_reasoning(self):
        plans = self.read("challenges.json")
        for spec in plans.values():
            self.assertGreaterEqual(len(spec["challenges"][-1]["parts"]), 4)
        parts = plans["engineering-math"]["challenges"][-1]["parts"]
        parts[0]["solution"] = ""
        self.write("challenges.json", plans)
        with self.assertRaisesRegex(ValueError, "worked solution"):
            compile_workspace(self.read("workspace.json"), self.read)
        parts[0] = parts[1]
        self.write("challenges.json", plans)
        with self.assertRaisesRegex(ValueError, "repeated final problem"):
            compile_workspace(self.read("workspace.json"), self.read)

    def test_every_university_plan_starts_in_semester_one_and_orders_required_courses(self):
        manifest = self.read("workspace.json")
        doc = compile_workspace(manifest, self.read)
        plans = {t["id"]: t for t in doc["tracks"] if "first-semester" in t["tags"]}
        self.assertNotIn("semesters", plans["field-school"])
        for field in manifest["fields"]:
            if field["id"] == "field-school":
                continue
            plan = plans[field["id"]]
            self.assertIn("semesters", plan, field["id"])
            terms = plan["semesters"]
            self.assertEqual(set(terms), set(field["courseIds"]))
            self.assertEqual(min(terms.values()), 1)
            self.assertEqual([terms[k] for k in plan["courseIds"]], sorted(terms.values()))
            available = {**terms, **{c["id"]: c["semester"] for c in doc["degreeModules"]
                                     if c["fieldId"] == plan["id"]}}
            for module in doc["degreeModules"]:
                if module["fieldId"] == plan["id"]:
                    for key in module["requires"]:
                        self.assertIn(key, available, module["id"])
                        self.assertLess(available[key], module["semester"], module["id"])
        for course in ("machine-learning", "artificial-intelligence"):
            self.assertGreater(plans["field-cs"]["semesters"][course], 1)

    def test_school_courses_have_grade_locations_without_college_semesters(self):
        manifest = self.read("workspace.json")
        school = next(f for f in manifest["fields"] if f["id"] == "field-school")
        plan = next(f for f in compile_workspace(manifest, self.read)["tracks"] if f["id"] == "field-school")
        self.assertEqual(plan["grades"], school["grades"])
        self.assertEqual(plan["grades"]["school-life"], 2)
        for bad in (None, {}, {**plan["grades"], "school-life": True},
                    {**plan["grades"], "school-life": 13}, {**plan["grades"], "missing": 0}):
            school["grades"] = bad
            with self.subTest(mapping=bad), self.assertRaisesRegex(ValueError, "grade"):
                compile_workspace(manifest, self.read)

    def test_recommended_semesters_reject_omissions_invalid_terms_and_late_prerequisites(self):
        manifest = self.read("workspace.json")
        cs = next(f for f in manifest["fields"] if f["id"] == "field-cs")
        valid = {k: 1 for k in cs["courseIds"]}
        for bad in (None, {}, {"missing": 1}, {**valid, "extra": 1},
                    {k: 2 for k in valid}, *({**valid, "discrete": v} for v in (0, 11, 1.0, True, "2", 2))):
            cs["semesters"] = bad
            with self.subTest(mapping=bad), self.assertRaisesRegex(ValueError, "semester"):
                compile_workspace(manifest, self.read)

    def test_fields_reuse_courses_without_copying_lessons(self):
        manifest = self.read("workspace.json")
        doc = compile_workspace(manifest, self.read)
        plans = [track for track in doc["tracks"] if "first-semester" in track["tags"]]
        self.assertEqual(len(plans), len(manifest["fields"]))
        self.assertGreater(sum("calculus" in p["courseIds"] for p in plans), 1)
        self.assertEqual({cid for p in plans for cid in p["courseIds"]},
                         {c["id"] for c in doc["courses"]})
        manifest["fields"][0]["courseIds"].append("unknown")
        with self.assertRaisesRegex(ValueError, "semester course list"):
            compile_workspace(manifest, self.read)

    def test_graph_impact_crosses_course_boundaries(self):
        report = audit_workspace(self.path)
        self.assertEqual(report["flags"], [])
        self.assertIn("ee-rc", report["impact"]["eng-decay"]["neededBy"])
        self.assertIn("electrical-engineering/Choose a sensor input under load",
                      report["impact"]["eng-decay"]["tasks"])
        self.assertIn("Skills on task paths", "\n".join(markdown(report)))
        for summary in report["courses"].values():
            self.assertEqual(summary["lessons"], summary["onTaskPaths"])
            self.assertEqual(summary["lessons"], summary["written"])

    def test_missing_ancestor_in_valid_acyclic_graph(self):
        rows = self.read("engineering/dynamics.json")
        next(r for r in rows if r["id"] == "ee-rc")["prerequisites"].remove("eng-decay")
        self.write("engineering/dynamics.json", rows)
        with self.assertRaisesRegex(ValueError, "ee-design no longer builds on.*eng-decay"):
            compile_workspace(self.read("workspace.json"), self.read)

    def test_time_constant_requires_a_reachable_definition(self):
        # Exercise the lexical pass in isolation. The complete compiler also
        # rejects the broken transfer path before a normal audit would run.
        courses = load_courses(self.path)
        cid = "electrical-engineering"
        lesson = next(x for x in courses[cid] if x["id"] == "ee-rc")
        lesson["prerequisites"].remove("eng-decay")
        report = audit_course_terms(courses, cid, self.read("engineering/concepts.json"))
        fields = {hit["field"] for hit in report["candidates"]
                  if hit["lesson"] == "ee-rc" and hit["term"].lower() == "time constant"}
        self.assertTrue({"example", "application.prompt"} <= fields)

    def test_task_uses_concept_outside_its_own_path(self):
        plans = self.read("challenges.json")
        task = plans["engineering-math"]["challenges"][0]
        task["task"] += " Apply the passive sign convention."
        self.write("challenges.json", plans)
        flags = audit_workspace(self.path)["flags"]
        self.assertTrue(any(f.get("term") == "passive sign convention"
                            and f["challenge"] == task["title"] for f in flags))

    def test_structural_gaps_survive_basic_compilation_but_fail_quality(self):
        tasks = self.read("application.json")
        del tasks["program"]
        self.write("application.json", tasks)
        plans = self.read("challenges.json")
        tasks = plans["electrical-engineering"]["challenges"]
        tasks[:] = [task for task in tasks if "ee-design" not in task["targets"]]
        self.write("challenges.json", plans)
        lessons = self.read("intro/psychology.json")
        del lessons[0]["example"]["trace"]
        self.write("intro/psychology.json", lessons)
        flags = audit_workspace(self.path)["flags"]
        self.assertIn({"lesson": "program", "check": "missing written application"}, flags)
        self.assertTrue(any("ee-design" in f.get("lessons", []) for f in flags))
        self.assertTrue(any("no guided prediction" in f.get("check", "") for f in flags))

    def test_duplicate_exercise_and_invalid_targets(self):
        plans = self.read("challenges.json")
        task = plans["computer-science"]["challenges"][0]
        for field, value, message in [
            ("targets", {"ee-filter": []}, "invalid target"),
            ("checks", ["Yes"], "worked checks"),
            ("task", self.read("foundations.json")[0]["review"]["prompt"], "repeats"),
        ]:
            with self.subTest(field=field):
                before = task[field]
                task[field] = value
                self.write("challenges.json", plans)
                with self.assertRaisesRegex(ValueError, message):
                    compile_workspace(self.read("workspace.json"), self.read)
                task[field] = before
