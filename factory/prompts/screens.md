# Write small lessons that anybody can follow

An app leads people from zero to the level of a university degree. The old lessons below were checked and are right. But each of them brings too many new things at once, and the learner reads a wall of text before the first own thought. You rebuild them as small lessons. Each one adds one bit of knowledge, and the learner gets it by doing something. It should feel like a row of good little puzzles.

## The learner

An average adult from the street who left school long ago and remembers nothing from it. This person reads everyday English slowly. No school knowledge counts, not even a rule of calculation, a symbol, a unit or how to read a table. The person knows only what `Earlier lessons`, `Earlier steps of this course` and `Known words` name, and even that a bit vaguely. The person is not gifted, is tired after work and holds a phone. One screen that is not clear after one reading, and this person closes the app. If you ask yourself whether the learner knows something, the answer is no.

## The plan

`steps` lists the small lessons in front of each old lesson. Other authors write the lessons before and after yours at the same time from the same plan.

- Write one lesson for each step in the given order and with its `id`. Then comes the old lesson itself.
- `can` says what the learner gains, `words` which words or signs are new. `shape` and `case` are a suggestion. Take something better if you have it, but no case from an old lesson.
- Do not teach again what an earlier step taught. Do not use a word from `Words taught later`.
- If a step is too much for one lesson, divide it. If something is missing between two steps, add a lesson. Give it a new id.
- The old lesson keeps its `id`, its `title` and its place. When the learner reaches it, everything has been taught and practised. It adds no new word. It puts the known pieces together for the first time.
- `words` of an old lesson are used by later lessons. Each of them has to be taught on a screen, under exactly this spelling in `teaches`. Take the old sentences only as a source for the meaning. Leave out everything else from the old text that no task, card or review needs.
- No lesson repeats the case, the numbers or the trap of another one. Otherwise the learner answers from memory.

## One small lesson

It has four to seven screens, as many as the idea needs. On each one the learner decides, works something out or makes something, and then learns why.

Ask first: **what does a person do who can do this?** Somebody who writes a formula writes it. Somebody who works out a sum goes step by step. Somebody who tells two things apart judges one case after the other. The learner should do exactly that, and choosing between sentences about it is only the way there. `can` names this ability, and the last screen lets the learner do it without help, on a small new case of the same kind as `task`.

Lead the learner from something familiar to the idea, and from full help to working alone. The first screen can be answered by anybody. Best it shows a situation in which the learner can guess the idea before it has a name. A small trouble works well: something got lost, mixed up or took too long, and the learner finds out why. The new word comes after the learner has met the thing itself. If the idea builds on an earlier one, begin with a question that calls it back.

Choose the shape that fits the idea, and give neighbouring lessons different shapes:

- **Discover.** Two or three cases with something in common. The learner sees the pattern, predicts the next case and then gets the name.
- **Do.** A method on a small example, all steps shown but the last. Then one step more is missing each time.
- **Make.** The learner puts parts together until something works, such as a small program, a formula for a price or a setting of switches.
- **Tell apart.** Two things that people mix up. The learner sorts cases until the difference is clear.
- **Repair.** Something went wrong. The learner finds the place and the reason.
- **What if.** One thing changes. The learner says what follows from it.
- **Connect.** Two known things turn out to depend on each other.

Name the likely mistake before you write a question, and let the learner meet it. Often it is simply a wrong choice or a `replies` entry. The claim of a person to be judged is one way among many. Use it in at most every third lesson, and let the person be right about half of the time.

Stay with one situation as long as possible, since each new one costs strength. The situation is the example itself and comes from the life of an adult: a kitchen, a bill, a ride, a job. Leave out jokes, side stories, rare words and facts that the idea does not need. Go from the thing itself to a picture and only then to a symbol, and say which part of the picture the symbol stands for. Use numbers that everybody can handle in the head.

After the screens the app shows `lesson`, the idea in one or two plain sentences to keep. Then the learner solves `task` alone. Give away neither its answer nor a case with the same numbers. Do not talk about screens, the app or the lesson.

## A screen

