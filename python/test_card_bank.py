import csv
import io
import unittest

from osblp.cards import export_bank, validate_prompt


class PublicCardExport(unittest.TestCase):
    def test_translation_keeps_explicit_direction_for_ordered_markdown(self):
        validate_prompt("translation", "Translate assignment into German.",
                        source_language="en", target_language="de")
        with self.assertRaises(ValueError):
            validate_prompt("translation", "Translate assignment into German.",
                            source_language="de", target_language="de")
        validate_prompt("definition", "What is an expression?")
        validate_prompt("theorem", "What is the negation rule?")

    def test_a_sentence_before_the_question_may_set_the_scene(self):
        for front in ("A price falls by 15%. What percentage of it remains?", "In which order do arguments go to the parameters?",
                      "Nobody ever waits. When is the route with the fewest rides also the fastest?"):
            validate_prompt("theorem", front)
        for front in ("Which order is right? What remains?", "What remains? A price falls.", "A price falls by 15%.", "A price falls. Calculate the rest?"):
            with self.assertRaises(ValueError, msg=front):
                validate_prompt("theorem", front)

    def test_portable_bank_escapes_text_and_uses_stable_note_ids(self):
        source = {"label": "Python glossary", "url": "https://docs.python.org/3/glossary.html"}
        bank = {"schemaVersion": "1.0", "cards": [
            {"id": "assignment", "kind": "translation", "front": "Translate assignment.",
             "back": "Zuweisung", "sourceLanguage": "en", "targetLanguage": "de",
             "prerequisites": [], "source": source},
            {"id": "comparison", "kind": "definition", "front": "What does < mean?",
             "back": "Less than", "prerequisites": [], "source": source},
            {"id": "double-negation", "kind": "theorem", "front": "What is not (not A)?",
             "back": "A", "prerequisites": [], "source": source},
        ]}
        deck = "77b0f92c-748a-4b3b-b863-cf46c9faecf7"
        export, size = export_bank(bank, deck_namespace=deck)
        self.assertEqual(size, 3)
        rows = list(csv.reader(io.StringIO("\n".join(line for line in export.splitlines()
                                                    if not line.startswith("#"))), delimiter="\t"))
        self.assertIn("lang::en::de", rows[0][3])
        self.assertIn("&lt;", rows[1][1])
        self.assertEqual(export, export_bank(bank, deck_namespace=deck)[0])
