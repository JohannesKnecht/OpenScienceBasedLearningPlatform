# OSBLP is the upstream platform

The browser site is the public OSBLP application. It runs the same reusable
platform code a downstream application can embed. Public courses are not
required to create a learning engine.

- **Lessons:** a Knowledge Point, a worked example, independent practice,
  completion evidence and retrieval reviews. The curriculum catalog and
  learning engine accept their inputs from the host application.
- **Flashcards:** translations, definitions and theorems use short prompts,
  intentional recall, reveal and self-ratings. Their independent review
  schedule never unlocks a lesson by itself.
- **Prerequisites and content quality:** the Python core checks graph closure,
  cycles, dangling/redundant edges, source reference format, original
  content structure and independent practice, placement and review prompts.
  NLP/notation candidates and human pedagogical approval are separate;
  structural checks are not a semantic certification.

## Downstream contracts

| Layer | OSBLP owns | A downstream application supplies |
| --- | --- | --- |
| Learning | `frontend/src/content/catalog.ts` and `frontend/src/lib/learningEngine.ts` | A validated curriculum, a learner-specific persistence adapter and optional rendering |
| Flashcards | the card-bank schema, recall view, local schedule, Anki export utilities | Authored decks and storage; Anki may exclusively own the review history |
| Authoring | `osblp.content`, `osblp.graph`, `osblp.audit` | Source citations, terminology configuration, language model and human review |

`createLearningProgress(catalog, persistence)` reads and writes local snapshots
through a host adapter. It does not authenticate, sync or claim that a server
committed a write. A private application must keep its own account restrictions,
durable history, authorization, write receipts and canonical scheduler semantics.
Do not convert its existing learner state into a public browser snapshot.

Use `python/vendor.py <destination> cards|audit|all` from an exact reviewed
Git commit for offline vendoring. `--verify` compares local bytes with that
snapshot's pin. The Markdown Anki exporter keeps the existing UUIDv4 note
identities; the JSON bank exporter is for new decks, not a way to rewrite an
existing deck's notes or intervals.

No private courses, data or credentials belong in the public repositories or
release artifacts.