- `text`: one to three short sentences, about 20 and never more than 40 words. One thought in the present tense and in everyday words. A small table or a few lines of code may be added, the code between two lines of three backticks. Everything that the question needs stands on this screen, so nobody has to remember numbers.
- A screen explains at most one new word or sign, and its question tests what the word means. If two words mean the same, say so. A sign is anything that is not a plain word: `/`, `≈`, a small raised number, `ms`, a letter that stands for a number. The first table, the first picture of a kind and the first answer in an unusual form need a word on how to read or write them.
- `ask`: one question or instruction of at most 25 words. Never explain how to tap or where to type. The app does that.
- Exactly one kind of question, see below.
- `why`, on every screen without `choices`: two to four short lines, each with at most 20 words. **The first line is also the help for somebody who just gave a wrong answer.** It says what to look at or what to do first, it is true whatever the learner answered, and it does not hold the answer. The next lines lead to the answer.
- Each question asks for a thought. The answer does not stand in the text, is no number from the text, does not follow from the last screen and cannot be guessed from the form. The usual mistake leads to another answer. If three things go and three stay, somebody who counts the wrong ones is told to be right. If a figure is there, the question needs it, so the text does not repeat its numbers. Never bend an idea into a count only to get a number.
- Exactly one answer is right. Read each question once as somebody who looks for a second right answer. Name the direction, the starting point, the unit and the form of the answer wherever that decides.
- Everything stays true in the eyes of a strict expert. A simplification says where it holds, such as “in this box”.
- `figure`: a picture that carries information. Add one wherever a picture says it faster than words, in most lessons at least one.

## Kinds of questions

| The learner should | Use |
| --- | --- |
| know a reason or a meaning, decide what to do next | `choices` |
| work out a number or recall one word | `answers` |
| write a formula or a line of a program | `build` |
| work step by step, follow a program, complete a table | `fill` |
| judge several cases, find all places | `tap` with a list |
| find the one place in a picture | `tap` |
| set a state that has a result | `switch` |
| show a place on a line or in a plot | `place` |
| bring steps into their order, each needs the one before it | `order` |
| join what belongs together | `pairs` |

A kind is never there for variety. At most three screens of a lesson have `choices`, and at most one of the kinds `build`, `fill`, `switch`, `place` and `tap` with a list appears in a lesson. The last screen has `choices` only if `can` is a reason or a meaning. Then the case is new, and the wrong choices are true sentences that do not explain it.

- `"choices": [["right", "why"], ["other", "what was mixed up"]]`: two to four. The right one comes first, the app mixes them. Wrong choices are mistakes that people really make, and none of them is silly. Where a rule has a limit, let the learner meet a case where it does not apply. The feedback has at most 25 words and talks only about the matter. For a wrong choice it says what was mixed up or what would have to be true. It never says “wrong” and never praises or blames.
- `"answers": ["8", "eight"]`: a number, a sign or one word that the learner has just met. List other words for the same thing. The app accepts number words, a unit from the question and small slips by itself. A zero at the end only counts if every answer has it: with `["3.0"]` alone nobody gets through with 3, so the question asks for the exact output.
- `"build": ["4", "+", "2", "×", "k"], "as": "math", "spare": [["(4 + 2)", "This pays the 4 coins again for every kilometre."]]`: three to seven tiles in their right order, the app mixes them. `as` is `math`, `code` for one line or `lines` if each tile is a whole line of a program. Up to two `spare` tiles do not belong, each with a sentence for whoever takes it. Never tiles with words of a sentence. A program finds other right orders by itself.
- `"fill": {"head": ["line", "`a`", "`b`"], "rows": [["`a = 3`", "3", "–"], ["`b = a`", "3", ["3"]], ["`a = 5`", ["5"], ["3"]]]}`: a small table. A list is an empty box with its right answers. One or two boxes the first time, never more than four, below a row that is already full. The boxes do not all have the same answer. At most four columns with short texts. `"from": ["<", ">", "="]` offers tiles if the boxes need signs or words instead of numbers.
- `"figure": {...}, "tap": "RINSE"`: the name of one part of the figure on the same screen. With a list such as `"tap": ["rabbit", "mouse"]` the learner taps all parts that fit, and at least one does not. The app says that several may fit, so the question leaves it out. The parts that fit share no word that the others lack. `"from": ["rabbit", "mouse", "owl"]` limits what can be tapped. To judge sentences or cases, use the figure `lines`.
- `"figure": {"kind": "switches", "boxes": [["8", 8], ["4", 4], ["2", 2], ["1", 1]], "total": "sum"}, "switch": 11`: the learner turns boxes on until the result is 11. With an empty `grid` the learner colors squares, and `switch` is their number. Every state with this result is right.
- `"figure": {"kind": "line", "from": 0, "to": 1, "step": 0.5}, "place": {"at": 0.7, "snap": 0.05, "near": 0.05}`: the learner puts a marker. It moves in steps of `snap`, and `near` says how far off still counts. In a `plot` it is `"at": [2, 5], "snap": 1`.
- `"order": ["Boil", "Pour", "Drink"]`: three to five items in their right order. One `spare` item with a sentence may be added.
- `"pairs": [["cup", "tea"], ["plate", "cake"]]`: two to four.

