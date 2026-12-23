import importlib.util
from pathlib import Path
import re
import unittest

STUDY = Path(__file__).resolve().parents[1] / "docs/studies/term-extraction"
spec = importlib.util.spec_from_file_location("term_study", STUDY / "evaluate.py")
study = importlib.util.module_from_spec(spec)
spec.loader.exec_module(study)


class TermStudyTests(unittest.TestCase):
    def test_published_table_matches_the_stored_runs(self):
        rows = re.findall(r"^\| (.+?) \| \**(\d+)\** \| \**(\d+)\** \|$", (STUDY / "README.md").read_text(), re.M)
        got = study.results()
        names = ["noun check today", "noun check, top 10,000", "free, small", "free, medium",
                 "free, medium, repeat", "free, large", "gaps only, medium", "parser list, medium"]
        want = [[got[n]["warnings"], got[n]["plantedFlagged"]] for n in names]
        want.append(got["free, large"]["secondStage"][0])
        self.assertEqual([[int(a), int(b)] for _, a, b in rows], want)

    def test_quote_rule_rejects_missing_invented_and_late_explanations(self):
        node = "psych-detection:hearing"
        quote = "Loudness describes how strong the sound seems."
        self.assertEqual(study.status(node, "loudness", quote), "ok")
        self.assertEqual(study.status(node, "loudness", None), "missing")
        self.assertEqual(study.status(node, "loudness", "Loudness is a colour."), "bad quote")
        self.assertEqual(study.status(node, "sound", quote), "late")


if __name__ == "__main__":
    unittest.main()
