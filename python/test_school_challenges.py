"""Check the school problem sheet with exact arithmetic and alternate methods."""
from fractions import Fraction
from itertools import product
import json
import math
from pathlib import Path
import re
import unittest


BANK = Path(__file__).resolve().parents[1] / "content/challenges.json"


def fractions(text):
    """Read positive integer fractions in both compact and braced TeX notation."""
    return [Fraction(int(n), int(d)) for n, d in
            re.findall(r"\\frac\s*\{?(\d+)\}?\{?(\d+)\}?", text)]


def numbers(text):
    return [Fraction(s) for s in re.findall(r"\$(-?\d+(?:\.\d+)?)(?:\\%)?\$", text)]


class SchoolChallenges(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sheet = json.loads(BANK.read_text(encoding="utf-8"))["school-math"]
        cls.trim, cls.ink, cls.brace, cls.beacon, cls.pieces, cls.reflector = sheet["challenges"]

    def test_piecewise_endpoint_changes_which_input_gives_twelve(self):
        points = [(int(x), int(y)) for x, y in re.findall(r"\((\d+),(\d+)\)", self.pieces["task"])]
        (a, b), (c, d), (e, f), (g, h) = points[:4]
        self.assertEqual(c, e)
        self.assertNotEqual(d, f)
        slope = Fraction(h - f, g - e)
        x = e + Fraction(d - f, slope)
        self.assertLess(e, x)
        self.assertLess(x, g)
        self.assertIn(f"({x},{d})", self.pieces["checks"][2])
        self.assertIn(f"0<y\\le {h}", self.pieces["checks"][-1])

    def test_packs_by_removing_one_strip_at_a_time(self):
        width, height, size = map(int, numbers(self.trim["task"]))
        left = packs = 0
        for edge in (width, height, width, height):
            for _ in range(edge):
                if not left:
                    packs += 1
                    left = size
                left -= 1
        used = packs * size - left
        checks = self.trim["checks"]
        self.assertIn(f"={used}$ strips", checks[0])
        self.assertIn(f"={(packs-1)*size}$ strips", checks[1])
        self.assertIn(f"${packs*size}-{used}={left}$ strips left", checks[2])

    def test_ink_by_balancing_the_two_components(self):
        task = self.ink["task"]
        initial, removed = fractions(task)
        percent, cup = numbers(task)
        share = percent / 100
        remaining = initial - removed
        checks = self.ink["checks"]
        added = fractions(checks[1])[-1]
        self.assertEqual(fractions(checks[0])[-1], remaining)
        self.assertEqual(added / (remaining + added), share)
        self.assertLess(cup / (remaining + cup), share)
        self.assertIn(f"={float(added-cup):g}$ litre", checks[2])
        self.assertIn(remaining + added, fractions(checks[2]))

    def test_brace_from_full_size_legs(self):
        small_rise, small_run, rise_m, stock_m, reduced_run_m = numbers(self.brace["task"])
        pitch = small_rise / small_run
        height = 100 * rise_m
        width = height / pitch
        diagonal = math.isqrt(int(width**2 + height**2))
        self.assertEqual(diagonal**2, width**2 + height**2)
        checks = self.brace["checks"]
        self.assertIn(f"={diagonal-100*stock_m}$ cm too short", checks[1])
        self.assertEqual(fractions(checks[2])[-1], height / diagonal)
        self.assertGreater(rise_m / reduced_run_m, pitch)
        self.assertIn(f"={100*reduced_run_m*pitch}$ cm", checks[3])

    def test_lamp_by_iteration_and_switch_enumeration(self):
        task = self.beacon["task"]
        brightness, percent, threshold, checkpoint = numbers(task)
        failure, = fractions(task)
        crossings = math.log(threshold / brightness, percent / 100)
        n = 0
        while brightness >= threshold:
            previous = brightness
            brightness *= percent / 100
            n += 1
        checks = self.beacon["checks"]
        self.assertEqual(n, math.floor(crossings) + 1)
        self.assertEqual(checkpoint, n-1)
        self.assertIn(f"week ${n}$.", checks[1])
        for light in (previous, brightness):
            self.assertIn(f"${float(light):g}$ units", checks[1])
        # Each switch gets a uniformly drawn ticket. The first tickets mean failure.
        tickets = range(failure.denominator)
        passes = sum(max(a, b) >= failure.numerator for a, b in product(tickets, repeat=2))
        independent = Fraction(passes, len(tickets)**2)
        self.assertEqual(independent, fractions(checks[2])[-1])
        self.assertEqual(1-failure, fractions(checks[3])[-1])

    def test_reflector_by_heights_and_symmetric_differences(self):
        left, right = map(int, re.findall(r"x=(-?\d+)", self.reflector["task"]))
        rim, = numbers(self.reflector["task"])
        model, crossing, slope, support = self.reflector["parts"]
        factor = rim / right**2
        self.assertIn(factor, fractions(model["solution"]))

        def profile(x):
            return factor * x**2

        self.assertEqual(profile(left), rim)
        offset, divisor = map(int, re.search(
            r"y=(\d+)\+\\frac x(\d+)", crossing["prompt"]).groups())

        def gap(x):
            return profile(x) - (offset + Fraction(x, divisor))

        roots = [x for x in range(left, right+1) if gap(x) == 0]
        self.assertEqual(len(roots), 2)
        self.assertLess(gap(0), 0)
        for x in roots:
            y = profile(x)
            label = str(y) if y.denominator == 1 else rf"\frac{y.numerator}{y.denominator}"
            self.assertIn(f"({x},{label})", crossing["solution"])

        a, b = map(int, re.findall(r"x=(-?\d+)", slope["prompt"]))
        secant = (profile(b)-profile(a))/(b-a)
        # A symmetric difference is exact for any quadratic at any nonzero spacing.
        h = Fraction(1, 5)
        tangent = (profile(a+h)-profile(a-h))/(2*h)
        self.assertEqual(fractions(slope["solution"])[-3:], [secant, tangent, secant-tangent])
        coefficient = int(re.search(r"boxed\{b=(-?\d+)m", support["solution"])[1])
        low, high = map(int, re.search(r"(-?\d+)\\le m\\le(\d+)", support["prompt"]).groups())
        # Include the horizontal support and both rim contacts. On this grid each
        # exact touching point is present, so even a tiny vertical lift must fail.
        for i in range(low*16, high*16+1):
            m = Fraction(i, 16)
            intercept = coefficient * m**2
            heights = [profile(Fraction(k, 16))-m*Fraction(k, 16)
                       for k in range(left*16, right*16+1)]
            self.assertEqual(min(heights), intercept)
            self.assertEqual(heights.count(intercept), 1)