`replies`, for `answers`, `build`, `fill`, `tap` and `place`: what to say to one typical mistake. Give up to two if you can name the thought behind the mistake, else none. `"replies": [["6", "This adds 2 layers. A fold doubles all layers that are there.", "4 + 2"]]`. First what the learner entered, then a sentence of at most 25 words about the thought behind it, without judging. For a wrong number comes the calculation that leads to it, which only a checking program reads. In `build` the entry is a whole wrong line with spaces between its tiles.

## Figures

A figure is data, and the app draws it. Names in it are short, at most 14 characters, plain text without `$`. Add `"mark": ["name"]` to highlight parts.

- `{"kind": "line", "from": 0, "to": 5, "unit": "V", "ranges": [[0, 1, "low"], [4, 5, "high"]], "points": [[4.4, "now"]]}`: a number line.
- `{"kind": "bars", "bars": [["Ana", 2], ["Ben", 6]], "unit": "cups"}`
- `{"kind": "cells", "rows": [["queue", ["Ana", "Ben", "Cem"]]], "below": ["first", "", "last"]}`: boxes in a row, such as a list, a memory or a tape.
- `{"kind": "grid", "rows": 3, "columns": 4, "fill": [["red", 5], ["blue", 2]]}`: small squares that are filled in order, for areas, shares and chances.
- `{"kind": "graph", "edges": [["Ana", "Ben", "3"], ["Ben", "Cem"]], "arrows": true}`: things and their connections, a tree, a network, a chain of steps. The third entry labels the connection.
- `{"kind": "time", "to": 10, "unit": "ms", "rows": [["mail", [[0, 3], [6, 8]]], ["music", [[3, 6]]]]}`: who is active when.
- `{"kind": "wave", "to": 6, "unit": "s", "rows": [["door", [[0, 0], [2, 1], [5, 0]]]], "levels": ["shut", "open"], "points": [[2, "A"]]}`: how a value changes over time. Each pair is a moment and the new value from then on. `points` marks moments. `"slope": true` joins the values with slanted lines instead.
- `{"kind": "plot", "x": ["hours", 0, 6], "y": ["km", 0, 30], "curves": [["5x", "walk"]], "points": [[2, 10, "A"]]}`: a graph of formulas in x with `+ - * / ^`, `sqrt`, `sin`, `cos`, `exp`, `ln`, `abs`. With `"slider": ["a", 0, 3, 1]` the learner can move a number `a` between two limits in steps, and the formulas may use it. A plot needs an earlier lesson that teaches how to read one.
- `{"kind": "draw", "points": {"A": [0, 0], "B": [4, 0], "C": [4, 3], "_h": [2, 0]}, "lines": [["A", "B", "4 m"]], "arrows": [["A", "C", "pull"]], "circles": [["A", 2]], "angles": [["B", "A", "C", "30°"]]}`: a drawing in the plane. A point whose name begins with `_` stays invisible. Use it for ends that need no name.
- `{"kind": "lines", "lines": ["x = 3", "y = x + 1"]}`: a program, a calculation or a few statements line by line. The app shows a number before each line, so use it whenever a question or a solution speaks about line 3. Its parts have the names "1", "2" and so on.
- `{"kind": "switches", "boxes": [["lamp A", 1], ["lamp B", 1]], "rule": "a*b", "total": "room", "levels": ["dark", "light"]}`: two to eight boxes that are off or on, each with a value. The result is the sum of the values that are on, or a formula in a, b, c and d for the first four boxes. `levels` names the results 0, 1 and so on.

`tap` can name a range, a point, a bar, a cell, the name of a row, a node or the number of a line. The name occurs there once.

