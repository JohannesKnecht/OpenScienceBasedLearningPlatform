"""Check one checkpoint in your work.py; only uses Python's standard library."""

import argparse
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile


HERE = Path(__file__).resolve().parent


def expect(label, actual, expected):
    if actual != expected:
        raise AssertionError(f"{label}\nExpected: {expected!r}\nGot:      {actual!r}")


def summaries(total, valid, rejected):
    return {"total": total, "valid": valid, "rejected": rejected}


def check_totals(program):
    for values, expected in [
        ([], summaries(0, 0, 0)),
        ([0], summaries(0, 1, 0)),
        ([3, 0, 7, 3], summaries(13, 4, 0)),
        ([12], summaries(12, 1, 0)),
    ]:
        expect(f"summarize_clean({values!r})", program.summarize_clean(values), expected)


def check_parse(program):
    for line, expected in [
        ("0\n", 0), ("   8  \n", 8), ("-3\n", None), ("5.5", None),
        ("", None), ("   ", None), ("oops", None), ("+7", 7),
    ]:
        actual = program.parse_duration(line)
        if type(actual) is not type(expected):
            raise AssertionError(
                f"parse_duration({line!r}): wanted {type(expected).__name__}, "
                f"got {type(actual).__name__}"
            )
        expect(f"parse_duration({line!r})", actual, expected)


def check_lines(program):
    for lines, expected in [
        ([], summaries(0, 0, 0)),
        (["12\n", "bad\n", "5\n", "-3"], summaries(17, 2, 2)),
        (["0", "", "7.5", "  7  "], summaries(7, 2, 2)),
        (["bad", "-2"], summaries(0, 0, 2)),
    ]:
        expect(f"summarize({lines!r})", program.summarize(iter(lines)), expected)


def check_file(path):
    for file_text, expected in [
        ("0\n6\ninvalid\n2", ["total = 8", "valid = 3", "rejected = 1"]),
        ("", ["total = 0", "valid = 0", "rejected = 0"]),
        ("4\n\n-1\n2\n", ["total = 6", "valid = 2", "rejected = 2"]),
    ]:
        with tempfile.TemporaryDirectory() as work:
            (Path(work) / "minutes.txt").write_text(file_text, encoding="utf-8")
            run = subprocess.run(
                [sys.executable, str(path)], cwd=work, text=True,
                capture_output=True, timeout=5,
            )
        if run.returncode != 0:
            raise AssertionError(run.stderr.strip() or f"Program exited with code {run.returncode}")
        expect(f"Output for minutes.txt = {file_text!r}", run.stdout.splitlines(), expected)


CHECKS = {"totals": check_totals, "parse": check_parse, "lines": check_lines, "file": check_file}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", choices=CHECKS)
    parser.add_argument("--file", type=Path, default=HERE / "work.py", help="Path to your script")
    args = parser.parse_args()
    path = args.file.resolve()
    if not path.is_file():
        parser.exit(1, f"No file at {path}. First copy starter.py to work.py.\n")

    try:
        if args.checkpoint == "file":
            check_file(path)
        else:
            spec = importlib.util.spec_from_file_location("work", path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            CHECKS[args.checkpoint](module)
    except (AssertionError, NotImplementedError, subprocess.TimeoutExpired) as error:
        parser.exit(1, f"{args.checkpoint} not yet complete:\n{error}\n")
    print(f"{args.checkpoint}: all supplied examples pass.")


if __name__ == "__main__":
    main()
