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


def validate_prompt(kind, question, *, source_language=None, target_language=None):
    """Validate a recall prompt, not the truth or teaching quality of its answer."""
    q = question.strip()
    if kind == "translation":
        language_tag = re.compile(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*")
        if (not isinstance(source_language, str) or not isinstance(target_language, str)
                or not language_tag.fullmatch(source_language)
                or not language_tag.fullmatch(target_language)
                or source_language.casefold() == target_language.casefold()):
            raise ValueError("A translation needs two distinct language tags")
        if not q.startswith(("Translate ", "What is ")) or len(q.split()) < 2:
            raise ValueError("Use a direct translation prompt")
    elif kind in ("definition", "theorem"):
        # Put the hypothesis on the card. Otherwise a formula can depend on
        # a convention or theorem condition only visible in the lesson.
        interrogative = r"(?:(?:at|by|for|from|in|into|on|to|with)\s+)?(?:what|how|which|when|where|who|why)\s+"
        # A sentence before the question may set the scene.
        asked = re.split(r"(?<=[.!])\s+", q)[-1]
        direct = re.match(interrogative, asked, re.IGNORECASE)
        conditional = re.match(
            r"(?:for|in|if|when)\s+[^?\n]+,\s+(?:exactly\s+)?" + interrogative,
            asked, re.IGNORECASE)
        if not (direct or conditional) or q.count("?") != 1 or not q.endswith("?"):
            raise ValueError("Use a direct definition or theorem question")
    else:
        raise ValueError("Expected kind: translation, definition or theorem")
    if "![" in q or "..." in q or (kind != "translation" and re.search(
            r"\b(calculate|evaluate|solve|compute|derive|prove|fill in|shown below|from the diagram|would you)\b",
            q, re.IGNORECASE)):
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
                validate_prompt(meta.get("kind"), q, source_language=meta.get("source_language"),
                                target_language=meta.get("target_language"))
                tags.append("kind::" + meta["kind"])
                tags.append("path::" + order[path])
            back = render(a)
            if order:
                back += gloss(terms[path.relative_to(folder).with_suffix("").as_posix()])
            writer.writerow([uid, render(q), back, " ".join(tags)])
        except (ValueError, KeyError, TypeError, yaml.YAMLError, subprocess.CalledProcessError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    return out.getvalue(), len(seen)


def export_bank(bank, *, deck_namespace, prerequisite_ids=()):
    """Build portable Anki TSV for declarative OSBLP cards.

    This is a new-deck adapter. Do not use it to migrate UUID-backed existing
    decks; export() keeps those note identifiers and rendering unchanged.
    The namespace must be stable for repeated exports of the same card bank.
    """
    import html
    from uuid import uuid5
    from .content import validate_flashcards

    namespace = UUID(str(deck_namespace))
    validate_flashcards(bank, prerequisite_ids=prerequisite_ids)
    rows = bank["cards"] if isinstance(bank, dict) else bank
    out = io.StringIO()
    out.write("#separator:Tab\n#html:true\n#notetype:GitNote\n#tags column:4\n")
    out.write("#columns:UUID\tQuestion\tAnswer\tTags\n")
    writer = csv.writer(out, delimiter="\t", lineterminator="\n")

    def field(value):
        return "<br>".join(html.escape(line.replace("\t", " ")) for line in value.splitlines())

    for card in rows:
        direction = ""
        if card.get("sourceLanguage") and card.get("targetLanguage"):
            direction = f" lang::{card['sourceLanguage']}::{card['targetLanguage']}"
        writer.writerow([str(uuid5(namespace, card["id"])), field(card["front"]),
                         field(card["back"]), "kind::" + card["kind"] + direction])
    return out.getvalue(), len(rows)


if __name__ == "__main__":
    import argparse
    import json
    from pathlib import Path
    import sys

    parser = argparse.ArgumentParser(description="Export a public OSBLP card bank as UTF-8 Anki TSV")
    parser.add_argument("bank", type=Path)
    parser.add_argument("--namespace", required=True, help="Stable deck UUID; reuse it for subsequent exports")
    parser.add_argument("--prerequisite", action="append", default=[], help="Known external lesson ID (repeatable)")
    args = parser.parse_args()
    content, _ = export_bank(json.loads(args.bank.read_text(encoding="utf-8")),
                             deck_namespace=args.namespace, prerequisite_ids=args.prerequisite)
    sys.stdout.write(content)
