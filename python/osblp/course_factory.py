"""Generate, challenge, repair and compare a course against an independent scope."""
import argparse
from copy import deepcopy
import json
from pathlib import Path
import subprocess

from . import course_builder as builder
from .audit import digest
from .graph import prerequisite_closure
from .lesson_eval import Lesson, read, require, score, verify_role, write
from .programs import prompt_shape, validate_review


def contract(proposal, scope):
    """The author cannot quietly omit an outcome or redefine success."""
    required = builder.expand(scope)
    require(not any(s["missing"] for s in required), "Independently specify each scope decision")
    require(proposal["audience"] == scope["audience"] and proposal["course"] == scope["course"],
            "Mismatched course or audience")
    original = builder.expand(proposal)
    present = {s["id"] for s in original if not s["missing"]}
    plan = deepcopy(proposal)
    slots = {s["id"]: s for s in plan["skills"]}
    missing = []
    for item in scope["skills"]:
        key = item["id"]
        if key not in present:
            missing.append(key)
            plan["skills"].append(deepcopy(item))
        else:
            slots[key]["decision"] = item["decision"]
            names = slots[key]["needs"]
            names.extend(p for p in item["needs"] if p not in names)
    plan["goals"] = deepcopy(scope["goals"])
    # Extra instructional steps are welcome if they lead to a required decision.
    builder.expand(plan)
    return plan, missing


def check_exam(scope, exam):
    required = {s["id"] for s in scope["skills"]}
    require(isinstance(exam, dict) and set(exam) == required, "One independent task per scope skill required")
    shapes = set()
    for key, q in exam.items():
        validate_review(key, q)
        form = tuple(prompt_shape(q["task"]))
        require(form and form not in shapes, f"{key}: repeated independent task")
        shapes.add(form)


def passage(unit):
    tutorial = unit["tutorial"]
    return {**({"primer": tutorial["primer"]} if "primer" in tutorial else {}),
            "lesson": unit["lesson"], "insight": tutorial["insight"], "example": tutorial["prompt"],
            **{f"move.{i}": pair for i, pair in enumerate(tutorial["steps"], 1)},
            "check": tutorial["check"]}


def cases(draft, exam):
    graph = {s["id"]: s["needs"] for s in draft["plan"]["skills"]}
    ancestors = prerequisite_closure(graph)
    units = {u["id"]: u for u in draft["units"]}
    known = {tuple(prompt_shape(item["prompt"])) for item in draft["blind"]}
    known.update(tuple(prompt_shape(u["tutorial"]["prompt"])) for u in units.values())
    for name in ancestors:
        unit = units[name]
        # Never use a learner-supplied ID as a passage label. In particular a
        # prerequisite named "entry" must not shadow the actual entry contract.
        prior = {"prior/" + k: passage(units[k]) for k in ancestors if k in ancestors[name]}
        cards = {f"card.{i}": {"front": front, "back": back}
                 for i, (front, back, *_) in enumerate(unit["cards"], 1)}
        node = draft["plan"]["course"] + ":" + name
        tasks = [("practice", unit), ("review", draft["reviewProblems"][node])]
        if name in exam:
            require(tuple(prompt_shape(exam[name]["task"])) not in known, f"{name}: independent task exposed")
            tasks.append(("challenge", exam[name]))
        questions = {f"q{i}": {"phase": phase, "prompt": q["task"]}
                     for i, (phase, q) in enumerate(tasks, 1)}
        answers = {f"q{i}": {"acceptedAnswers": q["answers"], "explanation": q["solution"]}
                   for i, (_, q) in enumerate(tasks, 1)}
        yield name, Lesson(node, prior, passage(unit), cards, questions, list(draft["recall"][name]), answers)


