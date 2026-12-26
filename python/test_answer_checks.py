"""Recalculated keys: accept equal values and reject anything unsafe, stale or merely close."""
from unittest import TestCase

from osblp.answer_checks import agrees, audit, evaluate, mismatch, stamp


def catalog(answers=("20",), task="Five rows of four tiles. How many?"):
    return {"degreeModules": [{"id": "count", "units": [
        {"id": "rows", "task": task, "answers": list(answers),
         "review": {"task": "Eight tiles in two rows. How many each?", "answers": ["4"]}}]}]}


class AnswerCheckTests(TestCase):
    def test_exact_arithmetic_and_rounding(self):
        self.assertIsNone(mismatch("1/3+1/6", ["0.5", "1/2"]))
        self.assertIsNone(mismatch({"expr": "2/3", "places": 2}, ["0.67"]))
        self.assertIsNotNone(mismatch({"expr": "2/3", "places": 2}, ["0.66"]))
        self.assertIsNotNone(mismatch("2/3", ["0.67"]))
        self.assertIsNone(mismatch("comb(6,2)", ["15"]))

    def test_every_accepted_form_must_agree(self):
        self.assertIn("21", mismatch("5*4", ["20", "21"]))

    def test_a_number_may_also_be_spelled_with_a_word_a_unit_or_a_comma(self):
        for rule, answers in (("2", ["2", "two", "2 pages"]), ("1024", ["1024", "1,024", "1024 bytes"]), ("5/2", ["2.5", "2,5"]),
                              ("6/25", ["0.24", "24%"]), ("9.81", ["9.81", "9.81 m/s^2"]), ("15", ["15", "15 °C"])):
            self.assertIsNone(mismatch(rule, answers), answers)
        for answers in (["two"], ["2", "three"], ["2", "3 pages"], ["2", "2 of 5"], ["2", "a few"]):
            self.assertIsNotNone(mismatch("2", answers), answers)

    def test_other_notations_of_the_same_number_are_read(self):
        for rule, answers in (("10000", ["10000", "10 000", "ten thousand"]), ("57", ["57", "fifty-seven"]), ("-40", ["-40", "minus 40", "- 40"]),
                              ("5/1000000", ["0.000005", "5e-6", "5*10^-6"]), ("13", ["13", "x = 13", "step 13"]), ("63/32", ["63/32", "1 31/32"]),
                              ("0x74", ["116", "0x74"]), ("1010", ["1010", "1 0 1 0"]), ("7", ["7", "seven bits"]), ("round(2/3,3)", ["0.667", "2/3"])):
            self.assertIsNone(mismatch(rule, answers), answers)
        for rule, answers in (("6", ["6", "step 7"]), ("round(2/3,3)", ["0.667", "3/4"]), ("5/1000000", ["0.000005", "5e-5"]), ("7", ["7", "eight bits"])):
            self.assertIsNotNone(mismatch(rule, answers), answers)

    def test_exact_forms_prefixes_and_names_of_fractions_are_read(self):
        for rule, answers in (("exp(-1)-exp(-3)", ["e^-1-e^-3", "e^(-1)-e^(-3)", "0.3180923728035784"]), ("8*exp(-3)", ["8e^-3", "8e^{-3}"]),
                              ("3*pi/4", ["3pi/4", "3π/4"]), ("1024", ["2^10"]), ("sqrt(2)/2", ["sqrt(2)/2", "√2/2"]), ("3*log(2)", ["3ln(2)"]),
                              ("1100", ["1100", "1100 Hz", "1.1 kHz"]), ("0.002", ["0.002", "2 ms"]), ("100", ["100", "100 1/s"]), ("1/4", ["0.25", "one fourth", "a quarter"]),
                              ("2/3", ["2/3", "two thirds"]), ("4000000", ["4000000", "4 million", "four million"])):
            self.assertIsNone(mismatch(rule, answers), answers)
        for rule, answers in (("8*exp(-3)", ["8e^3"]), ("8*exp(-3)", ["8e-3"]), ("3*pi/4", ["pi/4"]), ("1024", ["2^11"]), ("1100", ["1100", "1.1 MHz"]),
                              ("1/4", ["0.25", "one third"]), ("100", ["100", "1/s"]), ("2", ["2", "e"])):
            self.assertIsNotNone(mismatch(rule, answers), answers)

    def test_an_answer_with_several_parts_is_compared_part_by_part(self):
        for rule, answers in (("(3*5+8, 3*(5+8))", ["23, 39", "23,39", "23 and 39", "(23, 39)", "23 39"]), ("[1,2]+[4-1]", ["1, 2, 3"]),
                              ("(12, 3)", ["12, 3", "12 ms, 3 ms", "n=12, p=3"]), ("['A','B']", ["A, B", "A and B"]), ("sorted({1,2,4}-{2})", ["1, 4"]), ("(0, 1023)", ["0 to 1023"]),
                              ("(exp(-1), 2)", ["e^-1, 2"]), ("(3, -6)", ["3-6j", "3 - 6j", "3, -6"]), ("(1/5, 17/10)", ["0.2π, 1.7π"])):
            self.assertIsNone(mismatch(rule, answers), answers)
        for answers in (["23, 40"], ["39, 23"], ["23"], ["23, 39, 1"], ["23, 39", "23, 38"]):
            self.assertIsNotNone(mismatch("(3*5+8, 3*(5+8))", answers), answers)

    def test_a_text_may_be_spelled_with_an_article_or_without_its_commas(self):
        self.assertIsNone(mismatch("['none','backup'][1]", ["backup", "the backup"]))
        self.assertIsNone(mismatch("'L'+'MK'", ["LMK", "L M K", "L, M, K", "L->M->K"]))
        for value, answers in (("i<=n", ["i ≤ n"]), ("3x^2", ["3*x^2", "3·x^2"]), ("e^(-t)-e^(-2t)", ["e^(-1t)-e^(-2t)"]), ("two-way", ["two way"])):
            self.assertIsNone(mismatch(f"'{value}'", answers), answers)
        self.assertIsNotNone(mismatch("'e^(-2t)'", ["e^(2t)"]))
        self.assertIsNone(mismatch("format(271, '04X')", ["010F"]))
        for answers in (["backup", "not backup"], ["backup", "copy"]):
            self.assertIsNotNone(mismatch("'backup'", answers), answers)

    def test_the_reply_of_a_reader_keeps_the_point_inside_a_number(self):
        for reply, accepted in (("0.06", ".06"), ("5.", "5"), ("37.0.", "37"), ("x = 0.5.", "x=0.5"), ("1,000", "1000"), ("$2^3$", "2^3"), ("It is so.", "it is so")):
            self.assertTrue(agrees(reply, [accepted]), reply)
        for reply, accepted in (("1.5", "15"), ("0.6", ".06"), ("3.14", "314"), ("x = 0.5", "x=05"), ("x=2.5", "x=25"), ("0", "none")):
            self.assertFalse(agrees(reply, [accepted]), reply)
        for reply, accepted in (("3", "Three."), ("twelve", "12"), ("1", "Once."), ("twice", "2")):
            self.assertTrue(agrees(reply, [accepted]), reply)
        # Python shows 3.0 and not 3.
        for reply, accepted, same in (("3", ["3.0"], False), ("3.0", ["3.0"], True), ("3", ["3.0", "3"], True), ("0.5", ["0.50", ".5"], True), ("5.00", ["5"], True)):
            self.assertEqual(same, agrees(reply, accepted), (reply, accepted))

    def test_bits_and_slices(self):
        self.assertEqual((0b1000, 0b1110, 40), evaluate("(12 & 10, 12 | 10, 5 << 3)"))
        self.assertEqual("bc", evaluate("'abcd'[1:3]"))
        self.assertEqual(-1, evaluate("(-1)**20001"))
        for text in ("1 << 10**9", "9**9**9", "'a'*10**9", "[1]*10**9"):
            with self.subTest(text), self.assertRaises(ValueError):
                evaluate(text)

    def test_unsafe_or_unbounded_expressions_do_not_run(self):
        for text in ("__import__('os')", "(1).real", "open('x')", "9**9**9", "sum(1 for a in range(10**9))"):
            with self.subTest(text), self.assertRaises(ValueError):
                evaluate(text)

    def test_a_manual_record_needs_a_reason(self):
        self.assertIsNotNone(mismatch({"manual": "ok"}, ["yes"]))
        self.assertIsNone(mismatch({"manual": "The listed graph has a cycle A B C."}, ["yes"]))

    def test_changed_prompt_reopens_the_check(self):
        doc = catalog()
        record = {"count:rows/practice": {"stamp": stamp(doc["degreeModules"][0]["units"][0]), "check": "5*4"}}
        self.assertEqual([], audit(doc, record)["issues"])
        self.assertEqual(1, audit(doc, record)["recalculated"])
        self.assertIn("changed", audit(catalog(task="Six rows of four tiles?"), record)["issues"][0]["issue"])
        self.assertIn("Unknown", audit(doc, {"count:gone/practice": {}})["issues"][0]["issue"])
        wrong = {"count:rows/practice": {**record["count:rows/practice"], "check": "5+4"}}
        self.assertEqual("Recalculated 9, found 20", audit(doc, wrong)["issues"][0]["issue"])
