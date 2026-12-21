"""Recompute investigation results from the public questions without executing lesson code."""
from fractions import Fraction
from itertools import combinations, permutations, product
import json
import math
from pathlib import Path
import re
import unittest


BANK = Path(__file__).resolve().parents[1] / "content/challenges.json"


def numbers(text, cast=float):
    # Ignore TeX unit names, including the 2 in \mathrm{m^2}. Unicode powers
    # and subscripts already fall outside the ASCII digit range.
    text = re.sub(r"\\mathrm\{[a-zA-Z/]+(?:\^[0-9]+)?\}", " ", text)
    return [cast(s) for s in re.findall(r"-?[0-9]+(?:\.[0-9]+)?", text)]


class InvestigationChecks(unittest.TestCase):
    bank = json.loads(BANK.read_text(encoding="utf-8").replace("−", "-"))

    def investigation(self, course, title):
        tasks = self.bank[course]["challenges"]
        self.assertIn("parts", tasks[-1])
        task, = [t for t in tasks[:-1] if t["title"] == title]
        return task["task"], task["checks"]

    def test_sensor_pairs_by_unrestricted_matching(self):
        text, checks = self.investigation("computer-science", "Recover missed sensor pairs")
        limit = numbers(text, int)[0]
        a, b, c, d = [numbers(s, int) for s in re.findall(r"\[[0-9, ]+\]", text)]

        def best(left, right):
            return max(sum(abs(x - y) <= limit for x, y in zip(left, order))
                       for order in permutations(right))

        nearest = min(b, key=lambda y: abs(a[0] - y))
        self.assertIn(f"pairs {a[0]} with {nearest}", checks[0])
        self.assertGreater(abs(a[1] - next(y for y in b if y != nearest)), limit)
        self.assertIn(f"expecting {best(a, b)}", checks[-1])
        self.assertIn(f"returns {best(c, d)}", checks[-1])

    def test_minimal_dispatch_trials(self):
        text, checks = self.investigation("discrete", "Identify a faulty dispatch rule")
        self.assertIn(r"$H\subseteq I$", text)
        self.assertIn(r"$H\cap I\ne\varnothing$", text)
        self.assertIn(r"$H = I$ and $H\ne\varnothing$", text)

        # Duplicating a parcel type changes no rule. Enumerate subsets of the four types.
        kinds = list(product((False, True), repeat=2))
        tests = []
        for n in range(5):
            for batch in combinations(kinds, n):
                heavy = {p for p in batch if p[0]}
                seen = {p for p in batch if p[1]}
                outcomes = (bool(heavy) and heavy <= seen, heavy <= seen,
                            bool(heavy & seen), bool(heavy) and heavy == seen)
                tests.append((n, outcomes))
        for minimum, cost in [(0, 4), (1, 5)]:
            candidates = [t for t in tests if t[0] >= minimum]
            suites = [(n, sum(sizes)) for n in range(1, 4)
                      for trial in combinations(candidates, n)
                      for sizes, outcomes in [tuple(zip(*trial))]
                      if len(set(zip(*outcomes))) == 4]
            self.assertEqual(min(suites), (3, cost))
        self.assertIn("four parcels", checks[-1])
        self.assertIn("three trials and five parcels", checks[-1])

    def test_area_between_zero_readings(self):
        text, checks = self.investigation("calculus", "How much area can a flat recording hide?")
        start, end, *points = numbers(text, Fraction)[:7]
        slope, reported, extra = numbers(text, Fraction)[8:11]
        tolerance = numbers(text, Fraction)[-1]

        def bound(zeros):
            return sum(slope * (b - a)**2 / 4 for a, b in zip(zeros, zeros[1:]))

        self.assertGreaterEqual(bound(points), reported)
        revised = bound(sorted(points + [extra]))
        self.assertLess(revised, reported)
        self.assertIn(f"={float(revised)}.$$", checks[3])
        gaps = math.ceil(slope * (end - start)**2 / (4 * tolerance))
        self.assertIn(f"${gaps}$ gaps", checks[-1])

    def test_clock_delays(self):
        text, checks = self.investigation("engineering-math", "Which clock delay fits the recording?")
        start, end, t1, t2, gain, second, t3, radicand, *_ = numbers(text, int)

        def ratio(period, delay):
            angle = -math.tau * delay / period
            return gain * complex(math.cos(angle), math.sin(angle))

        # The quarter-cycle lead at 8 ms restricts all candidate delays to integer ms.
        matches = [d for d in range(start, end) if abs(ratio(t1, d) - gain*1j) < 1e-10
                   and abs(ratio(t2, d) - second) < 1e-10]
        self.assertEqual(len(matches), 2)
        first, last = matches
        self.assertAlmostEqual(ratio(t3, last), math.sqrt(radicand) * (1 + 1j))
        self.assertAlmostEqual(abs(ratio(t3, first) - ratio(t3, last)), 2 * gain)
        self.assertIn(rf"selects ${last}\,\mathrm{{ms}}$", checks[2])

    def test_plotter_order_and_inverse(self):
        text, checks = self.investigation("linear-algebra", "Did the plotter reverse its two passes?")
        pairs = re.findall(r"\((-?[0-9]+), (-?[0-9]+)\)", text)
        p, q, r, s, probe, revised = [tuple(map(int, point)) for point in pairs]
        gains = re.search(r"\$a = (-?[0-9]+)\$ and \$b = (-?[0-9]+)\$", checks[1])
        self.assertIsNotNone(gains)
        a, b = map(int, gains.groups())

        def horizontal(x, y):
            return x + a*y, y

        def vertical(x, y):
            return x, y + b*x

        for point, expected in [(p, q), (r, s)]:
            self.assertEqual(vertical(*horizontal(*point)), expected)
        self.assertEqual(horizontal(*vertical(*probe)), revised)
        target = vertical(*horizontal(*probe))
        self.assertIn(str(target), checks[2])
        x, y = target
        corrected = (x - a*y, y - b*(x - a*y))
        self.assertIn(str(corrected), checks[3])
        self.assertEqual(horizontal(*vertical(*corrected)), target)

    def test_timer_drift_and_uncertainty(self):
        text, checks = self.investigation("measurement", "Can reversing a timer test remove drift?")
        t0, a, t1, b, sigma, _, _, x, y, z, w = numbers(text)
        gain = (b - a) / (t1 - t0)
        estimate = (y + z - x - w) / (2 * gain)
        self.assertIn(rf"={estimate:g}\,\mathrm{{ms}}$", checks[1])
        self.assertIn(rf"${sigma/gain:.2f}\,\mathrm{{ms}}$", checks[2])
        self.assertIn("$B$, $A$, $A$, $B$", checks[-1])
        # Each possible slot-specific shift cancels with the reversed order.
        for offsets in product((-1, 0, 1), repeat=4):
            def error(order):
                return sum(d if tag == "B" else -d for tag, d in zip(order, offsets)) / (2 * gain)
            self.assertEqual(error("ABBA") + error("BAAB"), 0)

    def test_platform_mass_and_delay(self):
        text, checks = self.investigation("physics-1", "Find a platform’s mass by timing oscillations")
        t0, _, t1, added, load, observed, tolerance, ten, twenty = numbers(text)
        mass = added / ((t1 / t0)**2 - 1)
        k = mass * (20 * math.pi / t0)**2
        self.assertIn(rf"={mass:.3f}\,\mathrm{{kg}}$", checks[1])
        self.assertIn(rf"\approx{k:.1f}\,\mathrm{{N/m}}$", checks[1])
        prediction = 10 * math.tau * math.sqrt((mass + load) / k)
        self.assertLessEqual(abs(observed - prediction), tolerance)
        self.assertAlmostEqual(ten - prediction, twenty - 2*prediction)
        self.assertIn(rf"${twenty + prediction:.2f}\,\mathrm{{s}}$", checks[-1])

    def test_magnetic_pulse(self):
        text, checks = self.investigation("physics-2", "Recover a magnetic field change from a biased meter")
        self.assertIn(r"\mathrm{m^2}", text)
        turns, area, up, down, ms, a, b, theta, tilted, duration, observed = numbers(text)
        scale = 1000 * turns * area  # mT/ms equals T/s, display in mV
        bias = a + scale * up / ms
        self.assertIn(rf"=+{bias:g}\,\mathrm{{mV}}$", checks[1])
        self.assertAlmostEqual(bias - scale * down / ms, b)
        self.assertAlmostEqual(bias - scale * up * math.cos(math.radians(theta)) / ms, tilted)
        change = (bias - observed) * duration / scale
        self.assertIn(rf"$+{change:g}\,\mathrm{{mT}}$", checks[3])

    def test_coil_tolerance_limits(self):
        text, checks = self.investigation("electrical-engineering", "Identify a sealed coil from two decay traces")
        _, _, t1, r1, t2, r2, _, volts, omega, amps, watts, pct, tol, ms, peak, i0 = numbers(text)
        r = (t2*r2 - t1*r1) / (t1 - t2)
        inductance = t1 * (r + r1) / 1000
        self.assertIn(rf"$r={r:g}\,\Omega$", checks[1])
        self.assertIn(rf"$L={inductance:.3f}\,\mathrm H$", checks[1])
        current = volts / complex(r, omega*inductance)
        for actual, predicted in [(amps, abs(current)), (watts, volts*current.real)]:
            self.assertLessEqual(abs(actual - predicted), pct / 100 * predicted)
        low = (1000*inductance / ms - r) / (1 - tol/100)
        high = peak / i0 / (1 + tol/100)
        self.assertGreater(low, high)
        for limit in (low, high):
            self.assertIn(rf"${limit:.2f}\,\Omega$", checks[-1])

    def test_chalk_mass_balance(self):
        text, checks = self.investigation("chemistry", "Can mass loss reveal the chalk content?")
        ca, c, o, start, end, scaled, original, residue, unchanged = numbers(text, int)
        self.assertIn("CaCO₃ → CaO + CO₂", text)
        self.assertIn(f"{scaled*end/start:g} g", checks[1])
        moles = Fraction(original - residue, c + 2*o)
        carbonate = moles * (ca + c + 3*o) + unchanged
        self.assertIn(f"{100*carbonate/original}%", checks[-1])
        self.assertEqual(moles * (ca + o) + unchanged + (original - carbonate), residue)

    def test_two_surface_balance(self):
        text, checks = self.investigation("biology", "Two surfaces, one misleading average")
        area, thin, thick, factor, inside, low, high, observed, kept, _ = numbers(text, int)

        def inward(a, b):
            return area * factor * ((a - inside)/thin + (b - inside)/thick)

        self.assertEqual((inward(high, low), inward(low, high)), (observed, -observed))
        solution, = [b for b in range(inside + 1) if inward(kept, b) == 0]
        self.assertIn(f"= {solution}.", checks[3])
        self.assertIn(f"{inward(kept, inside):g} outward", checks[-1])

    def test_valve_sequence(self):
        text, checks = self.investigation("anatomy", "Put the heartbeat back in order")
        inlet, outlet, *frames = numbers(text, int)
        readings = dict(zip("ABCD", frames, strict=True))
        pattern = [(True, False), (False, False), (False, True), (False, False)]
        orders = [order for order in permutations(readings)
                  if [(inlet > readings[f], readings[f] > outlet) for f in order] == pattern]
        self.assertEqual(len(orders), 2)
        for order in orders:
            self.assertIn(" → ".join(order), checks[2])
        selected, = [order for order in orders if order[-1] == "D"]
        self.assertIn(" → ".join(selected), checks[3])
        lower, upper = sorted(frames)[-2:]
        self.assertIn(f"between {lower} and {upper}", checks[-1])

    def test_timestamp_predictive_value(self):
        text, checks = self.investigation("medicine", "Which timestamp detector leads?")
        a, n, b, m, c, u, d, v, clear, faint, unstamped, wrong_b = numbers(text, int)
        for hit, total in ((a+b, n+m), (c+d, u+v)):
            self.assertIn(f"{hit}/{total}", checks[1])
        correct_a = clear * Fraction(a, n) + faint * Fraction(b, m)
        correct_b = clear * Fraction(c, u) + faint * Fraction(d, v)
        ppv_b = correct_b / (correct_b + wrong_b)
        winners = [wrong for wrong in range(unstamped + 1)
                   if correct_a / (correct_a + wrong) > ppv_b]
        self.assertEqual(winners, [0, 1, 2, 3, 4])
        self.assertIn("maximum is four", checks[-1])
