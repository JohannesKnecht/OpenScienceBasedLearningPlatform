import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openApp } from '../../__tests__/appHarness'
import InlineReview from '../../components/InlineReview.vue'
import { curriculum } from '../../content'
import type { Assessment } from '../../content/model'
import { STORAGE_KEY } from '../../lib/learningEngine'
import type { Idea } from '../../lib/memory'
import { courseOf } from '../../lib/goals'
import { topicsAhead } from '../../lib/round'

const start = new Date(2026, 8, 7, 18).getTime()
const DAY = 86_400_000
const day = (n: number) => vi.setSystemTime(start + n * DAY)
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  day(0)
})
afterEach(() => vi.useRealTimers())

const alpha = 'cs-structures:contract/alpha'
const idea = (more: Partial<Idea> = {}): Idea => ({
  gap: 1,
  due: start - DAY,
  last: start - 2 * DAY,
  asked: 0,
  ...more,
})
const structures = { selectedModules: ['cs-structures'] }
describe('the day of a learner', () => {
  it('starts with one lesson, then suggests another round and later a rest', async () => {
    const app = await openApp('/learn', structures)
    expect(app.text()).toContain('Small alpha')
    expect(app.text()).toContain('About 5 minutes')
    expect(app.text()).toMatch(/3 more lessons until you can: Use both(?!\.)/)
    // The course that this learner has chosen builds on another one, so the app promises no start from zero.
    expect(app.text()).not.toContain('You need no knowledge from school.')
    // One thing to do, one way for somebody who knows a part of it and one to something else.
    expect(app.buttons()).toEqual([
      'Start',
      'Choose a course',
      'I know some of this',
      'View calendar',
    ])
    await app.press('Start')
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    expect(app.wrapper.find('nav[aria-label="Primary navigation"]').exists()).toBe(false)
    expect(app.wrapper.get('progress').attributes('value')).toBe('0')
    await app.lesson('2')
    expect(app.text()).toContain('Now you can')
    expect(app.wrapper.get('progress').attributes('value')).toBe('1')
    expect(app.text()).toContain('Next: Small beta')
    expect(app.buttons().slice(-2)).toEqual(['One more lesson', 'Done for today'])

    await app.press('One more lesson')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    await app.lesson('3')
    // After the second round the app suggests a rest. More is still possible.
    expect(app.buttons().slice(-2)).toEqual(['Done for today', 'One more lesson'])
    expect(app.wrapper.get('.round-end .primary').text()).toBe('Done for today')
    await app.press('Done for today')
    expect(app.path()).toBe('/learn')
    expect(app.text()).toContain('See you tomorrow.')
    expect(app.text()).toContain('You have learned 2 lessons. Tomorrow we see what stuck.')
    expect(app.text()).not.toContain('You need no knowledge from school.')
    expect(app.buttons()).toEqual(['One more lesson', 'View calendar'])

    // A phone keeps the page open. In the morning it shows the new day without a reload.
    day(1)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => expect(app.text()).not.toContain('See you tomorrow.'))
    expect(app.buttons()).toEqual(['Start', 'View calendar'])
    app.wrapper.unmount()
  })

  it('offers a later start only while something is to do today', async () => {
    const app = await openApp('/learn', structures)
    app.workspace.rounds.begin()
    const { progress, rounds } = app.workspace
    for (const id of ['contract/alpha', 'contract/beta', 'contract'])
      progress.solveUnit('cs-structures', id)
    rounds.taught(rounds.step()!.key)
    await nextTick()
    expect(app.text()).toContain('See you tomorrow.')
    expect(app.buttons()).toEqual(['One more lesson', 'View calendar'])
    day(1)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => expect(app.text()).not.toContain('See you tomorrow.'))
    expect(app.buttons()).toEqual(['Start', 'I know some of this', 'View calendar'])
    app.wrapper.unmount()
  })

  it('promises a start from zero only where it begins there', async () => {
    const app = await openApp('/learn')
    expect(app.text()).toContain('You need no knowledge from school.')
    await app.press('Start')
    await app.lesson('2')
    await app.press('Done for today')
    expect(app.text()).not.toContain('You need no knowledge from school.')
    app.wrapper.unmount()
  })

  it('says that a round goes on after a pause', async () => {
    const app = await openApp('/learn', structures)
    await app.press('Start')
    await app.press('This one')
    await app.press('Continue')
    const open = await openApp('/learn', app.stored())
    expect(open.buttons()).toEqual([
      'Go on',
      'Choose a course',
      'I know some of this',
      'View calendar',
    ])
    app.wrapper.unmount()
    open.wrapper.unmount()
  })

  it('stays with a subject until it is finished and then names the next one', async () => {
    const known = { gap: 90, due: start + 80 * DAY }
    const app = await openApp('/learn', {
      solvedUnits: ['cs-structures:contract'],
      ideas: { 'cs-structures:contract': idea(known) },
    })
    expect(app.workspace.rounds.ahead().lesson).toBe('cs-structures:invariant')
    expect(app.text()).not.toContain('Now comes')
    app.wrapper.unmount()

    const course = curriculum.degreeModules!.find((row) => row.id === 'ee-estimation')!
    const keys = course.units!.map((unit) => course.id + ':' + unit.id)
    const learned = {
      solvedUnits: keys,
      completedModules: [course.id],
      ideas: Object.fromEntries([...keys, 'module:' + course.id].map((key) => [key, idea(known)])),
    }
    const done = await openApp('/learn', learned)
    const first = done.workspace.catalog.getCourse('computer-science')!
    expect(done.text()).toContain(
      `You have finished “${course.title}”. Now comes “${first.title}”.`,
    )
    // Before the next subject one of the earlier lessons comes again.
    done.workspace.progress.progressState.ideas![alpha] = { ...idea(known), again: true }
    await nextTick()
    expect(done.workspace.rounds.ahead().lesson).toBe(alpha)
    expect(done.text()).not.toContain('Now comes')
    done.wrapper.unmount()

    const back = await openApp('/learn', {
      ...learned,
      homes: [
        { course: 'biology', lessons: 3 },
        { course: course.id, lessons: 9 },
      ],
    })
    // The next lesson belongs to another subject, but the learner goes back to biology.
    const { title } = back.workspace.catalog.getCourse('biology')!
    expect(courseOf(back.workspace.rounds.ahead().lesson!)).not.toBe('biology')
    expect(back.text()).toContain(`You have finished “${course.title}”. Now comes “${title}”.`)
    expect(back.text()).toContain(`You need this for “${title}”.`)
    back.wrapper.unmount()
  })

  it('names the next subject also after a course that needed topics of others', async () => {
    const app = await openApp('/learn')
    const { catalog, progress, rounds } = app.workspace
    progress.startAt('calculus', topicsAhead(app.workspace, 'calculus'), new Map())
    await nextTick()
    const next = courseOf(rounds.ahead().lesson!)
    const { title } = curriculum.degreeModules!.find((row) => row.id === next)!
    expect(app.text()).toContain(
      `You have finished “${catalog.getCourse('calculus')!.title}”. Now comes “${title}”.`,
    )
    app.wrapper.unmount()
  })

  it('tells which course needs a topic that turned out to be new', async () => {
    const app = await openApp('/learn')
    const { catalog, progress } = app.workspace
    const [cs, key] = ['computer-science', 'computer-science:regression-tests']
    progress.startAt(cs, topicsAhead(app.workspace, cs), new Map())
    progress.solveUnit('cs-structures', 'contract')
    await nextTick()
    expect(app.text()).not.toContain('You need this for')
    progress.answerIdea(key, false)
    await nextTick()
    const { title } = curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    expect(app.text()).toContain(`You need this for “${title}”.`)

    // The computer course is finished again, but the learner has been in the next one for a while.
    const bank = catalog.getAssessment(catalog.getLesson('regression-tests')!.assessmentId)!
    progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: bank.items.length,
      totalCount: bank.items.length,
      itemResults: bank.items.map(({ id, skillId }) => ({ itemId: id, skillId, correct: true })),
    })
    await nextTick()
    expect(app.text()).toContain(title)
    expect(app.text()).not.toContain('You need this for')
    expect(app.text()).not.toContain('Now comes')
    app.wrapper.unmount()
  })

  const topic = { key: 'computer-science:program', kind: 'lesson' as const }
  it.each([
    ['', undefined],
    // This round knows only the topic, because the app was closed before the texts arrived.
    [' that was closed too early', { at: start, count: 1, steps: [topic], done: 0 }],
  ])(
    'says what a lesson of another subject is for, and lets a learner prove that they know it, also in an app%s',
    async (_, round) => {
      const app = await openApp('/learn', { targetLessonIds: ['ai-agent'], round })
      const { catalog, rounds, progress } = app.workspace
      const reason = `You need this for “${catalog.getCourse('artificial-intelligence')!.title}”.`
      expect(rounds.ahead().lesson).toBe('computer-science:program/alpha')
      expect(app.text()).toContain(reason)
      await app.press('I know this topic already')
      expect(app.path()).toBe('/play/computer-science/program?session=active&known=yes')
      const bank = catalog.getAssessment('program-check')!
      for (const item of bank.items.slice(0, 2)) {
        if (item.type !== 'multiple-choice') throw new Error('Expected a choice')
        const at = item.options.indexOf(item.correctAnswer)
        await app.wrapper.findAll('.assessment-runner input[type=radio]')[at]!.setValue()
        await app.press('Check answer')
        if (item === bank.items[0]) await app.press('Next question →')
      }
      await app.press('Continue learning →')
      // A known topic is nothing new, so the round goes on with a real lesson.
      expect(progress.getLessonState('program')).toBe('mastered')
      expect(rounds.step()?.kind).toBe('lesson')
      expect(app.path()).toBe('/learn/' + rounds.step()!.key.split(':')[1])
      app.wrapper.unmount()
    },
  )

  it('asks about yesterday first and then teaches something new', async () => {
    const app = await openApp('/learn', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    expect(app.text()).toContain('About 6 minutes')
    await app.press('Start')
    expect(app.path()).toBe('/round')
    expect(app.text()).toContain('First a warm-up with something you know. Then something new.')
    expect(app.text()).toContain('Last seen a few days ago')
    // The name of the lesson could give the answer away.
    expect(app.text()).not.toContain('Small alpha')
    await app.type('21')
    expect(app.text()).toContain('This was: Small alpha')
    expect(app.buttons()).not.toContain('Look at it again')
    expect(app.workspace.progress.progressState.ideas![alpha]).toMatchObject({ gap: 4, asked: 1 })
    await app.press('Continue')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    expect(app.wrapper.get('progress').attributes('value')).toBe('0.5')
    app.wrapper.unmount()
  })

  it('comes back to a missed question in the same round with another one', async () => {
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    await app.type('5')
    // The learner repairs the answer first.
    expect(app.text()).toContain('Not yet.')
    expect(app.buttons()).not.toContain('Continue')
    await app.press('Show me how')
    // The wrong value stays, and the right one stands next to it.
    expect(app.wrapper.get<HTMLInputElement>('input').element.value).toBe('5')
    expect(app.wrapper.get('input').classes()).not.toContain('right')
    expect(app.text()).toContain('The answer is: 21')
    expect(app.text()).toContain('This was: Small alpha')
    expect(app.text()).toContain('Later in this round you get another question about it.')
    // Somebody with a keyboard goes on with the Enter key, and a screen reader says what comes next.
    const go = document.activeElement!
    expect(go.textContent?.trim()).toBe('Continue')
    const note = document.getElementById(go.getAttribute('aria-describedby')!)
    expect(note?.textContent).toContain('Later in this round you get another question about it.')

    // The learner looks at the lesson again and comes back to the same place of the round.
    await app.press('Look at it again')
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?from=round')
    expect(app.buttons()).not.toContain('I know this topic already')
    await app.lesson('2')
    // The next question about it comes in this round and not tomorrow.
    expect(app.text()).not.toContain('Tomorrow')
    expect(app.buttons().slice(-1)).toEqual(['Go on with the round'])
    await app.press('Go on with the round')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    await app.lesson('3')
    // The last question of the round follows the lesson, so the bar is not full yet.
    expect(Number(app.wrapper.get('progress').attributes('value'))).toBeLessThan(1)
    expect(app.buttons().slice(-1)).toEqual(['Continue'])
    await app.press('Continue')
    expect(app.path()).toBe('/round')
    expect(app.text()).toContain('This went wrong earlier. Here is another question about it.')
    expect(app.text()).toContain('What is alpha?')
    await app.press('Reveal answer')
    await app.press('I knew it')
    expect(app.text()).toContain('Done!')
    // First the good news.
    expect(app.wrapper.get('.round-end').text()).toMatch(
      /^New today: Small beta\s*One thing went wrong at first and then worked\./,
    )
    // The repeat changed no date.
    expect(app.workspace.progress.progressState.ideas![alpha]).toMatchObject({
      gap: 1,
      misses: 1,
      asked: 2,
    })
    app.wrapper.unmount()
  })

  it('lets a question rest until tomorrow after a second miss', async () => {
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    await app.type('5')
    await app.press('Show me how')
    await app.press('Continue')
    await app.lesson('3')
    await app.press('Continue')
    await app.press('Reveal answer')
    await app.press('Not yet')
    expect(app.text()).toContain(
      'That is fine for today. Tomorrow you get a new question about it.',
    )
    app.wrapper.unmount()
  })

  it('shows a learner how long they have known something', async () => {
    const after = async (days: number, gap: number) => {
      const app = await openApp('/round', {
        ...structures,
        solvedUnits: [alpha],
        ideas: { [alpha]: idea({ gap, last: start - days * DAY }) },
      })
      await app.type('21')
      const text = app.wrapper.get('.source').text()
      app.wrapper.unmount()
      return text
    }
    expect(await after(13, 12)).not.toContain('You still knew this')
    expect(await after(16, 15)).toContain(
      'You still knew this after 2 weeks. The next question comes in about 5 weeks.',
    )
    expect(await after(100, 90)).toContain(
      'You still knew this after 3 months. The next question comes in about 7 months.',
    )
    // A young memory is asked again earlier than the break was long. A number would sound like a punishment.
    expect(await after(21, 2)).toContain(
      'You still knew this after 3 weeks. We ask once more soon, so that it stays.',
    )
  })

  it('says it also after a card that the learner judges alone', async () => {
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ gap: 20, asked: 1, last: start - 21 * DAY }) },
    })
    await app.press('Reveal answer')
    await app.press('I knew it')
    expect(app.text()).toContain('You still knew this after 3 weeks.')
    await app.press('Continue')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    app.wrapper.unmount()
  })

  it('asks on, however many questions about a lesson came before', async () => {
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ asked: 50 }) },
    })
    expect(app.text()).toContain('Solve from memory')
    await app.type('31')
    expect(app.text()).toContain('This was: Small alpha')
    app.wrapper.unmount()
  })

  it('brings nothing new while many questions wait', async () => {
    const course = 'cs-structures'
    const units = curriculum.degreeModules!.find((row) => row.id === course)!.units!
    const keys = units.slice(1, 8).map((unit) => course + ':' + unit.id)
    const app = await openApp('/learn', {
      ...structures,
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea()])),
    })
    expect(app.text()).toContain('A few questions about things you have learned')
    expect(app.text()).toContain('About 4 minutes')
    await app.press('Start')
    expect(app.path()).toBe('/round')
    expect(app.text()).toContain(
      'Today we make the things you have learned stick. That makes the next lesson easier.',
    )
    const { rounds } = app.workspace
    expect(rounds.current()!.steps.map((step) => step.kind)).toEqual(keys.map(() => 'ask'))
    // After these questions there is room for a lesson again.
    for (const _ of keys) rounds.answer(true)
    expect(rounds.ahead()).toEqual({
      questions: 0,
      lesson: alpha,
      title: 'Small alpha',
      needed: undefined,
      again: false,
      back: false,
    })
    app.wrapper.unmount()
  })

  it('says what happens to a lesson that does not stick', async () => {
    const again = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ misses: 1 }) },
    })
    await again.type('5')
    await again.press('Show me how')
    expect(again.text()).toContain('Soon we go through this lesson once more.')
    expect(again.buttons()).not.toContain('Look at it again')
    again.wrapper.unmount()
    day(1)
    const next = await openApp('/learn', again.stored())
    expect(next.text()).toContain('Once more from the start')
    expect(next.text()).toContain('The last questions about it were hard.')
    // Going through it again is no step towards the next goal.
    expect(next.text()).not.toContain('until you can')
    await next.press('Start')
    expect(next.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    expect(next.text()).toContain('Once more from the start')
    next.wrapper.unmount()
    day(0)
    const rest = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ misses: 2 }) },
    })
    await rest.type('5')
    await rest.press('Show me how')
    expect(rest.text()).toContain('This one rests for two weeks now. Some things need time.')
    rest.wrapper.unmount()
  })

  it('points to a longer lesson that cannot come again, and leads back from it', async () => {
    const old = 'cs-structures:invariant'
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: ['cs-structures:contract', old],
      ideas: {
        'cs-structures:contract': idea({ due: start + 9 * DAY }),
        [old]: idea({ misses: 1, asked: 1 }),
      },
    })
    await app.press('Reveal answer')
    await app.press('Not yet')
    expect(app.text()).toContain(
      'This one is still hard. Look at the lesson again when you have time.',
    )
    await app.press('Look at it again')
    expect(app.path()).toBe('/courses/module/cs-structures?lesson=invariant&from=round')
    // Only this lesson and a way back, no plan, no list and no other tabs.
    const lesson = app.workspace.catalog.getRow(old)!
    expect(app.wrapper.findAll('.units h2').map((item) => item.text())).toEqual([lesson.title])
    expect(app.wrapper.find('.tabs').exists()).toBe(false)
    expect(app.wrapper.find('nav[aria-label="Primary navigation"]').exists()).toBe(false)
    await app.wrapper.get('.focus-bar .close').trigger('click')
    await vi.waitFor(() => expect(app.path()).not.toContain('from=round'))
    expect(app.workspace.rounds.current()!.done).toBe(1)
    app.wrapper.unmount()
  })

  it('shows only the lesson of a base course that a learner looks at again', async () => {
    const app = await openApp('/courses/computer-science?lesson=input-output&from=round')
    const { title } = app.workspace.catalog.getLesson('input-output')!
    expect(app.wrapper.get('h1').text()).toBe(title)
    expect(app.wrapper.find('input[type=search]').exists()).toBe(false)
    expect(app.wrapper.find('.tabs').exists()).toBe(false)
    expect(app.text()).not.toContain(app.workspace.catalog.getLesson('program')!.title)
    // The explanation comes first and no new questions.
    expect(app.text()).not.toContain('Flashcards')
    await app.press('Go on with the round')
    expect(app.path()).not.toContain('from=round')
    app.wrapper.unmount()

    // The same in a course of a degree.
    const other = await openApp('/courses/module/ee-two-port?lesson=node-balance&from=round')
    await other.press('Go on with the round')
    expect(other.path()).not.toContain('from=round')
    other.wrapper.unmount()
  })

  it('goes on with a question that stayed open over night', async () => {
    const app = await openApp('/round', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    day(1)
    await app.type('21')
    expect(app.workspace.progress.progressState.ideas![alpha]).toMatchObject({ gap: 6, asked: 1 })
    await app.press('Continue')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    app.wrapper.unmount()
  })
})

