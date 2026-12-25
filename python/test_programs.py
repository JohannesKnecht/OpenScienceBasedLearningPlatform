"""The optional study catalog shares base courses but creates no skills."""
import json
from pathlib import Path
import unittest

from osblp.curriculum import compile_workspace


EXAMPLE = Path(__file__).resolve().parents[1] / "examples/school/content"


def unit(key="field-rates", semester=2, parent="weather"):
    return {
        "id": key, "title": "Rainfall rates", "semester": semester, "requires": [parent],
        "source": "https://en.wikipedia.org/wiki/Rain",
        "lesson": "Divide rainfall depth by elapsed time to obtain the average rate.",
        "cards": [[f"Which {key} reading is number {i}?", f"Reading {i}."] for i in range(4)],
        "task": "How fast did 8 mm accumulate on average over 2 h?",
        "solution": "Dividing 8 mm by 2 h gives 4 mm/h.",
    }


class Programs(unittest.TestCase):
    def setUp(self):
        self.banks = {p.name: json.loads(p.read_text(encoding="utf-8")) for p in EXAMPLE.glob("*.json")}
        self.manifest = self.banks["workspace.json"]
        self.manifest["fields"] = [
            {"id": field, "title": field, "description": "Rainfall", "courseIds": ["weather"]}
            for field in ("field-a", "field-b")
        ]
        self.banks["a.json"] = [unit()]
        self.manifest["programs"] = {"field-a": "a.json"}

    def compile(self):
        return compile_workspace(self.manifest, self.banks.__getitem__)

    def test_only_the_flat_catalog_is_added(self):
        self.banks["a.json"].insert(0, unit("field-analysis", 3, "field-rates"))
        self.banks["b.json"] = [unit("field-average")]
        self.banks["b.json"][0]["cards"].append(["What is the unit of rainfall depth in millimeters?", "mm."])
        self.manifest["programs"]["field-b"] = "b.json"
        result = self.compile()
        expected = [{**row, "fieldId": field}
                    for field, path in self.manifest["programs"].items() for row in self.banks[path]]
        self.assertEqual(result.pop("degreeModules"), expected)
        self.assertNotIn("fieldId", self.banks["a.json"][0])
        del self.manifest["programs"]
        self.assertEqual(result, self.compile())

    def test_bad_field_bank_or_record(self):
        for programs in (None, [], {"unknown": "a.json"}, {"field-a": 0}):
            with self.subTest(programs=programs), self.assertRaises(ValueError):
                self.manifest["programs"] = programs
                self.compile()
        self.manifest["programs"] = {"field-a": "a.json"}
        for bank in (None, [], {}, [None], [{"id": "missing"}]):
            with self.subTest(bank=bank), self.assertRaises(ValueError):
                self.banks["a.json"] = bank
                self.compile()

    def test_malformed_or_ambiguous_module(self):
        for field, values in {
            "id": ["bad id", "weather", "rain", "rain-gauge"],
            "semester": [1, 11, 2.0, False, "3"],
            "requires": [None, "weather", [None], [], ["weather", "weather"], ["field-rates"], ["unknown"]],
            "source": ["http://en.wikipedia.org/wiki/Rain", "https://en.wikipedia.org/wiki/",
                       "https://en.wikipedia.org@example.com/wiki/Rain"],
            "lesson": [" "], "solution": [None], "title": [3], "task": [[]],
            "cards": [None, {}, unit()["cards"][:3]], "fieldId": ["field-b"],
        }.items():
            for value in values:
                with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                    self.banks["a.json"] = [{**unit(), field: value}]
                    self.compile()

    def test_field_and_semester_boundaries(self):
        for semester in (2, 3):
            with self.subTest(semester=semester), self.assertRaisesRegex(ValueError, "earlier module"):
                self.banks["a.json"] = [unit(semester=semester), unit("field-analysis", 2, "field-rates")]
                self.compile()
        self.banks["a.json"] = [unit()]
        self.manifest["programs"]["field-b"] = "b.json"
        self.banks["b.json"] = [unit("field-analysis", 3, "field-rates")]
        with self.assertRaisesRegex(ValueError, "earlier module"):
            self.compile()
        self.banks["b.json"] = [unit()]
        with self.assertRaisesRegex(ValueError, "duplicate module"):
            self.compile()

    def test_medical_practical_year(self):
        self.manifest["fields"][0]["id"] = "field-med"
        self.manifest["programs"] = {"field-med": "a.json"}
        self.banks["a.json"] = [unit("med-autumn", 11), unit("med-spring", 12, "med-autumn")]
        self.assertEqual([m["semester"] for m in self.compile()["degreeModules"]], [11, 12])
        self.banks["a.json"][1]["semester"] = 13
        with self.assertRaisesRegex(ValueError, "2 to 12"):
            self.compile()

    def test_atomic_cards_use_one_based_ids_and_shared_cues(self):
        self.banks["a.json"][0]["cards"][1] = ["Q?", "A", ["B", "C"]]
        self.assertEqual(["Q?", "A", ["B", "C"]], self.compile()["degreeModules"][0]["cards"][1])
        for bad in (None, "QA", ["Q?"], ["Q?", " "], ["Q?", "A", "B"], ["Q?", "A", ["B"]], ["Q?", "A", ["B", ""]],
                    ["Q? Why?", "A"], ["Q?", "A. B."], ["What " * 24 + "now?", "A"],
                    ["Q?", "word " * 19], [unit()["cards"][0][0].upper(), "B"]):
            with self.subTest(card=bad), self.assertRaisesRegex(ValueError, "module:field-rates:2"):
                self.banks["a.json"][0]["cards"][1] = bad
                self.compile()
        self.banks["rain.json"][0]["definitions"][0]["question"] = "What does a rain gauge measure?"
        self.banks["a.json"][0]["cards"][1] = ["What does a rain gauge measure?", "Rainfall depth."]
        with self.assertRaisesRegex(ValueError, "repeated recall question"):
            self.compile()

    def expanded(self):
        self.manifest["bachelor"] = {"field-a": "later.json"}
        units = [
            {"id": f"week-{n}", "title": f"Week {n}", "source": unit()["source"],
             "lesson": f"Week {n} had {n} mm of rainfall.", "task": f"What was the depth in week {n}?",
             "cards": [[f"Which number identifies week {n}?", str(n)],
                       [f"What depth was seen in week {n}?", f"{n} mm"]],
             "answers": [str(n)], "solution": f"The measured depth is {n} mm."}
            for n in range(1, 5)
        ]
        self.banks["later.json"] = {
            "field-rates": {"title": "Rainfall analysis", "outcome": "Compare rates.", "units": units}
        }
        return units

    def test_guided_example_requires_reasons_check_and_a_new_problem(self):
        guide = {
            "primer": "A gauge collects rain in a cylinder.",
            "insight": "A total cannot tell you whether it rained at a steady rate.",
            "prompt": "The gauge held 4 mm at dawn and 7 mm at noon. How much fell?",
            "steps": [["Read the two levels.", "They include the same overnight rain."],
                      ["Subtract 4 from 7 to get 3 mm.", "Subtracting removes the earlier water."]],
            "check": "Adding the new 3 mm to the old 4 mm gives the observed 7 mm.",
        }
        self.expanded()[0]["tutorial"] = guide
        actual = self.compile()["degreeModules"][0]["units"][0]["tutorial"]
        self.assertEqual(actual, guide)
        for key, value in [("prompt", "What was the depth in week 99?"), ("check", ""),
                           ("primer", "https://example.com"), ("insight", "Week 1 had 1 mm of rainfall."),
                           ("steps", guide["steps"][:1]), ("steps", [["Read.", "Read."], guide["steps"][1]]),
                           ("steps", [["Read.", ""], guide["steps"][1]])]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                self.expanded()[0]["tutorial"] = {**guide, key: value}
                self.compile()

    def test_repeated_operation_with_different_inputs_is_valid_within_a_trace(self):
        self.expanded()[0]["tutorial"] = {
            "insight": "A running total keeps all the rain seen so far.",
            "prompt": "How does the gauge change on two rainy days?",
            "steps": [["Add 4 mm.", "The empty gauge starts at zero."],
                      ["Add 5 mm.", "The earlier water stays in the gauge."]],
            "check": "Removing the second amount from 9 mm restores the first reading.",
        }
        self.compile()

    def test_expanded_lessons_keep_original_cases_and_remove_sources_at_every_depth(self):
        self.expanded()
        module = self.compile()["degreeModules"][0]
        self.assertEqual(module["id"], "field-rates")
        self.assertEqual(module["caseTitle"], unit()["title"])
        self.assertEqual(module["cards"], unit()["cards"])
        self.assertEqual(module["title"], "Rainfall analysis")
        public = compile_workspace(self.manifest, self.banks.__getitem__, learner=True)
        self.assertNotIn("https://", json.dumps(public))
        self.assertEqual(public["degreeModules"][0]["units"][0]["answers"], ["1"])

    def test_rejects_repeated_content_or_missing_answer_keys(self):
        for key, value in (("id", "week-2"), ("answers", []), ("answers", [" "]),
                           ("lesson", "https://example.com"), ("source", "bad"),
                           ("task", "What was the depth in week 2?"), ("cards", [])):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.expanded()[0][key] = value
                self.compile()
        self.expanded()
        del self.banks["later.json"]["field-rates"]
        with self.assertRaisesRegex(ValueError, "every module"):
            self.compile()

    def test_exam_targets_must_exist(self):
        self.expanded()
        self.manifest["programExams"] = ["exam.json"]
        self.banks["exam.json"] = {"field-rates": [
            {"title": "Check", "targets": ["missing"], "task": "Compute.", "checks": ["a", "b"]},
            {}, {},
        ]}
        with self.assertRaisesRegex(ValueError, "invalid or repeated exam"):
            self.compile()
