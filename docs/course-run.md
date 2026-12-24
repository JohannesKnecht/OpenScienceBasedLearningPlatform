# Build a whole course

`course_run` turns one course of the catalog into a complete draft. Language models answer request files. Fixed rules check each reply, and the installation checks the result again. Published lessons, IDs and card positions stay as they are.

```sh
python -m osblp.course_run start /outside/cs-databases content/workspace.json cs-databases
python -m osblp.course_run next /outside/cs-databases
```

`next` prints the requests that wait for a reply. Give each one to a fresh model run with the words "Read this file and do what it says". Then call `next` again until the draft is ready. A command can do the same without you. It gets the request on standard input and writes the reply file or prints the JSON.

```sh
python -m osblp.course_run run /outside/cs-databases --agent 'your-model-command' --jobs 4
```

Keep the run folder outside the repository. A stopped run continues where it stood. A changed prompt or input gets a new request, and everything that depends on it follows.

## Stages

| Stage | Who | What the rules check |
| --- | --- | --- |
| Plan | A planner works backwards from exercises. A separate reviewer looks for missing steps, then the planner corrects the plan. | Known prerequisites, module size, order of the published lessons |
| Glossary | One run fixes each term, its sentence and its first lesson. | One explanation per term, order of the terms |
| Write | One run per module, all at the same time. | Format, cards, glossary sentences before the first use, recalculated answers, repeated tasks, transfer tasks |
| Solve | A separate run per module gets the lessons without answers. | Its answers against the key |
| Repair | The author decides each finding. Changed lessons are solved again, up to three rounds. | The same as for writing, a decision per finding |
| Final | One run writes the closing problem and a separate one checks it. | Four parts, known lessons |
| Terms | A separate run lists the terms. Rules point to the glossary. Another run settles the rest and closes gaps. | The rules for [term records](term-extraction.md) |

A point that stays open after the last round lands in `open.json`. Read that file and a sample of the lessons before you install the draft with the printed `course_extend apply` command.

## Change the method

The prompts are in [factory/prompts](../factory/prompts/). The planning prompt comes from the [scaffolding study](studies/scaffolding/README.md). Test a change on two subjects, compare it with the current version and add the result to a study.
