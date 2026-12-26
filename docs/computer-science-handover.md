# Introduction to Computer Science

26 December 2026 UTC · Branch `codex/cs-small-lessons`

**Continue with `expressions`.** Keep the course on this branch until both languages are complete and independently checked. The English bank contains 589 new small lessons. Each of the 47 original lessons keeps its ID and ends its row as the topic check. That gives 636 entries in all.

The German translation and comparison cover the first six rows, `program`, `input-output`, `first-print`, `name-value`, `assignment` and `value-types`. All 65 small lessons and six topic checks in those rows have current translations and companion texts. **71 of 636 entries are current, with 565 left.** Across the course, 1,876 of 3,212 texts are current. The catalog has 3,655 of 3,655.

## Translate the next row

From the repository root, follow the [translation guide](translation.md#translate-one-topic-with-its-exercises). Start each new topic in a fresh directory outside the checkout. Save the printed path so you can resume an interrupted run with `next` in the same folder.

```sh
export PYTHONPATH=python
run=$(mktemp -d /tmp/de-cs-expressions.XXXXXX)
printf '%s\n' "$run"
python -m osblp.course_translate start "$run" . computer-science --topic expressions
python -m osblp.course_run next "$run"
```

At this checkpoint the scope starts at `expressions/signs-that-act` and includes 14 steps, one topic check and 38 companion texts. Answer each request in a fresh large-model run, save the JSON reply as directed and repeat `python -m osblp.course_run next "$run"`. Give the comparison requests to independent readers who can check both languages. Include the assessment questions and feedback as well as the small lessons.

Read `$run/open.json` and `$run/draft.json` before applying. Resolve outstanding issues and check code, figures and accepted answers. The following commands apply the draft, check for missing companion texts and compare each German step title with its outline title.

```sh
python -m osblp.course_translate apply "$run" .
python -m osblp.course_translate status .
check=$(mktemp -d /tmp/de-cs-check.XXXXXX)
python -m osblp.course_translate start "$check" . computer-science --topic expressions
python - "$check" <<'PY'
import json
import sys
from pathlib import Path
from osblp import course_translate as translate

scope = json.loads((Path(sys.argv[1]) / "scope.json").read_text())
assert not scope["small"] and not scope["texts"], "Missing or stale translations"
folder = Path("content/de")
course = "computer-science"
outline = translate.stored(folder, course)
for key, lesson in translate.stored(folder / "steps", course).items():
    if "/" in key:
        row, step = key.split("/")
        assert outline[f"lessons/{row}/steps/{step}/title"][1] == lesson["title"], key
print("Next entry", next(iter(translate.untold(Path("."), course)), "none"))
PY
```

Expect 86 of 636 entries and `comparisons` next if the English source is unchanged. Repeat in course order. Translate any changed English again through the factory. Never edit hashes by hand. Finish with an unrestricted `computer-science` run for course-wide texts and a separate `catalog` check.

## Review still needed

Blind solutions matched the keys for all 19 questions in the revised `assignment` topic check and all 26 across `whole-or-with-part` and `type-int`. The [assignment tests](../python/test_assignment_check.py) cover copying and changing the right name. The [number tests](../python/test_value_types.py) cover neighboring marks, reversed counting rules and explicit numeric types. These samples leave the rest of the course to review independently.

Recheck three older assignment items with a fresh solver. The numbers refer to the earlier review packet.

- **2** · Try *Zuweisung* and *Wertzuweisung* on the `en-de-assignment` card. The key gives *Zuweisung*. Decide whether both should count.
- **3** · Check whether the choices for `assignment-practice-3-item` give away the answer. Ask for the pair before showing the choices.
- **6** · In `assignment-application`, changing the wrong name still gives 15 because `reserved + cups` is symmetric. The new review uses subtraction so that changing the wrong name gives a different result. The older item still needs attention.

## Verify before release

This branch includes the [new start page and calendar](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/236). With the shorter computer science lessons, the two-day browser test now checks three completed lessons, two active dates and the same dates in the calendar. All 518 front-end tests, the 13 selected Chromium tests below and the browser transfer suite passed on this branch.

For a local check of the built app, run the following from the root with Chromium installed at the given path. This exercises the two revised number lessons at 320 pixels in both languages, along with course choice, German recall and other question types.

```sh
npm --prefix frontend run check
(
  cd frontend
  CHROME_BIN=/usr/bin/chromium node --test \
    --test-name-pattern='a new learner|learning calendar|360px|from the menu|count whole values|a small lesson and its question|every kind of computer science|switch to German' \
    scripts/test-app-e2e.mjs
  CHROME_BIN=/usr/bin/chromium npm run test:browser
)
```

The full browser suite deliberately fails the test **Every small computer science lesson and topic check has a current German version** while German is incomplete. Keep that test enabled in CI and for release. Require 636 of 636 entries, all course and catalog texts, independent review and the [full checks](README.md#tests-and-dependency-checks) before merging to `main`. Verify course selection and persistence after reload in both languages on phones and desktops, before and after the first lesson, in Chromium and WebKit.
