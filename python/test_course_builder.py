"""Small executable authoring and re-planning examples with no network service."""
from copy import deepcopy
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from contextlib import redirect_stdout

from osblp import course_builder as cb
from osblp.course_audit import compare, report, markdown


def plan():
    return {"course": "counting", "audience": "Beginning readers who can add.",
            "goals": [{"id": "total", "decision": "Find a count from equal rows.", "skills": ["rectangle"]}],
            "skills": [{"id": "rectangle", "decision": "Combine complete rows.", "needs": ["row"]}]}


def writer(packet):
    reply = deepcopy(packet["response"])
    if packet["role"] == "prerequisite":
        reply["decision"] = "Read a horizontal line of items."
        return reply
    row = reply["id"] == "row"
    meaning = ("A row is one horizontal line of items." if row else
               "A rectangle of tiles has equal straight rows, with all columns filled.")
    term = reply["id"]
    cards = ([["What is a row of tiles?", "One horizontal line of tiles."],
              ["Which way does a horizontal line run across the page?", "Left to right."],
              ["How many lines of items make one row?", "One."]]
             if row else [["What is a rectangle of tiles?", "A filled arrangement of equal rows with straight columns."],
                          ["When can a row length be multiplied by the number of rows?", "When all rows are equally long."],
                          ["What fills every column of a tile rectangle?", "Tiles."]])
    question = ("How many tiles in one line of three?" if row else
                "A floor has five rows of four. How many tiles?")
    reply["unit"].update(title="Counting " + term, source="https://en.wikipedia.org/wiki/Rectangle",
                         lesson=meaning, cards=cards, task=question, answers=["3" if row else "20"],
                         solution="Count each tile once." if row else "Add four five times to get twenty.",
                         tutorial={"insight": "Make sure each item is visited just once.",
                                   "prompt": "How can you count a line of two?",
                                   "steps": [["Touch one tile.", "Start at an end to avoid skipping a tile."],
                                             ["Move to the next tile and say two.", "There is no gap between them."]],
                                   "check": "Count back in the opposite direction."})
    reply["definitions"] = [{"term": term, "evidence": meaning, "card": 1}]
    reply["review"] = {"task": ("One more tile joins two in a line. How many now?" if row else
                               "Eight tiles are split into two equal rows. How many in each?"),
                       "answers": ["3" if row else "4"],
                       "solution": "Two and one give three." if row else "Four plus four counts all eight."}
    reply["checks"] = {"practice": "3" if row else "5*4", "review": "2+1" if row else "8/2"}
    return reply


