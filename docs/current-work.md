# Current work

This page is the to-do list of the project. It tells what is published, what is under way and what comes next, so that another person or another coding agent can take over at any time. The version on `main` counts. [AGENTS.md](../AGENTS.md#take-over-and-hand-over) says how to keep it.

Updated on 26 December 2026, 11:08 UTC.

## What is published

New learners can start with the suggested lesson or choose a course. **Courses** is also in the menu before and after the first lesson. Search works by course or topic. The course page lets learners change their study plan. The browser remembers the choice after a reload.

After the first lesson the three tabs are Today, Courses and What I can do. Each [round](studies/daily-round/README.md) starts with a few questions from earlier lessons and then teaches a new one. What I can do lists the skills learners have acquired and lets them practise again. Whoever knows part of a course can [find a place to start](studies/find-the-place/README.md). A link or file joins progress from two devices. The app works without an account.

The [inventory](teaching-coverage.md) counts **6,548 lessons in 458 courses**. Of these courses, 329 have fewer than ten lessons and 18 have at least fifty. The interface, the catalog and five courses have a German version. They are `school-math`, `computer-science`, `cs-structures`, `cs-algorithms` and `math-probability`.

## Verified releases

- [Today and the learning calendar](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/236) keep the lesson one tap away. The home page shows completed lessons, learning days and the last seven days. Open **View calendar** or **Menu → Learning stats** for a month at a time. A learning day starts at 4 am local time. Older records with dates still mark those days. A date alone cannot tell how many cards or answers there were. [Live checks](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51937943353)
- [School Mathematics](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/229) now teaches 555 small lessons in both languages and keeps all 40 original topic IDs for the final checks. [Live checks](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51931737840)
- [Course choice on the start page](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/230) and the [menu and study plan controls](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/235) are live. See the [catalog study](studies/course-choice/README.md), [first release](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51930971004) and [menu release](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51933801064). The first WebKit run on the menu release reported an HTTP error on a content file. The file returned HTTP 200 on inspection and the full WebKit suite passed on the same deployment.
- [Instruction order](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/234) now preserves the required pattern when a question contains repeated machine instructions. The [live checks](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51932325343) passed.
- The [sample for unit tests](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/226) keeps tests small. Browser checks use the built app. The translation tools can [resume a batch](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/232) and [include a whole topic with its exercises](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/221). See the [first two courses](studies/first-small-courses/README.md) and [release verification](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/actions/runs/51935318670).

For the start page, the German 360 × 640 and English 1280 × 850 captures of the published revision matched the local build pixel for pixel. Both kept Start and Choose a course in the first screen. In a separate local test, a synthetic older record with activity on three dates showed those dates after reload. The calendar switched days at 4 am across the March and October clock changes in Berlin, the spring change in Sydney, the autumn change in Los Angeles and the leap day in 2028.

## The decision that shapes the work

The older lessons often teach several new things at once. Divide each course into [small lessons](course-run.md#small-lessons) with one new thing, usually five to seven screens, and an action on each screen. Keep the older lesson as a final check so its ID and saved progress survive. The [study](studies/small-lessons/README.md) explains the trials. School Mathematics is the first published course in this format. Write further courses in the new form.

## Continuing work on feature branches

- **Introduction to Computer Science.** Keep the published course available while finishing the separate [feature branch](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/tree/codex/cs-small-lessons). Its [handover](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/blob/codex/cs-small-lessons/docs/computer-science-handover.md) records the verified topics and next command. Release the 589 new lessons and 47 topic checks together only after the English and German versions, companion texts, independent review and full browser checks are complete.
- **The other 456 courses.** An earlier session reported starting `school-measurement`, `school-society`, `school-geometry`, `cs-number-systems` and `calculus` outside the repository. That [line of courses](course-run.md#a-line-of-courses) was paused until 12:00 UTC on 26 December 2026. No completed branch was recorded for those runs. Check for active or saved work before resuming the line. Keep recoverable progress and the next step on a feature branch.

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

1. **One page per course.** Compare `CourseView.vue` and `ModuleView.vue` on a phone. Try one page that shows what each topic enables the learner to do and offers “Learn this” and “Practise this”. Keep the course search, study plan controls and existing links working.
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
- **Keep main release-ready.** Save intermediate work on feature branches. Preserve useful changes when replacing a pull request. Open small pull requests for complete changes. Review each one, verify the built app and merge without waiting for another approval once every required check passes. This includes security and dependency updates.
- **Protect the first steps.** Check the course picker on the start page and the Courses menu entry before and after the first lesson. Select a course and reload. Open the calendar from Today and the menu. Verify in German and English on a phone and desktop.

## Check and publish

The [technical README](README.md#tests-and-dependency-checks) lists all commands. These points cost time before:

- CI uses Python 3.12 and Node.js 24. A push and a pull request each start a run, and both have to be green.
- After a merge the jobs `publish`, `live-e2e (chromium)` and `live-e2e (webkit)` on `main` show whether the live app works.
- Build with plain `npx vite build` before `npm run test:pages`. The browser suites need the free ports 4175, 4177, 4181 and 4191.
- After a change of a course translate it again, or German learners see English there.

## What nobody has tested

No adult from outside has tried the lessons yet, as far as we know. All checks come from programs and language models. Watching five people with their first ten lessons would tell more than another automatic check.
