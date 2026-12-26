# One date per lesson and short rounds

A learner should use the app for a few minutes every day for years. The app before gave each card and each problem its own date and asked all of them before the next lesson. A lesson with three cards and one problem came back on up to four dates. After a holiday a pile waited. This study asks whether one date per lesson and small rounds keep as much knowledge, and which numbers they need.

## Method

The [learning lab](../../../frontend/scripts/learning-lab.mjs) lets simulated learners use the app every day for the same number of minutes. A lesson takes four minutes, a problem 45 to 75 seconds and a card 12 to 25 seconds. A card trains only a third of an idea.

**Lessons build on each other.** Each new lesson needs up to three earlier ideas: the one before it, another one of its topic and one of an earlier topic. If the learner has forgotten one of them, the lesson takes a minute longer and the new idea holds only 60 percent as long.

**The measure is what somebody can do.** A task needs its own idea and the ideas below it. We count the tasks that a learner can solve, at the end and 90 days later. Our first measure was the sum of all chances to remember an idea. By this measure it was best to ask no questions at all and to rush through new lessons. A learner like this knows a bit of everything and can solve hardly any task, so we dropped it.

**Three laws of memory** keep a rule from winning only because it fits one formula.

| Law | What it says |
| --- | --- |
| measured | The usual formula of spaced repetition. Its numbers come from many real reviews |
| steep | Whatever nobody asks about is soon gone for good |
| doubling | A right answer only doubles the time, however long the learner waited |

No law is neutral. The usual scheduler is built on the first one, and the rule of the app fits the third one. So the results below also show each law on its own.

**Four groups of settings.** Twenty settings chose the rules: 7 or 20 minutes a day, one or two years, average and slower learners, all three laws. Another 36 settings with other learners, other cards and lessons that do not build on each other stayed out of this choice. Eight settings contain a break of 60 days. In the last eight a right answer helps only 25 or 40 percent as much as usual. We call them slow learners.

Each number is the mean of six simulated learners per setting. Two more sets of six moved the means by about one percent, and for slow learners by up to five. So differences under two percent say nothing, and for slow learners the limit is higher.

## The first plan failed

Our first plan was a round with three questions on fixed days (1, 4, 14, 45, 150, 450, 900) and always a new lesson. It is simple, and something new comes every day. In the long run it was worse than the old way. Hundreds of ideas waited for a question, the next lessons stood on forgotten ground, and only 57 percent of the first tries were right.

Three changes repaired it.

1. **A lesson comes only while few questions wait.** This single change brought the largest gain.
2. **Smaller gaps.** A right answer doubles the gap. The fixed days had tripled it.
3. **The app remembers misses.** Each miss lets the gaps of this idea grow a little slower for good.

## Result

The table shows the tasks that a learner can solve 90 days after the end, as a share of the best way in each setting.

| Way | Chosen settings | Worst case | Held out settings | Worst case | With a break | Slow learners | Right first tries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Rounds of the app** | **99 %** | **94 %** | **95 %** | **73 %** | 95 % | **98 %** | 91 % |
| The same rounds with the usual scheduler | 94 % | 63 % | 92 % | 48 % | **100 %** | 93 % | 89 % |
| A date for each card and problem | 68 % | 44 % | 66 % | 4 % | 73 % | 51 % | 89 % |
| The first plan | 47 % | 0 % | 47 % | 1 % | 59 % | 52 % | 57 % |
| Only new lessons | 22 % | 0 % | 24 % | 0 % | 27 % | 36 % | – |

One date per lesson keeps much more than one date per card in the same time.

**Our rule is simple and not the best everywhere.** The next table compares the rounds of the app with the same rounds and the usual scheduler.

| Law | Chosen settings | Held out settings | With a break | Slow learners |
| --- | ---: | ---: | ---: | ---: |
| measured | −2 % | −4 % | −6 % | −3 % |
| steep | 0 % | −4 % | −5 % | +20 % |
| doubling | +38 % | +26 % | not tested | not tested |

Under the first two laws the scheduler with its 21 numbers is as good or a few percent better. If a right answer only doubles the time, it plans too far ahead and loses a lot. We take the simple rule. It never loses much, and a learner can understand it.

**The result needs lessons that build on each other.** Twelve of the held out settings have no such links. Under the measured law it is then best to ask nothing at all, and somebody who takes only new lessons solves up to 36 percent more tasks than with our rounds. This explains the worst case of 73 percent. The lessons of this app do build on each other. Still, this is the first assumption to check with real learners.

About half of the rounds have only questions. That sounds like a lot, but rounds are short. In the simulation, with lessons of four minutes, even the longest ones take about eleven minutes. The older lessons of the app take longer. An average learner with 15 minutes a day gets something new on 96 of 100 days. If a right answer helps only a quarter as much, it is 72 of 100.