describe('coming back', () => {
  const away = {
    ...structures,
    solvedUnits: [alpha, 'computer-science:program/alpha'],
    ideas: {
      [alpha]: idea({ last: start - 30 * DAY, due: start - 29 * DAY }),
      'computer-science:program/alpha': idea({ gap: 14, last: start - 40 * DAY }),
    },
  }
  it('begins with something that the learner knows and goes on as before', async () => {
    const app = await openApp('/learn', away)
    // The next lesson could frighten somebody who was away for a month.
    expect(app.text()).toContain('Good to see you again')
    expect(app.text()).toContain('Nothing is lost.')
    expect(app.text()).toContain('We start with a few questions.')
    expect(app.text()).not.toContain('Small beta')
    await app.press('Start')
    expect(app.text()).toContain('We start with something you know.')
    expect(app.text()).toContain('Last seen some weeks ago')
    await app.type('21')
    expect(app.text()).toContain('This was: Small alpha')
    await app.press('Continue')
    expect(app.text()).not.toContain('We start with something you know.')
    await app.type('21')
    await app.press('Continue')
    expect(app.path()).toBe('/play/cs-structures/contract/beta?session=active')
    app.wrapper.unmount()
  })

  it('takes the last lesson again if it is gone', async () => {
    const app = await openApp('/round', away)
    await app.type('21')
    await app.press('Continue')
    await app.type('5')
    await app.press('Show me how')
    expect(app.text()).toContain('We go through this lesson once more now.')
    await app.press('Continue')
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    await app.lesson('2')
    expect(app.text()).toContain('Next: Small beta')
    app.wrapper.unmount()
  })

  it('finds the round where it was after a phone has dropped the page', async () => {
    const state = { ...structures, solvedUnits: [alpha], ideas: { [alpha]: idea() } }
    const first = await openApp('/round', state)
    await first.type('21')
    // The learner closed the app before the next page. Nobody answers the same thing twice.
    first.wrapper.unmount()
    const second = await openApp('/round', first.stored())
    expect(second.workspace.progress.progressState.ideas![alpha]).toMatchObject({
      gap: 4,
      asked: 1,
    })
    const lesson = second.path()
    expect(lesson).toBe('/play/cs-structures/contract/beta?session=active')
    await second.lesson('3')
    second.wrapper.unmount()

    // The page of the solved lesson leads to the end of the round and not through the lesson again.
    const third = await openApp(lesson, second.stored())
    expect(third.path()).toBe('/round')
    third.wrapper.unmount()

    day(1)
    const next = await openApp('/learn', second.stored())
    expect(next.text()).toContain('Start')
    expect(next.text()).not.toContain('See you tomorrow.')
    next.wrapper.unmount()
  })

  it('shows the end of a finished round after a reload', async () => {
    const app = await openApp('/learn', structures)
    await app.press('Start')
    await app.lesson('2')
    app.wrapper.unmount()
    const again = await openApp('/round', app.stored())
    expect(again.text()).toContain('Done!')
    expect(again.text()).toContain('Next: Small beta')
    expect(again.buttons().slice(-2)).toEqual(['One more lesson', 'Done for today'])
    // The end of a round and the next one have the same address.
    await again.press('One more lesson')
    expect(again.path()).toBe('/play/cs-structures/contract/beta?session=active')
    again.wrapper.unmount()
  })
})

