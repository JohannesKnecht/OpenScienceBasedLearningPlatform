<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'

import { t } from './lib/language'
import AppMenu from './components/AppMenu.vue'
import EnglishNote from './components/EnglishNote.vue'
import FocusBar from './components/FocusBar.vue'
import LanguageToggle from './components/LanguageToggle.vue'
import { wayBack } from './lib/round'
import { lessonsLearned } from './lib/smallLessons'
import { useLearningWorkspace } from './lib/workspace'

const {
  catalog,
  projectName,
  progressControl,
  shortName,
  notices,
  progress,
  progressLabel,
  rounds,
  content,
} = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const main = ref<HTMLElement>()

router.afterEach(async (to, from, failure) => {
  if (failure || !from.matched.length || to.path === from.path) return
  await nextTick()
  const { activeElement, body } = document
  if (!activeElement || activeElement === body) main.value?.focus({ preventScroll: true })
})

const longer = computed(
  () =>
    ['lesson', 'lesson-legacy', 'practice', 'practice-legacy'].includes(String(route.name)) ||
    (route.name === 'module' && route.query.session === 'active'),
)

const visiting = computed(() =>
  ['module', 'course'].includes(String(route.name)) ? wayBack(route) : undefined,
)

const focused = computed(
  () =>
    longer.value ||
    !!visiting.value ||
    ['play', 'round', 'find', 'again'].includes(String(route.name)),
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
    title: t('Today'),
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
    to: '/can',
    title: t('What I can do'),
    icon: 'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M7.5 12.5l3 3 6-6.5',
    names: ['can'],
  },
]

const hasTabs = computed(() => lessonsLearned(progress.progressState) > 0)
const isAway = computed(() => !hasTabs.value && activePage.value !== 'learn')
</script>

<template>
  <div class="workspace" :class="{ focused, tabbed: hasTabs, 'with-map': activePage === 'graph' }">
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
    <header v-if="!focused" class="workspace-topbar">

      <RouterLink
        class="workspace-brand"
        to="/learn"
        :aria-label="isAway ? undefined : t('{name} home', { name: projectName })"
      >
        <img class="brand-mark" src="./assets/osblp.svg" alt="" />{{
          isAway ? t('← Start page') : shortName
        }}
      </RouterLink>
      <nav v-if="hasTabs" class="workspace-nav" :aria-label="t('Primary navigation')">
        <RouterLink
          v-for="item in destinations"
          :key="item.to"
          :to="item.to"
          :class="{ 'is-active': item.names.includes(activePage) }"
          :aria-current="item.names.includes(activePage) ? 'page' : undefined"
        >
          <svg aria-hidden="true" class="nav-glyph" viewBox="0 0 24 24">
            <path :d="item.icon" />
          </svg>
          <span>{{ item.title }}</span>
        </RouterLink>
      </nav>
      <component :is="progressControl" v-if="progressControl" />
      <span v-else-if="progressLabel" class="local-pill"
        ><i aria-hidden="true"></i> {{ progressLabel }}</span
      >
      <AppMenu />
      <LanguageToggle />
    </header>
    <main id="workspace-content" ref="main" class="workspace-content" tabindex="-1">
      <FocusBar
        v-if="longer || visiting"
        :to="visiting?.to ?? '/learn'"
        :value="rounds.share()"
        :label="visiting && visiting.to.name !== 'round' ? undefined : t('This round')"
      />
      <p v-if="content?.state.readOnly" class="content-status" role="alert">
        {{ t('Storage error. Your saved progress will not be overwritten.') }}
        <RouterLink to="/backup">{{ t('Save my progress') }}</RouterLink>
      </p>
      <p v-if="content && (content.state.failed || (content.state.retryPath && route.query.retry === '1'))" class="content-status" role="alert">
        {{ t('Some texts could not be loaded. Check your connection.') }}
        <button type="button" class="ui-button" @click="content.state.retryPath && route.query.retry === '1' ? router.replace(content.state.retryPath) : content.retry()">
          {{ t('Try again') }}
        </button>
      </p>
      <p v-else-if="content?.state.waiting" class="content-status" role="status">
        {{ t('Loading texts…') }}
      </p>
      <EnglishNote :course="course" />
      <RouterView />
    </main>
    <footer v-if="notices?.length && activePage !== 'graph'" class="workspace-notices">
      <a
        v-for="item in notices"
        :key="item.url"
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
        >{{ item.title }}</a
      >
    </footer>
  </div>
</template>
