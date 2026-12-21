"""Recompute the machine learning transfer problems from their public inputs."""
from fractions import Fraction
from itertools import product
import json
from pathlib import Path
import re
from statistics import variance
import unittest


BANK = Path(__file__).resolve().parents[1] / "content/challenges.json"


def pairs(text):
    return [tuple(map(Fraction, match)) for match in
            re.findall(r"\((-?[\d.]+),(-?[\d.]+)\)", text)]


class MachineLearningChallenges(unittest.TestCase):
    tasks = json.loads(BANK.read_text(encoding="utf-8"))["machine-learning"]["challenges"]

    def test_scaling_with_and_without_future_observation(self):
        item = self.tasks[0]
        *training, query, future = pairs(item["task"])
        for i, sample in [(0, []), (2, training), (3, training + [future])]:
            scales = list(map(variance, zip(*sample))) if sample else [1, 1]
            distances = [sum((x - y)**2 / s for x, y, s in zip(point, query, scales))
                         for point in training]
            answer = item["checks"][i]
            for distance in distances:
                number = str(distance) if not sample else f"{float(distance):.3f}"
                self.assertIn("$" + number + "$", answer)
            label = "flute" if distances.index(min(distances)) < 2 else "reed"
            self.assertIn(f"first {label}", answer)

    def test_ridge_by_comparing_neighboring_fits(self):
        item = self.tasks[1]
        rows = pairs(item["task"])
        penalty = int(re.search(r"\$(\d+)w\^2", item["task"])[1])
        for copies, expected in [(1, Fraction(4, 3)), (2, Fraction("1.6"))]:
            data = rows * copies

            def objective(w, factor):
                return sum((w*x-y)**2 for x, y in data) + factor*penalty*w*w

            for factor, w in [(1, expected), (len(data), 1)]:
                delta = Fraction(1, 100)
                self.assertEqual(objective(w-delta, factor), objective(w+delta, factor))
                self.assertLess(objective(w, factor), objective(w+delta, factor))
        self.assertIn(r"w=\frac{4}{3}", item["checks"][2])
        self.assertIn("w=1.6", item["checks"][2])
        self.assertIn(f"{penalty}nw^2", item["checks"][-1])

    def test_stopping_and_rescaled_gradient_by_finite_differences(self):
        item = self.tasks[2]
        *train, (x, y) = pairs(item["task"])
        start, first = map(Fraction, re.findall(r"w_\d=(\d+)", item["task"]))
        scale = int(re.search(r"multiplied by \$(\d+)", item["task"])[1])
        rates = [Fraction(int(a), int(b)) for key in (0, 4)
                 for a, b in re.findall(r"\\frac\{(\d+)\}\{(\d+)\}", item["checks"][key])]
        traces = []
        for factor, rate in zip((1, scale), rates, strict=True):
            def loss(w):
                return sum((factor*w*a-b)**2 for a, b in train) / len(train)

            w = start
            trace = []
            for _ in range(25):
                trace.append((factor*w, loss(w), (factor*w*x-y)**2))
                # The symmetric difference is exact on this quadratic.
                w -= rate * (loss(w+1)-loss(w-1)) / 2
            traces.append(trace)
        self.assertEqual(traces[0], traces[1])
        self.assertEqual(trace[1][0], first)
        self.assertTrue(all(b[1] < a[1] for a, b in zip(trace, trace[1:])))
        best = min(range(len(trace)), key=lambda k: trace[k][2])
        self.assertIn("step $" + str(best) + "$ wins", item["checks"][3])
        self.assertIn(f"={float(trace[best][2]):g}$", item["checks"][2])

    def test_inspection_costs_by_enumerating_score_policies(self):
        item = self.tasks[-1]
        cracked, sound = [list(map(int, row.split(",")))
                          for row in re.findall(r"\((\d+,\d+,\d+)\)", item["task"])]
        miss, alarm = map(int, re.findall(r"costs \$(\d+)\$", item["task"]))
        low, high = map(Fraction, re.search(r"\[([\d.]+),([\d.]+)\]", item["task"]).groups())
        parts = item["parts"]
        self.assertIn("whole runs", parts[0]["solution"])

        def cost(flags, p):
            return sum(miss*p*(1-f)*a/sum(cracked) + alarm*(1-p)*f*b/sum(sound)
                       for f, a, b in zip(flags, cracked, sound))

        count, defects = map(int, re.findall(r"\$(\d+)\$", parts[2]["prompt"]))
        for flags in [(1, 0, 0), (1, 1, 0), (1, 1, 1), (0, 0, 0)]:
            worst = max(cost(flags, low), cost(flags, high))
            self.assertIn("$" + str(float(worst)), parts[1]["solution"])
            if flags[0] and not flags[-1]:
                total = count * cost(flags, Fraction(defects, count))
                self.assertIn(f"={total}$", parts[2]["solution"])
        # A randomized policy averages deterministic ones. Verify a matching
        # lower bound at an interior prevalence and upper bound at both ends.
        final = parts[-1]["solution"]
        a, b = map(int, re.search(r"q=\\frac\{(\d+)\}\{(\d+)\}", final).groups())
        interior = Fraction(re.search(r"p=([\d.]+)\$", parts[-1]["prompt"])[1])
        self.assertTrue(low < interior < high)
        bound = min(cost(flags, interior) for flags in product((0, 1), repeat=3))
        for p in (low, high):
            self.assertEqual(cost((1, Fraction(a, b), 0), p), bound)
        self.assertIn("constant cost $" + str(float(bound)) + "$", final)
