"""Public recall prompts and independent answer checks for mistake-prone tasks."""
import json
from pathlib import Path
import re
import unittest

from osblp.cards import validate_prompt

CONTENT = Path(__file__).resolve().parents[1] / "content"


class PublicRetrievalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tasks = json.loads((CONTENT / "application.json").read_text(encoding="utf-8"))

    def test_authored_cards_use_direct_recall_prompts(self):
        bank = json.loads((CONTENT / "flashcards.json").read_text(encoding="utf-8"))
        for card in bank["cards"]:
            with self.subTest(card=card["id"]):
                validate_prompt(
                    card["kind"], card["front"],
                    source_language=card.get("sourceLanguage"),
                    target_language=card.get("targetLanguage"),
                )

    def test_every_lesson_has_a_distinct_fact_to_retrieve_after_mastery(self):
        bank = json.loads((CONTENT / "flashcards.json").read_text(encoding="utf-8"))
        cards = {card["id"]: card for card in bank["cards"]}
        manifest = json.loads((CONTENT / "workspace.json").read_text(encoding="utf-8"))
        for course in manifest["courses"]:
            for module in course["modules"]:
                rows = json.loads((CONTENT / module["file"]).read_text(encoding="utf-8"))
                for lesson in rows:
                    uid = lesson["id"]
                    with self.subTest(lesson=uid):
                        fact = cards[f"fact-{uid}"]
                        self.assertEqual(fact["prerequisites"], [uid])
                        self.assertEqual(fact["kind"], "theorem")
                        self.assertNotIn(fact["front"], {d["question"] for d in lesson["definitions"]})

    def test_written_answer_keys_fit_a_single_line(self):
        for skill, task in self.tasks.items():
            with self.subTest(skill=skill):
                for answer in task["acceptedAnswers"]:
                    self.assertEqual(answer, answer.strip())
                    self.assertEqual(len(answer.splitlines()), 1)

    def test_study_log_counts_zero_and_preserves_blank_records(self):
        task = self.tasks["capstone-python"]
        lines = task["prompt"].splitlines()[1:]
        self.assertIn("0", lines)
        self.assertIn("", lines)
        valid = 0
        for line in lines:
            try:
                valid += int(line) >= 0
            except ValueError:
                continue
        self.assertEqual(task["acceptedAnswers"], [str(valid)])

    def inputs(self, skill, units):
        # Read the numbers from the actual learner prompt, never execute a snippet.
        prompt = self.tasks[skill]["prompt"].replace("−", "-")
        values = list(re.finditer(r"-?\d+(?:\.\d+)?", prompt))
        self.assertEqual(len(values), len(units), msg=skill)
        for token, unit in zip(values, units):
            self.assertRegex(prompt[token.end():].lstrip(), "^" + re.escape(unit), msg=skill)
        return [float(token.group()) for token in values]

    def check_result(self, skill, result):
        for answer in self.tasks[skill]["acceptedAnswers"]:
            self.assertAlmostEqual(float(answer), result, msg=skill)

    def test_signed_field_and_flux_use_si_units(self):
        charge_uc, force_mn = self.inputs("em-field", ("µC", "mN"))
        self.check_result("em-field", (force_mn * 1e-3) / (charge_uc * 1e-6))

        turns, start_mwb, end_mwb, duration_ms = self.inputs("em-flux", ("-turn", "mWb", "mWb", "ms"))
        self.check_result("em-flux", -turns * (end_mwb - start_mwb) * 1e-3 / (duration_ms * 1e-3))

        inductance_mh, start_a, end_a, duration_ms = self.inputs("em-coil", ("mH", "A", "A", "ms"))
        self.check_result("em-coil", inductance_mh * 1e-3 * (end_a - start_a) / (duration_ms * 1e-3))

    def test_time_constants_in_milliseconds(self):
        _, upper_kohm, lower_kohm, capacitance_uf = self.inputs("ee-rc", ("V", "kΩ", "kΩ", "µF"))
        seen_ohm = 1000 / (1 / upper_kohm + 1 / lower_kohm)
        self.check_result("ee-rc", 1000 * seen_ohm * capacitance_uf * 1e-6)

        inductance_mh, first_ohm, second_ohm = self.inputs("ee-rl", ("mH", "Ω", "Ω"))
        self.check_result("ee-rl", inductance_mh / (first_ohm + second_ohm))

        _, limit_s, nominal_s, tolerance_percent = self.inputs("ee-design", ("s", "s", "s", "%"))
        worst_s = nominal_s * (1 + tolerance_percent / 100)
        self.check_result("ee-design", 1000 * (worst_s - limit_s))
