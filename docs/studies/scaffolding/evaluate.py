"""Score lesson plans against a private reference list. Prints numbers only.

prepare PLAN... --reference LIST --out DIR --seed N   hide the methods behind letters for the judge
score DIR                                             combine the judge's answers with facts of the plans

A plan is a JSON array of lessons. The reference is a text file with one topic per line that starts
with its number. Keep it outside the repository. No topic name reaches the output or a planner.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import random
import statistics


def facts(plan):
    ids = [row["id"] for row in plan]
    seen, broken, depth = set(), 0, {}
    for row in plan:
        broken += sum(p not in seen for p in row["after"])
        depth[row["id"]] = 1 + max((depth.get(p, 0) for p in row["after"]), default=0)
        seen.add(row["id"])
    modules = Counter((row["unit"], row["module"]) for row in plan)
    return {"lessons": len(plan), "units": len({row["unit"] for row in plan}), "modules": len(modules),
            "perModule": statistics.median(modules.values()), "depth": max(depth.values()),
            "prerequisites": round(statistics.mean(len(row["after"]) for row in plan), 2),
            "brokenLinks": broken + len(ids) - len(set(ids))}


def prepare(args):
    args.out.mkdir(parents=True)
    names = [chr(80 + i) for i in range(len(args.plans))]
    random.Random(args.seed).shuffle(names)
    for name, path in zip(names, args.plans):
        plan = json.loads(path.read_text(encoding="utf-8"))
        lines = [f"{i}\t{r['unit']} / {r['module']}\t{r['title']}\t{r['task']}\tnew: {r['new']}" for i, r in enumerate(plan, 1)]
        (args.out / f"plan-{name}.tsv").write_text("\n".join(lines), encoding="utf-8")
    (args.out / "reference.tsv").write_text(args.reference.read_text(encoding="utf-8"), encoding="utf-8")
    (args.out / "key.json").write_text(json.dumps(dict(zip(names, map(str, args.plans)))), encoding="utf-8")


def score(args):
    topics = len((args.dir / "reference.tsv").read_text(encoding="utf-8").strip().splitlines())
    for name, path in sorted(json.loads((args.dir / "key.json").read_text()).items(), key=lambda x: x[1]):
        plan = json.loads(Path(path).read_text(encoding="utf-8"))
        judged = json.loads((args.dir / f"judged-{name}.json").read_text(encoding="utf-8"))
        cover = {int(k): v for k, v in judged["topics"].items()}
        if set(cover) != set(range(1, topics + 1)) or any(not 0 < i <= len(plan) for v in cover.values() for i in v["lessons"]):
            raise SystemExit(f"{name}: incomplete judgement")
        full = [k for k, v in cover.items() if v["level"] == "full"]
        part = [k for k, v in cover.items() if v["level"] == "part"]
        load = Counter(i for v in cover.values() for i in v["lessons"][:1])
        print(json.dumps({"plan": Path(path).stem, **facts(plan), "topics": topics,
            "covered": round(len(full) / topics, 3), "partly": round(len(part) / topics, 3),
            "topicsPerLesson": round(statistics.mean(load.values()), 2) if load else 0,
            "overloaded": round(len(judged["overloaded"]) / len(plan), 3),
            "repeated": round(len(judged["repeated"]) / len(plan), 3),
            "beyond": round(len(judged["beyond"]) / len(plan), 3),
            "gaps": len(judged["gaps"])}))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = cli.add_subparsers(required=True)
    a = sub.add_parser("prepare"); a.add_argument("plans", type=Path, nargs="+"); a.add_argument("--reference", type=Path, required=True)
    a.add_argument("--out", type=Path, required=True); a.add_argument("--seed", type=int, required=True); a.set_defaults(run=prepare)
    b = sub.add_parser("score"); b.add_argument("dir", type=Path); b.set_defaults(run=score)
    args = cli.parse_args(); args.run(args)
