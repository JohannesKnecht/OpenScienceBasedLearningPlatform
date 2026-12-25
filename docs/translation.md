# German texts

The app speaks English and German. The switch **EN | DE** at the top right changes the interface, all titles and every translated course. Lessons, IDs and progress are the same in both languages, so a learner can switch at any time.

Courses are written and checked in English. A translation comes last and never changes the English source.

## Translate a course

```sh
python -m osblp.course_translate status .
python -m osblp.course_translate start /outside/de-cs-os . cs-os
python -m osblp.course_run run /outside/de-cs-os --agent 'python factory/claude_agent.py' --jobs 8
python -m osblp.course_translate apply /outside/de-cs-os .
npm --prefix frontend run build
```

A [line of courses](course-run.md#a-line-of-courses) does the same for many courses. `start` collects every text that a learner reads and that has no current translation. After a course has grown, only new and changed texts go to the model. The pseudo-course `catalog` holds the names of all fields, courses and modules and the single flashcards. Translate it again after a change of the catalog.

| Stage | Who | What the rules check |
| --- | --- | --- |
| Terms | One run gives each new technical term its German word. Words from earlier courses stay fixed. | A word for each term |
| Translate | One run per part of the course, all at the same time | Every text is there. Programs, tables and lists of answers keep their form. Different numbers, formulas or code go to the next stage. |
| Compare | A separate run reads the English and the German text side by side. It corrects a changed meaning, a task that no longer fits its answer and sentences that are hard to follow. | The same as before |

The prompts are [translate-terms](../factory/prompts/translate-terms.md), [translate](../factory/prompts/translate.md) and [translate-check](../factory/prompts/translate-check.md). A [study](studies/translation/README.md) shows why a large model does both steps.

## Where the texts are

Each file in [content/de](../content/de/) belongs to one course. An entry names the way to a text, a short hash of its English version and the German text. `terms.json` holds the German words for technical terms.

If the English text changes, the hash no longer fits. The app then shows the English text until somebody translates it again. A learner never reads the translation of an older version. A course with less than three quarters of its texts in German says so at the top.

An answer counts in both languages. A German learner may type *Stapel* or *stack*.

To correct a sentence, edit the German text and leave the hash as it is.

## Words of the interface

Write `t('Study offline')` in a component. The English text is the key in [de.json](../frontend/src/i18n/de.json). A test fails if a key has no German text, if a placeholder is lost or if an entry is no longer used.