def evaluate(scope, exam, draft, ask):
    """Grade the same external decisions on every round. A fluent wrong response is still wrong."""
    check_exam(scope, exam)
    results, failed, coverage = {}, {}, {}
    for key, case in cases(draft, exam):
        learner, critic = (builder.consult(ask, p, lambda reply, p=p: verify_role(p, reply))
                           for p in (case.packet("learner"), case.packet("critic")))
        row = score(case, learner, critic)
        row["attainment"]["challenge"] = (all(row["questions"]["q3"].values()) if key in exam else None)
        # Unlike a catalog scan, every declared target here is a learning
        # objective with a promised card. "Context" cannot quietly remove one.
        for term, status in row["coverage"].items():
            if status == "context":
                row["issues"].append({"type": "recall", "at": term,
                    "reason": "A declared definition needs direct recall or a scope review."})
        if row["issues"]:
            row["result"] = "revise"
        results[key] = row
        if row["issues"]:
            # Tell the writer which decision needs repair. Do not send the
            # independent test, a solver's guesses, private key or quotations.
            failed[key] = sorted({i["type"] for i in row["issues"]})
    graph = {s["id"]: s["needs"] for s in draft["plan"]["skills"]}
    previous = prerequisite_closure(graph)
    for goal in scope["goals"]:
        all_needed = set(goal["skills"])
        for key in goal["skills"]:
            all_needed.update(previous.get(key, ()))
        gaps = sorted(k for k in all_needed if k not in results or k in failed)
        coverage[goal["id"]] = {"demonstrated": not gaps, "inspect": gaps}
    return {"contract": digest([scope, exam]), "lessons": results, "coverage": coverage,
            "revise": failed, "readyForSubjectReview": not failed and all(g["demonstrated"] for g in coverage.values())}


def evidence(report):
    """A local loss matters even if the course average goes up."""
    items = set()
    for key, row in report["lessons"].items():
        for q, record in row["questions"].items():
            if record["agrees"] and record["supported"]:
                items.add((key, "question", q))
        for label in ("passes", "alsoSolvesReview", "challenge", "firstAttempt"):
            if row["attainment"][label]:
                items.add((key, "attainment", label))
        for term, status in row["coverage"].items():
            if status == "direct":
                items.add((key, "recall", term))
        for label in ("prerequisites", "load", "recall", "transfer", "validity"):
            if not any(issue["type"] == label for issue in row["issues"]):
                items.add((key, "check", label))
    for goal, row in report["coverage"].items():
        if row["demonstrated"]:
            items.add((goal, "outcome", "independent"))
    return items


def compare(before, after):
    require(before["contract"] == after["contract"], "Changed scope or exam. Restart the comparison.")
    left, right = evidence(before), evidence(after)
    return {"gained": sorted(right - left), "lost": sorted(left - right),
            "verdict": "regression" if left - right else "improved" if right - left else "unchanged"}


