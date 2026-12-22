"""Public regression examples for conventions that change the answer in Linear Algebra I."""
from pathlib import Path
import json
import unittest

CONTENT = Path(__file__).resolve().parents[1] / "content"


def read(relative_path):
    return json.loads((CONTENT / relative_path).read_text(encoding="utf-8"))


class LinearAlgebraRegression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        manifest = read("workspace.json")
        course = next(c for c in manifest["courses"] if c["id"] == "linear-algebra")
        cls.lessons = {row["id"]: row for mod in course["modules"] for row in read(mod["file"])}
        cls.applications = read(manifest["applications"])

    def test_coefficient_order_changes_degree_and_written_solution(self):
        def degree(coefficients):
            return max(i for i, x in enumerate(coefficients) if x)

        given = [3, 0, -1, 0, 0]
        self.assertEqual((degree(given), degree(given[::-1])), (2, 4))
        degree_item = self.lessons["la-polynomials"]["practice"][2]
        self.assertIn("increasing order of exponent", degree_item["prompt"])
        self.assertEqual(degree_item["choices"][0], "Two")
        p, q = (1, 3, 2), (-1, 4, 1)
        # Reversing the coefficient order changes which term must disappear.
        self.assertEqual([sum(p) - p[i] / q[i] * sum(q) for i in (2, 0)], [-2, 10])
        written = self.applications["la-polynomials"]
        self.assertIn("order $1,t,t^2$", written["prompt"])
        self.assertIn("-2", written["acceptedAnswers"])

    def test_complex_conventions_and_real_congruences(self):
        value = 2 + 1j
        self.assertEqual((-1j * value, 1j * value), (1 - 2j, -1 + 2j))
        item = self.lessons["la-complex"]["practice"][1]
        self.assertIn("linear in its second input", item["prompt"])
        self.assertEqual(item["choices"][0], "$1-2i$")
        # Multiplication by i has unit length and changes the bilinear score x*x.
        self.assertEqual(abs(1j), 1)
        self.assertEqual(1j * 1j, -1)
        item = self.lessons["la-axis"]["practice"][2]
        self.assertIn("real symmetric form", item["prompt"])
        self.assertIn("orthonormal basis", item["prompt"])

    def test_coordinate_conversion_direction(self):
        # For basis (2) in one real dimension, converting label 3 gives 6.
        # Reading the label of the standard coordinate 3 instead gives 1.5.
        self.assertNotEqual(2 * 3, 3 / 2)
        lesson = self.lessons["la-change"]
        for item in (lesson["practice"][1], lesson["review"], lesson["diagnostic"]):
            self.assertIn("columns", item["prompt"])
            self.assertIn("standard coordinates", item["prompt"])
        self.assertEqual(lesson["diagnostic"]["choices"][0], "$P_B^{-1}$")

    def test_zero_only_fiber_requires_linearity(self):
        # Squared length on R^4 vanishes only at zero but maps opposites to the same scalar.
        def squared_length(v):
            return sum(x*x for x in v)

        self.assertEqual(squared_length((0, 0, 0, 0)), 0)
        self.assertEqual(squared_length((1, 0, 0, 0)), squared_length((-1, 0, 0, 0)))
        self.assertIn("linear map", self.lessons["la-rank"]["diagnostic"]["prompt"])

    def test_complete_jordan_basis_and_powers(self):
        # A third chain would also contribute to the nullity of the cube.
        for lengths, expected in (((4, 2), 5), ((4, 2, 1), 6)):
            self.assertEqual(sum(min(length, 3) for length in lengths), expected)
        item = self.lessons["la-chains"]["practice"][2]
        self.assertIn("exactly two Jordan chains", item["prompt"])
        self.assertEqual(item["choices"][0], "Five")
        self.assertIn("upper triangular Jordan block", self.lessons["la-jordan"]["review"]["prompt"])

    def test_reduced_rows_are_fixed_by_the_row_space(self):
        # RREF pivots at positions 1 and 2 prescribe a=0, b=1 for its second row.
        def row(a, b):
            return a, b, 3*a - 2*b, 5*b

        self.assertEqual(row(0, 1)[2], -2)
        self.assertIn("-2", self.applications["la-unique"]["acceptedAnswers"])
        self.assertIn("la-subspaces", self.lessons["la-unique"]["prerequisites"])
        self.assertIn("la-pivots", self.lessons["la-unique"]["prerequisites"])
