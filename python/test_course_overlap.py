import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

from osblp.course_overlap import main, scan


class CourseOverlapTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.banks = root / "example" / "content"
        self.banks.mkdir(parents=True)
        (self.banks.parent / ".git").mkdir()
        self.ref = root / "unpublished.txt"
        self.ref.write_text("At dawn three amber swans cross a silver lake together.", encoding="utf-8")
        self.bank = self.banks / "unit.json"
        self.bank.write_text(json.dumps(["Three amber swans cross a silver lake together."]))

    def test_default_threshold_and_private_output(self):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            main([str(self.banks), "--reference", str(self.ref)])
        report = json.loads(output.getvalue())
        self.assertEqual(report["matches"], [
            dict(bank="unit.json", field="/0", referenceWord=3, fieldWord=1, words=8)])
        self.assertNotIn(str(self.ref), output.getvalue())
        self.assertNotIn("amber", output.getvalue())

    def test_case_punctuation_unicode_and_longest_run_per_alignment(self):
        self.ref.write_text("Straße…cafÉ, NEAR harbor! A Straße café near harbor.", encoding="utf-8")
        nested = self.banks / "chapter"
        nested.mkdir()
        (nested / "intro.json").write_text(json.dumps({"a/b~": ["old STRASSE-cafe\u0301 near harbor"]}))
        report = scan(self.banks, self.ref, min_words=3)
        self.assertEqual(report["banks"], 2)
        self.assertEqual(report["fields"], 2)
        self.assertEqual(report["matchCount"], 2)
        self.assertEqual(report["matches"], [
            dict(bank="chapter/intro.json", field="/a~1b~0/0", referenceWord=j, fieldWord=2, words=4)
            for j in [1, 6]])

    def test_distinct_fields_do_not_form_a_phrase(self):
        self.bank.write_text(json.dumps(["three amber swans", "cross a silver lake together"]))
        self.assertEqual(scan(self.banks, self.ref)["matches"], [])
        self.assertEqual(scan(self.banks, self.ref, 5)["matches"][0]["field"], "/1")

    def test_errors_do_not_quote_files_or_text(self):
        bad = self.banks.parent / "private.txt"
        bad.write_text(self.ref.read_text())
        for path, size in [(self.ref, "8"), (self.ref, "0"), (self.ref, "100"),
                           (self.ref, "private.txt"), (bad, "8"), (bad.with_suffix(".missing"), "8")]:
            with self.subTest(path=path.name, size=size):
                if path == self.ref and size == "8":
                    self.bank.write_text("amber swans")
                else:
                    self.bank.write_text(json.dumps(["amber swans"]))
                output = io.StringIO()
                with contextlib.redirect_stderr(output), contextlib.redirect_stdout(output):
                    with self.assertRaises(SystemExit) as failed:
                        main([str(self.banks), "--reference", str(path), "--min-words", size])
                self.assertEqual(failed.exception.code, 2)
                for secret in [path.name, "private.txt", "amber", str(self.banks)]:
                    self.assertNotIn(secret, output.getvalue())

    def test_reject_reference_in_repository_and_symlinked_bank(self):
        inside = self.banks.parent / "reference.txt"
        inside.write_text(self.ref.read_text())
        with self.assertRaises(ValueError):
            scan(self.banks, inside)
        (self.banks / "outside.json").symlink_to(self.ref)
        with self.assertRaises(ValueError):
            scan(self.banks, self.ref)
