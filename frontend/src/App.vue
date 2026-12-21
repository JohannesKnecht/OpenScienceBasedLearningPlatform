<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

import { useLearningWorkspace } from './lib/workspace'

const {
  projectName,
  progressControl,
  shortName,
  projectUrl,
  progressLabel,
  progressDescription,
  session,
} = useLearningWorkspace()
const route = useRoute()
const showSession = computed(
  () =>
    session.state.active &&
    route.name !== 'graph' &&
    !(route.name === 'learn' && route.query.session !== 'active'),
)
const recalling = computed(() =>
  ['Daily card', 'Card review', 'Review'].includes(session.state.label),
)
const stepNumber = computed(() => Math.min(session.state.completed + 1, session.limit))
const activePage = computed(() => (route.meta.workshop ? 'courses' : String(route.name)))
const destinations = [
  {
    to: '/learn',
    title: 'Learn',
    icon: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    names: ['learn', 'lesson', 'lesson-legacy', 'practice', 'practice-legacy'],
  },
  {
    to: '/courses',
    title: 'Courses',
    icon: 'M3 4h5v16H3zM8 4h5v16H8zM14 5l4-1 4 15-4 1zM4 8h3m2 8h3',
    names: ['courses'],
  },
  {
    to: '/graph',
    title: 'Graph',
    icon: 'M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M10 7l-4 8m8-8 4 8M8 18h8',
    names: ['graph'],
  },
]
</script>

<template>
  <div class="workspace">
    <a
      class="skip-link"
      href="#workspace-content"
      @click.prevent="
        ($event.currentTarget as HTMLElement)
          .closest('.workspace')
          ?.querySelector<HTMLElement>('main')
          ?.focus()
      "
      >Skip to content</a
    >
    <aside class="workspace-sidebar">
      <RouterLink class="workspace-brand" to="/learn" :aria-label="`${projectName} home`">
        <img class="brand-mark" src="./assets/osblp.svg" alt="" /><span>{{ projectName }}</span>
      </RouterLink>
      <p class="eyebrow sidebar-label">Workspace</p>
      <nav class="workspace-nav" aria-label="Primary navigation">
        <RouterLink
          v-for="item in destinations"
          :key="item.to"
          :to="item.to"
          :class="{ 'is-active': item.names.includes(activePage) }"
          :aria-current="item.names.includes(activePage) ? 'page' : undefined"
        >
          <svg
            aria-hidden="true"
            class="nav-glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linejoin="round"
          >
            <path :d="item.icon" />
          </svg>
          <span>{{ item.title }}</span>
        </RouterLink>
      </nav>
      <footer class="sidebar-footer">
        <strong>{{ projectName }}</strong>
        <span v-if="progressDescription">{{ progressDescription }}</span>
        <a v-if="projectUrl" :href="projectUrl">View project on GitHub ↗</a>
      </footer>
    </aside>
    <div class="workspace-body" :class="{ 'map-workspace': route.name === 'graph' }">
      <header class="workspace-topbar">
        <RouterLink class="mobile-brand" to="/learn"
          ><img class="brand-mark" src="./assets/osblp.svg" alt="" />{{ shortName }}</RouterLink
        >
        <span class="desktop-topbar">{{
          activePage === 'graph'
            ? 'Knowledge graph'
            : activePage === 'courses'
              ? 'Course library'
              : 'Learning workspace'
        }}</span>
        <component :is="progressControl" v-if="progressControl" />
        <span v-else-if="progressLabel" class="local-pill"
          ><i aria-hidden="true"></i> {{ progressLabel }}</span
        >
      </header>
      <main id="workspace-content" class="workspace-content" tabindex="-1">
        <section v-if="showSession" class="session-progress" aria-label="Learning session progress">
          <div class="session-progress-meta">
            <strong>{{ session.state.label }}</strong>
            <span v-if="recalling">Daily recall</span>
            <span v-else-if="session.state.label !== 'Session complete'"
              >Step {{ stepNumber }} of {{ session.limit }}</span
            >
            <span v-else>{{ session.state.completed }} completed</span>
          </div>
          <progress
            v-if="!recalling"
            :value="session.state.completed"
            :max="session.limit"
            aria-label="Session steps completed"
          />
        </section>
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.session-progress {
  display: grid;
  gap: 0.25rem;
  max-width: 46rem;
  margin: 0 auto 0.9rem;
  padding: 0.5rem 0.75rem;
  color: var(--color-text-soft);
}
.session-progress-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 0.1rem;
  gap: 0.5rem;
  font-size: 0.85rem;
}
.session-progress progress {
  display: block;
  width: 100%;
  height: 0.6rem;
  accent-color: var(--color-accent, #2b5b46);
}
</style>
