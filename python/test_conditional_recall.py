"""Questions can state context before asking for a single theorem."""
import unittest
from osblp.cards import validate_prompt


class ConditionalRecall(unittest.TestCase):
    def test_self_contained_theorem_has_an_explicit_condition(self):
        for question in (
            "For a square matrix A, when is zero an eigenvalue?",
            "If a relation is transitive, what does it imply for three linked elements?",
            "When is an inverse unique?",
            "Why does each element have a unique inverse in a group?",
            "In one dimension, what does a negative velocity tell you?",
        ):
            with self.subTest(question=question):
                validate_prompt("theorem", question)

    def test_a_preamble_does_not_make_an_exercise_a_fact(self):
        for question in (
            "For three matrices, compute the product?",
            "If A is square, what would you calculate first?",
            "For the picture shown below, what is the answer?",
            "When is a vector a basis? What is a basis?",
            "In the given context?",
            "If A is invertible, write an example?",
        ):
            with self.subTest(question=question), self.assertRaises(ValueError):
                validate_prompt("theorem", question)
