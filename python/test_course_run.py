"""A course run must resume, reject faulty replies and never hide a disputed answer."""
from contextlib import redirect_stdout
from copy import deepcopy
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import time
from types import SimpleNamespace
from unittest import TestCase, mock

from osblp import course_run, programs
from osblp.course_text import paragraphs, style


def lesson(key, **changes):
    row = {
        "id": key, "title": f"Lesson {key}", "source": "https://en.wikipedia.org/wiki/Set",
        "lesson": "A tray row holds cups side by side. Count the cups of one row and multiply by the number of rows. "
                  "This works because every row holds the same number of cups. If one row is shorter, add the rows one by one instead.",
        "cards": [["What is a tray row?", "A line of cups on a tray."],
                  ["When may you multiply rows by cups?", "When every row holds equally many cups."],
                  ["Which operation handles uneven rows?", "Addition."]],
        "task": "A tray holds six rows of three cups. How many cups are there?", "answers": ["18"],
        "solution": "Six rows of three cups give $6\\cdot 3=18$ cups.",
        "tutorial": {"primer": "A tray row is a line of cups. Rows stand behind each other.", "insight": "Think of rows as equal steps.",
                     "prompt": "A shelf has two rows of five jars. Find all jars.", "steps": [["One row has 5 jars.", "Count along."],
                     ["Two rows have 10 jars.", "Take the row twice."]], "check": "Counting one by one gives ten."},
        "review": {"task": "Ten mugs fill two equal rows. How many mugs stand in each?", "answers": ["5"], "solution": "Half of ten is five."},
        "checks": {"practice": "6*3", "review": "10/2"}}
    return {**row, **changes}


SCOPE = {"course": "cups", "workspace": "unused", "audience": "Beginners.", "about": {"title": "Cups"}, "entry": {}, "terms": ["jar"],
         "published": [], "final": False, "cues": ["what is a mug?"]}
MODULE = {"id": "rows", "title": "Rows", "decision": "Count rows.", "lessons": [
    {"id": k, "title": k, "task": "t", "new": "n", "after": []} for k in ("first", "second")]}
GLOSSARY = {"first": [{"term": "tray row", "sentence": "A tray row is a line of cups."}], "second": [], "third": [
    {"term": "side by side", "sentence": "Cups stand side by side when they touch."}]}
SECOND = {"cards": [["What does an empty row add?", "Nothing."], ["Why count a short row alone?", "It breaks the equal pattern."],
                    ["Which row should you check first?", "The last one."]],
          "task": "Four rows hold seven plates each and one more plate stands alone. Enter the number of plates.", "answers": ["29"],
          "review": {"task": "Someone counts 12 forks in rows of 4 and says there are 4 rows. Enter the right number of rows.",
                     "answers": ["3"], "solution": "Three fours are twelve."}, "checks": {"practice": "4*7+1", "review": "12/4"},
          "tutorial": {"primer": "Rows can be uneven.", "insight": "Handle the odd one last.", "prompt": "Three rows of two bowls and a spare bowl.",
                       "steps": [["The rows give 6.", "Multiply first."], ["All give 7.", "Add the spare."]], "check": "Remove one bowl and the rows are equal again."}}
REPLY = {"units": [lesson("first"), lesson("second", **SECOND)], "revise": {}, "challenges": [
    {"title": "Party", "targets": ["first", "second"], "task": "Plan the cups for a party.", "checks": ["Rows are equal.", "The rest is added."]}]}


class RunTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ("requests", "replies"):
            (self.root / name).mkdir()
        (self.root / "scope.json").write_text(json.dumps(SCOPE))
        self.run = course_run.Run(self.root)
        self.run.rows = [*MODULE["lessons"], {"id": "third", "title": "t", "new": "n"}]
        self.run.order = ["first", "second", "third"]

    def reply(self, value):
        path = self.run.waiting.pop()
        (self.root / "replies" / f"{path.stem}.json").write_text(value if isinstance(value, str) else json.dumps(value))
        return path

    def ask(self, check, data=None, rest=None):
        return self.run.ask("step", "solve", data or {"Data": "x"}, check, rest=rest)

    def test_a_faulty_reply_is_asked_again_with_its_faults_and_then_accepted(self):
        check = lambda r: ([] if r["n"] == 2 else ["n must be 2"], [])
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.reply("not JSON")
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.reply({"n": 1})
        with self.assertRaises(course_run.Pending):
            self.ask(check)
        self.assertIn("n must be 2", self.reply({"n": 2}).read_text())
        self.assertEqual({"n": 2}, self.ask(check))
        # A changed input is a new request. The old reply must not answer it.
        with self.assertRaises(course_run.Pending):
            self.ask(check, {"Data": "y"})

    def test_a_correction_leaves_out_what_only_the_first_request_needs(self):
        data = {"Known terms": "queue", "Outline of the whole course": "1. First steps"}
        shown = []
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.ask(lambda r: (["n must be 2"], []), data)
            shown.append(self.reply({"n": 1}).read_text())
        self.assertIn("First steps", shown[0])
        self.assertNotIn("First steps", shown[1])
        self.assertIn("queue", shown[1])

    def test_a_changed_rule_does_not_reopen_an_accepted_reply(self):
        with self.assertRaises(course_run.Pending):
            self.ask(lambda r: ([], []))
        path = self.reply({"n": 1})
        never = lambda r: (["n must be 2"], [])
        self.assertEqual({"n": 1}, self.ask(lambda r: ([], [])))
        self.assertEqual({"n": 1}, self.ask(never))
        # Without its reply the request is open again.
        (self.root / "replies" / f"{path.stem}.json").unlink()
        with self.assertRaises(course_run.Pending):
            self.ask(never)

    def test_a_step_that_only_improves_a_text_does_not_stop_the_course(self):
        never = lambda r: (["n must be 9"], [])
        for n in range(course_run.ATTEMPTS):
            with self.assertRaises(course_run.Pending):
                self.ask(never, rest=dict)
            self.reply({"n": n} if n < 4 else "not JSON")
        with self.assertRaisesRegex(ValueError, "no valid reply after 5 attempts"):
            self.ask(never)
        self.assertEqual({}, self.ask(never, rest=dict))
        (self.root / "replies" / f"{next(self.root.glob('requests/*-5.md')).stem}.json").write_text('{"n": 7}')
        self.assertEqual({"n": 7}, self.ask(never, rest=dict))
        self.assertIn("n must be 9", self.run.open[-1])

    def test_a_soft_point_gets_one_revision_and_then_stays_visible(self):
        check = lambda r: ([], ["may be odd"])
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.ask(check)
            self.reply({})
        self.assertEqual({}, self.ask(check))
        self.assertEqual(["step: may be odd"], self.run.open)

    def test_a_good_module_passes_and_each_defect_is_named(self):
        check = self.run.check_module(MODULE, GLOSSARY)
        errors, soft = check(deepcopy(REPLY))
        self.assertEqual([], errors)
        self.assertTrue(any("side by side" in x for x in soft))

        def broken(change):
            reply = deepcopy(REPLY)
            change(reply)
            return "\n".join(check(reply)[0])
        first = lambda r: r["units"][0]
        cases = {
            "Recalculated 18": lambda r: first(r).update(answers=["17"]),
            "word for word": lambda r: first(r)["tutorial"].update(primer="Rows stand there."),
            "before the sentence": lambda r: first(r)["tutorial"].update(primer="Take a tray row. A tray row is a line of cups."),
            "same question": lambda r: first(r)["cards"].__setitem__(0, ["What is a mug?", "A cup."]),
            "ask one question": lambda r: first(r)["cards"].__setitem__(0, ["Rows are what?  And why?", "Lines."]),
            "semicolon": lambda r: first(r).update(solution="Six rows; three cups."),
            "write this formula between $ signs: “n^2 cups": lambda r: first(r).update(solution="The rows hold n^2 cups."),
            "no transfer task targets": lambda r: r["challenges"][0].update(targets=["first", "first"]),
            "units must be exactly": lambda r: r["units"].pop(),
            "repeats the form": lambda r: r["units"][1].update(task="A tray holds nine rows of three cups. How many cups are there?",
                                                              answers=["27"], checks={"practice": "9*3", "review": "12/4"}),
        }
        for text, change in cases.items():
            with self.subTest(text):
                self.assertIn(text, broken(change))

    def test_only_a_bare_formula_in_prose_is_found(self):
        for text in ("The area is x^2.", "Take 2^(n-1) cups.", "Add x_i to the sum.", "Then e^{-t} shrinks."):
            self.assertEqual(1, len(list(style({"lesson": text}))), text)
        for text in ("The area is $x^2$.", "Call `row_count` and `a^b`.", "The file cup_plan is empty.", "```\ny = x^2\n```", "Look ^ there."):
            self.assertEqual([], list(style({"lesson": text})), text)
        # A learner types an accepted answer without $ signs.
        self.assertEqual([], list(style({"review": {"task": "Write the area.", "answers": ["x^2"]}})))
        # An alias helps to find a term in a text. Learners do not see it.
        self.assertEqual([], list(style({"concepts": [{"term": "index", "aliases": ["x_i"], "definition": "An index numbers the items."}]})))

    def test_the_app_shows_the_stars_of_bold_text(self):
        for text in ("A **bug** is a difference.", "**The column is a key.** Then it ends.", "The *new* word."):
            self.assertEqual(1, len(list(style({"lesson": text}))), text)
        for text in ("Work out 2**3 and 4**2.", "Type `a **b** c`.", "In Python a * b * c multiplies.", "Two stars ** mean a power."):
            self.assertEqual([], list(style({"lesson": text})), text)

    def test_a_long_paragraph_is_divided_where_a_new_thought_starts(self):
        count = " ".join(["Eight rows of cups stand on one tray."] * 6)
        # The middle would be before "It is full", which points back.
        self.assertEqual(f"{count} It is full.\n\nNow take a new tray. {count}", paragraphs(f"{count} It is full. Now take a new tray. {count}"))
        for text in (count, f"{count}\n\n{count}", f"| {count} | {count} |", f"{count} `Go. Now` {count}".replace(". ", ", "), "```\n" + f"{count}\n" * 3 + "```"):
            self.assertEqual(text, paragraphs(text))
        three = paragraphs(" ".join([count] * 4)).split("\n\n")
        self.assertTrue(all(25 <= len(part.split()) <= 90 for part in three), three)

    def test_an_author_who_notes_only_facts_writes_no_introduction(self):
        facts, reply = self.run.check_module(MODULE, GLOSSARY, (10, 80), facts=True), deepcopy(REPLY)
        self.assertIn("first: give no primer", facts(reply)[0][0])
        for unit in reply["units"]:
            unit["lesson"] = "Count the cups of one row and multiply by the number of rows. This works because all rows are equal."
            del unit["tutorial"]["primer"]
        self.assertEqual([], facts(reply)[0])
        self.assertIn("first: give a primer", self.run.check_module(MODULE, GLOSSARY)(reply)[0][0])

    def test_a_blind_request_shows_no_answer(self):
        data = json.dumps(self.run.blind(MODULE, REPLY, GLOSSARY, []))
        self.assertIn("How many cups are there?", data)
        for secret in ("6*3", "Half of ten", "Four rows give", '"answers"'):
            self.assertNotIn(secret, data)

    def test_a_disputed_answer_is_a_finding_and_an_equal_one_is_not(self):
        answers = {"first/practice": "18.0", "first/review": "$5$", "second/practice": "28", "second/review": "3"}
        found = list(self.run.compare(MODULE, REPLY, {"answers": answers, "faults": []}))
        self.assertEqual(1, len(found))
        self.assertIn("“28”", found[0])

    def test_only_changed_lessons_are_solved_again(self):
        after = deepcopy(REPLY)
        after["units"][1]["task"] += " Count twice."
        self.assertEqual(["second/practice", "second/review"], self.run.wanted(after, REPLY))

    def test_published_text_changes_only_through_a_correction(self):
        old = lesson("third", gaps=["cards"], primer="Rows can be uneven.", explained=[], lesson="A row holds many cups. Count them.")
        self.run.scope = {**SCOPE, "published": [old]}
        module = {**MODULE, "lessons": [{"id": "third", "title": "t", "task": "t", "new": "n", "after": []}, *MODULE["lessons"]]}
        row = {"cards": [["When is a row full?", "When no cup fits."]]}
        reply = {**REPLY, "revise": {"third": row}}
        check = lambda r: "\n".join(self.run.check_module(module, GLOSSARY)(r)[0])
        self.assertIn("only through corrections", check({**reply, "revise": {"third": {**row, "lesson": "New."}}}))
        fixed = {**reply, "revise": {"third": {**row, "corrections": [["holds many cups", "holds equally many cups"]]}}}
        self.assertNotIn("third", check(fixed))
        self.assertIn("exactly once", check({**reply, "revise": {"third": {**row, "corrections": [["no such text", "x"]]}}}))
        self.assertIn("equally many cups. Count", json.dumps(self.run.blind(module, fixed, GLOSSARY, [])))
        self.assertEqual(["third/practice"], self.run.wanted(fixed, reply))

    def test_an_introduction_next_to_the_guided_example_moves_into_it(self):
        row = {"cards": [], "primer": "A row is a line of cups.", "tutorial": {"steps": [["Count.", "Cups stand there."]]}}
        self.assertEqual({"cards": [], "tutorial": {"primer": "A row is a line of cups.", "steps": [["Count.", "Cups stand there."]]}},
                         course_run.tidy({"revise": {"first": row}})["revise"]["first"])
        self.assertEqual({"primer": "A row.", "steps": []}, course_run.tidy({"primer": "A row.", "steps": []}))

    def test_a_run_keeps_its_prompts_and_drops_stray_backslashes(self):
        (self.root / "prompts").mkdir()
        (self.root / "prompts/solve.md").write_text("Frozen words.")
        self.run.scope = {**SCOPE, "tidy": True}
        with self.assertRaises(course_run.Pending):
            self.ask(lambda r: ([], []))
        # An author may write the reason for a manual check as a text instead of an object.
        text = """{'manual': 'The cup is "red" by its label.'}"""
        self.assertIn("Frozen words.", self.reply({"a": 'the \\"red\\" cup $\\alpha$', "check": text}).read_text())
        self.assertEqual({"a": 'the "red" cup $\\alpha$', "check": {"manual": 'The cup is "red" by its label.'}}, self.ask(lambda r: ([], [])))

    def test_batches_share_the_reading_and_lose_no_request(self):
        paths = [self.root / f"requests/{i}.md" for i in range(5)]
        for size, path in zip((90, 10, 20, 20, 30), paths):
            path.write_text("x" * size)
        lists = [p.read_text().split() for p in course_run.batches(self.root, paths, 2)]
        self.assertEqual(sorted(map(str, paths)), sorted(sum(lists, [])))
        self.assertIn([str(paths[0])], lists)

    def test_a_command_may_print_only_the_changes(self):
        old = {"units": [{"id": "a", "cards": [["q", "x"]]}, {"id": "b", "n": 1}]}
        new = course_run.patch(old, [{"at": "units/a/cards/0/1", "value": "y"}, {"at": "decisions", "value": [1]},
                                     {"at": "units/a/cards/1", "value": ["r", "z"]}, {"at": "revise/c/checks", "value": {}}])
        self.assertEqual({"units": [{"id": "a", "cards": [["q", "y"], ["r", "z"]]}, {"id": "b", "n": 1}],
                          "decisions": [1], "revise": {"c": {"checks": {}}}}, new)
        self.assertEqual("x", old["units"][0]["cards"][0][1])
        self.assertEqual({"units/a/task": "new"}, course_run.patch({"units/a/task": "old"}, [{"at": "units/a/task", "value": "new"}]))
        draft = self.root / "requests/d.json"
        draft.write_text(json.dumps(old))
        request = self.root / "requests/fix.md"
        request.write_text(f"The current draft is in `{draft}`.")
        course_run.answer("""grep -q '"n": 1' && echo 'Here: {"changes": [{"at": "units/b/n", "value": 2}]}'""", request)
        self.assertEqual(2, json.loads((self.root / "replies/fix.json").read_text())["units"][1]["n"])

    def test_a_change_reaches_its_lesson_although_the_author_names_the_wrong_list(self):
        old = {"lessons": {"a": {"title": "Cups", "primer": "One cup."}, "b": {"title": "Rows", "primer": "One row."}},
               "transfer": [{"id": "tray", "task": "Count it."}]}
        new = course_run.patch(old, [{"at": "units/b/primer", "value": "Two rows."}, {"at": "a/primer", "value": "Two cups."},
                                     {"at": "challenges/tray/task", "value": "Count them."}, {"at": "decisions", "value": []}])
        self.assertEqual({"lessons": {"a": {"title": "Cups", "primer": "Two cups."}, "b": {"title": "Rows", "primer": "Two rows."}},
                          "transfer": [{"id": "tray", "task": "Count them."}], "decisions": []}, new)
        self.assertEqual({"b": {"primer": "Two rows."}}, course_run.patch({"b": {"primer": "One row."}}, [{"at": "lessons/b/primer", "value": "Two rows."}]))

    def test_the_example_of_a_change_names_a_place_in_the_file(self):
        self.assertEqual("lessons/b/title", course_run.place({"lessons": {"b": {"published": True, "title": "Many rows"}}, "transfer": []}))
        self.assertEqual("units/a/cards/0/0", course_run.place({"units": [{"id": "a", "cards": [["What is it?", "x"]]}]}))
        self.assertEqual("terms/0/sentence", course_run.place({"terms": [{"term": "row", "sentence": "A row is a line."}]}))
        self.assertEqual("units/rows/task", course_run.place({"units/rows/task": "Give a row."}))
        draft = self.root / "requests/d.json"
        draft.write_text(json.dumps({"lessons": {"b": {"title": "Many rows"}}}))
        request = self.root / "requests/last.md"
        request.write_text(f"The current draft is in `{draft}`.")
        course_run.answer("""grep -q '"at": "lessons/b/title"' && echo '{"changes": []}'""", request)
        self.assertTrue((self.root / "replies/last.json").exists())

    def test_a_failing_command_stops_after_three_tries_and_names_the_course(self):
        request = (self.root / "requests/x.md").resolve()
        request.write_text("Text.")
        with mock.patch.object(course_run, "look", lambda root: [request]), redirect_stdout(io.StringIO()) as out:
            stuck = course_run.work([self.root], "echo limit >&2; false", 2)
        self.assertIn("limit", stuck[self.root])
        self.assertIn(f"{self.root.name} needs a look", out.getvalue())

    def test_a_stop_file_pauses_one_course(self):
        (self.root / "stop").touch()
        with mock.patch.object(course_run, "look") as step, redirect_stdout(io.StringIO()) as out:
            self.assertEqual({}, course_run.work([self.root], "false", 2))
        step.assert_not_called()
        self.assertIn("stopped", out.getvalue())
        self.assertFalse((self.root / "stop").exists())

    def test_the_first_course_gets_the_free_places(self):
        roots, order, started = [self.root / name for name in ("first", "second")], [], threading.Event()

        def step(root):
            """Each course has two requests, then a third one after them. The first course is read first."""
            if root == roots[1]:
                started.wait(10)
            replies = {p.stem for p in (root / "replies").iterdir()}
            names = ["a", "b"] if not {"a", "b"} <= replies else ["c"]
            return [(root / f"requests/{n}.md").resolve() for n in names if n not in replies]

        def reply(command, path):
            order.append(f"{path.parent.parent.name} {path.stem}")
            started.set()
            (path.parent.parent / f"replies/{path.stem}.json").write_text("{}")

        for root in roots:
            (root / "replies").mkdir(parents=True)
        with (mock.patch.object(course_run, "look", step), mock.patch.object(course_run, "answer", reply), redirect_stdout(io.StringIO())):
            self.assertEqual({}, course_run.work(roots, "", 1))
        self.assertEqual(["first a", "first b"], order[:2])
        # The second course may use the place while the first one is read again.
        self.assertEqual([[f"{c} {n}" for n in "abc"] for c in ("first", "second")], [[x for x in order if x.startswith(c)] for c in ("first", "second")])

    def test_a_request_that_was_answered_during_the_reading_is_not_sent_again(self):
        (self.root / "replies").mkdir(exist_ok=True)
        paths, asked, read = [(self.root / f"requests/{n}.md").resolve() for n in "ab"], [], threading.Event()

        def step(root):
            """The second reading starts after the reply to a and ends after the reply to b. It has seen only the first one."""
            missing = [p for p in paths if not course_run.replied(p)]
            if len(missing) == 1:
                read.set()
                while not course_run.replied(paths[1]):
                    time.sleep(0.01)
            return missing

        def reply(command, path):
            asked.append(path.stem)
            if path.stem == "b":
                read.wait(10)
            (path.parent.parent / f"replies/{path.stem}.json").write_text("{}")
        with (mock.patch.object(course_run, "look", step), mock.patch.object(course_run, "answer", reply), redirect_stdout(io.StringIO())):
            self.assertEqual({}, course_run.work([self.root], "", 3))
        self.assertEqual(["a", "b"], sorted(asked))

    def test_another_process_reads_a_course(self):
        with mock.patch.object(course_run, "advance", lambda root: SimpleNamespace(waiting=[Path("x.md")])), redirect_stdout(io.StringIO()) as out:
            course_run.main(["next", str(self.root), "--json"])
        self.assertEqual(["x.md"], json.loads(out.getvalue()))
        with self.assertRaisesRegex(ValueError, "FileNotFoundError.*scope.json"):
            course_run.look(self.root / "nowhere")

    def test_a_line_starts_the_next_course_when_another_is_ready(self):
        """Two places, four courses. One cannot start, one is a translation, and the list grows meanwhile."""
        folder, banks = self.root / "runs", self.root / "repo/content/workspace.json"
        banks.parent.mkdir(parents=True)
        banks.write_text("{}")
        (folder / "done").mkdir(parents=True)
        (folder / "done/draft.json").write_text("{}")
        names, began, most = self.root / "list.txt", [], []
        names.write_text("done\none 60  # small\nunknown\ntwo de\nthree\n")

        def begin(root, workspace, course, size=None):
            if course == "unknown":
                raise ValueError("Unknown study module unknown")
            began.append((root.name, size))
            (root / "requests").mkdir(parents=True)
            (root / "replies").mkdir()
            (root / "scope.json").write_text("{}")
            self.assertEqual("{}", Path(workspace, *(["content/workspace.json"] if course == "two" else [])).read_text())

        def step(root):
            most.append(sum((p / "scope.json").exists() and not (p / "replies/x.json").exists() for p in folder.iterdir()))
            path = (root / "requests/x.md").resolve()
            path.write_text("Text.")
            ready = (root / "replies/x.json").exists()
            if ready and root.name == "one":
                names.write_text(names.read_text() + "four\n")
            return [] if ready else [path]

        with (mock.patch.object(course_run, "begin", begin), mock.patch.object(course_run, "look", step),
              mock.patch("osblp.course_translate.begin", begin), mock.patch("osblp.course_translate.shelve", lambda *_: "installed"),
              mock.patch("osblp.course_steps.Workspace"), mock.patch("osblp.course_steps.builds_on", lambda _: {}), redirect_stdout(io.StringIO()) as out):
            stuck = course_run.work([], "echo '{}'", 3, course_run.supply(names, folder, banks, 2))
        self.assertEqual({}, stuck)
        self.assertEqual([("one", 60), ("two-de", None), ("three", None), ("four", None)], began)
        self.assertLessEqual(max(most), 2)
        self.assertIn("unknown: cannot start", out.getvalue())
        self.assertEqual(1, len(list((folder / "banks").iterdir())))

    def test_small_lessons_wait_for_the_course_that_they_build_on(self):
        """`two` builds on `one`, `four` on `three`. The draft of `three` has a fault, so nobody may build on it."""
        folder, banks = self.root / "runs", self.root / "repo/content/workspace.json"
        (banks.parent / "steps").mkdir(parents=True)
        banks.write_text("{}")
        names, events = self.root / "list.txt", []
        names.write_text("zero steps\none steps\ntwo steps\nthree steps\nfour steps\n")
        (banks.parent / "steps/zero.json").write_text("{}")

        def begin(root, workspace, course):
            events.append(f"start {course}")
            self.assertEqual(banks, workspace)
            for name in ("requests", "replies"):
                (root / name).mkdir(parents=True)
            (root / "scope.json").write_text("{}")

        def step(root):
            path = (root / "requests/x.md").resolve()
            path.write_text("Text.")
            if not (root / "replies/x.json").exists():
                return [path]
            (root / "draft.json").write_text("{}")
            return []

        def shelve(workspace, root):
            course = root.name.removesuffix("-steps")
            events.append(f"install {course}")
            if course == "three":
                return "needs a look before it can be installed: a fault"
            (workspace.parent / f"steps/{course}.json").write_text("{}")
            return "installed with 0 open points"

        needs = {"zero": set(), "one": {"zero"}, "two": {"one"}, "three": {"four"}, "four": {"three"}}
        with (mock.patch.object(course_run, "look", step), mock.patch("osblp.course_steps.begin", begin), mock.patch("osblp.course_steps.shelve", shelve),
              mock.patch("osblp.course_steps.Workspace"), mock.patch("osblp.course_steps.builds_on", lambda _: needs), redirect_stdout(io.StringIO()) as out):
            course_run.work([], "echo '{}'", 3, course_run.supply(names, folder, banks, 5))
        self.assertEqual({"start one", "start three"}, set(events[:2]))
        self.assertLess(events.index("install one"), events.index("start two"))
        self.assertEqual(1, events.count("install three"))
        self.assertNotIn("start four", events)
        self.assertIn("three-steps: needs a look", out.getvalue())

    def test_a_translation_waits_for_the_lessons_and_for_the_words_of_earlier_courses(self):
        """`two` builds on `one`. Both get small lessons and then their German version. `old` is translated as it is."""
        folder, banks = self.root / "runs", self.root / "repo/content/workspace.json"
        (banks.parent / "steps").mkdir(parents=True)
        banks.write_text("{}")
        names, events = self.root / "list.txt", []
        names.write_text("one steps\none de\ntwo steps\ntwo de\nold de\n")

        def begin(kind):
            def start(root, place, course):
                events.append(f"{kind} {course}")
                self.assertEqual(banks if kind == "divide" else banks.parents[1], place)
                for name in ("requests", "replies"):
                    (root / name).mkdir(parents=True)
                (root / "scope.json").write_text("{}")
            return start

        def step(root):
            path = (root / "requests/x.md").resolve()
            path.write_text("Text.")
            if not (root / "replies/x.json").exists():
                return [path]
            (root / "draft.json").write_text("{}")
            return []

        def shelve(workspace, root):
            events.append(f"install {root.name}")
            if root.name.endswith("-de"):
                (root / "installed").touch()
            else:
                (workspace.parent / f"steps/{root.name.removesuffix('-steps')}.json").write_text("{}")
            return "installed with 0 open points"

        with (mock.patch.object(course_run, "look", step), mock.patch("osblp.course_steps.begin", begin("divide")), mock.patch("osblp.course_steps.shelve", shelve),
              mock.patch("osblp.course_translate.begin", begin("translate")), mock.patch("osblp.course_translate.shelve", shelve),
              mock.patch("osblp.course_steps.Workspace"), mock.patch("osblp.course_steps.builds_on", lambda _: {"two": {"one"}}), redirect_stdout(io.StringIO())):
            course_run.work([], "echo '{}'", 4, course_run.supply(names, folder, banks, 4))
        self.assertEqual(["divide one", "translate old"], events[:2])
        for earlier, later in (("install one-steps", "translate one"), ("install one-steps", "divide two"), ("install two-steps", "translate two"),
                               ("install one-de", "translate two")):
            self.assertLess(events.index(earlier), events.index(later), events)
        self.assertEqual(len(events), len(set(events)))

    def test_a_term_is_explained_once_where_the_course_first_uses_it(self):
        self.run.course = "cups"
        ask = {"cups": [{"term": "rows"}, {"term": "lid"}], "cups:third": [{"term": "satisfies"}], "cups:first": [{"term": "row"}, {"term": "satisfy"}]}
        self.assertEqual({"cups:first": ["row", "satisfy"], "cups": ["lid"]},
                         {n: [x["term"] for x in v] for n, v in self.run.first(ask).items()})
        units = [{"id": "first", "lesson": "Cups stand in rows."}, {"id": "second", "lesson": "Jars need covers."},
                 {"id": "third", "lesson": "Spoons lie in a drawer."}]
        draft = {"units": units, "challenges": [{"targets": ["first", "second"], "task": "Close it.", "checks": ["The lid is dry."]}]}
        homes = [self.run.home(draft, {"term": t, "gap": g}) for t, g in (("lid", "A lid covers jars."), ("fork", "A fork lies near spoons."))]
        self.assertEqual(["second", "third"], homes)

    def test_a_second_explanation_points_to_the_first(self):
        rows = {"cups:first": [{"term": "tray", "aliases": ["trays"], "quote": "A tray is flat."}], "cups:second": [],
                "cups:third": [{"term": "trays", "quote": "Trays are flat plates."}]}
        with mock.patch.object(course_run.term_records, "fault", return_value=None):
            self.run.once(None, rows)
        self.assertEqual([{"term": "trays", "quote": "A tray is flat.", "from": "cups:first", "aliases": ["tray"]}], rows["cups:third"])
        self.assertNotIn("from", rows["cups:first"][0])

    def test_a_lesson_without_a_new_term_gets_a_name_that_no_earlier_lesson_uses(self):
        draft = {"units": [{**lesson("first"), "concepts": [{"term": "tray row"}]}, lesson("second", **SECOND)], "revise": {}}
        rows = {"cups:second": [{"term": "spare count", "quote": "Old."}]}
        used = {"errors": [{"course": "cups", "term": "row count", "node": "cups:first", "reason": "used before introduction"}]}
        good = "A spare count adds the single items after the full rows."
        with mock.patch.object(self.run, "install"), mock.patch.object(course_run, "audit_paths", return_value=used):
            for term in ("Spare", "row count"):
                with self.assertRaises(course_run.Pending):
                    self.run.anchors(deepcopy(draft), rows)
                self.reply({"second": {"term": term, "sentence": f"A {term} adds the single items after the full rows."}})
            with self.assertRaises(course_run.Pending):
                self.run.anchors(deepcopy(draft), rows)
            self.assertIn("choose another name", self.reply({"second": {"term": "spare count", "sentence": good}}).read_text())
            self.run.anchors(draft, rows)
        self.assertIn(good, draft["units"][1]["tutorial"]["primer"])
        self.assertEqual("spare count", draft["units"][1]["concepts"][0]["term"])
        self.assertEqual([{"term": "spare count", "quote": good}], rows["cups:second"])

    def test_an_early_everyday_word_needs_no_revision_of_its_own(self):
        with self.assertRaises(course_run.Pending):
            self.ask(lambda r: ([], ["uses “read” before x explains it. Reword it unless it is everyday language"]))
        self.reply({"n": 1})
        self.assertEqual({"n": 1}, self.ask(lambda r: ([], ["uses “read” before x explains it. Reword it unless it is everyday language"])))
        self.assertEqual([], self.run.open)

    def test_a_busy_server_gets_the_pause_it_asks_for(self):
        busy = course_run.HTTPError("u", 429, "busy", {"Retry-After": "40"}, None)
        with mock.patch.object(course_run, "load", side_effect=[busy, {"ok": 1}]), mock.patch.object(course_run.time, "sleep") as pause:
            self.assertEqual({"ok": 1}, course_run.fetch("u"))
        pause.assert_called_once_with(40)

    def test_an_opening_explains_a_word_before_the_sentence_that_needs_it(self):
        draft = {"units": [], "revise": {"old": {"opening": "A lid covers a jar. A tray holds jars."}}}
        course_run.insert(draft, "old", {"term": "jar", "gap": "A jar is a wide glass."})
        # The clearer text replaces the introduction of the new example, so the sentence belongs there.
        both = {"units": [], "revise": {"old": {"tutorial": {"primer": "Old."}, "text": {"primer": "Fill the jar."}}}}
        course_run.insert(both, "old", {"term": "jar", "gap": "A jar is a wide glass."})
        self.assertEqual("A jar is a wide glass. Fill the jar.", both["revise"]["old"]["text"]["primer"])
        self.assertEqual("A jar is a wide glass. A lid covers a jar. A tray holds jars.", draft["revise"]["old"]["opening"])

    def test_the_queue_puts_foundations_of_the_wanted_field_first(self):
        def row(key, field, *requires, **more):
            return {"id": key, "fieldId": f"field-{field}", "requires": requires, "units": [], **more}
        catalog = {"degreeModules": [row("a", "bio"), row("d", "cs", "c"), row("c", "cs", "b"), row("b", "cs"),
                                     row("e", "cs", sections=[1])]}
        self.assertEqual(["b", "c", "d", "a"], [r[0] for r in course_run.queue(catalog, ["cs"])])

    def test_a_question_that_another_course_published_meanwhile_gets_a_new_form(self):
        """Such a card once stopped a finished run, because the library refuses two equal questions."""
        first, second = lesson("first"), lesson("second", **SECOND)
        draft = {"units": [first], "revise": {"second": {"cards": deepcopy(second["cards"])}, "third": {"opening": "x"}}}
        catalog = {"degreeModules": [{"units": [{"cards": [["What is a `tray` row?", "A line."]]}], "cards": [["Why count a short row  alone?", "x"]]}],
                   "flashcards": [{"front": "What is a mug?"}]}
        with mock.patch.object(course_run, "Workspace") as space:
            space.return_value.compile.return_value = catalog
            with self.assertRaises(course_run.Pending):
                self.run.renew(draft)
            request = self.run.waiting[0].read_text()
            self.assertIn("When may you multiply rows by cups?", request)
            self.assertNotIn("What does an empty row add?\"\n  \"answer", request)
            good = ["Which line on a tray holds its cups side by side?", "A tray row."]
            self.reply({"1": good, "2": ["What is a mug?", "A tall cup."]})
            with self.assertRaises(course_run.Pending):
                self.run.renew(draft)
            self.assertIn("card 2: another card asks the same question", self.run.waiting[0].read_text())
            self.reply({"1": good, "2": ["What breaks the equal pattern of a tray?", "A short row."]})
            self.run.renew(draft)
            self.assertEqual(good, draft["units"][0]["cards"][0])
            self.assertEqual(["What breaks the equal pattern of a tray?", "A short row."], draft["revise"]["second"]["cards"][1])
            self.assertEqual(lesson("first")["cards"][1:], draft["units"][0]["cards"][1:])
            self.run.renew(draft)
        self.assertEqual([], self.run.waiting)

    def test_repeated_cards_and_number_variants_across_modules_are_found(self):
        other = {"units": [lesson("third")]}
        found = self.run.crossings([MODULE, {"id": "more"}], [REPLY, other], GLOSSARY)
        self.assertEqual([], found["rows"])
        self.assertTrue(any("also stands in first" in x for x in found["more"]))
        self.assertTrue(any("only the numbers differ" in x for x in found["more"]))

    def clearer(self, **changes):
        row = {**{k: v for k, v in lesson("first").items() if k != "tutorial"}, **lesson("first")["tutorial"],
               "terms": [{"term": "tray row", "sentence": "A tray row is a line of cups."}], "explain": [], "keep": ["Rows stand behind each other."]}
        new = {"primer": "Mia puts six cups on a tray. Three stand at the front and three stand at the back. The front cups form a tray row. "
                         "A tray row is a line of cups. Rows stand behind each other.",
               "terms": [{"term": "tray row", "aliases": [], "sentence": "A tray row is a line of cups."}]}
        return row, {"first": {**new, **changes}}

    def test_a_clearer_text_keeps_terms_and_quotes_and_shows_only_small_tables(self):
        row, good = self.clearer()
        check = lambda reply: "\n".join(self.run.check_clear([row])(reply)[0])
        self.assertIn("before the sentence", check(good))
        good["first"]["primer"] = good["first"]["primer"].replace("The front cups form a tray row. ", "")
        self.assertEqual("", check(good))
        text = good["first"]["primer"]
        self.assertEqual("", check(self.clearer(primer=text + "\n| row | cups |\n| 1 | 3 |\n| 2 | 3 |\nCount them.")[1]))
        self.assertIn("same number of cells", check(self.clearer(primer=text + "\n| row | cups |\n| 1 |\n")[1]))
        self.assertIn("on its own line", check(self.clearer(primer=text + " | row | cups | 3 |")[1]))
        self.assertIn("explain tray row", check(self.clearer(primer=text, terms=[])[1]))
        self.assertIn("keep this sentence", check(self.clearer(primer=text.replace("Rows stand", "They stand"))[1]))
        self.assertIn("only the listed fields", check(self.clearer(primer=text, task="New?")[1]))

    def test_clearer_texts_reach_new_and_published_lessons_and_their_evidence(self):
        row, better = self.clearer(lesson="A new rule.")
        sentence = better["first"]["terms"][0]["sentence"]
        new, words = self.run.merge({"units": [lesson("first")], "revise": {}}, better, [row])
        self.assertEqual(("A new rule.", better["first"]["primer"]), (new["units"][0]["lesson"], new["units"][0]["tutorial"]["primer"]))
        self.assertEqual(sentence, words["first"][0]["sentence"])
        new, _ = self.run.merge({"units": [], "revise": {}}, better, [row])
        self.assertEqual("A new rule.", new["revise"]["first"]["text"]["lesson"])
        self.assertEqual(sentence, new["revise"]["first"]["evidence"][0]["evidence"])

    def test_only_a_full_sentence_with_the_term_in_prose_enters_the_policy(self):
        for sentence, good in (("`SELECT *` returns all columns of a row.", False), ("Use SELECT * to get all columns.", True), ("SELECT * is short.", True),
                               ("SELECT * wins.", False)):
            self.assertEqual(good, course_run.teaches({"term": "SELECT *", "sentence": sentence}), sentence)

    def test_two_terms_never_share_an_alias(self):
        item = lambda term, aliases, evidence: {"term": term, "aliases": aliases, "evidence": evidence}
        rows = [{"concepts": [item("agree on", ["agrees on", "agree"], "Two rows agree on one value.")]},
                {"concepts": [item("agree", ["agreeing"], "Two rows agree if they match."), item("cup", ["mug"], "A mug holds some tea."),
                              item("bowl", [], "A bowl holds some soup.")]}]
        course_run.distinct(rows, [{"term": "vessel", "aliases": ["mug", "bowl"]}])
        self.assertEqual([[("agree on", ["agrees on"])], [("agree", ["agreeing"])]], [[(c["term"], c["aliases"]) for c in r["concepts"]] for r in rows])
        rows = [{"concepts": [item("z-score", ["z"], "A z-score counts standard deviations.")]},
                {"concepts": [item("standard value", ["Z"], "A standard value has the mean 0.")]}]
        course_run.distinct(rows, [])  # The audit of the paths reads z and Z as one word.
        self.assertEqual([["z"], []], [r["concepts"][0]["aliases"] for r in rows])

    def test_a_missing_explanation_leaves_a_table_whole(self):
        table = "| cup | saucer |\n| 1 | 2 |\n"
        draft = {"units": [{"id": "a", "tutorial": {"primer": "Look here.\n" + table + "Done."}}], "revise": {}}
        course_run.insert(draft, "a", {"term": "saucer", "gap": "A saucer is a small plate."})
        self.assertEqual("Look here.\nA saucer is a small plate.\n" + table + "Done.", draft["units"][0]["tutorial"]["primer"])

    def test_a_missing_explanation_leaves_a_program_whole(self):
        program = "```\nimport socket\ns = socket.socket(\n    socket.AF_INET)\n```\n"
        draft = {"units": [{"id": "a", "tutorial": {"primer": "Look here.\n" + program + "Done."}}], "revise": {}}
        for word in ("socket.AF_INET", "socket.socket"):
            course_run.insert(draft, "a", {"term": word, "gap": f"The word {word} is new."})
        self.assertEqual("Look here.\nThe word socket.AF_INET is new.\nThe word socket.socket is new.\n" + program + "Done.",
                         draft["units"][0]["tutorial"]["primer"])

    def test_a_missing_explanation_after_a_table_or_a_program_gets_its_own_line(self):
        for end in ("| cup | saucer |\n| 1 | 2 |", "```\nprint(1)\n```\n"):
            draft = {"units": [{"id": "a", "tutorial": {"primer": f"Look here.\n{end}"}}], "revise": {}}
            # Only a card uses the word, so the sentence goes to the end of the introduction.
            course_run.insert(draft, "a", {"term": "spoon", "gap": "A spoon stirs."})
            self.assertEqual(f"Look here.\n{end.rstrip()}\nA spoon stirs.", draft["units"][0]["tutorial"]["primer"])

    def test_a_missing_explanation_goes_before_the_first_use(self):
        draft = {"units": [lesson("first")], "revise": {}}
        course_run.insert(draft, "first", {"term": "stand", "aliases": ["stand behind"], "gap": "To stand is to be upright."})
        self.assertEqual("A tray row is a line of cups. To stand is to be upright. Rows stand behind each other.",
                         draft["units"][0]["tutorial"]["primer"])
        course_run.insert(draft, "old", {"term": "x", "gap": "An x is a mark."})
        self.assertEqual("An x is a mark.", draft["revise"]["old"]["opening"])

    def test_the_plan_keeps_published_lessons_and_known_prerequisites(self):
        self.run.scope["published"] = [{"id": "old", "title": "Old", "lesson": "l", "task": "t"}]
        rows = [{"id": k, "title": k, "task": "t", "new": "n", "after": a} for k, a in (("one", []), ("two", ["three"]), ("three", []))]
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.run.plan()
            path = self.reply({"modules": [{"id": "m", "title": "M", "decision": "d", "lessons": rows}]})
        text = path.read_text()
        self.assertIn("three is not an earlier lesson", text)
        self.assertIn("keep every published lesson", text)

    def test_a_round_names_its_size_and_refuses_a_much_shorter_plan(self):
        self.run.scope["size"] = 40
        rows = [{"id": k, "title": k, "task": "t", "new": "n", "after": []} for k in ("one", "two", "three")]
        for _ in range(2):
            with self.assertRaises(course_run.Pending):
                self.run.plan()
            path = self.reply({"modules": [{"id": "m", "title": "M", "decision": "d", "lessons": rows}]})
        self.assertIn("About 40 lessons.", path.read_text())
        self.assertIn("the plan has 3 lessons. Plan about 40", path.read_text())

    def test_the_planner_sees_how_the_course_ends_unless_the_run_began_earlier(self):
        self.run.scope["ending"] = {"task": "Fill a tray for a party of nine."}
        for mark, seen in ((True, 1), (False, 0)):
            self.run.scope["aims"] = mark
            with self.assertRaises(course_run.Pending):
                self.run.plan()
            self.assertEqual(seen, self.run.waiting.pop().read_text().count("Fill a tray for a party of nine."))

    def test_only_nearby_lessons_show_their_new_step(self):
        self.run.scope["short"] = True
        rows = [{"id": f"l{n}", "title": f"T{n}", "new": "step"} for n in range(200)]
        lines = self.run.outline(rows, 100, lambda r: r["title"])
        self.assertEqual(("1. T0", "41. T40. step", "161. T160. step", "162. T161"), (lines[0], lines[40], lines[160], lines[161]))

    def test_a_short_alias_is_not_found_inside_a_longer_term(self):
        pool = {"term": "buffer pool", "aliases": ["buffer"], "sentence": "x"}
        frame = {"term": "buffer frame", "aliases": ["buffer frames"], "sentence": "x"}
        text = "A buffer frame holds a page. A buffer pool holds frames."
        found = course_run.term_records.locate(pool, course_run.without_longer(pool, [frame, pool], text))
        self.assertEqual(text.index("buffer pool"), found)
        early = "The buffer is full. " + text
        self.assertEqual(4, course_run.term_records.locate(pool, course_run.without_longer(pool, [frame, pool], early)))
        # "partial sum of a series" names no "sum of a series" yet.
        total, part = {"term": "sum of a series", "sentence": "x"}, {"term": "partial sum", "aliases": ["partial sums"], "sentence": "x"}
        text = "A partial sum of a series is finite. The sum of a series is their limit."
        found = course_run.term_records.locate(total, course_run.without_longer(total, [part, total], text))
        self.assertEqual(text.rindex("sum of a series"), found)

    def test_an_invented_article_is_named(self):
        units = [{"id": "a", "source": "https://en.wikipedia.org/wiki/Hash_join"}, {"id": "b", "source": "https://en.wikipedia.org/wiki/No_such"}]
        reply = {"query": {"pages": {"1": {"title": "Hash join"}, "-1": {"title": "No such", "missing": ""}}}}
        self.assertEqual(["b: No such"], course_run.absent(units, lambda url: reply))

    def test_the_command_reports_open_requests(self):
        with redirect_stdout(io.StringIO()) as out:
            course_run.main(["next", str(self.root)])
        self.assertIn("1 requests wait", out.getvalue())


