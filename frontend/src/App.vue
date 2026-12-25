<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'

import { t } from './lib/language'
import LanguageToggle from './components/LanguageToggle.vue'
import { useLearningWorkspace } from './lib/workspace'

const {
  projectName,
  progressControl,
  shortName,
  projectUrl,
  progressLabel,
  progressDescription,
  session,
  content,
  untranslated,
} = useLearningWorkspace()
const route = useRoute()
const showSession = computed(
  () =>
    session.state.active &&
    route.name !== 'graph' &&
    route.name !== 'method' &&
    route.name !== 'play' &&
    !(route.name === 'learn' && route.query.session !== 'active'),
)
/** A small lesson has the page for itself. */
const focused = computed(() => route.name === 'play')
const english = computed(() => {
  const { id, courseId, course: played } = route.params
  const course = { module: id, course: courseId, play: played }[String(route.name)]
  return typeof course === 'string' && !!untranslated?.has(course)
})
const phases = [
  { id: 'lesson', title: t('Lesson') },
  { id: 'review', title: t('Reviews') },
  { id: 'newCards', title: t('New cards') },
] as const
const activePage = computed(() => (route.meta.workshop ? 'courses' : String(route.name)))
const destinations = [
  {
    to: '/learn',
    title: t('Learn'),
    icon: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    names: ['learn', 'lesson', 'lesson-legacy', 'practice', 'practice-legacy'],
  },
  {
    to: '/courses',
    title: t('Courses'),
    icon: 'M3 4h5v16H3zM8 4h5v16H8zM14 5l4-1 4 15-4 1zM4 8h3m2 8h3',
    names: ['courses', 'module', 'course', 'play'],
  },
  {
    to: '/graph',
    title: t('Graph'),
    icon: 'M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M10 7l-4 8m8-8 4 8M8 18h8',
    names: ['graph'],
  },
  {
    to: '/method',
    title: t('How it works'),
    icon: 'M9 17v-1c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7v1H9ZM9 21h6m-3-4v-6L9.5 8.5M12 11l2.5-2.5',
    names: ['method'],
  },
]
if (useRouter().hasRoute('backup')) {
  destinations.push({
    to: '/backup',
    title: t('Backup'),
    icon: 'M12 3v12m-5-5 5 5 5-5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6',
    names: ['backup'],
  })
}
const topbarTitle = computed(() => {
  if (activePage.value === 'graph') return t('Knowledge graph')
  if (activePage.value === 'method') return t('How it works')
  if (activePage.value === 'backup') return t('Your progress')
  if (['courses', 'course', 'module'].includes(activePage.value)) return t('Course library')
  return t('Learning workspace')
})
</script>

<template>
  <div class="workspace" :class="{ focused }">
    <a
      class="skip-link"
      href="#workspace-content"
      @click.prevent="
        ($event.currentTarget as HTMLElement)
          .closest('.workspace')
          ?.querySelector<HTMLElement>('main')
          ?.focus()
      "
      >{{ t('Skip to content') }}</a
    >
    <aside v-if="!focused" class="workspace-sidebar">
      <RouterLink
        class="workspace-brand"
        to="/learn"
        :aria-label="t('{name} home', { name: projectName })"
      >
        <img class="brand-mark" src="./assets/osblp.svg" alt="" /><span>{{ projectName }}</span>
      </RouterLink>
      <p class="eyebrow sidebar-label">{{ t('Workspace') }}</p>
      <nav class="workspace-nav" :aria-label="t('Primary navigation')">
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
        <a v-if="projectUrl" :href="projectUrl">{{ t('View project on GitHub ↗') }}</a>
      </footer>
    </aside>
    <div class="workspace-body" :class="{ 'map-workspace': route.name === 'graph' }">
      <header v-if="!focused" class="workspace-topbar">
        <RouterLink class="mobile-brand" to="/learn"
          ><img class="brand-mark" src="./assets/osblp.svg" alt="" />{{ shortName }}</RouterLink
        >
        <span class="desktop-topbar">{{ topbarTitle }}</span>
        <component :is="progressControl" v-if="progressControl" />
        <span v-else-if="progressLabel" class="local-pill"
          ><i aria-hidden="true"></i> {{ progressLabel }}</span
        >
        <LanguageToggle />
      </header>
      <main id="workspace-content" class="workspace-content" tabindex="-1">
        <section
          v-if="showSession"
          class="session-progress"
          :aria-label="t('Learning session progress')"
        >
          <div class="session-progress-meta">
            <strong>{{ session.state.label }}</strong>
            <span>{{
              t('{done} / {total} steps', {
                done: session.completedSteps,
                total: session.totalSteps,
              })
            }}</span>
          </div>
          <progress
            :value="session.completedSteps"
            :max="Math.max(1, session.totalSteps)"
            :aria-label="t('Session steps completed')"
          />
          <ol class="session-phases">
            <li
              v-for="phase in phases"
              :key="phase.id"
              :aria-current="session.state.phase === phase.id ? 'step' : undefined"
              :class="{ active: session.state.phase === phase.id }"
            >
              <strong>{{ phase.title }}</strong>
              <span>{{ t('{n} left', { n: session.state.remaining[phase.id] }) }}</span>
            </li>
          </ol>
        </section>
        <p v-if="content?.state.failed" class="content-status" role="alert">
          {{ content.failure ?? t('Some texts could not be loaded. Check your connection.') }}
          <button type="button" class="ui-button" @click="content.retry()">
            {{ t('Try again') }}
          </button>
        </p>
        <p v-else-if="content?.state.waiting" class="content-status" role="status">
          {{ t('Loading texts…') }}
        </p>
        <p v-if="english" class="content-status" role="note">
          {{ t('This course is not translated yet. Its texts are in English.') }}
        </p>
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
.session-phases {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  margin: 0.3rem 0 0;
  padding: 0;
  gap: 0.4rem;
}
.session-phases li {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
  font-size: 0.72rem;
  padding: 0.4rem;
  border-radius: 0.45rem;
  background: var(--color-surface-subtle);
}
.session-phases li.active {
  outline: 2px solid var(--color-accent, #2b5b46);
  color: var(--color-text);
}
.session-phases li span {
  white-space: nowrap;
}
.session-progress progress {
  display: block;
  width: 100%;
  height: 0.6rem;
  accent-color: var(--color-accent, #2b5b46);
}
</style>