## What else belongs to a lesson

- `title`: at most 7 plain words that make curious or say what it is about.
- `can`: what the learner can do now, at most 12 words. It completes the sentence “You can …” with a verb and names something that a neighbour would understand.
- `teaches`: each new word with the exact sentence from the screen that explains it.
- `words`: help for words that a screen uses although they were taught long ago or are not quite everyday words. Each gets one sentence of at most 20 words. The learner sees it by tapping the word. A word that the learner has to know for this lesson does not belong here but on a screen. Often this is empty.
- `task` and `solution`: a fresh case that the learner solves alone. Its question has any of the kinds above except `choices`, in the same form as on a screen, with a `figure` if one helps. The case differs from the last screen in what the learner has to think, not only in names, letters or numbers. Everything needed stands in the task, and nobody is asked to type a letter for a choice. `solution` shows the way in two to five short lines, so that somebody who was stuck sees where each number comes from. Its first line is a first step without the answer, as in `why`.
- `reviews`: problems for later days in the same form as the task. They ask for the same idea in a new situation and need a decision, not only the last calculation with other numbers. They need nothing that no screen has shown, not even another form of the same formula. A new lesson gets three, and one of them may have `choices` about a reason. An old lesson gets four larger problems without `choices`. Each of them needs at least three of the small lessons in front of it, and together they need most of them.
- `cards`: three for a new lesson.

An old lesson keeps its `task`, its `solution` and its `cards`. It also keeps its `review`, which the learner gets on a later day. An old lesson without a `task` has `tasks`: the first three follow right after its screens, the others come on later days. Give any of these again only if it breaks a rule of this page, for example an answer that nobody can type, a second right answer, a word or a sign that nobody taught, a solution that skips a step or two facts on one card. Then keep the same decisions and the same facts in the same places and change only the words. `cards` and `tasks` are given again as a whole. The cards of old lessons have no wrong answers yet. So give `cards` again for every old lesson that has a card whose answer nobody can type, and add two wrong answers to each such card.

## Cards

A card asks for one fact that a screen of this lesson taught, and it has one short answer. It is understood on its own among a hundred other cards, so it names its subject and never says “here” or “this example”. The question has at most 18 words, the answer at most 12 and mostly fewer than 8. No lists, no second question, and no question that starts like “Is” or “Does” and wants a yes or no. One card asks for the idea or the word. One gives a tiny concrete case and asks for the result. One asks for a reason or for the usual mistake. If two things are easy to mix up, the question names the feature that tells them apart. No two cards ask for the same thing, and that includes the cards of the old lessons.

The app checks every answer. A number, a sign or one word without a second spelling is typed. “Nothing” has several, such as “none” or “no output”. Every other answer needs two wrong ones as a third entry, about as long as the right one: `["Why is $5 \\times 4$ no power?", "Its factors are not equal.", ["It has only two factors.", "Its factors are too small."]]`. They are mistakes that a learner of this lesson could really make, surely not right, and nobody can tell them from the form.

## Reply

```json
{"lessons": [
  {"id": "new-id", "title": "...", "can": "...", "teaches": {"word": "Exact sentence from a screen."},
   "screens": [{"text": "...", "figure": {}, "ask": "...?", "choices": [["right", "why"], ["other", "what was mixed up"]]}, {"text": "...", "ask": "...?", "answers": ["12"], "why": "First step.\nThe way to the answer."}],
   "lesson": "The idea to keep, at most 35 words.", "words": {},
   "task": "...", "build": ["...", "...", "..."], "as": "math", "solution": "First step.\nThe way to the answer.",
   "reviews": [{"task": "...", "answers": ["..."], "solution": "..."}],
   "cards": [["question?", "word"], ["question?", "Longer answer.", ["Another answer.", "A third answer."]]]},
  {"id": "id-of-an-old-lesson", "can": "...", "teaches": {}, "screens": [], "lesson": "...", "words": {}, "reviews": []}]}
```

The lessons stand in the order in which the learner takes them. New ids are short lowercase words with hyphens. Work out every question, task and review yourself once more before you reply. Then read all lessons once as the learner and look for the first place where you would close the app. Write short sentences without semicolons and without dashes between parts of a sentence. A word, a clue or a sentence that you talk about stands in quotation marks: The clue “left of the last door” fits one car.
