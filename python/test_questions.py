"""Every kind of question has one sound example. Each broken version stands for a fault that an author can make."""
from unittest import TestCase

from osblp import questions, runs
from osblp.answer_checks import agrees

LINE = {"kind": "line", "from": 0, "to": 1, "step": .5}
SWITCHES = {"kind": "switches", "boxes": [["8", 8], ["4", 4], ["2", 2], ["1", 1]], "total": "sum"}
FOOD = {"kind": "graph", "arrows": True, "edges": [["grass", "rabbit"], ["grass", "mouse"], ["rabbit", "fox"], ["mouse", "fox"], ["mouse", "owl"]]}
GOOD = {
    "choices": {"choices": [["Fold it again", "Each fold doubles the layers."], ["Cut it", "A cut adds no layer."]]},
    "answers": {"answers": ["8", "eight"], "replies": [["6", "This adds 2 layers. A fold doubles all of them.", "4 + 2"], ["none", "The paper is still there."]]},
    "order": {"order": ["Boil", "Pour", "Drink"], "spare": [["Freeze", "Ice does not brew."]]},
    "pairs": {"pairs": [["cup", "tea"], ["plate", "cake"]]},
    "tap": {"figure": FOOD, "tap": ["rabbit", "mouse"], "from": ["rabbit", "mouse", "owl"], "replies": [["owl", "No arrow goes from the owl to the fox."]]},
    "build": {"build": ["4", "+", "2", "×", "k"], "as": "math", "spare": [["(4 + 2)", "This pays the 4 coins again for each kilometre."]], "replies": [["4 × 2 + k", "Here each start costs twice."]]},
    "fill": {"fill": {"head": ["line", "`a`", "`b`"], "rows": [["`a = 3`", "3", "–"], ["`b = a`", "3", ["3"]], ["`a = 5`", ["5"], ["3"]]]}, "replies": [["8", "Nothing is added here."]]},
    "place": {"figure": LINE, "place": {"at": .7, "snap": .05, "near": .05}, "replies": [[.4, "This is less than a half."]]},
    "switch": {"figure": SWITCHES, "switch": 11},
}


def faults(kind, shown=(), **changes):
    return list(questions.faults({k: v for k, v in {**GOOD[kind], **changes}.items() if v is not None}, agrees, shown))


