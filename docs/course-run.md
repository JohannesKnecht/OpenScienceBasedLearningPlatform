# Build a whole course

`course_run` turns one course of the catalog into a complete draft. Language models answer request files. Fixed rules check each reply, and the installation checks the result again. Published lessons, IDs and card positions stay as they are.

```sh
python -m osblp.course_run queue content/workspace.json --fields cs math ee
python -m osblp.course_run start /outside/cs-databases content/workspace.json cs-databases
python -m osblp.course_run next /outside/cs-databases
```

`queue` lists the courses that still need a run. The chosen fields come first, then the courses that most others build on. `next` prints the requests that wait for a reply. Give each one to a fresh model run. The [roles](../factory/roles/README.md) say who may do what, and `--batches 5` shares many requests among five runs. Then call `next` again until the draft is ready. A command can do the same without you. It gets the request on standard input and writes the reply file or prints the JSON.

```sh
python -m osblp.course_run run /outside/cs-os /outside/ee-logic --agent 'python factory/claude_agent.py' --jobs 16
```

One call can build several courses. Free places go to whichever course has open requests. An empty file named `stop` in a run folder pauses that course after its running requests. [claude_agent.py](../factory/claude_agent.py) asks the `claude` command without any tools, waits when a usage limit is reached and writes time and cost of each request to `usage.jsonl`. `FACTORY_MODEL` and `FACTORY_EFFORT` choose the model and its effort. `FACTORY_MODEL_WRITE` does so for one stage.

Keep the run folder outside the repository. A stopped run continues where it stood. A changed input gets a new request, and everything that depends on it follows. The run keeps the prompts of its first day in `prompts/`, so several courses can run while the factory improves.

The Clear stage also covers published lessons. It changes only the explaining texts. Tasks, answers, cards and IDs stay. A lesson may show a small table with lines such as `| title | year |`.

A repair can also correct a published lesson. It names the exact old passage and the new one under `corrections`. Answers and cards stay as learners know them.

## Stages

| Stage | Who | What the rules check |
| --- | --- | --- |
| Plan | A planner works backwards from exercises. A separate reviewer looks for missing steps, then the planner corrects the plan. | Known prerequisites, module size, order of the published lessons |
| Glossary | One run fixes each term, its sentence and its first lesson. | One explanation per term, order of the terms |
| Write | One run per module, all at the same time. | Format, cards, glossary sentences before the first use, recalculated answers, repeated tasks, transfer tasks |
| Solve | A separate run per module gets the lessons without answers. | Its answers against the key |
| Repair | The author decides each finding. Changed lessons are solved again, up to three rounds. | The same as for writing, a decision per finding |
| Final | One run writes the closing problem and a separate one checks it. | Four parts, known lessons |
| Read | A run plays a beginner who reads each lesson once and names every place that is hard to follow. | One report per lesson |
| Clear | An author rewrites introduction, rule and example with this report. The introduction starts with a tiny concrete case and names one idea at a time. A separate run then solves the tasks again. | Kept terms and quoted sentences, length, small tables |
| Terms | A separate run lists the terms. Rules point to the glossary. Another run settles the rest and closes gaps. Each term is explained once, where the course first needs it. | The rules for [term records](term-extraction.md) |
| Names | One run names the step of each lesson that has no new term yet. | A new name, an explaining sentence, no earlier use |

`python -m osblp.course_run links DIR` checks that the source article of each new lesson exists. Models recall such titles from memory.

A point that stays open after the last round lands in `open.json`. Read that file and a sample of the lessons before you install the draft with the printed `course_extend apply` command.

## Change the method

The prompts are in [factory/prompts](../factory/prompts/). The planning prompt comes from the [scaffolding study](studies/scaffolding/README.md). The [first full course](studies/first-full-course/README.md) shows what each check found and how the lessons became easier to read. Test a change on two subjects, compare it with the current version and add the result to a study.