class BuilderTests(unittest.TestCase):
    def test_auto_insert_an_untaught_input_and_issue_answer_free_items(self):
        calls = []
        def author(packet):
            calls.append((packet["role"], packet["response"]["id"]))
            if packet["response"]["id"] == "rectangle":
                self.assertIn("row", packet["prerequisites"])
            return writer(packet)
        bundle = cb.generate(plan(), author)
        self.assertEqual([("prerequisite", "row"), ("writer", "row"), ("writer", "rectangle")], calls)
        self.assertEqual(bundle["requires"]["counting:rectangle"], ["counting:row"])
        self.assertEqual(bundle["recall"]["row"]["row"], 1)
        self.assertEqual(len(bundle["blind"]), 4)
        self.assertTrue(all(set(q) == {"id", "prompt"} for q in bundle["blind"]))
        self.assertEqual([u["id"] for u in bundle["units"]], ["row", "rectangle"])

    def test_a_writer_can_discover_a_missing_step_during_generation(self):
        seed = plan()
        seed["skills"][0]["needs"] = []
        def author(packet):
            if packet["role"] == "writer" and packet["response"]["id"] == "rectangle" and not packet["prerequisites"]:
                return {**packet["response"], "moreNeeds": ["row"]}
            return writer(packet)
        result = cb.generate(seed, author)
        self.assertEqual(result["plan"]["skills"][0]["needs"], ["row"])
        self.assertEqual(seed["skills"][0]["needs"], [])

    def test_a_rejected_reply_is_returned_with_its_fault_instead_of_blocking(self):
        faults = []
        def careless(packet):
            reply = writer(packet)
            if packet["role"] == "writer" and packet["step"]["id"] == "rectangle":
                faults.append(packet.get("rejected", {}).get("fault"))
                if len(faults) == 1:
                    reply["checks"]["practice"] = "5+4"
                elif len(faults) == 2:
                    reply["review"]["task"] = "How many tiles in one line of three?"
            return reply
        bundle = cb.generate(plan(), careless)
        self.assertIsNone(faults[0])
        self.assertIn("practice", faults[1])
        self.assertIn("another lesson", faults[2])
        self.assertEqual("5*4", bundle["checks"]["rectangle"]["practice"])

    def test_a_stored_invalid_reply_no_longer_blocks_the_command(self):
        with TemporaryDirectory() as scratch:
            root = Path(scratch)
            (root / "plan.json").write_text(json.dumps(plan()))
            count = root / "count"
            script = root / "adapter"
            script.write_text("#!/usr/bin/env python3\nimport json, sys, pathlib\n"
                              f"sys.path[:0] = {[str(Path(__file__).parent)]!r}\n"
                              "from test_course_builder import writer\n"
                              "p = json.load(sys.stdin); r = writer(p)\n"
                              f"c = pathlib.Path({str(count)!r})\n"
                              "if p['role'] == 'writer' and not c.exists():\n"
                              "    c.touch(); r['unit']['cards'].pop()\n"
                              "json.dump(r, sys.stdout)\n")
            script.chmod(0o755)
            with redirect_stdout(StringIO()):
                cb.main(["build", str(root / "plan.json"), "--out", str(root / "out"), "--adapter", str(script)])
            self.assertTrue(count.exists())
            self.assertEqual(1, len(list((root / "out").glob("draft-*.json"))))

    def test_detect_loop_or_out_of_scope_content(self):
        with self.assertRaisesRegex(ValueError, "Cycle"):
            cb.complete_map(plan(), {"rectangle": ["rectangle"]})
        seed = plan()
        seed["skills"].append({"id": "elsewhere", "decision": "Another skill.", "needs": []})
        with self.assertRaisesRegex(ValueError, "outside"):
            cb.expand(seed)
        with self.assertRaisesRegex(ValueError, "budget"):
            cb.generate(plan(), writer, limit=1)

    def test_a_broken_writer_cannot_install_incomplete_or_leaking_items(self):
        for fault in [
            lambda r: r["definitions"][0].update(card=99),
            lambda r: r["definitions"][0].update(evidence="A made up row in some text."),
            lambda r: r.update(revision="stale"),
            lambda r: r["unit"].update(source="http://not-a-source"),
            lambda r: r["unit"]["tutorial"].update(steps=[]),
            lambda r: r["review"].update(task=r["unit"]["task"]),
            lambda r: r["unit"]["cards"][0].__setitem__(1, "Several. More than one."),
        ]:
            def bad(packet):
                reply = writer(packet)
                if packet["role"] == "writer":
                    fault(reply)
                return reply
            with self.assertRaises(ValueError):
                cb.generate(plan(), bad)

    def test_manual_cli_resumes_without_overwriting_a_response(self):
        with TemporaryDirectory() as d, redirect_stdout(StringIO()):
            root = Path(d)
            cb.write(root / "plan.json", plan())
            argv = ["build", str(root / "plan.json"), "--out", str(root / "result")]
            folder = root / "result"
            for _ in range(3):
                with self.assertRaises(SystemExit) as exc:
                    cb.main(argv)
                self.assertEqual(exc.exception.code, 2)
                for request in folder.glob("*.request.json"):
                    reply = request.with_name(request.name.replace(".request.", ".reply."))
                    if not reply.exists():
                        cb.write(reply, writer(cb.read(request)))
            cb.main(argv)
            cb.main(argv)
            self.assertEqual(len(list(folder.glob("draft-*.json"))), 1)
            self.assertEqual(len(list(folder.glob("blind-*.json"))), 1)

    def test_unsafe_ids_and_missing_entry_evidence(self):
        for key in ("../path", "-leading", "", "two words"):
            with self.assertRaises(ValueError):
                cb.initial("A topic", key, "New readers")
        with self.assertRaises(ValueError):
            cb.initial("", "test", "New readers")


def inventory(course="one"):
    return {"id": course, "field": "field-example", "title": course, "lessons": 2, "lessonIds": ["a", "b"],
            "cards": 6, "guidedLessons": 2, "reviewVariants": 2, "targetedLessons": 2, "transferTasks": 3,
            "missingAnchor": [], "missingTutorial": [], "missingVariant": [], "outsideTransfer": []}


class AuditTests(unittest.TestCase):
    def test_detect_a_regression_even_if_another_course_grows(self):
        a, b = inventory(), inventory("two")
        a["missingAnchor"] = ["a", "b"]
        before = report([a, b], {})
        b["missingVariant"] = ["b"]
        after = report([inventory(), b], {})
        delta = compare(before, after)
        self.assertEqual(len(delta["newFlags"]), 1)
        self.assertEqual(len(delta["clearedFlags"]), 2)
        self.assertTrue(delta["inspect"])
        self.assertEqual(after["totals"]["completeRows"], 3)
        self.assertTrue(any("two" in line for line in markdown(after, True)))

    def test_a_lost_lesson_cannot_clear_a_review_concern(self):
        a = inventory()
        a["missingVariant"] = ["a"]
        before = report([a, inventory("two")], {})
        remaining = {**inventory(), "lessonIds": ["b"], "lessons": 1}
        delta = compare(before, report([remaining], {}))
        self.assertEqual(delta["removedCourses"], ["two"])
        self.assertEqual(delta["removedLessons"], [["one", "a"]])
        self.assertEqual(delta["clearedFlags"], [])
        self.assertTrue(delta["inspect"])

    def test_never_silently_drop_an_unrecognized_finding(self):
        with self.assertRaisesRegex(ValueError, "Unknown"):
            report([inventory()], {"practice": [{"course": "other"}]})
        item = {"course": "one", "node": "one:a", "rule": "example", "evidence": "cue", "repair": "Fix it"}
        before = report([inventory()], {"recall": [item]})
        self.assertEqual(before["totals"]["flags"], {"recall": 1})
        self.assertFalse(compare(before, before)["inspect"])
        self.assertTrue(compare(before, report([inventory()], {"recall": [dict(item, evidence="new")]}))["inspect"])
