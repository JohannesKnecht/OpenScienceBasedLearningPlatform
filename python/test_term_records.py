"""Term records must catch missing, late, invented and outdated explanations without a model."""
from copy import deepcopy
import json
from pathlib import Path
import unittest

from osblp import term_records as terms
from test_path_terms import course, lesson, workspace

FRAME = "A frame holds one page in physical memory."
PAGE = "A page is a fixed group of bytes."
CONTENT = Path(__file__).resolve().parents[1] / "content"


class TermRecordTests(unittest.TestCase):
    def setUp(self):
        self.catalog = workspace(
            course("memory", lesson("page", PAGE), lesson("frame", f"{FRAME} Each frame has a number.")),
            course("other", lesson("use", "A page is copied.")))
        self.lessons = terms.Lessons(self.catalog)

    def fault(self, node, **row):
        return terms.fault(self.lessons, node, row)

    def test_each_term_needs_a_quote_an_earlier_quote_or_a_reason(self):
        self.assertIsNone(self.fault("memory:frame", term="frame", quote=FRAME))
        self.assertIsNone(self.fault("memory:frame", term="page", quote=PAGE, **{"from": "memory:page"}))
        self.assertIsNone(self.fault("memory:frame", term="number", note="Used in its everyday sense."))
        self.assertIn("no explanation", self.fault("memory:frame", term="frame"))
        self.assertIn("short reason", self.fault("memory:frame", term="number", note="known"))

    def test_quotes_must_be_exact_name_the_term_and_stand_in_teaching_text(self):
        self.assertIn("not in a teaching passage", self.fault("memory:frame", term="frame", quote="A frame is a box."))
        self.assertIn("not named", self.fault("memory:frame", term="number", quote=FRAME))
        self.catalog["degreeModules"][0]["units"][1]["solution"] = "A frame is a slot."
        self.lessons = terms.Lessons(self.catalog)
        self.assertIn("not in a teaching passage", self.fault("memory:frame", term="frame", quote="A frame is a slot."))

    def test_capital_abbreviations_differ_from_ordinary_words(self):
        quote = "AND gives one only if both bits are one."
        self.catalog["degreeModules"][0]["units"][1]["lesson"] = f"Take a frame and a page. {quote}"
        self.lessons = terms.Lessons(self.catalog)
        self.assertIsNone(self.fault("memory:frame", term="AND", quote=quote))

    def test_symbols_inside_formulas_are_found(self):
        unit = self.catalog["degreeModules"][0]["units"][1]
        quote = "Write $x[n]$ for sample n and $15\\%$ for a share."
        unit["lesson"] = f"{FRAME} {quote}"
        self.lessons = terms.Lessons(self.catalog)
        for term in ("x[n]", "n"):
            self.assertIsNone(self.fault("memory:frame", term=term, quote=quote))
        self.assertIn("does not occur", self.fault("memory:frame", term="[m]", quote=quote))

    def test_the_word_index_misses_no_lesson_that_uses_a_term(self):
        unit = self.catalog["degreeModules"][0]["units"][1]
        unit["lesson"] = f"{FRAME} Boxes hold x[n], a page table and PAGES."
        self.lessons = terms.Lessons(self.catalog)
        nodes = set(self.lessons.nodes)
        for row in ({"term": "page"}, {"term": "box"}, {"term": "page table"}, {"term": "x[n]"}, {"term": "slot", "aliases": ["frame"]},
                    {"term": "PAGE"}, {"term": "age"}):
            self.assertEqual({n for n in nodes if self.lessons.first_use(n, row)}, self.lessons.users(nodes, row), row)
        self.assertEqual({"memory:frame"}, self.lessons.users(nodes, {"term": "box"}))

    def test_explanations_must_come_first_and_lie_on_the_path(self):
        unit = self.catalog["degreeModules"][0]["units"][1]
        unit["lesson"] = f"Each frame has a number. {FRAME}"
        self.lessons = terms.Lessons(self.catalog)
        self.assertIn("before its explanation", self.fault("memory:frame", term="frame", quote=FRAME))
        self.assertIn("not on the path", self.fault("other:use", term="page", quote=PAGE, **{"from": "memory:page"}))

    def settled(self):
        return {"memory:page": [{"term": "page", "quote": PAGE}], "memory:frame": [{"term": "frame", "quote": FRAME}]}

    def test_a_changed_or_new_lesson_needs_a_fresh_record_and_the_old_list_only_shrinks(self):
        records, legacy = {}, dict(self.lessons.stamps)
        before = dict(legacy)
        self.assertEqual([], terms.store(self.lessons, records, legacy, self.settled()))
        self.assertNotIn("memory:frame", legacy)
        self.assertEqual([], terms.audit(self.catalog, records, legacy, before)["issues"])
        changed = deepcopy(self.catalog)
        changed["degreeModules"][0]["units"][1]["task"] = "Count the frames."
        changed["degreeModules"][1]["units"][0]["task"] = "Count the pages."
        changed["degreeModules"][1]["units"].append(lesson("fresh", "A new lesson."))
        found = {(i["node"], i["issue"].split(".")[0]) for i in terms.audit(changed, records, legacy, before)["issues"]}
        self.assertEqual({("memory:frame", "changed after its terms were extracted"), ("other:use", "changed"),
                          ("other:fresh", "has no term record")}, found)
        lessons = terms.Lessons(changed)
        self.assertEqual({"memory:frame", "other:use", "other:fresh"}, set(terms.pending(lessons, records, legacy)))
        legacy["other:fresh"] = lessons.stamps["other:fresh"]
        self.assertTrue(any("was added" in i["issue"] for i in terms.audit(changed, records, legacy, before)["issues"]))

    def test_a_term_that_an_earlier_record_overlooked_is_reported(self):
        self.catalog["degreeModules"][0]["units"][0]["task"] = "Draw a frame."
        self.lessons = terms.Lessons(self.catalog)
        records, legacy = {}, dict(self.lessons.stamps)
        terms.store(self.lessons, records, legacy, self.settled())
        issue, = terms.audit(self.catalog, records, legacy)["issues"]
        self.assertEqual(("memory:page", "frame"), (issue["node"], issue["term"]))

    def test_store_rejects_everything_if_one_row_fails(self):
        records, legacy = {}, dict(self.lessons.stamps)
        rows = self.settled()
        rows["memory:frame"].append({"term": "number", "quote": ""})
        self.assertTrue(terms.store(self.lessons, records, legacy, rows))
        self.assertEqual({}, records)

    def test_a_row_follows_a_reworded_explanation_and_stays_if_there_is_none(self):
        old = "A page was a group of bytes."
        records = {"memory:page": {"text": "x", "terms": [{"term": "page", "aliases": ["pages"], "quote": PAGE}]},
                   "memory:frame": {"text": "x", "terms": [{"term": "pages", "aliases": ["page"], "quote": old, "from": "memory:page"}]}}
        new = {"other:use": [{"term": "byte", "quote": old, "from": "memory:page"}]}
        terms.renew(self.lessons, records, new)
        self.assertEqual(PAGE, records["memory:frame"]["terms"][0]["quote"])
        self.assertEqual(old, new["other:use"][0]["quote"])

    def test_evidence_lists_exact_earlier_sentences_only(self):
        rows = {"memory:frame": [{"term": "page", "quote": ""}], "other:use": [{"term": "page", "quote": ""}]}
        found = terms.look_up(self.lessons, rows)
        self.assertEqual([{"from": "memory:page", "quote": PAGE}], found["memory:frame"][0]["earlier"])
        self.assertEqual([], found["other:use"][0]["earlier"])

    def test_a_definition_comes_before_mere_mentions(self):
        """Three mentions once hid the definition, so the lesson explained a known word again."""
        catalog = workspace(course("memory", lesson("a", "A page fault costs time. The page law counts them. Each page waits."),
                                   lesson("b", "Page — A fixed group of bytes."), lesson("c", "The page of a file is its smallest part."),
                                   lesson("d", "We call this part a sheet. To page something means to move it."), lesson("use", "A page is copied.")))
        lessons, row = terms.Lessons(catalog), {"term": "page", "quote": ""}
        found = terms.look_up(lessons, {"memory:use": [row]})["memory:use"][0]["earlier"]
        self.assertEqual(["memory:b", "memory:c", "memory:d"], [x["from"] for x in found])
        # A sentence that a record already uses for this word is a sure explanation.
        records = {"memory:a": {"terms": [{"term": "pages", "aliases": ["page"], "quote": "Each page waits."}]}}
        self.assertEqual((0, "Each page waits."), (lambda x: (x[0], x[1]["quote"]))(terms.evidence(lessons, "memory:use", row, records)[0]))

    def test_the_published_records_pass(self):
        from osblp.curriculum import compile_file
        records, legacy = (json.loads((CONTENT / n).read_text()) for n in (terms.RECORDS, terms.LEGACY))
        self.assertEqual([], terms.audit(compile_file(CONTENT / "workspace.json", learner=True), records, legacy)["issues"])


if __name__ == "__main__":
    unittest.main()
