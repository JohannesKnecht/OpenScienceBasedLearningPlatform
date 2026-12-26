# German texts

The app speaks English and German. The switch **EN | DE** at the top right changes the interface, all titles and every translated course. Lessons, IDs and progress are the same in both languages, so a learner can switch at any time.

Courses are written and checked in English. A translation comes last and never changes the English source.

## Translate a course

```sh
python -m osblp.course_translate status .
python -m osblp.course_translate start /outside/de-cs-os . cs-os
FACTORY_EFFORT=low python -m osblp.course_run run /outside/de-cs-os --agent 'python factory/claude_agent.py' --jobs 8
python -m osblp.course_translate apply /outside/de-cs-os .
npm --prefix frontend run build
```

A [line of courses](course-run.md#a-line-of-courses) does the same for many courses. `start` collects every text that a learner reads and that has no current translation. After a course has grown, only new and changed texts go to the model. The pseudo-course `catalog` holds the names of all fields, courses and modules and the single flashcards. Translate it again after a change of the catalog.

| Stage | Who | What the rules check |
| --- | --- | --- |
| Terms | One run gives each technical term of the course its German word. It sees the sentence that explains the term and the word that other courses use. | A word for each term |
| Translate | One run per part of the course, all at the same time | Every text is there. Programs, tables and lists of answers keep their form. Different numbers, formulas or code go to the next stage. |
| Compare | A separate run reads the English and the German text side by side. It corrects a changed meaning, a task that no longer fits its answer and sentences that are hard to follow. | The same as before |

The prompts are [translate-terms](../factory/prompts/translate-terms.md), [translate](../factory/prompts/translate.md) and [translate-check](../factory/prompts/translate-check.md). A [study](studies/translation/README.md) shows why a large model does both steps and why low effort is enough.

## Small lessons

A small lesson is translated as a whole, because what the learner sees, taps and types has to fit together. A request shows each lesson as the learner meets it, with a number in front of each text. The reply gives the German text for each number. A name in a figure has the same number wherever it stands, so the learner always finds the part to tap. Fixed rules send a name back that does not fit its place in the figure, two equal choices, a screen that is too long and an explained word that the German lesson does not use.

The prompts are [translate-steps](../factory/prompts/translate-steps.md) and [translate-steps-check](../factory/prompts/translate-steps-check.md). `node frontend/scripts/check-figures.ts` draws the figures and formulas of both languages and reports what nobody could read. The factory does the same before it accepts a German lesson.

### Hand over a few lessons at a time

A long course can take several sessions to translate. Once its English small lessons are installed, use `--small 4` (or `-n 4`) to finish up to four whole small lessons, including the comparison, before handing over the work.

```sh
python -m osblp.course_translate start /outside/de-cs-01 . computer-science --small 4
python -m osblp.course_run run /outside/de-cs-01 --agent 'python factory/claude_agent.py' --jobs 4
python -m osblp.course_run next /outside/de-cs-01
# Read open.json and inspect the draft before applying it.
python -m osblp.course_translate apply /outside/de-cs-01 .
python -m osblp.course_translate status .
python -m osblp.course_translate start /outside/de-cs-02 . computer-science -n 4
```

Each new folder takes the first missing or changed small lessons in course order. The glossary covers the words they teach or use. Other course texts wait for an unrestricted run. Resume an interrupted batch with `course_run run` on its existing folder. Start the next one after applying the previous one, so it sees the translations and their terms. If a course has 636 untranslated small lessons, the first four raise its count to 4 of 636. The total stays the same.

### Translate one topic with its exercises

Use the row ID from `content/steps/<course>.json` to complete a whole topic. For example, the school mathematics topic on counting has a series of small lessons and a final check. The same run asks for the missing companion texts of the topic, including its assessments.

```sh
python -m osblp.course_translate start /outside/de-counting . school-math --topic school-counting
python -m osblp.course_run next /outside/de-counting
```

Answer the requests in the external run folder. Have an independent reader compare both versions, then inspect `open.json`, the answers, the figures and the titles in the outline and on each step. Apply the run as above. Only missing or stale entries are requested. Use either `--topic` for one row or `--small` for a number of steps. A final unrestricted run still needs to cover any course-wide text and a separate catalog check.

## Where the texts are

Each file in [content/de](../content/de/) belongs to one course. An entry names the way to a text, a short hash of its English version and the German text. A file in `content/de/steps/` holds the small lessons of a course as a whole, each with the stamp of its English version.

`terms.json` holds the German words for technical terms. One word can mean two things. *Power* is *Potenz* in a course on calculation and *Leistung* in one on electricity. The second meaning stands there under the name of its course, such as `lamps:power`. A course uses its own words and those of the courses that it builds on.

If the English text changes, the hash no longer fits. The app then shows the English text until somebody translates it again. A learner never reads the translation of an older version. A course with less than three quarters of its texts in German says so at the top.

An answer counts in both languages. A German learner may type *Stapel* or *stack*.

To correct a sentence, edit the German text and leave the hash as it is.

## Words of the interface

Write `t('Study offline')` in a component. The English text is the key in [de.json](../frontend/src/i18n/de.json). A test fails if a key has no German text, if a placeholder is lost or if an entry is no longer used.
