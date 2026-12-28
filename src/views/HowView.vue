<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog, notices } = useLearningWorkspace()
const route = useRoute()
const contact = notices?.[0]
const made = ref<HTMLElement>()
// The router scrolls to this heading. Read on from here with a keyboard or a screen reader too.
onMounted(() => {
  if (route.query.about === 'ai') made.value?.focus({ preventScroll: true })
})
const methods = [
  {
    label: t('Knowledge graph'),
    title: t('What do I need to know first?'),
    idea: t('New ideas are easier to follow when you can connect them to something you know. The map shows which lessons build on others.'),
    practice: t('You can read every published lesson. To earn progress, complete its prerequisites or pass the relevant section of a placement test when one is available.'),
    tip: t('If a step feels too big, go back one link on the map. What part can you explain without help?'),
  },
  {
    label: t('Active recall'),
    title: t('Can I answer without looking?'),
    idea: t('Trying to remember an answer can make it easier to recall later. Even a failed attempt tells you what to check.'),
    practice: t('Type your answer to the lesson question, then compare it with the feedback. On a flashcard, think first, turn it over and judge for yourself.'),
    tip: t('Say the answer out loud before turning the card over. Did you remember it, or did you only recognise it once you saw it?'),
  },
  {
    label: t('Spaced repetition'),
    title: t('Why come back to this later?'),
    idea: t('A gap gives you another chance to retrieve an idea after the first explanation has faded. Spreading practice over time can help you remember it for longer.'),
    practice: t('The app plans later reviews. Your results influence when a topic comes back. There is no single best interval for every person or topic.'),
    tip: t('When you return, try the questions that are due before rereading the explanation.'),
  },
  {
    label: t('Interleaving'),
    title: t('Which approach fits this time?'),
    idea: t('When two tasks look alike, switching between them can help you notice which clues point to different approaches.'),
    practice: t('When several topics are due, the app can alternate their cards. It groups them by review schedule. It does not yet select pairs by similarity.'),
    tip: t('Before you start, name one clue that makes this task different from the last one.'),
  },
]
</script>

<template>
  <article class="methods" aria-labelledby="how-heading">
    <header>
      <p class="eyebrow">{{ t('How you learn here') }}</p>
      <h1 id="how-heading">{{ t('It makes sense today. What about in four weeks?') }}</h1>
      <p>{{ t('An explanation can feel familiar while it’s in front of you. Can you explain it in your own words when you close the page?') }}</p>
    </header>
    <p v-if="!catalog.allCourses.length" class="availability">{{ t('These are the methods you’ll use once courses are available.') }}</p>
    <ol>
      <li v-for="(method, i) of methods" :key="method.label">
        <span class="stop" aria-hidden="true">{{ i + 1 }}</span>
        <div>
          <p class="eyebrow">{{ method.label }}</p>
          <h2>{{ method.title }}</h2>
          <p>{{ method.idea }}</p>
          <p>{{ method.practice }}</p>
          <details>
            <summary>{{ t('Try this') }}</summary>
            <p>{{ method.tip }}</p>
          </details>
        </div>
      </li>
    </ol>
    <aside class="evidence">
      <h2>{{ t('What the research tells us') }}</h2>
      <p>{{ t('Studies of learning inform these choices. Results vary with the task and the learner. The effectiveness of this particular app has not been tested in a study with learners.') }}</p>
    </aside>
    <section class="made" aria-labelledby="about-ai">
      <h2 id="about-ai" ref="made" tabindex="-1">{{ t('How the lessons are made') }}</h2>
      <p>{{ t('All lessons, tasks, translations and pictures are made with AI tools for this project. Other AI runs solve the tasks without seeing the solutions. They also check the content, the language and the origin.') }}</p>
      <p>{{ t('Programs check the format, the calculations where possible and how similar a text is to earlier ones.') }}</p>
      <p>{{ t('So far no teacher or other expert has checked the lessons. Mistakes can remain.') }}</p>
      <p v-if="contact">
        {{ t('The operator named in the legal notice is responsible for the content.') }}
        <a :href="contact.url" target="_blank" rel="noopener noreferrer">{{ contact.title }}</a>
      </p>
      <p>
        {{ t('Have you found a mistake? Or do you think that a text or picture violates your rights? Write to the operator. We check it and take the lesson offline if needed.') }}
        <a v-if="contact" :href="contact.url" target="_blank" rel="noopener noreferrer">{{ t('Contact in the legal notice') }}</a>
      </p>
    </section>
    <RouterLink class="ui-button primary" to="/learn">← {{ t('Back to today') }}</RouterLink>
  </article>
</template>

<style scoped>
.methods {
  max-width: 46rem;
  margin: 0 auto;
  font-size: 1.04rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
header {
  background: #103f36;
  color: #e2f1e7;
  padding: clamp(20px, 4vw, 40px);
  border-radius: 24px;
}
header .eyebrow {
  color: #cbf89a;
}
h1 {
  margin: 9px 0 16px;
  max-width: 18ch;
  font-size: clamp(1.7rem, 5vw, 2.85rem);
  letter-spacing: -.04em;
  line-height: 1.1;
  text-wrap: balance;
  color: #fff;
}
header p {
  max-width: 54ch;
}
.availability {
  margin: 14px 0;
  color: var(--color-text-soft);
  font-size: .92rem;
}
ol {
  list-style: none;
  padding: 0;
  margin: 30px 0 5px;
}
li {
  display: grid;
  position: relative;
  grid-template-columns: auto minmax(0, 1fr);
  gap: clamp(12px, 3vw, 24px);
  padding-bottom: 28px;
}
li:not(:last-child)::before {
  content: '';
  position: absolute;
  width: 2px;
  top: 36px;
  left: 17px;
  bottom: 0;
  background: #b7d5c6;
}
.stop {
  display: grid;
  place-items: center;
  font-weight: 750;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #153f30;
  background: #ccf59e;
}
li:nth-child(even) .stop {
  background: #ffd5ad;
}
h2 {
  margin: 5px 0 10px;
  font-size: clamp(1.2rem, 3vw, 1.52rem);
  text-wrap: balance;
}
p + p {
  margin-top: 9px;
}
details {
  margin-top: 9px;
  color: var(--color-accent-strong);
}
summary {
  cursor: pointer;
  min-height: 44px;
  padding: 8px 0;
  font-weight: 690;
  color: var(--color-accent);
}
details p {
  background: #eef4e8;
  padding: 12px 16px;
  border-radius: 14px;
}
.evidence {
  border-top: 1px solid var(--color-border);
  color: var(--color-text-soft);
  padding-top: 18px;
  font-size: .95rem;
  margin-bottom: 22px;
}
.evidence h2 {
  font-size: 1.1rem;
}
.made {
  border-top: 1px solid var(--color-border);
  padding-top: 18px;
  margin-bottom: 26px;
}
.made h2 {
  outline: none;
}
</style>
