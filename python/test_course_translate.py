"""A translation must cover every text, keep formulas and code and stay bound to its original."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from osblp import course_run, course_translate as tr

UNIT = {"id": "rows", "title": "Rows of cups", "source": "https://en.wikipedia.org/wiki/Set", "lesson": "Six rows give $2.5\\cdot 6$ cups.",
        "cards": [["What is a row?", "A line of cups."]], "task": "Enter yes or no.", "answers": ["yes"], "solution": "Yes.",
        "review": {"task": "How many?", "answers": ["3", "three"], "solution": "It is 3."}}
DOCUMENT = {"degreeModules": [{"id": "cups", "fieldId": "f", "title": "Cups", "units": [UNIT]}], "courses": [], "modules": [], "lessons": [],
            "skills": [], "assessments": [], "tracks": [], "flashcards": []}


class TranslationTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.repo = Path(folder.name)
        (self.repo / "content").mkdir()
        self.document = DOCUMENT
        source = patch.object(tr, "load", lambda repo: self.document)
        source.start()
        self.addCleanup(source.stop)
        (self.repo / "content/terminology.json").write_text(json.dumps({"concepts": [{"term": "row", "introducedBy": "cups:rows", "evidence": "x"}]}))
        self.root = self.repo / "run"

    def test_only_words_that_a_learner_reads_are_translated(self):
        paths = {p for p, _, _ in tr.owned(DOCUMENT, "cups")}
        at = "degreeModules/cups/units/rows/"
        self.assertLessEqual({at + x for x in ("title", "lesson", "cards/0/0", "answers", "review/answers")}, paths)
        self.assertFalse([p for p in paths if p.endswith(("/id", "/source", "fieldId"))])
        # The list of courses shows its name before anyone opens the course, so it belongs to the catalog.
        self.assertNotIn("degreeModules/cups/title", paths)
        self.assertIn("degreeModules/cups/title", {p for p, _, _ in tr.owned(DOCUMENT, tr.CATALOG)})

    def test_a_program_notices_lost_numbers_formulas_code_and_cells(self):
        same = lambda old, new: tr.compare("x", old, new)
        self.assertEqual(([], []), same("Give 1,024 or $2.5$ in `a.b`.", "Gib 1.024 oder $2{,}5$ in `a.b` ein."))
        self.assertIn("numbers", same("Take 3 of 4.", "Nimm 3 von 5.")[1][0])
        self.assertIn("formula", same("So $x+y$.", "Also $x-y$.")[1][0])
        self.assertIn("code", same("Use `row`.", "Nutze `zeile`.")[1][0])
        self.assertIn("table", same("| a | b |\n| c | d |", "| a | b |")[0][0])
        # The comma is the decimal sign in German, so a semicolon separates the numbers of a list.
        self.assertEqual(([], []), same("Take $[-3,5]$ and $2,5,8$.", "Nimm $[-3;5]$ und $2;\\,5;\\,8$."))
        code = "Run this:\n```\nx = 1  # start\n```"
        self.assertEqual(([], []), same(code, "Führe das aus:\n```\nx = 1  # Anfang\n```"))
        self.assertIn("program", same(code, "Führe das aus:\n```\nx = 2  # Anfang\n```")[0][0])
        self.assertEqual(([], []), same("|a − L|.", "|a − L|."))  # an absolute value is no table
        self.assertIn("English", same("This text has more than six words.", "This text has more than six words.")[1][0])
        self.assertEqual(([], []), same(["yes"], ["ja"]))
        self.assertTrue(same(["yes"], "ja")[0])

    def test_whole_numbers_in_a_sentence_keep_their_commas(self):
        self.assertEqual("Münzen zu 1, 2 und 5 Euro und 1.000, 2.000 oder 4.000.", tr.series("Münzen zu 1; 2 und 5 Euro und 1.000; 2.000 oder 4.000."))
        for text in ("Die Werte sind 6; 5 und 4,8.", "Es sind 2,5; 3; 4 und 5.", "Teile in 3; 8 und 6; 5.", "Der Punkt $2;5$ und `1; 2 und 5`.",
                     "Die Zeile 1; 2; 5 bleibt.", "| 1; 2 und 5 | a |", "```\n1; 2 und 5\n```", "Es sind 1; 2 und 1/2."):
            self.assertEqual(text, tr.series(text))
        self.assertEqual(["1; 2 und 5"], tr.series(["1; 2 und 5"]))

    def test_equal_texts_are_translated_once_and_lessons_stay_together(self):
        rows = [("a/1", "Same.", "one"), ("a/2", "Same.", "one"), ("b/1", "x" * tr.SIZE, "two"), ("b/2", "Other.", "two")]
        self.assertEqual([["a/1"], ["b/1", "b/2"]], [list(g) for g in tr.groups(rows)])

    def answer(self, change):
        run = course_run.advance(self.root)
        for path in run.waiting:
            (self.root / "replies" / f"{path.stem}.json").write_text(json.dumps(change))

    def test_the_oldest_courses_name_a_term_by_its_skill(self):
        self.document = {**DOCUMENT, "courses": [{"id": "start", "title": "Start"}], "modules": [{"id": "first", "courseId": "start", "title": "First"}],
                         "lessons": [{"id": "loops", "moduleId": "first", "title": "Loops", "skillIds": ["loop"]}],
                         "skills": [{"id": "loop", "title": "Loop"}]}
        (self.repo / "content/terminology.json").write_text(json.dumps({"concepts": [
            {"term": "loop", "introducedBy": "loop", "evidence": "x"}, {"term": "row", "introducedBy": "cups:rows", "evidence": "x"}]}))
        tr.begin(self.root, self.repo, "start")
        self.assertEqual(["loop"], json.loads((self.root / "scope.json").read_text())["terms"])

    def test_a_run_translates_checks_and_stores_a_course(self):
        tr.begin(self.root, self.repo, "cups")
        self.answer({"terms": {"row": "Reihe"}})
        german = {"units/rows/title": "Reihen", "units/rows/lesson": "Sechs Reihen ergeben $2{,}5\\cdot 6$ Tassen.",
                  "units/rows/cards/0/0": "Was ist eine Reihe?", "units/rows/cards/0/1": "Eine Linie aus Tassen.", "units/rows/task": "Gib ja oder nein ein.",
                  "units/rows/answers": ["ja"], "units/rows/solution": "Ja.", "units/rows/review/task": "Wie viele?",
                  "units/rows/review/answers": ["drei"], "units/rows/review/solution": "Es sind 3."}
        places = [path.removeprefix("degreeModules/cups/") for path, _, _ in tr.owned(DOCUMENT, "cups")]
        number = {place: str(n) for n, place in enumerate(places, 1)}
        self.answer({number[place]: text for place, text in german.items() if place != "units/rows/task"})
        self.assertEqual(["part-000"], [path.stem[:8] for path in course_run.advance(self.root).waiting])  # one text was missing
        for path in course_run.advance(self.root).waiting:
            self.assertIn(f"unknown or missing text: {number['units/rows/task']}", path.read_text())
        self.answer({number[place]: text for place, text in german.items()})
        # A reply names a text by its number, also if it gives the number without quotation marks.
        self.answer({"faults": [{"at": int(number["units/rows/task"]), "problem": "x", "better": "Gib „ja“ oder „nein“ ein."}]})
        self.assertEqual([], course_run.advance(self.root).waiting)
        tr.apply(self.root, self.repo)
        saved = json.loads((self.repo / "content/de/cups.json").read_text())
        self.assertEqual([tr.digest("Enter yes or no."), "Gib „ja“ oder „nein“ ein."], saved["degreeModules/cups/units/rows/task"])
        self.assertEqual({"row": "Reihe"}, json.loads((self.repo / "content/de/terms.json").read_text()))
        self.assertEqual([], tr.missing(DOCUMENT, self.repo / "content/de", "cups"))
        changed = json.loads(json.dumps(DOCUMENT))
        changed["degreeModules"][0]["units"][0]["task"] = "Enter yes, no or maybe."
        self.assertEqual(1, len(tr.missing(changed, self.repo / "content/de", "cups")))
