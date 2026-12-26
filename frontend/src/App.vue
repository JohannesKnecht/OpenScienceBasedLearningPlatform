<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'

import { t } from './lib/language'
import EnglishNote from './components/EnglishNote.vue'
import FocusBar from './components/FocusBar.vue'
import LanguageToggle from './components/LanguageToggle.vue'
import { useLearningWorkspace } from './lib/workspace'

const {
  catalog,
  projectName,
  progressControl,
  shortName,
  projectUrl,
  progressLabel,
  progressDescription,
  rounds,
  content,
} = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const main = ref<HTMLElement>()
/** The button that led to a new page is gone with the old one. A screen reader goes on at the start of the new page. */
router.afterEach(async (to, from, failure) => {
  if (failure || !from.matched.length || to.path === from.path) return
  await nextTick()
  const { activeElement, body } = document
  if (!activeElement || activeElement === body) main.value?.focus({ preventScroll: true })
})
/** The older, longer lessons of a round. They have no way out of their own. */
const longer = computed(
  () =>
    ['lesson', 'lesson-legacy', 'practice', 'practice-legacy'].includes(String(route.name)) ||
    (route.name === 'module' && route.query.session === 'active'),
)
/** A learner in the middle of a round looks at an older lesson again. */
const visiting = computed(
  () => ['module', 'course'].includes(String(route.name)) && route.query.from === 'round',
)
/** A learner in a lesson sees nothing else. */
const focused = computed(
  () => longer.value || visiting.value || ['play', 'round', 'find'].includes(String(route.name)),
)
const course = computed(() => {
  const { id, courseId, lessonSlug } = route.params
  if (lessonSlug) return catalog.getLessonModule(String(lessonSlug))?.courseId
  return { module: id, course: courseId }[String(route.name)]
})
const activePage = computed(() => (route.meta.workshop ? 'courses' : String(route.name)))
const destinations = [
  {
    to: '/learn',
    title: t('Learn'),
    icon: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    names: ['learn'],
  },
  {
    to: '/courses',
    title: t('Courses'),
    icon: 'M3 4h5v16H3zM8 4h5v16H8zM14 5l4-1 4 15-4 1zM4 8h3m2 8h3',
    names: ['courses', 'module', 'course'],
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
if (router.hasRoute('backup')) {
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
      <main id="workspace-content" ref="main" class="workspace-content" tabindex="-1">
        <FocusBar
          v-if="longer || visiting"
          :to="{ name: visiting ? 'round' : 'learn' }"
          :value="rounds.share()"
          :label="t('This round')"
        />
        <p v-if="content?.state.failed" class="content-status" role="alert">
          {{ content.failure ?? t('Some texts could not be loaded. Check your connection.') }}
          <button type="button" class="ui-button" @click="content.retry()">
            {{ t('Try again') }}
          </button>
        </p>
        <p v-else-if="content?.state.waiting" class="content-status" role="status">
          {{ t('Loading texts…') }}
        </p>
        <EnglishNote :course="course" />
        <RouterView />
      </main>
    </div>
  </div>
</template>
