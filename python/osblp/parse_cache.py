"""Reuse local noun extraction across drafts, never teaching evidence or review decisions."""
from contextlib import closing
from itertools import islice
import json
from pathlib import Path
import sqlite3

from .audit import digest
from .language import SPACY_VERSION
from .vocabulary import POLICY


def cache_profile(nlp):
    """Pin the language pipeline and the code deciding which tokens to return."""
    meta = nlp.meta
    versions = {k: meta[k] for k in ("lang", "name", "version")}
    source = Path(__file__).parent
    dependencies = ["parse_cache.py", "path_terms.py", "audit.py", "language.py", "vocabulary.py"]
    return digest([SPACY_VERSION, versions, list(nlp.pipe_names), POLICY,
                   [digest((source / file).read_text(encoding="utf-8")) for file in dependencies]])


def cached_nouns(path, profile, texts, extract):
    """Store spans for identical text only. Paths and evidence are recomputed by the caller."""
    with closing(sqlite3.connect(path, timeout=30)) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS nouns (
                   key TEXT PRIMARY KEY, spans TEXT NOT NULL, checksum TEXT NOT NULL)""")
        blocks = iter(texts)
        while chunk := list(islice(blocks, 256)):
            keys = [digest([profile, text]) for text in chunk]
            marks = ",".join("?" for _ in keys)
            entries = db.execute(f"SELECT key, spans, checksum FROM nouns WHERE key IN ({marks})", keys)
            found = {key: json.loads(spans) for key, spans, check in entries
                     if digest([key, spans]) == check}
            missing = {key: text for key, text in zip(keys, chunk) if key not in found}
            if missing:
                results = list(extract(list(missing.values())))
                writes = []
                for key, rows in zip(missing, results, strict=True):
                    found[key] = rows
                    encoded = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
                    writes.append((key, encoded, digest([key, encoded])))
                with db:
                    db.executemany("INSERT OR REPLACE INTO nouns VALUES (?,?,?)", writes)
            for key in keys:
                yield found[key]
