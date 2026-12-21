"""Cross-check the AI problem sheet against exhaustive alternatives and exact probabilities."""
from fractions import Fraction
from itertools import permutations, product
import json
from pathlib import Path
import re
import unittest


BANK = Path(__file__).resolve().parents[1] / "content/challenges.json"


def amounts(text):
    """Read the sheet's integer and fractional data, including short TeX fractions."""
    text = re.sub(r"\\frac(\{\d+\}|\d)(\{\d+\}|\d)", r"\1/\2", text).replace("{", "").replace("}", "")
    return list(map(Fraction, re.findall(r"-?\d+(?:/\d+)?", text)))


class AIChallenges(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        bank = json.loads(BANK.read_text(encoding="utf-8"))
        cls.ticket, cls.game, cls.search, *cls.extensions, cls.sky = bank["artificial-intelligence"]["challenges"]

    def test_journey_with_and_without_pass_state(self):
        direct, first, last, early, late = amounts(self.ticket["task"])
        trips = [direct, first + last, early + last, first + late]
        # Merging at C discards both trips paying full price on the first leg.
        self.assertLess(early, first)
        merged = min(direct, early + last)
        self.assertGreater(merged, min(trips))
        self.assertIn(f"direct train for ${merged}$ credits", self.ticket["checks"][0])
        self.assertIn(f"{first}+{late}={min(trips)}$", self.ticket["checks"][2])

    def test_cutoff_order_and_hidden_ties(self):
        rows = re.findall(r"[ABC]=\(([\d,x]+)\)", self.game["task"])
        checks = self.game["checks"]

        def read_scores(order):
            best, seen = -float("inf"), []
            for row in order:
                for score in row:
                    seen.append(score)
                    if score <= best:
                        break
                else:
                    best = min(row)
            return tuple(seen)

        traces, winners = set(), []
        for x in re.findall(r"x=(\d+)", checks[2]):
            table = [tuple(map(int, row.replace("x", x).split(","))) for row in rows]
            value = max(map(min, table))
            winners.append([i for i, row in enumerate(table) if min(row) == value])
            traces.add(read_scores(table))
            orders = (order for perm in permutations(table)
                      for order in product(*map(permutations, perm)))
            minimum = min(len(read_scores(order)) for order in orders)
            self.assertIn(f"root value ${value}$", checks[1])
            self.assertIn(f"={minimum}$", checks[-1])
            self.assertEqual(len(read_scores(table)), minimum)
        self.assertEqual(len(traces), 1)
        self.assertEqual(winners, [[0], [0, 2]])

    def test_astar_failure_region_and_reopening(self):
        edges = [(u, v, int(w)) for u, w, v in
                 re.findall(r"([A-Z])\\xrightarrow\{(\d+)\}([A-Z])", self.search["task"])]
        checks = self.search["checks"]
        trial = int(re.search(r"k=(\d+)", self.search["task"])[1])

        def optimum(u):
            return 0 if u == "G" else min(w + optimum(v) for s, v, w in edges if s == u)

        def search(k, reopen=False):
            costs, pending, history = {"S": 0}, {"S"}, []
            while pending:
                u = min(pending, key=lambda v: (costs[v] + (k if v == "B" else 0), v))
                pending.remove(u)
                history.append(u)
                if u == "G":
                    return costs[u], history
                for s, v, w in edges:
                    if s != u or (not reopen and v in history):
                        continue
                    if costs[u] + w < costs.get(v, float("inf")):
                        costs[v] = costs[u] + w
                        pending.add(v)

        def consistent(a, b):
            h = {"A": a, "B": b, "S": 0, "G": 0}
            return all(h[u] <= w + h[v] for u, v, w in edges)

        limit, best = optimum("B"), optimum("S")
        self.assertIn(rf"0\le k\le{limit}", checks[0])
        # Include the tie at every integer boundary and probe halfway between.
        grid = [n / 2 for n in range(2 * limit + 1)]
        last = max(k for k in grid if consistent(0, k))
        self.assertIn(rf"0\le k\le{last:g}", checks[1])
        low, high = map(int, re.search(r"(\d+)\\le k\\le(\d+)", checks[2]).groups())
        for k in grid:
            self.assertEqual(search(k)[0] > best, low <= k <= high)
            self.assertEqual(search(k, reopen=True)[0], best)
        cost, order = search(trial, reopen=True)
        self.assertEqual(order, list("SABAG"))
        self.assertIn(f"from ${search(trial)[0]}$ to ${cost}$", checks[3])
        repairs = [a for a in grid if consistent(a, trial)]
        self.assertIn(rf"{min(repairs):g}\le h(A)\le{max(repairs):g}", checks[4])

    def test_sky_report_all_policies(self):
        survey, clear, haze, prior, fee, bright, false = amounts(self.sky["task"])
        parts = self.sky["parts"]
        model, estimate, copies, bounds = [part["solution"] for part in parts]
        cutoff = (survey - haze) / (clear - haze)
        self.assertIn(rf"q>\frac{cutoff.numerator}{cutoff.denominator}", model)

        # Enumerate both actions for each report, charging the fee once per plan.
        def policies(p):
            return [p * (bright * b + (1 - bright) * d)
                    + (1 - p) * (false * h + (1 - false) * z) - fee
                    for (b, h), (d, z) in product([(clear, haze), (survey, survey)], repeat=2)]

        net = max(policies(prior))
        self.assertIn(rf"leaves $\frac{net.numerator}{net.denominator}", estimate)
        # Intersect the four plans with each fixed exposure at both ends of the interval.
        low, high, *_ = amounts(bounds.split("boxed")[1])
        for p in (low, high):
            self.assertEqual(max(policies(p)), max(survey, p*clear + (1-p)*haze))
        for p in (Fraction(i, 100) for i in range(101)):
            self.assertEqual(low < p < high, max(policies(p)) > max(survey, p*clear + (1-p)*haze))

        # Build the joint mass of two bright displays by summing copy/fresh cases.
        prior, = amounts(parts[2]["prompt"])
        for copy, deep in ((0, True), (Fraction(1, 2), False)):
            c = prior * bright * (copy + (1 - copy) * bright)
            h = (1 - prior) * false * (copy + (1 - copy) * false)
            self.assertEqual((c*clear + h*haze) / (c+h) > survey, deep)
            posterior = c / (c+h)
            self.assertIn(posterior, amounts(copies))
