import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openApp } from '../../__tests__/appHarness'
import { morning, type Idea } from '../../lib/memory'

const start = new Date(2026, 8, 7, 18).getTime()
const DAY = 86_400_000
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(start)
  window.history.replaceState({}, '')
})
afterEach(() => vi.useRealTimers())

const topic = 'cs-structures:contract'
const [alpha, beta] = [topic + '/alpha', topic + '/beta']
const idea = (more: Partial<Idea> = {}): Idea => ({
  gap: 4,
  due: morning(start, 2),
  last: start - 2 * DAY,
  asked: 1,
  ...more,
})
const learned = (keys: string[], more: Partial<Idea> = {}) => ({
  solvedUnits: keys,
  ideas: Object.fromEntries(keys.map((key) => [key, idea(more)])),
})
const lines = (app: Awaited<ReturnType<typeof openApp>>) =>
  app.wrapper.findAll('.can li').map((line) => line.findAll('strong, small').map((x) => x.text()))

describe('the list of what the learner can do', () => {
  it('names what each lesson has taught and counts lessons and days', async () => {
    const days = { '2026-01-30': 3, '2026-08-01': 1 }
    const app = await openApp('/can', { ...learned(['cs-structures:invariant', alpha]), days })
    expect(app.wrapper.get('h1').text()).toBe('What I can do')
    const { catalog } = app.workspace
    const course = catalog.curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    expect(lines(app)).toEqual([
      ['Use alpha', catalog.getRow(topic)!.title],
      [catalog.getRow('cs-structures:invariant')!.title, course.title],
    ])
    expect(app.text()).toContain('2 lessons learned')
    expect(app.text()).toContain('4 days with learning')
    expect(app.buttons()).not.toContain('Show more')
    app.wrapper.unmount()
  })

  it('speaks of one lesson and one day', async () => {
    const app = await openApp('/can', { ...learned([alpha]), days: { '2026-01-30': 1 } })
    expect(app.text()).toContain('1 lesson learned')
    expect(app.text()).toContain('1 day with learning')
    app.wrapper.unmount()
  })

  it('shows twenty lines first and remembers for a step back how many were open', async () => {
    const source = await openApp('/can')
    const keys = ['cs-structures', 'cs-algorithms'].flatMap((id) =>
      source.workspace.catalog.curriculum
        .degreeModules!.find((row) => row.id === id)!
        .units!.map((unit) => id + ':' + unit.id),
    )
    source.wrapper.unmount()
    const app = await openApp('/can', learned(keys.slice(0, 45)))
    expect(lines(app)).toHaveLength(20)
    await app.wrapper.get('button[aria-label="Previous month"]').trigger('click')
    const links = () => app.wrapper.findAll('.can li a')
    await app.press('Show more')
    expect(lines(app)).toHaveLength(40)
    // A keyboard goes on at the first new line.
    expect(document.activeElement).toBe(links()[20]!.element)
    const opened = links()[31]!
    await opened.trigger('click')
    app.wrapper.unmount()
    const again = await openApp('/can', learned(keys.slice(0, 45)))
    expect(lines(again)).toHaveLength(40)
    expect(again.wrapper.get('table').attributes('aria-label')).toBe('August 2026')
    expect(document.activeElement?.textContent).toBe(opened.text())
    await again.press('Show more')
    expect(lines(again)).toHaveLength(45)
    expect(again.buttons()).not.toContain('Show more')
    again.wrapper.unmount()
  })

  it('leads a new learner to the first lesson', async () => {
    const app = await openApp('/can')
    expect(app.text()).toContain('0 lessons learned')
    expect(app.text()).toContain('0 days with learning')
    expect(app.wrapper.get('time[aria-current="date"]').attributes('datetime')).toBe('2026-09-07')
    expect(app.text()).toContain('After your first lesson you see here what you can do.')
    await app.press('To the first lesson')
    expect(app.path()).toBe('/learn')
    app.wrapper.unmount()
  })

  it('fills its lines as soon as the texts arrive', async () => {
    const app = await openApp('/can', learned([alpha]), true)
    await app.arrive()
    expect(lines(app).map(([text]) => text)).toEqual(['Use alpha'])
    app.wrapper.unmount()
  })
})

