import copy
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from contextlib import redirect_stderr, redirect_stdout

from osblp.content import ValidationError, main, validate_course, validate_flashcards
from osblp.graph import prerequisite_closure, redundant_prerequisites


SOURCE = {"label": "Introduction", "url": "https://docs.python.org/3/tutorial/"}


def question(key, *, choices=None):
    return {
        "id": key,
        "prompt": f"Prompt for {key}?",
        "choices": choices if choices is not None else ["Correct", "Incorrect"],
        "explanation": "A reason tied to the prompt.",
    }


def lesson(key, prerequisites=()):
    return {
        "id": key,
        "title": f"Lesson {key}",
        "objective": "Apply the method.",
        "prerequisites": list(prerequisites),
        "source": dict(SOURCE),
        "definitions": [{"term": "Term", "meaning": "Local definition."}],
        "introduction": "Here is the problem.",
        "explanation": ["Instruction for the skill."],
        "example": {"prompt": f"Worked example for {key}", "steps": ["First.", "Second."]},
        "practice": [question(f"{key}-p{i}") for i in range(3)],
        "review": question(f"{key}-r"),
        "diagnostic": question(f"{key}-d"),
    }


def card(key="note", kind="definition", prerequisites=()):
    return {
        "id": key,
        "kind": kind,
        "front": f"What is {key}?",
        "back": "An answer.",
        "source": dict(SOURCE),
        "prerequisites": list(prerequisites),
    }


class PrerequisiteGraphTest(unittest.TestCase):
    def test_orders_cross_course_prerequisites_and_reports_redundant_edges(self):
        graph = {"c": ["a", "b"], "d": ["c", "a"], "b": ["a"], "a": []}
        closure = prerequisite_closure(graph)
        self.assertEqual(list(closure), ["a", "b", "c", "d"])
        self.assertEqual(closure["d"], {"a", "b", "c"})
        self.assertEqual(redundant_prerequisites(graph, ancestors=closure),
                         {"c": ("a",), "d": ("a",)})
        self.assertEqual(graph["d"], ["c", "a"])

    def test_cycle_missing_and_duplicates_are_rejected(self):
        for graph, error in [
            ({"a": ["b"], "b": ["a"]}, "Cycle: a -> b -> a"),
            ({"a": ["a"]}, "Cycle: a -> a"),
            ({"a": ["b"]}, "a needs unknown b"),
            ({"a": [], "b": ["a", "a"]}, "Duplicate prerequisite"),
            ({"a": "ab"}, "Expected a list"),
        ]:
            with self.subTest(graph=graph):
                with self.assertRaisesRegex(ValueError, error):
                    prerequisite_closure(graph)


