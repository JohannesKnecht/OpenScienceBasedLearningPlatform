# Capstone: summarize a study-time log

Build a Python program that reads one whole-number duration per line from a UTF-8 file named `minutes.txt`. A duration is valid if Python can convert it to an integer and the result is at least zero. Report the total minutes, the number of valid entries, and the number rejected. Reject a bad entry without skipping later lines.

| File contents, in order | Total | Valid | Rejected |
| --- | ---: | ---: | ---: |
| `12`, `bad`, `5`, `-3` | 17 | 2 | 2 |
| `0`, `7` | 7 | 2 | 0 |
| (empty file) | 0 | 0 | 0 |
| `4`, `bad`, `6` | 10 | 2 | 1 |

1. Write `summarize(lines)` first. Use a list of strings to test the function without accessing a file.
2. Use `int(line)` inside a `try` block. Handle `ValueError` without attempting to use a result from the failed conversion. In the reference, the `else` block after the handler runs only if the `try` block succeeds.
3. For a successful conversion, test whether the duration is negative or nonnegative before updating the totals.
4. Return a dictionary. Put file opening and printing in the outer `main()` function. The final `if __name__ == "__main__":` calls `main()` on direct execution but leaves `summarize` usable when the code is imported.
5. Put `minutes.txt` beside your program and run `python3 summarize.py` from that folder; adjust the script filename if needed.

Compare with [the reference implementation](summarize.py) after trying the acceptance examples yourself. The lesson's multiple-choice checks cover design and tracing decisions; they don't verify a separately written program.
