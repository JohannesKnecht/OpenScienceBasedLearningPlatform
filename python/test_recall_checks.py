"""Small original examples exercise both the gaps and the nearby clean cases."""
from copy import deepcopy
import unittest

from osblp.recall_checks import inspect


def course(*definitions):
    return {
        "modules": [{"id": "m", "courseId": "intro"}],
        "lessons": [{"id": "start", "moduleId": "m", "skillIds": ["first-skill"],
                     "definitions": list(definitions)}],
        "flashcards": [],
    }


def definition(name, meaning, cue, answer=None):
    item = dict(term=name, meaning=meaning, question=cue)
    if answer is not None:
        item["answer"] = answer
    return item


def card(cue, answer, *, key="extra", kind="definition", needs=("first-skill",)):
    return dict(front=cue, back=answer, id=key, kind=kind, prerequisites=list(needs))


def policy(term, meaning, node="second:topic", aliases=()):
    return {"concepts": [dict(term=term, evidence=meaning, introducedBy=node, aliases=list(aliases))]}


def degree(*cards):
    return {"degreeModules": [dict(id="second", cards=[], units=[dict(id="topic", cards=list(cards))])]}


def rules(doc, terms=None):
    return {f["rule"] for f in inspect(doc, terms or {})}


class RecallCoverageTests(unittest.TestCase):
    def setUp(self):
        self.use = definition("Theorem", "A theorem is a result established by proof. Check the assumptions.",
                              "What should be checked before applying a theorem?", "Its assumptions.")

    def test_card_must_retrieve_the_distinctness_condition(self):
        text = "A path is a list of distinct vertices with an edge between consecutive entries."
        leaky = degree(("What is a path without repeated vertices?", text))
        self.assertIn("recall-defining-clue", rules(leaky, policy("path", text)))
        for cue in ("What is a path?", "What is a path in a graph?",
                    "What is a path with the fewest edges called?"):
            clean = degree((cue, text))
            self.assertNotIn("recall-defining-clue", rules(clean, policy("path", text)))

    def test_application_card_does_not_replace_definition(self):
        findings = inspect(course(self.use), {})
        self.assertEqual(len(findings), 1)
        result = findings[0]
        self.assertEqual((result["course"], result["node"], result["rule"]),
                         ("intro", "start", "recall-mention"))
        self.assertEqual(result["term"], "Theorem")
        self.assertIn(self.use["question"], result["evidence"])
        self.assertIn("Theorem", result["repair"])

    def test_extra_fact_on_skill_restores_definition(self):
        doc = course(self.use)
        doc["flashcards"] = [card("What is a theorem?", "A statement established by proof.")]
        self.assertEqual(inspect(doc, {}), [])

    def test_back_of_reverse_definition_counts(self):
        doc = degree(("Which material separates the two conducting plates?", "A dielectric."))
        self.assertEqual(inspect(doc, policy("dielectric", "A dielectric is an insulating material.")), [])

    def test_notation_is_not_a_definition(self):
        d = definition("Set", "A set collects distinct objects, called elements.",
                       "What does $x\\in S$ say about $x$?", "It belongs to the set $S$.")
        self.assertEqual(rules(course(d)), {"recall-mention"})

    def test_ordered_pair_membership_is_a_real_formula(self):
        d = definition("Intersection", "Membership in the intersection requires membership in both sets.",
                       "What condition defines $x\\in A\\cap B$?", "$x\\in A$ and $x\\in B$.")
        self.assertFalse(rules(course(d)))

    def test_calculating_an_example_tests_only_an_instance(self):
        d = definition("Elapsed time", "Elapsed time is the duration separating two readings.",
                       "How many seconds separate timer readings 5 and 9?", "Four.")
        self.assertEqual(rules(course(d)), {"recall-example"})
        doc = course(d)
        doc["flashcards"].append(card("What is elapsed time?", "The time between two readings."))
        self.assertEqual(rules(doc), set())

    def test_unit_equivalence_is_not_an_example(self):
        doc = degree(("How many millimetres are equivalent to 1 centimetre?", "10."))
        self.assertFalse(rules(doc, policy("millimetre", "A millimetre is a tenth of a centimetre.")))

    def test_implicit_answer_uses_the_definition(self):
        doc = course(definition("Vertex", "An endpoint of an edge.", "What is a vertex of a graph?"))
        self.assertEqual(inspect(doc, policy("vertex", "An endpoint.", "start")), [])

    def test_alias_or_intervening_modifier_may_be_the_cue(self):
        doc = degree(("How does a FIFO queue remove items?", "In arrival order."))
        self.assertFalse(rules(doc, policy("first in first out", "A removal order.", aliases=["FIFO"])))
        deck = degree(("How does a sliding training window move?", "It drops old items and adds new ones."))
        self.assertFalse(rules(deck, policy("sliding window", "An advancing collection of samples.")))

    def test_term_is_not_a_substring(self):
        f = inspect(degree(("What is a direct sum?", "A sum with unique decomposition.")),
                    policy("rect", "A rect means an outlined rectangle in the drawing commands."))
        self.assertEqual([x["term"] for x in f], ["rect"])

    def test_lesson_aliases_and_policy_form_one_target(self):
        doc = course(self.use)
        issues = inspect(doc, policy("theorem", "Theorem", "start", ["theorems"]))
        self.assertEqual([x["rule"] for x in issues], ["recall-mention"])

    def test_latest_course_card_wins_through_prerequisites(self):
        doc = course(self.use)
        doc["lessons"].append(dict(id="later", moduleId="m", skillIds=["second-skill"], definitions=[]))
        doc["flashcards"].extend([
            card("What does a triangle have?", "Three sides.", key="geometry", needs=["second-skill"]),
            card("What is a theorem?", "A proved statement.", needs=["first-skill", "geometry"]),
        ])
        self.assertEqual([x["node"] for x in inspect(doc, {})], ["start"])
        doc["flashcards"][0]["prerequisites"] = ["first-skill"]
        self.assertEqual(inspect(doc, {}), [])

    def test_translation_does_not_stand_in_for_mathematical_meaning(self):
        doc = course(self.use)
        doc["flashcards"].append(card("Translate theorem into German.", "Satz", kind="translation"))
        self.assertEqual(rules(doc), {"recall-mention"})

    def test_cases_and_units_have_separate_paths(self):
        doc = degree(("What is a marker?", "A saved position."))
        doc["degreeModules"][0]["cards"] = [["What is an offset?", "A difference between positions."]]
        issues = inspect(doc, policy("offset", "A difference between positions."))
        self.assertEqual([(x["course"], x["node"], x["rule"]) for x in issues],
                         [("second", "second:topic", "recall-missing")])
        self.assertFalse(rules(doc, policy("offset", "A difference between positions.", "second")))

    def test_cycle_in_malformed_external_bank_is_bounded(self):
        doc = course(self.use)
        doc["flashcards"].append(card("What is a theorem?", "A proved result.", needs=["extra"]))
        self.assertEqual(rules(doc), {"recall-mention"})

    def test_deterministic_without_mutating_inputs(self):
        doc = course(self.use)
        spec = policy("proposition", "A statement.", "start")
        prior = deepcopy((doc, spec))
        self.assertEqual(inspect(doc, spec), inspect(doc, spec))
        self.assertEqual(prior, (doc, spec))


