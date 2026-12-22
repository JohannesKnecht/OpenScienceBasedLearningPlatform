"""Small regressions for the authored lesson that precedes a worked example."""
import unittest

from osblp.course_quality import delayed_practice_flags, teaching_flags


class DelayedPracticeTests(unittest.TestCase):
    def setUp(self):
        self.row = {"id": "graph:walk", "tutorial": {"prompt": "Find a walk of length 3."},
                    "task": "Count all paths of length 4."}

    def test_expanding_a_lesson_requires_a_fresh_problem(self):
        self.assertEqual(list(delayed_practice_flags([{"id": self.row["id"]}], {})), [])
        variants = {"other:walk": {"task": "Identify the end vertex."}}
        issue, = delayed_practice_flags([self.row], variants)
        self.assertEqual(issue["unit"], "graph:walk")
        self.assertIn("no separate", issue["check"])

    def test_rejects_number_swaps_in_both_guided_and_independent_questions(self):
        for task in ("Find a walk of length 5.", "Count all paths of length 12."):
            with self.subTest(task=task):
                issue, = delayed_practice_flags([self.row], {"graph:walk": {"task": task}})
                self.assertIn("numbers", issue["check"])

    def test_review_cannot_require_a_hidden_convention(self):
        for task in ("In the stated BM25 convention, what contribution does this give?",
                     "Apply the method from the example. Give the signed multiplier.",
                     "Using the same signs as before, which direction is positive?"):
            with self.subTest(task=task):
                issue, = delayed_practice_flags([self.row], {"graph:walk": {"task": task}})
                self.assertIn("assumptions", issue["check"])

    def test_changed_question_can_use_the_same_numbers(self):
        task = "A path of length 4 exists. How many different vertices must it visit?"
        self.assertEqual(list(delayed_practice_flags([self.row], {"graph:walk": {"task": task}})), [])


def lesson():
    return dict(
        id="pool", objective="Compare a local peak with the largest value anywhere.",
        introduction="Can a bright point move without changing the report?",
        definitions=[dict(term="Max pooling", meaning="Keep the largest value in each window.",
                          question="What does max pooling retain in each window?", answer="The largest value.")],
        explanation=[
            "Move a fixed window over the row. At each stop keep just the highest reading.",
            "A peak crossing into another window can change which reading wins there."
        ],
        example=dict(
            prompt="Pool the row $[1,6,2,4]$ in pairs.",
            steps=["Six beats one in the first pair.", "Four is the larger of the last two values."],
            trace=[
                dict(instruction="Find the first maximum.", label="Left result", result="6", alternative="1"),
                dict(instruction="Compare the next pair.", label="Right result", result="4", alternative="2"),
            ],
        ),
        practice=[], diagnostic={"prompt": "Choose the strongest signal."},
        review={"prompt": "Which pair lost its peak?"}, application={"prompt": "Find the missing peak."},
    )


class TeachingSections(unittest.TestCase):
    def assert_issue(self, row, field, check):
        flags = list(teaching_flags([row]))
        self.assertTrue(any(f.get("lesson") == row["id"] and f.get("field") == field
                            and check in f["check"] for f in flags), flags)

    def test_one_lead_in_is_not_a_lesson_even_with_decimal_points_and_code(self):
        row = lesson()
        row["explanation"] = ["Try `image.pool()` at $0.5$ on this example."]
        self.assert_issue(row, "explanation", "teach")

    def test_copied_worked_solution_and_question_cannot_stand_in_for_teaching(self):
        row = lesson()
        example = row["example"]
        for text in [[example["prompt"], *example["steps"]],
                     [row["introduction"], row["definitions"][0]["meaning"]],
                     ["Let us try it.", " ".join(example["steps"]).upper()],
                     ["Which pixels matter?", "What would you predict?"]]:
            with self.subTest(text=text):
                row["explanation"] = text
                self.assert_issue(row, "explanation", "teach")

    def test_repeated_filler_or_numeric_clones_do_not_add_teaching(self):
        row = lesson()
        row["explanation"] = ["Find the peak in 3 readings.", "Find the peak in 7 readings."]
        self.assert_issue(row, "explanation", "teach")

    def test_concise_teaching_in_one_paragraph_still_works(self):
        row = lesson()
        for paragraph in ["Keep each pair’s maximum. Swapping the pair preserves that value.",
                          "Step right by $+2$. Step right by $-2$ to return.",
                          "The upper bound is $x+h$. The lower bound is $x-h$."]:
            with self.subTest(paragraph=paragraph):
                row["explanation"] = [paragraph]
                self.assertEqual(list(teaching_flags([row])), [])

    def test_prediction_needs_a_reason_beyond_its_own_result_or_action(self):
        row = lesson()
        for bad in ["6", "The answer is $6$.", "Correct result: 6.", "Find the first maximum.", "Left result: 6."]:
            with self.subTest(bad=bad):
                row["example"]["steps"][0] = bad
                self.assert_issue(row, "example.steps:1", "reason")

    def test_prediction_choices_differ_by_more_than_math_delimiters(self):
        row = lesson()
        row["example"]["trace"][1]["alternative"] = "$4$"
        self.assert_issue(row, "example.trace:2", "choices")

    def test_a_repeated_step_cannot_pad_out_the_guided_trace(self):
        row = lesson()
        for field in ("steps", "trace"):
            row["example"][field][1] = row["example"][field][0]
        self.assert_issue(row, "example.trace:2", "repeated")

    def test_do_not_collapse_opposite_signs_or_case_sensitive_names(self):
        row = lesson()
        row["example"]["trace"][0].update(result="$-6$", alternative="$6$")
        row["example"]["trace"][1].update(result="`A`", alternative="`a`")
        self.assertEqual(list(teaching_flags([row])), [])

    def test_a_named_definition_cannot_be_its_own_recall_answer(self):
        row = lesson()
        row["definitions"][0]["answer"] = "Max pooling."
        self.assert_issue(row, "definitions:1", "answer")

    def test_asking_for_the_term_without_leaking_it_is_valid(self):
        row = lesson()
        row["definitions"][0].update(question="Which pooling rule keeps each window’s largest value?",
                                     answer="Max pooling.")
        self.assertEqual(list(teaching_flags([row])), [])

    def test_implicit_answer_uses_the_definition_when_it_is_short(self):
        row = lesson()
        row["definitions"][0].pop("answer")
        self.assertEqual(list(teaching_flags([row])), [])

    def test_teaching_a_formal_name_without_a_card_needs_review(self):
        row = lesson()
        row["definitions"] = []
        row["explanation"] = ["This operation is called max pooling. It retains each window’s largest value."]
        self.assert_issue(row, "definitions", "card")

    def test_a_practice_lesson_can_reuse_known_terms_without_new_cards(self):
        row = lesson()
        row["definitions"] = []
        self.assertEqual(list(teaching_flags([row])), [])


if __name__ == "__main__":
    unittest.main()
