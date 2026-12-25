import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "factory"))
import claude_agent as agent

CLAUDE = """#!{python}
import json, sys
print("a line that is no JSON")
print(json.dumps({{"type": "rate_limit_event", "rate_limit_info": {{"unifiedWindows": {{"five_hour": {{"utilization": 0.4, "resetsAt": 9}}}}}}}}))
print(json.dumps({{"type": "result", "result": json.dumps({{"argv": sys.argv[1:], "text": sys.stdin.read()}}), "total_cost_usd": 0.5,
                  "usage": {{"input_tokens": 3, "output_tokens": 7, "output_tokens_details": {{"thinking_tokens": 4}}}}}}))
"""


class ClaudeAgentTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.runs = Path(folder.name) / "runs"
        (self.runs / "one").mkdir(parents=True)
        claude = Path(folder.name) / "claude"
        claude.write_text(CLAUDE.format(python=sys.executable))
        claude.chmod(claude.stat().st_mode | stat.S_IXUSR)

    def ask(self, request, **models):
        env = {**{k: v for k, v in os.environ.items() if not k.startswith("FACTORY_")}, **models, "OSBLP_REQUEST": request,
               "OSBLP_RUN": str(self.runs / "one"), "PATH": f"{self.runs.parent}{os.pathsep}{os.environ['PATH']}"}
        done = subprocess.run([sys.executable, ROOT / "factory/claude_agent.py"], input="Question", capture_output=True, text=True, env=env)
        self.assertEqual(0, done.returncode, done.stderr)
        reply = json.loads(done.stdout)
        self.assertEqual("Question", reply["text"])
        return reply["argv"][reply["argv"].index("--model") + 1]

    def test_each_stage_can_have_its_own_model(self):
        models = {"FACTORY_MODEL": "large", "FACTORY_MODEL_SOLVE": "medium", "FACTORY_MODEL_FIX": "small"}
        self.assertEqual("large", self.ask("sorting-write-0123456789", **models))
        self.assertEqual("small", self.ask("sorting-write-0123456789-1", **models))
        self.assertEqual("large", self.ask("plan-0123456789-1", **models))
        self.assertEqual("medium", self.ask("sorting-solve-0123456789", **models))
        rows = [json.loads(line) for line in (self.runs / "one/usage.jsonl").read_text().splitlines()]
        self.assertEqual(["write", "write", "plan", "solve"], [r["stage"] for r in rows])
        self.assertEqual({(3, 7, 4, 0.5, False)}, {(r["input"], r["output"], r["thinking"], r["cost"], r["error"]) for r in rows})
        self.assertEqual({"five_hour": {"utilization": 0.4, "resetsAt": 9}}, json.loads((self.runs / "limits.json").read_text()))

    def test_the_name_of_a_module_does_not_hide_the_stage(self):
        for request, stage in (("join-tables-write-0123456789", "write"), ("sorting-mend-2-0123456789-3", "mend"), ("sorting-clear-solve-0123456789", "solve"),
                               ("plan-review-0123456789", "plan"), ("glossary-0123456789", "glossary"), ("settle-2-dirty-read-0123456789", "settle"), ("final-review-1-0123456789", "final"),
                               ("ending-0123456789", "ending"), ("ending-review-1-0123456789", "ending"), ("ending-behaviour-write-0123456789", "write"),
                               ("steps-1-0123456789", "steps"), ("steps-review-2-0123456789", "steps"), ("screens-3-0123456789-2", "screens"),
                               ("try-3-last-amend-2-0123456789", "try"), ("walk-3-0123456789", "walk"), ("amend-3-last-1-0123456789", "amend"),
                               ("prune-first-lesson-0123456789", "prune"), ("proofread-1-first-lesson-0123456789", "proofread"),
                               ("refute-1-first-lesson-0123456789", "refute"), ("part-007-0123456789", "part"), ("part-029-check-0123456789", "check")):
            self.assertEqual("own", self.ask(request, FACTORY_MODEL="other", **{f"FACTORY_MODEL_{stage.upper()}": "own"}), request)

    def test_all_runs_share_one_pace(self):
        def spend(run, cost, minutes):
            (self.runs / run).mkdir(exist_ok=True)
            with (self.runs / run / "usage.jsonl").open("a") as file:
                file.write(json.dumps({"at": time.time() - minutes * 60, "cost": cost}) + "\n")

        spend("one", 6, 5)
        spend("two", 6, 10)
        spend("two", 90, 30)  # too long ago
        self.assertFalse(agent.ahead(self.runs))  # no limit without the file
        for pace, waits in (("30", True), ("40", False), ("fast", False)):
            (self.runs / "pace").write_text(pace)
            self.assertEqual(waits, agent.ahead(self.runs), pace)
        # After a quiet time a pace of 0 once let every waiting call through.
        (self.runs / "pace").write_text("0")
        for run in ("one", "two"):
            (self.runs / run / "usage.jsonl").unlink()
        self.assertTrue(agent.ahead(self.runs))

    def test_the_runs_spread_the_usage_limit_of_the_account(self):
        def waits(hours, five_hours, seven_days=0.0):
            report = {"five_hour": {"utilization": five_hours, "resetsAt": time.time() + hours * 3600},
                      "seven_day": {"utilization": seven_days, "resetsAt": time.time() + 86400}}
            (self.runs / "limits.json").write_text(json.dumps(report))
            return agent.ahead(self.runs)

        (self.runs / "pace").write_text("limits\n")
        self.assertFalse(agent.ahead(self.runs))  # the first request brings the first report
        self.assertEqual([False, True], [waits(5, 0.05), waits(5, 0.2)])
        self.assertEqual([False, True], [waits(2.5, 0.5), waits(2.5, 0.6)])
        self.assertEqual([False, True], [waits(0.1, 0.9), waits(0.1, 0.96)])
        self.assertFalse(waits(-0.1, 1.0))  # a new window has begun
        self.assertTrue(waits(-0.1, 1.0, 0.95))


if __name__ == "__main__":
    unittest.main()
