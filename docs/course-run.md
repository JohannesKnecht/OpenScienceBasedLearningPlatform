# Build a whole course

`course_run` turns one course of the catalog into a complete draft. Language models answer request files. Fixed rules check each reply, and the installation checks the result again. Published lessons, IDs and card positions stay as they are.

```sh
python -m osblp.course_run queue content/workspace.json --fields cs math ee
python -m osblp.course_run start /outside/cs-databases content/workspace.json cs-databases
python -m osblp.course_run next /outside/cs-databases
```

`queue` lists the courses that still need a run. The chosen fields come first, then the courses that most others build on. `start --size 60` plans a round of about 60 lessons instead of the whole subject. It covers fewer topics with the same small steps, and a later round can go on from there. `next` prints the requests that wait for a reply. Give each one to a fresh model run. The [roles](../factory/roles/README.md) say who may do what, and `--batches 5` shares many requests among five runs. Then call `next` again until the draft is ready. A command can do the same without you. It gets the request on standard input and writes the reply file or prints the JSON.

```sh
python -m osblp.course_run run /outside/cs-os /outside/ee-logic --agent 'python factory/claude_agent.py' --jobs 16
```

One call can build several courses. Free places go to the first course that has open requests. After each reply a process of its own reads the course again, so a newer version of the factory takes effect at once. An empty file named `stop` in a run folder pauses that course after its running requests. [claude_agent.py](../factory/claude_agent.py) asks the `claude` command without any tools, waits when a usage limit is reached and writes time and cost of each request to `usage.jsonl`. A file `pace` next to the run folders spreads the cost. With `50` in it, all runs together spend about 50 dollars per hour. With the word `limits`, they follow the report on the usage limits of the account that comes with every reply. They then spread the limit of five hours evenly and always leave a part of it for other work. `FACTORY_MODEL` and `FACTORY_EFFORT` choose the model and its effort. `FACTORY_MODEL_WRITE` does so for one stage and `FACTORY_MODEL_FIX` for requests that only correct a refused reply. A study shows [which model suits which stage](studies/first-reader/README.md#which-model-for-which-stage).

### A line of courses

```sh
python -m osblp.course_run line /outside/list.txt /outside/runs content/workspace.json \
  --agent 'python factory/claude_agent.py' --courses 8 --jobs 10
```

`line` works through a list without you. Each line names a course and, if you want, its size, the word `de` for a translation or the word `join`:

```
cs-automata 60
cs-os de
cs-os join
```

`join` improves a course that is already published. It takes out explanations that nobody needs, gives the others their place and lets the last readers go through all lessons. Install its draft like every other one and translate the course again.

It keeps the given number of courses under way and starts the next one as soon as another is ready. You can change the list at any time. After an interruption the same command goes on where it stood. Each run gets its own copy of the banks under `runs/banks/`, so you can install finished courses meanwhile. A finished run is skipped, so move its folder away to order the course again.

Keep the run folder outside the repository. A stopped run continues where it stood. A changed input gets a new request, and everything that depends on it follows. The run keeps the prompts of its first day in `prompts/`, so several courses can run while the factory improves.

The Mend stage also covers published lessons. Their titles, answers, reviews and IDs stay. A card keeps its place and its meaning, but it may get a clearer wording. A lesson may show a small table with lines such as `| title | year |` and a program between two lines of three backticks.

An accepted reply stays accepted if a rule changes later. Its mark lies in `accepted/`. Delete the mark to have the reply checked again.

To correct a draft, a model may print only the changed fields with their places. The request shows a real place of this draft as an example. If a reply names a list that the draft does not have, the ID of the lesson tells where the change belongs. A field that nobody expects goes back to the author, so no repair gets lost.

A reply that breaks a rule goes back with the list of faults, up to five times. Then a step that writes a course stops and asks for a look. A step that only improves a text keeps what fits the rules, leaves the rest as it was and notes the lesson in `open.json`.

## Stages

| Stage | Who | What the rules check |
| --- | --- | --- |
| Plan | A planner works backwards from exercises. A separate reviewer looks for missing steps, then the planner corrects the plan. | Known prerequisites, module size, order of the published lessons |
| Glossary | One run fixes each term, its sentence and its first lesson. | One explanation per term, order of the terms |
| Write | One run per module, all at the same time. It writes the tasks, the guided example and the cards. For the explanation it only notes the facts. | Format, cards, recalculated answers, repeated tasks, transfer tasks |
| Review | A separate run per module gets the lessons without answers. It solves all tasks and looks for errors. Then it writes the introduction and the explanation for a beginner. A [study](studies/facts-first/README.md) shows why the author does not do this. | Its answers against the key. Every new lesson has its texts. They keep every rule for texts, or the author gets them with the reason |
| Mend | The author gets the disputed answers, the errors and the texts that broke a rule, decides each finding and changes only these passages. Changed lessons are solved again, up to three rounds. | Glossary sentences before the first use, a decision per finding, kept terms and quoted sentences, the rules for writing |
| Final | One run writes the closing problem and a separate one checks it. | Four parts, known lessons |
| Cards | Another course may have published the same card question while this one was written. The author then asks for the same fact in another way. | No question stands twice in the library |
| Terms | A separate run lists the terms. Rules point to the glossary and to the clearest explanations in earlier lessons. Another run settles the rest and closes the gaps that would stop a reader. A [study](studies/needed-explanations/README.md) shows how few these are. Each term is explained once, where the course first needs it. | The rules for [term records](term-extraction.md) |
| Names | One run names the step of each lesson that has no new term yet. | A new name, an explaining sentence, no earlier use |
| Join | The author gives each explanation that stands alone at the end of an introduction its place in the example or in the text. An explanation that the learner already met in an earlier lesson goes. A [study](studies/joined-explanations/README.md) shows why. In a published course another run first names the explanations that this reader does not need, and rules take them out. | Every other sentence of a term, number, formula and program is still there. No word comes before its explanation |
| Trial | The draft is installed on a copy. The author of a module removes what this shows, such as a word that only a later lesson explains. If a repair drops or moves the sentence that explains a term, a rule points the term record to the sentence that explains it now. | Everything that `course_extend check` tests |
| Proofread | A fresh reader goes through all finished lessons, four at a time, calculates everything and proposes exact corrections. A separate run tries to refute each one. Then the changed lessons are read once more. A [study](studies/last-readers/README.md) compares eight readers. | Each correction fits its text and keeps every rule, or the author gets it. Then the trial follows again |
| Layout | A rule divides each paragraph of more than 90 words between two sentences near its middle. A phone shows such a paragraph as a wall of words. | No word changes, and a sentence that explains a term stays whole |

`python -m osblp.course_run links DIR` checks that the source article of each new lesson exists. Models recall such titles from memory.

A point that stays open after the last round lands in `open.json`, and `proofread.json` lists what the last readers found. Read both files and a few lessons before you install the draft with the printed `course_extend apply` command.

## German

Install the English draft first. Then [translate the new texts](translation.md) with the same command and a second folder.

## Change the method

The prompts are in [factory/prompts](../factory/prompts/). The planning prompt comes from the [scaffolding study](studies/scaffolding/README.md). The [first full course](studies/first-full-course/README.md) shows what each check found. The [first reader](studies/first-reader/README.md) compares three ways to get clear lessons and what they cost. [Facts first](studies/facts-first/README.md) saves the text that nobody keeps. Test a change on two subjects, compare it with the current version and add the result to a study.