class ContentTest(unittest.TestCase):
    def codes(self, validate, bank, **kwargs):
        with self.assertRaises(ValidationError) as error:
            validate(bank, **kwargs)
        return {issue.code for issue in error.exception.issues}

    def test_course_accepts_combined_lessons_and_is_nonmutating(self):
        rows = [lesson("procedure", ["rule"]), lesson("rule")]
        original = copy.deepcopy(rows)
        self.assertIsNone(validate_course(rows, require_question_ids=True))
        self.assertEqual(rows, original)

    def test_course_checks_instruction_bank_and_source(self):
        item = lesson("topic")
        item["objective"] = " "
        item["source"]["url"] = "https://name:secret@example.com/"
        item["example"]["steps"] = ["Only the answer, not the trace."]
        item["definitions"][0]["meaning"] = " "
        item["definitions"].append({"term": "term", "meaning": "Duplicate."})
        item["practice"].pop()
        self.assertTrue({"text", "source", "text-list", "duplicate-definition", "practice-bank"}
                        <= self.codes(validate_course, [item]))

    def test_qa_detects_nonindependent_prompts_and_invalid_choices(self):
        item = lesson("topic")
        item["review"]["prompt"] = item["practice"][0]["prompt"] + "\n"
        item["diagnostic"]["prompt"] = item["example"]["prompt"]
        item["diagnostic"]["id"] = item["practice"][2]["id"]
        item["practice"][0]["choices"] = ["Same", "Same\n"]
        item["practice"][1]["answer"] = "Second answer key is ambiguous"
        del item["practice"][2]["id"]
        self.assertEqual(self.codes(validate_course, [item], require_question_ids=True),
                         {"duplicate-prompt", "worked-example-reuse", "duplicate-choice",
                          "answer-key", "question-id"})

    def test_duplicate_prompt_preserves_case_and_code_indents(self):
        item = lesson("topic")
        item["review"].update(prompt="Explain this.\nif A:\n    act()")
        item["diagnostic"].update(prompt="Explain this.\nif a:\n    act()")
        validate_course([item])

    def test_course_reports_redundant_missing_and_duplicate_edges(self):
        rows = [lesson("a"), lesson("b", ["a"]), lesson("c", ["a", "b", "b"])]
        self.assertEqual(self.codes(validate_course, rows),
                         {"duplicate-prerequisite", "redundant-prerequisite"})
        self.assertEqual(self.codes(validate_course, [lesson("a", ["b"])]), {"unknown-prerequisite"})

    def test_flashcard_schema_and_external_learning_ids(self):
        translation = card("meaning", "translation", ["greeting"])
        translation.update(sourceLanguage="it", targetLanguage="en")
        bank = {"schemaVersion": "1.0", "cards": [card("note"), translation, card("result", "theorem")]}
        validate_flashcards(bank, prerequisite_ids={"greeting"})
        self.assertEqual(self.codes(validate_flashcards, bank), {"unknown-prerequisite"})

    def test_flashcard_errors_and_optional_language_tags(self):
        validate_flashcards([card("translate", "translation")])
        invalid = card("translate", "translation")
        invalid["sourceLanguage"] = "en"
        self.assertEqual(self.codes(validate_flashcards, [invalid]), {"translation-languages"})
        invalid["targetLanguage"] = "EN"
        self.assertEqual(self.codes(validate_flashcards, [invalid]), {"translation-languages"})
        self.assertEqual(self.codes(validate_flashcards, [card(kind="exercise")]), {"card-kind"})
        self.assertEqual(self.codes(validate_flashcards, [card()], prerequisite_ids=["note"]), {"duplicate-id"})

    def test_a_card_can_have_two_wrong_answers(self):
        right, row = {"wrong": ["No.", "Never."]}, lesson("topic")
        validate_flashcards([card() | right])
        row["definitions"][0].update(right)
        validate_course([row])
        for wrong in ([], ["No."], ["No.", " "], "No", None):
            row["definitions"][0]["wrong"] = wrong
            with self.subTest(wrong=wrong):
                self.assertEqual({"wrong-answers"}, self.codes(validate_course, [row]) & self.codes(validate_flashcards, [card() | {"wrong": wrong}]))

    def test_flashcard_reference_cycle_and_duplicate_front(self):
        first = card("first", prerequisites=["second"])
        second = card("second", prerequisites=["first"])
        second["front"] = first["front"]
        self.assertEqual(self.codes(validate_flashcards, [first, second]), {"cycle", "duplicate-front"})

    def test_cli_combines_banks_and_rejects_duplicate_json_keys(self):
        with TemporaryDirectory() as temporary:
            a = Path(temporary, "a.json")
            b = Path(temporary, "b.json")
            cards = Path(temporary, "cards.json")
            a.write_text(json.dumps([lesson("alpha")]), encoding="utf-8")
            b.write_text(json.dumps([lesson("beta", ["alpha"])]), encoding="utf-8")
            cards.write_text(json.dumps([card(prerequisites=["beta"])]), encoding="utf-8")
            with redirect_stdout(io.StringIO()):
                self.assertEqual(main(["course", str(b), str(a)]), 0)
                self.assertEqual(main(["flashcards", str(cards), "--course", str(a),
                                       "--course", str(b)]), 0)
            a.write_text('[{"id": "alpha", "id": "duplicate"}]', encoding="utf-8")
            errors = io.StringIO()
            with redirect_stderr(errors):
                self.assertEqual(main(["course", str(a)]), 1)
            self.assertIn("Duplicate JSON key", errors.getvalue())


if __name__ == "__main__":
    unittest.main()
