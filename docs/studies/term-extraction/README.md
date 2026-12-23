# How should the course factory find unexplained terms?

Study of 23 December 2026. It compares ways to find technical terms in lessons and to notice terms that nobody explained. It changes no rule and no course.

## Result

**Let a strong language model extract the terms once per lesson with the exact explaining sentence. Look up every term without one in the earlier courses. Let a second model run decide only the remaining cases. Store the outcome and let CI check it with fixed rules.**

| Method | Warnings in 30 lessons | Planted gaps flagged, of 29 |
| --- | ---: | ---: |
| Noun check used today | 127 | 11 |
| Noun check with the 10,000 most common words ignored | 96 | 11 |
| Free extraction, small model | 69 | 26 |
| Free extraction, medium model | 259 | 29 |
| The same medium model again | 281 | 29 |
| Free extraction, large model | 202 | 29 |
| Model asked only for gaps, medium | 140 | 28 |
| Parser lists nouns, medium model sorts them | 169 | 28 |
| **Large extraction, then lookup and a second run** | **40** | **22** |

The recommended pair flags twice as many planted gaps as today's check with about a third of its warnings. A frequency list alone reduces the warnings but finds no additional gap.

Definition patterns and the present glossary cannot report a missing explanation. Patterns name 67 phrases. The glossary covers 26 of the 29 planted terms, because those sentences existed when it was written.

## What was tested

- **Texts:** the first five lessons of six courses from computer science, electrical engineering, biology, economics, psychology and civil engineering, about 14,000 words.
- **Planted gaps:** 29 explanations were deleted by hand before any run. Each term is still used in the course. The runs were not told. These cases have a known answer that does not depend on a model's opinion.
- **Blind judges:** two models coded a shared list of 772 phrases without seeing which method proposed which phrase. They agreed on whether a gap exists in 94% of cases, with a kappa of 0.63.
- **Second stage:** two models received all 408 warnings of the model runs together with matching sentences from the learner's earlier courses. They agreed on 95%, with a kappa of 0.75. The table shows the large model. The medium model kept 28 warnings and 17 planted gaps.

## What we learned

1. **Extraction is reliable on the planted cases, free judgement is not.** Three of four free runs found every planted gap. The two judges, asked to code the list directly, missed several of the same gaps.
2. **A model must not guess prior knowledge.** One judge excused 167 flagged terms as known from earlier courses. An exact search found 69 of them nowhere in those courses, including *volume* and *revenue*. The lookup has to be mechanical.
3. **Runs differ at the edges.** Two runs of the same model shared 76% of their terms. Store a run and repeat it only when its lesson changes. A CI job that asks a model each time would not be repeatable.
4. **The second stage costs recall.** It dropped seven planted gaps. One drop is right, since *scalar* is explained in an earlier course. *Unit weight*, *ATP synthase* and *increment* can be partly inferred from the text. Keep the dropped cases in the report so a person can sample them.
5. **Published lessons contain real gaps.** Reading the 40 remaining warnings by hand showed 22 planted terms, three side effects of the deletions, eight clear gaps in the published text and seven borderline cases. Today's noun check reported none of the eight.

The eight open gaps are *gain* in `ee-signals:superposition`, *feeding level* in `bio-energetics:assimilation`, *product tax* in `econ-accounts:value`, *arm* and *moment* in `civil-loads:triangle`, *simply supported beam* in `civil-loads:strip`, and *member* and *section cut* in `civil-loads:patch`. They still need a repair.

## Recommended procedure

1. Extract terms per lesson with the [prompt](prompts.md). Each row has a term and an exact quote, or no quote.
2. Check mechanically that the quote stands in a teaching passage no later than the first use.
3. For a row without a valid quote, search the prerequisite courses for an explanation.
4. Give the remaining rows and the evidence to a separate run. Require a quote for every claim that a term is already explained. Repair each genuine gap.
5. Store the rows with a hash of the lesson text. CI repeats steps 2 and 3 and rejects a changed lesson without a new extraction. It never calls a model.

Steps 1 to 4 were tried here, except for the required quote in step 4. The project now [uses all five steps](../../term-extraction.md).

Its first real use covered the six lessons with the eight confirmed gaps. The extraction gave 180 rows. The second run settled the rest strictly and reported 76 gaps. Some were technical, such as a unit or the verb commute. Others were everyday words, such as firm or sensor. The second prompt now says when an everyday word may be settled by a note. The strict rule still costs more repairs than the study suggested.

## Limits

- The sample is small and covers one catalog in English. The deleted explanations were chosen by the model that ran this study.
- All models come from one provider and may share blind spots. No person outside the project and no learner has judged the terms.
- The eight gaps and the borderline cases were classified by a single reader, the same model that ran the study.
- Planning the terms before writing a course was discussed but not tested. This study only covers finding gaps in finished text.
- Finding a quote does not show that the explanation is good.

## Reproduce or extend

`python docs/studies/term-extraction/evaluate.py` recomputes the counts from the stored runs and needs no package. `python/test_term_study.py` checks the table above against it.

- [texts.txt](texts.txt) holds the lessons with the deletions, [plants.json](plants.json) the deleted terms.
- [runs.json](runs.json) holds each method's rows, [reviews.json](reviews.json) the judges and the second stage. Judges used 0 for no term, 1 for explained here, 2 for expected from earlier courses and 3 for a gap. The second stage used E, P, S and G in the same spirit.
- [earlier-courses.txt](earlier-courses.txt) holds the evidence from prerequisites.

To test a new method, run it on `texts.txt`, add its rows to `runs.json` and evaluate. Keep `plants.json` and the reviews away from the method. Use new texts and new deletions before trusting a prompt that was tuned on these.
