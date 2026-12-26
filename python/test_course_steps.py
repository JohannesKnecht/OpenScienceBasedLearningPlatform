"""A published lesson becomes a row of small lessons. Nobody has to write them again if one of them fails a test."""
from copy import deepcopy
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

from osblp import course_run, course_steps, figures, screens, steps
from osblp.course_extend import Workspace

CONTENT = Path(__file__).resolve().parents[1] / "content"
NUMBERS = iter(range(20, 10**6))


def small(key, word="", **changes):
    """A small lesson that passes every rule. Each call uses new numbers, so no two lessons ask the same."""
    n = next(NUMBERS)
    fact = f"A {word} is a line of cups." if word else f"The tray carries {n} cups."
    act = lambda i: {"text": f"Ana puts {n + i} cups on a tray.", "ask": f"What does she carry after {i} more rounds?", "answers": [str(n * i)], "why": f"Each round brings the same tray.\nShe carries {n * i} cups."}
    row = {"id": key, "title": f"Carry {n} cups", "can": "Count the cups on a tray.", "teaches": {word: fact} if word else {},
           "screens": [{"text": f"Two trays stand on the bar. One holds {n} cups.", "ask": "What do you do first?",
                        "choices": [["Look at the other tray", "It tells you what is missing."], ["Drink", "Then the cups are empty."]]},
                       {"text": fact, "ask": "Which tray is heavier?", "choices": [["The full one", "Cups weigh something."], ["The empty one", "Nothing stands on it."]]},
                       *map(act, range(2, 5))],
           "lesson": "Count the cups on each tray and add both numbers.", "words": {}, "task": f"Ben has {n} trays with 3 cups each. How many cups does he have?",
           "answers": [str(3 * n)], "solution": f"Each tray holds 3 cups.\nHe has {3 * n} cups.",
           "reviews": [{"task": f"Cem fills {n} boxes with {i} jars each. How many jars does he need?", "answers": [str(i * n)], "solution": f"Each box takes the same number.\nHe needs {i * n} jars."} for i in (4, 5, 6)],
           "cards": [[f"What stands on tray {n}, part {i}?", f"Cup {i}", ["Cup 8", "Cup 9"]] for i in (1, 2, 3)]}
    return {**row, **changes}


def old(key, **changes):
    """The screens of a published lesson, which keeps its title, its task and its cards."""
    row, more = small(key, **changes), small(key)["reviews"][:1]
    return {k: v for k, v in row.items() if k in steps.JOINT | {"id", "lesson"}} | {"reviews": [*row["reviews"], *more]}


def published(key, **changes):
    n = next(NUMBERS)
    return {"id": key, "node": f"cups:{key}", "title": f"Rows {n}", "task": f"A bar has {n} rows of 2 cups. How many cups are there?", "answers": [str(2 * n)],
            "solution": f"Each row holds 2 cups.\nThere are {2 * n} cups.", "cards": [[f"What stands in row {n}?", "Cups."]], "text": "Rows are lines.", "words": {}, "needs": [], **changes}


def step(key, *new):
    return {"id": key, "can": "Count the cups on a tray.", "words": list(new), "shape": "do", "case": "a tray in a bar"}


class StepsTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ("requests", "replies"):
            (self.root / name).mkdir()
        self.asked, self.scope = [], {
            "course": "cups", "workspace": "unused", "steps": True, "about": {"title": "Cups", "goal": "Serve a bar."}, "start": ["sum"], "ending": [], "terms": {},
            "cues": ["what is a mug?"], "lessons": [published("rows", words={"row": "A row is a line."}), published("trays", needs=["ruler"])],
            "outside": {"sum": {"course": "Numbers", "title": "Add two numbers", "words": {"sum": "The sum is the result."}},
                        "ruler": {"course": "Numbers", "title": "Read a ruler", "words": {}},
                        "half": {"course": "Numbers", "title": "Cut in halves", "words": {"half": "A half is one of two equal parts."}, "gives": "Cut a thing in halves.", "after": -1, "with": ["cut"]},
                        "cut": {"course": "Numbers", "title": "Cut a thing", "words": {}, "gives": "Cut a thing.", "after": -1, "with": []},
                        "late": {"course": "Numbers", "title": "Pack trays", "words": {}, "gives": "Pack trays.", "after": 0, "with": []}}}
        self.save()

    def save(self):
        (self.root / "scope.json").write_text(json.dumps(self.scope))

    def play(self, model, limit=40):
        """Let a function answer every request until the draft is ready."""
        for _ in range(limit):
            run = course_run.advance(self.root)
            if not run.waiting:
                return json.loads((self.root / "draft.json").read_text()), json.loads((self.root / "open.json").read_text())
            for path in run.waiting:
                text, data = path.read_text(), {}
                for part in text.split("\n\n# Data\n\n")[1].split("\n\n## "):
                    if "\n\n```json\n" in part:
                        name, value = part.removeprefix("## ").split("\n\n```json\n", 1)
                        data[name] = json.loads(value.split("\n```")[0])
                stage = path.stem.split("-")[0]
                self.asked.append((path.stem.rsplit("-", 1)[0], data, text))
                (self.root / "replies" / f"{path.stem}.json").write_text(json.dumps(model(stage, path.stem, data)))
        self.fail(f"still waiting after {limit} rounds: {[n for n, *_ in self.asked[-5:]]}")

    def model(self, stage, stem, data):
        """An author without faults, a solver with the key and a reader who agrees."""
        if stage == "steps":
            return {"changes": []} if "review" in stem else {"lessons": [{"id": "rows", "steps": [step("line", "row"), step("count")]}, {"id": "trays", "needs": ["half"], "steps": [step("carry")]}]}
        if stage == "screens":
            rows = [x for lesson in data["Lessons"] for x in [*(small(s["id"], *s["words"]) for s in lesson["steps"]), old(lesson["id"])]]
            self.keys = {x["id"]: x for x in rows}
            return {"lessons": rows}
        if stage == "try":
            rows = {x["id"]: x for lesson in self.scope["lessons"] for x in [lesson]}
            return {"answers": {x["id"]: {k: v[0] for k, v in screens.key({**rows.get(x["id"], {}), **self.current(x["id"])}).items()} for x in data["Lessons"]}, "doubts": []}
        return {"changes": []}

    def current(self, key):
        return self.keys[key]

    def test_a_course_without_faults_needs_one_pass(self):
        draft, points = self.play(self.model)
        self.assertEqual([], points)
        names = [n.rsplit("-", 1)[0] if n[-1].isdigit() else n for n, *_ in self.asked]
        self.assertEqual(["steps", "steps-review", "screens", "try-1", "walk"], names)
        rows = draft["lessons"]
        self.assertEqual({"rows": ["line", "count"], "trays": ["carry"]}, {k: [x["id"] for x in v["entry"]["steps"]] for k, v in rows.items()})
        self.assertEqual({"row"}, set(steps.taught(rows["rows"]["entry"])))
        self.assertEqual(["half"], rows["trays"]["needs"])
        for lesson in self.scope["lessons"]:
            entry, unit = rows[lesson["id"]]["entry"], {**lesson, **rows[lesson["id"]]["published"]}
            self.assertEqual({"lesson"}, set(rows[lesson["id"]]["published"]))
            steps.check("cups", {lesson["id"]: unit}, {lesson["id"]: entry})
            with self.assertRaisesRegex(ValueError, "changed after the last test"):
                steps.check("cups", {lesson["id"]: {**unit, "answers": ["1"]}}, {lesson["id"]: entry})

    def test_the_planner_sees_what_the_learner_knows_and_may_send_him_to_a_basic_lesson(self):
        self.play(self.model)
        plan, author = self.asked[0][1], next(d for n, d, _ in self.asked if n.startswith("screens"))
        self.assertEqual(({"Numbers": ["Add two numbers"]}, {"sum": "The sum is the result."}), (plan["Earlier lessons"], plan["Known words"]))
        self.assertEqual(["ruler", "half", "cut", "late"][1:], [x["id"] for x in plan["Lessons on offer"]])
        self.assertEqual([["Read a ruler"]], [x["needs"] for x in plan["Lessons"] if x["needs"]])
        self.assertEqual(["Add two numbers", "Read a ruler", "Cut in halves", "Cut a thing"], author["Earlier lessons"]["Numbers"])
        self.assertIn("half", author["Known words"])

    def test_a_plan_needs_new_ids_every_word_and_offers_that_come_first(self):
        run = course_steps.Steps(self.root)
        run.old = {r["id"]: r for r in run.scope["lessons"]}
        run.place = {k: i for i, k in enumerate(run.old)}
        good = [{"id": "rows", "steps": [step("line", "Row")]}, {"id": "trays", "steps": [], "needs": ["late"]}]
        self.assertEqual([], run.sound(good, run.scope["lessons"], []))
        for change, word in ((good[:1], "every old lesson once"), ([{"id": "rows", "steps": [step("line")]}, good[1]], "no step up to here has these words: row"),
                             ([{**good[0], "steps": [step("trays", "row")]}, good[1]], "trays: this id is in use"),
                             ([{**good[0], "needs": ["late"]}, good[1]], "it builds on a later lesson"), ([{**good[0], "needs": ["none"]}, good[1]], "none is not on offer"),
                             ([{**good[0], "steps": [{**step("line", "row"), "shape": "joke"}]}, good[1]], "joke is no shape"),
                             ([{**good[0], "steps": [step("line", "row", "a", "b", "c")]}, good[1]], "4 new words"[2:]),
                             ([{**good[0], "steps": [{"id": "line"}]}, good[1]], "a step needs can")):
            self.assertTrue(any(word in x for x in run.sound(change, run.scope["lessons"], [])), word)

    def test_a_wrong_key_and_a_broken_rule_reach_the_reader_who_repairs_them(self):
        fine = {}

        def model(stage, stem, data):
            if stage == "screens":
                reply = self.model(stage, stem, data)
                row = reply["lessons"][0]
                fine["line"] = deepcopy(row)
                row["screens"][2]["answers"], row["can"] = ["7"], " ".join(["count"] * 20)
                return reply
            if stage == "walk":
                self.asked.append(("seen", data["Findings"], ""))
                self.keys["line"] = fine["line"]
                return {"changes": [{"lesson": "line", "screen": 3, "kind": "truth", "problem": "The key is wrong.", "new": fine["line"]["screens"][2]},
                                    {"lesson": "line", "field": "can", "kind": "word", "problem": "It is too long.", "new": fine["line"]["can"]}]}
            return self.model(stage, stem, data)

        def current(key):
            return fine.get(key, self.keys[key])
        self.current = current
        draft, points = self.play(model)
        self.assertEqual([], points)
        found = next(d for n, d, _ in self.asked if n == "seen")
        self.assertEqual({"line"}, {x["lesson"] for x in found})
        self.assertTrue(any("the key says “7”" in x["point"] for x in found) and any("`can` has 20 words" in x["point"] for x in found), found)
        self.assertEqual(fine["line"]["screens"], draft["lessons"]["rows"]["entry"]["steps"][0]["screens"])
        self.assertEqual(["try-1-1", "walk-1", "try-1-2"], [n for n, *_ in self.asked if n.startswith(("try", "walk", "amend"))])

    def test_points_that_nobody_repairs_stay_visible_and_a_refused_doubt_is_settled(self):
        def model(stage, stem, data):
            reply = self.model(stage, stem, data)
            if stage == "screens":
                reply["lessons"][1]["can"] = " ".join(["count"] * 20)
            if stage == "try":
                reply["doubts"] = [{"lesson": "count", "where": "2", "problem": "Both trays may be heavy."}]
            return reply
        draft, points = self.play(model)
        self.assertEqual(["`can` has 20 words. Use at most 12 (count)"], points)
        self.assertIn("carry", json.dumps(draft))

    def test_the_whole_course_finds_repeated_cards_and_words_that_come_too_early(self):
        run = course_steps.Steps(self.root)
        run.old = {r["id"]: r for r in run.scope["lessons"]}
        run.place, run.path = {k: i for i, k in enumerate(run.old)}, [{"id": k, "steps": []} for k in run.old]
        one, two = small("one", cards=[["What is a mug?", "A cup."], ["What is a jar?", "Glass."], ["What is a lid?", "A cover."]]), small("two", "row")
        self.assertEqual({"one": ["another card asks the same question: What is a mug?"]}, run.across([one, two]))
        two["cards"][0] = ["What is a jar?", "Glass."]
        one["screens"][0]["text"] = "Each row has cups. Two trays stand on the bar."
        found = run.across([one, two])
        self.assertIn("it uses “row”, which the later lesson two explains", found["one"])
        self.assertEqual(["another card asks the same question: What is a jar?"], found["two"])
        one["words"] = {"row": "a line of cups"}
        self.assertNotIn("it uses “row”, which the later lesson two explains", run.across([one, two])["one"])
        self.assertEqual({"two": [f"the lesson one asks the same problem: {one['task']}"]}, run.across([{**one, "cards": []}, {**small("two"), "task": one["task"]}]))

    @skipUnless(shutil.which("node") and (figures.DRAW.parents[1] / "node_modules/katex").exists(), "the code of the app draws the pictures")
    def test_the_author_hears_of_a_picture_and_a_formula_that_nobody_can_read(self):
        run = course_steps.Steps(self.root)
        run.old = {r["id"]: r for r in run.scope["lessons"]}
        run.place, run.path = {k: i for i, k in enumerate(run.old)}, [{"id": k, "steps": []} for k in run.old]
        clear, full = small("clear"), small("full")
        clear["screens"][2]["figure"] = {"kind": "cells", "rows": [["", ["tea", "milk", "sugar"]]]}
        full["screens"][2]["figure"] = {"kind": "cells", "rows": [["", [f"fourteen signs{i}"[-14:] for i in range(5)]]]}
        clear["screens"][1]["why"], full["screens"][1]["why"] = "It is $□ + 1$, so `$x$` costs $5.", "It is $\\half{4}$."
        found = run.across([clear, full])
        self.assertEqual(["full"], list(found))
        self.assertIn("screen 2: formula: “$\\half{4}$” cannot be drawn. Write the formula in another way", found["full"])
        self.assertIn("screen 3: cells: “ourteen signs0” is wider than its box. Nobody could read that on a phone, so use shorter names or fewer parts", found["full"])

    def test_an_article_is_no_sign_and_a_common_word_is_asked_about_three_times(self):
        run = course_steps.Steps(self.root)
        run.old = {r["id"]: r for r in run.scope["lessons"]}
        run.place, run.path = {k: i for i, k in enumerate(run.old)}, [{"id": k, "steps": []} for k in run.old]
        rows = [small(name) for name in ("one", "two", "three", "four", "five")]
        for i, row in enumerate(rows):
            row["cards"] = [[f"What is jar {i}{k}?", "Glass."] for k in range(3)]
            row["screens"][0]["text"] = f"A tray holds one piece. It is tray {i}."
        rows[1]["screens"][0]["text"] += " The price is $a+2$."
        last = small("last", "A", cards=[["What is a lid?", "A cover."]])
        last["teaches"] |= {"piece": "A piece is a part."}
        found = run.across([*rows, last])
        early = {k: [x for x in v if "later lesson last" in x] for k, v in found.items()}
        self.assertEqual({k: ["it uses “piece”, which the later lesson last explains"] for k in ("one", "two", "three")}, {k: v for k, v in early.items() if v})
        rows[1]["screens"][0]["text"] = "The price is $A+2$."
        self.assertIn("it uses “A”, which the later lesson last explains", run.across([*rows, last])["two"])

    def test_two_authors_may_choose_the_same_id(self):
        parts = course_steps.Steps.unique([[{"id": "a"}, {"id": "b"}], [{"id": "a"}, {"id": "a-2"}]])
        self.assertEqual(["a", "b", "a-2", "a-2-2"], [x["id"] for part in parts for x in part])

    def test_repairs_count_screens_as_the_reader_saw_them(self):
        row = {**small("one"), "screens": [{"ask": str(i)} for i in range(1, 5)]}
        new, touched = course_steps.apply([row, small("two")], [
            {"lesson": "one", "screen": 1, "new": None}, {"lesson": "one", "before": 2, "new": {"ask": "a"}}, {"lesson": "one", "screen": 2, "new": {"ask": "b"}},
            {"lesson": "one", "before": 5, "new": {"ask": "z"}}, {"lesson": "one", "field": "can", "new": "Count."}, {"before lesson": "two", "new": {"id": "mid"}}])
        self.assertEqual((["one", "mid", "two"], {"one", "mid"}), ([x["id"] for x in new], touched))
        self.assertEqual((["a", "b", "3", "4", "z"], "Count."), ([s["ask"] for s in new[0]["screens"]], new[0]["can"]))
        self.assertEqual(["1", "2", "3", "4"], [s["ask"] for s in row["screens"]])
        rows = [row, {**small("two"), "old": True}]
        for change, word in (({"lesson": "none"}, "none of these"), ({"lesson": "one", "screen": 9, "new": {}}, "no screen 9"), ({"lesson": "one", "screen": 1, "new": {}}, "complete screen"),
                             ({"lesson": "two", "field": "title", "new": "x"}, "cannot change"), ({"lesson": "two", "field": "cards", "new": []}, "keep the number"),
                             ({"lesson": "one", "field": "words", "new": []}, "same form"), ({"before lesson": "one", "new": {"id": "x"}}, "complete new one"),
                             ({"before lesson": "one", "new": small("two")}, "use a new id")):
            self.assertIn(word, course_steps.misfit(rows, change, {"one", "two"}))
        self.assertIsNone(course_steps.misfit(rows, {"lesson": "one", "screen": 1, "new": None}, set()))

    def test_a_repair_may_add_to_a_screen_or_change_the_kind_of_the_last_problem(self):
        row = small("one")
        reply, build = [["8", "The first round is missing.", "2 * 4"]], {"task": "Build it.", "build": ["4", "+", "2"], "as": "math", "solution": "Take both.\nAdd them."}
        (new,), _ = course_steps.apply([row], [{"lesson": "one", "screen": 3, "add": {"replies": reply}}, {"lesson": "one", "screen": 3, "add": {"why": "Look.\nCount."}},
                                               {"lesson": "one", "field": "problem", "new": build}])
        self.assertEqual({**row["screens"][2], "replies": reply, "why": "Look.\nCount."}, new["screens"][2])
        # The program adds the other right order of the tiles by itself.
        self.assertEqual((build["build"], [["2", "+", "4"]]), (new["build"], new["also"]))
        self.assertEqual((False, True), ("answers" in new, "answers" in row))
        self.assertEqual("", steps.misshapen(new))
        for change, word in (({"lesson": "one", "screen": 3, "add": {"hint": "x"}}, "holds fields of the screen 3"), ({"lesson": "one", "field": "problem", "new": {"task": "x", "solution": "y"}}, "one kind of question"),
                             ({"lesson": "two", "field": "problem", "new": build}, "cannot change")):
            self.assertIn(word, course_steps.misfit([row, {**small("two"), "old": True}], change, set()))

    def test_finished_lessons_are_taken_up_again_without_a_new_plan(self):
        self.play(self.model)
        done = json.loads((self.root / "draft.json").read_text())
        fresh = self.root / "again"
        course_steps.renew(fresh, self.root)
        self.asked, first = [], self.root

        def model(stage, stem, data):
            if stage == "renew":
                self.assertEqual(["line", "count", "rows", "carry", "trays"], [x["id"] for x in data["Lessons"]])
                line, change = data["Lessons"][0], [["What is a tray?", "Wood."]] * 3
                self.keys["line"] = {**line, "title": "Carry them"}
                return {"changes": [{"lesson": "line", "field": "title", "problem": "Dull.", "new": "Carry them"}]}
            return self.model(stage, stem, data)
        self.root = fresh
        draft, points = self.play(model)
        self.assertEqual((["renew-1", "try-1-2"], []), ([n for n, *_ in self.asked], points))
        self.assertEqual("Carry them", draft["lessons"]["rows"]["entry"]["steps"][0]["title"])
        self.assertEqual({k: v for k, v in done["lessons"].items() if k == "trays"}, {k: v for k, v in draft["lessons"].items() if k == "trays"})
        self.root = first

    def test_somebody_can_read_the_first_packet_before_the_rest_is_written(self):
        (self.root / "first").write_text("1")
        written = lambda: [name for name, *_ in self.asked if name.startswith("screens")]
        with patch.object(course_steps, "MOST", 3):
            with self.assertRaises(FileNotFoundError):
                self.play(self.model)
            self.assertEqual(["screens-1"], written())
            (self.root / "first").unlink()
            self.play(self.model)
        self.assertEqual(["screens-1", "screens-2"], written())

    def test_two_courses_may_ask_the_same_question_if_its_answer_is_clear(self):
        doubt = lambda courses="ab", **places: course_steps.doubtful({k.replace("_", ":"): v for k, v in places.items()}, courses)
        self.assertFalse(doubt(a_one="A line of cups.", b_one="A row of numbers."))
        self.assertFalse(doubt(a_one="7", b_one="$7$."))
        self.assertTrue(doubt(a_one="Resistance.", b_one="Radius."))
        self.assertFalse(doubt(a_one="Resistance.", b_one=""))
        self.assertTrue(doubt(a_one="7", a_two="7"))
        self.assertFalse(doubt("c", a_one="Resistance.", b_one="Radius."))

    def test_groups_of_neighbours_have_about_the_same_size(self):
        self.assertEqual([[5, 5], [5, 5]], course_steps.shares([5, 5, 5, 5], 10, int))
        self.assertEqual([[1, 1, 9], [9, 1, 1]], course_steps.shares([1, 1, 9, 9, 1, 1], 11, int))
        self.assertEqual([[40]], course_steps.shares([40], 10, int))

    def test_a_published_course_gives_the_words_that_its_tasks_and_later_courses_need(self):
        rows = [{"id": k, "node": f"cups:{k}", "title": k, "task": t, "solution": "", "cards": []} for k, t in (("a", "Lift a tray."), ("b", "Count the rows."), ("c", "Pour."))]
        taught = {"cups:a": [{"term": w} for w in ("row", "tray", "rim", "mug", "lid")], "cups:b": [{"term": "row"}]}
        out = course_steps.duties(rows, taught, lambda node, term: ["a mug"], "Wipe the rim.")
        self.assertEqual({"a": ["tray", "mug"], "b": ["row"], "c": ["rim"]}, {k: [t["term"] for t in v] for k, v in out.items()})
        with TemporaryDirectory() as folder:
            course_steps.begin(Path(folder) / "run", CONTENT / "workspace.json", "school-geometry")
            scope = json.loads((Path(folder) / "run/scope.json").read_text())
        self.assertTrue(all(r["tasks"] and r["cards"] and "task" not in r for r in scope["lessons"]))
        self.assertTrue(any(r["needs"] for r in scope["lessons"]) and any("gives" in o for o in scope["outside"].values()))


