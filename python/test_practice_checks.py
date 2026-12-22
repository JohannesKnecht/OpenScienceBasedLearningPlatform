"""Small original cases exercising both learner catalog formats."""
from copy import deepcopy
import unittest

from osblp.practice_checks import inspect


def degree(prompt, answer="4", *, example=None, step="", review=None, answers=None):
    unit = {"id": "window", "task": prompt, "answers": answers or [answer]}
    if example is not None:
        unit["tutorial"] = {"prompt": example, "steps": [[step, "Count all groups once."]]}
    if review is not None:
        unit["review"] = {"task": review, "answers": [answer]}
    return {"degreeModules": [{"id": "model", "units": [unit]}]}


def intro(prompt, options, *, worked="Estimate the total.", extra=None):
    test = {"prompt": prompt, "id": "item-1", "skillId": "count",
            "options": options, "correctAnswer": options[-1]}
    bank = {"type": "lesson-check", "items": [test]}
    if extra:
        bank = {"type": "review", "items": [test], "application": {
            "id": "free", "skillId": "count", "prompt": extra, "acceptedAnswers": ["42"],
        }}
    return {"modules": [{"id": "sets", "courseId": "counting"}],
            "lessons": [{"id": "sums", "moduleId": "sets", "skillIds": ["count"],
                         "workedExamples": [{"prompt": worked, "steps": [], "trace": [
                             {"result": "6 × 7 = 42", "alternative": "8 × 8 = 64"}]}]}],
            "assessments": [{"type": "diagnostic", "items": [test]}, bank]}


def rules(doc):
    return [row["rule"] for row in inspect(doc)]


