<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

const { projectUrl, progressDescription, notices } = useLearningWorkspace()
const route = useRoute()
const items = [
  { to: '/courses', title: t('Courses') },
  { to: '/can', title: t('Learning stats') },
  ...(useRouter().hasRoute('backup') ? [{ to: '/backup', title: t('Save my progress') }] : []),
  { to: '/graph', title: t('How topics connect') },
  { to: '/how', title: t('How you learn here') },
]

const open = ref(false)
const id = useId()
const area = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
watch(
  () => route.fullPath,
  () => {

    if (area.value?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    open.value = false
  },
)
async function close() {
  if (!open.value) return
  open.value = false
  await nextTick()
  button.value?.focus()
}

function outside(event: Event) {
  if (!area.value?.contains(event.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('click', outside))
onUnmounted(() => document.removeEventListener('click', outside))
</script>

<template>
  <div ref="area" class="menu" @keydown.esc="close">
    <button
      ref="button"
      type="button"
      :aria-label="t('Menu')"
      :aria-expanded="open"
      :aria-controls="id"
      @click="open = !open"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14" /></svg>
    </button>
    <div v-show="open" :id="id" class="list">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        @click="item.to === route.path && close()"
        >{{ item.title }}</RouterLink
      >
      <a
        v-for="item in notices"
        :key="item.url"
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
        >{{ item.title }}</a
      >
      <a v-if="projectUrl" :href="projectUrl">{{ t('The project on GitHub') }}</a>
      <p v-if="progressDescription">{{ progressDescription }}</p>
    </div>
  </div>
</template>

<style scoped>
.menu {
  flex: none;
}
button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-text-soft);
  cursor: pointer;
}
button:hover,
button[aria-expanded='true'] {
  background: var(--color-surface-strong);
}
svg {
  width: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.list {
  position: absolute;
  top: calc(100% + 6px);
  right: clamp(14px, 3.75vw, 46px);
  z-index: 25;
  width: max-content;
  max-width: min(20rem, calc(100% - 28px));
  max-height: calc(100dvh - 100% - 16px);
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 6px 24px #20342b26;
}
.list a {
  display: flex;
  align-items: center;
  min-height: 46px;
  padding: 6px 12px;
  border-radius: 9px;
  color: var(--color-heading);
  font-size: 15px;
  text-decoration: none;
}
.list a:hover,
.list a[aria-current] {
  background: var(--color-surface-strong);
}
.list p {
  margin: 4px 0 0;
  padding: 9px 12px 6px;
  border-top: 1px solid var(--color-border);
  font-size: 12.5px;
}
</style>
