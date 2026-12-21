"""Regression cases for independent starts and the paths into first-year study."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from osblp.curriculum import compile_file
from osblp.entry_paths import check_entry_paths, check_starting_points


def lesson(key, *parents):
    return dict(id=key, moduleId="school-unit", skillIds=["skill-" + key],
                prerequisiteSkillIds=["skill-" + parent for parent in parents],
                definitions=[], sections=[], workedExamples=[])


class EntryPaths(unittest.TestCase):
    def setUp(self):
        unit = dict(id="first", lesson="A case.", task="Count.", cards=[], solution="Two.")
        degree = dict(unit, id="field-course", fieldId="field-science",
                      units=[unit], requires=["school"])
        self.catalog = dict(
            modules=[dict(id="school-unit", courseId="school")],
            courses=[dict(id="school")],
            # File order is deliberately different from prerequisite order.
            lessons=[lesson("ratio", "division"), lesson("count"), lesson("division", "count")],
            degreeModules=[degree], assessments=[],
        )
        self.policy = {
            "roots": {"count": "Count dots by reading their names."},
            "requires": {"ratio": ["count", "division"], "field-course:first": ["ratio"]},
        }

    def test_strict_ancestors_cross_skills_courses_and_first_degree_units(self):
        report = check_entry_paths(self.catalog, self.policy)
        self.assertEqual(report, dict(roots=1, targets=2, checks=3, fields=1))

    def test_a_new_independent_lesson_fails_even_outside_named_targets(self):
        self.catalog["lessons"].append(lesson("new-root"))
        with self.assertRaisesRegex(ValueError, "Unexpected.*new-root"):
            check_entry_paths(self.catalog, self.policy)

    def test_a_disconnected_review_card_cannot_be_a_shortcut(self):
        self.catalog["flashcards"] = [
            dict(id="shortcut", prerequisites=[], front="Recall.", back="Answer.")
        ]
        with self.assertRaisesRegex(ValueError, "Unexpected.*card:shortcut"):
            check_entry_paths(self.catalog, self.policy)

    def test_degree_prerequisite_disappears_even_if_the_field_still_exists(self):
        self.catalog["degreeModules"][0]["requires"] = []
        with self.assertRaisesRegex(ValueError, "Unexpected.*field-course:first"):
            check_entry_paths(self.catalog, self.policy)

    def test_connected_target_cannot_skip_a_specific_prerequisite(self):
        # Both routes still reach count. The lesson now omits division.
        self.catalog["lessons"][0] = lesson("ratio", "count")
        with self.assertRaisesRegex(ValueError, "ratio.*missing.*division"):
            check_entry_paths(self.catalog, self.policy)

    def test_strict_means_no_self_credit_or_later_lesson(self):
        for later in ["division", "ratio", "field-course:first"]:
            with self.subTest(later=later), self.assertRaisesRegex(ValueError, "division.*missing"):
                self.policy["requires"]["division"] = [later]
                check_entry_paths(self.catalog, self.policy)

    def test_root_permissions_expire_and_require_explanations(self):
        for key, reason in [("count", " "), ("division", "Already taught."), ("absent", "Old course.")]:
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key):
                self.policy["roots"] = {"count": "Start with dots.", key: reason}
                check_entry_paths(self.catalog, self.policy)

    def test_unknown_nodes_and_empty_or_repeated_requirements_are_invalid(self):
        for target, dependencies in [("typo", ["division"]), ("ratio", ["typo"]),
                                     ("ratio", []), ("ratio", "count"), ("ratio", ["count", "count"])]:
            with self.subTest(target=target, dependencies=dependencies), self.assertRaises(ValueError):
                self.policy["requires"] = {target: dependencies, "field-course:first": ["ratio"]}
                check_entry_paths(self.catalog, self.policy)

    def test_no_unchecked_field_or_catch_all_setting(self):
        del self.policy["requires"]["field-course:first"]
        with self.assertRaisesRegex(ValueError, "field-science"):
            check_entry_paths(self.catalog, self.policy)
        self.policy["allowOtherRoots"] = True
        with self.assertRaisesRegex(ValueError, "policy"):
            check_entry_paths(self.catalog, self.policy)

    def test_a_repeated_json_target_cannot_silently_replace_a_stronger_rule(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "starting-points.json"
            path.write_text('{"requires": {"ratio": ["division"], "ratio": ["count"]}}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate.*ratio"):
                check_starting_points(self.catalog, path.parent)

    def test_public_contract_includes_all_fields_and_school_science_paths(self):
        content = Path(__file__).resolve().parents[1] / "content"
        catalog = compile_file(content / "workspace.json", learner=True)
        policy = json.loads((content / "starting-points.json").read_text(encoding="utf-8"))
        report = check_entry_paths(catalog, policy)
        manifest = json.loads((content / "workspace.json").read_text(encoding="utf-8"))
        self.assertEqual(report["fields"], len(manifest["programs"]))
        school = {module["id"] for module in catalog["modules"] if module["courseId"].startswith("school-")}
        tested = {row["id"] for row in catalog["lessons"] if row["moduleId"] in school}
        self.assertGreaterEqual(len(tested.intersection(policy["requires"])), 20)

        # A calculus route used to reach coordinates without ever teaching a grid.
        coordinates = next(row for row in catalog["lessons"] if row["id"] == "school-coordinates")
        signs = next(row for row in catalog["lessons"] if row["id"] == "school-signs")
        coordinates["prerequisiteSkillIds"] = signs["skillIds"]
        with self.assertRaisesRegex(ValueError, "school-coordinates.*missing.*shape-grid"):
            check_entry_paths(catalog, policy)


if __name__ == "__main__":
    unittest.main()
