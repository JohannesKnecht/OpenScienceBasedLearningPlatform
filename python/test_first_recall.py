"""Small public-bank regressions that should run before building the app."""
from pathlib import Path
import unittest
import json

from osblp.course_quality import fact_flags

CONTENT = Path(__file__).resolve().parents[1] / 'content'


class FirstRecall(unittest.TestCase):
    def setUp(self):
        self.row = {"id": "limits", "definitions": [{"question": "What is a limit?"}]}
        self.fact = {"id": "fact-limits", "kind": "theorem", "prerequisites": ["limits"],
                     "front": "How many distinct finite limits can a sequence have?"}

    def flags(self, *cards):
        return list(fact_flags([self.row], cards))

    def test_suffixed_card_cannot_replace_the_first_fact(self):
        other = dict(self.fact, id="fact-limits-1", front="What does convergence imply about boundedness?")
        self.assertIn("fact-limits", self.flags(other)[0]["card"])
        self.assertEqual(self.flags(self.fact, other), [])

    def test_each_fact_belongs_to_its_own_lesson_and_is_not_a_definition_copy(self):
        for invalid in [{"kind": "definition"}, {"prerequisites": ["limits", "sequences"]},
                        {"front": "What is a limit?"}]:
            with self.subTest(invalid=invalid):
                self.assertTrue(self.flags({**self.fact, **invalid}))

    def test_every_additional_fact_needs_a_direct_question(self):
        invalid = dict(self.fact, id="fact-limits-2", front="State the theorem?")
        self.assertEqual(self.flags(self.fact, invalid)[0]["card"], "fact-limits-2")
        self.assertEqual(self.flags(self.fact, dict(invalid, front="When can the limit be zero?")), [])


class MechanicsReasoning(unittest.TestCase):
    def test_straight_path_alone_does_not_imply_zero_acceleration(self):
        # Both paths lie on x + y = 3. Only the first travels at constant speed.
        def second_difference(position):
            return tuple(b - 2*a + c for a, b, c in zip(position(1), position(0), position(2)))

        self.assertEqual(second_difference(lambda t: (1+t, 2-t)), (0, 0))
        self.assertEqual(second_difference(lambda t: (1+t*t, 2-t*t)), (2, -2))
        tasks = json.loads((CONTENT / "exams/math.json").read_text())["math-gradient"]
        example = next(task for task in tasks if "r(t)=(1+t,2-t)" in task["task"])
        proof = " ".join(example["checks"])
        self.assertNotIn("A straight trajectory has zero acceleration", proof)
        self.assertIn("constant velocity", proof)
        # Exact difference from the tangent prediction is quadratic.
        for t in (0, 0.5, 1, 2):
            x, y = 1+t, 2-t
            self.assertEqual(20+x*x+2*x*y-y*y, 21+8*t-2*t*t)
