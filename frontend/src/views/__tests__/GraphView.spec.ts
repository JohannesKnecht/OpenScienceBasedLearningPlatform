import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GraphView from '../GraphView.vue'
import {
  allCourses,
  getLessonGraphPathLessonIds,
  getLessonGraphPredecessors,
  getOrderedCourseLessons,
  lessonGraphEdges,
  lessonGraphNodes,
} from '../../content'
import { useLearningProgress, publicTestPlugin } from '../../__tests__/publicHarness'

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/graph', name: 'graph', component: GraphView },
      { path: '/learn/:lesson?', component: { template: '<div />' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return mount(GraphView, { global: { plugins: [router, publicTestPlugin] } })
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

  it('exposes direct inputs separately from the whole prerequisite path', async () => {
    const view = await open('/graph?lesson=capstone-python')
    const inputs = getLessonGraphPredecessors('capstone-python')
    const path = getLessonGraphPathLessonIds(['capstone-python'])
    expect(inputs.length).toBeGreaterThan(1)
    expect(path.length - 1).toBeGreaterThan(inputs.length)
    const buttons = view.get('[aria-label="Direct prerequisites"]').findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(
      inputs.map((input) => input.shortTitle ?? input.title),
    )
    expect(view.get('.path-detail summary').text()).toContain('Full learning path')
    expect(view.findAll('.path-steps li')).toHaveLength(path.length)
    await buttons[0]!.trigger('click')
    expect(view.get('#selected-lesson').text()).toBe(inputs[0]!.title)
    view.unmount()
  })

  it('reflows a phone viewport into two columns without losing lessons', async () => {
    let resize!: (width: number) => void
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
          resize = (width) => callback([{ contentRect: { width } }])
        }
        observe() {}
        disconnect() {}
      },
    )
    try {
      const view = await open('/graph')
      const rowSize = () => {
        const rows = new Map<string, number>()
        for (const node of view.findAll('.graph-node')) {
          const y = (node.element as HTMLElement).style.top
          rows.set(y, (rows.get(y) ?? 0) + 1)
        }
        return Math.max(...rows.values())
      }
      resize(352)
      await view.vm.$nextTick()
      expect(rowSize()).toBe(2)
      expect(view.findAll('.graph-node')).toHaveLength(lessonGraphNodes.length)
      resize(680)
      await view.vm.$nextTick()
      expect(rowSize()).toBe(4)
      view.unmount()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('starts fitted with visible titles, supports touch pinch and resets without dropping nodes', async () => {
    const view = await open('/graph')
    const map = view.get('.map-overview')
    const stage = view.get('.map-stage')
    const rect = {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 360,
      bottom: 360,
      width: 360,
      height: 360,
      toJSON: () => ({}),
    }
    map.element.getBoundingClientRect = () => rect
    const n = view.findAll('.graph-node').length
    expect(view.get('.compact-name').text()).toBe('What is a program?')
    expect(stage.attributes('style')).toContain('scale(1)')
    const touch = (x: number) => ({ clientX: x, clientY: 180 })
    await map.trigger('touchstart', { touches: [touch(140), touch(220)] })
    await map.trigger('touchmove', { touches: [touch(100), touch(260)] })
    expect(stage.attributes('style')).toContain('scale(2)')
    expect(stage.classes()).toContain('show-full-titles')
    expect(view.findAll('.graph-node')).toHaveLength(n)
    await map.trigger('touchend', { touches: [] })
    const before = stage.attributes('style')
    await map.trigger('touchstart', { touches: [touch(180)] })
    await map.trigger('touchmove', { touches: [touch(210)] })
    expect(stage.attributes('style')).not.toBe(before)
    await map.trigger('touchend', { touches: [] })
    await view.get('button[aria-label="Reset zoom"]').trigger('click')
    expect(stage.attributes('style')).toContain('scale(1)')
    expect(view.findAll('.graph-node')).toHaveLength(n)
    view.unmount()
  })
})
