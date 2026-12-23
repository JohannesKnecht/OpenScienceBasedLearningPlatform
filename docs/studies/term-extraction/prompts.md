# Prompts used

The paths were local. OUTFILE stood for one JSON file per run.

## Free extraction

```text
You help test how well technical terms can be found in course texts. Read only the files named here. Do not open any other file, do not search the repository or the web, and do not write a script that finds terms for you: read and judge yourself.

Read all of packet.txt (30 lessons in six courses, lessons in learning order; blocks in reading order: primer, lesson, insight, example, cards, task, solution, review).
Audience: a motivated beginner who reads plain everyday English and can add, subtract and multiply small numbers. They have read the earlier lessons of the same course in this file, nothing else. A term is technical if this learner may not know it, or may misread it because the subject gives a familiar word a special meaning. Leave out everyday words and incidental story objects. Include multiword terms, verbs, adjectives, units and symbols' names where they apply. Use the base form (singular).
A term counts as explained only where a sentence in a primer, lesson or insight block tells the learner what it means, before or at its first use. Merely using it, or asking about it in a card, task or solution, is not an explanation.

Write JSON to OUTFILE: a list of {"lesson": "<course:lesson id>", "term": "<base form>", "quote": "<the explaining sentence copied word for word>" or null}. One row per term per course, at the lesson where it first appears. quote is null when no such explanation exists before or at first use. Be complete. Go lesson by lesson. Then check that the file parses as JSON. Reply only with the number of rows and how many have a null quote.
```

## Gaps only

```text
You help test how well technical terms can be found in course texts. Read only the files named here. Do not open any other file, do not search the repository or the web, and do not write a script that finds terms for you: read and judge yourself.

Read all of packet.txt (30 lessons in six courses, lessons in learning order; blocks in reading order: primer, lesson, insight, example, cards, task, solution, review).
Audience: a motivated beginner who reads plain everyday English and can add, subtract and multiply small numbers. They have read the earlier lessons of the same course in this file, nothing else. A term is technical if this learner may not know it, or may misread it because the subject gives a familiar word a special meaning. Leave out everyday words and incidental story objects. Include multiword terms, verbs, adjectives, units and symbols' names where they apply. Use the base form (singular).
A term counts as explained only where a sentence in a primer, lesson or insight block tells the learner what it means, before or at its first use. Merely using it, or asking about it in a card, task or solution, is not an explanation.

Your only job is to find gaps. Write JSON to OUTFILE: a list of {"lesson": "<course:lesson id>", "term": "<base form>", "quote": null}, one row for each technical term that is used before it is explained, or is never explained, in its course. Read as the beginner would, sentence by sentence, and stop at each word you have not been told. One row per term per course, at the first lesson where it happens. Then check that the file parses. Reply only with the number of rows.
```

## Parser list

```text
You help test how well technical terms can be found in course texts. Read only the files named here. Do not open any other file, do not search the repository or the web, and do not write a script that finds terms for you: read and judge yourself.

Read all of packet.txt (30 lessons in six courses, lessons in learning order; blocks in reading order: primer, lesson, insight, example, cards, task, solution, review).
Audience: a motivated beginner who reads plain everyday English and can add, subtract and multiply small numbers. They have read the earlier lessons of the same course in this file, nothing else. A term is technical if this learner may not know it, or may misread it because the subject gives a familiar word a special meaning. Leave out everyday words and incidental story objects. Include multiword terms, verbs, adjectives, units and symbols' names where they apply. Use the base form (singular).
A term counts as explained only where a sentence in a primer, lesson or insight block tells the learner what it means, before or at its first use. Merely using it, or asking about it in a card, task or solution, is not an explanation.

A parser has listed every noun and noun phrase per lesson in candidates.txt, new ones per course only. Read that file as well. Go through each listed phrase and decide whether it is a technical term. Keep the longest phrase that is a real term, and drop parser fragments. Add technical verbs, adjectives or units that the parser missed.

Write JSON to OUTFILE: a list of {"lesson": "<course:lesson id>", "term": "<base form>", "quote": "<the explaining sentence copied word for word>" or null} for the technical terms only. One row per term per course, at the lesson where it first appears. quote is null when no such explanation exists before or at first use. Then check that the file parses. Reply only with the number of rows and how many have a null quote.
```

## Blind judge

```text
You are an independent reviewer of course texts. Read only the files named here. Do not open any other file, do not search the repository or the web. Do not write a script that decides for you: read and judge yourself.

1. Read all of packet.txt (30 lessons in six courses, lessons in learning order; blocks in reading order).
2. Read judge_in.txt. For each course it lists the earlier courses the learner has completed and an alphabetical list of phrases taken from that course. The list mixes real terms with noise on purpose. Its order and source say nothing.

Give every phrase exactly one code:
0 = not a technical term here: everyday word, incidental object, or a meaningless fragment.
1 = technical term, and a primer, lesson or insight block tells the learner what it means before or at its first use in this course.
2 = technical term, not explained in time in this course, but a learner who completed the listed earlier courses can be expected to know it.
3 = technical term, not explained in time in this course, and the listed earlier courses do not safely cover it. The learner would be stuck or could misread it. Judge specialist meanings of familiar words here too.
Cards, tasks, examples and solutions do not count as explanations. Check the text for the first use, do not rely on your own knowledge of the subject.

Write JSON to OUTFILE: {"<course id>": {"<phrase exactly as listed>": <code>, ...}, ...} covering every phrase. Check with a short script that no phrase is missing. Reply only with the counts per code.
```

## Second stage

```text
You check a list of suspected explanation gaps in course texts. Read only the files named here. Do not open any other file, do not search the repository or the web. Do not write a script that decides for you: read and judge yourself.

1. Read all of packet.txt (30 lessons in six courses, lessons in learning order; blocks in reading order).
2. Read verify_in.txt. Each line is "course|phrase :: evidence". The evidence lists every relevant sentence found by an exact search in the lessons the learner completed before this course. NOTHING FOUND means the phrase never appears in them. Do not assume other prior knowledge beyond plain everyday English and small arithmetic.

Give each line one verdict:
E = a primer, lesson or insight block of this course explains it in time (before or at first use), possibly under a slightly different wording.
P = the listed evidence from an earlier course really explains it, in the meaning needed here.
S = no explanation needed: everyday word in its everyday meaning, a phrase that is clear from its explained parts, or a fragment.
G = genuine gap: the learner meets it without having been told, and would be stuck or could misread it.
Cards, tasks, examples and solutions do not count as explanations.

Write JSON to OUTFILE: {"<course|phrase exactly as listed>": "<verdict>", ...} covering every line. Check with a short script that none is missing. Reply only with the counts per verdict.
```