def draft(space, catalog, course):
    """Artificial small lessons for a published course. Each one teaches a word that later texts still need."""
    rows, everything = list(course_steps.published(space, catalog, course)), course_steps.lexicon(space, catalog)
    needed = course_steps.duties(rows, everything, lambda node, term: [], json.dumps(course_steps.ending(catalog, course)))
    lessons = {}
    for n, row in enumerate(rows):
        new = [t["term"] for t in needed[row["id"]]]
        parts = []
        for i in range(0, max(1, len(new)), 2):
            part = small(f"{row['id']}-part-{i}")
            part["teaches"] = {w: f"Here the word {w} stands for a line of cups on tray {i}." for w in new[i:i + 2]}
            part["screens"][1]["text"] = " ".join(part["teaches"].values()) or part["screens"][1]["text"]
            parts.append({**part, "checked": steps.stamp(part)})
        entry = {**{k: v for k, v in old(row["id"]).items() if k in steps.JOINT}, "steps": parts}
        texts = {"lesson": f"Keep the idea {n} of {course} in mind."}
        frozen = {**{k: row[k] for k in ("task", "answers", "solution", "cards") if "task" in row}, **texts}
        lessons[row["id"]] = {"needs": [], "entry": {**entry, "checked": steps.stamp(entry, frozen)}, "published": texts}
    return {"course": course, "lessons": lessons}


