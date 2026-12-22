"""Small regressions for the size and evidence of a published course."""
import unittest
from copy import deepcopy
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from contextlib import redirect_stdout

from osblp import course_inventory as inv


def record(n, cid="physics", gaps=None):
    ids = [f"skill-{i}" for i in range(n)]
    issues = [{"node": f"{cid}:skill-{k}", "category": "structure", "rule": rule}
              for k, rule in (gaps or [])]
    return {"id": cid, "title": cid.title(), "field": "field-science",
            "lessons": n, "lessonIds": ids, "inspect": issues,
            "withAllComponents": [x for x in ids if not any(i["node"] == cid + ":" + x for i in issues)]}


def catalogue(*records):
    return {"format": "course-audit-1", "courses": list(records)}


def state(*records):
    return inv.snapshot(catalogue(*records))


class PublishedScope(unittest.TestCase):
    def test_exact_floor_and_separate_measure_of_taught_lessons(self):
        rows = [record(7), record(10, "fluids", [(1, "review"), (1, "transfer")]), record(21, "optics")]
        info = inv.summary(rows)
        self.assertEqual((info["underFloor"], info["lessonsToFloor"]), (1, 3))
        self.assertEqual(info["belowEvidenceFloor"], 2)
        self.assertEqual(info["medianLessons"], 10)
        self.assertEqual(info["sizeBands"], [1, 2, 0, 0, 0, 0, 0])

    def test_excess_elsewhere_cannot_cover_a_new_short_course(self):
        earlier = state(record(24))
        current = state(record(170), record(9, "thin"))
        self.assertEqual(inv.regressions(earlier, current), ["thin needs 1 more lesson to reach 10"])
        self.assertEqual(inv.regressions(earlier, state(record(24), record(10, "new"))), [])

    def test_measure_improvements_against_previous_not_the_first_commit(self):
        opening = state(record(4, gaps=[(0, "review")]))
        improved = state(record(7))
        self.assertFalse(inv.regressions(opening, improved))
        self.assertIn("lost skill-6", " ".join(inv.regressions(improved, opening)))
        self.assertIn("review", " ".join(inv.regressions(improved, opening)))

    def test_local_repair_does_not_cancel_a_different_gap(self):
        previous = state(record(11, gaps=[(1, "example")]))
        for check in inv.COMPONENTS:
            with self.subTest(check=check):
                change = state(record(12, gaps=[(11, check)]))
                self.assertEqual(inv.regressions(previous, change), [f"physics/skill-11 lacks {check}"])

    def test_removed_course_and_replaced_lesson_surface_even_when_counts_match(self):
        previous = state(record(10), record(12, "gas"))
        after = record(10)
        after["lessonIds"][0] = after["withAllComponents"][0] = "different"
        self.assertEqual(inv.regressions(previous, state(after)),
                         ["gas removed", "physics lost skill-0"])

    def test_shared_lessons_and_local_units_use_separate_namespaces(self):
        row = record(5, "school", [(3, "example")])
        row["inspect"][0]["node"] = "skill-3"
        row["field"] = "shared courses"
        baseline = state(row)
        self.assertFalse(inv.regressions(baseline, baseline))
        self.assertEqual(inv.regressions(state(record(5, "school")), baseline), ["school/skill-3 lacks example"])

    def test_fabricated_totals_and_unknown_lessons_are_rejected(self):
        for key, value in (("id", ""), ("lessons", 175), ("lessonIds", ["skill-1"] * 4),
                           ("withAllComponents", []), ("withAllComponents", ["outside"])):
            with self.subTest(key=key):
                row = record(4)
                row[key] = value
                with self.assertRaises(ValueError):
                    state(row)
        with self.assertRaises(ValueError):
            state(record(4), record(5))
        with self.assertRaises(ValueError):
            state(record(4, gaps=[(5, "review")]))

    def test_sizes_are_private_descriptive_statistics_only(self):
        sample = {"minimum": 1, "maximum": 100, "sample": 21, "mean": 30, "quartiles": [10, 20, 40]}
        data = catalogue(record(5), record(20, "light"), record(90, "sound"))
        frozen = deepcopy(data)
        report = inv.compare_sizes(data, sample)
        self.assertEqual([report[k] for k in ("below", "within", "above")], [1, 1, 1])
        self.assertEqual(report["ours"]["medianLessons"], 20)
        self.assertEqual(data, frozen)
        for extra in ({"titles": ["X"]}, {"sample": True}, {"quartiles": [30, 20, 10]},
                      {"mean": float("nan")}, {"minimum": -2}, {"quartiles": ["10", "20", "40"]}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                inv.compare_sizes(data, sample | extra)

    def test_cli_writes_only_after_fully_passing_and_does_not_move_the_baseline_silently(self):
        import json
        with TemporaryDirectory() as work, redirect_stdout(StringIO()):
            path = Path(work) / "audit.json"
            base = Path(work) / "evidence.json"
            path.write_text(json.dumps(catalogue(record(10))))
            inv.main([str(path), str(base), "--advance"])
            saved = base.read_bytes()
            path.write_text(json.dumps(catalogue(record(8))))
            with self.assertRaises(SystemExit):
                inv.main([str(path), str(base), "--advance"])
            self.assertEqual(base.read_bytes(), saved)
            path.write_text(json.dumps(catalogue(record(11))))
            with self.assertRaises(SystemExit):
                inv.main([str(path), str(base)])
            inv.main([str(path), str(base), "--advance"])
            inv.main([str(path), str(base)])
            self.assertNotEqual(base.read_bytes(), saved)
            base.write_bytes(saved)
            with self.assertRaises(SystemExit):
                inv.main([str(path), str(base), "--previous", str(base)])
