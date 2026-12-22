<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import MethodArt from '../components/MethodArt.vue'
import MethodCardDemo from '../components/MethodCardDemo.vue'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog } = useLearningWorkspace()
const hasBackup = useRouter().hasRoute('backup')
const sections = [
  'Daily plan',
  'Flashcards',
  'Learning path',
  'Mastery',
  'Interleaving',
  'Transfer',
]
const choices = [
  {
    label: 'Less',
    reason: 'Exactly. The discount applies to a larger amount than the increase did.',
  },
  {
    label: 'The same',
    reason: 'The two changes use different bases. The second 20% is a larger amount.',
  },
  {
    label: 'More',
    reason:
      'Which change acts on the larger amount? The discount comes second, when the price is higher.',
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
        <p class="eyebrow">The learning method</p>
        <h1 class="page-title">How this learning app works</h1>
        <p>
          Can you recall an idea, use it on your own and spot it in an unfamiliar problem a week
          later? Each takes a different kind of practice. Here’s how they fit together.
        </p>
      </div>
      <MethodArt class="illustration" />
    </header>
    <div class="guide-body">
      <nav aria-label="In this guide">
        <p class="eyebrow">In this guide</p>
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
        <section class="prediction panel" aria-label="Percentage experiment">
          <p class="eyebrow">Make a prediction</p>
          <h2>A price goes up 20%, then down 20%. What do you pay compared with the start?</h2>
          <div class="options">
            <button
              v-for="choice in choices"
              :key="choice.label"
              type="button"
              class="ui-button"
              :aria-pressed="answer?.label === choice.label"
              @click="answer = choice"
            >
              {{ choice.label }}
            </button>
          </div>
          <div aria-live="polite">
            <template v-if="answer">
              <p>{{ answer.reason }}</p>
              <div class="price" aria-label="Start at 100, add 20, subtract 24, finish at 96">
                <strong>100</strong><span>+20 →</span><strong>120</strong><span>−24 →</span
                ><strong>96</strong>
              </div>
              <p>
                You pay <strong>4% less</strong>. If you knew what 20% meant but expected the two
                changes to cancel, you’ve found a useful gap between remembering and applying.
              </p>
            </template>
            <p v-else class="muted">Try it here. Your answer won’t count towards progress.</p>
          </div>
        </section>

        <section>
          <p class="eyebrow">01 · Daily plan</p>
          <h2 id="part-0" tabindex="-1">What happens when you press Start?</h2>
          <p>
            The app checks what’s due again after each step. If a difficult card comes back while
            you study, it can move ahead of the next lesson.
          </p>
          <ol class="plan">
            <li>
              <strong>Due flashcards.</strong> Retrieve each answer from memory, oldest due first.
              Scheduled reviews stay with you even when you change courses.
            </li>
            <li>
              <strong>Due skills and problems.</strong> Solve problems from earlier lessons without
              the example in view. After an error, study the solution. A missed course problem comes
              back sooner than one you solved without help.
            </li>
            <li>
              <strong>Your daily goal.</strong> Start with one new lesson a day. Set a different
              pace in <RouterLink to="/learn">Learn</RouterLink> or choose reviews only. The goal
              counts completed lessons across all courses. If you stop, your current lesson waits
              for you.
            </li>
            <li>
              <strong>Worked example and practice.</strong> Follow the reasoning, put the example
              away and try a different problem. Check the result and work through any mistakes.
            </li>
          </ol>
          <p>
            Each lesson starts with all its new cards. Each fact gets its own review schedule.
            Choose a pace that leaves time to solve problems and do tomorrow’s reviews. The daily
            count resets at local midnight. You can read as much as you like in
            <RouterLink to="/courses">Courses</RouterLink>, including every card and solution.
            Previewing them leaves the schedule alone.
          </p>
        </section>

        <section>
          <p class="eyebrow">02 · Flashcards</p>
          <h2 id="part-1" tabindex="-1">Can you remember it before you see it?</h2>
          <p>
            An answer can look obvious as soon as it appears. <strong>Retrieval practice</strong>
            means producing it while it’s hidden. Say it aloud or write it down. A short question
            about one fact makes it easier to tell exactly what you recalled.
          </p>
          <MethodCardDemo />
          <p>
            Choose <strong>Again</strong> if you missed the key idea, even if the answer now looks
            familiar. <strong>Hard</strong> means you recalled it correctly with effort.
            <strong>Good</strong> is a normal successful recall. <strong>Easy</strong> means the
            answer came immediately and confidently.
          </p>
          <h3>Why wait between attempts?</h3>
          <p>
            Repeating a fact immediately can leave the answer in working memory. A gap asks you to
            reconstruct it later. This is <strong>spaced repetition</strong>. A card you struggle
            with can return in minutes. One you keep recalling can wait much longer.
          </p>
          <details>
            <summary>How FSRS decides when to ask again</summary>
            <p>
              The Free Spaced Repetition Scheduler (FSRS) uses each card’s rating history and
              elapsed time to estimate its difficulty and memory stability. Stability describes how
              long a memory is expected to last. The estimated chance of recall drops as time
              passes.
            </p>
            <p>
              New cards can start with short learning steps. Later reviews can move to intervals of
              days or longer. The four previews run the same calculation with different ratings and
              show rounded times. Two cards rated Good today can have different dates because their
              histories differ. These estimates rely on honest ratings.
            </p>
          </details>
        </section>

        <section>
          <p class="eyebrow">03 · Learning path</p>
          <h2 id="part-2" tabindex="-1">What needs to make sense first?</h2>
          <p>
            Imagine learning percentage change while also trying to remember how to divide and
            convert decimals. Holding every step in mind at once increases
            <strong>cognitive load</strong>. The knowledge graph breaks the problem into skills and
            records which ones build on others.
          </p>
          <figure>
            <div class="path">
              <div><span>Ratios</span><span>Decimals</span></div>
              <svg viewBox="0 0 200 25" preserveAspectRatio="none" aria-hidden="true">
                <path d="M50 0v5q0 7 8 7h84q8 0 8-7V0m-50 12v13" />
              </svg>
              <strong>Percentage change</strong>
            </div>
            <figcaption>
              Both branches feed the same lesson. Once a shared skill is mastered, another course
              can build on it too.
            </figcaption>
          </figure>
          <p>
            In a lesson, a worked example shows how to start. Try predicting the next step before
            opening a hint. In the price example, ask “20% of which amount?” before calculating.
            Feedback can then correct the precise decision that went wrong.
          </p>
          <details>
            <summary>How missing prerequisites are checked</summary>
            <p>
              Course authors link terms to lessons and draw prerequisite connections. A language
              check looks for those terms in explanations, questions and feedback. It walks back
              through the graph to see whether a learner on this path would already have met them.
              An optional pass also checks related word forms.
            </p>
            <p>
              A flag is a request for review. A formula can still require an unmentioned technique.
              Authors decide whether to add a prerequisite or explain the idea on the spot.
            </p>
          </details>
          <RouterLink
            v-if="catalog.getLesson('school-percent')"
            to="/graph?course=school-math&lesson=school-percent"
            >Explore percentages in the graph →</RouterLink
          >
        </section>

        <section>
          <p class="eyebrow">04 · Mastery learning</p>
          <h2 id="part-3" tabindex="-1">What counts as knowing a skill?</h2>
          <p>
            A card rating only changes that card’s review date. For a lesson, practice opens when
            its direct prerequisites are mastered. Getting
            <strong>two different practice questions right in a row</strong> earns Mastered. A
            mistake restarts that run. You can keep practising after reading the explanation.
          </p>
          <h3>One skill, two schedules</h3>
          <p>
            You might remember the definition of a percentage base perfectly and still pick 100
            instead of 120 when calculating the discount. That’s why a skill has its own check,
            separate from FSRS.
          </p>
          <ol class="timeline">
            <li><strong>Day 0</strong><span>Pass practice</span></li>
            <li><strong>Day 2</strong><span>Recall the method</span></li>
            <li><strong>Day 6</strong><span>Write an answer</span></li>
            <li><strong>Day 12</strong><span>Check again</span></li>
          </ol>
          <p>
            This example assumes every review succeeds on time. The first gap is two calendar days.
            Each successful review adds two days to the next gap, measured from the day you
            answered. When a written application is available, reviews alternate between a prompt
            and a typed answer without choices.
          </p>
          <details>
            <summary>What happens after a mistake?</summary>
            <p>
              A missed skill review brings the skill back to Learning. It stays due. You can retry
              now or return later. A successful retry restores mastery. Other skills you already
              mastered keep their records.
            </p>
            <p>
              Two correct answers are a practical threshold for moving on. Guessing can still work.
              The delayed check and the independent challenge give you more opportunities to find
              out where your understanding breaks down.
            </p>
          </details>
        </section>

        <section>
          <p class="eyebrow">05 · Interleaving</p>
          <h2 id="part-4" tabindex="-1">How do you choose the right method?</h2>
          <p>
            Ten discount questions in a row tell you which operation to repeat. Now compare a
            discount with an election result that moves from 40% to 50%. Did support grow by 10% or
            25%?
          </p>
          <details>
            <summary>Check the difference</summary>
            <p>
              Support rose by <strong>10 percentage points</strong>. Relative to the original 40%,
              the increase was 10 divided by 40, or <strong>25%</strong>. Choosing the right base
              matters in both examples.
            </p>
          </details>
          <p>
            Mixing related problems can help you notice which cues distinguish them. Here you can
            also mix whole courses. Add several to your plan and the next ready course gets a turn
            after you pass a lesson. A shared course keeps its progress wherever it appears in a
            study program.
          </p>
          <p>
            Each day’s new cards belong to the same lesson. Due cards from every subject keep their
            priority. The rotation keeps several subjects moving. To practise choosing between
            similar methods, try a mixed course challenge without looking at the lesson title.
          </p>
        </section>

        <section>
          <p class="eyebrow">06 · Transfer</p>
          <h2 id="part-5" tabindex="-1">Can you use the idea somewhere new?</h2>
          <p>
            A photograph is reduced to 80% of its original width. The editor now treats the smaller
            image as 100%. By what percentage must you increase its width to restore the original?
            Write down your reasoning first.
          </p>
          <details>
            <summary>Show the worked solution</summary>
            <p>
              Imagine a width of 100 pixels. You now have 80 and need 20 more. The increase is 20
              out of 80, or <strong>25%</strong>. Check it by adding a quarter of 80 to 80. A 20%
              increase would only get you to 96 pixels.
            </p>
            <p>
              The price and the photograph share the same hidden question. Which quantity counts as
              the whole at each step? Recognising that structure in a new setting is transfer.
            </p>
          </details>
          <p>
            Course challenges ask you to build a model, justify a step or test a limit. Compare your
            reasoning with each worked solution. These are self-checks. The app can match typed
            answers against a key, but it can’t judge the reasoning behind them. Marking a case
            study as complete records your own assessment separately from lesson mastery.
          </p>
          <details>
            <summary>How to read your progress</summary>
            <p>
              The activity chart counts work, including retries. In Learn, Recall and application
              shows a stricter picture. It uses first attempts and attempts after a gap of at least
              24 hours on the same item. Delayed reviews and written applications also require a day
              since the last assessment of that skill.
            </p>
            <p>
              Self-rated flashcards and predictions made with a hint are excluded. The summary uses
              up to 2,000 recent responses. A low score on written applications alongside strong
              practice is a reason to try explaining your next answer without choices.
            </p>
          </details>
          <details v-if="hasBackup">
            <summary>Where your progress lives</summary>
            <p>
              The public app saves progress and card schedules in this browser. Before changing
              devices or clearing site data, open <RouterLink to="/backup">Backup</RouterLink>. Save
              a file or use a transfer link or QR code for a small backup. Restoring replaces
              progress on the receiving device. Keep your file and link private.
            </p>
          </details>
        </section>
        <footer>
          <RouterLink class="ui-button primary" to="/learn">Open today’s plan</RouterLink>
          <button type="button" class="ui-button" @click="jump('method-top')">Back to top ↑</button>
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
    grid-template-columns: repeat(3, minmax(0, 1fr));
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
