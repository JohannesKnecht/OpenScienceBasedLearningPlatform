# Learning tools for Python

Install with python -m pip install . from this directory. Run python -m unittest discover here. Card rendering requires Pandoc. For optional local English and German NLP, install requirements-nlp.txt with Python 3.12. The included tests use synthetic inputs and a model stub.

- osblp.graph validates ordered blocks, direct dependencies, cycles, transitive coverage and local introductions. check_notation maps configured TeX commands to required nodes within a key prefix. Unknown commands and implicit concepts need separate review.
- osblp.cards exports UUID-backed Markdown notes to Anki TSV. Pass an ordered path-to-block mapping, glossary and renderer to enforce definition and theorem prompts.
- osblp.language and osblp.vocabulary handle bilingual spaCy parsing, lemmatized aliases and frequency filtering. The optional wordfreq data is distributed by its authors under CC BY-SA 4.0 (https://github.com/rspeer/wordfreq).
- osblp.audit.analyze(doc, model, backend=reader) checks occurrences against prior knowledge and scoped decisions. The reader supplies vocabulary, patterns, matches, blocks, LINK, case_sensitive_alias and offset-preserving visible text. See test_core.py for a minimal adapter. Keep course data and storage in the application.

A sequence is a teaching order. It provides no evidence of mastery.

For offline use, check out a reviewed commit and run python python/vendor.py DESTINATION cards or replace cards with audit. This copies only the selected modules and records their commit and SHA-256 hashes. Review the diff before upgrading. Keep dependencies in the consuming environment.
