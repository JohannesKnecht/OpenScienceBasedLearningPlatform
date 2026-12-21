"""Recompute the nine recurrent-model applications from the learner's inputs."""
from fractions import Fraction
import json
from math import hypot, prod, tanh
from pathlib import Path
import re
from statistics import mean
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"


def values(text):
    """Read given quantities, keeping time indices out of the computation."""
    text = re.sub(r"_(?:\{[^}]+\}|\d+)", "", text)
    return [Fraction(v) for v in re.findall(r"-?\d+(?:\.\d+)?", text)]


def recurrent(a, b, state, inputs):
    for reading in inputs:
        state = a * state + b * reading
    return state


def difference(function, at):
    delta = Fraction(1, 100000)
    return (function(at + delta) - function(at - delta)) / (2 * delta)


class RecurrentModels(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lessons = {row["id"]: row for row in json.loads(
            (CONTENT / "intro" / "rnn.json").read_text())}
        cls.bank = json.loads((CONTENT / "application.json").read_text())

    def prompt(self, name):
        return self.bank["ml-" + name]["prompt"]

    def check_answer(self, name, actual):
        answers = self.bank["ml-" + name]["acceptedAnswers"]
        self.assertTrue(answers)
        for answer in answers:
            self.assertAlmostEqual(float(actual), float(Fraction(answer.replace("−", "-"))),
                                   places=8, msg=f"{name}: {answer}")

    def test_state_and_unrolling(self):
        a, b, start, *inputs = values(self.prompt("state"))
        self.assertEqual(len(inputs), 2)
        self.check_answer("state", recurrent(a, b, start, inputs))
        prompt = self.prompt("unroll")
        a, b = values(prompt)
        source, end = [int(t) for t in re.findall(r"[xh]_(\d+)", prompt)]
        # Excite a single input to read its coefficient in the linear response.
        impulse = [int(t == source) for t in range(1, end + 1)]
        self.check_answer("unroll", recurrent(a, b, 0, impulse))

    def test_sequence_weights(self):
        prompt = self.prompt("sequence-loss").replace("two", "2").replace("three", "3")
        n, first, m, second = values(prompt)
        self.check_answer("sequence-loss", mean([first] * int(n) + [second] * int(m)))

    def test_shared_weight_by_forward_perturbation(self):
        a, h0, h1, d1, d2 = values(self.prompt("bptt"))
        x1 = h1 - a * h0

        def loss(weight):
            # Linear losses realize the supplied direct slopes. The additive
            # second input has no effect on the derivative, so set it to zero.
            first = recurrent(weight, 1, h0, [x1])
            second = recurrent(weight, 1, first, [0])
            return d1 * first + d2 * second

        self.check_answer("bptt", difference(loss, a))

        # Independently check the worked nonlinear loss by varying the same
        # weight in both boxes, with no explicit backward implementation.
        example = self.lessons["ml-bptt"]["example"]
        start, weight, x1, x2, offset, power = values(example["prompt"])
        def objective(w):
            output = recurrent(w, 1, start, [x1, x2])
            return (output + offset) ** int(power)
        expected, = values(example["trace"][-1]["result"])
        self.assertAlmostEqual(float(difference(objective, weight)), float(expected), places=7)

    def test_gradient_path_and_norm_cap(self):
        end, *slopes = values(self.prompt("gradient-flow"))
        self.assertEqual(len(slopes), 3)
        self.check_answer("gradient-flow", end * prod(slopes))
        x, y, cap = values(self.prompt("clipping"))
        length = hypot(x, y)
        factor = cap / length if length > cap else 1
        self.check_answer("clipping", y * factor)

    def test_memory_and_visible_output(self):
        prompt = self.prompt("lstm").replace("half", "0.5")
        initial, keep, write, next_keep = values(prompt)
        self.assertIn("add no write", prompt)
        self.check_answer("lstm", (initial * keep + write) * next_keep)

        example = self.lessons["ml-lstm"]["example"]
        previous, forget, write_gate, candidate, read_gate, *_ = values(example["prompt"])
        cell = forget * previous + write_gate * candidate
        kept, stored, visible = (values(step["result"])[0] for step in example["trace"])
        self.assertEqual(kept, previous * forget)
        self.assertEqual(stored, cell)
        self.assertAlmostEqual(read_gate * tanh(cell), float(visible), places=2)

    def test_mask_and_persistence(self):
        losses, flags = [values(row) for row in re.findall(r"\(([^)]+)\)", self.prompt("masking"))]
        real = [loss for loss, flag in zip(losses, flags, strict=True) if flag]
        self.check_answer("masking", mean(real))
        series = values(self.prompt("sequence-evaluation"))
        self.assertEqual(len(series), 3)
        errors = [(current - last) ** 2 for last, current in zip(series, series[1:])]
        self.check_answer("sequence-evaluation", mean(errors))
