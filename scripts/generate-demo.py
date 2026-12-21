"""Generate the original public demo curriculum (no private or third-party course content)."""

import json
import argparse
import json
from pathlib import Path
# id, title, prerequisite ids, Wikipedia background, lesson, worked example + solution,
# then three independent multiple-choice items (lesson check, review, diagnostic).
ROWS = [
    ("assignment", "Variables and assignment", [], "Assignment_(computer_science)",
     "A variable is a name you can use to retrieve a value. In Python, = evaluates the right side first, then stores that result under the name on the left. To solve a trace question, update one name at a time from the first line to the last.",
     ("First run points = 2, then points = points + 1. What does points refer to now?",
      "Read the old value 2, add 1 to get 3, and store 3 under points."),
     ("First run coins = 4, then coins = coins + 2. What is coins now?", "6", "4", "2"),
     ("Run level = 1, then level = 7. What value does level refer to?", "7", "1", "8"),
     ("What is assigned by total = 3 + 2?", "5", "3", "2")),
    ("expressions", "Expressions produce values", ["assignment"], "Expression_(computer_science)",
     "An expression produces a value. Parentheses group part of an expression so that part is evaluated together. To solve an expression with parentheses, evaluate the grouped part before using its result outside the parentheses.",
     ("What value does length = 2 * (3 + 4) store?", "The parentheses give 7. Then 2 times 7 gives 14."),
     ("What does 3 * (2 + 1) evaluate to?", "9", "7", "6"),
     ("What does 4 * (2 + 3) evaluate to?", "20", "11", "14"),
     ("If width = 4, what value does width + 2 produce?", "6", "4", "2")),
    ("comparisons", "Compare two values", ["assignment"], "Relational_operator",
     "A comparison gives True or False. In Python, == checks whether values are equal, while = assigns a value to a name. To solve a comparison, substitute the current values and ask whether the stated relation holds.",
     ("If age = 18, what does age >= 18 produce?", "True. Greater than or equal includes exactly 18."),
     ("If stock = 0, what does stock == 0 produce?", "True", "False", "0"),
     ("If count = 3, what does count > 3 produce?", "False", "True", "3"),
     ("If temperature = 14, what does temperature < 20 produce?", "True", "False", "20")),
    ("conditionals", "Choose a branch with if", ["comparisons"], "Conditional_(computer_programming)",
     "An if statement runs its indented block when the condition is True. The optional else runs instead when the condition is False. To solve a branch question, evaluate the condition before looking at either block.",
     ("The program calls ship() if stock > 0 and wait() otherwise. Which function runs when stock = 0?",
      "The comparison is False, so the else branch runs wait()."),
     ("With score = 5, what runs when the condition is score >= 5 and the if branch gives a badge?",
      "The badge branch", "The else branch", "Both branches"),
     ("When attempts == 0 is False, which block runs in an if / else?", "The else block", "The if block", "Neither block"),
     ("Without an else, what happens to an if block when its condition is False?",
      "The block is skipped", "The block runs once", "The program must stop")),
    ("loops", "Repeat work with a for loop", ["assignment", "expressions"], "For_loop",
     "A for loop runs its body once for each item in a sequence. The loop variable names the current item, and changes on each iteration. To solve a loop trace, write down the current item and the updated total after each pass.",
     ("Start total at 0. For each value in [2, 4], add that value to total. What is total afterward?",
      "Add 2 first, giving 2, then add 4, giving 6."),
     ("Start total at 0 and add each value in [1, 3, 5]. What is the final total?", "9", "5", "3"),
     ("How many times does the body run for an empty list?", "0", "1", "It never stops"),
     ("For each value in [7, 8, 9], print the value. What is printed second?", "8", "7", "9")),
    ("functions", "Use a function and its result", ["expressions"], "Function_(computer_programming)",
     "A function names a piece of reusable code. An argument is a value supplied to a call. A return statement sends a result back to the caller. To solve a call, substitute its argument for the corresponding input name and evaluate the return expression.",
     ("A function triple(x) returns x * 3. What value does triple(4) return?", "It substitutes 4 for x and returns 12."),
     ("A function double(n) returns n * 2. What is double(7)?", "14", "9", "7"),
     ("A function add_one(x) returns x + 1. What is add_one(8)?", "9", "8", "1"),
     ("In square(5), what is the argument?", "5", "square", "25")),
    ("reproduce-bug", "Reproduce a bug", ["expressions"], "Debugging",
     "To reproduce a bug, find specific steps or input that trigger it again. Write down what you expected and what actually happened before trying to fix it. To solve a reproduction question, look for the smallest repeatable input and compare its expected and actual output.",
     ("A calculator sometimes rounds incorrectly. What evidence would let someone reproduce it?",
      "Record an exact input, the expected rounded value, and the actual output."),
     ("A bill totals 11 instead of 10 only for input [4, 6]. What should the bug report include?",
      "The exact input and both totals", "Only the word 'broken'", "Only the proposed fix"),
     ("A form fails only when the name is blank. Which input should you use to reproduce it?",
      "A blank name", "A common full name", "Any valid name"),
     ("Which detail best separates expected from actual behavior?",
      "It should display 12 but displays 21", "It looks strange", "It needs a redesign")),
    ("unit-tests", "Write a unit test", ["functions", "comparisons"], "Unit_testing",
     "A unit test checks a small piece of code with a known input and an expected result. The expected result comes from the intended behavior, not a copy of the current output. To solve a test-design question, choose an input, work out what should happen, then assert that the function produces that result.",
     ("For a function add_tax that adds 2, how would you test the input 10?",
      "Call add_tax(10) and assert that the returned result equals 12."),
     ("A function double should return twice its input. What should a test for input 4 assert?",
      "double(4) == 8", "double(4) == 4", "double(4) == double(4)"),
     ("For a function that turns 0 into 1, what is the expected output for test input 0?", "1", "0", "Any value"),
     ("Which makes a useful unit test?", "A particular input and a specific expected result", "A screenshot alone", "Printing whatever the function returns")),
    ("boundary-cases", "Test the boundary", ["unit-tests", "conditionals"], "Boundary-value_analysis",
     "A boundary is a value where expected behavior changes. Check the boundary itself and values immediately on either side. To solve a boundary question, locate the number that separates the two outcomes and choose the closest inputs around it.",
     ("A ticket is free for ages under 6. Which nearby ages should you test?", "Ages 5, 6 and 7 cover both sides and the boundary."),
     ("An app accepts at most 10 files. Which tests best cover the limit?", "9, 10 and 11 files", "1, 2 and 3 files", "20, 30 and 40 files"),
     ("A discount starts at 50 euros. Which exact amount belongs in the boundary tests?", "50 euros", "5 euros", "100 euros"),
     ("A score of at least 60 passes. What should happen at 59?", "Fail", "Pass", "Either result")),
    ("version-control", "Save changes with Git", [], "Version_control",
     "Git records versions of a project. A commit saves a set of selected changes with a message, so you can understand which change happened and why. To solve a Git-history question, distinguish edits in the working copy from the changes actually recorded in a commit.",
     ("You fixed a typo in the readme. Does saving the file automatically create a commit?",
      "No. Saving edits the working copy. You must make a commit to record the change in Git history."),
     ("Which action records selected changes with a message in Git history?", "Make a commit", "Rename the editor tab", "Close the file"),
     ("What can Git history help you compare?", "Earlier and later versions of a project", "Two monitors", "Only unsigned files"),
     ("After editing a file but before committing, has Git history changed?", "No", "Yes, every edit is a commit", "Only if the file is short")),
    ("small-commits", "Keep each commit focused", ["version-control", "reproduce-bug"], "Commit_(version_control)",
     "A focused commit makes one coherent change. A meaningful message helps a reader find and understand that change later. To solve a commit-splitting question, group edits that serve the same purpose and separate unrelated ones.",
     ("You fixed a checkout bug and changed the logo. How can you make each change easy to review?",
      "Commit the bug fix and the unrelated logo update separately."),
     ("Which message helps explain a commit?", "Fix total for empty cart", "stuff", "changes"),
     ("A change adds a feature and reformats unrelated files. Which split is easiest to review?",
      "Commit the feature and the unrelated formatting separately", "Put both in one unnamed commit", "Split every changed line into its own commit"),
     ("Why group a bug fix with its matching test?", "They verify one coherent behavior change", "They must be written in the same file", "A test cannot have its own filename")),
    ("regression-tests", "Keep fixed bugs from returning", ["reproduce-bug", "unit-tests"], "Regression_testing",
     "A regression test checks behavior that broke before. Turn the smallest reproducing case into a test and keep the test after the fix. To solve a regression-test question, pair the input that previously failed with the result the corrected code should produce.",
     ("An empty cart crashed before the fix. What test stays useful afterward?", "Check that an empty cart returns the expected total zero without crashing."),
     ("You fixed a crash on a blank name. What catches it if it returns?",
      "A test with a blank name and the intended result", "A test with a common full name only", "Removing the failing input"),
     ("What result should the regression test expect?", "The intended fixed behavior", "The old bug", "Any outcome"),
     ("Why keep the test after fixing the bug?", "A later change might reintroduce the bug", "It makes the editor start faster", "It replaces version control")),
]

