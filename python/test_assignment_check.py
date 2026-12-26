"""Wrong mental models must lead to different answers in the assignment check."""
import json
from pathlib import Path
import unittest


class AssignmentCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        bank = Path(__file__).resolve().parents[1] / "content/steps/computer-science.json"
        cls.topic = json.loads(bank.read_text(encoding="utf-8"))["assignment"]

    def test_changing_original_leaves_the_starting_number_in_tickets(self):
        item = self.topic["screens"][4]
        self.assertEqual(item["figure"]["lines"], ["tickets = 9", "original = tickets", "original = original + 6"])
        self.assertEqual(item["tap"], "3")
        # A learner who thinks both names change would lose the 9 everywhere.
        self.assertIn("`tickets` still holds 9", item["why"])
        self.assertIn("tickets = tickets + 6", item["why"])

    def test_subtraction_has_to_read_the_right_name(self):
        item = self.topic["screens"][5]
        self.assertEqual(item["figure"]["lines"], [
            "tickets = 20", "original = tickets", "tickets = 15", "tickets = original - 8",
            "print(tickets + original)",
        ])
        self.assertEqual(item["answers"], [str((20 - 8) + 20)])
        self.assertNotIn(str((15 - 8) + 20), item["answers"])

    def test_review_distinguishes_a_copy_from_following_the_other_name(self):
        item = self.topic["reviews"][0]
        self.assertEqual(item["task"].split("```")[1].strip().splitlines(), [
            "sold = 3", "start = sold", "sold = sold + 4", "start = sold", "sold = 12",
            "print(sold - start)",
        ])
        copied = 3 + 4
        self.assertEqual(item["answers"], [str(12 - copied)])
        # Tracking every later change, updating the wrong name or missing the second copy.
        for wrong in (12 - 12, copied - 12, 12 - 3):
            self.assertNotIn(str(wrong), item["answers"])
