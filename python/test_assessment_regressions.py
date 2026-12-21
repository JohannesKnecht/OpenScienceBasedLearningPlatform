"""Check the premises that make these practice, review and final answers unique."""
from fractions import Fraction
import json
from pathlib import Path
import re
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"


def bank(path):
    return json.loads((CONTENT / path).read_text(encoding="utf-8").replace("−", "-"))


def practice(course, unit):
    field = course.split("-")[0]
    units = bank(f"bachelor/{field}.json")[course]["units"]
    return next(row for row in units if row["id"] == unit)


def quantities(text, units):
    """Read only values with SI units, ignoring port indices and TeX powers."""
    text = re.sub(r"\\mathrm\{([VAHF])\}", r"\1", text).replace(r"\Omega", "Ω")
    pairs = re.findall(r"([+-]?\d+(?:\.\d+)?)\\,([VAHFΩ])", text)
    if "".join(unit for _, unit in pairs) != units:
        raise AssertionError(f"Expected quantities in {units} order in {text}")
    return [Fraction(value) for value, _ in pairs]


class AssessmentRegressions(unittest.TestCase):
    review = bank("review-problems.json")

    def test_determinant_specifies_ordered_basis_images(self):
        item = practice("math-projection", "determinant")
        task = item["task"].replace("$", "")
        self.assertIn("linear map", task)
        self.assertRegex(task, r"reverses orientation|orientation is reversed")
        self.assertRegex(task, r"unit square.*area (?:is )?(?:ten|10)\b")
        images = dict(re.findall(r"\(([01],[01])\) to \((-?\d+,(?:-?\d+|k))\)", task))
        self.assertEqual(set(images), {"1,0", "0,1"})
        a, c = map(Fraction, images["1,0"].split(","))
        b, unknown = images["0,1"].split(",")
        self.assertEqual(unknown, "k")
        # Swapping the images preserves area but reverses the determinant's sign.
        k = (Fraction(b) * c - 10) / a
        swapped = (Fraction(b) * c + 10) / a
        self.assertEqual((k, swapped), (Fraction(-8, 3), 4))
        self.assertEqual(item["answers"], [str(k)])
        self.assertIn(f"k={k}", item["solution"])

    def check_two_port(self, item, units):
        task = item["task"]
        self.assertRegex(task, r"\blinear two-port\b")
        self.assertRegex(task, r"\b(?:no|without) independent (?:internal )?sources\b")
        x, first, y, second, u, v = quantities(task, units)
        self.assertNotEqual(x * y, 0)  # Independent axis tests determine both slopes.

        def prediction(bias):
            def response(i, j):
                return bias + (first - bias) * i / x + (second - bias) * j / y

            self.assertEqual(response(x, 0), first)
            self.assertEqual(response(0, y), second)
            return response(u, v)

        answer = prediction(0)
        self.assertEqual(item["answers"], [str(answer)])
        self.assertIn(rf"={answer}\,\mathrm{{{units[1]}}}", item["solution"])
        # An independent unit DC source fits both readings but changes the answer.
        self.assertNotEqual(prediction(1), answer)

    def test_open_port_voltage(self):
        item = practice("ee-two-port", "open-tests")
        task = item["task"]
        self.assertRegex(task, r"I_2=0\$.*V_2=.*I_1=0\$.*V_2=")
        self.assertRegex(task, r"Enter \$V_2\$.*entering.*I_1=.*I_2=")
        self.check_two_port(item, "AVAVAA")

    def test_short_circuit_current(self):
        item = self.review["ee-two-port:short-tests"]
        task = item["task"]
        self.assertRegex(task, r"port two shorted.*at port one.*port one shorted.*at port two")
        self.assertEqual(task.count("entering port one"), 2)
        self.assertRegex(task, r"Enter \$I_1\$.*V_1=.*V_2=")
        self.check_two_port(item, "VAVAVV")

    def test_opposing_source_has_positive_magnitude(self):
        item = self.review["ee-two-port:shared-source"]
        task = item["task"]
        self.assertRegex(task, r"I_2-I_1=.*respectively.*clockwise rise.*opposes.*I_2=")
        difference, r1, r2, rise, i2 = quantities(task, "AΩΩVA")
        drops = r1 * (i2 - difference) + r2 * i2
        opposing = rise - drops
        self.assertGreater(opposing, 0)
        self.assertEqual(item["answers"], [str(opposing)])
        self.assertIn(rf"{rise}-{drops}={opposing}\,\mathrm{{V}}", item["solution"])

    def test_sensor_worst_case_and_exceptional_initial_state(self):
        exams = bank("exams/ee.json")["ee-two-port"]
        sensor, = [exam for exam in exams if "parts" in exam and "poles" in exam["targets"]]
        task = sensor["task"]
        self.assertRegex(task, r"DC test.*steady state.*in series with.*L=.*C=")
        _, volts, amps, _, inductance, capacitance = quantities(task, "VVAΩHF")
        part, = [part for part in sensor["parts"] if "decay" in part["prompt"]]
        prompt, solution = part["prompt"], part["solution"]
        self.assertRegex(prompt, r"worst[- ]case exponential decay")
        self.assertRegex(prompt, r"initial (?:state|condition).*revers")
        self.assertEqual(re.findall(r"R=([\d.]+)", prompt), ["0", "1"])

        # The positive rates in the keyed factors must solve the series RLC equation.
        critical, = map(Fraction, re.findall(r"\(s\+(\d+)\)\^2", solution))
        slow, fast = sorted(map(Fraction, re.findall(r"\(s\+(\d+)\)(?!\^)", solution)))
        for added, p, q in [(0, critical, critical), (1, slow, fast)]:
            self.assertEqual(p + q, (volts / amps + added) / inductance)
            self.assertEqual(p * q, 1 / (inductance * capacitance))
        self.assertLess(slow, critical)
        self.assertRegex(solution, r"(?i)(?:zero added resistance|R=0).*faster worst[- ]case")

        # Same nonzero charge and current in both circuits. At R=1 the slow
        # coefficient vanishes, while at R=0 the response is (1 + b t) exp(-2t).
        charge, current = 1, -4
        self.assertEqual((current + fast * charge) / (fast - slow), 0)
        self.assertNotEqual(current + critical * charge, 0)
        self.assertGreater(fast, critical)
        self.assertRegex(solution, r"cancel.*slow mode")