class QuestionTests(TestCase):
    def test_each_kind_has_a_sound_example(self):
        self.assertEqual(set(questions.KINDS), set(GOOD))
        for kind in GOOD:
            self.assertEqual([], faults(kind), kind)

    def test_a_question_that_cannot_be_answered_or_gives_itself_away_is_found(self):
        cases = [
            ("answers", {"replies": [["6", "This adds 2 layers.", "4 + 3"]]}, "the calculation that gives 6"), ("answers", {"replies": [["6", "This adds 2 layers."]]}, "a third entry"),
            ("answers", {"replies": [["6", "This adds 2 layers.", "6"]]}, "a third entry"), ("answers", {"replies": [["eight", "One fold is missing."]]}, "a right answer"),
            ("answers", {"replies": [["none", "No, that is less."]]}, "judges with “No”"), ("choices", {"replies": []}, "replies does not belong to `choices`"),
            ("order", {"spare": [["Boil", "Twice."]]}, "belongs to the answer too"), ("order", {"spare": [["Freeze", ""]]}, "is empty"),
            ("tap", {"tap": ["rabbit", "mouse", "owl"]}, "does not fit"), ("tap", {"from": ["rabbit", "owl"]}, "belongs into `from`"), ("tap", {"tap": ["cat"]}, "has to stand once"),
            ("tap", {"replies": [["grass", "Grass has no enemy here."]]}, "nobody can tap"), ("tap", {"figure": None}, "needs a figure"),
            ("build", {"as": "text"}, "`as` says"), ("build", {"as": None}, "`as` says"), ("build", {"build": ["4", "+"]}, "2 tiles"), ("build", {"build": ["4", "+", "two times k"]}, "1 to 10 characters"),
            ("build", {"spare": [["k", "Again."]]}, "belongs to the answer too"), ("build", {"build": ["4", "+", "k"], "spare": [["8 ÷ 2", "Half of eight."]], "replies": None}, "is right too"),
            ("build", {"replies": [["4 + k × 2", "Swapped."]]}, "a right answer"), ("build", {"replies": [["4 + 9 × k", "Nine."]]}, "nobody can build"), ("build", {"also": [["4", "+", "k"]]}, "exactly the same tiles"),
            ("fill", {"fill": {"head": ["line", "`a`"], "rows": [["`a = 3`", ["4"]], ["`a = 5`", ["5"]]]}, "replies": None}, "after the line `a = 3` a is 3, not 4"),
            ("fill", {"fill": {"head": ["line", "a"], "rows": [["a = 3", ["3"]], ["a = 5", ["5"]]]}, "replies": None}, "between backticks"),
            ("fill", {"fill": {"rows": [["10 × 6 =", ["60"]], ["4 × 6 =", ["25"]]]}, "replies": None}, "is no equation"), ("fill", {"fill": {"rows": [["10", "60"]]}}, "0 empty boxes"),
            ("fill", {"fill": {"rows": [["10", ["60"]], ["4"]]}}, "same number of boxes"), ("fill", {"from": ["3", "4"]}, "a right one for each box"),
            ("fill", {"fill": {"rows": [["a very long explanation of the row", ["6"]]]}}, "A phone shows"), ("fill", {"fill": {"rows": [["10", ["a long answer"]]]}}, "into a small box"),
            ("place", {"place": {"at": .72, "snap": .05}}, "cannot stand at 0.72"), ("place", {"figure": SWITCHES}, "needs a figure of the kind `line`"), ("place", {"place": {"at": 1.2, "snap": .1}}, "cannot stand"),
            ("place", {"figure": {**LINE, "points": [[.7, "A"]]}}, "already marks"), ("place", {"replies": [[.7, "This is more than a half."]]}, "a right place"), ("place", {"place": {"at": .7, "snap": .05, "near": .3}}, "too many places"),
            ("switch", {"switch": 16}, "no state"), ("switch", {"switch": 0}, "before the learner does anything"), ("switch", {"figure": {**SWITCHES, "boxes": [[c, 1] for c in "abcd"]}, "switch": 2}, "luck is enough"),
            ("switch", {"figure": {"kind": "grid", "rows": 2, "columns": 5}, "switch": 11}, "nobody can color 11"), ("switch", {"figure": LINE}, "needs a figure of the kind `switches`"),
        ]
        for kind, change, reason in cases:
            found = faults(kind, **change)
            self.assertTrue(any(reason in x for x in found), (kind, change, reason, found))
        self.assertIn("exactly one of", list(questions.faults({**GOOD["choices"], **GOOD["answers"]}, agrees))[0])
        self.assertIn("the finished line already stands on the screen", faults("build", ["The price is $4 + 2 × k$."]))

    def test_every_order_of_the_tiles_with_the_same_meaning_is_right(self):
        def others(form, *tiles):
            return questions.complete({"build": list(tiles), "as": form}).get("also", [])
        self.assertEqual([["2", "×", "k", "+", "4"], ["4", "+", "k", "×", "2"], ["k", "×", "2", "+", "4"]], others("math", "4", "+", "2", "×", "k"))
        self.assertIn(["7", "=", "3", "+", "x"], others("math", "x", "+", "3", "=", "7"))
        self.assertEqual([["2", "·", "(", "4", "+", "3", ")"], ["(", "3", "+", "4", ")", "·", "2"], ["2", "·", "(", "3", "+", "4", ")"]].sort(), others("math", "(", "4", "+", "3", ")", "·", "2").sort())
        self.assertEqual([], others("math", "12", "÷", "3"))
        self.assertEqual([["total", "=", "5", "+", "total"]], others("code", "total", "=", "total", "+", "5"))
        self.assertEqual([["b = 4", "a = 3", "print(a + b)"]], others("lines", "a = 3", "b = 4", "print(a + b)"))
        self.assertEqual([], others("lines", "total = 0", "for k in [1, 2]:", "    total = total + k", "print(total)"))
        # A program that nobody can run here keeps the order of its author.
        self.assertEqual([], others("lines", "import math", "print(math.pi)", "print(2)"))

    def test_instructions_that_look_like_python_names_keep_their_order(self):
        row = {"as": "lines", "build": ["RED", "BLUE", "BLUE", "RED"]}
        self.assertEqual(row, questions.complete(row))
        self.assertTrue(questions.right("build", row, "acbd", range(4), agrees))  # The two blue tiles are alike.
        self.assertFalse(questions.right("build", row, "bacd", range(4), agrees))
        self.assertFalse(questions.arrangements(("x = 2", "LEFT", "RIGHT"), "lines"))
        self.assertFalse(questions.arrangements(("abs(1)", "abs(2)", "abs(3)"), "lines"))
        # Explicit alternatives and independent assignments still count.
        explicit = {**row, "also": [["BLUE", "RED", "RED", "BLUE"]]}
        self.assertEqual(explicit, questions.complete(explicit))
        self.assertEqual((("b = 4", "a = 3"),), questions.arrangements(("a = 3", "b = 4"), "lines"))

    def test_the_value_of_a_code_expression_matters_even_without_print(self):
        self.assertFalse(questions.arrangements(("a", "-", "b"), "code"))
        self.assertEqual((("b", "+", "a"),), questions.arrangements(("a", "+", "b"), "code"))

    def test_a_spare_tile_may_mean_something_else_only_at_the_border(self):
        def same(tile, *tiles, form="code"):
            return any("is right too" in x for x in questions.faults({"build": list(tiles), "as": form, "spare": [[tile, "It says something else."]], "ask": "?"}, agrees))
        # 9 itself, a text and a dish that is only salty tell these tiles apart. The first two numbers did not.
        for tile, *tiles in ((">", "print(", "age", ">=", "9", ")"), ("27", "print(", "shelf", "==", '"27"', ")"), ("salty", "plain =", "(not sweet)", "and", "(not salty)"),
                             ("<", "ok =", "a", "<=", "b")):
            self.assertFalse(same(tile, *tiles), tile)
        self.assertFalse(same('    print("Beep")', "if closed:", '    print("Heat")', 'print("Beep")', form="lines"))
        self.assertTrue(same("9.0", "print(", "age", ">=", "9", ")"))
        self.assertTrue(same("not sweet", "plain =", "(not sweet)", "and", "(not salty)"))
        row = questions.complete({"build": ["plain =", "(not sweet)", "and", "(not salty)"], "as": "code"})
        self.assertEqual([["plain =", "(not salty)", "and", "(not sweet)"]], row["also"])

    def test_a_reply_is_judged_by_what_it_does(self):
        def right(kind, given, order=(), **row):
            row = {**GOOD[kind], **row}
            return questions.right(kind, row, given, order or list(range(questions.parts(row))), agrees)
        for kind, good, bad in (
                ("choices", ["a"], ["b", ""]), ("answers", ["8", "Eight", " 8.0 "], ["6", ""]), ("order", ["abc", "a, b, c"], ["acb", "abcd", "ab"]), ("pairs", ["ab"], ["ba"]),
                ("tap", [["mouse", "rabbit"], ["Rabbit", "mouse"]], ["rabbit", ["mouse", "owl"], ["rabbit", "mouse", "owl"]]), ("build", ["abcde", "abedc", "cdeba", list("edcba")], ["abcd", "fdeba", "aaaaa", "abcdz"]),
                ("fill", [["3", "5", "3"], "3, 5, 3", "3 5 3"], [["3", "5", "5"], "3", ""]), ("place", [.7, "0.75", "0,7"], [.8, "", "0.7 0.7"]),
                ("switch", [["8", "2", "1"], ["1", "2", "8"]], [["8", "4"], [], ["8", "2", "9"], "8"])):
            for given in good:
                self.assertTrue(right(kind, given), (kind, given))
            for given in bad:
                self.assertFalse(right(kind, given), (kind, given))
        self.assertTrue(right("choices", "b", [1, 0]))
        squares = {"figure": {"kind": "grid", "rows": 2, "columns": 5}, "switch": 3}
        self.assertTrue(right("switch", 3, **squares) and right("switch", "3 squares", **squares) and not right("switch", "4", **squares))
        point = {"figure": {"kind": "plot", "x": ["x", 0, 6], "y": ["y", 0, 6]}, "place": {"at": [2, 5], "snap": 1}}
        self.assertTrue(right("place", [2, 5], **point) and right("place", "(2, 5)", **point) and not right("place", [5, 2], **point))

    def test_somebody_without_the_key_can_answer_in_the_form_that_the_view_asks_for(self):
        secrets = {"answers": "eight", "tap": "all", "fill": "['3']", "place": "0.7", "switch": "11"}
        for kind, row in GOOD.items():
            order = list(range(questions.parts(row)))[::-1]
            view = questions.view(row, order)
            for answer in questions.key(row, order):
                self.assertTrue(questions.right(kind, row, answer, order, agrees), (kind, answer))
            self.assertNotIn("replies", view)
            if kind in secrets and kind != "tap":
                self.assertNotIn(secrets[kind], str(view))
        self.assertEqual({"head": ["line", "`a`", "`b`"], "rows": [["`a = 3`", "3", "–"], ["`b = a`", "3", "?1"], ["`a = 5`", "?2", "?3"]]}, questions.view(GOOD["fill"], [])["table"])
        self.assertEqual({"a": "(4 + 2)", "b": "k", "c": "×", "d": "2", "e": "+", "f": "4"}, questions.view(GOOD["build"], [5, 4, 3, 2, 1, 0])["tiles"])
        self.assertEqual(["mouse", "owl", "rabbit"], sorted(questions.view(GOOD["tap"], [])["tap all"]))


