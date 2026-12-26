"""Curriculum contracts for the public Python and software-development graph."""
import json
from pathlib import Path
import unittest

from osblp.curriculum import compile_file
from osblp.graph import prerequisite_closure, redundant_prerequisites

ROOT = Path(__file__).resolve().parents[1]


def keys(value):
    """Every name of a field in this document. In a list of words the names are words."""
    if isinstance(value, dict):
        yield from value
        value = [part for key, part in value.items() if key not in ("teaches", "words")]
    if isinstance(value, list):
        for part in value:
            yield from keys(part)


class PublicCourseGraph(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workspace = compile_file(ROOT / "content" / "workspace.json")
        cls.graph = {s["id"]: s["prerequisiteSkillIds"] for s in cls.workspace["skills"]}
        cls.ancestors = prerequisite_closure(cls.graph)

    def test_browser_document_has_all_teaching_items_without_authoring_references(self):
        manifest = ROOT / "content" / "workspace.json"
        document = compile_file(manifest, learner=True)
        for key in ("lessons", "degreeModules", "assessments"):
            self.assertEqual([row["id"] for row in document[key]],
                             [row["id"] for row in self.workspace[key]])
        bank = json.loads((manifest.parent / json.loads(manifest.read_text())["flashcards"]).read_text())
        self.assertEqual(document["flashcards"], [
            {key: value for key, value in card.items() if key != "source"} for card in bank["cards"]
        ])
        self.assertFalse({"source", "project"} & set(keys(document)))
        self.assertNotRegex(json.dumps(document), r'https?://')
        self.assertIn("source", self.workspace["lessons"][0]["metadata"])

    def test_examples_need_prior_skills_not_just_topical_neighbors(self):
        self.assertIn("value-types", self.ancestors["input-conversion"])
        self.assertLessEqual({"list-slices", "list-updates"}, self.ancestors["list-aliases"])
        self.assertLessEqual({"dictionaries", "conditionals"}, self.ancestors["key-membership"])
        self.assertEqual(redundant_prerequisites(self.graph, ancestors=self.ancestors), {})

    def test_capstone_follows_real_file_accounting_and_design_skills(self):
        self.assertLessEqual(
            {"file-lines", "exceptions", "decompose-functions", "looping-collections", "dictionaries"},
            self.ancestors["capstone-python"],
        )
        self.assertIn("text-files", self.ancestors["capstone-python"])
        self.assertIn("return-values", self.ancestors["capstone-python"])

    def test_software_course_reuses_python_prerequisites(self):
        self.assertIn("functions", self.ancestors["unit-tests"])
        self.assertIn("conditionals", self.ancestors["boundary-cases"])
        self.assertIn("reproduce-bug", self.ancestors["regression-tests"])
        self.assertIn("unit-tests", self.ancestors["regression-tests"])

    def test_every_public_skill_has_a_distinct_written_application(self):
        checks = [a for a in self.workspace['assessments'] if a['type'] == 'review']
        self.assertEqual(len(checks), len(self.graph))
        for check in checks:
            item = check['application']
            self.assertEqual(item['skillId'], check['skillIds'][0])
            self.assertEqual(item['type'], 'text')
            self.assertNotEqual(item['prompt'], check['items'][0]['prompt'])
