"""Answer one request of the course factory with the Claude CLI. Standard input holds the request.

The run has no tools and no project context, so it costs little more than the request itself.
Use it as `course_run run DIR --agent 'python factory/claude_agent.py'`. Every call adds a line to
usage.jsonl in the run folder. FACTORY_MODEL names the model, FACTORY_MODEL_<STAGE> one for a stage,
for example FACTORY_MODEL_TERMS. FACTORY_MODEL_FIX answers requests that correct an earlier reply, but not
those of a plan or a glossary. FACTORY_EFFORT works the same way. A usage limit only pauses the call.
A file named "pace" next to the run folders holds the dollars per hour that all these runs may spend together.
You can change it at any time.
"""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time

SYSTEM = "You are an experienced university teacher and a careful author. You answer with one JSON object and nothing else."
STAGE = re.compile(r"(plan|glossary|write|review|mend|last|read|clear|solve|repair|final|terms|settle|anchors|cards|join|words|part|check)(?=-|$)")
FIX = re.compile(r"-[0-9a-f]{10}-\d$")


def setting(name, stage, fix, default):
    names = [*([f"{name}_FIX"] if fix else []), f"{name}_{stage.upper()}", name]
    return next((os.environ[n] for n in names if os.environ.get(n)), default)


def ahead(runs, minutes=20):
    """Tell whether the runs in this folder spent more in the last minutes than their pace allows."""
    try:
        pace = float((runs / "pace").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    since = time.time() - minutes * 60
    files = [f for f in runs.glob("*/usage.jsonl") if f.stat().st_mtime > since]
    rows = [json.loads(line) for f in files for line in f.read_text(encoding="utf-8").splitlines()]
    return sum(r["cost"] for r in rows if r.get("at", 0) > since) > pace * minutes / 60


def main():
    request, text = os.environ.get("OSBLP_REQUEST", "request"), sys.stdin.read()
    prefix = re.match(r"(terms|settle|anchors|cards|join|plan|glossary|final)(?=-)", request)
    stage = prefix[1] if prefix else (STAGE.findall(request) or ["request"])[-1]
    fix = FIX.search(request) and stage not in {"plan", "glossary"}
    model, effort = setting("FACTORY_MODEL", stage, fix, "opus"), setting("FACTORY_EFFORT", stage, fix, "")
    command = ["claude", "-p", "--model", model, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
               "--system-prompt", SYSTEM, "--output-format", "json", "--no-session-persistence",
               *(["--effort", effort] if effort else [])]
    folder, start = os.environ.get("OSBLP_RUN"), time.time()
    while folder and ahead(Path(folder).resolve().parent):
        time.sleep(30)
    with tempfile.TemporaryDirectory() as empty:
        for _ in range(60):
            began = time.time()
            done = subprocess.run(command, input=text, capture_output=True, text=True, cwd=empty,
                                  env={**os.environ, "DISABLE_PROMPT_CACHING": "1"})  # one turn never reads its own cache
            try:
                reply = json.loads(done.stdout)
            except ValueError:
                reply = {"is_error": True, "result": done.stdout[-500:] + done.stderr[-500:]}
            if not (reply.get("is_error") and re.search(r"limit|overloaded|\b(429|529)\b", str(reply.get("result")), re.I)):
                break
            time.sleep(600 if "limit" in str(reply["result"]).lower() else 60)
    used = reply.get("usage", {})
    row = {"at": round(time.time()), "request": request, "stage": stage, "model": model, "effort": effort, "seconds": round(time.time() - began),
           "waited": round(began - start), "input": used.get("input_tokens", 0) + used.get("cache_creation_input_tokens", 0),
           "cached": used.get("cache_read_input_tokens", 0), "output": used.get("output_tokens", 0),
           "cost": round(reply.get("total_cost_usd", 0), 4), "error": bool(reply.get("is_error"))}
    if folder:
        with (Path(folder) / "usage.jsonl").open("a", encoding="utf-8") as file:
            file.write(json.dumps(row) + "\n")
    if reply.get("is_error"):
        sys.exit(str(reply.get("result"))[:500])
    print(reply["result"])


if __name__ == "__main__":
    main()
