"""Small repairs and counterexamples for the two learner-facing formats."""
from copy import deepcopy
import unittest

from osblp.lesson_checks import inspect


def course():
    unit = {
        "id": "distance", "lesson": "Speed tells how much distance is covered per hour.",
        "tutorial": {
            "prompt": "A cart goes four kilometres each hour for two hours. How far?",
            "insight": "At constant speed, count one equal distance for each hour.",
            "steps": [
                ["Read four kilometres per hour.", "The question gives the distance in one hour."],
                ["Multiply four by two.", "There are two equal trips of four kilometres."],
            ],
            "check": "Dividing eight kilometres by two hours recovers the original speed.",
        },
        "task": "A cart goes 3 kilometres each hour for 4 hours. How far?",
        "solution": "It covers $3(4)=12$ kilometres.", "cards": [],
        "review": {"task": "Which speed covers 18 kilometres in three hours?",
                   "solution": "Divide 18 by three to find six kilometres per hour."},
    }
    module = dict(id="travel", requires=[], units=[unit], cards=[], lesson="Distances add.",
                  task="Find the distance.", solution="Use both trips.")
    doc = dict(modules=[], lessons=[], assessments=[], courses=[], degreeModules=[module])
    return doc, unit


def introductory():
    lesson = {
        "id": "rate", "moduleId": "motion", "skillIds": ["rate-skill"],
        "prerequisiteSkillIds": [],
        "definitions": [{"term": "Speed", "meaning": "Distance travelled per unit time."}],
        "sections": [{"body": ["How far can a cart go?", "Each hour adds the same distance at constant speed."]}],
        "workedExamples": [{
            "prompt": "Three hours at 6 kilometres per hour. How far?",
            "steps": ["Each equal hour contributes six.", "The trip has three such hours."],
            "trace": [
                {"instruction": "Read the speed.", "result": "6", "alternative": "3"},
                {"instruction": "Multiply by three.", "result": "18", "alternative": "9"},
            ],
        }],
    }
    item = dict(id="journey", skillId="rate-skill", prompt="How far in two hours at walking speed?",
                explanation="Two hours means twice the hourly distance.")
    doc = dict(modules=[dict(id="motion", courseId="science")], courses=[dict(id="science")],
               lessons=[lesson], assessments=[dict(id="test", type="lesson-check", items=[item])])
    return doc, lesson


def run(doc, terms=()):
    return inspect(doc, {"concepts": list(terms)})


def rules(doc, terms=()):
    return {f["rule"] for f in run(doc, terms)}


