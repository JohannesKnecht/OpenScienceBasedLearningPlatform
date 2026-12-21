"""Public capstone examples, executable without a network or third-party packages."""

import importlib.util
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).parent / "task-log" / "summarize.py"
SPEC = importlib.util.spec_from_file_location("summarize", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class ProjectAcceptanceTests(unittest.TestCase):
    def test_summarize(self):
        for lines, expected in [
            (["12", "bad", "5", "-3"], {"total": 17, "valid": 2, "rejected": 2}),
            (["0", "7"], {"total": 7, "valid": 2, "rejected": 0}),
            ([], {"total": 0, "valid": 0, "rejected": 0}),
            (["4", "bad", "6"], {"total": 10, "valid": 2, "rejected": 1}),
        ]:
            with self.subTest(lines=lines):
                self.assertEqual(MODULE.summarize(lines), expected)

    def test_reads_real_file(self):
        with tempfile.TemporaryDirectory() as work:
            (pathlib.Path(work) / "minutes.txt").write_text("12\nbad\n5\n-3\n", encoding="utf-8")
            output = subprocess.check_output([sys.executable, SCRIPT], cwd=work, text=True)
        self.assertEqual(output.splitlines(), ["total = 17", "valid = 2", "rejected = 2"])
