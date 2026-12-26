"""Small counterexamples to shortcuts in the first two lessons on number types."""
import json
from pathlib import Path
import unittest


class ValueTypes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        bank = Path(__file__).resolve().parents[1] / "content/steps/computer-science.json"
        topic = json.loads(bank.read_text(encoding="utf-8"))["value-types"]
        cls.lessons = {row["id"]: row for row in topic["steps"]}

    def test_only_one_point_is_between_neighboring_ticks(self):
        item = self.lessons["whole-or-with-part"]["screens"][1]
        # Both 4 and 4.5 are between the whole numbers 3 and 5.
        self.assertIn("neighboring", item["ask"])
        points = item["figure"]["points"]
        self.assertEqual([name for value, name in points if value % 1 == 0.5], [item["tap"]])

    def test_reversing_the_type_rule_changes_the_count(self):
        item = self.lessons["type-int"]["screens"][3]
        self.assertEqual(item["figure"]["lines"], ["candles = 30 + 6", "ribbon = 2.5", "pins = 1000", "boxes = 7 - 2"])
        values = [30 + 6, 2.5, 1000, 5]
        self.assertIn(str(sum(type(v) is int for v in values)), item["answers"])
        self.assertNotIn(str(sum(type(v) is float for v in values)), item["answers"])

    def test_guest_count_is_written_explicitly(self):
        check = self.lessons["type-int"]["reviews"][2]
        # The same number of guests could have been stored as 6.0.
        self.assertIn("`guests = 6`", check["task"])
        self.assertIn("`cake = 1.4`", check["task"])
        self.assertEqual(check["answers"], ["guests"])