class RecallShapeTests(unittest.TestCase):
    def test_two_independent_requests(self):
        q = "Which quantity is held fixed and why does that matter?"
        self.assertEqual(rules(degree((q, "The pressure."))), {"recall-bundled"})
        self.assertIn("recall-bundled", rules(degree(("What is heat? What is work?", "Energy transfers."))))

    def test_single_condition_may_contain_a_conjunction(self):
        doc = degree(("Which condition on $u$ and $v$ gives orthogonality?", "Their inner product is zero."))
        self.assertFalse(rules(doc))

    def test_answer_visible_in_question(self):
        self.assertIn("recall-leak", rules(degree(("What is a binary operation?", "A binary operation."))))
        self.assertIn("recall-leak", rules(degree((
            "A pendulum swings about a pivot. What is the fixed support called?", "The pivot."))))

    def test_missing_reference_in_shuffled_card(self):
        doc = degree(("For the table above, what is the maximum?", "Twelve."))
        self.assertEqual(rules(doc), {"recall-context"})

    def test_word_above_in_a_technical_expression_is_allowed(self):
        self.assertFalse(rules(degree(("Which entries above the main diagonal can be nonzero?", "All of them."))))

    def test_quantity_names_in_a_rate_and_formula_are_not_leaks(self):
        doc = degree(("What unit results from integrating cubic metres per second over seconds?", "Cubic metres."),
                     ("What is the derivative of $e^x$?", "$e^x$."))
        self.assertFalse(rules(doc))

    def test_code_punctuation_and_decimal_points_are_not_clauses(self):
        doc = degree(("What value does `ok ? 1 : 0` give for a true condition?", "1."),
                     ("What is half of one?", "0.5 units."))
        self.assertFalse(rules(doc))

    def test_long_prompt_and_separate_answer_claims(self):
        doc = degree(("In an experiment with a long list of extra observations about a small balanced scale "
                      "that nobody has chosen to disturb at any stage during the experiment, what stays fixed?",
                      "Its reading. The units are grams."))
        self.assertEqual(rules(doc), {"recall-load", "recall-multipart-answer"})

    def test_missing_answer(self):
        self.assertEqual(rules(degree(("What is energy?", ""))), {"recall-empty"})

class RecallBoundaryTests(unittest.TestCase):
    def test_application_card_does_not_replace_a_missing_definition_in_a_unit(self):
        doc = degree(("Which animal is an example of a mammal?", "A dolphin."))
        t = policy("mammal", "A mammal is an animal whose young can feed on milk.")
        self.assertEqual(rules(doc, t), {"recall-mention"})
        doc["degreeModules"][0]["units"][0]["cards"].append(
            ["What is a mammal?", "An animal whose young can feed on milk."])
        self.assertFalse(rules(doc, t))

    def test_independent_definitions_are_separate_targets(self):
        doc = degree(("What are the definitions of area and volume?", "Surface coverage and occupied space."))
        self.assertIn("recall-bundled", rules(doc))

    def test_an_english_conjunction_is_not_the_named_gate(self):
        d = degree(("Should we turn the switch on or off?", "On."))
        self.assertEqual(rules(d, policy("OR", "OR tests if at least one input is true.")), {"recall-missing"})

    def test_swapped_definition_card(self):
        doc = course(definition("Denominator", "The lower number records equal parts of the whole.",
                                "What makes heat flow?", "A difference in temperature."))
        self.assertEqual(rules(doc), {"recall-unmatched"})

    def test_symbolic_card_can_define_an_operation(self):
        doc = course(definition("Union", "A set collecting members from either set.",
                                "Which elements belong to $A\\cup B$?", "Those in either $A$ or $B$."))
        self.assertFalse(rules(doc))
