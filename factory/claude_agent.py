"""Answer one request of the course factory with the Claude CLI. Standard input holds the request.

The run has no tools and no project context, so it costs little more than the request itself.
Use it as `course_run run DIR --agent 'python factory/claude_agent.py'`. Every call adds a line to
usage.jsonl in the run folder. FACTORY_MODEL names the model, FACTORY_MODEL_<STAGE> one for a stage,
for example FACTORY_MODEL_TERMS. FACTORY_MODEL_FIX answers requests that correct an earlier reply, but not
those of a plan, a glossary or the steps of a course. FACTORY_EFFORT works the same way. A usage limit only pauses the call.
A file named "pace" next to the run folders holds the dollars per hour that all these runs may spend together.
You can change it at any time. With 0 all of them wait. With the word "limits" they follow the usage limits of
the account instead. The CLI reports these with every reply, and limits.json next to "pace" keeps the last report.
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
# A request for one module ends with its stage. A module can have a name such as join-tables, so this rule comes first.
MODULE = re.compile(r"^(?!plan-|glossary-|final-|(?:settle|proofread|refute|ending-review|ending-repair|steps-review|try|amend)-\d).+-(write|review|mend|last|read|clear|solve|repair|check)(?:-\d+)?-[0-9a-f]{10}(?:-\d)?$")
WHOLE = re.compile(r"(plan|glossary|final|ending|terms|settle|anchors|cards|prune|join|proofread|refute|words|part|steps|screens|try|walk|renew|amend)-")
FIX = re.compile(r"-[0-9a-f]{10}-\d$")
# Length of a usage limit in seconds, the share that may be gone at its start and the share that may be gone at its end.
# The short one is spread evenly, so that something is left for other work at any time.
LIMITS = {"five_hour": (5 * 3600, 0.1, 0.95), "seven_day": (7 * 86400, 0.9, 0.9)}


def setting(name, stage, fix, default):
    names = [*([f"{name}_FIX"] if fix else []), f"{name}_{stage.upper()}", name]
    return next((os.environ[n] for n in names if os.environ.get(n)), default)


def used_up(limits):
    """Tell whether a usage limit is gone faster than time passes. After its reset an old report counts no longer."""
    for name, (length, first, last) in LIMITS.items():
        left = limits.get(name, {}).get("resetsAt", 0) - time.time()
        if left > 0 and limits[name]["utilization"] > last - (last - first) * left / length:
            return True
    return False


def events(output):
    """The reply and the report on the usage limits from the lines that the CLI prints."""
    rows = []
    for line in output.splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            continue
    last = {r.get("type"): r for r in rows if isinstance(r, dict)}
    return last.get("result"), last.get("rate_limit_event", {}).get("rate_limit_info", {}).get("unifiedWindows")


def ahead(runs, minutes=20):
    """Tell whether the runs in this folder spent more in the last minutes than their pace allows."""
    try:
        pace = (runs / "pace").read_text(encoding="utf-8").strip()
        if pace == "limits":
            return used_up(json.loads((runs / "limits.json").read_text(encoding="utf-8")))
        pace = float(pace)
    except (OSError, ValueError):
        return False
    if pace <= 0:
        return True
    since = time.time() - minutes * 60
    files = [f for f in runs.glob("*/usage.jsonl") if f.stat().st_mtime > since]
    rows = [json.loads(line) for f in files for line in f.read_text(encoding="utf-8").splitlines()]
    return sum(r["cost"] for r in rows if r.get("at", 0) > since) > pace * minutes / 60


def main():
    request, text = os.environ.get("OSBLP_REQUEST", "request"), sys.stdin.read()
    found = MODULE.match(request) or WHOLE.match(request)
    stage = found[1] if found else "request"
    fix = FIX.search(request) and stage not in {"plan", "glossary", "steps"}
    model, effort = setting("FACTORY_MODEL", stage, fix, "opus"), setting("FACTORY_EFFORT", stage, fix, "")
    command = ["claude", "-p", "--model", model, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
               "--system-prompt", SYSTEM, "--output-format", "stream-json", "--verbose", "--no-session-persistence",
               *(["--effort", effort] if effort else [])]
    folder, start = os.environ.get("OSBLP_RUN"), time.time()
    while folder and ahead(Path(folder).resolve().parent):
        time.sleep(30)
    with tempfile.TemporaryDirectory() as empty:
        for _ in range(60):
            began = time.time()
            done = subprocess.run(command, input=text, capture_output=True, text=True, cwd=empty,
                                  env={**os.environ, "DISABLE_PROMPT_CACHING": "1"})  # one turn never reads its own cache
            reply, limits = events(done.stdout)
            reply = reply or {"is_error": True, "result": done.stdout[-500:] + done.stderr[-500:]}
            if folder and limits:
                report = Path(folder).resolve().parent / f"limits-{os.getpid()}.json"
                report.write_text(json.dumps(limits), encoding="utf-8")
                report.replace(report.with_name("limits.json"))
            if not (reply.get("is_error") and re.search(r"limit|overloaded|\b(429|529)\b", str(reply.get("result")), re.I)):
                break
            time.sleep(600 if "limit" in str(reply["result"]).lower() else 60)
    used = reply.get("usage", {})
    row = {"at": round(time.time()), "request": request, "stage": stage, "model": model, "effort": effort, "seconds": round(time.time() - began),
           "waited": round(began - start), "input": used.get("input_tokens", 0) + used.get("cache_creation_input_tokens", 0),
           "cached": used.get("cache_read_input_tokens", 0), "output": used.get("output_tokens", 0),
           "thinking": (used.get("output_tokens_details") or {}).get("thinking_tokens", 0),
           "cost": round(reply.get("total_cost_usd", 0), 4), "error": bool(reply.get("is_error"))}
    if folder:
        with (Path(folder) / "usage.jsonl").open("a", encoding="utf-8") as file:
            file.write(json.dumps(row) + "\n")
    if reply.get("is_error"):
        sys.exit(str(reply.get("result"))[:500])
    print(reply["result"])


if __name__ == "__main__":
    main()