describe('learning stats', () => {
  it('shows the recorded days of a month even when a run crosses the year boundary', async () => {
    vi.setSystemTime(new Date(2026, 0, 5, 12))
    const app = await openApp('/can', { ...learned([alpha]), days: { '2025-12-30': 4 } })
    const dates = () =>
      app.wrapper
        .findAll('time[aria-label*="Learning day"]')
        .map((day) => day.attributes('datetime'))
    const previous = app.wrapper.get('button[aria-label="Previous month"]')
    const next = app.wrapper.get('button[aria-label="Next month"]')
    expect(app.wrapper.get('table').attributes('aria-label')).toBe('January 2026')
    expect(dates()).toEqual(['2026-01-01', '2026-01-02'])
    expect(next.attributes('disabled')).toBeDefined()
    await previous.trigger('click')
    expect(app.wrapper.get('table').attributes('aria-label')).toBe('December 2025')
    expect(app.wrapper.find('time[aria-current="date"]').exists()).toBe(false)
    expect(dates()).toEqual(['2025-12-30', '2025-12-31'])
    expect(app.text()).toContain('4 days with learning')
    expect(next.attributes('disabled')).toBeUndefined()
    await next.trigger('click')
    expect(document.activeElement).toBe(previous.element)
    expect(dates()).toEqual(['2026-01-01', '2026-01-02'])
    app.wrapper.unmount()
  })

  it('moves to the next learning day at four, including after a leap day', async () => {
    vi.setSystemTime(new Date(2024, 2, 1, 3, 59))
    const app = await openApp('/can', { days: { '2024-02-29': 1 } })
    const today = () => app.wrapper.get('time[aria-current="date"]')
    expect(today().attributes('datetime')).toBe('2024-02-29')
    expect(today().attributes('aria-label')).toContain('Learning day')
    expect(app.wrapper.findAll('time')).toHaveLength(29)
    vi.setSystemTime(new Date(2024, 2, 1, 4))
    document.dispatchEvent(new Event('visibilitychange'))
    await app.wrapper.vm.$nextTick()
    expect(today().attributes('datetime')).toBe('2024-03-01')
    expect(app.wrapper.findAll('time')).toHaveLength(31)
    app.wrapper.unmount()
  })

  it('keeps the lesson count without claiming zero days for undated progress', async () => {
    const app = await openApp('/can', learned([alpha]))
    expect(app.text()).toContain('1 lesson learned')
    expect(app.text()).toContain('Your saved progress has no dates for these lessons.')
    expect(app.text()).not.toContain('0 days with learning')
    app.wrapper.unmount()
  })
})

