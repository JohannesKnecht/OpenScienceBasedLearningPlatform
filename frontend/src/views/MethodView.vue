<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import MethodArt from '../components/MethodArt.vue'
import MethodCardDemo from '../components/MethodCardDemo.vue'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog } = useLearningWorkspace()
const hasBackup = useRouter().hasRoute('backup')
const sections = [
  t('Principles'),
  t('Daily plan'),
  t('Flashcards'),
  t('Learning path'),
  t('Mastery'),
  t('Interleaving'),
  t('Transfer'),
  t('FAQ'),
]
const choices = [
  {
    label: 'Less',
    reason: t('Exactly. The discount applies to a larger amount than the increase did.'),
  },
  {
    label: 'The same',
    reason: t('The two changes use different bases. The second 20% is a larger amount.'),
  },
  {
    label: 'More',
    reason: t(
      'Which change acts on the larger amount? The discount comes second, when the price is higher.',
    ),
  },
]
const answer = ref<(typeof choices)[number]>()
const guide = ref<HTMLElement>()
function jump(id: string) {
  const target = guide.value?.querySelector<HTMLElement>('#' + id)
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <article ref="guide" class="method">
    <header id="method-top" tabindex="-1">
      <div>
        <p class="eyebrow">{{ t('The learning method') }}</p>
        <h1 class="page-title">{{ t('How this learning app works') }}</h1>
        <p>
          {{
            t(
              'Why recall an answer before revealing it? Why come back days later? The design starts with what research tells us about learning. Try the principles on one problem.',
            )
          }}
        </p>
      </div>
      <MethodArt class="illustration" />
    </header>
    <div class="guide-body">
      <nav :aria-label="t('In this guide')">
        <p class="eyebrow">{{ t('In this guide') }}</p>
        <button
          v-for="(label, i) of sections"
          :key="label"
          type="button"
          @click="jump('part-' + i)"
        >
          <span>0{{ i + 1 }}</span
          >{{ label }}
        </button>
      </nav>
      <div class="chapters">
        <section class="principles" aria-labelledby="part-0">
          <p class="eyebrow">{{ t('01 · Learning principles') }}</p>
          <h2 id="part-0" tabindex="-1">{{ t('What helps an idea stick?') }}</h2>
          <dl>
            <div>
              <dt>{{ t('Retrieval practice') }}</dt>
              <dd>
                {{
                  t(
                    'Try to produce an answer from memory. That’s why a flashcard shows the question first and asks about one fact at a time.',
                  )
                }}
              </dd>
            </div>
            <div>
              <dt>{{ t('Spaced repetition') }}</dt>
              <dd>
                {{
                  t(
                    'Recall takes fresh effort after a gap. Each card gets its own schedule. A calculation can come back sooner than its definition.',
                  )
                }}
              </dd>
            </div>
            <div>
              <dt>{{ t('Cognitive load') }}</dt>
              <dd>
                {{
                  t(
                    'Working memory can hold only so much at once. Predict one step of a guided example and check the reason before tackling the next.',
                  )
                }}
              </dd>
            </div>
            <div>
              <dt>{{ t('Prior knowledge') }}</dt>
              <dd>
                {{
                  t(
                    'New ideas build on earlier ones. Follow the knowledge graph back to the skill you need, even if it belongs to another course.',
                  )
                }}
              </dd>
            </div>
            <div>
              <dt>{{ t('Mastery learning') }}</dt>
              <dd>
                {{
                  t(
                    'Use feedback to fix a mistake before moving on. Passing a skill check takes independent practice. Rating a card can’t do it.',
                  )
                }}
              </dd>
            </div>
            <div>
              <dt>{{ t('Interleaving') }}</dt>
              <dd>
                {{
                  t(
                    'Mix related problems to practise choosing a method. In a challenge, decide for yourself which of several skills fits.',
                  )
                }}
              </dd>
            </div>
          </dl>
          <p>
            {{ t('The real test is') }} <strong>{{ t('transfer') }}</strong
            >{{
              t(
                '. Can you use what you learned in a different setting? Start with a price below. Later, try the same idea on a photograph.',
              )
            }}
          </p>
        </section>

        <section class="prediction panel" :aria-label="t('Percentage experiment')">
          <p class="eyebrow">{{ t('Make a prediction') }}</p>
          <h2>
            {{ t('A price goes up 20%, then down 20%. What do you pay compared with the start?') }}
          </h2>
          <div class="options">
            <button
              v-for="choice in choices"
              :key="choice.label"
              type="button"
              class="ui-button"
              :aria-pressed="answer?.label === choice.label"
              @click="answer = choice"
            >
              {{ t(choice.label) }}
            </button>
          </div>
          <div aria-live="polite">
            <template v-if="answer">
              <p>{{ answer.reason }}</p>
              <div class="price" :aria-label="t('Start at 100, add 20, subtract 24, finish at 96')">
                <strong>100</strong><span>+20 →</span><strong>120</strong><span>−24 →</span
                ><strong>96</strong>
              </div>
              <p>
                {{ t('You pay') }} <strong>{{ t('4% less') }}</strong
                >{{
                  t(
                    '. If you knew what 20% meant but expected the two changes to cancel, you’ve found a useful gap between remembering and applying.',
                  )
                }}
              </p>
            </template>
            <p v-else class="muted">
              {{ t('Try it here. Your answer won’t count towards progress.') }}
            </p>
          </div>
        </section>

        <section>
          <p class="eyebrow">{{ t('02 · Daily plan') }}</p>
          <h2 id="part-1" tabindex="-1">{{ t('What happens when you press Start?') }}</h2>
          <p>
            {{
              t(
                'The app checks what’s due again after each step. If a difficult card comes back while you study, it can move ahead of the next lesson.',
              )
            }}
          </p>
          <ol class="plan">
            <li>
              <strong>{{ t('New lesson.') }}</strong>
              {{
                t(
                  'Learn the idea, follow the worked example, then put the example away to solve a different problem. Start with one new lesson a day or adjust your goal in',
                )
              }}
              <RouterLink to="/learn">{{ t('Learn') }}</RouterLink
              >.
            </li>
            <li>
              <strong>{{ t('Due flashcards.') }}</strong>
              {{
                t(
                  'Retrieve each answer from memory, oldest due first. Scheduled reviews stay with you even when you change courses.',
                )
              }}
            </li>
            <li>
              <strong>{{ t('Due skills and problems.') }}</strong>
              {{
                t(
                  'Solve problems from earlier lessons without the example in view. After an error, study the solution. A missed course problem comes back sooner than one you solved without help.',
                )
              }}
            </li>
            <li>
              <strong>{{ t('New flashcards.') }}</strong>
              {{
                t(
                  'Recall the facts taught in the completed lesson. Each fact gets its own review schedule. The lesson cannot be reopened during recall.',
                )
              }}
            </li>
          </ol>
          <p>
            {{
              t(
                'The progress bar shows the remaining steps. If you stop, your unfinished recall round or lesson waits for you. The daily count resets at local midnight. You can choose reviews only, or read as much as you like in',
              )
            }}
            <RouterLink to="/courses">{{ t('Courses') }}</RouterLink>
            {{
              t(
                'outside the session. Previewing lessons, cards and solutions leaves the schedule alone.',
              )
            }}
          </p>
        </section>

        <section>
          <p class="eyebrow">{{ t('03 · Flashcards') }}</p>
          <h2 id="part-2" tabindex="-1">{{ t('Can you remember it before you see it?') }}</h2>
          <p>
            {{ t('An answer can look obvious as soon as it appears.') }}
            <strong>{{ t('Retrieval practice') }}</strong>
            {{
              t(
                'means producing it while it’s hidden. Say it aloud or write it down. A short question about one fact makes it easier to tell exactly what you recalled.',
              )
            }}
          </p>
          <MethodCardDemo />
          <p>
            {{ t('Choose') }} <strong>{{ t('Again') }}</strong>
            {{ t('if you missed the key idea, even if the answer now looks familiar.') }}
            <strong>{{ t('Hard') }}</strong> {{ t('means you recalled it correctly with effort.') }}
            <strong>{{ t('Good') }}</strong> {{ t('is a normal successful recall.') }}
            <strong>{{ t('Easy') }}</strong>
            {{ t('means the answer came immediately and confidently.') }}
          </p>
          <h3>{{ t('Why wait between attempts?') }}</h3>
          <p>
            {{
              t(
                'Repeating a fact immediately can leave the answer in working memory. A gap asks you to reconstruct it later. This is',
              )
            }}
            <strong>{{ t('spaced repetition') }}</strong
            >{{
              t(
                '. A card you struggle with can return in minutes. One you keep recalling can wait much longer.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('How FSRS decides when to ask again') }}</summary>
            <p>
              {{
                t(
                  'The Free Spaced Repetition Scheduler (FSRS) uses each card’s rating history and elapsed time to estimate its difficulty and memory stability. Stability describes how long a memory is expected to last. The estimated chance of recall drops as time passes.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'New cards can start with short learning steps. Later reviews can move to intervals of days or longer. The four previews run the same calculation with different ratings and show rounded times. Two cards rated Good today can have different dates because their histories differ. These estimates rely on honest ratings.',
                )
              }}
            </p>
          </details>
        </section>

        <section>
          <p class="eyebrow">{{ t('04 · Learning path') }}</p>
          <h2 id="part-3" tabindex="-1">{{ t('What needs to make sense first?') }}</h2>
          <p>
            {{
              t(
                'Imagine learning percentage change while also trying to remember how to divide and convert decimals. Holding every step in mind at once increases',
              )
            }}
            <strong>{{ t('cognitive load') }}</strong
            >{{
              t(
                '. The knowledge graph breaks the problem into skills and records which ones build on others.',
              )
            }}
          </p>
          <figure>
            <div class="path">
              <div>
                <span>{{ t('Ratios') }}</span
                ><span>{{ t('Decimals') }}</span>
              </div>
              <svg viewBox="0 0 200 25" preserveAspectRatio="none" aria-hidden="true">
                <path d="M50 0v5q0 7 8 7h84q8 0 8-7V0m-50 12v13" />
              </svg>
              <strong>{{ t('Percentage change') }}</strong>
            </div>
            <figcaption>
              {{
                t(
                  'Both branches feed the same lesson. Once a shared skill is mastered, another course can build on it too.',
                )
              }}
            </figcaption>
          </figure>
          <p>
            {{
              t(
                'In a lesson, a worked example shows how to start. Try predicting the next step before opening a hint. In the price example, ask “20% of which amount?” before calculating. Feedback can then correct the precise decision that went wrong.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('How missing prerequisites are checked') }}</summary>
            <p>
              {{
                t(
                  'Course authors link terms to lessons and draw prerequisite connections. A language check looks for those terms in explanations, questions and feedback. It walks back through the graph to see whether a learner on this path would already have met them. An optional pass also checks related word forms.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'A flag is a request for review. A formula can still require an unmentioned technique. Authors decide whether to add a prerequisite or explain the idea on the spot.',
                )
              }}
            </p>
          </details>
          <RouterLink
            v-if="catalog.getLesson('school-percent')"
            to="/graph?course=school-math&lesson=school-percent"
            >{{ t('Explore percentages in the graph →') }}</RouterLink
          >
        </section>

        <section>
          <p class="eyebrow">{{ t('05 · Mastery learning') }}</p>
          <h2 id="part-4" tabindex="-1">{{ t('What counts as knowing a skill?') }}</h2>
          <p>
            {{
              t(
                'A card rating only changes that card’s review date. For a lesson, practice opens when its direct prerequisites are mastered. Getting',
              )
            }}
            <strong>{{ t('two different practice questions right in a row') }}</strong>
            {{
              t(
                'earns Mastered. A mistake restarts that run. You can keep practising after reading the explanation.',
              )
            }}
          </p>
          <h3>{{ t('One skill, two schedules') }}</h3>
          <p>
            {{
              t(
                'You might remember the definition of a percentage base perfectly and still pick 100 instead of 120 when calculating the discount. That’s why a skill has its own check, separate from FSRS.',
              )
            }}
          </p>
          <ol class="timeline">
            <li>
              <strong>{{ t('Day 0') }}</strong
              ><span>{{ t('Pass practice') }}</span>
            </li>
            <li>
              <strong>{{ t('Day 2') }}</strong
              ><span>{{ t('Recall the method') }}</span>
            </li>
            <li>
              <strong>{{ t('Day 6') }}</strong
              ><span>{{ t('Write an answer') }}</span>
            </li>
            <li>
              <strong>{{ t('Day 12') }}</strong
              ><span>{{ t('Check again') }}</span>
            </li>
          </ol>
          <p>
            {{
              t(
                'This example assumes every review succeeds on time. The first gap is two calendar days. Each successful review adds two days to the next gap, measured from the day you answered. When a written application is available, reviews alternate between a prompt and a typed answer without choices.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('What happens after a mistake?') }}</summary>
            <p>
              {{
                t(
                  'A missed skill review brings the skill back to Learning. It stays due. You can retry now or return later. A successful retry restores mastery. Other skills you already mastered keep their records.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'Two correct answers are a practical threshold for moving on. Guessing can still work. The delayed check and the independent challenge give you more opportunities to find out where your understanding breaks down.',
                )
              }}
            </p>
          </details>
        </section>

        <section>
          <p class="eyebrow">{{ t('06 · Interleaving') }}</p>
          <h2 id="part-5" tabindex="-1">{{ t('How do you choose the right method?') }}</h2>
          <p>
            {{
              t(
                'Ten discount questions in a row tell you which operation to repeat. Now compare a discount with an election result that moves from 40% to 50%. Did support grow by 10% or 25%?',
              )
            }}
          </p>
          <details>
            <summary>{{ t('Check the difference') }}</summary>
            <p>
              {{ t('Support rose by') }} <strong>{{ t('10 percentage points') }}</strong
              >{{ t('. Relative to the original 40%, the increase was 10 divided by 40, or') }}
              <strong>{{ t('25%') }}</strong
              >{{ t('. Choosing the right base matters in both examples.') }}
            </p>
          </details>
          <p>
            {{
              t(
                'Mixing related problems can help you notice which cues distinguish them. Here you can also mix whole courses. Add several to your plan and the next ready course gets a turn after you pass a lesson. A shared course keeps its progress wherever it appears in a study program.',
              )
            }}
          </p>
          <p>
            {{
              t(
                'Each new lesson starts with its own cards. Due cards from every subject take priority. The rotation keeps several subjects moving. To practise choosing between similar methods, try a mixed course challenge without looking at the lesson title.',
              )
            }}
          </p>
        </section>

        <section>
          <p class="eyebrow">{{ t('07 · Transfer') }}</p>
          <h2 id="part-6" tabindex="-1">{{ t('Can you use the idea somewhere new?') }}</h2>
          <p>
            {{
              t(
                'A photograph is reduced to 80% of its original width. The editor now treats the smaller image as 100%. By what percentage must you increase its width to restore the original? Write down your reasoning first.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('Show the worked solution') }}</summary>
            <p>
              {{
                t(
                  'Imagine a width of 100 pixels. You now have 80 and need 20 more. The increase is 20 out of 80, or',
                )
              }}
              <strong>{{ t('25%') }}</strong
              >{{
                t(
                  '. Check it by adding a quarter of 80 to 80. A 20% increase would only get you to 96 pixels.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'The price and the photograph share the same hidden question. Which quantity counts as the whole at each step? Recognising that structure in a new setting is transfer.',
                )
              }}
            </p>
          </details>
          <p>
            {{
              t(
                'Course challenges ask you to build a model, justify a step or test a limit. Compare your reasoning with each worked solution. These are self-checks. The app can match typed answers against a key, but it can’t judge the reasoning behind them. Marking a case study as complete records your own assessment separately from lesson mastery.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('How to read your progress') }}</summary>
            <p>
              {{
                t(
                  'The activity chart counts work, including retries. In Learn, Recall and application shows a stricter picture. It uses first attempts and attempts after a gap of at least 24 hours on the same item. Delayed reviews and written applications also require a day since the last assessment of that skill.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'Self-rated flashcards and predictions made with a hint are excluded. The summary uses up to 2,000 recent responses. A low score on written applications alongside strong practice is a reason to try explaining your next answer without choices.',
                )
              }}
            </p>
          </details>
          <details v-if="hasBackup">
            <summary>{{ t('Where your progress lives') }}</summary>
            <p>
              {{
                t(
                  'The public app saves progress and card schedules in this browser. Before changing devices or clearing site data, open',
                )
              }}
              <RouterLink to="/backup">{{ t('Backup') }}</RouterLink
              >{{
                t(
                  '. Save a file or use a transfer link or QR code for a small backup. Restoring replaces progress on the receiving device. Keep your file and link private.',
                )
              }}
            </p>
          </details>
        </section>
        <section aria-labelledby="part-7">
          <p class="eyebrow">{{ t('08 · FAQ') }}</p>
          <h2 id="part-7" tabindex="-1">{{ t('What makes this approach different?') }}</h2>
          <p>
            {{
              t(
                'Retrieval practice tests a fact. Transfer tests where to use it. Imagine getting the flashcard right and the photograph wrong. You remember what “percentage base” means. You still need practice spotting which width is the base.',
              )
            }}
            <strong>{{ t('Those two answers should lead to different next steps.') }}</strong>
          </p>
          <p>
            {{
              t(
                'Spaced repetition lets the card wait longer. Mastery checks keep the calculation in practice. If dividing 20 by 80 is the obstacle, the knowledge graph can take you back to division. A worked example reduces the load while you learn the step. Then mix discounts and price increases to practise choosing the base yourself.',
              )
            }}
          </p>
          <details>
            <summary>{{ t('Which parts have scientific support?') }}</summary>
            <p>
              {{
                t(
                  'Research on retrieval practice finds that trying to recall an answer can improve later memory. Spreading attempts over time helps too. Worked examples can help beginners by showing where each step comes from. Mixing similar problems can help you tell methods apart, though the benefit varies with the material.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'These studies investigate individual techniques. The full sequence in this app, including the number of correct answers required to move on, still needs testing with learners.',
                )
              }}
            </p>
          </details>
          <details>
            <summary>{{ t('How can I tell whether I’m learning?') }}</summary>
            <p>
              {{
                t(
                  'Try a new problem a few days later with the example closed. Before calculating, explain why you chose that method. If you can compute 25% but can’t explain why you divided by 80, practise identifying the base in a different setting.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'In Learn, compare your first attempts and later answers. A long streak shows regular practice. Your ability to solve a new problem after a delay tells you something more.',
                )
              }}
            </p>
          </details>
          <details>
            <summary>{{ t('How are gaps in a course found?') }}</summary>
            <p>
              {{
                t(
                  'Authors can start with a problem a learner should eventually solve, then trace each required skill back to its first explanation. Checks look for missing steps, terms used too early and definitions without a direct recall question. A separate reviewer can try the problem without seeing the answer key.',
                )
              }}
            </p>
            <p>
              {{
                t(
                  'Courses vary in depth. AI-generated material can contain errors, and a passing score here cannot guarantee exam readiness. Compare unfamiliar problems from your own course with what you can solve unaided.',
                )
              }}
            </p>
          </details>
        </section>
        <footer>
          <RouterLink class="ui-button primary" to="/learn">{{
            t('Open today’s plan')
          }}</RouterLink>
          <button type="button" class="ui-button" @click="jump('method-top')">
            {{ t('Back to top ↑') }}
          </button>
        </footer>
      </div>
    </div>
  </article>
</template>

<style scoped>
.method {
  max-width: 64rem;
  margin: auto;
  font-size: 16px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
header {
  background: #dff5e8;
  border-radius: 24px;
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) 32%;
  gap: 20px;
  padding: clamp(24px, 4vw, 46px);
  color: #295543;
}
.page-title {
  max-width: 16ch;
  font-size: clamp(34px, 4.4vw, 54px);
  line-height: 1.08;
  color: #103f31;
  margin: 12px 0 18px;
  text-wrap: balance;
}
.illustration {
  width: 100%;
}
.guide-body {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  align-items: start;
  gap: clamp(20px, 4vw, 54px);
  margin: 34px auto;
}
nav {
  display: grid;
  gap: 3px;
  position: sticky;
  top: 24px;
  padding-top: 6px;
}
nav p {
  margin: 0 10px 8px;
}
nav button {
  display: flex;
  align-items: center;
  text-align: left;
  gap: 10px;
  min-height: 44px;
  font-weight: 650;
  font-size: 14px;
  color: var(--color-heading);
  background: transparent;
  border: none;
  border-radius: 12px;
  padding: 8px 10px;
}
nav button:hover {
  background: var(--color-surface-strong);
}
nav span {
  color: var(--color-accent);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.chapters {
  min-width: 0;
  max-width: 46rem;
}
section {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 34px 0;
}
section + section:not(.prediction + section) {
  border-top: 1px solid var(--color-border);
}
h2 {
  font-size: clamp(23px, 3vw, 31px);
  text-wrap: balance;
  scroll-margin-top: 3.5rem;
  margin-top: -7px;
}
h3 {
  font-size: 20px;
  margin: 10px 0 -7px;
}
section > a {
  justify-self: start;
  padding: 8px 0;
  font-weight: 650;
}
.principles {
  padding-top: 12px;
}
.principles dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
  gap: 20px 24px;
}
.principles dl div {
  padding-left: 14px;
  border-left: 3px solid var(--color-accent);
}
.principles dt {
  color: var(--color-heading);
  font-size: 17px;
  font-weight: 720;
}
.principles dd {
  margin: 4px 0 0;
  line-height: 1.55;
}
section.prediction {
  padding: clamp(18px, 2.8vw, 32px);
  gap: 18px;
}
.prediction h2 {
  font-size: clamp(20px, 2.2vw, 25px);
  line-height: 1.35;
  text-wrap: pretty;
}
.prediction .muted,
figcaption {
  font-size: 14px;
  color: var(--color-text-soft);
}
.options,
.price,
footer {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.options button {
  flex: 1 1 4rem;
  padding-inline: 8px;
}
.options button[aria-pressed='true'] {
  color: white;
  background: var(--color-accent);
  border-color: var(--color-accent);
}
.price {
  font-size: clamp(14px, 2vw, 18px);
  margin: 14px 0;
  color: var(--color-text-soft);
  justify-content: center;
  gap: 2%;
}
.price strong {
  background: #fff3cc;
  border-radius: 10px;
  padding: 6px 3%;
  color: #51461d;
}
.price strong:last-child {
  background: #dff5e8;
  color: #125541;
}
.plan {
  list-style: none;
  counter-reset: step;
  display: grid;
  gap: 14px;
  padding: 0;
}
.plan li {
  counter-increment: step;
  position: relative;
  padding-left: 46px;
}
.plan li::before {
  content: counter(step);
  position: absolute;
  left: 0;
  top: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 750;
  font-size: 14px;
  color: #125541;
  background: #dff5e8;
}
details {
  border-radius: 16px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  padding: 0 18px;
}
summary {
  color: var(--color-accent-strong);
  font-weight: 680;
  font-size: 15px;
  line-height: 1.45;
  cursor: pointer;
  padding: 16px 0;
}
details p {
  margin-bottom: 16px;
}
figure {
  background: #e8f1fc;
  padding: 24px 16px;
  border-radius: 18px;
  text-align: center;
}
.path {
  display: grid;
  max-width: 26rem;
  margin: 0 auto 16px;
  font-size: 14px;
  font-weight: 700;
}
.path div {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.path span,
.path strong {
  color: #284468;
  background: white;
  border: 1px solid #9db8d9;
  border-radius: 14px;
  padding: 10px 6px;
}
.path strong {
  justify-self: center;
  background: #284468;
  color: white;
  padding-inline: 20px;
  border-color: #284468;
}
.path svg {
  height: 30px;
  width: 100%;
  fill: none;
  stroke: #6386a8;
  stroke-width: 1.5;
}
figcaption {
  color: #395777;
  max-width: 29rem;
  margin: auto;
}
.timeline {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr));
  padding: 16px;
  background: #f0ecfc;
  border-radius: 18px;
  gap: 12px;
  list-style: none;
}
.timeline li {
  display: grid;
  align-content: start;
  color: #493679;
  font-size: 14px;
  padding-left: 9px;
  border-left: 3px solid #aa96ea;
}
.timeline strong {
  font-size: 16px;
}
footer {
  justify-content: space-between;
}
@media (max-width: 1040px) {
  .guide-body {
    grid-template-columns: minmax(0, 1fr);
    margin: 18px auto;
    max-width: 46rem;
  }
  nav {
    position: static;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: 0;
  }
  nav p {
    grid-column: 1/-1;
    margin: 4px 8px 0;
  }
}
@media (max-width: 620px) {
  header {
    grid-template-columns: minmax(0, 1fr) 29%;
    padding: 20px;
    gap: 12px;
  }
  header > div {
    display: contents;
  }
  header .eyebrow {
    grid-column: 1/-1;
  }
  header p:last-child {
    grid-column: 1/-1;
    font-size: 15px;
  }
  .page-title {
    font-size: clamp(23px, 6.6vw, 32px);
    margin: 0;
  }
  .illustration {
    grid-row: 2;
    grid-column: 2;
  }
  nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  nav button {
    gap: 6px;
    font-size: 13px;
    padding: 6px;
  }
  .method {
    font-size: 15px;
  }
  .options {
    gap: 6px;
  }
  .options button {
    font-size: 13px;
    flex-basis: auto;
  }
}
</style>
