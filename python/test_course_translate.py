"""A translation must cover every text, keep formulas and code and stay bound to its original."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
import shlex
import shutil
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

from osblp import course_run, course_translate as tr, figures, lesson_texts, steps

UNIT = {"id": "rows", "title": "Rows of cups", "source": "https://en.wikipedia.org/wiki/Set", "lesson": "Six rows give $2.5\\cdot 6$ cups.",
        "cards": [["What is a row?", "A line of cups."]], "task": "Enter yes or no.", "answers": ["yes"], "solution": "Yes.",
        "review": {"task": "How many?", "answers": ["3", "three"], "solution": "It is 3."}}
WASH = {"kind": "cells", "rows": [["buttons", ["SOAP", "RINSE", "5"]]], "mark": ["SOAP"]}
LESSON = {"title": "From top to bottom", "can": "Say what comes next.", "teaches": {}, "words": {"wash": "A wash makes a thing clean."},
          "screens": [{"text": "The wash has just put soap on the car.", "figure": WASH, "ask": "Tap the next button.", "tap": "RINSE", "why": "Water comes after soap."},
                      {"text": "The machine has three buttons.", "ask": "Which one takes the soap off?",
                       "choices": [["RINSE", "Water takes the soap away."], ["SOAP", "Then there is even more soap."], ["$2.5$", "This is a number."]]}],
          "lesson": "Go down line by line.", "task": "How many buttons are there?", "answers": ["3", "three"], "solution": "There are 3 buttons.",
          "reviews": [{"task": "Type the first number.", "answers": ["1"], "solution": "$1$"}], "cards": [["Where does a machine start?", "At the top."]]}
GERMAN = {"From top to bottom": "Von oben nach unten", "Say what comes next.": "Sagen, was als Nächstes kommt.", "buttons": "Knöpfe", "SOAP": "SEIFE", "RINSE": "SPÜLEN",
          "The wash has just put soap on the car.": "Die Wäsche hat gerade Seife auf das Auto gebracht.", "Tap the next button.": "Tippe auf den nächsten Knopf.",
          "Water comes after soap.": "Nach der Seife kommt Wasser.", "The machine has three buttons.": "Die Maschine hat drei Knöpfe.",
          "Which one takes the soap off?": "Welcher holt die Seife herunter?", "Water takes the soap away.": "Wasser nimmt die Seife mit.",
          "Then there is even more soap.": "Dann ist noch mehr Seife da.", "$2.5$": "$2{,}5$", "This is a number.": "Das ist eine Zahl.",
          "Go down line by line.": "Gehe Zeile für Zeile nach unten.", "How many buttons are there?": "Wie viele Knöpfe gibt es?", "There are 3 buttons.": "Es gibt 3 Knöpfe.",
          "Type the first number.": "Tippe die erste Zahl.", "Where does a machine start?": "Wo beginnt eine Maschine?", "At the top.": "Oben.",
          "wash": "Wäsche", "A wash makes a thing clean.": "Eine Wäsche macht etwas sauber."}
DOCUMENT = {"degreeModules": [{"id": "cups", "fieldId": "f", "title": "Cups", "units": [UNIT]}], "courses": [], "modules": [], "lessons": [],
            "skills": [], "assessments": [], "tracks": [], "flashcards": []}


class TranslationTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.repo = Path(folder.name)
        (self.repo / "content").mkdir()
        self.document = DOCUMENT
        self.needs = {}
        for name, value in (("load", lambda repo: self.document), ("builds_on", lambda document: self.needs)):
            source = patch.object(tr, name, value)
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

    def test_a_name_in_a_figure_is_one_text_wherever_it_stands(self):
        (shown,), texts = lesson_texts.numbered([LESSON])
        wash, choice = shown["screens"]
        at = {text: n for n, text in texts.items() if isinstance(text, str)}
        self.assertEqual([[f"{at['buttons']}| buttons", [f"{at['SOAP']}| SOAP", f"{at['RINSE']}| RINSE", "5"]]], wash["figure"]["rows"])
        self.assertEqual((f"{at['RINSE']}| RINSE", [f"{at['SOAP']}| SOAP"]), (wash["tap"], wash["figure"]["mark"]))
        self.assertEqual(f"{at['RINSE']}| RINSE", choice["choices"][0][0])
        # A formula without words reads the same in German, but the comma is the decimal sign there.
        self.assertIn("$2.5$", at)
        self.assertNotIn("$1$", at)
        self.assertEqual({"3", "three"}, set(next(t for t in texts.values() if isinstance(t, list))))
        self.assertEqual("wash", list(texts.values())[-2])  # The explained words come last.
        german = {n: ["3", "drei"] if isinstance(t, list) else GERMAN[t] for n, t in texts.items()}
        told, = lesson_texts.told([LESSON], german)
        self.assertEqual(("SPÜLEN", ["SEIFE"], "SPÜLEN"), (told["screens"][0]["tap"], told["screens"][0]["figure"]["mark"], told["screens"][1]["choices"][0][0]))
        self.assertEqual({"Wäsche": "Eine Wäsche macht etwas sauber."}, told["words"])
        self.assertEqual([], lesson_texts.faults(LESSON, told))
        self.assertIn("too long", lesson_texts.faults(LESSON, lesson_texts.told([LESSON], german | {at["RINSE"]: "WASSER MARSCH!!"})[0])[0])
        self.assertIn("does not use the word “Waschen”", lesson_texts.faults(LESSON, lesson_texts.told([LESSON], german | {at["wash"]: "Waschen"})[0])[0])

    def test_a_large_number_that_learners_type_has_no_sign_between_its_groups(self):
        def found(old, new):
            english, german = ({**LESSON, "cards": [["How many?", x]]} for x in (old, new))
            return any("without a sign" in x for x in lesson_texts.faults(english, german))
        self.assertTrue(found("1365.", "1.365."))
        self.assertFalse(found("1365.", "1365.") or found("1.365", "1,365") or found("0.125", "0,125"))

    def test_learners_can_type_a_german_decimal_number(self):
        def found(old, new):
            english, german = ({**LESSON, "cards": [["What is 58 % as a decimal number?", x]]} for x in (old, new))
            return [x for x in lesson_texts.faults(english, german) if "one word is enough" in x]
        self.assertEqual([], found("0.58", "0,58") + found("-2.5", "-2,5"))
        self.assertTrue(found("0.58", "0,58 oder 58 %"))

    def test_a_drawing_keeps_its_hidden_points_and_formulas(self):
        plane = {"kind": "draw", "points": {"A": [0, 0], "the door": [4, 0], "_h": [2, 0]}, "lines": [["A", "the door", "4.5 m"], ["_h", "A"]]}
        plot = {"kind": "plot", "x": ["hours", 0, 6], "y": ["km", 0, 30], "curves": [["2.5x", "walk"]], "points": [[2, 10, "A"]], "slider": ["a", 0, 3, 1]}
        (one, two), texts = lesson_texts.numbered([{"screens": [{"figure": f}]} for f in (plane, plot)])
        self.assertEqual(["the door", "4.5 m", "hours", "km", "walk"], list(texts.values()))
        one, two = one["screens"][0]["figure"], two["screens"][0]["figure"]
        self.assertEqual((["A", "1| the door", "_h"], ["A", "1| the door", "2| 4.5 m"]), (list(one["points"]), one["lines"][0]))
        self.assertEqual((["2.5x", "5| walk"], ["a", 0, 3, 1]), (two["curves"][0], two["slider"]))

    def test_tiles_boxes_and_replies_keep_their_form(self):
        rows = [{"ask": "Build it.", "build": ["1.5", "+", "k"], "as": "math", "also": [["k", "+", "1.5"]], "spare": [["2.5", "Too much."]], "replies": [["6.5", "One more.", "5 + 1.5"]]},
                {"ask": "Build it.", "build": ["print(", "total", ")"], "as": "code", "also": [], "spare": [["total2", "A new name."]], "replies": [["total print( )", "Print stands in front."]]},
                {"figure": {"kind": "switches", "boxes": [["lamp A", 1], ["B", 1]], "rule": "a*b", "total": "room", "levels": ["dark", "light"]}, "ask": "Light it.", "switch": 1},
                {"ask": "Fill it.", "fill": {"head": ["part", "number"], "rows": [["cups", ["2"]], ["all", ["plates"]]]}, "from": ["2", "plates"]},
                {"ask": "Put it there.", "place": {"at": 0.5, "snap": 0.1}, "replies": [[0.4, "Go on."]]}]
        (told,), texts = lesson_texts.numbered([{"screens": rows, "cards": [["Where?", "At home.", ["At sea.", "On top."]]]}])
        tiles, code, lamps, table, place = told["screens"]
        at = {text: f"{n}| {text}" for n, text in texts.items() if isinstance(text, str)}
        self.assertEqual(([at["1.5"], "+", "k"], [["k", "+", at["1.5"]]], [[at["6.5"], at["One more."], "5 + 1.5"]]), (tiles["build"], tiles["also"], tiles["replies"]))
        self.assertEqual((rows[1]["build"], [["total2", at["A new name."]]], "total print( )"), (code["build"], code["spare"], code["replies"][0][0]))
        self.assertEqual(([[at["lamp A"], 1], ["B", 1]], "a*b", [at["dark"], at["light"]], 1), (lamps["figure"]["boxes"], lamps["figure"]["rule"], lamps["figure"]["levels"], lamps["switch"]))
        self.assertEqual(({"head": [at["part"], at["number"]], "rows": [[at["cups"], ["2"]], [at["all"], [at["plates"]]]]}, ["2", at["plates"]]), (table["fill"], table["from"]))
        self.assertEqual((rows[4]["place"], [[0.4, at["Go on."]]]), (place["place"], place["replies"]))
        self.assertEqual([[at["Where?"], at["At home."], [at["At sea."], at["On top."]]]], told["cards"])

    def test_next_on_an_older_finished_translation_needs_no_workspace(self):
        self.root.mkdir()
        scope = {"course": "cups", "language": "de", "title": "Cups", "texts": [], "terms": {}, "known": {}}
        (self.root / "scope.json").write_text(json.dumps(scope))
        with redirect_stdout(StringIO()) as out:
            course_run.main(["next", str(self.root)])
        self.assertEqual(["python", "-m", "osblp.course_translate", "apply", str(self.root), "."], shlex.split(out.getvalue().splitlines()[-1]))

    def test_small_batches_keep_the_glossary_and_resume_in_lesson_order(self):
        step = {**LESSON, "teaches": {"wash": "A wash makes a thing clean."}}
        last = {k: v for k, v in LESSON.items() if k in steps.JOINT}
        bank = {"rows": {"steps": [{**step, "id": name, "checked": name} for name in ("done", "z", "a", "next")], **last, "checked": "end"}}
        folder = self.repo / "content"
        (folder / "steps").mkdir()
        (folder / "steps/cups.json").write_text(json.dumps(bank))
        (folder / "de/steps").mkdir(parents=True)
        tr.write(folder / "de/steps/cups.json", {"rows/done": {"of": "done"}, "rows/z": {"of": "old"}})
        tr.write(folder / "de/terms.json", {"wash": "Wäsche"})
        path, text, _ = next(tr.owned(DOCUMENT, "cups"))
        original = {path: [tr.digest(text), "Reihen"]}
        tr.write(folder / "de/cups.json", original)
        tr.main(["start", str(self.root), str(self.repo), "cups", "--small", "2"])
        scope = json.loads((self.root / "scope.json").read_text())
        self.assertEqual(["rows/z", "rows/a"], list(scope["small"]))
        self.assertEqual([], scope["texts"])
        self.assertEqual({"wash": "Wäsche"}, scope["known"])
        self.assertEqual(step["teaches"], scope["terms"])
        self.answer({"terms": {"wash": "Wäsche"}})
        _, texts = lesson_texts.numbered([step, step])
        self.answer({n: ["3", "drei"] if isinstance(t, list) else GERMAN[t] for n, t in texts.items()})
        self.answer({"faults": []})
        with redirect_stdout(StringIO()) as out:
            course_run.main(["next", str(self.root)])
        command = shlex.split(out.getvalue().splitlines()[-1])
        self.assertEqual(["python", "-m", "osblp.course_translate", "apply", str(self.root), str(self.repo)], command)
        tr.main(command[3:])
        self.assertEqual(original, tr.stored(folder / "de", "cups"))
        self.assertEqual(["rows/done", "rows/z", "rows/a"], list(tr.stored(folder / "de/steps", "cups")))
        with redirect_stdout(StringIO()) as out:
            tr.main(["status", str(self.repo)])
        self.assertIn("3 of 5 small lessons", out.getvalue())
        second = self.repo / "second"
        tr.main(["start", str(second), str(self.repo), "cups", "-n", "4"])
        self.assertEqual(["rows/next", "rows"], list(json.loads((second / "scope.json").read_text())["small"]))

    def test_topic_keeps_its_steps_check_and_texts_together_on_resume(self):
        step = {**LESSON, "id": "wash", "checked": "new"}
        last = {k: v for k, v in LESSON.items() if k in steps.JOINT}
        bank = {name: {"steps": [step], **last, "checked": "end"} for name in ("rows", "rows2")}
        folder = self.repo / "content"
        (folder / "steps").mkdir()
        tr.write(folder / "steps/cups.json", bank)
        (folder / "de/steps").mkdir(parents=True)
        tr.write(folder / "de/steps/cups.json", {"rows/wash": {"of": "old"}, "rows": {"of": "end"}})
        self.document = {**DOCUMENT, "degreeModules": [{**DOCUMENT["degreeModules"][0], "units": [UNIT, {**UNIT, "id": "rows2"}]}]}
        tr.main(["start", str(self.root), str(self.repo), "cups", "--topic", "rows"])
        scope = json.loads((self.root / "scope.json").read_text())
        self.assertEqual(["rows/wash"], list(scope["small"]))
        self.assertTrue(scope["texts"])
        self.assertEqual({"units/rows"}, {at for _, _, at in scope["texts"]})
        second = self.repo / "second"
        tr.begin(second, self.repo, "cups", topic="rows2")
        self.assertEqual(["rows2/wash", "rows2"], list(json.loads((second / "scope.json").read_text())["small"]))

    def test_topic_includes_the_assessment_and_skips_unrelated_regular_lessons(self):
        self.document = {**DOCUMENT, "degreeModules": [], "courses": [{"id": "cups", "title": "Cups"}],
                         "modules": [{"id": "m", "courseId": "cups"}],
                         "lessons": [{"id": k, "title": k.title(), "moduleId": "m", "skillIds": [k]} for k in ("rows", "rows2")],
                         "assessments": [{"id": "test", "skillIds": ["rows", "rows2"],
                                          "items": [{"id": k, "skillId": k, "prompt": "Find a row."} for k in ("rows", "rows2")]}]}
        folder = self.repo / "content/steps"
        folder.mkdir()
        tr.write(folder / "cups.json", {"rows": {"steps": [], "teaches": {}, "checked": "end"}})
        tr.begin(self.root, self.repo, "cups", topic="rows")
        scope = json.loads((self.root / "scope.json").read_text())
        self.assertEqual(["rows"], list(scope["small"]))
        self.assertEqual({"lessons/rows/title", "assessments/test/items/rows/prompt"}, {path for path, _, _ in scope["texts"]})
        self.assertEqual({"row": "x"}, scope["terms"])

    def test_a_completed_topic_needs_no_more_translation_requests(self):
        folder = self.repo / "content"
        (folder / "steps").mkdir()
        tr.write(folder / "steps/cups.json", {"rows": {"steps": [], "teaches": {}, "checked": "end"}})
        (folder / "de/steps").mkdir(parents=True)
        tr.write(folder / "de/steps/cups.json", {"rows": {"of": "end"}})
        tr.write(folder / "de/cups.json", {p: [tr.digest(t), t] for p, t, _ in tr.owned(DOCUMENT, "cups")})
        tr.begin(self.root, self.repo, "cups", topic="rows")
        self.assertFalse(course_run.advance(self.root).waiting)
        self.assertEqual({"terms": {}, "texts": {}, "small": {}}, json.loads((self.root / "draft.json").read_text()))

    def test_topic_requires_an_existing_small_lesson_row_and_cannot_mix_with_a_limit(self):
        for args in (["--topic", "missing"], ["--topic", "rows", "--small", "1"]):
            with self.subTest(args=args), redirect_stderr(StringIO()), self.assertRaises(SystemExit) as error:
                tr.main(["start", str(self.root), str(self.repo), "cups", *args])
            self.assertEqual(2, error.exception.code)
            self.assertFalse(self.root.exists())

    def test_small_batch_size_must_be_a_positive_integer(self):
        for size in ("0", "-1", "1.5"):
            with self.subTest(size=size), redirect_stderr(StringIO()), self.assertRaises(SystemExit) as error:
                tr.main(["start", str(self.root), str(self.repo), "cups", "--small", size])
            self.assertEqual(2, error.exception.code)
            self.assertFalse(self.root.exists())

    def test_small_lessons_are_told_as_a_whole(self):
        step = {"id": "wash", **LESSON, "teaches": {"wash": "A wash makes a thing clean."}}
        last = {k: v for k, v in LESSON.items() if k in steps.JOINT}
        folder = self.repo / "content/steps"
        folder.mkdir()
        bank = {"rows": {"steps": [{**step, "checked": "one"}], **last, "checked": "two"}}
        (folder / "cups.json").write_text(json.dumps(bank))
        tr.begin(self.root, self.repo, "cups")
        scope = json.loads((self.root / "scope.json").read_text())
        self.assertEqual((["rows/wash", "rows"], {"row": "x", "wash": "A wash makes a thing clean."}), (list(scope["small"]), scope["terms"]))
        self.answer({"terms": {"row": "Reihe", "wash": "Wäsche"}})
        path = next(p for p in course_run.advance(self.root).waiting if "small" in p.name)
        self.assertIn('"lesson about": "Rows of cups"', path.read_text())
        self.assertIn('"wash": "Wäsche"', path.read_text())
        _, texts = lesson_texts.numbered([step, last])
        german = {n: ["3", "drei"] if isinstance(t, list) else GERMAN[t] for n, t in texts.items()}
        reply = lambda path, value: (self.root / "replies" / f"{path.stem}.json").write_text(json.dumps(value))
        long = next(n for n, t in texts.items() if t == "RINSE")
        reply(path, german | {long: "MIT WASSER SPÜLEN"})
        path = next(p for p in course_run.advance(self.root).waiting if "small" in p.name)
        self.assertIn("too long", path.read_text())  # The names in a figure have to fit.
        reply(path, german)
        path = next(p for p in course_run.advance(self.root).waiting if "small" in p.name)
        self.assertIn(f"{long}| RINSE ‖ SPÜLEN", path.read_text())
        reply(path, {"faults": [{"at": int(long), "problem": "x", "better": "ABSPÜLEN"}]})
        for _ in range(3):  # The lessons that were published before go the usual way.
            for path in course_run.advance(self.root).waiting:
                rows = {str(n): text for n, (_, text) in enumerate(((p, t) for p, t, _ in tr.owned(DOCUMENT, "cups")), 1)}
                reply(path, {"faults": []} if "check" in path.name else rows)
        tr.apply(self.root, self.repo)
        saved = json.loads((self.repo / "content/de/steps/cups.json").read_text())
        self.assertEqual({"rows/wash": "one", "rows": "two"}, {k: row["of"] for k, row in saved.items()})
        self.assertEqual("ABSPÜLEN", saved["rows/wash"]["screens"][0]["tap"])
        self.assertNotIn("title", saved["rows"])  # It stands with the other texts of the published lesson.
        self.assertEqual({}, tr.untold(self.repo, "cups"))
        # After a change of the English lesson its German version is out of date and leaves the bank.
        bank["rows"]["steps"][0]["checked"] = "three"
        (folder / "cups.json").write_text(json.dumps(bank))
        self.assertEqual(["rows/wash"], list(tr.untold(self.repo, "cups")))
        tr.apply(self.root, self.repo)
        self.assertEqual(["rows"], list(json.loads((self.repo / "content/de/steps/cups.json").read_text())))

    @skipUnless(shutil.which("node") and (figures.DRAW.parents[1] / "node_modules/katex").exists(), "the code of the app draws the pictures")
    def test_a_german_name_has_to_fit_into_its_picture(self):
        row = lambda *names: {"screens": [{"text": "Look.", "figure": {"kind": "cells", "rows": [["", list(names)]]}}]}
        english, long = row("tea", "milk", "sugar", "cup", "tray"), row(*("Kräuterteesorte"[i:] for i in range(5)))
        found = tr.unread(["rows/a", "rows/b"], [english, english], [long, english])
        self.assertEqual(1, len(found))
        self.assertRegex(found[0], r"^screen 1: cells: .* is wider than its box\. Nobody .* use shorter names or fewer parts \(rows/a\)$")
        # The author of the English lesson hears of a fault that both pictures have.
        self.assertEqual([], tr.unread(["rows/a"], [long], [long]))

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
        self.assertEqual({"loop": "x"}, json.loads((self.root / "scope.json").read_text())["terms"])

    def test_a_word_with_two_meanings_gets_two_german_words(self):
        """Power is Potenz where people calculate and Leistung where current flows. No course gets a word of a course that it does not need."""
        course = lambda key: {**DOCUMENT["degreeModules"][0], "id": key, "title": key}
        self.document = {**DOCUMENT, "degreeModules": [course(k) for k in ("cups", "math", "lamps", "motors")]}
        self.needs = {"lamps": {"cups"}, "motors": {"lamps"}}
        (self.repo / "content/terminology.json").write_text(json.dumps({"concepts": [
            {"term": "power", "introducedBy": "math:rows", "evidence": "A power multiplies a number by itself."},
            {"term": "power", "introducedBy": "lamps:rows", "evidence": "Power is energy per second."}, {"term": "row", "introducedBy": "cups:rows", "evidence": "A row is a line."}]}))
        for name, words in (("math", {"power": "Potenz"}), ("lamps", {"power": "Leistung"})):
            self.root = self.repo / name
            tr.begin(self.root, self.repo, name)
            scope = json.loads((self.root / "scope.json").read_text())
            self.assertEqual(["power"], list(scope["terms"]))
            (self.root / "draft.json").write_text(json.dumps({"terms": words, "texts": {}}))
            tr.apply(self.root, self.repo)
        self.assertEqual({"power": "Potenz"}, scope["known"])  # A suggestion that this course may reject
        self.assertEqual({"lamps:power": "Leistung", "power": "Potenz"}, json.loads((self.repo / "content/de/terms.json").read_text()))
        words = lambda name: tr.vocabulary(self.repo, self.document, name)
        self.assertEqual(({}, {"power": "Leistung"}), words("motors"))
        self.assertEqual(({"power": "A power multiplies a number by itself."}, {"power": "Potenz"}), words("math"))
        self.assertEqual({"row": "A row is a line."}, words("cups")[0])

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
