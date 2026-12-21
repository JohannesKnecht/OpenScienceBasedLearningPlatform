import contextlib
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from osblp import review_packets


def module(key, field, count):
    units = [
        dict(id=f"u{i}", lesson="hidden lesson", task=f"{key} practice {i}",
             answers=["author-key"], solution="hidden solution",
             review=dict(task=f"{key} review {i}", answers=["author-key"], solution="hidden review"))
        for i in range(count)
    ]
    return dict(id=key, fieldId=field, units=units)


class ParallelReview(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name) / "packets"
        self.catalog = dict(degreeModules=[
            module("rain", "weather", 8), module("wind", "weather", 2),
            module("algebra", "math", 1), dict(id="empty", fieldId="other"),
        ])

    def cli(self, *args):
        output = StringIO()
        with patch.object(review_packets, "compile_file", return_value=self.catalog) as compile_file:
            with contextlib.redirect_stdout(output):
                review_packets.main(["workspace.json", *args, str(self.out)])
            compile_file.assert_called_once_with(Path("workspace.json"), learner=True)
        return json.loads(output.getvalue())

    def fails(self, message, *args):
        err = StringIO()
        with contextlib.redirect_stderr(err), self.assertRaises(SystemExit) as raised:
            self.cli(*args)
        self.assertNotEqual(raised.exception.code, 0)
        self.assertIn(message, err.getvalue())

    def complete(self):
        for path in self.out.glob("*.json"):
            part = json.loads(path.read_text())
            for item in part["items"]:
                item.update(answer="author-key", reason="Independent reasoning", ambiguous=False)
            path.write_text(json.dumps(part))

    def test_field_and_repeated_courses_share_the_same_blind_format(self):
        report = self.cli("--field", "weather", "--out")
        self.assertEqual(report, {"rain": {"items": 16, "packets": 2},
                                  "wind": {"items": 4, "packets": 1}})
        files = sorted(self.out.glob("*.json"))
        self.assertEqual([p.name for p in files], ["rain-001.json", "rain-002.json", "wind-001.json"])
        for path in files:
            text = path.read_text()
            self.assertNotIn("hidden", text)
            self.assertNotIn("author-key", text)
            packet = json.loads(text)
            self.assertLessEqual(len(packet["items"]), 15)
            for item in packet["items"]:
                self.assertEqual(item, dict(id=item["id"], prompt=item["prompt"],
                                            answer="", reason="", ambiguous=None))
        self.complete()
        result = self.cli("--course", "wind", "--course", "rain", "--verify")
        self.assertEqual(result["rain"], {"agreedItems": 16, "subjectReview": "separate"})
        self.assertEqual(result["wind"]["agreedItems"], 4)
        self.fails("unexpected course", "--course", "rain", "--verify")

    def test_recombination_checks_all_parts_and_full_revision(self):
        report = self.cli("--course", "wind", "--size", "3", "--out")
        self.assertEqual(report["wind"]["packets"], 2)
        self.fails("incomplete", "--course", "wind", "--verify")
        self.complete()
        first, last = sorted(self.out.glob("*.json"))
        part = json.loads(last.read_text())
        last.unlink()
        self.fails("Missing items", "--course", "wind", "--verify")
        item = part["items"][0]
        for change, message in [
                (dict(revision="old"), "stale"),
                (dict(items=[dict(item, answer="incorrect")]), "disagrees"),
                (dict(items=[dict(item, prompt="changed")]), "changed"),
                (dict(items=[dict(item, id="unknown")]), "unknown"),
                (dict(items=[]), "nonempty"),
                (dict(items=[*part["items"], *json.loads(first.read_text())["items"]]), "Duplicate")]:
            with self.subTest(message=message):
                last.write_text(json.dumps({**part, **change}))
                self.fails(message, "--course", "wind", "--verify")
        last.write_text(json.dumps(part))
        self.catalog["degreeModules"][1]["units"][0]["solution"] = "revised"
        self.fails("stale", "--course", "wind", "--verify")

    def test_reject_invalid_requests_before_writing_and_never_overwrite(self):
        self.fails("Unknown", "--course", "rain", "--course", "missing", "--out")
        self.fails("No degree courses", "--field", "missing", "--out")
        self.fails("no typed exercises", "--course", "empty", "--out")
        self.fails("only once", "--course", "rain", "--course", "rain", "--out")
        self.fails("positive", "--course", "wind", "--size", "0", "--out")
        self.assertFalse(self.out.exists())
        self.cli("--course", "wind", "--out")
        self.complete()
        self.fails("File exists", "--course", "wind", "--out")
        self.assertEqual(self.cli("--course", "wind", "--verify")["wind"]["agreedItems"], 4)
