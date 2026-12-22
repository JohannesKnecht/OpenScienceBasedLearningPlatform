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

    def test_literal_is_atomic_even_when_a_proposition_is_compound(self):
        item = practice("cs-program-logic", "cnf")
        self.assertIn("A literal is a propositional variable or its negation.", item["tutorial"]["primer"])
        self.assertIn("cannot serve as one literal", item["lesson"])
        # A conjunction is a proposition but treating it as one literal would give just one clause.
        self.assertIn(r"(A\land B\land C)\lor(D\land E)", item["task"])
        pairs = {(a, b) for a in "ABC" for b in "DE"}
        self.assertEqual(item["answers"], [str(len(pairs))])
        for bits in range(32):
            values = dict(zip("ABCDE", [bool(bits & (1 << i)) for i in range(5)]))
            formula = all(values[x] for x in "ABC") or all(values[x] for x in "DE")
            self.assertEqual(formula, all(values[x] or values[y] for x, y in pairs))

    def test_speed_comparison_names_its_thermal_model(self):
        item = practice("chem-gases", "kinetic")
        # A directed beam at this temperature can also have a mean drift velocity.
        self.assertIn("at rest in thermal equilibrium", item["task"])
        self.assertIn("ideal gas", item["task"].lower())
        ratio_squared = Fraction(200 * 18, 400 * 4)
        self.assertEqual(ratio_squared, Fraction(item["answers"][0]) ** 2)
        self.assertNotEqual(ratio_squared + 1, Fraction(item["answers"][0]) ** 2)

    def test_leg_diameter_multiplier_has_an_explicit_reference(self):
        case = next(c for c in bank("programs/bio.json") if c["id"] == "bio-comparative-form")
        self.assertIn("relative to the smaller model’s leg diameter", case["task"].lower())
        # Measured from the current larger leg the answer would instead be sqrt(3).
        self.assertIn(f"{27 ** 0.5:.2f}", case["solution"])
        self.assertNotIn(f"{(27 / 9) ** 0.5:.2f}", case["solution"])

    def test_six_arm_reflections_need_radial_alignment(self):
        item = practice("bio-comparative-form", "body-axes")
        # Six positions measured in 10-degree ticks. A reflection through ray a/2
        # exchanges +tilt and -tilt relative to each local radius.
        def reflections(tilt):
            arms = {(p, (p + tilt) % 36) for p in range(0, 36, 6)}
            return sum({((a - p) % 36, (a - d) % 36) for p, d in arms} == arms
                       for a in range(36))
        self.assertEqual(reflections(2), 0)
        self.assertIn("radially", item["task"])
        self.assertIn("symmetric about its radius", item["task"])
        self.assertIn(str(reflections(0)), item["answers"])

    def test_equal_areas_and_lengths_need_a_shape_and_alignment(self):
        wall = practice("school-grade-3", "area")
        self.assertRegex(wall["task"], "(?i)rectangular wall")
        self.assertRegex(wall["task"], "(?i)(square|rectangular) window")
        # A triangular opening with the same bounding dimensions removes half as much.
        self.assertEqual(9 * 4 - 2 * 2, int(wall["answers"][0]))
        self.assertNotEqual(9 * 4 - 2 * 2 // 2, int(wall["answers"][0]))
        garden = self.review["school-grade-3:area"]
        self.assertIn("rectangular garden", garden["task"])
        self.assertEqual(8 * 5 - 3 * 2, int(garden["answers"][0]))
        strip = self.review["school-grade-3:equivalent"]
        self.assertIn("left half", strip["task"])
        self.assertIn("from left to right", strip["task"])
        # If the upper half were painted, every vertical piece would contain blue.
        self.assertEqual(10 // 2, int(strip["answers"][0]))

    def test_price_ceiling_fixes_the_starting_allowance(self):
        basket = self.review["econ-accounts:baskets"]
        self.assertIn("exactly covers", basket["task"])
        def maximum(allowance):
            return (allowance * Fraction(11, 10) - 5 * 7) / 2
        self.assertEqual(maximum(5 * 8 + 2 * 10), Fraction(basket["answers"][0]))
        self.assertEqual(maximum(70), 21)

    def test_equal_load_bar_ratio_needs_linearity(self):
        item = practice("materials-elasticity", "modulus")
        self.assertIn("uniform bars", item["task"])
        self.assertIn("linearly elastic", item["task"])
        self.assertIn("axial", item["task"])
        def extension(exponent):
            return 50 * Fraction(90, 60) * Fraction(12, 30) ** exponent
        # A reversible material could have strain proportional to stress squared.
        self.assertEqual(extension(2), 12)
        self.assertEqual(str(extension(1)), item["answers"][0])

    def test_compliance_measurements_span_both_deforming_parts(self):
        item = self.review["materials-elasticity:compliance"]
        self.assertIn("whole specimen", item["task"])
        self.assertIn("Only the frame and specimen deform", item["task"])
        extra = 1200 * (Fraction(1, 24000) - Fraction(1, 60000)) * 1000
        self.assertEqual(str(extra), item["answers"][0])
        # Five micrometres of separate grip movement would change the frame answer.
        self.assertEqual(extra - 5, 25)

    def test_indentation_comparison_defines_the_measured_area(self):
        item = self.review["materials-elasticity:hardness"]
        self.assertIn("force divided by projected contact area", item["task"])
        increase = (Fraction(15, 8) / Fraction(9, 6) - 1) * 100
        self.assertEqual(str(increase), item["answers"][0])

    def test_paging_hits_change_lru_order_but_not_fifo(self):
        def replay(refs, recent):
            queue, faults, hits = [], 0, []
            for index, page in enumerate(refs, 1):
                if page in queue:
                    hits.append(index)
                    if not recent:
                        continue
                    queue.remove(page)
                else:
                    faults += 1
                    if len(queue) == 3:
                        queue.pop(0)
                queue.append(page)
            return faults, hits

        item = practice("cs-os", "replacement")
        self.assertIn("A,B,C,A,D,B,A,C", item["task"])
        # Forgetting to refresh A on its second use incorrectly gives 7 faults.
        faults, hits = replay("ABCADBAC", True)
        self.assertEqual(hits, [4, 7])
        self.assertEqual([str(faults)], item["answers"])
        review = self.review["cs-os:replacement"]
        self.assertIn("A,B,A,C,D,B,A,C", review["task"])
        self.assertIn("minus", review["task"])
        lru, fifo = (replay("ABACDBAC", recent)[0] for recent in (True, False))
        self.assertEqual((lru, fifo), (7, 5))
        self.assertEqual(int(review["answers"][0]), lru - fifo)

    def test_patch_choice_compares_rates_including_new_travel_each_visit(self):
        item = self.review["bio-behaviour:patches"]
        self.assertIn("whole number", item["task"])
        self.assertIn("travel plus feeding", item["task"])
        self.assertIn("strictly", item["task"])
        gains = [int(g) for g in re.findall(r"\$(\d+)\$", item["task"])]
        self.assertEqual(gains, [8, 14, 18])

        def best(travel):
            rates = [Fraction(g, travel + t) for t, g in enumerate(gains, 1)]
            return rates[2] > max(rates[:2])

        self.assertFalse(best(Fraction(3, 2)))  # two and three minutes tie
        self.assertTrue(best(Fraction(8, 5)))  # ruling out a fractional minimum matters
        self.assertEqual(next(t for t in range(10) if best(t)), int(item["answers"][0]))

    def test_unobserved_pairs_are_present_before_reshape_filtering(self):
        item = self.review["data-joins:reshape"]
        self.assertIn("exactly one row for every person and week pair", item["task"])
        self.assertIn("at most one", item["task"])
        # Without the per-person constraints seven losses could affect seven people.
        affected = {two + one for two in range(19) for one in range(19 - two)
                    if two == 2 and 2 * two + one == 18 * 4 - 65}
        self.assertEqual(affected, {5})
        self.assertEqual([str(18 - affected.pop())], item["answers"])

    def test_saturation_boundary_states_current_convention_and_gate_supply(self):
        example = practice("ee-analog", "mosfet")
        review = self.review["ee-analog:mosfet"]
        for item in (example, review):
            self.assertIn("K V_{OV}^2/2", item["task"])
            self.assertIn(r"V_{DS}\ge V_{OV}>0", item["task"])
        self.assertIn("independent supply", review["task"])
        # Fixing K and the threshold leaves the positive overdrive as the only solution.
        vg = Fraction(example["answers"][0])
        overdrive = vg - Fraction(12, 10)
        self.assertGreater(overdrive, 0)
        self.assertEqual(4 * overdrive ** 2 / 2, Fraction(1, 2))
        source = 1
        overdrive = 4 - source - 1
        current = 2 * overdrive ** 2 / 2
        resistance = Fraction(review["answers"][0])
        self.assertEqual(9 - resistance * current - source, overdrive)
        self.assertLess(9 - (resistance + Fraction(1, 10)) * current - source, overdrive)

    def test_delayed_compartment_problem_needs_both_boundaries(self):
        item = self.review["med-renal:fluids"]
        self.assertIn("33 units, including 21 in plasma", item["task"])
        self.assertIn("Seven units cross a capillary wall out of plasma", item["task"])
        self.assertIn("Five units then cross tissue cell membranes", item["task"])
        expected = 33 - 21 + 7 - 5
        self.assertEqual(int(item["answers"][0]), expected)
        self.assertNotIn(expected, [33 - 21 + 7, 33 - 21 - 5, 33 - 5])

    def test_group_fibers_are_equal_sized_and_the_image_is_a_subgroup(self):
        item = self.review["math-symmetry:kernels"]
        target, empty = map(int, re.search(
            r"target has \$(\d+)\$ elements, exactly \$(\d+)\$ with empty fibers",
            item["task"]).groups())
        self.assertIn("kernel of size six", item["task"])
        image = target - empty
        # The old problem's 7 reached elements in a group of order 10 are impossible.
        self.assertNotEqual(10 % 7, 0)
        self.assertEqual(target % image, 0)
        self.assertEqual(int(item["answers"][0]), image * 6)
        # Construct a witness between additive cyclic groups.
        counts = [0] * target
        for k in range(image * 6):
            counts[k * (target // image) % target] += 1
        self.assertEqual(counts.count(0), empty)
        self.assertEqual(counts.count(6), image)

    def test_abstract_algebra_prompts_fix_composition_and_dihedral_conventions(self):
        item = practice("math-symmetry", "maps")
        self.assertEqual(item["task"].count(r"\circ"), 2)
        f = lambda n: 3 * n - 1
        g = lambda n: n + 4
        self.assertEqual([str(f(g(2)) - g(f(2)))], item["answers"])
        self.assertNotEqual(f(2) * g(2) - g(2) * f(2), int(item["answers"][0]))
        for name in ("products", "conjugation"):
            self.assertIn("right to left", practice("math-symmetry", name)["task"])
        item = self.review["math-symmetry:quotient-product"]
        self.assertIn("order $12$", item["task"])
        # In a four-step rotation quotient every reflection and two rotations square to 1.
        self.assertEqual(int(item["answers"][0]), sum(
            (k + sign * k) % 4 == 0 for k in range(4) for sign in (-1, 1)))

    def test_equal_fractions_do_not_fail_a_probability_or_ratio(self):
        # Exercise 50/200 and 0.25 represent the same site occupancy.
        for item, fraction in [
            (self.review["materials-cells:holes"], Fraction(50, 200)),
            (practice("physics-cosmology", "rotation"), 3 * Fraction(80, 100) ** 2),
            (practice("data-logit", "loss"), Fraction(3, 4) * Fraction(4, 5)),
        ]:
            self.assertIn(str(fraction), item["answers"])
            self.assertIn(str(float(fraction)), item["answers"])
