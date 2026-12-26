import { expect, it } from 'vitest'
import { allTracks, getTrackCourses } from '../content'
import { openApp } from './appHarness'

it('gives every study field its own artwork, link and course list', async () => {
  const { wrapper: view, router } = await openApp('/courses')
  const fields = allTracks.filter((track) => track.tags.includes('first-semester'))
  const tiles = view.findAll('.fields a')
  expect(tiles.map((tile) => tile.get('span').element.firstChild?.textContent?.trim())).toEqual(
    fields.map((field) => field.title),
  )
  const drawings = tiles.map((tile) => tile.get('svg[aria-hidden="true"] g').element.innerHTML)
  expect(new Set(drawings).size).toBe(fields.length)
  for (const field of fields) {
    const tile = view.get(`[data-field="${field.id}"]`)
    await router.push(tile.attributes('href')!)
    const current = view.get(`[data-field="${field.id}"]`)
    expect(current.attributes('aria-current')).toBe('true')
    expect(
      view
        .findAll('.subject[data-course]')
        .map((item) => item.attributes('data-course'))
        .filter((id) => field.courseIds.includes(id!))
        .sort(),
    ).toEqual(
      getTrackCourses(field.id)
        .map((course) => course.id)
        .sort(),
    )
    expect(current.attributes('href')).toBe('/courses')
  }
  view.unmount()
})
