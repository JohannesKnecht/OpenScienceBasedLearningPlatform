import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it } from 'vitest'
import FieldPicker from '../components/FieldPicker.vue'
import { allTracks, getTrackCourses } from '../content'
import { publicTestPlugin } from './publicHarness'

it('gives every study field its own artwork, link and course list', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/courses', name: 'courses', component: FieldPicker }],
  })
  await router.push('/courses')
  const fields = allTracks.filter((track) => track.tags.includes('first-semester'))
  const view = mount(FieldPicker, {
    global: { plugins: [router, publicTestPlugin] },
    slots: {
      default:
        '<template #default="{ courses }"><output v-for="course in courses" :key="course.id">{{ course.id }}</output></template>',
    },
  })
  const tiles = view.findAll('.fields a')
  expect(tiles.map((tile) => tile.get('span').element.firstChild?.textContent?.trim())).toEqual(
    fields.map((field) => field.title),
  )
  const drawings = tiles.map((tile) => tile.get('svg[aria-hidden="true"] g').element.innerHTML)
  expect(new Set(drawings).size).toBe(fields.length)
  for (const field of fields) {
    const tile = view.get(`[data-field="${field.id}"]`)
    await router.push(tile.attributes('href')!)
    expect(tile.attributes('aria-current')).toBe('true')
    expect(view.findAll('output').map((item) => item.text())).toEqual(
      getTrackCourses(field.id).map((course) => course.id),
    )
    expect(tile.attributes('href')).toBe('/courses')
  }
  view.unmount()
})
