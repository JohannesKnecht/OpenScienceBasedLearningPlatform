# Learning tools for Python

Install with python -m pip install . from this directory. Run python -m unittest discover here. Card rendering requires Pandoc. For optional local English and German NLP, install requirements-nlp.txt with Python 3.12. The included tests use synthetic inputs and a model stub.

- osblp.graph validates ordered blocks, direct dependencies, cycles, transitive coverage and local introductions. check_notation maps configured TeX commands to required nodes within a key prefix. Unknown commands and implicit concepts need separate review.
- osblp.cards exports UUID-backed Markdown notes to Anki TSV. Pass an ordered path-to-block mapping, glossary and renderer to enforce definition and theorem prompts.
- osblp.language and osblp.vocabulary handle bilingual spaCy parsing, lemmatized aliases and frequency filtering. The optional wordfreq data is distributed by its authors under CC BY-SA 4.0 (https://github.com/rspeer/wordfreq).
- osblp.audit.analyze(doc, model, backend=reader) checks occurrences against prior knowledge and scoped decisions. The reader supplies vocabulary, patterns, matches, blocks, LINK, case_sensitive_alias and offset-preserving visible text. See test_core.py for a minimal adapter. Keep course data and storage in the application.

A sequence is a teaching order. It provides no evidence of mastery.

For offline use, check out a reviewed commit and run python python/vendor.py DESTINATION cards or replace cards with audit. This copies only the selected modules and records their commit and SHA-256 hashes. Review the diff before upgrading. Keep dependencies in the consuming environment.

## Declarative content checks

`osblp.content` checks public, application-neutral lesson and flashcard records. It
runs without Pandoc, spaCy, network access, account data or a database.

```sh
# Install the core once (from the repository root):
python -m pip install ./python
# Combine course arrays to check prerequisites spanning multiple courses.
python -m osblp.content course lessons-1.json lessons-2.json
python -m osblp.content flashcards flashcards.json --course lessons-1.json --course lessons-2.json
python -m unittest discover -s python
```

- A lesson declares `id`, `title`, `objective`, `prerequisites` (IDs),
  `source` (`label` plus HTTPS `url`), `definitions` (term/meaning, possibly empty),
  `introduction`, `explanation` (paragraphs), and `example` (prompt and at least
  two reasoning steps). Its initial `practice` contains at least three
  questions, and `review` and `diagnostic` each contain an independent question.
  Questions declare `prompt`, `choices` (correct answer first), and
  `explanation`. Questions can also declare stable `id` values: use
  `--require-question-ids` if learner records are linked to these IDs, and
  retain IDs when editing compatible questions. Do not treat raw option order
  as display order.
- A flashcard bank is `{"schemaVersion":"1.0","cards":[...]}` or an array of card
  records. A card declares `id`, `kind` (definition, theorem or translation),
  `front`, `back`, `source`, and `prerequisites` (card IDs and optionally externally
  supplied lesson/skill IDs). A translation may specify both
  `sourceLanguage` and `targetLanguage` (distinct language tags).
  Existing Markdown-to-Anki exports retain their separate format and behavior.
- For direct integration, call `validate_course(rows)` or
  `validate_flashcards(bank, prerequisite_ids=lesson_ids)`. These return
  `None` on success and raise `ValidationError` on failure; each item of
  `error.issues` exposes a machine-readable `code`, `location` and `message`.
- For graph consumers, use `prerequisite_closure(graph)` for topologically
  ordered ancestor sets and `redundant_prerequisites(graph)` to identify
  explicit edges already implied by other prerequisites. Edges point from
  each record to its direct prerequisites; neither function mutates input.

These are mechanical gates. A passing bank says nothing about whether a URL
accurately supports the content, whether distractors are independently plausible,
whether a new term really was explained before use, or whether any learner
mastered a skill. Review teaching and evidence separately.

The JSON card export accepts the shared card schema (translation, definition,
theorem):

    python -m osblp.cards content/flashcards.json --namespace YOUR_DECK_UUID > cards.tsv

Run it from the repository root with the Python package installed. Reuse the
same deck UUID for stable note IDs in this new exported deck. Existing
UUID-backed Markdown notes should keep using their ordered exporter.

## Compile an external workspace

Use `python -m osblp.curriculum content/workspace.json --out curriculum.json`.
See [the school-owned course](../examples/school) for the manifest and
[the downstream interface](../docs/platform-core.md) for installing and mounting
the workspace. Bank paths are relative to the manifest and cannot refer outside
its directory. Add `--check` to validate and verify the output in CI.
