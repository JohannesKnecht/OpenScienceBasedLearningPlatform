"""Synthetic fixture tests for review-only, offset-preserving terminology lint."""
import contextlib
import io
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from osblp.course_terms import main, report_terms


class StubNlp:
    def pipe(self, texts, batch_size):
        for text in texts:
            yield [
                SimpleNamespace(text=match[0], idx=match.start(), is_space=False,
                                lemma_={"iterators": "iterator", "positions": "position",
                                        "loops": "loop", "lists": "list"}.get(
                                            match[0].lower(), match[0].lower()))
                for match in re.finditer(r"\w+|[^\w\s]", text)
            ]


class CourseTermsTests(unittest.TestCase):
    def test_exact_known_unknown_longest_and_offsets(self):
        concepts = [
            {"id": "loop", "label": "loop"},
            {"id": "for-loop", "label": "for loop", "aliases": ["for cycle"]},
            {"id": "list", "label": "list"},
            {"id": "cplusplus", "label": "C++"},
        ]
        text = "A FOR\nLOOP reads a list of C++ code. A loopback is not a loop."
        expected = [("FOR\nLOOP", ["for-loop"]), ("C++", ["cplusplus"]), ("loop", ["loop"])]
        report = report_terms(text, concepts, known_ids=["list"])
        self.assertEqual([(i["term"], i["concept_ids"]) for i in report["candidates"]], expected)
        for row in report["candidates"]:
            self.assertEqual(row["term"], text[row["start"]:row["end"]])
        self.assertEqual(report, report_terms(text, list(reversed(concepts)), known_ids=["list"]))

    def test_ambiguity_never_resolved_by_a_single_known_sense(self):
        row, = report_terms("Open the record.", [
            {"id": "row", "label": "file row", "aliases": ["Record"]},
            {"id": "write", "label": "record"},
        ], known_ids=["row"])["candidates"]
        self.assertEqual(row["kind"], "ambiguous-alias")
        self.assertEqual(row["concept_ids"], ["row", "write"])

    def test_lemma_mode_and_case_sensitive_aliases(self):
        result = report_terms("The AT acronym is not at iterator positions. These lists use loops.", [
            {"id": "at-code", "label": "AT"},
            {"id": "position", "label": "iterator position"},
            {"id": "list", "label": "list"},
            {"id": "loop", "label": "loop"},
        ], known_ids=["list"], nlp=StubNlp())
        self.assertEqual([(row["term"], row["match"]) for row in result["candidates"]],
                         [("AT", "exact"), ("iterator positions", "lemma"), ("loops", "lemma")])

    def test_exact_wins_over_approximate_alias_at_same_span(self):
        row, = report_terms("positions", [
            {"id": "placement", "label": "positions"},
            {"id": "cursor", "label": "position"},
        ], nlp=StubNlp())["candidates"]
        self.assertEqual((row["concept_ids"], row["match"]), (["placement"], "exact"))

    def test_rejects_bad_concept_records_and_unknown_available_ids(self):
        with self.assertRaisesRegex(ValueError, "duplicate concept id"):
            report_terms("", [{"id": "x", "label": "X"}, {"id": "x", "label": "Y"}])
        with self.assertRaisesRegex(ValueError, "non-empty aliases"):
            report_terms("", [{"id": "x", "label": "X", "aliases": [""]}])
        with self.assertRaisesRegex(ValueError, "Unknown known-concept ids"):
            report_terms("", [{"id": "x", "label": "X"}], known_ids=["y"])

    def test_cli_writes_only_stdout_and_does_not_load_spacy_by_default(self):
        with TemporaryDirectory() as temp:
            draft = Path(temp, "draft.txt")
            concepts = Path(temp, "concepts.json")
            draft.write_text("A loop.", encoding="utf-8")
            concepts.write_text('[{"id": "loop", "label": "loop"}]', encoding="utf-8")
            buf = io.StringIO()
            with (contextlib.redirect_stdout(buf),
                  patch("osblp.course_terms.language.load_nlp") as load_nlp):
                main(["--draft", str(draft), "--concepts", str(concepts)])
            load_nlp.assert_not_called()
            self.assertEqual(json.loads(buf.getvalue())["candidates"][0]["term"], "loop")
            self.assertEqual(sorted(p.name for p in Path(temp).iterdir()), ["concepts.json", "draft.txt"])
            self.assertEqual(draft.read_text(encoding="utf-8"), "A loop.")
