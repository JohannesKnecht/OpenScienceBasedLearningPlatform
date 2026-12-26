# <img src="frontend/src/assets/osblp.svg" width="38" alt=""> Open Science Based Learning Platform

**[Open the learning platform](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/learn)** in your browser or **[save the complete app](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/backup)** to study offline. All courses, flashcards and exercises work without an account or a server. You can [download or share your progress](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/backup) and continue on another device.

**Auf Deutsch lernen:** The switch **EN | DE** at the top right shows the app and the translated courses in German. Your progress stays the same. A course that is not translated yet keeps its English texts.

*Note: This is an open project. I built it from the ground up for schools and universities. Teachers, students and institutions are welcome to use it in their classes and courses.*

*I generated the learning materials with large language models (LLMs). I took care to avoid copyright infringement, but I cannot guarantee that the materials are free of copyright issues or that they are factually correct. Please review them before using them in class.*

## The learning science behind OSBLP

**What helps someone remember an idea, use it without help and recognise it in a new problem weeks later?** I built OSBLP around that question. Each part of a round follows from a learning principle.

| Learning principle | Why it matters | How it shapes the app |
| --- | --- | --- |
| **Retrieval practice** | Recognising an answer can feel like knowing it. Trying to produce it from memory reveals what you can actually recall. | A round starts with questions about earlier lessons. You answer before you see anything. |
| **Spaced repetition** | A gap between attempts gives you practice retrieving an idea after it has started to fade. | Each lesson has one date for its next question. A right answer doubles the time until then. |
| **Cognitive load reduction** | Beginners can lose track of a new idea when too many unfamiliar steps compete for attention. | In guided examples, predict one move at a time and see why it works. Then put the example away. |
| **Prior knowledge** | A missing earlier skill can make a new explanation hard to follow. | A shared [knowledge graph](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/graph) connects ideas across subjects. Authors check where each required term first gets explained. |
| **Mastery learning** | Feedback is most useful when you can act on it before moving on. | Practise, correct mistakes and solve a problem alone. If many earlier questions wait, nothing new comes until you have caught up. |
| **Interleaving** | Mixing related problems can help you learn which method to choose. | Challenges combine skills. You can also rotate among several courses in one study plan. |
| **Transfer** | Knowing a familiar example leaves an open question. Can you spot the same idea in a different setting? | Try an unfamiliar application and explain your reasoning before opening the solution. |

### How the principles work together

Suppose a photograph shrinks from 100 pixels to 80. Will enlarging it by 20% restore its width? You need 20 pixels, but the base is now 80. It takes a **25%** increase.

**You can get the flashcard right and the problem wrong.** So problems and cards take turns, and each date brings another question about the same lesson. If dividing 20 by 80 is the obstacle, the graph can take you back to division. Later, try the idea with a price instead of a photograph. Can you still identify the base?