class PracticeChecks(unittest.TestCase):
    def test_signed_gap_must_name_subtraction_order_in_an_unaided_prompt(self):
        prompt = "Predicted recall is 85 percent. Of forty items 28 are later recalled. "
        cue = "Find the signed gap in percentage points."
        self.assertIn("subtraction-order", rules(degree(prompt + cue, "15")))
        self.assertIn("subtraction-order", rules(degree("First-year scores were 60 and 80. " + cue)))
        self.assertIn("subtraction-order", rules(degree("Estimate recall.", review=prompt + cue)))
        for text in ("Enter the signed gap, predicted minus observed.",
                     "Find the signed difference (forecast − observed).",
                     "Find the absolute difference in percentage points.",
                     "Which signed gap was reported as zero?"):
            self.assertNotIn("subtraction-order", rules(degree(prompt + text)))

    def test_percentage_points_are_distinct_from_decimal_probabilities(self):
        self.assertIn("percentage-scale", rules(degree("Enter the decline in percentage points as a decimal.")))
        for cue in ("Enter the decline in percentage points as a number.",
                    "Enter the probability as a decimal.",
                    "Give percentage points rounded to one decimal place."):
            self.assertNotIn("percentage-scale", rules(degree(cue)))

    def test_degree_node_and_pure_repeated_run(self):
        doc = degree("Find one quarter of 16.", example="Find one quarter of 16.")
        snapshot = deepcopy(doc)
        row, = inspect(doc)
        self.assertEqual((row["course"], row["node"], row["rule"]),
                         ("model", "model:window", "exercise-repeated"))
        self.assertIn("quarter", row["evidence"])
        self.assertTrue(row["repair"])
        self.assertEqual([row], inspect(doc))
        self.assertEqual(snapshot, doc)

    def test_same_prompt_after_delay(self):
        self.assertEqual(rules(degree("What is $2 + 2$?", review="What is 2 + 2?")),
                         ["exercise-repeated"])

    def test_word_number_swap_and_new_decision(self):
        first = "Three wagons carry four boxes each. How many boxes travel?"
        self.assertEqual(rules(degree(first, review="Six wagons carry five boxes each. How many boxes travel?")),
                         ["exercise-number-swap"])
        self.assertEqual(rules(degree(first, review="Six wagons carry 30 boxes in equal loads. How many per wagon?")), [])

    def test_changed_operator_or_sign_changes_task(self):
        for question, answer in (("What is 8 - 3?", "5"), ("What is -8 + 3?", "-5"), ("What is 8 / 3?", "8/3")):
            with self.subTest(question=question):
                self.assertEqual(rules(degree(question, answer, example="What is 5 + 2?")), [])

    def test_only_correct_trace_and_item_use_own_skill(self):
        doc = intro("Which is even?", ["7", "8"], extra="Calculate $6 \\times 7$.")
        row, = inspect(doc)
        self.assertEqual((row["course"], row["node"], row["rule"]),
                         ("counting", "sums", "worked-result-exposed"))
        self.assertIn("free", row["evidence"])
        app = doc["assessments"][-1]["application"]
        app.update(prompt="Calculate 8 × 8.", acceptedAnswers=["64"])
        self.assertEqual(inspect(doc), [])
        app.update(prompt="Calculate 40 + 2.", acceptedAnswers=["42"])
        self.assertEqual(inspect(doc), [])

    def test_shared_answer_without_shared_computation(self):
        kw = {"example": "Estimate the box count.", "step": "The number is 3 + 1 = 4."}
        self.assertEqual(rules(degree("Evaluate 3 + 1.", **kw)), ["worked-result-exposed"])
        self.assertEqual(rules(degree("Evaluate 2 + 2.", **kw)), [])
        self.assertEqual(rules(degree("What number plus one gives 4?", **kw)), [])

    def test_only_a_matching_answer_hint(self):
        self.assertEqual(rules(degree("How many remain? The answer is 4.")), ["answer-in-prompt"])
        self.assertEqual(rules(degree("How many remain? The answer is 5.")), [])

    def test_review_needs_local_givens(self):
        self.assertEqual(rules(degree("Count the boxes.", review="Using the diagram above, find the total.")),
                         ["exercise-external-reference"])
        self.assertEqual(rules(degree("Two rows have the same height. Find twice the height of 2 cm.")), [])

    def test_distinct_looking_equivalent_choices(self):
        doc = intro("How much remains?", ["0.25", "0.5", "$\\frac{1}{4}$"])
        self.assertEqual(rules(doc), ["choice-same-value"])
        self.assertEqual(rules(intro("Which total?", ["12", "13", "12"])), ["choice-duplicate"])

    def test_printed_format_and_fraction_request_matter(self):
        self.assertEqual(rules(intro("What does Python display for print(8 / 2)?", ["4", "4.0"])), [])
        self.assertEqual(rules(intro("Which is the reduced fraction?", ["6/8", "3/4"])), [])
        self.assertEqual(rules(intro("Choose a sum.", ["3+2", "7+3"], worked="Choose a sum.")), [])

    def test_branch_and_equation_constraints(self):
        for prompt in ("Solve x² = 16.", "Find x if x+y=4.", "Solve $x^2=-1$ over the reals.",
                       "Solve for x, x-y=4. Enter x."):
            with self.subTest(prompt=prompt):
                self.assertEqual(rules(degree(prompt)), ["equation-domain"])
        self.assertEqual(rules(degree("Solve x² = 0.", "0")), [])
        for prompt in ("Find the positive solution of x²=16.",
                       "Find x if x+y=4 and y=0.", "Solve x²=16 for x ≥ 0."):
            with self.subTest(prompt=prompt):
                self.assertEqual(rules(degree(prompt)), [])
        self.assertEqual(rules(degree("Solve x² = 16.", "±4")), [])
        self.assertEqual(rules(degree("Solve x² = -1.", "no real solution")), [])

    def test_impossible_or_unconstrained_equation(self):
        for prompt in ("Solve x + 3 = x.", "Find x when x − 0 = x.", "Solve x²=x."):
            with self.subTest(prompt=prompt):
                self.assertEqual(rules(degree(prompt)), ["equation-domain"])
        self.assertEqual(rules(degree("Solve x + 3 = 7.")), [])

    def test_arithmetic_witness_and_rewording(self):
        row, = inspect(degree("Compute 8 × 3.", "23"))
        self.assertEqual(row["rule"], "arithmetic-key")
        self.assertIn("24", row["evidence"])
        self.assertEqual(rules(degree("Evaluate 9 / 4.", "2.25")), [])
        self.assertEqual(rules(degree("Evaluate 8 / 3.", "2.67")), [])
        self.assertEqual(rules(degree("Compute 8 + 4.", "12", example="What is 8+4?")),
                         ["exercise-repeated"])

    def test_numeric_zero_division(self):
        self.assertEqual(rules(degree("Calculate 6 ÷ 0.")), ["division-by-zero"])
        self.assertEqual(rules(degree("Calculate 6 ÷ 0.", "undefined")), [])
        self.assertEqual(rules(degree("Calculate 0 ÷ 6.", "0")), [])

    def test_policy_requires_distinct_witnesses(self):
        tail = " Enter the total number of page faults."
        row, = inspect(degree("Two empty frames. Read pages A,B,A,C,A in order." + tail))
        self.assertEqual(row["rule"], "replacement-policy")
        self.assertIn("4 page faults", row["evidence"])
        self.assertIn("yields 3", row["evidence"])
        self.assertEqual(rules(degree("Two empty frames. Read pages A,B,A." + tail)), [])
        self.assertEqual(rules(degree("Two empty frames use FIFO. Read pages A,B,A,C,A." + tail)), [])

    def test_marginal_information_alone(self):
        row, = inspect(degree(r"Given $P(A)=0.4$ and $P(B)=0.7$. Find $P(A\cap B)$.", "0.28"))
        self.assertEqual(row["rule"], "joint-dependence")
        self.assertIn("1/10", row["evidence"])
        self.assertIn("2/5", row["evidence"])
        for prompt in ("Given P(A)=0 and P(B)=0.7. Find P(A∩B).",
                       "Independent events have P(A)=0.4 and P(B)=0.7. Find P(A∩B)."):
            self.assertEqual(rules(degree(prompt)), [])

    def test_implicit_coefficient_convention(self):
        stem = "In saturation, an NMOS has K=5 mA/V² and overdrive 2 V. "
        self.assertEqual(rules(degree(stem + "Find the current.")), ["device-coefficient-convention"])
        self.assertEqual(rules(degree(stem + "Use $I_D=K V^2/2$. Find the current.")), [])

    def test_inconsistent_start_and_end(self):
        stem = "A switch starts off. It toggles three times and ends off. "
        self.assertEqual(rules(degree(stem + "Enter the state after one toggle.")), ["toggle-premise"])
        self.assertEqual(rules(degree(stem + "Is this possible?")), [])
        self.assertEqual(rules(degree(stem.replace("three", "four"))), [])

    def test_fraction_need_not_be_entered_as_a_decimal_without_instruction(self):
        prompt = "Of sixteen places four are full. Enter the fraction occupied."
        self.assertEqual(rules(degree(prompt, "0.25")), ["fraction-answer-form"])
        self.assertEqual(rules(degree(prompt, answers=["0.25", "1/4"])), [])
        self.assertEqual(rules(degree(prompt + " Give two decimals.", "0.25")), [])


