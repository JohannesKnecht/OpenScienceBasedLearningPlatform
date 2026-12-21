# Build a study-time log in four checkpoints

Build a real Python 3 program. It reads a plain-text file of study durations, adds the valid minutes, and counts the rejected lines. Start before the capstone if your current lesson links here. Implement only the checkpoint unlocked by your current skills; you can return to finish the rest later. You don't need an internet connection or third-party packages to run the files.

## Start here

Download or clone the public repo. Open this folder in a terminal and use Python 3. Copy [starter.py](starter.py) to `work.py`. On Windows, `py -3` can replace `python3` if that's how you start Python. The `NotImplementedError` lines are placeholders telling the checker a checkpoint hasn't been filled in. Replace only the body you are working on.

Keep [the reference solution](summarize.py) closed while you try a checkpoint. The checks are examples of the required behavior, not a grade or a proof that every possible input works. The website doesn't track your editor work or command results.

| Checkpoint | Graph knowledge you use | What you implement |
| --- | --- | --- |
| [1. Count clean entries](#1-count-clean-entries) | Assignment keeps running values; loops reach every item; dictionaries name the three results; return sends them back. | `summarize_clean(durations)` |
| [2. Parse one line](#2-parse-one-line) | Text-to-integer conversion handles input; comparisons distinguish negatives; an exception handles text that cannot be converted. | `parse_duration(line)` |
| [3. Handle the whole list](#3-handle-the-whole-list) | Loops apply both helpers to every line; a conditional routes each result; list updates keep valid entries for the total. | `summarize(lines)` |
| [4. Read a real file](#4-read-a-real-file) | File reading supplies real lines, and the functions you already tested keep file input separate from calculation. | `main()` and a run on your own file |

## 1. Count clean entries

`summarize_clean(durations)` receives whole numbers that are **already valid**. Return a dictionary with these three keys: `total` is the sum, `valid` is the count, and `rejected` starts at zero.

- Write a loop that updates both a running total and a running count. For this checkpoint, practice tracing the loop instead of replacing it with built-in helpers.
- Trace `[3, 0, 7]` yourself: after the zero, the total is still 3 but two entries have been counted. At the end, expect `{"total": 10, "valid": 3, "rejected": 0}`.
- An empty list returns all zeros. Do not print inside the function.

Run `python3 check.py totals`.

## 2. Parse one line

`parse_duration(line)` receives text from one line. Try to convert it with `int(line)`. The return value is the integer if conversion succeeds **and** the value is nonnegative. Otherwise return `None`, Python's value for “no result” here.

| Line received | Returned |
| --- | --- |
| `" 8 \n"` | `8` |
| `"0"` | `0` |
| `"-1"` | `None` |
| `"4.5"` | `None` |
| empty text or whitespace | `None` |

Catch only `ValueError` from the conversion. Do not skip zero or replace integer conversion with rounding. By design, the text accepted is exactly what Python's `int` accepts, then filtered for nonnegative values.

Run `python3 check.py parse`.

## 3. Handle the whole list

`summarize(lines)` receives one sequence of raw text lines. For each line call `parse_duration`. Use `duration is None` to check specifically for the absence of a result. **Don't use `if not duration`: a real zero is valid.** Count each rejected line exactly once. Keep the approved integers, call `summarize_clean` with that collection, and update the returned dictionary's `rejected` count. Do not return or stop on the first invalid line.

Try `["5", "bad", "0", "3"]`. The accepted entries are 5, 0, and 3. Expect total 8, valid 3, rejected 1. Try an empty input and an input in which every line is rejected. Each input must satisfy `valid + rejected` = number of lines supplied.

Run `python3 check.py lines`. The checker also passes lines one at a time; don't assume you can index, measure, or loop through the input twice.

## 4. Read a real file

Use `with open("minutes.txt", encoding="utf-8") as file:` to open a text file in the current folder. Inside the block, call `file.readlines()` to get a list with one string per line. Pass that list to `summarize`. The block closes the file; the list remains available. The starter already calls `main()` when run directly and leaves it alone when the checker imports your functions.

Print exactly three lines, in order, as shown below. The checker supplies an existing readable UTF‑8 file. Handling missing files is a useful extension, not a required part of this project.

Copy [sample-minutes.txt](sample-minutes.txt) to `minutes.txt` in your working folder. Run `python3 work.py` from that folder. Then run `python3 check.py file` to exercise three more inputs on temporary files.

```text
total = 17
valid = 3
rejected = 2
```

**After the checks pass**, create a new `minutes.txt` that mixes a blank line, zero, a negative number, and valid entries. Predict all three lines of output before running it. Finally, compare your approach with [the reference solution](summarize.py). Explain why each graph prerequisite was useful and why counting invalid entries separately lets the program continue after bad input.

## Background references

The example, schema, checker, and worked explanations are original. Python's documentation gives background on [defining functions](https://docs.python.org/3/tutorial/controlflow.html#defining-functions), [dictionaries](https://docs.python.org/3/tutorial/datastructures.html#dictionaries), [handling exceptions](https://docs.python.org/3/tutorial/errors.html#handling-exceptions), and [reading files](https://docs.python.org/3/tutorial/inputoutput.html#reading-and-writing-files).
