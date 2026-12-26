"""The fixed rules for small screens and their figures. Each broken version stands for a fault that a model made."""
from copy import deepcopy
from unittest import TestCase

from osblp import figures, screens
from test_course_steps import old, small

FIGURES = {
    "line": {"from": 0, "to": 10, "step": 2, "unit": "km", "ranges": [[2, 5, "walk"]], "points": [[7, "shop"]]},
    "bars": {"bars": [["Mon", 3], ["Tue", 0]], "unit": "cups"},
    "cells": {"rows": [["food", ["tea", "rice"]], ["packs", ["2", ""]]], "below": ["left", ""]},
    "grid": {"rows": 2, "columns": 5, "fill": [["eaten", 3], ["left", 2]]},
    "graph": {"edges": [["A", "B", "bus"], ["B", "C"]], "nodes": ["D"], "arrows": True},
    "time": {"to": 10, "unit": "hours", "rows": [["program", [[0, 10]]], ["water", [[7, 8]]]]},
    "wave": {"to": 4, "rows": [["door", [[0, 0], [1, 1], [3, 0]]]], "levels": ["shut", "open"], "points": [[1, "bell"]]},
    "plot": {"x": ["hours", 0, 4], "y": ["price", 0, 20], "curves": [["2x + b", "rent"]], "points": [[1, 5, "P"]], "slider": ["b", 0, 10, 1, 2]},
    "draw": {"points": {"A": [0, 0], "B": [4, 0], "_c": [4, 3]}, "lines": [["A", "B", "4 m"], ["B", "_c"]], "circles": [["A", 1]], "angles": [["A", "B", "_c", "90°"]]},
    "lines": {"lines": ["SOAP", "RINSE", "DRY"]},
    "switches": {"boxes": [["lamp A", 1], ["lamp B", 1]], "rule": "a*b", "total": "room", "levels": ["dark", "light"]},
}


def changed(value, path, new):
    """A copy with another value at a path such as `rows/0/1`."""
    out = deepcopy(value)
    *way, last = path.split("/")
    place = out
    for part in way:
        place = place[int(part) if isinstance(place, list) else part]
    place[int(last) if isinstance(place, list) else last] = new
    return out


class FigureTests(TestCase):
    def test_each_kind_has_a_sound_example(self):
        self.assertEqual(set(figures.KEYS), set(FIGURES))
        for kind, figure in FIGURES.items():
            self.assertEqual([], figures.faults({"kind": kind, **figure}), kind)

    def test_a_figure_that_the_app_cannot_draw_is_found(self):
        cases = [("line", "to", 0, "is empty"), ("line", "step", 0.1, "too many"), ("line", "points/0/0", 11, "not on the line"), ("line", "ranges/0/1", 12, "leaves the picture"),
                 ("bars", "bars/0/1", -1, "negative"), ("bars", "bars/0/0", "a name that is too long", "too long"), ("bars", "bars/0/1", "3", "another form"),
                 ("cells", "below", ["left"], "`below` needs 2"), ("cells", "rows/0/1", ["x"] * 13, "13 boxes"), ("cells", "rows/0/1", ["passenger", *"abcde"], "at most 6 characters"),
                 ("cells", "rows/0/1/0", "$x$", "without $"), ("grid", "fill/0/1", 9, "more squares"), ("grid", "fill/0/1", 1.5, "whole squares"), ("grid", "rows", 40, "1 to 12 rows"),
                 ("graph", "edges/0/1", "A", "connected with itself"), ("graph", "edges/0", ["A"], "another form"), ("time", "rows/1/1/0/1", 12, "leaves the picture"),
                 ("wave", "rows/0/1/1/0", 9, "rising moments"), ("wave", "rows/0/1/1/1", 2, "`levels` names"), ("wave", "points/0/0", 5, "not on the axis"),
                 ("plot", "curves/0/0", "2q", "cannot read the formula"), ("plot", "curves/0/0", "900 + x", "leaves the picture"), ("plot", "points/0/1", 30, "leaves the picture"),
                 ("plot", "slider/0", "e", "one small letter"), ("plot", "slider/4", 11, "starts outside"), ("draw", "lines/0/1", "Z", "are no points"),
                 ("draw", "points/B", [0, 0], "has no length"), ("draw", "circles/0/1", 0, "needs a radius"), ("lines", "lines/0", "x" * 61, "too long"),
                 ("switches", "boxes", [["8", 8]], "Use 2 to 8"), ("switches", "levels", ["dark"], "names the results 0 to 0"), ("switches", "rule", "a+z", "are called a to b")]
        for kind, path, new, reason in cases:
            found = figures.faults(changed({"kind": kind, **FIGURES[kind]}, path, new))
            self.assertTrue(any(reason in x for x in found), (kind, path, new, found))
        self.assertIn("unknown kind", figures.faults({"kind": "photo"})[0])
        self.assertIn("missing ['to']", figures.faults({"kind": "line", "from": 1})[0])
        self.assertIn("unknown ['color']", figures.faults({"kind": "bars", **FIGURES["bars"], "color": "red"})[0])
        self.assertIn("“Sun” is marked", figures.faults({"kind": "bars", **FIGURES["bars"], "mark": ["Sun"]})[0])

    def test_a_formula_reads_as_the_app_reads_it(self):
        for text, x, value in (("2x^2 - sqrt(x)", 4, 30), ("-x^2", 3, -9), ("2(x + 1)/4", 1, 1), ("x·2 − 1", 2, 3), ("2 sin(x)", 0, 0), ("2^-x", 1, .5)):
            self.assertAlmostEqual(value, figures.formula(text)({"x": x}), msg=text)
        for text in ("2 +", "(x", "x)", "sin x", "2..5", ""):
            with self.assertRaises((ValueError, KeyError), msg=text):
                figures.formula(text)({"x": 1})


