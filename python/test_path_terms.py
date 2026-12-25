"""Regression cases for point-of-use prerequisites, including standalone study paths."""
import re
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from osblp.path_terms import Phrases, audit_paths, phrase


def lesson(key, body, **parts):
    return dict(id=key, lesson=body, task="Calculate.", cards=[], solution="Done.") | parts


def course(key, *units, requires=()):
    return lesson(key, "A final case.", units=list(units), requires=list(requires))


def workspace(*courses):
    return dict(modules=[], lessons=[], assessments=[], courses=[], degreeModules=list(courses))


class Vocabulary:
    """A deterministic stand-in for the optional model in the core test environment."""

    def pipe(self, texts, batch_size):
        for text in texts:
            yield [SimpleNamespace(text="vortices", lemma_="vortex", pos_="NOUN", is_alpha=True,
                                   is_stop=False, idx=text.index("vortices"))] if "vortices" in text else []


class PathTerms(unittest.TestCase):
    def setUp(self):
        self.body = "A trie stores shared prefixes."
        self.intro = lesson("meaning", self.body)
        self.bank = course("first", self.intro)
        self.policy = {"concepts": [dict(term="trie", aliases=["tries"], introducedBy="first:meaning",
                                         evidence=self.body)]}
        self.spec = self.policy["concepts"][0]

    def test_primers_and_worked_reasons_follow_the_order_seen_by_the_learner(self):
        example = {"primer": "Read the trie.", "insight": "A prefix starts a word.",
                   "prompt": "Insert cat.", "steps": [["Follow the root.", "Reuse the shared prefix."]],
                   "check": "Read back the path."}
        self.intro["tutorial"] = example
        doc = workspace(self.bank)
        error, = audit_paths(doc, self.policy)["errors"]
        self.assertEqual((error["field"], error["term"]), ("primer.1", "trie"))
        example["primer"] = "Read the letters from left to right."
        self.assertEqual(audit_paths(doc, self.policy)["errors"], [])
        self.bank["units"].append(lesson("later", "A root is the starting point."))
        self.policy["concepts"].append(dict(term="root", introducedBy="first:later",
                                            evidence="A root is the starting point."))
        error, = audit_paths(doc, self.policy)["errors"]
        self.assertEqual((error["field"], error["term"]), ("worked.2", "root"))
        example["steps"] = [["Read the word.", "Each edge leaves the root."]]
        error, = audit_paths(doc, self.policy)["errors"]
        self.assertEqual((error["field"], error["term"]), ("worked.3", "root"))

    def test_missing_transitive_edge_is_an_error_even_when_teacher_is_earlier_in_file(self):
        middle = course("middle", requires=["first"])
        other = course("last", lesson("use", "Inspect two tries."), requires=["middle"])
        self.spec["courses"] = ["first", "last"]
        doc = workspace(other, middle, self.bank)
        self.assertEqual(audit_paths(doc, self.policy)["verifiedUses"], 2)
        middle["requires"] = []
        error, = audit_paths(doc, self.policy)["errors"]
        self.assertEqual((error["node"], error["reason"]), ("last:use", "outside prerequisite path"))

    def test_later_sentence_and_later_lesson_do_not_teach_backwards(self):
        self.intro["lesson"] = "Read the trie. " + self.body
        self.bank["units"].insert(0, lesson("early", "Compare TRIES."))
        report = audit_paths(workspace(self.bank), self.policy)
        self.assertEqual([x["node"] for x in report["errors"]], ["first:early", "first:meaning"])
        self.assertTrue(all(x["reason"] == "used before introduction" for x in report["errors"]))

    def test_a_term_record_settles_another_sense_and_an_earlier_explanation(self):
        self.bank["units"].insert(0, lesson("early", "Compare TRIES."))
        self.bank["units"].insert(1, lesson("soon", "Draw a trie."))
        doc = workspace(self.bank)
        def errors(records):
            return [x["node"] for x in audit_paths(doc, self.policy, records=records)["errors"]]
        self.assertEqual(["first:early", "first:soon"], errors({}))
        # A note settles its own lesson only.
        note = {"first:early": {"terms": [{"term": "trie", "note": "The name of a dog in this story."}]}}
        self.assertEqual(["first:soon"], errors(note))
        # A quoted explanation also covers the lessons after it. A pointer or a sentence that is gone does not.
        quote = {"term": "tries", "quote": "Compare TRIES."}
        self.assertEqual([], errors({"first:early": {"terms": [quote]}}))
        self.assertEqual(["first:early", "first:soon"], errors({"first:early": {"terms": [{**quote, "from": "first:meaning"}]}}))
        # A pointer to an earlier lesson settles its own lesson.
        self.assertEqual(["first:early"], errors({"first:soon": {"terms": [{**quote, "from": "first:early"}]}}))
        self.assertEqual(["first:early", "first:soon"], errors({"first:early": {"terms": [{**quote, "quote": "Old."}]}}))

    def test_one_word_for_two_terms_is_named(self):
        self.bank["units"].append(lesson("trial", "A trial tests a new idea."))
        self.policy["concepts"].append(dict(term="trial", aliases=["Tries"], introducedBy="first:trial", evidence="A trial tests a new idea."))
        with self.assertRaisesRegex(ValueError, r"first: one word stands for two terms: tries \(trie and trial\)"):
            audit_paths(workspace(self.bank), self.policy)

    def test_checks_every_operative_part_even_when_collapsed_in_reader(self):
        early = lesson("early", "Retries are unrelated.", task="Use a trie.", answers=["trie"],
                       cards=[["Which trie?", "Two tries."]], solution="Store a trie.",
                       review={"task": "Draw a trie.", "solution": "The trie."},
                       challenges=[{"parts": [{"prompt": "Count tries.", "solution": "One trie."}]}])
        self.bank["units"].insert(0, early)
        errors = audit_paths(workspace(self.bank), self.policy)["errors"]
        self.assertEqual([r["field"] for r in errors], [
            "card.1", "card.2", "task.1", "answer.1", "solution.1", "review.1", "review.2",
            "challenge.1", "challenge.2"])
        self.assertEqual(len({r["id"] for r in errors}), len(errors))

    def test_case_material_and_acronym_boundaries(self):
        self.spec["aliases"].append("ART")
        other = course("last")
        self.spec["courses"] = ["first", "last"]
        other["task"] = "Do art. Explain CART. Use ART. Inspect `tries` and $trie$."
        row, = audit_paths(workspace(self.bank, other), self.policy)["errors"]
        self.assertEqual((row["field"], row["node"]), ("task.1", "last"))

    def test_cannot_drop_a_whole_course_or_cite_an_unrelated_answer(self):
        with self.assertRaisesRegex(ValueError, "teaching evidence"):
            audit_paths(workspace(self.bank, course("other")), self.policy, require_coverage=True)
        # Small lessons explain their words themselves. A course of them on known words needs no entry.
        small = course("other", lesson("known", "Two tries.", steps=[]))
        self.assertEqual([], audit_paths(workspace(self.bank, small), self.policy, require_coverage=True)["errors"])
        self.intro.update(lesson="A changed paragraph.", solution=self.body)
        with self.assertRaisesRegex(ValueError, "missing introduction"):
            audit_paths(workspace(self.bank), self.policy)

    def test_a_short_sentence_can_explain_a_word(self):
        self.intro["lesson"] = self.spec["evidence"] = "Tries store words."
        self.assertEqual([], audit_paths(workspace(self.bank), self.policy)["errors"])
        self.intro["lesson"] = self.spec["evidence"] = "Tries store."
        with self.assertRaisesRegex(ValueError, "teaching passage"):
            audit_paths(workspace(self.bank), self.policy)

    def test_a_repeated_explanation_counts_where_it_stands_first(self):
        self.intro["tutorial"] = {"primer": "Look at a pan. " + self.body, "insight": "", "prompt": "", "steps": [], "check": ""}
        doc = workspace(self.bank)
        self.assertEqual([], [e for e in audit_paths(doc, self.policy)["errors"] if e["node"].endswith(self.intro["id"])])

    def test_the_search_by_first_word_finds_what_one_long_list_finds(self):
        names = ["pan", "pan lid", "RAM", "x[n]", "√2", "n-gram", "lid"]
        text = "A pan lid covers the Pan. A ram is no RAM. Read x[n], √2 and an N-gram. Spanned pans need a pan\n lid, not a lid."
        simple = re.compile(r"(?<!\w)(?:" + "|".join(map(phrase, sorted(names, key=len, reverse=True))) + r")(?!\w)")
        found = [m[0] for m in Phrases(names).finditer(text)]
        self.assertEqual([m[0] for m in simple.finditer(text)], found)
        self.assertEqual(["pan lid", "Pan", "RAM", "x[n]", "√2", "N-gram", "pan\n lid", "lid"], found)

    @patch("osblp.path_terms.is_common_noun", return_value=False)
    def test_undeclared_lemmas_are_suggested_without_failing_the_audit(self, _):
        self.intro["review"] = {"task": "Count vortices."}
        doc = workspace(self.bank)
        def detect():
            return audit_paths(doc, self.policy, nlp=Vocabulary())["candidates"]
        row, = detect()
        self.assertEqual((row["term"], row["reason"]), ("vortex", "unexplained in preceding material"))
        self.assertEqual(audit_paths(doc, self.policy, nlp=Vocabulary())["errors"], [])
        self.intro["lesson"] += " These vortices rotate."
        self.assertEqual([r["reason"] for r in detect()], ["check first explanation"])

    def test_teaching_evidence_cannot_be_a_substring_lowercase_acronym_or_hidden_formula(self):
        for label, text in [("pan", "A span covers one week."), ("RAM", "A ram is an animal."),
                            ("trie", "The code uses `trie` for indexing."),
                            ("trie", "The expression contains $trie$ today.")]:
            self.intro["lesson"] = text
            self.spec.update(term=label, evidence=text, aliases=[])
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, "must name"):
                audit_paths(workspace(self.bank), self.policy, require_coverage=True)

    def test_the_sentence_of_a_small_lesson_can_write_its_word_as_code(self):
        sentence = "`range(stop)` gives the whole numbers from zero on."
        self.intro.update(steps=[{"id": "zero", "title": "Zero"}], teaches={"range(stop)": sentence})
        self.spec.update(term="range(stop)", evidence=sentence, aliases=[])
        self.assertEqual([], audit_paths(workspace(self.bank), self.policy, require_coverage=True)["errors"])
        self.spec["term"] = "range(start)"
        with self.assertRaisesRegex(ValueError, "must name"):
            audit_paths(workspace(self.bank), self.policy, require_coverage=True)

    def test_display_math_cannot_swallow_text_between_two_equations(self):
        for text in ("$$a=b.$ Then use the output gate. $c=d.$$", "The result is $$a=b.", "$$$$"):
            self.intro["solution"] = text
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, "display math delimiters"):
                audit_paths(workspace(self.bank), self.policy)
        self.intro["solution"] = "First $$a=b.$$ Then $$c=d.$$ Show `$$` as code."
        self.assertEqual(audit_paths(workspace(self.bank), self.policy)["errors"], [])

    def test_escaped_tex_commands_cannot_silently_change_a_card_or_solution(self):
        for symbol in ("\top", "\beta", "\frac", "\rho"):
            self.intro["cards"] = [["Evaluate $A^" + symbol + " A$.", "The answer."]]
            with self.subTest(symbol=symbol), self.assertRaisesRegex(ValueError, "control character"):
                audit_paths(workspace(self.bank), self.policy)
        self.intro["cards"] = [[r"Evaluate $A^\top A$.", "The answer."]]
        self.assertEqual(audit_paths(workspace(self.bank), self.policy)["errors"], [])
