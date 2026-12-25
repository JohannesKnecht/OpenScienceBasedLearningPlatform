# Learning tools for Python

Use Python 3.12 and run these commands from the repository root. For a standalone installation use `python -m pip install ./python` in your own environment. For a checkout, use the [locked setup](../docs/README.md#run-locally).

## Compile and audit a workspace

```sh
python -m osblp.curriculum content/workspace.json --learner --out frontend/src/content/curriculum.json
python -m osblp.course_quality content/workspace.json --strict --markdown
python -m osblp.course_quality content/workspace.json --impact ee-divider
python -m unittest discover -s python
```

The first command compiles the courses for the browser. Add `--check` to compare an existing file without writing it. CI checks the public banks using exact glossary matching. The [quality guide](../docs/course-quality.md) covers the optional spaCy audit, blind packets and separate author keys. A fresh [school workspace](../examples/school/) can use just the compiler. See [the integration guide](../docs/platform-core.md) for installing and mounting it. Paths must stay inside the manifest directory.

To compare wording locally with a reference you may use, run `python -m osblp.course_overlap content --reference /outside/reference.txt --min-words 8`. Keep private files and reports outside the repository. This optional comparison [cannot establish originality](../docs/source-guide.md#optional-offline-wording-check).

## Additional tools

- osblp.graph validates ordered blocks, direct dependencies, cycles, transitive coverage and local introductions. check_notation maps configured TeX commands to required nodes within a key prefix. Unknown commands and implicit concepts need separate review.
- osblp.cards exports UUID-backed Markdown notes to Anki TSV. Pass an ordered path-to-block mapping, glossary and renderer to enforce definition and theorem prompts.
- osblp.language and osblp.vocabulary handle bilingual spaCy parsing, lemmatized aliases and frequency filtering. The optional wordfreq data is distributed by its authors under CC BY-SA 4.0 (https://github.com/rspeer/wordfreq).
- osblp.audit.analyze(doc, model, backend=reader) checks occurrences against prior knowledge and scoped decisions. The reader supplies vocabulary, patterns, matches, blocks, LINK, case_sensitive_alias and offset-preserving visible text. See test_core.py for a minimal adapter. Keep course data and storage in the application.

A sequence is a teaching order. It provides no evidence of mastery.

For offline use, check out a reviewed commit and run `python python/vendor.py DESTINATION cards` or replace `cards` with `audit`. This copies only the selected modules and records their commit and SHA-256 hashes. Review the diff before upgrading. Keep dependencies in the consuming environment.

## Declarative content checks

`osblp.content` checks public, application-neutral lesson and flashcard records. It
runs without Pandoc, spaCy, network access, account data or a database.

```sh
python -m osblp.content course examples/school/content/rain.json
python -m osblp.content flashcards examples/school/content/flashcards.json --course examples/school/content/rain.json
```

- A lesson declares `id`, `title`, `objective`, `prerequisites` (IDs),
  `source` (`label` plus HTTPS `url`), `definitions` (possibly empty),
  `introduction`, `explanation` (paragraphs), and `example` (prompt and at least
  two reasoning steps). Its initial `practice` contains at least three
  questions, and `review` and `diagnostic` each contain an independent question.
  Questions declare `prompt`, `choices` (correct answer first), and
  `explanation`. Questions can also declare stable `id` values. Use
  `--require-question-ids` if learner records are linked to these IDs, and
  retain IDs when editing compatible questions. Do not treat raw option order
  as display order.
- Definitions use `term` and `meaning`. Public lessons also require a unique `question` with one question mark and at most 24 words. Use an optional `answer` for a shorter card back. The public audit checks the displayed answer (`answer` or `meaning`) for a single fact in at most 18 words. Move examples into the lesson. External banks may omit both new fields. Supplying `answer` requires `question`.
- A flashcard bank is `{"schemaVersion":"1.0","cards":[...]}` or an array of card
  records. A card declares `id`, `kind` (definition, theorem or translation),
  `front`, `back`, `source`, and `prerequisites` (card IDs and optionally externally
  supplied lesson/skill IDs). A translation may specify both
  `sourceLanguage` and `targetLanguage` (distinct language tags).
  Existing Markdown-to-Anki exports retain their separate format and behavior.
- For direct integration, call `validate_course(rows)` or
  `validate_flashcards(bank, prerequisite_ids=lesson_ids)`. These return
  `None` on success and raise `ValidationError` on failure. Each item of
  `error.issues` exposes a machine-readable `code`, `location` and `message`.
- For graph consumers, use `prerequisite_closure(graph)` for topologically
  ordered ancestor sets and `redundant_prerequisites(graph)` to identify
  explicit edges already implied by other prerequisites. Edges point from
  each record to its direct prerequisites. Neither function mutates input.

These are mechanical gates. A passing bank says nothing about whether a URL
accurately supports the content, whether distractors are independently plausible,
whether a new term really was explained before use, or whether any learner
mastered a skill. Review teaching and evidence separately.

## Export to Anki

Export an authored JSON bank to a new deck. Pick a UUID for your deck and reuse it for stable note IDs. Supply each external skill ID with a separate `--prerequisite` argument.

```sh
python -m osblp.cards examples/school/content/flashcards.json \
  --namespace 291e6454-7bc5-4e49-8935-668e5a80b553 --prerequisite rain-gauge > cards.tsv
```

This command exports the given card bank. The browser builds its lesson definition cards separately. For existing UUID-backed Markdown notes, keep the ordered exporter and its original note IDs. Markdown rendering requires Pandoc.