## A hard lesson must not block the way

After two misses in a row the learner goes through the lesson once more. Our first version of this rule had two faults. A lesson that came again started a new row of misses, so a very hard one could come back for ever. And a repeated lesson counted as something new, although it is not.

Without a limit slow learners waited 12 to 37 rounds in a row for something new. Nobody keeps using an app like that, and the simulation does not know it. So we tested three repairs.

- One more miss after the repeated lesson lets it rest for two weeks.
- Many misses slow a lesson down only up to a point. After eight misses its gaps still grow by a sixth each time. Without this floor slow learners solve 7 percent fewer tasks, because old questions take all their time.
- After six rounds without anything new a new lesson comes in any case. This costs one or two percent of the tasks, for slow learners two to five, and the longest wait is six rounds.

Under the law `doubling` slow learners keep almost nothing, whatever the rule. We found no numbers that help there.

## Other numbers

We changed one number at a time. The table shows the tasks that a learner can solve, compared with the choice of the app.

| Change | Chosen settings | Held out settings | Slow learners | Worst setting |
| --- | ---: | ---: | ---: | ---: |
| A right answer lets the gap grow by 70 % | +4 % | +3 % | −1 % | −24 % |
| … by 85 % | +2 % | +2 % | −5 % | −31 % |
| … by 125 % | −4 % | −2 % | −5 % | −27 % |
| … by 150 % | −8 % | −7 % | −10 % | −56 % |
| A miss leaves 60 % of the growth instead of 80 % | −8 % | −4 % | −28 % | −74 % |
| A miss leaves the growth as it is | −5 % | −7 % | −10 % | −93 % |
| Only five misses slow a lesson down instead of eight | +2 % | 0 % | 0 % | −10 % |
| Every miss slows it down | 0 % | −1 % | −7 % | −24 % |
| A rest of 7 days after three misses instead of 14 | +1 % | 0 % | 0 % | −7 % |
| … of 28 days | 0 % | −1 % | 0 % | −16 % |
| A lesson with up to 3 waiting questions instead of 5 | 0 % | −1 % | −5 % | −24 % |
| … with up to 8 | +2 % | −1 % | +1 % | −21 % |
| After good answers a lesson follows one round without one | −27 % | −9 % | −25 % | −86 % |
| … two rounds | −5 % | −3 % | −6 % | −52 % |
| … five rounds | +2 % | +1 % | 0 % | −11 % |
| Something new comes in any case after 4 rounds instead of 6 | +1 % | −2 % | −4 % | −50 % |
| … after 8 | +1 % | +1 % | +2 % | −5 % |
| … never | +1 % | +2 % | +2 % | −7 % |
| 6 questions in a round without a lesson instead of 8 | −2 % | −3 % | −4 % | −34 % |
| 12 questions | +2 % | 0 % | +6 % | −14 % |

The choice lies on a plateau. Gaps that grow by 70 percent would keep a little more for average learners and a little less for slow ones. We keep the doubling because everybody understands it. Twelve questions in a row would help slow learners a little, but a round should stay short. The question that comes first hardly matters. We start with the youngest memory, and the most overdue one first gave the same result within two percent.

The commands behind the tables:

```sh
npm --prefix frontend run lab -- --set main --set held --set break --set slow
npm --prefix frontend run lab -- --set main --set held --set slow --with growth=0.7 --with patience=8
npm --prefix frontend run lab -- --set main --law measured
```

## Decision

- Each lesson has one date. A right first try doubles the gap, starting with one day. A miss brings the next question on the next day and slows this lesson down by a fifth for good, up to eight times.
- After two misses in a row the learner goes through a small lesson again. Until then the app asks nothing about it. After one more miss it rests for two weeks.
- Up to five questions come before a lesson. If more wait, the round has up to eight questions and no lesson. After three such rounds something new comes all the same, as long as 85 percent of the last answers were right. After six rounds it comes in any case.
- Problems and cards take turns, so each date brings another question.
- A round after a week or more without the app starts with two things that the learner knows well. The simulation says nothing about this rule. It is there for the motivation.

The numbers stand in one place, [memory.ts](../../../frontend/src/lib/memory.ts), and the lab runs this file. So it found a mistake of ours that no test had shown. We had rounded each gap to whole days. After four misses a gap of one day then stayed at one day for ever, and slow learners drowned in questions. Now a test protects this case.

## Limits

No person took part. The times, the strength of a card and the links between lessons are assumptions, and people differ more than our settings. The simulation knows no boredom, and nobody in it stops using the app. It treats every lesson alike and repeats each one after two misses. In the app only the small lessons come again. The older ones take too long for that, so the app only points to them.

The next step is to compare the first tries of real learners on later days with these numbers, with their consent.
