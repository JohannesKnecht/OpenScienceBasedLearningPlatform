"""Audit concept availability at the point of use, across all learner-facing banks."""
import argparse
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
import re

from .audit import digest, mask, task_verb
from .curriculum import compile_file
from .graph import prerequisite_closure
from .language import START, load_nlp, parse_texts
from .vocabulary import is_common_noun


@dataclass(frozen=True)
class Block:
    owner: str
    node: str
    field: str
    text: str
    teaches: bool = False


def prose(value):
    """Flatten text without turning structural IDs or navigation labels into concepts."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from prose(item)
    elif isinstance(value, dict):
        for name, child in value.items():
            if name not in ("id", "skillId", "targets", "type", "title", "source", "metadata"):
                yield from prose(child)


def path_blocks(doc):
    graph, blocks = {}, []
    course_for = {row["id"]: row["courseId"] for row in doc["modules"]}
    owners, paths, skill_node = {}, defaultdict(list), {}
    for lesson in doc["lessons"]:
        key = lesson["id"]
        owners[key] = course_for[lesson["moduleId"]]
        paths[owners[key]].append(key)
        for skill in lesson["skillIds"]:
            skill_node[skill] = key

    def add(key, field, content, teaches=False):
        for index, text in enumerate(prose(content), 1):
            # A JSON string can silently turn a TeX command into a control
            # character and still render a plausible but different equation.
            if "$" in text and re.search(r"[\x00-\x09\x0b-\x1f]", text):
                raise ValueError(f"{key} {field}.{index}: invalid control character in mathematical text")
            if "$$" in text:
                # A stray inline delimiter inside a display can turn a whole
                # paragraph into literal math. Allow escaped dollars and code.
                clean = re.sub(r"`[^`]*`|\\\$", "", text)
                spans = clean.split("$$")
                if len(spans) % 2 == 0 or any(not part.strip() or "$" in part for part in spans[1::2]):
                    raise ValueError(f"{key} {field}.{index}: check display math delimiters")
            blocks.append(Block(owners[key], key, f"{field}.{index}", text, teaches))

    for lesson in doc["lessons"]:
        key = lesson["id"]
        graph[key] = list(dict.fromkeys(skill_node[p] for p in lesson["prerequisiteSkillIds"]))
        for i, definition in enumerate(lesson["definitions"], 1):
            add(key, f"definition.{i}", definition["term"] + " — " + definition["meaning"], True)
            add(key, f"recall.{i}", [definition.get("question"), definition.get("answer"), definition.get("wrong")])
        add(key, "steps", list(lesson.get("teaches", {}).values()), True)
        add(key, "explanation", [section["body"] for section in lesson["sections"]], True)
        add(key, "example", lesson["workedExamples"])
    for bank in doc["assessments"]:
        for item in [*bank["items"], bank.get("application")]:
            if item:
                add(skill_node[item["skillId"]], bank["id"] + "/" + item["id"], item)
    if doc.get("warmup"):
        add(skill_node[doc["warmup"]["skillId"]], "warmup", doc["warmup"])
    for course in doc["courses"]:
        key = "foundation:" + course["id"]
        owners[key] = course["id"]
        graph[key] = paths[course["id"]]
        add(key, "challenge", course.get("challenges"))
    for card in doc.get("flashcards", []):
        key = "card:" + card["id"]
        graph[key] = [skill_node.get(x, "card:" + x) for x in card["prerequisites"]]
        owners[key] = next((owners[p] for p in graph[key] if p in owners), "shared")
        add(key, "flashcard", [card["front"], card["back"], card.get("wrong")])
    for course in doc.get("degreeModules", []):
        base = course["id"]
        parents = ["foundation:" + x if x in paths else x for x in course["requires"]]
        for item in [*course.get("units", []), course]:
            key = base if item is course else base + ":" + item["id"]
            graph[key], owners[key] = parents, base
            parents = [key]
            add(key, "steps", list(item.get("teaches", {}).values()), True)
            add(key, "primer", item.get("tutorial", {}).get("primer"), True)
            add(key, "lesson", item["lesson"], True)
            if guide := item.get("tutorial"):
                add(key, "insight", guide["insight"], True)
                add(key, "worked", [guide["prompt"], guide["steps"], guide["check"]])
            add(key, "card", item["cards"])
            add(key, "task", item["task"])
            add(key, "answer", item.get("answers"))
            add(key, "solution", item["solution"])
            add(key, "review", item.get("review"))
            add(key, "challenge", item.get("challenges"))
    return graph, blocks


def normalize(s):
    return " ".join(s.casefold().split())


def phrase(alias):
    literal = r"\s+".join(map(re.escape, alias.split()))
    return literal if alias.isupper() else f"(?i:{literal})"


@lru_cache(200_000)
def exact(alias):
    """A term as a whole word. The library declares far more terms than the cache of the module re holds."""
    return re.compile(r"(?<!\w)" + phrase(alias) + r"(?!\w)")


class Phrases:
    """Find the terms of a course, the longest first. Only terms that start with the word at a place are tested there,
    because one long list of alternatives tests every term at every letter of the course."""
    def __init__(self, names):
        rows = defaultdict(list)
        for name in sorted(names, key=len, reverse=True):
            rows[START.match(name.strip())[0].casefold()].append(phrase(name))
        self.rows = {word: re.compile("(?:" + "|".join(forms) + r")(?!\w)") for word, forms in rows.items()}

    def finditer(self, text):
        end = 0
        for start in START.finditer(text):
            row = self.rows.get(start[0].casefold())
            if row and start.start() >= end and (match := row.match(text, start.start())):
                end = match.end()
                yield match


# The whole library has more than 100 000 passages. A smaller store would forget each one before its next use.
@lru_cache(1_000_000)
def token_line(text):
    return mask(text, lambda value: value)


def occurrence(block, start, end, term, kind, sources):
    # Suggested teaching passages for undeclared nouns can come from unrelated
    # courses. Their changing order must not invalidate an identical occurrence.
    contract = sources if kind in {"outside prerequisite path", "used before introduction"} else []
    return {
        "id": digest([block.node, block.field, block.text, start, end, term, kind, contract]),
        "node": block.node, "course": block.owner, "field": block.field, "term": term,
        "start": start, "end": end, "reason": kind, "introducedBy": sources,
        "context": block.text[max(0, start - 45):end + 60],
    }


def stored_records(manifest):
    path = Path(manifest).parent / "term-records.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def settled(records, blocks, by_node, by_name, paths):
    """The first explanations that the checked term records hold, and the words that a row settles in its own lesson.

    Such a row gives a note on another meaning or points to a sentence that the learner has read in an earlier lesson."""
    taught, noted = [], set()
    for node, row in (records or {}).items():
        course = blocks[by_node[node][0]].owner if by_node.get(node) else None
        for term in row["terms"]:
            labels = {by_name[course][n] for a in [term["term"], *term.get("aliases", [])]
                      if (n := normalize(a)) in by_name.get(course, ())}
            if "note" in term or term.get("from") in paths.get(node, ()):
                noted |= {(node, label) for label in labels}
            elif "quote" in term and "from" not in term:
                places = [(i, blocks[i].text.index(term["quote"])) for i in by_node[node]
                          if blocks[i].teaches and term["quote"] in blocks[i].text]
                taught += [((course, label), (node, *place)) for label in labels for place in places[:1]]
    return taught, noted


def audit_paths(doc, policy, *, records=None, nlp=None, require_coverage=False, parse_cache=None, only=None):
    """Check declared definitions exactly. Discovery never asserts that prose teaches a skill.

    A term record can hold an earlier explanation or a note that a lesson uses the word in another sense.
    `only` holds the courses to look at. One course takes a tenth of the time.
    """
    graph, blocks = path_blocks(doc)
    paths = {key: set(value) for key, value in prerequisite_closure(graph).items()}
    # A strict reader has met every word of a lesson in small steps. Such a lesson only gives evidence for later ones.
    divided = {row["id"] for row in doc["lessons"] if "steps" in row} | {
        f"{course['id']}:{unit['id']}" for course in doc.get("degreeModules", []) for unit in course.get("units", []) if "steps" in unit}
    by_node = defaultdict(list)
    for i, block in enumerate(blocks):
        by_node[block.node].append(i)
    aliases = defaultdict(dict)
    sources = defaultdict(list)
    owners = {b.owner for b in blocks}
    if not isinstance(policy, dict) or set(policy) != {"concepts"}:
        raise ValueError("Invalid terminology policy")
    required = policy["concepts"]
    introduced = set()
    seen = set()
    for spec in required:
        if set(spec) - {"term", "evidence", "introducedBy", "aliases", "courses"}:
            raise ValueError(f"Unknown concept key in {spec}")
        label, node, quote = spec["term"], spec["introducedBy"], spec["evidence"]
        if not quote.strip() or not label.strip() or len(quote.split()) < 3:
            raise ValueError(f"{node}: provide a teaching passage for {label}")
        matches = [(i, blocks[i].text.index(quote)) for i in by_node.get(node, [])
                   if blocks[i].teaches and quote in blocks[i].text]
        if not matches:
            raise ValueError(f"{node}: missing introduction of {label}: {quote}")
        # A primer and its rule may say the same sentence. The learner meets the first one.
        owner = blocks[matches[0][0]].owner
        scope = spec.get("courses", [owner])
        introduced.add(owner)
        if only and isinstance(scope, list) and not only & set(scope):
            continue
        if (node, normalize(label)) in seen:
            raise ValueError(f"{node}: repeated concept {label}")
        seen.add((node, normalize(label)))
        if not isinstance(scope, list) or owner not in scope or not set(scope) <= owners:
            raise ValueError(f"{node}: invalid course scope for {label}")
        if not isinstance(spec.get("aliases", []), list):
            raise ValueError(f"{node}: expected alias list for {label}")
        index, offset = matches[0]
        # The sentence of a small lesson belongs to one word, so it can also write this word as code or in a formula.
        passage = blocks[index].text if blocks[index].field.startswith("steps.") else token_line(blocks[index].text)
        if not any(offset <= match.start() and match.end() <= offset + len(quote)
                   for alias in [label, *spec.get("aliases", [])]
                   for match in exact(alias).finditer(passage)):
            raise ValueError(f"{node}: teaching evidence must name {label} or one of its aliases")
        for course in sorted(only & set(scope)) if only else scope:
            for alias in [label, *spec.get("aliases", [])]:
                if not alias.strip() or aliases[course].get(alias, label) != label:
                    raise ValueError(f"{course}: invalid or ambiguous alias {alias}")
                aliases[course][alias] = label
            sources[course, label].append((node, *matches[0]))

    if require_coverage:
        # Small lessons carry their explanations themselves, and a course on known words may have none.
        small = {block.owner for block in blocks if block.node in divided}
        missing = {c["id"] for c in [*doc["courses"], *doc.get("degreeModules", [])]} - introduced - small
        if missing:
            raise ValueError(f"Missing teaching evidence for courses: {sorted(missing)}")
    patterns = {owner: Phrases(names) for owner, names in aliases.items()}
    matches, gaps, passed, other = defaultdict(set), [], 0, 0
    by_name = {c: {normalize(a): label for a, label in names.items()} for c, names in aliases.items()}
    for course, names in aliases.items():
        if clash := sorted({f"{a} ({label} and {by_name[course][normalize(a)]})" for a, label in names.items()
                            if by_name[course][normalize(a)] != label}):
            raise ValueError(f"{course}: one word stands for two terms: {'; '.join(clash)}")
    taught, noted = settled(records, blocks, by_node, by_name, paths)
    for key, place in taught:
        sources[key].append(place)
    texts = [token_line(block.text) if nlp or block.owner in patterns else "" for block in blocks]
    for i, block in enumerate(blocks):
        if block.owner not in patterns or block.node in divided:
            continue
        for match in patterns[block.owner].finditer(texts[i]):
            label = by_name[block.owner][normalize(match[0])]
            entries = sources[block.owner, label]
            matches[i].add(match.span())
            if any(src in paths[block.node] or (src == block.node and (idx, pos) <= (i, match.start()))
                   for src, idx, pos in entries):
                passed += 1
                continue
            if (block.node, label) in noted:
                other += 1
                continue
            origins = sorted({entry[0] for entry in entries})
            reason = "outside prerequisite path"
            if block.node in origins or any(block.node in paths[node] for node in origins):
                reason = "used before introduction"
            gaps.append(occurrence(block, *match.span(), label, reason, origins))
    suggestions = list(discover(blocks, texts, paths, matches, nlp, parse_cache)) if nlp else []
    return {"nodes": len(graph), "fields": len(blocks), "introductions": len(required),
            "verifiedUses": passed, "otherMeanings": other, "errors": gaps,
            "discovery": "spaCy" if nlp else "off", "candidates": suggestions}


def noun_spans(nlp, texts):
    """Extract candidates only. The same text can play different roles in two lessons."""
    for text, parsed in zip(texts, parse_texts(nlp, texts), strict=True):
        spans = []
        for t in parsed:
            if (t.pos_ not in {"NOUN", "PROPN"} or not t.is_alpha or len(t.text) < 2
                    or t.is_stop or task_verb(text, t) or is_common_noun(t, "en")):
                continue
            term = t.text if t.text.isupper() else t.lemma_.casefold()
            spans.append((t.idx, t.idx + len(t.text), term))
        yield spans


def discover(blocks, texts, paths, known, nlp, parse_cache=None):
    """Find unknown nouns at point of use, including those absent from the glossary."""
    mentions, teaching = [], defaultdict(set)
    if parse_cache is None:
        parsed = noun_spans(nlp, texts)
    else:
        from .parse_cache import cache_profile, cached_nouns
        parsed = cached_nouns(parse_cache, cache_profile(nlp), texts, lambda batch: noun_spans(nlp, batch))
    for i, spans in enumerate(parsed):
        for start, end, term in spans:
            if any(left <= start and end <= right for left, right in known[i]):
                continue
            block = blocks[i]
            if block.teaches:
                teaching[term].add((block.node, i, start))
            mentions.append((i, start, end, term))
    for i, start, end, term in mentions:
        block = blocks[i]
        origins = teaching[term]
        if any(node in paths[block.node] or (node == block.node and (idx, pos) < (i, start))
               for node, idx, pos in origins):
            continue
        if block.teaches:
            reason = "check first explanation"
        else:
            reason = "unexplained in preceding material"
        yield occurrence(block, start, end, term, reason, sorted({x[0] for x in origins})[:8])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--nlp", action="store_true")
    parser.add_argument("--parse-cache", type=Path, help="Local SQLite file for repeated spaCy scans")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--all-courses", action="store_true", help="Require a teaching anchor in every course")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    policy = json.loads((args.manifest.parent / manifest["terminology"]).read_text())
    data = audit_paths(compile_file(args.manifest, learner=True), policy, records=stored_records(args.manifest),
                       require_coverage=args.all_courses, parse_cache=args.parse_cache,
                       nlp=load_nlp("en") if args.nlp or args.parse_cache else None)
    if args.report:
        args.report.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(f"Checked {data['nodes']} nodes, {data['fields']} text blocks, "
          f"{data['introductions']} introductions, {data['verifiedUses']} verified uses, "
          f"{data['otherMeanings']} uses in another sense, "
          f"{len(data['errors'])} missing prerequisites, {len(data['candidates'])} nouns to consider.")
    for row in data["errors"][:25]:
        print(row["node"], row["field"], row["reason"], row["term"], row["context"])
    if data["errors"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
