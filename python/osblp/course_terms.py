"""Find review candidates in authored prose, not pedagogically necessary edges.

Concept labels and aliases are author-declared. The caller supplies concepts
already available in the particular text block (direct teaching or previously
learned prerequisites). Unknown language, code, procedures, and mathematical
notation still require separate review. No prompts, graph edits or files are
written by this module; the CLI emits a JSON report to stdout.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import sys
from typing import Iterable, Mapping, TypedDict

from . import language


_ID = re.compile(r"[a-z0-9][a-z0-9_-]*\Z")
_NATURAL_ALIAS = re.compile(r"[^\W\d_]+(?:\s+[^\W\d_]+)*\Z")


class Concept(TypedDict, total=False):
    id: str
    label: str
    aliases: list[str]


def _registry(concepts: Iterable[Concept]) -> dict[str, set[str]]:
    registry: dict[str, set[str]] = defaultdict(set)
    seen: set[str] = set()
    for concept in concepts:
        if not isinstance(concept, Mapping):
            raise ValueError("Each concept needs an id, a label, and optional aliases.")
        key = concept.get("id")
        label = concept.get("label")
        aliases = concept.get("aliases", [])
        if not isinstance(key, str) or not _ID.fullmatch(key) or key in seen:
            raise ValueError(f"Invalid or duplicate concept id: {key!r}")
        if (not isinstance(label, str) or not label.strip() or
                not isinstance(aliases, list) or
                any(not isinstance(alias, str) or not alias.strip() for alias in aliases)):
            raise ValueError(f"{key}: expected a label and a list of non-empty aliases.")
        seen.add(key)
        for alias in (label, *aliases):
            registry[" ".join(alias.split())].add(key)
    return dict(registry)


def _case_sensitive(alias: str) -> bool:
    # Preserve names such as AT, RAM and R rather than matching at, ram and r.
    return alias.isupper() and len(alias) <= 5


def _exact_index(register):
    """The patterns by their first word, so that a text is only compared with aliases that can start there."""
    index = defaultdict(list)
    for alias, concepts in sorted(register.items()):
        literal = r"\s+".join(re.escape(word) for word in alias.split())
        pattern = re.compile(literal + r"(?!\w)", 0 if _case_sensitive(alias) else re.IGNORECASE)
        index[language.START.match(alias)[0].casefold()].append((alias, pattern, concepts))
    return dict(index)


def _exact(text: str, index):
    matches, ends = defaultdict(set), {}
    for start in language.START.finditer(text):
        for alias, pattern, concepts in index.get(start[0].casefold(), ()):
            if start.start() >= ends.get(alias, 0) and (found := pattern.match(text, start.start())):
                ends[alias] = found.end()
                matches[found.span()].update(concepts)
    return matches


def _tokens(doc):
    return [token for token in doc if not token.is_space]


def _lemmas(tokens):
    return tuple(token.lemma_.casefold() for token in tokens)


def _lemma_index(register, nlp):
    aliases = [alias for alias in sorted(register)
               if not _case_sensitive(alias) and _NATURAL_ALIAS.fullmatch(alias)]
    index = defaultdict(set)
    for alias, parsed in zip(aliases, language.parse_texts(nlp, aliases)):
        pattern = _lemmas(_tokens(parsed))
        if pattern and all(pattern):
            index[pattern].update(register[alias])

    widths = sorted({len(pattern) for pattern in index}, reverse=True)
    return index, widths


def _inflected(text, patterns, nlp):
    index, widths = patterns
    matches = defaultdict(set)
    for parsed in language.parse_texts(nlp, [text]):
        tokens = _tokens(parsed)
        for start in range(len(tokens)):
            for width in widths:
                segment = tokens[start:start + width]
                if len(segment) != width:
                    continue
                concepts = index.get(_lemmas(segment))
                if concepts:
                    a, b = segment[0], segment[-1]
                    matches[(a.idx, b.idx + len(b.text))].update(concepts)
    return matches


def report_terms(
    text: str, concepts: Iterable[Concept], *, known_ids: Iterable[str] = (), nlp=None
) -> dict:
    """Return stable candidates with character offsets in the original prose.

    A unique known concept is omitted. An unresolved alias with multiple
    meanings remains ambiguous, even if the caller knows one of its meanings.
    An exact alias has priority over approximate lemma evidence at that span.
    Prefer a longer registered phrase to a contained shorter alias.
    """
    return term_reporter(concepts, nlp=nlp)(text, known_ids)


def term_reporter(concepts, *, nlp=None):
    """Compile the glossary once per audit, including any local NLP analysis."""
    if isinstance(concepts, (Mapping, str)):
        raise ValueError("Provide an array of concept records, not a string or mapping.")
    register = _registry(concepts)
    universe = set().union(*register.values())
    exact = _exact_index(register)
    patterns = _lemma_index(register, nlp) if nlp is not None else None

    def report(text, known_ids=()):
        return _report(text, known_ids, exact, universe, patterns, nlp)

    return report


def _report(text, known_ids, index, universe, patterns, nlp):
    if not isinstance(text, str):
        raise TypeError("Expected draft prose as a string.")
    if isinstance(known_ids, str):
        raise ValueError("Pass known ids as an iterable, not a string.")
    known = set(known_ids)
    unknown = known - universe
    if unknown:
        raise ValueError(f"Unknown known-concept ids: {sorted(map(repr, unknown))}")

    exact = _exact(text, index)
    matches = {(a, b): (ids, "exact") for (a, b), ids in exact.items()}
    if nlp is not None:
        for span, ids in _inflected(text, patterns, nlp).items():
            matches.setdefault(span, (ids, "lemma"))

    rows = []
    end_of_prior_match = -1
    for (start, end), (ids, method) in sorted(
        matches.items(), key=lambda entry: (entry[0][0], -entry[0][1])
    ):
        if end <= end_of_prior_match:
            continue
        end_of_prior_match = max(end, end_of_prior_match)
        if len(ids) == 1 and ids <= known:
            continue
        rows.append({
            "start": start, "end": end, "term": text[start:end], "concept_ids": sorted(ids),
            "kind": "ambiguous-alias" if len(ids) > 1 else "uncovered-concept-candidate",
            "match": method,
        })
    return {"schema_version": 1, "mode": "exact+lemma" if nlp is not None else "exact",
            "candidates": rows}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", type=Path, required=True, help="Local UTF-8 prose file.")
    parser.add_argument("--concepts", type=Path, required=True, help="JSON array with id, label and optional aliases.")
    parser.add_argument("--known", action="append", default=[], metavar="ID", help="Repeat for each available concept.")
    parser.add_argument("--spacy", choices=("en", "de"), help="Use an already-installed pinned local model.")
    args = parser.parse_args(argv)
    try:
        concepts = json.loads(args.concepts.read_text(encoding="utf-8"))
        if not isinstance(concepts, list):
            raise ValueError("Expected an array of concept records.")
        nlp = language.load_nlp(args.spacy) if args.spacy else None
        report = report_terms(args.draft.read_text(encoding="utf-8"), concepts, known_ids=args.known, nlp=nlp)
    except (OSError, ImportError, ValueError, TypeError) as error:
        parser.error(str(error))
    json.dump(report, sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