class SectionTests(TestCase):
    def test_sections_cover_the_course_in_order(self):
        course = {"units": [{"id": k} for k in "abc"]}
        programs.validate_sections("c", {**course, "sections": [{"title": "One", "from": "a"}, {"title": "Two", "from": "c"}]})
        for rows in ([], [{"title": "Late", "from": "b"}], [{"title": "One", "from": "a"}, {"title": "one", "from": "b"}],
                     [{"title": "One", "from": "a"}, {"title": "Two", "from": "x"}],
                     [{"title": "One", "from": "a"}, {"title": "Two", "from": "c"}, {"title": "Three", "from": "b"}]):
            with self.subTest(rows), self.assertRaises(ValueError):
                programs.validate_sections("c", {**course, "sections": rows})


class Mended(TestCase):
    def test_a_stray_word_between_two_parts_costs_no_new_reply(self):
        whole = {"choices": [["Ten packs", "Each pack is one ten."], ["One pack", "That is a tenth."]]}
        text = json.dumps(whole)
        for broken in (text.replace('ten."]', 'ten.".replace]'), text.replace("]]}", "],]}"), text.replace("]]}", "], ] , }")):
            self.assertRaises(ValueError, json.loads, broken)
            self.assertEqual(json.loads(course_run.mended(broken)), whole)
        self.assertEqual(json.loads(course_run.mended('{"a": "$\\sqrt{2}$"}')), {"a": "$\\sqrt{2}$"})

    def test_a_text_with_another_fault_stays_as_it_is(self):
        for text in ('{"a": "one "two" three"}', '{"a": 1', "no reply", '{"a": "x,]" "b": 1}'):
            self.assertEqual(course_run.mended(text), text)


class Copies(TestCase):
    def test_runs_that_start_at_the_same_moment_share_one_copy_of_the_banks(self):
        with TemporaryDirectory() as folder:
            source = Path(folder) / "content"
            source.mkdir()
            (source / "workspace.json").write_text("{}")
            (source / "bank.json").write_text("[1]")
            meet, places = threading.Barrier(4), []

            def copy():
                meet.wait()
                places.append(course_run.snapshot(source / "workspace.json", Path(folder) / "runs"))
            crowd = [threading.Thread(target=copy) for _ in range(4)]
            [t.start() for t in crowd]
            [t.join() for t in crowd]
            self.assertEqual((4, 1), (len(places), len(set(map(str, places)))))
            self.assertEqual("[1]", (Path(places[0]).parent / "bank.json").read_text())
            self.assertEqual(1, len(list((Path(folder) / "runs/banks").iterdir())))