describe('trying a thing again', () => {
  const stored = (app: Awaited<ReturnType<typeof openApp>>) => app.stored()!.ideas![alpha]
  /** Answer the problem on the page. The fixture asks for “Add 1 and 20.” or 30. */
  async function solve(app: Awaited<ReturnType<typeof openApp>>) {
    const [, n] = /Add 1 and (\d+)\./.exec(app.text())!
    await app.type(String(Number(n) + 1))
  }

  it('asks one question after the other and changes no date before the time', async () => {
    const app = await openApp('/can', learned([alpha]))
    await app.wrapper.get('.can li a').trigger('click')
    await vi.dynamicImportSettled()
    await vi.waitFor(() => expect(app.path()).toBe('/again/cs-structures/contract/alpha'))
    // The page shows what the learner tries, but no bar, since it has no end that somebody has to reach.
    expect(app.text()).toContain('Use alpha')
    expect(app.wrapper.find('progress').exists()).toBe(false)
    expect(app.wrapper.find('[aria-label="Primary navigation"]').exists()).toBe(false)
    const before = app.wrapper.get('.task').text()
    await solve(app)
    expect(app.text()).toContain('Correct')
    expect(app.buttons().slice(-2)).toEqual(['Back to my list', 'Another question'])
    expect(document.activeElement?.textContent?.trim()).toBe('Another question')
    await app.press('Another question')
    expect(app.wrapper.get('.task').text()).not.toBe(before)
    expect(stored(app)).toEqual(idea())
    expect(app.stored()!.days).toEqual({ '2026-09-07': 1 })
    await app.wrapper.get('[aria-label="Close"]').trigger('click')
    await vi.waitFor(() => expect(app.path()).toBe('/can'))
    app.wrapper.unmount()
  })

  it('ends after the last question', async () => {
    const app = await openApp('/again/cs-structures/contract/alpha', learned([alpha]))
    for (let n = 0; n < 2; n++) {
      await solve(app)
      await app.press('Another question')
    }
    // Two problems are few, so the cards of the lesson follow.
    await app.press('Reveal answer')
    await app.press('I knew it')
    await app.press('Reveal answer')
    await app.press('I knew it')
    expect(app.text()).toContain('That was the last question for now.')
    expect(app.buttons().slice(-1)).toEqual(['Back to my list'])
    await app.press('Back to my list')
    expect(app.path()).toBe('/can')
    app.wrapper.unmount()
  })

  it('brings a missed question tomorrow and shows the lesson again', async () => {
    const app = await openApp('/again/cs-structures/contract/alpha', learned([alpha]))
    await app.type('5')
    // The learner repairs the answer first.
    expect(app.buttons()).not.toContain('Another question')
    await app.press('Show me how')
    expect(app.text()).toContain('Tomorrow you get a new question about it.')
    expect(stored(app)).toMatchObject({ due: morning(start, 1), misses: 1 })
    const missed = app.wrapper.get('.task').text()
    await app.press('Look at it again')
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?from=again')
    await app.lesson('2')
    expect(app.buttons().slice(-1)).toEqual(['Go on practising'])
    await app.press('Go on practising')
    // The practice goes on with another question and not from the start.
    expect(app.path()).toBe('/again/cs-structures/contract/alpha')
    expect(app.wrapper.get('.task').text()).not.toBe(missed)
    await solve(app)
    await app.press('Another question')
    expect(app.wrapper.find('.task').exists()).toBe(false)
    app.wrapper.unmount()
  })

  it('says that the lesson comes back after misses on two days', async () => {
    const state = learned([alpha], { due: start - DAY, misses: 1, lost: 1 })
    const app = await openApp('/again/cs-structures/contract/alpha', state)
    await app.type('5')
    await app.press('Show me how')
    expect(stored(app)).toMatchObject({ misses: 2, again: true })
    expect(app.text()).toContain('Soon we go through this lesson once more.')
    expect(app.text()).not.toContain('Tomorrow')
    app.wrapper.unmount()
  })

  it('brings it tomorrow also after a right answer, but lets it rest after the third miss in a row', async () => {
    const app = await openApp('/again/cs-structures/contract/alpha', {
      ...learned([alpha], { due: start - DAY }),
    })
    await solve(app)
    expect(stored(app)!.due).toBeGreaterThan(start + 5 * DAY)
    await app.press('Another question')
    await app.type('5')
    await app.press('Show me how')
    expect(app.text()).toContain('Tomorrow you get a new question about it.')
    expect(stored(app)!.due).toBe(morning(start, 1))
    app.wrapper.unmount()

    // Another visit is a new entry of the history.
    window.history.replaceState({}, '')
    const hard = await openApp('/again/cs-structures/contract/alpha', {
      ...learned([alpha], { due: start - DAY, misses: 2 }),
    })
    await hard.type('5')
    await hard.press('Show me how')
    expect(hard.text()).not.toContain('Tomorrow')
    expect(hard.text()).toContain('This one rests for two weeks now.')
    expect(hard.buttons()).toContain('Look at it again')
    expect(stored(hard)!.due).toBe(morning(start, 14))
    hard.wrapper.unmount()
  })

  it('shows an older lesson alone and leads back to the questions', async () => {
    const key = 'cs-structures:invariant'
    const app = await openApp('/again/cs-structures/invariant', learned([key]))
    await app.type('no idea')
    await app.press('Show me how')
    await app.press('Look at it again')
    expect(app.path()).toBe('/courses/module/cs-structures?lesson=invariant&from=again')
    const { title } = app.workspace.catalog.getRow(key)!
    expect(app.wrapper.findAll('.units h2').map((item) => item.text())).toEqual([title])
    expect(app.wrapper.find('.tabs').exists()).toBe(false)
    expect(app.buttons()).not.toContain('Go on with the round')
    await app.press('Go on practising')
    expect(app.path()).toBe('/again/cs-structures/invariant')
    app.wrapper.unmount()

    // The same for a lesson of a base course.
    const base = await openApp('/courses/computer-science?lesson=input-output&from=again', {
      ...learned([key]),
    })
    expect(base.wrapper.find('input[type=search]').exists()).toBe(false)
    expect(base.wrapper.find('progress').exists()).toBe(false)
    await base.press('Go on practising')
    expect(base.path()).toBe('/again/computer-science/input-output')
    base.wrapper.unmount()
  })

  it('asks about a whole topic and gives each answer to the right lesson', async () => {
    const state = learned([alpha, beta, topic])
    const app = await openApp('/again/cs-structures/contract', state)
    expect(app.text()).toContain('Use both')
    const ideas = () => app.stored()!.ideas!
    // The larger problems of the topic come first.
    await app.press('I don’t know yet')
    expect(ideas()[topic]!.misses).toBe(1)
    expect([ideas()[alpha], ideas()[beta]]).toEqual([idea(), idea()])
    let answers = 1
    while (app.buttons().slice(-1)[0] === 'Another question') {
      await app.press('Another question')
      await app.press('I don’t know yet')
      answers++
    }
    expect(answers).toBeGreaterThan(3)
    for (const key of [topic, alpha, beta])
      expect(ideas()[key]).toMatchObject({ misses: 1, due: morning(start, 1) })
    app.wrapper.unmount()
  })

  it('has a way back also from something that no longer exists', async () => {
    const app = await openApp('/again/cs-structures/gone')
    expect(app.text()).toContain('There is no question about this yet.')
    await app.press('Back to my list')
    expect(app.path()).toBe('/can')
    app.wrapper.unmount()
  })
})
