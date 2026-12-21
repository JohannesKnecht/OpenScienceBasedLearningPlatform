import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import GraphView from '../GraphView.vue'
import {
  allCourses,
  getLessonGraphPathLessonIds,
  getOrderedCourseLessons,
  lessonGraphEdges,
  lessonGraphNodes,
} from '../../content'
import { useLearningProgress } from '../../lib/progress'

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/graph', name: 'graph', component: GraphView },
      { path: '/learn/:lesson', component: { template: '<div />' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return mount(GraphView, { global: { plugins: [router] } })
}

describe('unified graph', () => {
  beforeEach(() => useLearningProgress().resetProgress())

  it('keeps the same nodes, coordinates and edges when course focus changes', async () => {
    const view = await open('/graph')
    const group = view.get('.graph-scope')
    const board = view.get('.map-overview').element
    const nodeLayout = () =>
      view
        .findAll('.graph-node')
        .map((node) => [node.attributes('data-lesson-id'), node.attributes('style')])
    const edgeLayout = () =>
      view
        .findAll('.map-arrows > path')
        .map((edge) => [edge.attributes('data-edge-id'), edge.attributes('d')])
    expect(group.get('button').attributes('aria-pressed')).toBe('true')
    expect(view.findAll('.context-node')).toHaveLength(0)
    const nodes = nodeLayout()
    const edges = edgeLayout()
    expect(nodes).toHaveLength(lessonGraphNodes.length)
    expect(edges).toHaveLength(lessonGraphEdges.length)
    expect(view.find('.map-scroll').exists()).toBe(false)
    for (const node of view.findAll('.graph-node')) {
      const css = (node.element as HTMLButtonElement).style
      const x = parseFloat(css.left),
        y = parseFloat(css.top)
      const width = parseFloat(css.getPropertyValue('--hit-width'))
      expect(x - width / 2).toBeGreaterThanOrEqual(-1e-8)
      expect(x + width / 2).toBeLessThanOrEqual(100 + 1e-8)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(100)
      expect(node.attributes('aria-label')).toBeTruthy()
    }

    for (const course of allCourses) {
      await group.get(`button[aria-label="${course.title}"]`).trigger('click')
      expect(view.get('.map-overview').element).toBe(board)
      expect(nodeLayout()).toEqual(nodes)
      expect(edgeLayout()).toEqual(edges)
      const focus = getLessonGraphPathLessonIds(
        getOrderedCourseLessons(course.id).map((lesson) => lesson.id),
      )
      expect(
        view
          .findAll('.focus-node')
          .map((node) => node.attributes('data-lesson-id'))
          .sort(),
      ).toEqual(focus.slice().sort())
    }

    await group.get('button').trigger('click')
    expect(view.findAll('.context-node')).toHaveLength(0)
    view.unmount()
  })

  it('can select a lesson and display its prerequisite path while a different course is focused', async () => {
    const course = allCourses.find((item) => getOrderedCourseLessons(item.id).length > 0)
    expect(course).toBeDefined()
    const view = await open(`/graph?course=${course!.id}`)
    const candidate = view.find('.context-node')
    expect(candidate.exists()).toBe(true)
    const selected = lessonGraphNodes.find(
      (node) => node.lessonId === candidate.attributes('data-lesson-id'),
    )
    await candidate.trigger('click')
    expect(candidate.attributes('aria-pressed')).toBe('true')
    expect(view.get('#selected-lesson').text()).toBe(selected?.title)
    view.unmount()
  })
})