class ScreenTests(TestCase):
    def faults(self, row, is_old=False):
        return screens.lesson(row, is_old)

    def test_a_sound_lesson_passes(self):
        self.assertEqual([], self.faults(small("sum")))
        row = {**old("sum"), "title": "Sums", "task": "What is 1 + 1?", "answers": ["2"], "solution": "Count both.\nIt is 2.", "cards": [["What is a sum?", "The result of adding.", ["One of the added numbers.", "The larger of two numbers."]]]}
        self.assertEqual([], self.faults(row, True))
        # The app checks the cards of a published lesson too.
        self.assertRegex(self.faults({**row, "cards": [["What is a sum?", "The result of adding."]]}, True)[0], "two wrong answers")

    def test_each_screen_asks_one_thing_that_somebody_can_answer_on_a_phone(self):
        good = small("sum")["screens"][0]
        figure = {"kind": "cells", "rows": [["food", ["tea", "rice", "tea"]]]}
        tap = {"figure": figure, "ask": "Which food is white?", "tap": "rice", "why": "Look for the grains.\nRice is white."}
        cases = [({**good, "answers": ["2"]}, "exactly one of"), ({**good, "ask": " "}, "needs `ask`"), ({**good, "hint": "x"}, "unknown ['hint']"),
                 ({k: v for k, v in good.items() if k != "text"}, "show a text or a figure"), ({**good, "text": "cup " * 49}, "the text has 49 words"),
                 ({**good, "ask": "cup " * 31}, "the question has 31 words"), ({**good, "choices": good["choices"][:1]}, "two to four"),
                 ({**good, "choices": [["Drink", "Yes, well done."], ["Wait", "Then it is cold."]]}, "judges with “Yes”"),
                 ({**good, "choices": [["Drink", "The cup is full."], ["Wait", "Sorry, that is wrong."]]}, "judges with “Sorry”"),
                 ({**good, "choices": [["Drink", ""], ["Wait", "Then it is cold."]]}, "a text and a feedback"),
                 ({"text": "One cup.", "ask": "How many?", "answers": ["1"]}, "`why` has 0 lines"), ({**tap, "why": "Rice is white."}, "`why` has 1 lines"), ({**tap, "why": "cup " * 26 + "\nRice."}, "a line of `why` has 26 words"),
                 ({"text": "One cup.", "ask": "How many?", "answers": ["the only cup that stands on the brown table"], "why": "Look.\nOne."}, "nobody types"),
                 ({"text": "Cups.", "ask": "Sort them.", "order": ["a", "b"], "why": "Look.\nSo."}, "three to five"),
                 ({"text": "Cups.", "ask": "Match.", "pairs": [["a", "1"], ["b", "1"]], "why": "Look.\nSo."}, "without a repeated half"),
                 ({**tap, "tap": "tea"}, "has to stand once"), ({**tap, "tap": "salt"}, "has to stand once"), ({**tap, "figure": {**figure, "mark": ["rice"]}}, "gives the answer away"),
                 ({k: v for k, v in {**tap, "text": "Food."}.items() if k != "figure"}, "needs a figure")]
        self.assertEqual([], list(screens.screen(good)))
        self.assertEqual([], list(screens.screen(tap)))
        for screen, reason in cases:
            found = list(screens.screen(screen))
            self.assertTrue(any(reason in x for x in found), (reason, found))
        # A table is not a text that somebody reads word by word.
        self.assertEqual([], list(screens.screen({**good, "text": "Look at the cups.\n| a | b |\n| - | - |\n" + "| cup | cup |\n" * 30})))

    def test_a_lesson_stays_small_and_shows_every_new_word(self):
        row = small("sum", "tray row")
        self.assertEqual([], self.faults(row))
        cases = [({"screens": row["screens"][:3]}, "3 screens"), ({"screens": [row["screens"][0]] * 5}, "two kinds of questions"), ({"lesson": "cup " * 43}, "`lesson` has 43 words"),
                 ({"can": "cup " * 16}, "`can` has 16 words"), ({"teaches": {"tray row": "Nobody shows this."}}, "is on no screen"),
                 ({"teaches": dict.fromkeys("abcd", row["screens"][1]["text"])}, "4 new words"), ({"words": {"saucer": "A small plate."}}, "no screen uses “saucer”"),
                 ({"reviews": row["reviews"][:2]}, "2 reviews"), ({"cards": row["cards"][:2]}, "2 cards"),
                 ({"screens": [row["screens"][0]] * 4 + [row["screens"][2]]}, "4 screens with `choices`"), ({"choices": [["a", "A."], ["b", "B."]], "answers": None}, "one guess in three"),
                 ({"reviews": [{"task": f"Cup {i}?", "solution": "Look.\nA.", "choices": [["a", "A."], ["b", "B."]]} for i in range(3)]}, "only one review"),
                 ({"screens": [*row["screens"], {**row["screens"][0], "choices": None, "why": "Look.\nSo.", "build": ["4", "+", "2"], "as": "math"},
                               {"figure": {"kind": "grid", "rows": 2, "columns": 5}, "ask": "Color 3.", "switch": 3, "why": "Look.\nSo."}]}, "`build`, `switch` are too many kinds"), ({"title": "cup " * 10}, "at most 7 words"),
                 ({"reviews": [*row["reviews"][:2], {k: row[k] for k in ("task", "answers", "solution")}]}, "the same problem stands twice"),
                 ({"cards": [*row["cards"][:2], ["Is a cup round?", "Yes."]]}, "yes-or-no"), ({"cards": [*row["cards"][:2], ["What stands on the tray in this picture?", "A cup."]]}, "means nothing on a card"),
                 ({"cards": [*row["cards"][:2], ["What is a tray?", "cup " * 15]]}, "the answer has 15 words"),
                 ({"cards": [*row["cards"][:2], ["What does an empty cup hold?", "Nothing."]]}, "Give two wrong answers"), ({"lesson": "A **tray row** is a line."}, "remove the stars"),
                 ({"cards": [*row["cards"][:2], ["What is a tray?", "A flat plate."]]}, "Give two wrong answers"), ({"cards": [*row["cards"][:2], ["What is a tray?", "A flat plate.", ["A cup."]]]}, "two different wrong answers"),
                 ({"cards": [*row["cards"][:2], ["What is a tray?", "A flat plate with a rim for cups.", ["A cup.", "A lid."]]]}, "its length gives it away")]
        for change, reason in cases:
            found = self.faults({k: v for k, v in {**row, **change, "screens": [{k: v for k, v in s.items() if v is not None} for s in {**row, **change}["screens"]]}.items() if v is not None})
            self.assertTrue(any(reason in x for x in found), (reason, found))
        for answer in ("12", "$6.4$", "Tenths.", "+", "−3"):
            self.assertEqual([], self.faults({**row, "cards": [*row["cards"][:2], ["What is a tray?", answer]]}), answer)
        for card in (["Does a cup or a tray hold tea?", "A cup."], ["Why does soap stay on the car?", "No line told the machine to rinse."]):
            self.assertEqual([], [x for x in self.faults({**row, "cards": [*row["cards"][:2], card]}) if "yes-or-no" in x])

    def test_a_first_line_that_gives_the_answer_goes_to_a_reader(self):
        row = small("sum")
        self.assertEqual([], list(screens.notes(row)))
        number = row["screens"][2]["answers"][0]
        row["screens"][2]["why"] = f"${number}$ cups are on the tray.\nCount them."
        row["reviews"][1]["solution"] = f"The number {row['reviews'][1]['answers'][0]}0 is too large.\nCount them."
        self.assertEqual([f"screen 3: a learner who missed it sees the first line of the reason as help, and it holds the answer “{number}”"], list(screens.notes(row)))

    def test_a_program_in_a_text_keeps_its_lines(self):
        block = lambda *lines: "\n".join(["```", *lines, "```"])
        for before, after in (
            ("What does this program show?\nx = 4\nif x > 3:\n    x = x + 1\nprint(x)", f"What does this program show?\n{block('x = 4', 'if x > 3:', '    x = x + 1', 'print(x)')}"),
            # The question may follow, an empty line can stand between, and a wrong line belongs to the program too.
            ("This line should show 12:\n\nprint(21\n\nWhat is missing?", f"This line should show 12:\n{block('print(21')}\nWhat is missing?"),
            ('Python runs this.\nd = {"tea": 2,\n     "milk": 3}\nprint(d["tea"])\nWhat appears?', f"Python runs this.\n{block('d = {{"tea": 2,'.replace('{{', '{'), '     "milk": 3}', 'print(d["tea"])')}\nWhat appears?"),
            ("Which line shows 7?\n1. `x = 7`\n2. `print(x)`", f"Which line shows 7?\n{block('1. x = 7', '2. print(x)')}"),
            ("What does the query give?\nSELECT name\nFROM shop\nWHERE price > 3", f"What does the query give?\n{block('SELECT name', 'FROM shop', 'WHERE price > 3')}"),
        ):
            row = small("one", text=before)
            self.assertEqual(after, screens.laid_out(before))
            self.assertEqual(after, screens.complete({**row, "task": before})["task"])
        for text in ("x = 4", "Two shops sell tea.\na = 3\nb = 5", "One of these fits.\nA: `x > 5`\nB: `x < 5`", "Look at the note.\nfor each guest:\n    set a plate",
                     "Python runs `x = 4`.\nx = 4 gives the name a value.", "The file holds two lines.\ncap\ncoat", f"It is laid out already.\n{block('x = 4')}", "$x = 4$\n$y = 5$"):
            self.assertEqual(text, screens.laid_out(text))
        # The task of an old lesson is published, so only its new screens and reviews change.
        program = "What does this program show?\nprint(3)"
        published = screens.complete({**old("two"), "old": True, "task": program})
        self.assertEqual(program, published["task"])

    def test_a_solver_gets_no_key_and_mixed_choices(self):
        row = small("sum")
        view, right = screens.blind(row), screens.key(row)
        shown = str(view)
        for secret in (row["solution"], row["screens"][0]["choices"][0][1], row["screens"][2]["why"]):
            self.assertNotIn(secret, shown)
        self.assertEqual(row["screens"][0]["choices"][0][0], view["screens"][0]["choices"][right["1"][0]])
        replies = {place: accepted[0] for place, accepted in right.items()}
        self.assertEqual([], list(screens.differences(row, replies)))
        self.assertEqual([{"where": "task", "key": row["answers"][0], "given": "7"}], list(screens.differences(row, {**replies, "task": "7"})))
        self.assertEqual("Cup 2", view["card 2"]["choices"][right["card 2"][0]])
        self.assertTrue(all(screens.mixed(n, k) != list(range(n)) and sorted(screens.mixed(n, k)) == list(range(n)) for n in range(2, 6) for k in range(50)))