class RunTests(TestCase):
    def test_the_programs_of_beginners_run(self):
        for code, shown, left in (("a = 3\nb = a\na = 5", "", {"a": 5, "b": 3}), ("for k in range(3):\n    print(k * 2)", "0\n2\n4\n", {"k": 2}),
                                  ("def twice(x):\n    return 2 * x\nprint(twice(4))", "8\n", {}), ("names = ['Ana', 'Ben']\nnames.append('Cem')\nprint(len(names), names[-1])", "3 Cem\n", {"names": ["Ana", "Ben", "Cem"]}),
                                  ("x = 7\nwhile x > 1:\n    x = x // 2", "", {"x": 1})):
            output, state = runs.run(runs.parsed(code))
            self.assertEqual((shown, left), (output, {k: v for k, v in state.items() if k in left}), code)

    def test_a_program_from_outside_cannot_leave_or_run_forever(self):
        for code in ("import os", "open('x')", "().__class__", "exec('1')", "a = [].append.__self__", "x ="):
            tree = runs.parsed(code)
            if tree:
                with self.assertRaises(Exception, msg=code):
                    runs.run(tree)
        self.assertIsNone(runs.parsed("x = 9 ** 9 ** 9"))
        self.assertIsNone(runs.parsed("x = f'{1:>99999}'"))
        for code in ("while True:\n    pass", "x = 'a'\nwhile True:\n    x = x + x", "x = list(range(10 * 1000 * 1000))"):
            with self.assertRaises(OverflowError, msg=code):
                runs.run(runs.parsed(code))