describe('the pages of a round', () => {
  it('cannot be reached by an address of another day', async () => {
    // Without a round of today the address starts one, and it teaches what comes next.
    const app = await openApp('/play/cs-structures/contract/beta?session=active', structures)
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    app.wrapper.unmount()
    const old = await openApp('/learn?session=active', structures)
    expect(old.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    old.wrapper.unmount()
  })

  it('find the small lesson of a topic as soon as its texts are there', async () => {
    const app = await openApp('/learn', structures, true)
    await app.press('Start')
    expect(app.path()).toBe('/round')
    await app.arrive()
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    await app.steps()
    const before = app.stored()
    app.wrapper.unmount()
    // The phone loads the page again. The learner goes on in the same lesson.
    const again = await openApp(app.path(), before, true)
    await again.arrive()
    expect(again.path()).toBe(app.path())
    expect(again.stored()!.round).toEqual(before!.round)
    again.wrapper.unmount()
  })

  it('lead a learner who knows the topic past all its lessons', async () => {
    // With many topics ahead, the app offers to look for the place where the new things begin.
    const all = await openApp('/learn', structures)
    await all.press('Start')
    await all.press('I know some of this')
    expect(all.path()).toBe('/find/cs-structures')
    all.wrapper.unmount()

    const { units = [] } = curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    const later = units.slice(3).map((unit) => 'cs-structures:' + unit.id)
    const known = idea({ gap: 90, due: start + 80 * DAY })
    const app = await openApp('/learn', {
      ...structures,
      solvedUnits: later,
      ideas: Object.fromEntries(later.map((key) => [key, known])),
    })
    await app.press('Start')
    await app.press('I know this topic already')
    expect(app.path()).toBe('/play/cs-structures/contract?session=active&known=yes')
    const unit = app.workspace.catalog.getRow('cs-structures:contract')!
    await app.type(('answers' in unit && unit.answers?.[0]) || '')
    await app.press('Continue')
    expect(app.workspace.progress.isUnitSolved('cs-structures:contract/beta')).toBe(true)
    // The round has still taught nothing new, so it goes on with the next lesson.
    expect(app.path()).toBe('/courses/module/cs-structures?session=active')
    expect(app.workspace.rounds.step()).toEqual({ key: 'cs-structures:invariant', kind: 'lesson' })
    app.wrapper.unmount()
  })

  it('keep the longer lesson that another tab has solved in the meantime', async () => {
    const app = await openApp('/learn', {
      ...structures,
      solvedUnits: ['cs-structures:contract'],
      ideas: { 'cs-structures:contract': idea({ due: start + DAY }) },
    })
    await app.press('Start')
    expect(app.path()).toBe('/courses/module/cs-structures?session=active')
    const { title } = app.workspace.catalog.getRow('cs-structures:invariant')!
    const shown = () => app.wrapper.findAll('.units h2').map((item) => item.text())
    expect(shown()).toEqual([title])
    app.workspace.progress.solveUnit('cs-structures', 'invariant')
    await app.wrapper.vm.$nextTick()
    expect(shown()).toEqual([title])
    app.wrapper.unmount()
  })

  it('hold a longer lesson of a base course that has no small ones yet', async () => {
    const app = await openApp('/learn', { targetLessonIds: ['life-living'] })
    const { estimatedMinutes } = app.workspace.catalog.getLesson('life-living')!
    expect(estimatedMinutes).toBeLessThan(20)
    expect(app.text()).toContain(`About ${estimatedMinutes} minutes`)
    await app.press('Start')
    expect(app.path()).toBe('/learn/life-living')
    expect(app.wrapper.find('.focus-bar').exists()).toBe(true)
    expect(app.wrapper.find('nav[aria-label="Primary navigation"]').exists()).toBe(false)
    await app.wrapper.get('.focus-bar .close').trigger('click')
    await vi.waitFor(() => expect(app.path()).toBe('/learn'))
    app.wrapper.unmount()
  })

  it('go on after a phone has loaded the page of a finished longer lesson again', async () => {
    const key = 'school-life:life-living'
    const step = { key, kind: 'lesson' as const }
    for (const page of ['/practice/life-living', '/learn/life-living']) {
      const app = await openApp(page, {
        targetLessonIds: ['life-living'],
        round: { at: start, count: 1, steps: [step], done: 1 },
        ideas: { [key]: idea({ due: start + DAY }) },
      })
      expect(app.path()).toBe('/round')
      expect(app.text()).toContain('Done!')
      app.wrapper.unmount()
    }
  })

  it('end when every lesson is solved', async () => {
    const app = await openApp('/learn', {
      selectedModules: ['cs-structures'],
      solvedUnits: ['cs-structures:contract'],
      completedModules: ['cs-structures'],
      ideas: {
        'cs-structures:contract': idea({ due: start + 3 * DAY }),
        'module:cs-structures': idea({ due: start + 5 * DAY }),
      },
    })
    const course = app.workspace.catalog.curriculum.degreeModules!.find(
      (row) => row.id === 'cs-structures',
    )!
    for (const unit of course.units!) app.workspace.progress.solveUnit(course.id, unit.id)
    // The plan is finished and not the whole catalog, so the main button leads to more.
    await vi.waitFor(() =>
      expect(app.text()).toContain('You have finished the courses in your plan.'),
    )
    expect(app.text()).toContain('The next question comes tomorrow.')
    expect(app.buttons()).toEqual(['Choose another subject', 'View calendar'])
    expect(app.wrapper.find('.primary').text()).toBe('Choose another subject')
    app.wrapper.unmount()
  })

  it('leads straight to a skipped topic that is new to the learner, so nobody has to guess', async () => {
    const [program, input] = ['computer-science:program', 'computer-science:input-output'] as const
    async function tomorrow() {
      day(0)
      const app = await openApp('/learn')
      app.workspace.progress.skipTopics([program, input])
      day(1)
      await app.press('Start')
      expect(app.workspace.rounds.step()).toEqual({ key: input, kind: 'check' })
      return app
    }
    /** Answer the older quick check on the screen. */
    async function check(app: Awaited<ReturnType<typeof openApp>>, right: boolean) {
      const { items } = app.wrapper.getComponent(InlineReview).props('assessment') as Assessment
      for (const item of items)
        if (item.type === 'multiple-choice') {
          const at = item.options.findIndex((option) => (option === item.correctAnswer) === right)
          await app.wrapper.findAll('.assessment-runner input[type=radio]')[at]!.setValue()
        } else await app.wrapper.get('.assessment-runner input[type=text]').setValue('no idea')
      await app.press('Check answer')
    }
    // After an answer it is too late for this button.
    const other = await tomorrow()
    expect(other.buttons()).toContain('This is new to me')
    await check(other, true)
    expect(other.buttons()).toContain('Continue')
    expect(other.buttons()).not.toContain('This is new to me')
    other.wrapper.unmount()
    localStorage.clear()

    const app = await tomorrow()
    const { progress, rounds } = app.workspace
    await app.press('This is new to me')
    expect(progress.isUnitSolved(input)).toBe(false)
    expect(app.path()).toBe('/learn/input-output')
    expect(rounds.result()).toMatchObject({ asked: 1, right: 0 })

    // Only a skipped topic can be new. What the learner has solved once comes with a normal question.
    progress.skipTopics([program, input], new Map([[input, true]]))
    const { ideas = {} } = progress.progressState
    ideas[input] = idea({ skipped: true, misses: 1 })
    progress.answerIdea(program, false)
    day(2)
    await app.router.push('/learn')
    await app.press('Start')
    expect(rounds.step()).toEqual({ key: input, kind: 'ask' })
    expect(app.buttons()).not.toContain('This is new to me')
    // The second miss opens this topic too. It builds on the other one, which is still new.
    await check(app, false)
    expect(app.text()).toContain('This builds on something else that is new to you.')
    expect(app.buttons()).not.toContain('Look at it again')
    await app.press('Continue')
    expect(app.path()).toBe('/play/computer-science/program/alpha?session=active')
    app.wrapper.unmount()
  })

  it('tell nobody to come back for topics that their plan does not need', async () => {
    const app = await openApp('/learn', { targetLessonIds: ['school-counting'] })
    const { catalog, progress } = app.workspace
    progress.skipTopics(['computer-science:program', 'computer-science:input-output'])
    const bank = catalog.getAssessment(catalog.getLesson('school-counting')!.assessmentId)!
    const items = bank.items.slice(0, bank.passRule.minCorrect)
    progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: items.length,
      totalCount: items.length,
      itemResults: items.map(({ id, skillId }) => ({ itemId: id, skillId, correct: true })),
    })
    await nextTick()
    expect(app.text()).toContain('You have finished the courses in your plan.')
    expect(app.text()).toContain('The next question comes tomorrow.')
    // The first right answer moves it on. The skipped topics have no date of their own.
    day(1)
    progress.answerIdea('school-math:school-counting', true)
    window.dispatchEvent(new Event('pageshow'))
    await nextTick()
    expect(app.text()).toMatch(/The next question comes in \d+ days\./)
    delete progress.progressState.ideas!['school-math:school-counting']
    await nextTick()
    expect(app.text()).not.toContain('The next question')
    app.wrapper.unmount()
  })

  it('promise nothing that does not come', async () => {
    const course = curriculum.degreeModules!.find((row) => row.id === 'ee-estimation')!
    const keys = [...course.units!.map((unit) => course.id + ':' + unit.id), 'module:' + course.id]
    const state = {
      selectedModules: [course.id],
      solvedUnits: keys.slice(0, -1),
      completedModules: [course.id],
      ideas: Object.fromEntries(keys.map((key) => [key, idea({ due: start + 3 * DAY })])),
    }
    // The last round of the plan is over. Tomorrow nothing waits.
    const steps = [{ key: keys[0]!, kind: 'ask' as const, right: true }]
    const end = await openApp('/learn', {
      ...state,
      round: { at: start, count: 1, steps, done: 1 },
    })
    expect(end.text()).toContain('You have finished the courses in your plan.')
    expect(end.text()).toContain('The next question comes in 3 days.')
    expect(end.text()).not.toContain('See you tomorrow.')
    end.wrapper.unmount()

    // Another round has no next lesson that it could make easier.
    const last = await openApp('/round', {
      ...state,
      ideas: { ...state.ideas, [keys[0]!]: idea() },
    })
    expect(last.text()).toContain('Today we make the things you have learned stick.')
    expect(last.text()).not.toContain('That makes the next lesson easier.')
    last.wrapper.unmount()

    // Somebody who has solved only things that wait longer hears nothing about tomorrow.
    const rest = await openApp('/learn', {
      ...structures,
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ due: start + 4 * DAY }) },
      round: { at: start, count: 1, steps: [{ key: alpha, kind: 'ask', right: true }], done: 1 },
    })
    expect(rest.text()).toContain('See you tomorrow.')
    expect(rest.text()).toContain('You have learned your first lesson.')
    expect(rest.text()).not.toContain('Tomorrow we see what stuck.')
    rest.wrapper.unmount()
  })
})

