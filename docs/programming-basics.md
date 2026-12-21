# Introduction to Computer Science · Python programming modules

Start with a lamp and two instructions. Then trace input and output, display a number, name it and update it. No programming experience is assumed.

**Audience:** a first-time Python learner who can read ordinary arithmetic.
**Goal:** write a small, tested Python program that reads data and produces a
useful result even when some inputs are invalid. This is a practical introduction,
not a complete computer science or Python-language curriculum.

[Open the computer science graph](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/graph?course=computer-science)
· [Open the implementation workshop](../examples/task-log/)

## A graph, not a required playlist

Each node teaches one skill. An arrow goes from the skill used to the skill
that uses it. Direct dependencies are shown separately from the whole learning
path. For example, a file-processing program needs a way to interpret text, but
a learner does not need to study Git first to understand why text needs converting.
Choose a goal in the graph and let OSBLP choose the next eligible step.

| Goal | Evidence you can produce |
| --- | --- |
| Predict a short program | Trace the value and type of names after each line. Explain which branch runs and why. |
| Process a collection | Write a loop that updates a counter and a total. Use a list for entries and a dictionary for distinctly named results. |
| Split the work into functions | Separate one line of interpretation from whole-input processing. Give each function a contract, return a result instead of printing it, and test it separately. |
| Handle unexpected input | Distinguish zero from a failed conversion. Count rejected rows without stopping early. |
| Deliver a useful program | Read a real text file and print a summary. Run the program on new data and check the result against your own prediction. |
| Make a change safely (companion course) | Reproduce a bug, add a boundary or regression test and keep the fix in a focused Git commit. |

## How to tell you have finished

In-app checks tell you whether you can apply a specific idea on an independent
question without the notes. For the practical course, also finish all four
workshop checkpoints without looking at the solution first. Then independently
design a file that tests an empty case, a zero case, one invalid line and one
ordinary case. Predict the output, run the program and explain anything that
surprises you. The web app does not equate clicking the correct option with
writing or testing a program.

Course examples, explanations, practice questions and tests are original.
The [Python Tutorial](https://docs.python.org/3.12/tutorial/) and
[CS50P syllabus](https://cs50.harvard.edu/python/syllabus/) are scope and
technical references, not sources of copied course material.
