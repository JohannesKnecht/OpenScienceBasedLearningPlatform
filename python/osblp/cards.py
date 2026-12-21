"""One Markdown file per Anki note. Requires Pandoc and PyYAML."""
import csv
import io
import re
import subprocess
from uuid import UUID

import yaml



def render(source):
    result = subprocess.run(
        ["pandoc", "-f", "markdown-raw_html-raw_tex-implicit_figures", "-t", "html5",
         "--mathjax", "--wrap=none"], input=source, text=True,
        capture_output=True, check=True)
    return result.stdout.strip().replace("\n", " ").replace("\t", " ")


def validate_prompt(kind, question):
    if kind not in ("definition", "theorem"):
        raise ValueError("Expected kind: definition or theorem")
    q = question.strip()
    if not q.startswith(("What ", "How ", "Which ", "On which ")) or not q.endswith("?"):
        raise ValueError("Use a direct definition or theorem question")
    if "![" in q or "..." in q or re.search(
            r"\b(calculate|evaluate|solve|compute|derive|prove|fill in|shown below|from the diagram|would you)\b",
            q, re.IGNORECASE):
        raise ValueError("No exercises or image prompts")


def export(folder, *, order=None, terms=None, gloss=None):
    seen = {}
    out = io.StringIO()
    out.write("#separator:Tab\n#html:true\n#notetype:GitNote\n#tags column:4\n")
    out.write("#columns:UUID\tQuestion\tAnswer\tTags\n")
    writer = csv.writer(out, delimiter="\t", lineterminator="\n")
    if order and (terms is None or gloss is None):
        raise ValueError("Ordered export needs a glossary and renderer")
    if order:
        changed = {p.relative_to(folder).with_suffix("").as_posix() for p in order} ^ {
            k for k in terms if not k.startswith("nid:")}
        if changed:
            raise ValueError(f"Missing or obsolete glossary entries: {changed}")
    for path in order or sorted(folder.rglob("*.md")):
        try:
            head, body = path.read_text(encoding="utf-8").split("\n---\n", 1)
            if not head.startswith("---\n"):
                raise ValueError("Missing YAML header")
            meta = yaml.safe_load(head[4:])
            uid = meta["id"]
            parsed = UUID(str(uid))
            if parsed.version != 4 or str(parsed) != uid:
                raise ValueError("Expected lowercase UUIDv4")
            if uid in seen:
                raise ValueError(f"Duplicate UUID in {seen[uid]}")
            seen[uid] = path
            tags = meta.get("tags", [])
            if not isinstance(tags, list) or not all(
                isinstance(t, str) and re.fullmatch(r"[\w:-]+", t) for t in tags
            ):
                raise ValueError("Invalid tags")
            intro, q, a = re.split(r"^# (?:Question|Answer) *$", body, flags=re.M)
            if intro.strip() or not body.lstrip().startswith("# Question") or not re.search(
                r"^# Answer *$", body, re.M
            ) or not q.strip() or not a.strip():
                raise ValueError("Expected # Question and # Answer with content")
            if order:
                validate_prompt(meta.get("kind"), q)
                tags.append("kind::" + meta["kind"])
                tags.append("path::" + order[path])
            back = render(a)
            if order:
                back += gloss(terms[path.relative_to(folder).with_suffix("").as_posix()])
            writer.writerow([uid, render(q), back, " ".join(tags)])
        except (ValueError, KeyError, TypeError, yaml.YAMLError, subprocess.CalledProcessError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    return out.getvalue(), len(seen)