COURSES = [
    ("programming-basics", "Programming Basics", "Learn to read and reason about short Python programs."),
    ("software-basics", "Software Development Basics", "Build small pieces of software you can test, fix and change confidently."),
]


def build():
    result = {
        "schemaVersion": "1.0", "metadata": {
            "projectName": "Open Science Based Learning Platform",
            "defaultLocale": "en", "contributionModel": "github",
        },
        "tracks": [{"id": "software-demo", "title": "Software Development Demo", "tagline": "Explore two sample courses",
                    "description": "Original introductory examples; not a full software development curriculum.",
                    "courseIds": [c[0] for c in COURSES], "tags": ["demo", "programming"]}],
        "courses": [], "modules": [], "lessons": [], "skills": [], "assessments": [], "reviews": [],
        "xp": {"events": {"diagnosticComplete": 10, "lessonComplete": 10, "skillMastery": 5, "reviewSuccess": 4}},
    }

    def item(key, kind, options, index):
        prompt, answer, wrong_a, wrong_b = options
        choices = [answer, wrong_a, wrong_b]
        offset = index % len(choices)
        return {"id": f"{key}-{kind}-item", "skillId": key, "type": "multiple-choice",
                "prompt": prompt, "options": choices[offset:] + choices[:offset],
                "correctAnswer": answer, "explanation": f"{answer}. {lessons_by_key[key][4].split(' To solve')[0]}"}

    def assessment(key, kind, title, items, lesson_id=None):
        value = {"id": key, "type": kind, "title": title, "description": "Use what you can recall.",
                 "skillIds": [i["skillId"] for i in items], "items": items,
                 "passRule": {"minCorrect": len(items) if kind != "diagnostic" else 1},
                 "metadata": {"difficulty": 1, "calculatorAllowed": False}}
        if lesson_id:
            value["lessonId"] = lesson_id
        return value

    lessons_by_key = {row[0]: row for row in ROWS}
    diagnostic = []
    for group, (course_id, course_title, description) in enumerate(COURSES):
        module_id = f"{course_id}-basics"
        rows = ROWS[group * 6: group * 6 + 6]
        keys = [row[0] for row in rows]
        result["courses"].append({
            "id": course_id, "trackId": "software-demo", "title": course_title, "tagline": description,
            "description": description, "moduleIds": [module_id],
            "entryAssessmentId": "demo-diagnostic", "dailyXpGoal": 20, "weeklyStudyDays": 5,
        })
        result["modules"].append({"id": module_id, "courseId": course_id, "badge": f"0{group + 1}",
                                  "title": course_title, "summary": description,
                                  "lessonIds": keys, "skillIds": keys})
        for i, (key, title, prereqs, source, body, example, check, review, diag) in enumerate(rows):
            check_id, review_id, review_ass = f"{key}-check", f"{key}-review", f"{key}-review-check"
            result["skills"].append({"id": key, "title": title, "description": body.split(" To solve")[0],
                "prerequisiteSkillIds": prereqs, "lessonIds": [key], "masteryAssessmentIds": [check_id],
                "reviewIds": [review_id], "metadata": {"domain": course_id, "difficulty": 1, "tags": ["demo"]}})
            result["lessons"].append({"id": key, "moduleId": module_id, "title": title,
                "summary": body.split(" To solve")[0], "objective": title, "estimatedMinutes": 4,
                "skillIds": [key], "prerequisiteSkillIds": prereqs,
                "sections": [{"id": f"{key}-lesson", "title": "Lesson", "body": [body]}],
                "workedExamples": [{"id": f"{key}-example", "prompt": example[0], "steps": [example[1]]}],
                "assessmentId": check_id, "metadata": {"author": "OSBLP", "status": "demo",
                  "source": {"label": "Wikipedia background", "url": f"https://en.wikipedia.org/wiki/{source}"}}})
            result["assessments"].extend([
                assessment(check_id, "lesson-check", title, [item(key, "check", check, i)], key),
                assessment(review_ass, "review", f"Review: {title}", [item(key, "review", review, i + 1)]),
            ])
            result["reviews"].append({"id": review_id, "skillId": key, "title": title,
                                      "assessmentId": review_ass, "initialIntervalDays": 2})
            diagnostic.append(item(key, "diagnostic", diag, i + 2))
    result["assessments"].insert(0, assessment("demo-diagnostic", "diagnostic", "Optional programming placement", diagnostic))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate the public demo curriculum.")
    parser.add_argument("--check", action="store_true", help="Check JSON without writing files.")
    args = parser.parse_args()
    path = Path(__file__).resolve().parents[1] / "frontend/src/content/curriculum.json"
    expected = (json.dumps(build(), indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        if not path.is_file() or path.read_bytes() != expected:
            parser.exit(1, "Demo curriculum is stale. Run npm run content:generate in frontend/.\n")
    else:
        path.write_bytes(expected)
