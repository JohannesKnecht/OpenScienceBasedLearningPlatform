"""Independent checks on the numerical and algorithmic claims in the public finals."""
from collections import deque
from fractions import Fraction
import json
import math
from pathlib import Path
import re
import unittest

EXAMS = Path(__file__).resolve().parents[1] / "content/challenges.json"


def numbers(text):
    # Ignore TeX indices and powers such as C_1 and m/s^2 as well as Unicode ₁ and ².
    text = re.sub(r"[_^](?:[0-9]|\{[0-9]+\})", "", text)
    return [float(s) for s in re.findall(r"-?[0-9]+(?:\.[0-9]+)?", text)]


def numeric_fractions(text):
    """Expose literal integer ratios to Fraction without evaluating symbolic TeX."""
    return re.sub(r"\\frac\{([0-9]+)\}\{([0-9]+)\}", r"\1/\2", text)


class PublicFinals(unittest.TestCase):
    bank = json.loads(EXAMS.read_text(encoding="utf-8").replace("−", "-"))

    def exam(self, course):
        record = self.bank[course]["challenges"][-1]
        parts = record["parts"]
        self.assertEqual(len(parts), 4)
        return record["task"], [p["prompt"] for p in parts], [p["solution"] for p in parts]

    def test_rover_needs_both_visits(self):
        task, prompts, answers = self.exam("computer-science")
        edges = re.findall(r"([0-9]+)\s*→\s*([0-9]+)", task)
        for remember_lamp in (False, True):
            queue, visited = deque([(["0"], False)]), set()
            while queue:
                path, on = queue.popleft()
                if path[-1] == "3":
                    break
                key = (path[-1], on and remember_lamp)
                if key not in visited:
                    visited.add(key)
                    for src, dst in edges:
                        if src == path[-1] and (dst != "3" or on):
                            queue.append((path + [dst], on ^ (dst == "2")))
            self.assertEqual(path[-1] == "3", remember_lamp)
        self.assertIn(" → ".join(path), answers[0])
        self.assertEqual((2 * int(numbers(prompts[1])[-1]) + 1).bit_length(), 4)
        self.assertIn("four bits", answers[1])
        self.assertRegex(answers[2], r"(?s)new = 1 - b.*if t not in d")

    def test_sensor_using_midpoint_quadrature(self):
        task, prompts, answers = self.exam("engineering-math")
        self.assertIn(r"A=\frac{64\ln 2}{7}\,\mathrm V", answers[1])
        self.assertIn(r"B=\frac{\pi}{2}\,\mathrm V", answers[1])
        a, b = 64 * math.log(2) / 7, math.pi / 2
        readings = re.findall(r"M\(([0-9]+)\)\s*=\s*(-?[0-9/]+)\$", numeric_fractions(task))
        self.assertEqual(len(readings), 3)
        for d, value in readings:
            times = (float(d) + (i + 0.5) / 10000 for i in range(30000))
            area = sum(a * 2**(-t) + b * math.sin(math.pi*t/3) for t in times) / 10000
            self.assertAlmostEqual(area, float(Fraction(value)))
        _, error, delay, blind = numbers(prompts[3])
        self.assertAlmostEqual(math.cos(math.pi * blind / 3), 2**(-blind))
        gap = math.cos(math.pi * delay / 3) - 2**(-delay)
        denominator = 6 * abs(gap) / error
        self.assertIn(rf"\frac{{\pi}}{{{denominator:g}}}\,\mathrm V", answers[3])

    def test_cart_calibration_and_crossing(self):
        task, prompts, answers = self.exam("physics-1")
        m, _, x, v, right, left = numbers(task)
        k, b = -m * (right + left) / (2*x), m * (left - right) / (2*v)
        self.assertIn(rf"k={k:g}\,\mathrm{{N/m}}", answers[0])
        self.assertIn(rf"={b:g}\,\mathrm{{N\,s/m}}", answers[0])
        self.assertIn(rf"={b*b/(4*k):g}\,\mathrm{{kg}}", answers[1])
        start, report = numbers(prompts[2])
        # Exact solution from rest. First zero of cos(wt) + (decay/w) sin(wt).
        decay = b/(2*m)
        w = math.sqrt(k/m - decay**2)
        crossing = (math.pi/2 + math.atan(decay/w)) / w
        self.assertLess(start * math.sqrt(k/m) * math.exp(-decay*crossing), report)
        self.assertIn(rf"below ${report:.2f}\,\mathrm{{m/s}}$", answers[2])
        trial = float(re.search(r"\$v=([+-]?[0-9.]+)\\,\\mathrm\{m/s\}\$", answers[3])[1])
        for drag in (b*trial, b*trial**2/v):
            self.assertIn(rf"={(-k*x-drag)/m:.2f}\,\mathrm{{m/s^2}}", answers[3])

    def test_capacitor_charge_and_coil_energy(self):
        task, _, answers = self.exam("physics-2")
        v1, c1, v2, c2, coil = numbers(task)[:5]
        q1, q2 = c1*v1, c2*v2
        self.assertIn(rf"={q1:+g}\,\mu\mathrm C", answers[0])
        self.assertIn(rf"={q2:+g}\,\mu\mathrm C", answers[0])
        settled = (q1 + q2) / (c1 + c2)
        self.assertIn(rf"={settled:g}\,\mathrm V", answers[1])
        transfer = q1 - c1 * settled
        self.assertIn(rf"${transfer:g}\,\mu\mathrm{{C}}$ passed from $1$ to $2$", answers[1])
        # Voltage difference falls linearly with transferred charge.
        heat = (v1 - v2) * transfer / 2
        self.assertIn(rf"${heat:g}\,\mu\mathrm{{J}}$", answers[2])
        self.assertIn(rf"i=+{math.sqrt(2*heat/(1000*coil)):.2f}\,\mathrm A", answers[3])

    def test_heater_worst_units_and_feasible_range(self):
        task, prompts, answers = self.exam("electrical-engineering")
        volts, omega, target, low, high, tolerance, resistance, nominal = numbers(task)

        def worst(r, c, percent):
            coils = [1j * omega * mh / 1000 for mh in (low, high)]
            caps = [1 / (1j * omega * c * 1e-6 * (1 + s * percent / 100)) for s in (-1, 1)]
            return min(abs(volts / (r + zl + zc))**2 * r for zl in coils for zc in caps)

        def best(r, percent):
            # Sweep nominal capacitive reactance in 0.1 Ω steps, including both exact optima.
            return max(worst(r, 1e6 / (omega * n / 10), percent) for n in range(1, 401))

        self.assertIn(rf"\approx{worst(resistance, nominal, tolerance):.2f}\,\mathrm W", answers[1])

        ceiling = max(best(r, tolerance) for r in range(1, 26))
        self.assertLess(ceiling, target)
        self.assertIn(rf"\approx{ceiling:.2f}\,\mathrm W", answers[2])
        tighter = numbers(prompts[3])[0]
        feasible = [r for r in range(1, 26) if best(r, tighter) >= target - 1e-9]
        self.assertIn(rf"{min(feasible)}\,\Omega\le R\le{max(feasible)}\,\Omega", answers[3])
        values = numeric_fractions(answers[3])
        cap = Fraction(re.search(r"C_0=([0-9]+/[0-9]+)\\,\\mu\\mathrm F", values)[1])
        for r in (min(feasible), max(feasible)):
            self.assertAlmostEqual(worst(r, float(cap), tighter), target)