class TestLessonChecks(unittest.TestCase):
    def test_short_explanations_and_specific_reasons_are_valid(self):
        for doc, _ in [course(), introductory()]:
            before = deepcopy(doc)
            self.assertEqual(run(doc), [])
            self.assertEqual(doc, before)

    def test_a_topic_heading_and_formula_do_not_explain_a_decision(self):
        doc, unit = course()
        unit["lesson"] = "This lesson covers speed. Apply the formula."
        unit["tutorial"]["insight"] = "$d=vt$"
        self.assertIn("lesson-no-explanation", rules(doc))
        unit["tutorial"]["primer"] = "Each hour adds one equal distance when the speed stays fixed."
        self.assertNotIn("lesson-no-explanation", rules(doc))

    def test_intro_definitions_and_openers_do_not_replace_explanation(self):
        doc, lesson = introductory()
        lesson["sections"][0]["body"] = ["What is speed?", "Distance travelled per unit time."]
        row, = run(doc)
        self.assertEqual((row["course"], row["node"], row["rule"]),
                         ("science", "rate", "lesson-no-explanation"))
        self.assertIn("speed", row["evidence"])
        self.assertTrue(row["repair"])

    def test_echoes_and_generic_reasons(self):
        doc, unit = course()
        step = unit["tutorial"]["steps"][1]
        step[1] = "This is correct."
        unit["tutorial"]["check"] = step[0]
        self.assertEqual(rules(doc), {"lesson-check-echo", "lesson-step-reason"})
        doc, lesson = introductory()
        lesson["workedExamples"][0]["steps"][1] = "18."
        self.assertEqual(rules(doc), {"lesson-step-reason"})

    def test_read_instruction_can_give_real_evidence(self):
        doc, unit = course()
        unit["tutorial"]["check"] = "Read the two distances aloud. Adding four and four gives eight."
        unit["tutorial"]["steps"][0][1] = "Read the first value, four. It belongs to one hour."
        self.assertEqual(run(doc), [])

    def test_missing_trace_exposes_the_incomplete_move(self):
        doc, lesson = introductory()
        lesson["workedExamples"][0]["trace"].pop()
        self.assertIn("lesson-example-gap", rules(doc))

    def test_compact_lesson_needs_a_bridge_to_arithmetic(self):
        doc, unit = course()
        del unit["tutorial"]
        unit["solution"] = "The distance is $3\\times4=12$ kilometres."
        self.assertIn("lesson-no-numeric-example", rules(doc))
        unit["lesson"] += " Two hours at four kilometres per hour give eight kilometres."
        self.assertNotIn("lesson-no-numeric-example", rules(doc))

    def test_named_concept_load_includes_intro_definitions(self):
        doc, lesson = introductory()
        labels = ["speed", "heading", "bearing", "altitude", "range", "route", "time", "gradient"]
        lesson["definitions"] = [dict(term=x, meaning=f"A definition of {x}.") for x in labels]
        self.assertIn("lesson-concept-load", rules(doc))
        lesson["workedExamples"][0]["prompt"] += " Compare heading, altitude, bearing and range."
        self.assertNotIn("lesson-concept-load", rules(doc))

    def test_two_boundaries_and_percentages_need_different_moves(self):
        doc, unit = course()
        unit["lesson"] = "Blood plasma and interstitial fluid are both extracellular fluid. A cell has a distinct interior."
        unit["tutorial"].update(prompt="Five units pass from plasma to interstitial fluid. What changes?",
             steps=[["Reduce plasma amount by five.", "These units leave the vessel."],
                    ["Increase interstitial amount by five.", "The same material enters the surrounding tissue."]],
             insight="Only transfer across a cell membrane takes the material inside a cell.",
             check="Both changes together leave extracellular fluid with its original amount.")
        unit.update(task="If plasma is 60% of the blood volume, what percentage is cells?",
                    solution="The two shares add to one hundred.",
                    review={"task": "A blood sample has 40 percent cells. Find the plasma share.",
                            "solution": "Subtract the cell share."})
        names = [("blood plasma", "plasma"), ("interstitial fluid", "interstitial"),
                 ("extracellular fluid", "extracellular")]
        policy = [dict(term=t, aliases=[a], introducedBy="travel:distance") for t, a in names]
        self.assertIn("lesson-example-focus", rules(doc, policy))
        unit["tutorial"]["steps"].insert(0, ["Calculate the plasma percentage.", "Plasma and cells fill the whole blood volume."])
        unit["review"] = dict(task="What remains in interstitial fluid after two units cross into cells?",
                              solution="The amount outside drops by two.")
        self.assertNotIn("lesson-example-focus", rules(doc, policy))

    def test_long_chain_and_an_actual_worked_sequence(self):
        doc, unit = course()
        unit["task"] = "Reverse the order, double the first value, add three, then subtract four."
        self.assertIn("lesson-composition-jump", rules(doc))
        unit["tutorial"]["steps"] = [
            ["Reverse a pair.", "The last number now comes first."],
            ["Double the first value and add one.", "The addition occurs after scaling."],
            ["Subtract the second value.", "This compares the revised first with the second."],
        ]
        self.assertNotIn("lesson-composition-jump", rules(doc))

    def test_condition_switch_with_a_specific_repair(self):
        doc, unit = course()
        unit["review"] = dict(task="At constant acceleration, how far does it travel?",
                              solution="At constant acceleration average the endpoint speeds first.")
        issue, = run(doc)
        self.assertEqual(issue["rule"], "lesson-condition-switch")
        self.assertIn("constant acceleration", issue["repair"])
        unit["tutorial"]["insight"] += " At constant acceleration, equal times give equal speed changes."
        self.assertNotIn("lesson-condition-switch", rules(doc))

    def test_use_only_the_attempted_lesson_and_its_ancestors(self):
        doc, lesson = introductory()
        example = lesson["workedExamples"][0]
        example["trace"][0]["alternative"] = "The square root."
        item = doc["assessments"][0]["items"][0]
        item["explanation"] = r"Take the square root $\sqrt{25}=5$."
        sibling = deepcopy(lesson)
        sibling.update(id="other", skillIds=["other-skill"])
        sibling["sections"][0]["body"] = ["A square root is a value whose square gives the input."]
        doc["lessons"].insert(0, sibling)
        self.assertIn("lesson-first-operation", rules(doc))
        lesson["prerequisiteSkillIds"] = ["other-skill"]
        self.assertNotIn("lesson-first-operation", rules(doc))

    def test_attempts_do_not_teach_a_later_attempt(self):
        doc, unit = course()
        unit["task"] = "What does a summation mean?"
        unit["solution"] = "A summation adds the terms."
        unit["review"]["solution"] = r"Use $\sum_{i=1}^3 d_i$ for total distance."
        self.assertIn("lesson-first-operation", rules(doc))
        unit["lesson"] += " A summation adds the terms."
        self.assertNotIn("lesson-first-operation", rules(doc))

    def test_intro_application_follows_its_skill(self):
        doc, _ = introductory()
        bank = doc["assessments"][0]
        bank["application"] = dict(id="extension", skillId="rate-skill", prompt="How high?",
                                   explanation=r"Compute $6\sin x$.")
        row, = run(doc)
        self.assertEqual(row["node"], "rate")
        self.assertIn("extension", row["evidence"])


if __name__ == "__main__":
    unittest.main()
