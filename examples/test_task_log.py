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

    def test_published_checkpoints_through_the_checker(self):
        checker = SCRIPT.with_name("check.py")
        for stage in ("totals", "parse", "lines", "file"):
            with self.subTest(stage=stage):
                output = subprocess.check_output(
                    [sys.executable, checker, stage, "--file", SCRIPT], text=True,
                )
                self.assertIn(f"{stage}: all supplied examples pass.", output)

    def test_checker_rejects_a_parser_that_discards_zero(self):
        checker = SCRIPT.with_name("check.py")
        with tempfile.TemporaryDirectory() as work:
            faulty = pathlib.Path(work) / "faulty.py"
            faulty.write_text(
                "def parse_duration(line):\n"
                "    return int(line) or None\n",
                encoding="utf-8",
            )
            result = subprocess.run(
                [sys.executable, checker, "parse", "--file", faulty],
                capture_output=True, text=True,
            )
        self.assertEqual(result.returncode, 1)
        self.assertIn("wanted int, got NoneType", result.stderr)

    def test_distributed_sample_matches_the_workbook(self):
        with tempfile.TemporaryDirectory() as work:
            path = pathlib.Path(work) / "minutes.txt"
            path.write_bytes(SCRIPT.with_name("sample-minutes.txt").read_bytes())
            output = subprocess.check_output([sys.executable, SCRIPT], cwd=work, text=True)
        self.assertEqual(output.splitlines(), ["total = 17", "valid = 3", "rejected = 2"])
