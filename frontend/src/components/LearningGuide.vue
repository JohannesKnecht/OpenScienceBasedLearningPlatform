<script setup lang="ts">
const principles = [
  {
    title: 'Active recall',
    icon: 'M6 9a6 6 0 1 1 10 4.5Q15 14.5 15 17H9q0-2.5-1-3.5A6 6 0 0 1 6 9ZM10 21h4m-2-4v-6m-2-2 2 2 2-2',
    text: 'Which values can one binary digit hold? Say your answer from memory before you reveal the card.',
  },
  {
    title: 'Spaced repetition',
    icon: 'M4 5v5h5M4.3 10a8 8 0 1 1 .8 6M12 8v4l3 2',
    text: 'Your rating sets the gap between reviews. A card you rate “Again” comes back sooner than one you rate “Easy”.',
  },
  {
    title: 'Interleaving',
    icon: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2.5 0 4.5-3.5m5-5Q17 6 19 6h2m-3-3 3 3-3 3',
    text: 'Courses take turns so you practise switching methods. A calculus lesson on slopes might lead into a computer science lesson on binary numbers.',
  },
  {
    title: 'Mastery learning',
    icon: 'M20 12a8 8 0 1 1-3-6.25M8 11l4 4 9-10',
    text: 'In a foundation lesson, solve two different problems correctly in a row to master the skill. Self-check modules record completion separately.',
  },
  {
    title: 'Knowledge graph',
    icon: 'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 8v4H5v3m7-3h7v3',
    text: 'Arrows show what to learn first. The path to derivatives starts with finding the slope between two points.',
  },
  {
    title: 'Cognitive load',
    icon: 'M3 19h6v-5h6V9h6V4M3 14h2m4-5h2m4-5h2',
    text: 'Working memory has limited space. Worked examples ask you to predict one step at a time, like the next binary digit.',
  },
]
</script>

<template>
  <details class="guide panel">
    <summary>
      <svg class="book" aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" />
      </svg>
      How this learning app works
      <svg class="chevron" aria-hidden="true" viewBox="0 0 24 24">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </summary>
    <p>
      Due cards come first. Then you get up to <strong>one new card a day</strong> across your whole
      plan, followed by skill reviews and new material.
    </p>
    <dl>
      <div v-for="principle in principles" :key="principle.title">
        <dt>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="principle.icon" /></svg>
          {{ principle.title }}
        </dt>
        <dd>{{ principle.text }}</dd>
      </div>
    </dl>
  </details>
</template>

<style scoped>
.guide {
  --inset: clamp(16px, 3vw, 26px);
  width: 100%;
  max-width: 46rem;
  margin-inline: auto;
  color: var(--color-text-soft);
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}
summary,
dt {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--color-heading);
  font-weight: 720;
  line-height: 1.35;
}
summary {
  padding: 1rem var(--inset);
  border-radius: inherit;
  font-size: 1rem;
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
summary:focus-visible {
  outline-offset: -3px;
}
summary:hover {
  background: var(--color-surface-subtle);
}
svg {
  flex: none;
  width: 1.25rem;
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.book {
  box-sizing: content-box;
  padding: 0.45rem;
  border-radius: 0.65rem;
  background: #e2f5eb;
}
.chevron {
  margin-left: auto;
}
[open] .chevron {
  transform: rotate(180deg);
}
p {
  margin: 0.6rem var(--inset) 1.2rem;
}
dl {
  margin: 0 var(--inset);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  column-gap: 2rem;
}
dl div {
  padding-block: 1rem;
  border-top: 1px solid var(--color-border);
}
dt {
  font-size: 0.96rem;
  margin-bottom: 0.4rem;
}
</style>