if __name__ == "__main__":
    unittest.main()


class ReusedDecisions(unittest.TestCase):
    def repeated(self, first, second, *, cross=False, multiple_choice=False):
        if multiple_choice:
            doc = intro(first, ["1", "3", "7"])
            test = deepcopy(doc["assessments"][1])
            test["items"][0].update(skillId="next", id="item-2", prompt=second,
                                    options=["0", "7", "cannot tell"])
            doc["lessons"].append(dict(id="next", skillIds=["next"], moduleId="sets"))
            doc["assessments"].append(test)
        else:
            doc = degree(first)
            unit = degree(second)["degreeModules"][0]["units"][0]
            unit["id"] = "next"
            if cross:
                doc["degreeModules"].append(dict(id="other", units=[unit]))
            else:
                doc["degreeModules"][0]["units"].append(unit)
        return inspect(doc)

    def test_same_limit_with_different_notation_and_distractors(self):
        rows = self.repeated("What is the limit of (x² − 25)/(x − 5) as x approaches 5?",
                             "As x approaches five, what does $(x^2-25)/(x-5)$ approach?",
                             multiple_choice=True)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["rule"], "decision-reused")
        self.assertIn("sums", rows[0]["evidence"])

    def test_new_limit_point_direction_or_target_is_an_independent_problem(self):
        for changed in ("As x approaches four, what does $(x^2-25)/(x-5)$ approach?",
                        "As x approaches five from below, what does $(x^2-25)/(x-5)$ approach?",
                        "As x approaches five, what does $(x^2+25)/(x-5)$ approach?",
                        "If a finite limit exists as x approaches 5, find b for $(x^2-b)/(x-5)$."):
            with self.subTest(changed=changed):
                self.assertEqual(self.repeated(
                    "What is the limit of (x² − 25)/(x − 5) as x approaches 5?", changed), [])

    def test_identical_prompt_in_two_units_and_other_course_control(self):
        task = "A bag contains seven red tiles and two blue tiles. What fraction is red?"
        rows = self.repeated(task, task)
        self.assertEqual([(r["rule"], r["node"]) for r in rows], [("decision-reused", "model:next")])
        self.assertEqual(self.repeated(task, task, cross=True), [])

    def test_short_multiple_choice_prompt_can_depend_entirely_on_its_options(self):
        self.assertEqual(self.repeated("Which is even?", "Which is even?", multiple_choice=True), [])

    def test_practice_and_review_in_separate_lessons_are_checked(self):
        prompt = "Six pairs of laces cost eight coins. How many coins pay for nine pairs?"
        doc = degree(prompt, "12")
        other = degree("How many laces in two pairs?", review=prompt)["degreeModules"][0]["units"][0]
        other["id"] = "other"
        doc["degreeModules"][0]["units"].append(other)
        self.assertIn("decision-reused", rules(doc))
