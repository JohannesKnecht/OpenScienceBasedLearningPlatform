"""Extending a published course must keep every ID, card position and saved schedule."""
from contextlib import redirect_stdout
from copy import deepcopy
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock

from osblp import course_extend as extend

CONTENT = Path(__file__).resolve().parents[1] / "content"
COURSE = "math-probability"


def unit(name, task="A tray holds six rows of three cups. How many cups are there?"):
    return {"id": name, "title": "Rows", "source": "https://en.wikipedia.org/wiki/Rectangle",
            "lesson": "A tray row is a line of cups.", "cards": [["What is a tray row?", "A line of cups."]] * 3,
            "task": task, "answers": ["18"], "solution": "Six threes give eighteen.",
            "tutorial": {"insight": "i", "prompt": "p", "steps": [], "check": "c"},
            "review": {"task": "Ten cups fill two rows. How many are in each?", "answers": ["5"], "solution": "s"},
            "concepts": [{"term": "tray row", "evidence": "A tray row is a line of cups."}],
            "checks": {"practice": "6*3", "review": "10/2"}}


class ExtensionTests(TestCase):
    def setUp(self):
        self.space = extend.Workspace(CONTENT / "workspace.json")
        self.units = self.space.locate(COURSE)[1]["units"]
        self.before = deepcopy(self.units)

    def test_insert_a_lesson_and_append_cards_without_moving_published_ones(self):
        first = self.before[0]["id"]
        extend.install(self.space, {"course": COURSE, "units": [{**unit("tray-rows"), "after": first}],
                                    "revise": {first: {"cards": [["New question?", "New answer."]]}}})
        self.assertEqual([first, "tray-rows"], [u["id"] for u in self.units[:2]])
        self.assertEqual(self.before[0]["cards"], self.units[0]["cards"][:-1])
        self.assertEqual(self.before[1:], self.units[2:])
        self.assertEqual("6*3", self.space.read(extend.CHECKS)[f"{COURSE}:tray-rows/practice"]["check"])

    def test_a_note_extends_the_primer_and_keeps_its_wording(self):
        first = self.before[0]["id"]
        extend.install(self.space, {"course": COURSE, "revise": {first: {"note": "A coin has two sides."}}})
        old = self.before[0]["tutorial"].get("primer", "")
        self.assertEqual((old + " A coin has two sides.").strip(), self.units[0]["tutorial"]["primer"])

    def test_an_opening_stands_first_and_a_concept_can_move_into_a_new_primer(self):
        first, node = self.before[0]["id"], f"{COURSE}:{self.before[0]['id']}"
        count = len(self.space.policy["concepts"])
        rows = [{"term": "coin side", "evidence": s} for s in ("A coin side is a face.", "A coin side is one face.")]
        for row in rows:
            extend.install(self.space, {"course": COURSE, "revise": {first: {"concepts": [row]}}})
        added = self.space.policy["concepts"][count:]
        self.assertEqual([(node, rows[1]["evidence"])], [(c["introducedBy"], c["evidence"]) for c in added])
        extend.install(self.space, {"course": COURSE, "revise": {first: {"opening": "A coin is a disc."}}})
        self.assertTrue(self.units[0]["tutorial"]["primer"].startswith("A coin is a disc."))

    def test_a_correction_changes_one_passage_and_its_evidence(self):
        key = self.before[0]["id"]
        node, text = f"{COURSE}:{key}", self.before[0]["lesson"]
        self.space.policy["concepts"].append({"term": "x", "introducedBy": node, "evidence": text})
        extend.install(self.space, {"course": COURSE, "revise": {key: {"corrections": [[text, "A better sentence."]]}}})
        self.assertEqual("A better sentence.", self.units[0]["lesson"])
        self.assertEqual("A better sentence.", self.space.policy["concepts"][-1]["evidence"])
        self.assertEqual(self.before[0]["cards"], self.units[0]["cards"])
        with self.assertRaises(ValueError):
            extend.correct(self.before[0], [["nowhere to be found", "x"]])

    def test_a_clearer_text_keeps_the_task_the_answers_and_the_cards(self):
        key, old = self.before[0]["id"], self.before[0]
        extend.install(self.space, {"course": COURSE, "revise": {key: {"text": {"primer": "A coin falls.", "lesson": "Count both sides."}}}})
        new = self.units[0]
        self.assertEqual(("A coin falls.", "Count both sides."), (new["tutorial"]["primer"], new["lesson"]))
        for field in old.keys() - {"tutorial", "lesson"}:
            self.assertEqual(old[field], new[field])
        with self.assertRaises(ValueError):
            extend.install(self.space, {"course": COURSE, "revise": {key: {"text": {"primer": "x", "task": "New?"}}}})

    def test_a_clearer_text_also_improves_a_new_guided_example(self):
        key = self.before[0]["id"]
        guide = self.units[0].pop("tutorial")
        extend.install(self.space, {"course": COURSE, "revise": {key: {"tutorial": guide, "text": {"primer": "A coin falls."}}}})
        self.assertEqual({**guide, "primer": "A coin falls."}, self.units[0]["tutorial"])

    def test_a_clearer_ending_keeps_the_titles_the_targets_and_the_other_tasks(self):
        tasks = self.space.exams(COURSE)[COURSE]
        case = next(r for r in self.space.read("programs/math.json") if r["id"] == COURSE)
        old, was = deepcopy(tasks), deepcopy(case)
        ending = {**{k: deepcopy(case[k]) for k in ("lesson", "cards", "solution")}, "task": "Count the coins.",
                  "challenges": [{k: deepcopy(v) for k, v in t.items() if k not in ("title", "targets")} for t in old]}
        ending["challenges"][0]["checks"][0] = "Three coins give eight results."
        more = {"title": "New", "targets": [self.before[0]["id"]], "task": "Plan a game.", "checks": ["It is fair.", "It ends."]}
        extend.install(self.space, {"course": COURSE, "ending": ending, "challenges": [more]})
        self.assertEqual({**was, "task": "Count the coins."}, case)
        first = {**old[0], "checks": ["Three coins give eight results.", *old[0]["checks"][1:]]}
        self.assertEqual([first, *old[1:-1], more, old[-1]], tasks)
        for wrong in ({**ending, "challenges": ending["challenges"][:-1]}, {**ending, "title": "x"}, {"task": "x"}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                extend.install(self.space, {"course": COURSE, "ending": wrong})

    def test_reject_replacing_published_material(self):
        key = self.before[0]["id"]
        for draft in ({"units": [unit(key)]}, {"revise": {"nowhere": {}}},
                      {"revise": {key: {"tutorial": {}}}}, {"revise": {key: {"lesson": "Rewritten."}}},
                      {"units": [{**unit("tray-rows"), "after": "nowhere"}]}):
            with self.subTest(draft), self.assertRaises(ValueError):
                extend.install(extend.Workspace(CONTENT / "workspace.json"), {"course": COURSE, **draft})

    def test_similar_prompts_are_found_despite_small_word_changes(self):
        course = {"units": [unit("one"), {**unit("two", "A tray holds nine rows of three cups. How many cups are there?"),
                                          "review": None, "tutorial": {}}]}
        self.assertEqual([("one/practice", "two/practice")], list(extend.similar(course)))

    def test_a_moved_card_and_an_unchecked_answer_are_errors(self):
        old = {"id": "count", "units": [unit("one")]}
        moved = unit("one")
        moved["cards"] = [["Another?", "Yes."], *moved["cards"]]
        added = unit("two", "Share thirty pens among five people. How many does each get?")
        report = extend.findings(old, {"id": "count", "units": [moved, added]}, "count", {}, {"concepts": []})
        self.assertTrue(any("changed position" in e for e in report["errors"]))
        self.assertTrue(any(e.startswith("two/review: recalculate") for e in report["errors"]))
        # The example is out of sight when the review comes.
        self.assertFalse(any("delayed problem" in e for e in report["errors"]))
        added["review"]["task"] = "Use the rule from the lesson for ten cups in two rows. How many are in each?"
        report = extend.findings(old, {"id": "count", "units": [unit("one"), added]}, "count", {}, {"concepts": []})
        self.assertIn("two: state the assumptions in the delayed problem itself", report["errors"])
        clearer = {**unit("one"), "cards": [["A clearer question?", back] for _, back in unit("one")["cards"]]}
        self.assertFalse(any("changed position" in e for e in extend.findings(old, {"id": "count", "units": [clearer]}, "count", {}, {"concepts": []})["errors"]))
        pairs = [["What is a row?", "A line."], ["What is a tray?", "A plate."]]
        for cards, wrong in (([["What do you call a line of cups?", "A row."], pairs[1]], False), (pairs[::-1], True), (pairs[:1], True)):
            errors = extend.findings({**old, "cards": pairs}, {**old, "cards": cards}, "count", {}, {"concepts": []})["errors"]
            self.assertEqual(wrong, "ending: a published card changed position" in errors)

    def test_a_correction_reaches_a_card_and_prefers_the_whole_field(self):
        old = {**unit("one"), "lesson": "Ten. Ten is a number.", "cards": [["How many?", "Ten."]], "solution": "Count them."}
        new = extend.correct(old, [["Ten.", "Ten pens."], ["How many?", "How many pens lie there?"]])
        self.assertEqual([["How many pens lie there?", "Ten pens."]], new["cards"])
        self.assertEqual(old["lesson"], new["lesson"])

    def test_save_writes_only_changed_banks(self):
        with TemporaryDirectory() as scratch:
            root = Path(scratch)
            (root / "workspace.json").write_text('{"terminology": "terms.json"}')
            (root / "terms.json").write_text('{"concepts": []}')
            space = extend.Workspace(root / "workspace.json")
            self.assertEqual([], space.save())
            space.policy["concepts"].append({"term": "row"})
            self.assertEqual(["terms.json"], space.save())
            self.assertEqual({"concepts": [{"term": "row"}]}, json.loads((root / "terms.json").read_text()))
            with self.assertRaisesRegex(ValueError, "inside"):
                space.read("../other.json")

    def test_a_reviewed_draft_is_installed_without_the_slow_hints(self):
        report = {COURSE: {"errors": ["stop here"], "review": [], "terms": []}}
        with TemporaryDirectory() as scratch, mock.patch.object(extend, "install", return_value=COURSE), \
                mock.patch.object(extend, "inspect", return_value=report) as inspect, redirect_stdout(io.StringIO()):
            draft = Path(scratch) / "draft.json"
            draft.write_text("{}")
            for extra, hints in (([], True), (["--reviewed"], False)):
                with self.assertRaises(SystemExit):
                    extend.main(["apply", str(CONTENT / "workspace.json"), str(draft), *extra])
                self.assertIs(hints, inspect.call_args.kwargs["hints"])

    def test_convert_keeps_recalculation_rules(self):
        from osblp import course_builder
        from test_course_builder import plan, writer
        draft = extend.from_bundle(course_builder.generate(plan(), writer))
        self.assertEqual({"practice": "5*4", "review": "8/2"}, draft["units"][1]["checks"])
        self.assertEqual(["rectangle"], [c["term"] for c in draft["units"][1]["concepts"]])
