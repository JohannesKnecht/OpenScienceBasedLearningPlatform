# Hand requests to model runs

`course_run next DIR --batches 5` prints up to five list files with requests of about equal size. Start a fresh model run per list with the fitting role below, the list file and the check command `python -m osblp.course_run next DIR`. A fresh run matters most for solving, because an author no longer sees what the text leaves out.

| Request | Role |
| --- | --- |
| plan, plan-review, plan-final, glossary, write, repair, final | [author](author.md) |
| solve, final-review | [solver](solver.md) |
| terms | [extractor](extractor.md) |
| settle | [settler](settler.md) |

The run that reviewed a plan must not write its final version. The author of a module must not solve it. Extraction and settling of the same terms belong to different runs.
