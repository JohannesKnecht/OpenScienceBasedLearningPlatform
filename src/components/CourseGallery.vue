<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { t } from '../lib/language'
import { hasStudyPath } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'
import SubjectArt, { fieldArt } from './SubjectArt.vue'

const { catalog } = useLearningWorkspace()
const programs = catalog.allTracks.filter(
  (track) => track.tags.includes('first-semester'),
)
const studyPaths = programs.every((track) => hasStudyPath(catalog, track.id))
const strip = ref<HTMLElement>()
const before = ref(false)
const after = ref(false)
let resize: ResizeObserver | undefined

function moved() {
  const box = strip.value
  if (!box) return
  before.value = box.scrollLeft > 2
  after.value = box.scrollWidth - box.clientWidth - box.scrollLeft > 2
}
function reveal(event: FocusEvent) {
  const link = event.currentTarget
  if (link instanceof HTMLElement && link.matches(':focus-visible')) {
    link.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'instant' })
  }
}
function turn(direction: number) {
  const box = strip.value
  if (box) box.scrollBy({ left: direction * box.clientWidth * 0.8 })
}
onMounted(() => {
  if (!strip.value) return
  moved()
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(moved)
    resize.observe(strip.value)
  }
})
onUnmounted(() => resize?.disconnect())
</script>

<template>
  <section v-if="programs.length" class="gallery" aria-labelledby="gallery-title">
    <header>
      <h2 id="gallery-title">{{ t(studyPaths ? 'Study paths' : 'Subject areas') }}</h2>
      <div v-if="before || after" class="ways">
        <button
          type="button"
          :disabled="!before"
          aria-controls="program-strip"
          :aria-label="t(studyPaths ? 'Previous study paths' : 'Previous subject areas')"
          @click="turn(-1)"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <button
          type="button"
          :disabled="!after"
          aria-controls="program-strip"
          :aria-label="t(studyPaths ? 'More study paths' : 'More subject areas')"
          @click="turn(1)"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg>
        </button>
      </div>
    </header>
    <ul id="program-strip" ref="strip" class="strip" @scroll.passive="moved">
      <li v-for="program in programs" :key="program.id">
        <RouterLink @focus="reveal" :to="{ name: 'courses', query: { field: program.id } }">
          <span class="art"><SubjectArt :subject="fieldArt(program)" /></span>
          <span class="title">{{ program.title }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.gallery {
  margin: 0 0 24px;
  min-width: 0;
  container-type: inline-size;
}
header,
.ways,
.strip,
a {
  display: flex;
  align-items: center;
}
header {
  justify-content: space-between;
  min-height: 44px;
}
h2 {
  font-size: 19px;
  font-weight: 780;
  letter-spacing: -0.035em;
}
button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  color: var(--color-heading);
  border: none;
  border-radius: 50%;
  background: transparent;
}
button:disabled {
  opacity: 0.35;
  cursor: default;
}
button svg {
  width: 19px;
  height: 19px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.strip {
  list-style: none;
  gap: 10px;
  padding: 4px;
  margin: 0 -4px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-padding-inline: 4px;
  scrollbar-width: none;
}
.strip::-webkit-scrollbar {
  display: none;
}
li {
  flex: none;
}
a {
  gap: 10px;
  padding: 8px 17px 8px 8px;
  border-radius: 16px;
  border: 1px solid var(--color-border);
  background: #fff;
  color: var(--color-heading);
  text-decoration: none;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  max-inline-size: min(20rem, 85cqi);
}
.title {
  min-inline-size: 0;
  hyphens: auto;
  overflow-wrap: break-word;
}
.art {
  display: grid;
  place-items: center;
  width: 54px;
  height: 48px;
  flex: none;
  border-radius: 10px;
  background: #e3f5e9;
}
.art svg {
  width: 45px;
  height: 38px;
}
li:nth-child(4n + 2) .art {
  background: #fff1d7;
}
li:nth-child(4n + 3) .art {
  background: #e2effd;
}
li:nth-child(4n) .art {
  background: #ede8fd;
}
a:hover,
button:enabled:hover {
  background: #edf8ef;
  border-color: #9dc8b4;
}
@media (max-width: 760px) {
  .gallery {
    margin-bottom: 16px;
  }
  h2 {
    font-size: 17px;
  }
  .strip {
    gap: 8px;
  }
  a {
    padding: 7px 13px 7px 7px;
    font-size: 14px;
    gap: 8px;
    border-radius: 14px;
  }
  .art {
    width: 46px;
    height: 44px;
  }
  .art svg {
    width: 39px;
    height: 34px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .strip {
    scroll-behavior: smooth;
  }
}
</style>