class OrderTests(TestCase):
    def test_each_course_follows_those_that_it_builds_on(self):
        catalog = Workspace(CONTENT / "workspace.json").compile()
        needs, rows = course_steps.builds_on(catalog), course_steps.order(catalog, {"computer-science"}, ["ee", "math"])
        self.assertEqual(needs.keys() - {"computer-science"}, set(rows))
        self.assertEqual(len(set(rows)), len(rows))
        place = {c: i for i, c in enumerate(rows)}
        late = {(c, d) for c in rows for d in needs[c] if d in place and place[d] > place[c]}
        # Some school courses build on each other. Nothing else may come too late.
        self.assertTrue(all(c.startswith("school-") and d.startswith("school-") for c, d in late), late)
        self.assertLess(place["school-math"], place["school-geometry"])
        self.assertLess(max(place[c] for c in place if c.startswith("ee-")), min(place[c] for c in place if c.startswith("bio-")))


class InstallTests(TestCase):
    """The whole workspace compiles here, so all questions about one installation share it."""
    BASE, DEGREE = "school-geometry", "econ-firm"

    @classmethod
    def setUpClass(cls):
        cls.space = Workspace(CONTENT / "workspace.json")
        cls.before = cls.space.compile()
        cls.drafts = [draft(cls.space, cls.before, course) for course in (cls.BASE, cls.DEGREE)]
        cls.installed = deepcopy(cls.space)
        for row in cls.drafts:
            course_steps.install(cls.installed, row)
        cls.after = course_steps.settle(cls.installed, [cls.BASE, cls.DEGREE])

    def degree(self, catalog):
        return next(m for m in catalog["degreeModules"] if m["id"] == self.DEGREE)

    def base(self, catalog):
        parts = {m["id"] for m in catalog["modules"] if m["courseId"] == self.BASE}
        return [row for row in catalog["lessons"] if row["moduleId"] in parts]

    def test_no_rule_finds_a_fault_afterwards(self):
        self.assertEqual([], course_steps.verify(self.installed, self.installed.compile(), [self.BASE, self.DEGREE]))

    def test_everything_that_learners_have_saved_keeps_its_place(self):
        pick = lambda row, keys: {k: row.get(k) for k in keys}
        kept = ("id", "title", "task", "answers", "solution", "review", "cards", "source")
        self.assertEqual([pick(u, kept) for u in self.degree(self.before)["units"]], [pick(u, kept) for u in self.degree(self.after)["units"]])
        kept = ("id", "title", "definitions", "assessmentId", "objective")
        self.assertEqual({r["id"]: pick(r, kept) for r in self.base(self.before)}, {r["id"]: pick(r, kept) for r in self.base(self.after)})
        self.assertEqual(self.before["assessments"], self.after["assessments"])
        self.assertEqual(self.before["flashcards"], self.after["flashcards"])

    def test_old_cards_get_wrong_answers_and_a_question_may_accept_several_spellings(self):
        space, wrong = deepcopy(self.space), ["Not this one.", "Nor this one."]
        first = {}
        for row in deepcopy(self.drafts):
            key, lesson = next(iter(row["lessons"].items()))
            before = next(r for r in course_steps.published(self.space, self.before, row["course"]) if r["id"] == key)
            texts, entry = lesson["published"], {k: v for k, v in lesson["entry"].items() if k != "checked"}
            texts["cards"] = [[q, a, wrong] for q, a in before["cards"]]
            if "tasks" in before:
                texts["tasks"] = [{**t, "answers": [*t["answers"], "another spelling"]} for t in before["tasks"]]
            frozen = {**{k: before[k] for k in ("task", "answers", "solution") if "task" in before}, **{k: texts[k] for k in ("lesson", "cards") if "task" in before or k == "lesson"}}
            lesson["entry"]["checked"] = steps.stamp(entry, frozen)
            first[row["course"]] = (key, before)
            course_steps.install(space, row)
        after = space.compile()
        key, _ = first[self.DEGREE]
        self.assertTrue(all(card[2:] == [wrong] for card in next(u for u in self.degree(after)["units"] if u["id"] == key)["cards"]))
        key, before = first[self.BASE]
        lesson = next(r for r in self.base(after) if r["id"] == key)
        self.assertTrue(lesson["definitions"] and all(d["wrong"] == wrong for d in lesson["definitions"]))
        self.assertTrue(all(c["wrong"] == wrong for c in after["flashcards"] if c["prerequisites"] == [key]))
        self.assertEqual([len(i["options"]) for a in self.before["assessments"] for i in a["items"]], [len(i["options"]) for a in after["assessments"] for i in a["items"]])
        self.assertEqual([[q, a, wrong] for q, a in before["cards"]], next(r for r in course_steps.published(space, after, self.BASE) if r["id"] == key)["cards"])

    def test_the_catalog_knows_the_titles_and_leaves_the_screens_in_the_bank(self):
        for course, rows in ((self.BASE, self.base(self.after)), (self.DEGREE, self.degree(self.after)["units"])):
            bank = self.installed.read(f"steps/{course}.json")
            for row in rows:
                self.assertEqual([(s["id"], s["title"], s["can"]) for s in bank[row["id"]]["steps"]], [tuple(s.values()) for s in row["steps"]])
                self.assertNotIn("screens", row)
        self.assertEqual({}, {r["id"]: r["workedExamples"] for r in self.base(self.after) if r["workedExamples"]})
        self.assertNotIn(self.DEGREE, self.installed.read(course_steps.COMPACT))

    def test_a_base_course_becomes_one_path(self):
        rows = self.base(self.after)
        self.assertEqual([r["id"] for r in course_steps.lessons_of(self.installed, self.BASE)], [r["id"] for r in rows])
        for before, row in zip(rows, rows[1:]):
            self.assertIn(before["id"], row["prerequisiteSkillIds"], row["id"])

    def test_each_new_word_has_its_sentence_on_a_screen(self):
        records = self.installed.read("term-records.json")
        for row in self.drafts:
            for key, lesson in row["lessons"].items():
                node = f"{self.DEGREE}:{key}" if row["course"] == self.DEGREE else key
                want = steps.taught(lesson["entry"])
                self.assertEqual(want, {t["term"]: t["quote"] for t in records[node]["terms"]})
        nodes = {f"{self.DEGREE}:{u['id']}" for u in self.degree(self.after)["units"]} | {r["id"] for r in self.base(self.after)}
        for spec in self.installed.policy["concepts"]:
            if spec["introducedBy"] in nodes:
                self.assertIn(spec["evidence"], {t["quote"] for t in records[spec["introducedBy"]]["terms"]})

    def test_a_course_needs_small_lessons_for_every_published_one(self):
        part = deepcopy(self.drafts[1])
        lost = next(iter(part["lessons"]))
        del part["lessons"][lost]
        with self.assertRaisesRegex(ValueError, f"give each published lesson its small lessons: {lost}"):
            course_steps.install(Workspace(CONTENT / "workspace.json"), part)
        # A second run may bring single lessons.
        again = deepcopy(self.installed)
        course_steps.install(again, part)
        self.assertEqual(self.installed.read(f"steps/{self.DEGREE}.json"), again.read(f"steps/{self.DEGREE}.json"))

    def test_a_course_that_other_small_lessons_build_on_keeps_their_words(self):
        """School courses build on each other. No published text needs this word any more, but a small lesson of the other course does."""
        word, home, user = "equal sign", "school-addition", "shape-scale"
        drafts, kept = deepcopy(self.drafts), []
        with TemporaryDirectory() as folder:
            for mention in (False, True):
                place = Path(folder) / f"{mention}/workspace.json"
                shutil.copytree(CONTENT, place.parent)
                space = Workspace(place)
                if mention:
                    lesson = drafts[0]["lessons"][user]["entry"]["steps"][0]
                    lesson["screens"][0]["text"] += f" An {word} stands between them."
                    lesson["checked"] = steps.stamp(lesson)
                for row in drafts:
                    course_steps.install(space, row)
                course_steps.settle(space, [self.BASE, self.DEGREE])
                space.save()
                course_steps.begin(Path(folder) / f"run-{mention}", place, "school-math")
                scope = json.loads((Path(folder) / f"run-{mention}/scope.json").read_text())
                kept.append(word in {t["term"] for t in scope["terms"][home]})
                # The divided course is on offer to later courses with all of its words.
                self.assertTrue(any(o["words"] for o in scope["outside"].values()))
        self.assertEqual([False, True], kept)

    def test_clearer_words_reach_the_task_the_review_and_the_cards(self):
        space, rows = Workspace(CONTENT / "workspace.json"), deepcopy(self.drafts)
        key = next(iter(rows[1]["lessons"]))
        unit = space.read(space.manifest["bachelor"][course_steps.field_of(space, self.DEGREE)])[self.DEGREE]["units"][0]
        review = {"task": "Type the number three.", "answers": ["3"], "solution": "It is 3."}
        task = {"task": "Type the number two.", "answers": ["2"], "solution": "It is 2."}
        rows[1]["lessons"][key]["published"] |= {**task, "review": review}
        course_steps.install(space, rows[1])
        self.assertEqual(task, {k: unit[k] for k in task})
        self.assertEqual(review, space.read(space.manifest["reviewProblems"])[f"{self.DEGREE}:{key}"])
        key, lesson = next(iter(rows[0]["lessons"].items()))
        unit = next(r for r in course_steps.lessons_of(space, self.BASE) if r["id"] == key)
        given = next(iter(course_steps.published(space, self.before, self.BASE)))
        cards = [[f"New question {i}?", f"New answer {i}."] for i in range(len(given["cards"]))]
        tasks = [{**deepcopy(t), "task": f"New task {i}."} for i, t in enumerate(given["tasks"])]
        lesson["published"] |= {"cards": cards, "tasks": tasks}
        terms = [d["term"] for d in unit["definitions"]]
        # A card that asked for a German word gets a question about the idea.
        fact = next(c for c in course_steps.facts_of(space) if c["prerequisites"][0] == key)
        fact |= {"kind": "translation", "sourceLanguage": "en", "targetLanguage": "de"}
        course_steps.install(space, rows[0])
        self.assertEqual((f"New question {len(terms)}?", "definition", False), (fact["front"], fact["kind"], "sourceLanguage" in fact or "targetLanguage" in fact))
        self.assertEqual((terms, "New question 0?"), ([d["term"] for d in unit["definitions"]], unit["definitions"][0]["question"]))
        self.assertEqual("New task 0.", unit["practice"][0]["prompt"])
        self.assertFalse({"introduction", "explanation", "example"} & unit.keys())

    def test_a_later_change_of_a_screen_needs_a_new_test(self):
        bank = self.installed.read(f"steps/{self.DEGREE}.json")
        units = {u["id"]: u for u in self.degree(self.after)["units"]}
        self.assertIsNone(steps.check(self.DEGREE, units, bank))
        self.assertEqual(bank, json.loads(steps.encode(bank)))
        self.assertEqual(sum(len(e["steps"]) for e in bank.values()), sum(line.startswith("    {") for line in steps.encode(bank).splitlines()))
        key = next(iter(bank))
        for path, reason in ((("screens", 0, "ask"), "its screens or its task changed"), (("steps", 0, "task"), "changed after its last test"),
                             (("steps", 0, "id"), "invalid or repeated ID"), (("steps", 0, "hint"), "unexpected")):
            broken = deepcopy(bank)
            place = broken[key]
            for part in path[:-1]:
                place = place[part]
            place[path[-1]] = "Other words"
            with self.assertRaisesRegex(ValueError, reason):
                steps.check(self.DEGREE, units, broken)
        with self.assertRaisesRegex(ValueError, "changed after the last test"):
            steps.check(self.DEGREE, {**units, key: {**units[key], "answers": ["7"]}}, bank)
        with self.assertRaisesRegex(ValueError, "unknown lesson"):
            steps.check(self.DEGREE, units, {"nowhere": bank[key]})
