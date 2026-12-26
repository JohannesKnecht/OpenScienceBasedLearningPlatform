# Current work

This page is the to-do list of the project. It tells what is published, what is under way and what comes next, so that another person or another coding agent can take over at any time. The version on `main` counts. [AGENTS.md](../AGENTS.md#take-over-and-hand-over) says how to keep it.

Last change: 26 December 2026, 09:54 UTC.

## What is published

**The app.** It has one start page and three tabs: Today, Subjects and What I can do. Everything else stands in a menu. A learner gets a [round](studies/daily-round/README.md) each day: a few questions about earlier lessons, then one new lesson. Each lesson has one date for its next question. What I can do lists a sentence for each finished lesson. Every one of them can be looked at or practised again. Whoever knows a part of a course [finds the place to start](studies/find-the-place/README.md). A link or a file joins the progress of two devices. Typed answers count by their meaning, not by their spelling. All of it runs in the browser without an account.

**The courses.** The catalog has 458 courses with 5,993 lessons. 329 of these courses have fewer than ten lessons, 17 have fifty or more. All these lessons have the older, long form. The [inventory](teaching-coverage.md) lists them.

**German.** The interface, the catalog and four courses have a German version: `computer-science`, `cs-structures`, `cs-algorithms` and `math-probability`.

## The decision that shapes the work

The older lessons teach several new things at once and are too long for a tired adult with a phone. So every course gets [small lessons](course-run.md#small-lessons): one new thing on five to seven screens, and an action of the learner on each screen. The older lesson stays as the last one of its row, so IDs and saved progress stay too. The [study](studies/small-lessons/README.md) shows the reasons and the trials.

The app and the factory can handle small lessons already. No course with them is published yet. Do not write further courses in the older form.

## Under way

| Work | Where | State | Next step |
| --- | --- | --- | --- |
| Introduction to Computer Science as 589 small lessons | [#221](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/221), branch `claude/small-lessons` | English is finished. German translation and independent comparison have begun. | Keep the draft open until the course texts, 589 small lessons and 47 topic checks are translated. Reconcile the mathematics release and course choice with this branch. |
| Direct course choice and a shorter catalog | [#230](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/230) | Merged after both browser checks passed. | Verify [the deployment](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51930971004). |
| Bilingual School Mathematics from #221 | [#229](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/229) | Five missing translations filled and reviewed. All 555 lessons and 40 topic checks are translated. Both language journeys pass locally. | Check the separate release in CI and verify it after publication. |
| Save translations in small batches | [#232](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/232) | The first 73 tests pass, including saving and resuming. | Check CI and make the command available for further batches.
| Instruction order in exercises | [codex/instruction-order](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/tree/codex/instruction-order) | A test in #221 accepted all six arrangements of two red and two blue instructions, though the scarf has one specific pattern. | Correct the rule, check all arrangements and regenerate the English and German answer keys on #221. |
| Small lessons for the other 456 courses | Not pushed yet, because no course is finished | A [line of courses](course-run.md#a-line-of-courses) works through them. `school-measurement`, `school-society`, `school-geometry`, `cs-number-systems` and `calculus` have begun. The line pauses until 12:00 UTC on 26 December. | Start the line again and push each course when it is finished |

The runs of unfinished courses lie outside the repository, on the machine of the session that makes them. If that machine is gone, start these courses again. Pushed work is never affected.

## Go on with the courses

1. Make a list in the order of the prerequisites, with computer science, mathematics and electrical engineering first. A line with `de` orders the German version.

   ```sh
   python -m osblp.course_steps order content/workspace.json cs math ee > /outside/list.txt
   ```

2. Start the line in a checkout of its own. It installs each finished course there and can stop and go on at any time.

   ```sh
   FACTORY_EFFORT=high FACTORY_EFFORT_PART=low FACTORY_EFFORT_CHECK=low \
   python -m osblp.course_run line /outside/list.txt /outside/runs content/workspace.json \
     --agent 'python factory/claude_agent.py' --jobs 12 --courses 6
   ```

3. Read the `open.json` of each finished course and about five of its lessons as somebody who knows nothing. A fault that appears twice belongs into a prompt or a check.
4. Copy `content/` and `docs/teaching-coverage.md` into a branch and open a pull request with a few courses in both languages.

`claude_agent.py` calls the `claude` command. Any other command can take its place if it reads the request from standard input and prints the JSON object of the reply. The variables above only concern `claude_agent.py`: the large model writes with high effort, and translations need little. `FACTORY_MODEL_TRY` can name a medium model for the run that tries the questions. The first two courses cost 0.22 dollars per small lesson in English, with a second pass that later courses do not need.

After all courses have small lessons, a second pass makes thin subjects broader. Compare each course with an independent list of what a graduate can do, as the [evaluation guide](lesson-evaluation.md) says.

## Next steps in the app

Take them in this order, each in a pull request of its own with a browser test on a phone of 360 × 640 pixels.

1. **A shorter page of subjects and one page per course.** Today the list of all subjects is about 19,000 pixels long on a phone, and there are two different course pages, `CourseView.vue` and `ModuleView.vue`. One page shows the topics with a sentence each about what the learner can do afterwards. It offers “Learn this” and “Practise this” and counts no lessons.
2. **Less stored data.** After the new navigation nobody reads some fields of the progress any more, such as `streak` and `lastLessonId`. Older copies still have to open.
3. **One wish, then the first own answer.** A new learner sees one question: What would you like to be able to do? At most four wishes, for example “Make a computer work for me” or “Be good with numbers in daily life”. A tap opens the first screen of the first lesson. A new file `content/wishes.json` holds a short path of 20 to 60 topics for each wish. A wish appears only if at least 30 small lessons of its path are published.
4. **An icon that keeps the progress.** The browser of an iPhone deletes the data of a website that nobody has opened for a week. An icon on the home screen helps. Test by hand on a real phone first whether the icon gets the progress through the address.
5. **Programs that run.** A small Python in the browser and four first things to make, such as a program that splits a bill. Compare the output for hidden values, never the letters of the program.
6. **A path that stays in one subject.** With the small lessons, some university courses start with a topic from measuring or geometry. The order of the topics should change the subject only when it has to.

Later ideas: a step back to the earlier topic after two failed problems, longer texts for advanced learners, proofs with lines to put in order, reading aloud, a link to report a fault.

## Decisions that hold

- **No points, ranks, hearts, clocks, streaks, percentages or daily goals.** The app shows what somebody can do and counts days with learning, which never fall.
- **No pile of waiting cards, no locks, no settings for intervals.** A round has a fixed size. Everything stays open to read.
- **No self rating for new things.** The app checks each answer and gives a reason.
- **No second system.** A new idea goes into the round, the lesson or the list of what a learner can do, or it is not built.
- **Two languages.** The switch DE/EN stays at the top right. English comes first, then the checked translation.
- **The agent reviews and merges.** The owner wants small pull requests, merged without asking as soon as every check is green. Security and dependency updates belong to that. Only stable states get pushed.

## Check and publish

The [technical README](README.md#tests-and-dependency-checks) lists all commands. These points cost time before:

- CI uses Python 3.12 and Node.js 24. A push and a pull request each start a run, and both have to be green.
- After a merge the jobs `publish`, `live-e2e (chromium)` and `live-e2e (webkit)` on `main` show whether the live app works.
- Build with plain `npx vite build` before `npm run test:pages`. The browser suites need the free ports 4175, 4177, 4181 and 4191.
- After a change of a course translate it again, or German learners see English there.

## What nobody has tested

No adult from outside has tried the lessons yet, as far as we know. All checks come from programs and language models. Watching five people with their first ten lessons would tell more than another automatic check.
