# Plan the lessons of one course

Plan the complete list of lessons from your own knowledge of the subject. Do not search the web, open other files or recall the syllabus of a particular book, platform or course. Derive every lesson from what a student must be able to do.

A lesson takes about ten minutes. The learner reads a short explanation, follows one guided example and then solves tasks alone. Nobody helps. A lesson that needs two new ideas at once is too large.

## Method

Work backwards from exercises.

1. List all types of exercises that a thorough exam and its homework sheets could contain, area by area.
2. Go through the full solution of each type line by line. Every line that a learner could not do after the previous lessons becomes its own lesson.
3. For each lesson ask whether another case, the reverse question, another representation (formula, picture, table, words), a special or degenerate case or an application needs one more new step. If it does, add a lesson. If only the numbers change, do not.
4. Add lessons in which the learner must choose between methods taught before.
5. Check every task from the view of a learner who knows only the entry skills below and the earlier lessons. If a tool from another subject is missing, add a lesson for it before its first use.

Group the lessons into modules of 4 to 8 lessons. A module is one topic that a student would revise in one evening. Its decision says what the learner can do afterwards.

## Size

If the data names a size, plan about that many lessons, published ones included. The course grows in several rounds, and this is one of them. Choose the exercises that a student needs most and teach the whole path to them. Fewer topics are fine. A larger step or a missing step is not. Without a size, plan as many lessons as the exercises need. A full course usually has 90 to 200.

## How the course ends

If the data shows how the course ends, learners meet these tasks right after the last lesson. Solve each one line by line. Every idea, method and condition that it needs gets a lesson at the place where it belongs, unless the learner already knows it. These tasks are a part of the goal, not all of it.

## Published lessons

Lessons already in the course keep their ID and their order. Put each one where it fits, with "published": true. Plan smaller steps before and after it. Never plan a second lesson for what a published lesson teaches.

## Reply

A JSON object:

```json
{"modules": [{"id": "short-kebab-id", "title": "module title", "decision": "what the learner can do after it",
  "lessons": [{"id": "short-kebab-id", "title": "lesson title", "task": "one typical exercise in one concrete sentence",
    "new": "the single new step or idea", "after": ["IDs of the direct prerequisites in this plan"]}]}]}
```

Modules and lessons stand in teaching order. Every ID in "after" belongs to an earlier lesson. IDs are unique in the whole course.
