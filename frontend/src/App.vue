<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'

const route = useRoute()
const destinations = [
  {
    to: '/learn',
    title: 'Learn',
    icon: '⌂',
    names: [
      'learn',
      'flashcards',
      'lesson',
      'lesson-legacy',
      'practice',
      'practice-legacy',
      'diagnostic',
    ],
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
      <RouterLink class="workspace-brand" to="/learn" aria-label="OSBLP home">
        <span class="brand-mark" aria-hidden="true">o.</span
        ><span>Open Science<br />Learning Platform</span>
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
        <strong>Open Science Based Learning Platform</strong>
        <span>Your progress stays in this browser.</span>
        <a href="https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform"
          >View project on GitHub ↗</a
        >
      </footer>
    </aside>
    <div class="workspace-body" :class="{ 'map-workspace': route.name === 'graph' }">
      <header class="workspace-topbar">
        <RouterLink class="mobile-brand" to="/learn"
          ><span class="brand-mark" aria-hidden="true">o.</span>OSBLP</RouterLink
        >
        <span class="desktop-topbar">Open Science Based Learning Platform</span>
        <span class="local-pill"><i aria-hidden="true"></i> Local progress</span>
      </header>
      <main id="workspace-content" class="workspace-content" tabindex="-1">
        <nav
          v-if="route.name === 'learn' || route.name === 'flashcards'"
          class="study-navigation"
          aria-label="Study modes"
        >
          <RouterLink
            :to="{ name: 'learn' }"
            :aria-current="route.name === 'learn' ? 'page' : undefined"
            >Lessons</RouterLink
          >
          <RouterLink
            to="/learn/cards"
            :aria-current="route.name === 'flashcards' ? 'page' : undefined"
            >Flashcards</RouterLink
          >
        </nav>
        <RouterView />
      </main>
    </div>
  </div>
</template>
