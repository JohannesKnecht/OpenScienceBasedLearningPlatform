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
print(json.dumps({{"result": json.dumps({{"argv": sys.argv[1:], "text": sys.stdin.read()}}), "total_cost_usd": 0.5,
                  "usage": {{"input_tokens": 3, "output_tokens": 7}}}}))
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
        self.assertEqual({(3, 7, 0.5, False)}, {(r["input"], r["output"], r["cost"], r["error"]) for r in rows})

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


if __name__ == "__main__":
    unittest.main()
