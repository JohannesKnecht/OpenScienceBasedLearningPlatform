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
const destinations = [
  {
    to: '/learn',
    title: 'Learn',
    icon: '⌂',
    names: ['learn', 'lesson', 'lesson-legacy', 'practice', 'practice-legacy'],
  },
  { to: '/graph', title: 'Graph', icon: '◇', names: ['graph'] },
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
        <span class="brand-mark" aria-hidden="true">o.</span><span>{{ projectName }}</span>
      </RouterLink>
      <p class="eyebrow sidebar-label">Workspace</p>
      <nav class="workspace-nav" aria-label="Primary navigation">
        <RouterLink
          v-for="item in destinations"
          :key="item.to"
          :to="item.to"
          :class="{ 'is-active': item.names.includes(String(route.name)) }"
          :aria-current="item.names.includes(String(route.name)) ? 'page' : undefined"
        >
          <span class="nav-glyph" aria-hidden="true">{{ item.icon }}</span>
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
          ><span class="brand-mark" aria-hidden="true">o.</span>{{ shortName }}</RouterLink
        >
        <span class="desktop-topbar">{{ projectName }}</span>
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
