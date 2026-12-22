"""Extraction may be reused across drafts. Path and evidence checks must always run."""
from contextlib import closing
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from osblp.parse_cache import cached_nouns
from osblp.path_terms import audit_paths
from test_path_terms import Vocabulary, course, lesson, workspace


class CountingModel(Vocabulary):
    def __init__(self):
        self.meta = {"lang": "en", "name": "example", "version": "1"}
        self.pipe_names = ["tagger"]
        self.parsed = []

    def pipe(self, texts, batch_size):
        self.parsed.extend(texts)
        yield from super().pipe(texts, batch_size)


class ParseCache(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "spans.sqlite"
        self.model = CountingModel()

    @patch("osblp.path_terms.is_common_noun", return_value=False)
    def test_move_a_prerequisite_then_change_only_one_question(self, _):
        first = course("first", lesson("teach", "Tight circles are vortices."))
        later = lesson("measure", "Watch the stream.", task="Count vortices.")
        second = course("second", later, requires=["first"])
        doc = workspace(first, second)

        def inspect():
            cached = audit_paths(doc, {"concepts": []}, nlp=self.model, parse_cache=self.path)
            self.assertEqual(cached, audit_paths(doc, {"concepts": []}, nlp=Vocabulary()))
            return [x["node"] for x in cached["candidates"]]

        self.assertEqual(inspect(), ["first:teach"])
        self.assertTrue(self.model.parsed)
        self.model.parsed.clear()
        second["requires"].clear()
        self.assertEqual(inspect(), ["first:teach", "second:measure"])
        self.assertEqual(self.model.parsed, [])
        later["task"] = "Find vortices."
        self.assertEqual(inspect(), ["first:teach", "second:measure"])
        self.assertEqual(self.model.parsed, ["Find vortices."])
        self.model.parsed.clear()
        self.model.meta["version"] = "2"
        self.assertEqual(inspect(), ["first:teach", "second:measure"])
        self.assertIn("Find vortices.", self.model.parsed)

    def test_order_and_duplicates_across_chunks_and_corrupt_entry(self):
        parsed = []
        def extract(blocks):
            parsed.extend(blocks)
            return [[[0, len(text), text]] for text in blocks]
        texts = ["rotor", "wheel"] * 150
        def run():
            return list(cached_nouns(self.path, "v1", iter(texts), extract))
        first = run()
        self.assertEqual(parsed, ["rotor", "wheel"])
        self.assertEqual([x[0][2] for x in first], texts)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE nouns SET spans='broken' WHERE spans LIKE '%rotor%'")
        parsed.clear()
        self.assertEqual(run(), first)
        self.assertEqual(parsed, ["rotor"])

    def test_an_incomplete_pipeline_cannot_hide_a_text_block(self):
        with self.assertRaises(ValueError):
            list(cached_nouns(self.path, "v1", ["x", "y"], lambda _: [[]]))
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM nouns").fetchone()[0], 0)