def optimize(proposal, scope, exam, ask, *, rounds=3, budget=150, checkpoint=None, prepare=None):
    """Bounded repair loop. Only keep a revision that preserves the previous evidence."""
    require(isinstance(rounds, int) and 1 <= rounds <= 10, "Use one to ten rounds")
    plan, gaps = contract(proposal, scope)
    check_exam(scope, exam)
    calls = 0
    history, previous, best = [], {}, None
    cache = {}
    retained = {}
    setbacks = []

    def request(packet):
        nonlocal calls
        key = digest(packet)
        if key not in cache:
            require(calls < budget, "Packet budget exhausted. Inspect before increasing it.")
            calls += 1
            cache[key] = ask(deepcopy(packet))
        return deepcopy(cache[key])

    for number in range(1, rounds + 1):
        repairs = previous.get("revise", {})
        written = {}

        def compose(packet):
            key = packet["response"]["id"]
            if packet["role"] == "writer" and key in repairs:
                old = next(u for u in best["units"] if u["id"] == key)
                packet["revisionRequest"] = {"round": number, "repair": repairs[key],
                    "previous": old, "previousReview": best["reviewProblems"][plan["course"] + ":" + key],
                    "instruction": "Preserve the target. Rebuild the explanation and practice where needed. "
                                   "If an earlier idea is missing, request it using moreNeeds."}
                lost = [s for s in setbacks if s["lesson"] == key or s["lesson"] not in repairs]
                if lost:
                    # Name the lost evidence only. The reserved question stays private.
                    packet["revisionRequest"]["lostInLastAttempt"] = lost
            stamp = packet["response"].get("revision")
            if key not in repairs and stamp in retained:
                return deepcopy(retained[stamp])
            reply = request(packet)
            if stamp and not reply.get("moreNeeds"):
                written[stamp] = deepcopy(reply)
            return reply

        candidate = builder.generate(plan, compose, limit=budget)
        if prepare:
            # All manual reviewers can work at once, each in a fresh context.
            prepare(candidate, exam)
        result = evaluate(scope, exam, candidate, request)
        delta = compare(previous, result) if previous else None
        keep = not delta or delta["verdict"] == "improved"
        history.append({"round": number, "draft": digest(candidate), "kept": keep,
                        "comparison": delta, "result": result})
        if checkpoint:
            checkpoint(number, candidate, history[-1])
        if keep:
            best, previous, plan = candidate, result, candidate["plan"]
            retained.update(written)
            setbacks = []
        else:
            setbacks = [{"lesson": name, "evidence": kind, "label": label} for name, kind, label in delta["lost"]]
        if previous["readyForSubjectReview"]:
            break
    return {"scopeGapsOnInput": gaps, "calls": calls, "rounds": history,
            "selected": digest(best), "readyForSubjectReview": previous["readyForSubjectReview"]}


def store(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        write(path, body)
    require(read(path) == json.loads(json.dumps(body)), f"Different file exists: {path}")


def review_queue(root, draft, exam, roles):
    """Issue a whole round in parallel. Each role gets its own answer-free packets."""
    for _, lesson in cases(draft, exam):
        for role in roles:
            packet = lesson.packet(role)
            store(root / role / digest(packet) / "request.json", packet)


def main(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("plan", type=Path)
    cli.add_argument("--scope", type=Path, required=True, help="Independent decisions prepared before authoring")
    cli.add_argument("--exam", type=Path, required=True, help="Private challenge bank, never given to the writer")
    cli.add_argument("--out", type=Path, required=True)
    cli.add_argument("--rounds", type=int, default=3)
    cli.add_argument("--budget", type=int, default=150)
    for role in ("writer", "learner", "critic"):
        cli.add_argument("--" + role, type=Path, help=f"Trusted executable for the {role} role")
    args = cli.parse_args(argv)
    try:
        scope, exam, proposal = read(args.scope), read(args.exam), read(args.plan)
        store(args.out / "contract.json", {"revision": digest([scope, exam, proposal])})

        def ask(packet):
            role = packet["role"] if packet["role"] in ("critic", "learner") else "writer"
            folder = args.out / role / digest(packet)
            store(folder / "request.json", packet)
            reply = folder / "response.json"
            if not reply.exists():
                executable = getattr(args, role)
                if executable is None:
                    print(f"Complete the response object for {folder / 'request.json'} in {reply} and rerun.")
                    raise SystemExit(2)
                store(reply, builder.adapter(executable, packet))
            return read(reply)

        def record(n, draft, result):
            path = args.out / f"round-{n}"
            store(path / "draft.json", draft)
            store(path / "evaluation.json", result)

        manual = [role for role in ("learner", "critic") if getattr(args, role) is None]

        def prepare(draft, exam):
            review_queue(args.out, draft, exam, manual)

        result = optimize(proposal, scope, exam, ask, rounds=args.rounds, budget=args.budget,
                          checkpoint=record, prepare=prepare if manual else None)
        store(args.out / f"report-{args.rounds}.json", result)
        print(json.dumps({k: v for k, v in result.items() if k != "rounds"}, indent=2))
        if not result["readyForSubjectReview"]:
            raise SystemExit(1)
    except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as exc:
        cli.error(str(exc))


if __name__ == "__main__":
    main()
