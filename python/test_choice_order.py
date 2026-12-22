"""A new lesson or course must not rotate answer options in unrelated checks."""
from copy import deepcopy
import json
import unittest

from osblp.curriculum import compile_workspace


def lesson(key):
    def item(index):
        return {
            "prompt": f"Which value matches {key} reading {index}?",
            "choices": [f"{index}", f"{index + 1}", f"{index + 2}"],
            "explanation": f"The reading gives exactly {index}.",
        }

    return {
        "id": key, "title": f"Read {key}", "objective": "Read a scale.",
        "prerequisites": [], "introduction": "Count the marks on the scale.",
        "source": {"label": "Scale", "url": "https://example.org/scale"},
        "definitions": [], "explanation": ["Each mark represents one unit."],
        "example": {"prompt": f"Read {key} at zero.", "steps": ["Find zero.", "Read its value."]},
        "practice": [item(1), item(2), item(3)], "review": item(4), "diagnostic": item(5),
    }


def course(key):
    return {
        "id": key, "title": f"Study {key}", "description": "Check the measurements.",
        "modules": [{"id": f"{key}-steps", "title": "First steps", "file": f"{key}.json"}],
    }


class ChoiceOrderTest(unittest.TestCase):
    def setUp(self):
        self.manifest = {
            "schemaVersion": 1, "metadata": {"defaultLocale": "en"},
            "track": {"id": "test", "title": "Measurements", "tags": []},
            "courses": [course("length")],
        }
        self.banks = {"length.json": [lesson("ruler"), lesson("metre")]}

    def compile(self, **fields):
        return compile_workspace({**self.manifest, **fields}, self.banks.__getitem__, learner=True)

    def options(self):
        return {q["id"]: q["options"] for a in self.compile()["assessments"] for q in a["items"]}

    def test_inserting_a_new_lesson_and_an_unrelated_course(self):
        original = self.options()
        self.assertEqual(len(original), 10)
        self.banks["length.json"].insert(0, lesson("tape"))
        after = self.options()
        self.assertEqual(original, {key: after[key] for key in original})
        self.banks["time.json"] = [lesson("timer")]
        self.manifest["courses"].insert(0, course("time"))
        expanded = self.options()
        self.assertEqual(after, {key: expanded[key] for key in after})

    def test_existing_rotations_remain_exact_and_private(self):
        self.banks["old.json"] = {"ruler": 2, "metre": 0}
        original = deepcopy(self.banks)
        doc = self.compile(legacyChoiceOffsets="old.json")
        self.assertEqual(self.banks, original)
        self.assertNotIn("legacyChoiceOffsets", json.dumps(doc))
        self.assertNotIn("old.json", json.dumps(doc))
        actual = {q["id"]: q for a in doc["assessments"] for q in a["items"]}
        for key, offset in self.banks["old.json"].items():
            for kind, step in (("check", 0), ("practice-2", 1), ("practice-3", 2),
                               ("review", 1), ("diagnostic", 2)):
                question = actual[f"{key}-{kind}-item"]
                index = question["options"].index(question["correctAnswer"])
                self.assertEqual(index, (-offset - step) % 3)

    def test_reject_bad_compatibility_banks(self):
        for config in ([], {"other": 1}, {"ruler": -1}, {"ruler": 3},
                       {"ruler": True}, {"ruler": "1"}, {"ruler": 1.0}):
            self.banks["old.json"] = config
            with self.subTest(config=config), self.assertRaisesRegex(ValueError, "legacyChoiceOffsets"):
                self.compile(legacyChoiceOffsets="old.json")
