"""An explanation that stands alone gets a place in the lesson, and nothing else gets lost."""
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
        row = {"primer": f"{CASE}{LONG}One holds 3 cups. {ROW} {RIM}", "lesson": RULE, "loose": [ROW, RIM], "keep": [], "terms": terms("row", "rim")}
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
                ({"primer": good["primer"] + " more" * 240}, "words outside")):
            found = list(course_join.faults(row, {**good, **change}))
            self.assertTrue(any(word in x for x in found), (word, found))
        self.assertEqual(["give primer and lesson"], list(course_join.faults(row, {"primer": "x"})))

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
        asked = []

        def ask(name, prompt, data, check, _=None):
            asked.append([r["id"] for r in data["Lessons"]])
            reply = {"lessons": {k: new for k in asked[-1]}}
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
        rows = {"cups:l0": [*terms("row"), gone], "cups:l3": [*terms("row"), cited]}
        with mock.patch.object(course_join.term_records, "Lessons") as book, mock.patch.object(course_join.term_records, "check_rows", return_value=[]):
            book.return_value.first_use = lambda node, row: None if row["term"] == "guest" else (0, 0)
            course_join.join(run, draft, rows)
        self.assertEqual([["l0", "l1", "l2"]], asked)
        self.assertEqual((new["primer"], RULE), (draft["units"][0]["tutorial"]["primer"], draft["units"][0]["lesson"]))
        self.assertEqual({"l1": {"text": new}}, draft["revise"])
        self.assertEqual({"cups:l0", "cups:l1", "cups:l3"}, set(rows))
        self.assertEqual(terms("row"), rows["cups:l0"])
        self.assertEqual(1, len(run.open))

    def test_a_published_course_can_be_joined(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)

        def begin(root, workspace, course):
            (root / "scope.json").write_text(json.dumps({"course": course}))

        def join(run, draft, rows):
            draft["revise"]["l0"], rows["cups:l0"] = {"text": {"primer": "x"}}, terms("row")
        def last(run, modules, sizes, draft, rows):
            self.assertEqual(([["l0"]], [0]), ([[r["id"] for r in m["lessons"]] for m in modules], sizes))
            draft["revise"]["l0"]["text"]["lesson"] = "y"
            return draft, rows
        space = SimpleNamespace(compile=lambda: {"degreeModules": [self.lessons("x")]})
        with (mock.patch.object(course_join, "begin", begin), mock.patch.object(course_join, "join", join),
              mock.patch.object(course_run.Run, "install", lambda run, draft: space), mock.patch.object(course_run.Run, "last", last)):
            course_join.start(root, "unused", "cups")
            self.assertEqual([], course_run.advance(root).waiting)
        self.assertEqual({"l0": {"text": {"primer": "x", "lesson": "y"}}}, json.loads((root / "draft.json").read_text())["revise"])
        self.assertEqual({"cups:l0": terms("row")}, json.loads((root / "rows.json").read_text()))