[Try the interactive guide](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/method) · [See the research and its limits](#what-the-evidence-supports) · [Choose courses](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses)

I use the same principles to [build and review courses](docs/lesson-evaluation.md). An author can trace a difficult step to its first explanation, check for a direct recall question and give a separate solver an unfamiliar problem without the answer key.

**Going offline?** Open the **Menu** and choose **Save my progress**. Once you see *Ready offline*, the app, your study plan and the courses you have started work without a connection in the same browser as long as it keeps the saved data. You can also choose **Download offline app**, with your courses or with all of them, and open the HTML file directly in a browser.

**Taking your progress with you?** The app file contains no personal history. Save a separate JSON backup and import it in the new copy. From the website you can also create a transfer link or a QR code for a short link. Keep backups private. Anyone with the file or link can read your progress.

## Try a lesson in 30 seconds

The first computer science lesson starts with a lamp. Run `ON` and it lights up. Run `OFF` and it goes dark. **The instruction is what you give the machine. The light is the result you observe.**

Now try the same idea on a different machine. A stamp machine starts with a blank page. `STAMP` adds a star. `CLEAR` erases the entire page.

> The machine runs `STAMP → CLEAR → STAMP → STAMP`. How many stars are on the page? What changes if you move `CLEAR` to the end?

<details>
<summary>Check your prediction</summary>

The page goes from blank to ★, back to blank, then to ★ and finally ★★. **Two stars remain.** Moving `CLEAR` to the end leaves the page blank.

Both programs use the same four instructions. Changing their order changes the result. You have just traced a program without needing to know any Python syntax.

</details>

## Learning stats

The start page shows your completed lessons, learning days and activity over the last seven days. Choose **View calendar** or **Menu → Learning stats** to see a month at a time and practise skills you have already learned. A day begins at 4 am local time. If an old backup has no dates, the calendar cannot place those lessons on particular days.

## How a round works

Open **Today** and choose **Start**. A round has a few questions about earlier lessons and then usually one new lesson. After each round you decide whether to go on or to stop for today.

| Part | What you do | What the platform does |
| --- | --- | --- |
| **Questions about earlier lessons** | Solve a problem or answer a card without looking anything up. Each date brings another question about the lesson. | The first try counts. A right answer doubles the days until the next date. After a miss you see the way to the answer, and another question follows later in the round. The next date is tomorrow. |
| **One new lesson** | Take small steps, do something on each screen and solve a problem alone at the end. | The first question about it comes the next day. |
| **A lesson that is gone** | After two misses in a row go through a small lesson again. The longer lessons only get a link. | Each miss lets the gaps of this lesson grow a little slower from then on. After a third miss in a row it rests for two weeks. |

If more than five questions wait, the round has only questions, at most eight. The next lessons build on the earlier ones, so it pays to catch up first. After three rounds without a lesson something new comes all the same, unless many answers were wrong. After six rounds it comes in any case. After a week or more away, the round starts with things that you know well. A [comparison with simulated learners](docs/studies/daily-round/README.md) led to these numbers.

**[Try the interactive guide](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/method)** and see when the questions about a lesson would come back. It leaves your learning record untouched.

A card asks **“What is a computer?”** Its entire answer is **“A machine that follows steps to process information.”** The lamp experiment belongs in the lesson. The stamp machine asks you to apply the idea in a new setting. Keeping these separate makes it clear what each question checks.

**Remembering a definition and applying it are separate achievements.** Knowing a card cannot unlock a lesson. A hint can help you understand a worked example, but the practice questions still ask you to solve a problem independently.

## See what you can do

Choose **Menu → Courses** at any time outside a lesson. On your first visit, **Choose a course** on the start page also opens the catalog. Search for a course and use **Add course** in the list or **Add to study plan** on the course page.

After your first lesson, the app has three tabs. **Today** starts the next round. **Courses** opens the same catalog. **What I can do** lists what you have learned in short sentences, the newest first. The small lessons of a finished topic share one sentence.

Tap on a sentence to try it again. You get one problem after another and stop whenever you like. A right answer does not move the next date, unless a question about the lesson was due anyway. After a miss the next question comes tomorrow. Only a lesson that you have missed three times in a row rests for two weeks.

The page also counts your lessons and the days on which you have learned. A day off takes nothing away.

## If you know a part already

Every course starts from nothing. If you know the first topics, choose **I know some of this**. At most eight problems show where the new things begin, and you decide whether to start there, earlier or later. Then at most one question a day checks the topics that you have skipped. If you miss it, you go through that topic step by step. A [comparison with simulated learners](docs/studies/find-the-place/README.md) chose these rules. Where a topic already has small lessons, you can also skip it or one of its lessons on the spot: solve the problem and go on.

## Studying more than one subject

You can start without choosing anything. The app then begins with computer science and stays with a course until you have finished it. If a course needs something from another subject, that comes first, and the app tells you what you need it for. You can look into other subjects at any time. After three lessons in a row elsewhere, the app goes on there.

Or make your own plan with **Add course** or with an entire program. For example, combine computer science and biology. Then you finish the topic that you have begun, and the subject that waited longest gets the next turn. This is a form of **interleaving**. The questions of a round come from all subjects. If courses share a prerequisite, you learn it once.

An open round waits for you until the next morning, also after a reload. If you remove a course from your plan, your finished lessons and their dates stay. You can look into every course at any time.

## Why the learning path crosses courses

Imagine you want to design a sensor input. The output voltage looks right on paper, but connecting a meter changes it. Why?

A meter draws current. To predict its effect, you need to understand both how a voltage divider works and what happens when two branches share a voltage. Later, adding a capacitor brings in ideas from physics and calculus.

```mermaid
flowchart TD
    A[Voltage division] --> C[Loading a divider]
    B[Parallel branches] --> C
    C --> D[Equivalent source]
    D --> G[RC step response]
    E[Physics · Capacitor continuity] --> G
    F[Math · Exponential relaxation] --> G
```

These arrows are actual prerequisite links in [Electrical Engineering I](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/graph?course=electrical-engineering&lesson=ee-rc). Choose **Connections** to inspect what a skill depends on and where you will use it next. Adding a lesson includes its prerequisites, even when they belong to another subject.

**Map** shows the whole catalog. Drag the miniature map below it to travel between courses. **Path** isolates all the skills leading to your selection. Use the arrow keys to explore, then press Enter to inspect a lesson. On a phone, expand the map and pinch to zoom. Copy the address to share a lesson, or use Back to retrace your steps.

## How the NLP prerequisite check works

Suppose a circuit problem asks for the voltage **one time constant later**. The circuit might be simple, but where did the learner encounter a *time constant*?

1. **Find the definition.** The [glossary](content/engineering/concepts.json) links the term to a specific definition in *Exponential relaxation*, a maths lesson. Each glossary entry can include aliases.
2. **Follow the arrows backwards.** For each lesson, the checker collects the concepts taught by its direct and indirect prerequisites, including lessons in other courses. It adds declared entry knowledge and processes local definitions in reading order. An unrelated lesson elsewhere in the catalogue cannot supply the term.
3. **Read the actual questions.** The checker searches explanations, worked steps, answer options, feedback and written questions as well as definitions. For a transfer challenge, it uses only the paths to that challenge’s target skills.
4. **Investigate gaps.** In a [test copy](python/test_course_quality.py), removing the arrow from *Exponential relaxation* to *RC step response* flags “time constant” in the example and the written question. An author can restore a necessary prerequisite, explain the idea on the spot or rewrite the question.

Every field also has [teaching passages](content/terminology.json) tied to a specific point on its learning path. For example, [Data Structures](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/module/cs-structures) explains a slot and its index before asking you to trace a queue. Moving that explanation after the question breaks the build. The same check includes flashcards, alternative review tasks, solutions and final problems.

New and changed lessons also carry a [term record](docs/term-extraction.md). A language model reads the lesson once and copies the sentence that explains each technical term. A second run looks up the rest in earlier lessons. The build then checks the stored sentences with fixed rules and rejects a changed lesson without a new record. A [comparison on 30 lessons](docs/studies/term-extraction/README.md) led to this method. These checks cannot establish whether a derivation is sound or a learner knows how to use a formula. [Read the review procedure](docs/course-quality.md#check-each-first-use).

## Browse everything in a course

Open a course title to explore all its lessons, flashcards, exercises and worked solutions. Use the four tabs to browse lessons, exercises, flashcards and challenges. Search in the first three tabs and choose **Expand all** to read matching lessons together. A time with a tilde is a rough estimate for a first attempt. Try recalling each answer before you open it. For example, [preview the cards on dictionaries](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/computer-science?lesson=dictionaries). You can also [browse the Calculus I challenges](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/calculus?view=challenges) and expand any solution. No prerequisite applies while browsing. Only a solved lesson gets a date for later questions. In the [module graph](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/graph?field=field-me), select a topic to see what it builds on and where it leads.

## What can I study?

Search the full catalog in **Courses** or choose one of 13 university programs or School · K–12. Each university plan starts at Semester 1. Pick any combination across fields. If you finish Calculus I while studying physics, that progress carries over to engineering.

| Study program | Examples of courses |
| --- | --- |
| [Computer Science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-cs) | Introduction to Computer Science, Discrete Mathematics, Linear Algebra I, Calculus I, Machine Learning, Artificial Intelligence |
| [Mathematics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-math) | School Mathematics, Discrete Mathematics, Calculus I, Linear Algebra I |
| [Physics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-physics) | Calculus I, Mechanics, Measurement and Statistics, Fields |
| [Electrical Engineering](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-ee) | Calculus I, Engineering Mathematics, Fields, Electrical Engineering I, Measurement and Statistics |
| [Mechanical Engineering](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-me) | Mechanics, Calculus I, Engineering Mathematics, Measurement and Statistics, Linear Algebra I, Electrical Engineering I |
| [Chemistry](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-chem) | Introduction to Chemistry, Measurement and Statistics, Calculus I |
| [Biology](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-bio) | Introduction to Biology, Introduction to Chemistry, Measurement and Statistics |
| [Medicine](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-med) | Introduction to Biology, Human Anatomy I, Introduction to Chemistry, Introduction to Medicine, Measurement and Statistics |
| [Civil Engineering](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-civil) | Introduction to Civil Engineering, Measurement and Statistics, Engineering Mathematics, Calculus I, Mechanics, Introduction to Chemistry, Linear Algebra I |
| [Materials Science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-materials) | Materials Science I, Measurement and Statistics, Introduction to Chemistry, Calculus I, Mechanics, Fields, Linear Algebra I |
| [Statistics and Data Science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-data) | Data Science I, Measurement and Statistics, Discrete Mathematics, Calculus I, Introduction to Computer Science, Linear Algebra I, Machine Learning |
| [Economics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-economics) | Principles of Economics, Measurement and Statistics, School Mathematics, Calculus I, Introduction to Computer Science, Linear Algebra I |
| [Psychology](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-psychology) | Introduction to Psychology, Measurement and Statistics, School Mathematics, Introduction to Biology, Human Anatomy I, Discrete Mathematics |

### What do I need to know to start?

You only need to read everyday language. Each lesson should use nothing but what earlier lessons have taught, counting and calculating included. Many older lessons do not reach this goal yet. They still expect adding, subtracting and the small times tables, and small lessons replace them course by course. [School · K–12](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-school) also offers earlier counting practice. School grades and university semesters are suggestions.

Try adding [Introduction to Biology](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/biology). A toy duck moves, a tree stays put. Which is alive? The path starts with signs of life. It brings in a ruler before comparing the sizes of living things, then builds up to cells and membranes. Geometry and ratios arrive when a later lesson uses them.

| Choose a school course | Follow the idea |
| --- | --- |
| [Mathematics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-math) | From counting and sharing to signed arithmetic, equations, functions and slopes |
| [Geometry](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-geometry) | From left and right to a map drawn to scale |
| [Measurement and Data](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-measurement) | From a ruler and a tally to fair comparisons and units |
| [Biology](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-life) | From living things to organ systems, inheritance and selection |
| [Chemistry](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-matter) | From materials and mixtures to atoms and balanced equations |
| [Physics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-physics) | From a moving train to forces, energy, waves and electric circuits |
| [People, Choices and Evidence](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/school-society) | From a trade to a budget, an observation and a testable claim |

The build checks [each independent starting point and selected paths](content/starting-points.json) in every field. Removing the lesson on grids from the path to coordinates, for example, breaks the build. These checks cover known dependencies. They cannot establish that a young reader will understand every sentence or that the courses cover an entire degree.

### Two ways to study intelligent systems

In [Machine Learning](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/machine-learning), predict a value from observations, fit a model and test it on unfamiliar data. In the [owl call lab](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/lab/machine-learning), only four of 24 recordings contain an owl call. Change the detection threshold. Which setting would you use if missing a call cost eight times as much as checking a false alarm?

The neural network lessons ask you to predict what changes when you alter one part of a model. Each calculation fits on a phone. Try one before opening the worked solution.

| Model | What you work out |
| --- | --- |
| [Convolutional neural network (CNN)](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/machine-learning?lesson=ml-local-filter) | Slide a filter across several channels. Would flipping it change the feature it detects? |
| [Recurrent neural network (RNN)](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/machine-learning?lesson=ml-bptt) | Trace a gradient through two time steps. Where does the same weight contribute twice? |
| [Long short-term memory (LSTM)](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/machine-learning?lesson=ml-lstm) | Update the cell and its visible output separately. Can a memory survive without affecting the current output? |
| [Transformer](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/machine-learning?lesson=ml-transformer) | Trace both residual connections and determine which tokens can influence a prediction. What would let the answer leak in? |

In [Artificial Intelligence](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/artificial-intelligence), plan a journey with a single-use ticket, find a move against a careful opponent and decide how much a telescope operator should pay for a weather forecast. Then compare planning from known probabilities with learning from experience. In [Q-learning](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/artificial-intelligence?lesson=ai-rl-qlearning), work out which estimate changes after one move and why the best available next action matters even if you choose a different one.

### Five questions to investigate

- [Civil engineering](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/civil-engineering) — How deep can a trench be if the crew must stay within a limit on excavated material?
- [Materials science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/materials-science) — Which available section meets both a stress limit and a stretch limit?
- [Data science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/data-science) — Can repeated visits by one person change what a sample says about a population?
- [Economics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/economics) — When does one more delivery cost more than it adds?
- [Psychology](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/psychology) — Can a study distinguish the effect of a teaching method from extra time spent practising?

### Exploring a study program

Choose a field to see its courses, search lesson titles and inspect prerequisite connections. The semester labels suggest an order. You can start with one topic or combine subjects. Medicine uses preclinical, clinical and practical-year themes with fictional cases.

In a guided lesson you first learn what the rule means. Then you can predict each move, reveal its explanation and check the result in a different way. Put the example away to try a fresh problem. When you return for review, the reasoning stays hidden until you answer. In the course browser you can inspect every step at once.

In [Data Structures](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/module/cs-structures), trace a queue as storage wraps, repair a hash table after deleting a key and design a dispatcher that can cancel a job by ID. Open **Lessons**, **Exercises**, **Flashcards** or **Case study** without joining the course. The original cases keep their links, progress and review histories.

[K–12 mathematics](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses?field=field-school) starts with counting and ends with calculus and statistical inference. All 13 university fields have course sequences with worked examples, recall cards, exercises and closing cases. Open **Prerequisites** inside a course to add its full path. Choose **Add to study plan** to study it on its own if you already know the foundations.

To improve a course, I start by writing down decisions a student should be able to make. In [Linear Algebra II](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/module/math-projection), one such decision is how to fit inconsistent observations. [Course Lab](docs/topic-to-course.md#measure-a-revision) checks whether the planned steps have a term introduction, an explanation with guided steps, separate review questions and a related transfer problem. The same process applies to other subjects.

For an example, open [Statistical Learning Theory](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/module/cs-statistical-learning). Choose a lesson, read the idea and work through the example. Hide the steps and try to explain each one before revealing it. Later, the review asks a different question without showing the example. You can compare the problems in the **Exercises** tab.

A second pass checks whether a question makes sense on its own. In [Numerical Analysis](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/courses/module/math-numerics), adding a multiple of a row and subtracting a multiple can perform the same operation with opposite signs. The review question specifies the operation so two correct methods lead to the same answer. The [authoring guide](docs/course-quality.md#4-check-the-answers-independently) explains how to check exercises without seeing their answer keys.

The courses vary in depth. Their labels describe suggested study stages. A short sequence of examples cannot certify a degree, examination readiness, laboratory competence or clinical training.

## From practice to independent work

In **Courses**, choose **Try a challenge**. Make a prediction, work through the problem on paper or in code, then reveal the worked checks. The **Final problem** combines several skills. Reveal one solution at a time and score your reasoning. This self-assessment leaves your mastery record unchanged.

For example, the prototype in Electrical Engineering I delivers 10 W to a heater. Can a different choice of components guarantee at least 4 W in **every** unit that leaves the factory?

<details>
<summary>Why a successful prototype can still fail</summary>

Component tolerances can move the circuit away from resonance. Even the best choice of nominal capacitance leaves a worst-case reactance magnitude of 14 Ω. With a 10 V RMS supply, the guaranteed power is at most `100R / (R² + 196)` watts for a resistance of `R` ohms. Since `(R − 14)² ≥ 0`, that expression cannot exceed `100 / 28 ≈ 3.57 W`. Changing the resistor alone cannot meet the specification. The last part asks which designs work if the capacitor tolerance tightens.

</details>

For a longer investigation, [build a campus route planner](examples/transit/README.md), [test a design in the sensor lab](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/lab/electrical-engineering) or use the [engineering problem sheets](examples/engineering/README.md) to check assumptions, derivations, units and independent verification.

## What the evidence supports

[Roediger and Karpicke (2006)](https://pubmed.ncbi.nlm.nih.gov/16507066/) found that students who practised retrieving passages remembered more on delayed tests than students who reread them. [Cepeda and colleagues (2006)](https://pubmed.ncbi.nlm.nih.gov/16719566/) found that the benefit of spacing study sessions depends partly on how long learners need to retain the material.

[Research on cognitive load](https://doi.org/10.1207/s15516709cog1202_4) helps explain why a novice can get lost searching for a solution. [Sweller and Cooper (1985)](https://doi.org/10.1207/s1532690xci0201_3) studied how worked examples helped beginners learn algebra. A [meta-analysis of interleaving](https://doi.org/10.1037/bul0000209) found that the benefit depends on the materials and how similar they are. Deliberately contrasting two easy-to-confuse methods is a different task from alternating biology and mathematics to keep both courses moving.

[Research on prior knowledge](https://doi.org/10.1080/00461520.2021.1939700) motivates checking what a lesson assumes. The knowledge graph is how I represent those assumptions. [Kulik, Kulik and Bangert-Drowns (1990)](https://doi.org/10.3102/00346543060002265) found benefits across mastery learning programs, with results varying by subject and procedure.

[Research on transfer](https://doi.org/10.1037/bul0000151) also shows that the benefits of retrieval practice vary when the final task changes. That’s why I want to know whether a student can solve a **new** problem **after a delay**. The precise combination of techniques, dates and round sizes in OSBLP still needs evaluation with learners.

## FAQ

### Why combine these principles?

Spaced repetition addresses **when** to practise. Retrieval practice determines **what you do** when an idea returns. Cognitive load guides **how much to introduce at once**. The knowledge graph helps identify **what comes first**. Mastery checks ask **when to move on**. Interleaving and transfer test **which method to use** when a problem gives you fewer clues.

### Why keep flashcards if the goal is solving unfamiliar problems?

A short question makes it easy to isolate a missing fact. If “What is the percentage base?” is easy but the photograph is hard, work on identifying the base. When the fact itself is missing, one short question brings it back without a repetition of the entire lesson.

### How do I know if I’m getting better?

Compare the first answer you give without help with what you can do several days later. Try a challenge before opening its solution. Explain the decision that connects the problem to the method. The app can check many short answers automatically. You still need to judge a longer argument or ask someone to review it.

### Does the app cover my entire degree?

Coverage varies by course. The [coverage inventory](docs/teaching-coverage.md) shows which lessons have a recorded introduction, guided example, separate review and explicit application. It cannot detect every missing topic or replace a university’s assessment. Use your program’s required outcomes and unfamiliar problems as independent checks.

### Can a teacher inspect the material before using it?

Yes. Open **Courses** and select a title. Browse its lessons, flashcards, exercises and solutions without adding it to a plan. The page **Why the app works this way** in the menu also includes an interactive example. The public app keeps your learning history on your device.

## Technical details

The browser app runs on GitHub Pages. A Python toolkit builds the shared knowledge graph and checks course content before publication.

**[Read the technical README](docs/README.md)** for setup, tests, course authoring, content checks, backups and integration.