it('keeps nothing in the storage of the host', async () => {
  const app = await openApp('/learn', structures)
  await app.press('Start')
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  app.wrapper.unmount()
})

describe('learning stats on Today', () => {
  it('updates the last seven learning days at four and keeps the all-time totals', async () => {
    const app = await openApp('/learn', {
      days: { '2026-08-03': 3, '2026-09-01': 2, '2026-09-07': 1 },
    })
    const active = () =>
      app.wrapper.findAll('.week time.active').map((item) => item.attributes('datetime'))
    const totals = () => app.wrapper.findAll('.total strong').map((item) => item.text())
    expect(app.wrapper.findAll('.week time')).toHaveLength(7)
    expect(active()).toEqual(['2026-09-01', '2026-09-02', '2026-09-07'])
    expect(totals()).toEqual(['0', '6'])
    for (const hour of [3, 4]) {
      vi.setSystemTime(new Date(2026, 8, 8, hour))
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(active()).toHaveLength(hour === 3 ? 3 : 2)
    }
    expect(totals()).toEqual(['0', '6'])
    await app.press('View calendar')
    expect(app.path()).toEqual('/can')
    expect(app.wrapper.findAll('.calendar time.learned')).toHaveLength(3)
    app.wrapper.unmount()
  })

  it('does not turn undated lessons from a previous version into zero learning days', async () => {
    const app = await openApp('/learn', { solvedUnits: [alpha] })
    expect(app.wrapper.findAll('.total strong').map((item) => item.text())).toEqual(['1', '—'])
    expect(app.wrapper.findAll('.week time.active')).toHaveLength(0)
    app.wrapper.unmount()
  })
})
