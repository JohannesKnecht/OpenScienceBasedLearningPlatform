"""An explanation that stands alone gets a place in the lesson, and nothing else gets lost."""
from contextlib import ExitStack
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase, mock

from osblp import course_join, course_run

CASE = "Two rows of cups stand on a tray. "
ROW, RIM, CUP = "A row is a line of cups.", "A rim is the edge of a cup.", "A cup is a small bowl with a handle."
RULE = ("Count the cups of one row and multiply by the number of rows, so $2 \\cdot 3=6$. This works because every row holds the same "
        "number of cups. If one row is shorter, add the rows one by one instead of that.")
LONG = "The host counts them twice because guests wait outside and nobody may stand without something to drink. "


def terms(*names):
    return [{"term": n, "quote": {"row": ROW, "rim": RIM, "cup": CUP}[n]} for n in names]


class JoinTests(TestCase):
    def test_only_sentences_without_a_neighbour_from_the_example_are_loose(self):
        self.assertEqual([], course_join.loose(f"{ROW} {CASE}", [ROW]))
        self.assertEqual([], course_join.loose(f"{CASE}{ROW} The first row has 3.", [ROW]))
        self.assertEqual([ROW], course_join.loose(f"{CASE}{ROW}\n", [ROW, RIM]))
        self.assertEqual([ROW, RIM], course_join.loose(f"{CASE}{ROW} {RIM} The first row has 3.", [RIM, ROW]))
        self.assertEqual([RIM, CUP], course_join.loose(f"{ROW} {CASE}{RIM} {CUP}", [ROW, RIM, CUP]))

    def test_the_new_texts_keep_sentences_numbers_formulas_and_order(self):
        row = {"primer": f"{CASE}{LONG}One holds 3 cups. {ROW} {RIM}", "lesson": RULE, "loose": [ROW, RIM], "keep": [], "known": [],
               "terms": terms("row", "rim")}
        good = {"primer": f"Cups stand on a tray in two lines. {ROW} {LONG}One row holds 3 cups.", "lesson": f"{RIM} {RULE}"}
        self.assertEqual([], list(course_join.faults(row, good)))
        # A formula may stand in a longer one.
        self.assertEqual([], list(course_join.faults(row, {**good, "lesson": good["lesson"].replace("$2 \\cdot 3=6$", "$2\\cdot 3 = 6 = 1+5$")})))
        for change, word in (
                ({"primer": good["primer"].replace(ROW, "A row is a line.")}, "word for word"),
                ({"lesson": good["lesson"] + " " + RIM}, "use it once"),
                ({"lesson": good["lesson"].replace("$2 \\cdot 3=6$", "6")}, "formula"),
                ({"primer": good["primer"].replace("holds 3", "holds three"), "lesson": good["lesson"].replace("3", "x")}, "numbers"),
                ({"primer": "Take the rim. " + good["primer"]}, "before the sentence"),
                ({"primer": good["primer"] + " And so on;"}, "semicolon"),
                ({"primer": good["primer"] + " more" * 240}, "words (30 to 240) and lesson has")):
            found = list(course_join.faults(row, {**good, **change}))
            self.assertTrue(any(word in x for x in found), (word, found))
        self.assertEqual(["give primer and lesson"], list(course_join.faults(row, {"primer": "x"})))

    def test_two_sentences_may_explain_one_word(self):
        more = "Two rows are equal if they hold the same number of cups."
        row = {"primer": f"{CASE}{LONG}One holds 3 cups. {more} {ROW}", "lesson": RULE, "loose": [more, ROW], "keep": [], "known": [],
               "terms": [{"term": "rows", "aliases": ["row"], "quote": more}, *terms("row")]}
        for first, second in ((ROW, more), (more, ROW)):
            text = f"Cups stand on a tray in two lines. {first} {second} {LONG}One row holds 3 cups."
            self.assertEqual([], list(course_join.faults(row, {"primer": text, "lesson": RULE})))
        late = {"primer": f"Take the first row. {ROW} {more} {LONG}It holds 3 cups.", "lesson": RULE}
        self.assertIn("before the sentence", "".join(course_join.faults(row, late)))

    def test_a_known_explanation_may_go_unless_it_also_explains_another_word(self):
        row = {"primer": f"{CASE}{LONG}One of them holds 3 cups. {ROW} {RIM}", "lesson": RULE, "loose": [ROW, RIM], "keep": [],
               "known": [{"term": "row", "sentence": ROW, "earlier": "A row is a line.", "from": "seats:one"}], "terms": terms("row", "rim")}
        new = {"primer": f"{CASE}{LONG}One of them holds 3 cups.", "lesson": f"{RIM} {RULE}", "drop": ["row"]}
        self.assertEqual([], list(course_join.faults(row, new)))
        self.assertEqual({ROW: {"quote": "A row is a line.", "from": "seats:one"}}, course_join.dropped(row, new))
        self.assertIn("word for word", next(course_join.faults(row, {**new, "drop": []})))
        self.assertIn("listed under known", next(course_join.faults(row, {**new, "drop": ["row", "rim"]})))
        # The author named the word but kept the sentence. Then it still explains the word here.
        self.assertEqual({}, course_join.dropped(row, {**new, "primer": f"{new['primer']} {ROW}"}))
        both = {**row, "terms": [*row["terms"], {"term": "line", "quote": ROW}]}
        self.assertIn("word for word", next(course_join.faults(both, new)))

    def test_only_a_sentence_that_says_nothing_else_can_be_deleted(self):
        text = f"{CASE}{CUP} One cup holds 3 spoons.\n\n{ROW}\n\n{RIM} The tray is full."
        self.assertTrue(all(course_join.single(s, text) for s in (CASE.strip(), CUP, ROW, RIM)))
        self.assertFalse(course_join.single("One cup holds 3 spoons.", text))  # The only place with this number.
        self.assertFalse(course_join.single(CUP, text + " " + CUP))
        self.assertFalse(course_join.single("a line of cups.", text.replace("A row is", "This is")))
        self.assertEqual(text.replace(CUP + " ", ""), course_join.without(text, CUP))
        self.assertEqual(text.replace(ROW + "\n\n", ""), course_join.without(text, ROW))
        self.assertEqual(text.replace(RIM + " ", ""), course_join.without(text, RIM))
        self.assertEqual("One.", course_join.without("One.\n\n" + ROW, ROW))
        self.assertEqual("One.", course_join.without("One. " + ROW, ROW))

    def test_a_sentence_goes_only_if_none_of_its_words_needs_it(self):
        row = {"primer": f"{CASE}{ROW} {LONG}One of them holds 3 cups. {CUP}", "lesson": RULE,
               "known": [{"term": "row", "sentence": ROW, "earlier": "A row is a line.", "from": "seats:one"}],
               "spare": {"row": {"sentence": ROW}, "line": {"sentence": ROW}, "cup": {"sentence": CUP}},
               "terms": [*terms("row", "cup"), {"term": "line", "quote": ROW}]}
        text, gone = course_join.cut(row, {"cup": "Everyone drinks from cups."})
        self.assertEqual({CUP: {"note": "Everyone drinks from cups."}}, gone)
        self.assertEqual({"primer": f"{CASE}{ROW} {LONG}One of them holds 3 cups.", "lesson": RULE}, text)
        self.assertEqual({}, course_join.cut(row, {"row": "earlier"})[1])
        there = {"quote": "A row is a line.", "from": "seats:one"}
        self.assertEqual({ROW: there}, course_join.cut(row, {"line": "Everyone stands in lines.", "row": "earlier"})[1])
        # A very short introduction keeps its sentences.
        self.assertEqual({}, course_join.cut({**row, "primer": f"{CASE}{CUP}"}, {"cup": "Everyone drinks from cups."})[1])

    def lessons(self, *primers):
        return {"id": "cups", "units": [{"id": f"l{i}", "title": "T", "lesson": RULE, "tutorial": {"primer": p}} for i, p in enumerate(primers)]}

    def test_a_better_text_that_uses_a_word_too_early_is_not_taken(self):
        """New and published lessons get the texts. The one that breaks a path stays as it was."""
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        old = f"{CASE}{LONG}{ROW}"
        module = self.lessons(old, old, old, f"{ROW} {CASE}")
        draft = {"course": "cups", "units": [deepcopy(u) for u in module["units"][:1]], "revise": {"l1": {"opening": "x"}}}
        new = {"primer": f"Cups stand in two lines on a big tray. {ROW} {CASE}{LONG}", "lesson": RULE}
        short = {"primer": new["primer"].replace(f"{ROW} ", ""), "lesson": RULE, "drop": ["row"]}
        asked = []

        def ask(name, prompt, data, check, rest):
            asked.append([r["id"] for r in data["Lessons"]])
            # If the author fails for one lesson, the others still get their better text.
            self.assertEqual({"lessons": {"l0": new}}, rest({"lessons": {"l0": new, "l2": {"primer": "x"}, "l3": new}}))
            self.assertEqual({"lessons": {}}, rest({}))
            self.assertEqual([[], [{"term": "row", "sentence": ROW, "earlier": "A row is a line."}], []], [r["known"] for r in data["Lessons"]])
            reply = {"lessons": {k: short if k == "l1" else new for k in asked[-1]}}
            self.assertEqual(([], []), check(reply))
            self.assertIn("not in the list", check({"lessons": {"l3": new}})[0][0])
            # Another lesson quotes this sentence of l1.
            self.assertIn(CASE.strip(), check({"lessons": {"l1": {**new, "primer": new["primer"].replace(CASE, "")}}})[0][0])
            return reply
        space = SimpleNamespace(policy={"concepts": []}, compile=lambda: {"degreeModules": [module]})
        run = SimpleNamespace(course="cups", scope={"about": {}}, open=[], ask=ask, install=lambda d: space,
                              each=lambda items, action: [action(i) for i in items],
                              bank=SimpleNamespace(records={"cups:l1": {"terms": terms("row")}, "cups:l2": {"terms": terms("row")}}, quoted={}),
                              unexplained=lambda d, r: [{"node": "cups:l2", "term": "tray"}] if "l2" in d["revise"] else [])
        cited = {"term": "tray", "quote": "Two rows of cups stand on a tray.", "from": "cups:l1"}
        gone = {"term": "guest", "note": "Everyday sense."}
        rows = {"cups:l0": [*terms("row"), gone], "cups:l3": [*terms("row"), cited, {"term": "line", "quote": ROW, "from": "cups:l1"}]}
        with ExitStack() as stack, mock.patch.object(course_join.term_records, "Lessons") as book, mock.patch.object(course_join.term_records, "check_rows", return_value=[]):
            book.return_value.first_use = lambda node, row: None if row["term"] == "guest" else (0, 0)
            met = {"cups:l1": [(0, {"from": "seats:one", "quote": "A row is a line."})], "cups:l0": [(1, {"from": "seats:one", "quote": "A row is long."})]}
            stack.enter_context(mock.patch.object(course_join.term_records, "fault", return_value=None))
            stack.enter_context(mock.patch.object(course_join.term_records, "evidence", lambda lessons, node, row, records: met.get(node, [])))
            course_join.join(run, draft, rows)
        self.assertEqual([["l0", "l1", "l2"]], asked)
        self.assertEqual((new["primer"], RULE), (draft["units"][0]["tutorial"]["primer"], draft["units"][0]["lesson"]))
        self.assertEqual({"l1": {"text": {"primer": short["primer"], "lesson": RULE}}}, draft["revise"])
        # The learner knows the word already. Every row that quoted the sentence now points to the earlier lesson.
        there = {"quote": "A row is a line.", "from": "seats:one"}
        self.assertEqual([{"term": "row", **there}], rows["cups:l1"])
        self.assertEqual([*terms("row"), cited, {"term": "line", **there}], rows["cups:l3"])
        self.assertEqual({"cups:l0", "cups:l1", "cups:l3"}, set(rows))
        self.assertEqual(terms("row"), rows["cups:l0"])
        self.assertEqual(1, len(run.open))

    def test_what_the_reader_knows_goes_and_no_other_lesson_loses_its_explanation(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        old = f"{CASE}{LONG}One of them holds 3 cups."
        module = self.lessons(f"{old} {CUP}", f"{old} {ROW}", old, f"{old} {RIM}")
        draft = {"course": "cups", "units": [], "revise": {}, "challenges": []}
        why, asked = "Everyone drinks from cups.", []

        def ask(name, prompt, data, check, rest):
            asked.extend((r["id"], r["words"]) for r in data["Lessons"])
            self.assertEqual({"lessons": {"l0": {"cup": why}}}, rest({"lessons": {"l0": {"cup": why, "row": why}}}))
            self.assertIn("three or more words", check({"lessons": {"l0": {"cup": "earlier"}}})[0][0])
            self.assertIn("not one of its words", check({"lessons": {"l0": {"row": why}}})[0][0])
            self.assertIn("not in the list", check({"lessons": {"l2": {}}})[0][0])
            reply = {"lessons": {"l0": {"cup": why}, "l1": {"row": "earlier"}, "l3": {"rim": "Everyone knows the word rim."}}}
            self.assertEqual(([], []), check(reply))
            return reply

        def unexplained(now, rows):
            # l2 relied on the sentence of l0 and has no row of its own. l3 is needed by a lesson that no note can settle.
            late = [("cups:l2", "cup")] if now["revise"].get("l0") and not any(r["term"] == "cup" for r in rows.get("cups:l2", [])) else []
            return [{"node": n, "term": t} for n, t in late + ([("cups:l4", "rim")] if now["revise"].get("l3") else [])]
        space = SimpleNamespace(policy={"concepts": []}, compile=lambda: {"degreeModules": [module]})
        run = SimpleNamespace(course="cups", scope={"about": {}}, open=[], ask=ask, install=lambda d: space, unexplained=unexplained,
                              each=lambda items, action: [action(i) for i in items],
                              bank=SimpleNamespace(records={f"cups:l{i}": {"terms": terms(*t)} for i, t in enumerate((["cup"], ["row"], [], ["rim"]))}, quoted={}))
        rows = {}
        with ExitStack() as stack, mock.patch.object(course_join.term_records, "Lessons") as book:
            book.return_value.first_use = lambda node, row: None if node == "cups:l4" else (0, 0)
            stack.enter_context(mock.patch.object(course_join.term_records, "check_rows", return_value=[]))
            stack.enter_context(mock.patch.object(course_join.term_records, "fault", return_value=None))
            stack.enter_context(mock.patch.object(course_join, "need", return_value="Fill the cup."))
            stack.enter_context(mock.patch.object(course_join.term_records, "evidence", lambda lessons, node, row, records: {
                "cups:l1": [(0, {"from": "seats:one", "quote": "A row is a line."})], "cups:l0": [(1, {"from": "seats:one", "quote": "The cup is easy to spill."})]}.get(node, [])))
            course_join.prune(run, draft, rows)
        # A sentence that only looks like a definition is no earlier explanation.
        self.assertEqual({"l0": {"cup": {"sentence": CUP, "use": "Fill the cup."}},
                          "l1": {"row": {"sentence": ROW, "use": "Fill the cup.", "earlier": "A row is a line."}},
                          "l3": {"rim": {"sentence": RIM, "use": "Fill the cup."}}}, dict(asked))
        self.assertEqual({k: {"text": {"primer": old, "lesson": RULE}} for k in ("l0", "l1")}, draft["revise"])
        self.assertEqual({"cups:l0": [{"term": "cup", "note": why}], "cups:l1": [{"term": "row", "quote": "A row is a line.", "from": "seats:one"}],
                          "cups:l2": [{"term": "cup", "note": why}]}, rows)
        self.assertEqual(["l3: kept the old introduction, because the new one explains a word too late"], run.open)

    def test_a_published_course_can_be_joined(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)

        def begin(root, workspace, course):
            (root / "scope.json").write_text(json.dumps({"course": course}))

        def join(run, draft, rows):
            draft["revise"]["l0"], rows["cups:l0"] = {"text": {"primer": "x"}}, terms("row")

        def close(run, modules, sizes, draft, rows):
            self.assertEqual(([["l0"]], [0]), ([[r["id"] for r in m["lessons"]] for m in modules], sizes))
            draft["revise"]["l0"]["text"]["lesson"] = "y"
        space = SimpleNamespace(compile=lambda: {"degreeModules": [self.lessons("x")]})
        with (mock.patch.object(course_join, "begin", begin), mock.patch.object(course_join, "join", join), mock.patch.object(course_join, "prune"),
              mock.patch.object(course_run.Run, "install", lambda run, draft: space), mock.patch.object(course_join, "close", close)):
            course_join.start(root, "unused", "cups")
            self.assertEqual([], course_run.advance(root).waiting)
        self.assertEqual({"l0": {"text": {"primer": "x", "lesson": "y"}}}, json.loads((root / "draft.json").read_text())["revise"])
        self.assertEqual({"cups:l0": terms("row")}, json.loads((root / "rows.json").read_text()))
