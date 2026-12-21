import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GraphView from '../GraphView.vue'
import { graphColumns, graphLayout, paintEdges } from '../../lib/graphLayout'
import {
  allCourses,
  allTracks,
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
      { path: '/courses/module/:id', name: 'module', component: { template: '<div />' } },
      { path: '/courses/:courseId', name: 'course', component: { template: '<div />' } },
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

  it('opens a course inside a study program from a direct link and follows focus changes', async () => {
    const view = await open('/graph?field=field-cs&course=cs-structures')
    const focus = view.get<HTMLSelectElement>('select[aria-label="Course focus"]')
    expect(focus.findAll('optgroup').map((group) => group.attributes('label'))).toEqual([
      'Study programs',
      'Courses',
    ])
    expect(focus.element.value).toBe('cs-structures')
    expect(view.get('[data-node="cs-structures"]').attributes('aria-pressed')).toBe('true')
    expect(view.get('aside a').attributes('href')).toBe('/courses/module/cs-structures')
    await focus.setValue('math-projection')
    await flushPromises()
    expect(view.vm.$route.query).toEqual({ field: 'field-math', course: 'math-projection' })
    expect(view.get('[data-node="math-projection"]').attributes('aria-pressed')).toBe('true')
    await view.get('.program-graph .back').trigger('click')
    await flushPromises()
    expect(view.vm.$route.query).toEqual({ field: 'field-math' })
    expect(view.find('.program-graph aside').exists()).toBe(false)
    expect(focus.element.value).toBe('field-math')
    await view.get('[data-node="math-sequences"]').trigger('click')
    await flushPromises()
    expect(view.vm.$route.query).toEqual({ field: 'field-math', course: 'math-sequences' })
    await focus.setValue('computer-science')
    await flushPromises()
    expect(view.find('.program-graph').exists()).toBe(false)
    expect(view.get('[data-lesson-id="program"]').attributes('aria-pressed')).toBe('true')
    view.unmount()
  })

  it('groups both computing courses with their own lessons and cross-subject inputs', async () => {
    const view = await open('/graph')
    const landmarks = view.findAll('.landmark[data-lane="cs"]').map((item) => item.text())
    for (const title of ['Machine Learning', 'Artificial Intelligence']) {
      expect(landmarks.some((text) => text.includes(title))).toBe(true)
    }
    expect(getLessonGraphPathLessonIds(['ai-astar'])).toContain('cs-bfs')
    expect(getLessonGraphPathLessonIds(['ml-descent'])).toContain('calc-derivative')
    expect(getLessonGraphPathLessonIds(['ml-descent'])).not.toContain('ai-astar')
    view.unmount()
  })

  it(
    'keeps the same nodes, coordinates and edges when course focus changes',
    { timeout: 15000 },
    async () => {
      const view = await open('/graph')
      const group = view.get('select[aria-label="Course focus"]')
      const board = view.get('.map-overview').element
      const nodeLayout = () =>
        Array.from(board.querySelectorAll('.graph-node'), (node) => [
          node.getAttribute('data-lesson-id'),
          node.getAttribute('style'),
        ])
      const edgeLayout = () =>
        Array.from(board.querySelectorAll('.map-arrows > path'), (edge) => [
          edge.getAttribute('data-edge-id'),
          edge.getAttribute('d'),
        ])
      expect((group.element as HTMLSelectElement).value).toBe('')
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
        await group.setValue(course.id)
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

      await group.setValue('')
      expect(view.findAll('.context-node')).toHaveLength(0)
      view.unmount()
    },
  )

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

  it('isolates direct connections, follows a dependency and restores the complete map', async () => {
    const view = await open('/graph?lesson=ee-divider')
    const [map, connections] = view.findAll('.map-mode button')
    await connections!.trigger('click')
    const directEdges = lessonGraphEdges.filter(
      (e) => e.fromLessonId === 'ee-divider' || e.toLessonId === 'ee-divider',
    )
    expect(view.findAll('.map-arrows > path').map((e) => e.attributes('data-edge-id'))).toEqual(
      directEdges.map((e) => e.id),
    )
    expect(view.findAll('.graph-node')).toHaveLength(directEdges.length + 1)
    await view.get('[data-lesson-id="ee-resistor"]').trigger('click')
    expect(view.get('#selected-lesson').text()).toBe('Resistor conventions')
    expect(view.find('[data-lesson-id="ee-loop"]').exists()).toBe(false)
    await map!.trigger('click')
    expect(view.findAll('.graph-node')).toHaveLength(lessonGraphNodes.length)
    expect(view.get('[data-lesson-id="ee-resistor"]').attributes('aria-pressed')).toBe('true')
    view.unmount()
  })

  it('shows only the upstream path across subjects and recalculates it when stepping back', async () => {
    const view = await open('/graph?course=electrical-engineering&lesson=ee-rc')
    const pathButton = view.findAll('.map-mode button').find((button) => button.text() === 'Path')!
    await pathButton.trigger('click')
    const ids = () =>
      view
        .findAll('.graph-node')
        .map((node) => node.attributes('data-lesson-id'))
        .sort()
    expect(ids()).toEqual(getLessonGraphPathLessonIds(['ee-rc']).sort())
    expect(ids()).toContain('eng-decay')
    expect(ids()).toContain('ap-work')
    expect(ids()).toContain('em-cap')
    expect(ids()).not.toContain('ee-filter')
    expect(view.get('.map-overview').attributes('aria-label')).toBe('Prerequisite path')
    await view.get('[data-lesson-id="eng-decay"]').trigger('click')
    const upstream = getLessonGraphPathLessonIds(['eng-decay'])
    expect(ids()).toEqual(upstream.slice().sort())
    expect(ids()).toContain('eng-rate')
    expect(ids()).not.toContain('ee-rc')
    const links = lessonGraphEdges.filter(
      (e) => upstream.includes(e.fromLessonId) && upstream.includes(e.toLessonId),
    )
    expect(view.findAll('.map-arrows > path')).toHaveLength(links.length)
    expect(view.get('.map-arrows > :last-child').classes()).toContain('selected-lines')
    view.unmount()
  })

  it.each([248, 282, 352, 390, 430])('keeps graph markers separated on a %i px board', (width) => {
    const selectedId = 'ee-resistor'
    const pathIds = getLessonGraphPathLessonIds([selectedId])
    const courseByModule = new Map(
      allCourses.flatMap((course) => course.moduleIds.map((id) => [id, course] as const)),
    )
    const source = {
      nodes: lessonGraphNodes,
      edges: lessonGraphEdges,
      courseByModule,
      selectedId,
      pathIds,
    }
    for (const mode of ['Map', 'Connections', 'Path'] as const) {
      const graph = graphLayout(source, mode, graphColumns(width))
      const half = graph.hitWidth / 2
      const previous = new Map<number, number>()
      const positions = new Map(graph.layout.map((node) => [node.lessonId, node]))
      for (const node of graph.layout) {
        expect(node.x - half).toBeGreaterThanOrEqual(previous.get(node.y) ?? 0)
        expect(node.x + half).toBeLessThanOrEqual(100)
        expect(node.y).toBeGreaterThanOrEqual(50)
        expect(node.y + 50).toBeLessThanOrEqual(graph.height)
        previous.set(node.y, node.x + half)
      }
      const rows = [...previous.keys()]
      expect(rows.slice(1).every((y, i) => y - rows[i]! >= 100)).toBe(true)
      const paint = paintEdges(graph, selectedId, new Set(pathIds), null)
      for (const edge of graph.edges) {
        const source = positions.get(edge.fromLessonId)!
        const target = positions.get(edge.toLessonId)!
        expect(source.lane !== target.lane || source.y < target.y).toBe(true)
        expect(edge.d).not.toMatch(/NaN|Infinity|undefined/)
      }
      const incident = graph.edges.filter((edge) =>
        [edge.fromLessonId, edge.toLessonId].includes(selectedId),
      )
      expect(paint.direct).toEqual(incident.map((edge) => edge.d).join(' '))
    }
  })

  it('searches a course and its prerequisites and updates path progress', async () => {
    const view = await open('/graph?course=electrical-engineering')
    const search = view.get('input[type="search"]')
    await search.setValue('program')
    expect(view.findAll('.index-node')).toHaveLength(0)
    await search.setValue('Exponential relaxation')
    await search.trigger('keydown.enter')
    expect(view.get('[data-lesson-id="eng-decay"]').attributes('aria-pressed')).toBe('true')
    expect(view.get('#path-progress').attributes('max')).toBe(
      String(getLessonGraphPathLessonIds(['eng-decay']).length),
    )
    await view.get('select[aria-label="Course focus"]').setValue('electrical-engineering')
    expect(view.find('#selected-lesson').exists()).toBe(false)
    expect(view.get('[data-lesson-id="ee-resistor"]').attributes('aria-pressed')).toBe('true')
    view.unmount()
  })

  it('opens the details only on request and keeps the selected skill after closing', async () => {
    const view = await open('/graph')
    expect(view.find('.path-panel').exists()).toBe(false)
    const skill = view.get('[data-lesson-id="program"]')
    await skill.trigger('click')
    expect(view.get('#selected-lesson').text()).toBe('What is a program?')
    await view.get('button[aria-label="Close lesson details"]').trigger('click')
    expect(view.find('.path-panel').exists()).toBe(false)
    expect(skill.attributes('aria-pressed')).toBe('true')
    view.unmount()
  })

  it('jumps to any subject without changing course focus or selecting another lesson', async () => {
    const view = await open('/graph?course=computer-science')
    const board = view.get('.map-overview').element
    const menu = view.get<HTMLSelectElement>('select[aria-label="Jump to a subject"]')
    const lanes = view.findAll('.column').map((column) => column.attributes('data-lane'))
    const options = menu.findAll('option:not(:disabled)')
    expect(options.map((option) => option.attributes('value'))).toEqual(lanes)
    const buttons = view.findAll('.subjects button')
    expect(options.map((option) => option.text())).toEqual(buttons.map((button) => button.text()))
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>()
    Object.defineProperties(board, {
      scrollWidth: { value: lanes.length * 300 },
      clientWidth: { value: 320 },
      scrollTo: { value: scrollTo },
    })
    for (const [index, lane] of lanes.entries()) {
      await menu.setValue(lane)
      expect(menu.element.value).toBe(lane)
      expect(scrollTo).toHaveBeenLastCalledWith(
        expect.objectContaining({ left: Math.max(0, index * 300 - 10), top: 0 }),
      )
    }
    await menu.trigger('blur')
    expect(menu.element.value).toBe('')
    expect(view.get<HTMLSelectElement>('select[aria-label="Course focus"]').element.value).toBe(
      'computer-science',
    )
    expect(view.get('[data-lesson-id="program"]').attributes('aria-pressed')).toBe('true')
    view.unmount()
  })

  it('keeps subjects side by side and up to two skills per subject row on a phone', async () => {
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
      const lanes = view.findAll('.column').map((column) => column.attributes('data-lane'))
      // Mechanical engineering and K–12 share foundation courses with other fields.
      const fields = allTracks.filter(
        (track) =>
          track.tags.includes('first-semester') && !['field-me', 'field-school'].includes(track.id),
      )
      expect(lanes.map((lane) => 'field-' + lane).sort()).toEqual(fields.map((f) => f.id).sort())
      for (const field of fields) {
        const lane = field.id.slice('field-'.length)
        expect(view.get(`.landmark[data-lane="${lane}"] .subject-title`).text()).toBe(field.title)
      }
      const rowSize = () => {
        const rows = new Map<string, number>()
        for (const node of view.findAll('.graph-node')) {
          const css = (node.element as HTMLElement).style
          const y = css.top + '/' + Math.floor((parseFloat(css.left) * lanes.length) / 100)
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
      expect(rowSize()).toBe(2)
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
    map.element.scrollLeft = 100
    await map.trigger('touchstart', { touches: [touch(180)] })
    await map.trigger('touchmove', { touches: [touch(210)] })
    expect(map.element.scrollLeft).toBe(70)
    await map.trigger('touchend', { touches: [] })
    await view.get('button[aria-label="Reset zoom"]').trigger('click')
    expect(stage.attributes('style')).toContain('scale(1)')
    expect(view.findAll('.graph-node')).toHaveLength(n)
    view.unmount()
  })
})
