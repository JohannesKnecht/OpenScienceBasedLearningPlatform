import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Question } from '../../content/model'
import { shuffled } from '../../lib/screens'
import CourseExercise from '../CourseExercise.vue'
import FlashcardPrompt from '../FlashcardPrompt.vue'
import LessonQuestion from '../LessonQuestion.vue'

const WAY = 'Look at the last fold.\nEvery layer becomes two.\n$4 \\times 2 = 8$'
function open(question: Question, more: Record<string, unknown> = {}) {
  const wrapper = mount(LessonQuestion, {
    props: {
      question,
      label: 'ask',
      asked: 'How many layers are there?',
      way: WAY,
      mix: shuffled('a', question),
      ...more,
    },
    slots: { default: '<p id="ask">How many layers are there?</p>' },
  })
  const press = async (name: string) => {
    const found = wrapper.findAll('button').find((button) => button.text() === name)
    if (!found) throw new Error(`No ${name} in ${wrapper.text()}`)
    await found.trigger('click')
  }
  /** A part of a figure, by the name that a screen reader says. */
  const touch = (name: string) => wrapper.get(`svg [aria-label="${name}"]`).trigger('click')
  const ended = () => wrapper.emitted('done')?.map(([alone]) => alone)
  const buttons = () => wrapper.findAll('button').map((button) => button.text())
  return { wrapper, press, touch, ended, buttons }
}

beforeEach(() => localStorage.clear())

describe('help after a miss', () => {
  const question: Question = {
    answers: ['8', 'eight'],
    replies: [['6', 'This adds 2 layers. A fold doubles all of them.', '4 + 2']],
  }
  const type = async (wrapper: ReturnType<typeof open>['wrapper'], value: string) => {
    await wrapper.get('input').setValue(value)
    await wrapper.get('form').trigger('submit')
  }

  it('answers the mistake, then shows the first step and at last the whole way', async () => {
    const { wrapper, press, ended, buttons } = open(question)
    await type(wrapper, '6')
    expect(wrapper.text()).toContain('A fold doubles all of them.')
    expect(buttons()).toContain('I don’t know yet')
    // The same reply twice helps nobody, so the first lines follow.
    await type(wrapper, '6')
    expect(wrapper.text()).toContain('Every layer becomes two.')
    expect(wrapper.text()).not.toContain('= 8')
    await press('Show me how')
    // The learner sees the own answer next to the right one.
    expect(wrapper.get('input').element.value).toBe('6')
    expect(wrapper.get('input').classes()).toContain('wrong')
    expect(wrapper.get('.answer').text()).toBe('The answer is: 8')
    expect(ended()).toEqual([false])
  })

  it('shows no empty field to somebody who has typed nothing', async () => {
    const { wrapper, press } = open(question)
    await press('I don’t know yet')
    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.get('.answer').text()).toBe('The answer is: 8')
  })

  it('counts a slip in the spelling as nothing and a right first try as solved alone', async () => {
    const { wrapper, ended } = open({ answers: ['numerator'] })
    await type(wrapper, 'numerater')
    expect(wrapper.text()).toContain('Look at the spelling')
    await type(wrapper, 'numerator')
    expect(ended()).toEqual([true])
    expect(wrapper.emitted('miss')).toBeUndefined()
  })

  it('asks for another form of the right number, in a table too, and counts no miss', async () => {
    const decimal = open({ answers: ['0.2'] }, { once: true })
    await type(decimal.wrapper, '1/5')
    expect(decimal.wrapper.text()).toContain('The number is right. Write it with a decimal point.')
    await type(decimal.wrapper, '0,2')
    expect(decimal.ended()).toEqual([true])
    const table = open({ fill: { rows: [['one half of one half', ['1/4']]] } })
    await type(table.wrapper, '0.25')
    expect(table.wrapper.text()).toContain('The number is right. Write it as a fraction.')
    await type(table.wrapper, '2/8')
    expect(table.wrapper.text()).toContain('The number is right. Write it with smaller numbers.')
    await type(table.wrapper, '1/4')
    expect(table.ended()).toEqual([true])
    expect(table.wrapper.emitted('miss')).toBeUndefined()
  })

  it('never blocks somebody who does not know', async () => {
    const { press, ended } = open(question)
    await press('I don’t know yet')
    expect(ended()).toEqual([false])
  })

  it('offers the whole way at once if an old text has no first step', async () => {
    const { wrapper, buttons } = open(question, { way: 'The fold doubles 4 layers to 8.' })
    await type(wrapper, '5')
    expect(wrapper.text()).toContain('Not yet. Look at the question again')
    expect(wrapper.text()).not.toContain('to 8')
    expect(buttons()).toContain('Show me how')
  })
})

describe('questions for the hand', () => {
  const fare: Question = {
    build: ['4', '+', '2', '×', 'k'],
    also: [['2', '×', 'k', '+', '4']],
    as: 'math',
    spare: [['(4 + 2)', 'This pays the 4 coins again for every kilometre.']],
  }
  /** The tiles in the pool by their source, because a formula has several texts. */
  const tiles = (question: Question) => [
    ...(question.build ?? question.order ?? []),
    ...(question.spare ?? []).map(([tile]) => tile),
  ]
  async function lay(at: ReturnType<typeof open>, question: Question, row: string[]) {
    const all = tiles(question)
    const mix = shuffled('a', question)
    const placed: number[] = at.wrapper.findAll('.line .option').map((_, i) => all.indexOf(row[i]!))
    for (const tile of row.slice(placed.length)) {
      const index = all.findIndex((name, i) => name === tile && !placed.includes(i))
      const gone = at.wrapper.emitted('miss')?.length ?? 0
      const left = mix.filter(
        (i) => !placed.includes(i) && (gone < 2 || i < question.build!.length),
      )
      await at.wrapper.findAll('.pool .option')[left.indexOf(index)]!.trigger('click')
      placed.push(index)
    }
    await at.press('Check')
  }

  it('build a line, keep its fitting start and accept another right order', async () => {
    const at = open(fare)
    expect(at.wrapper.text()).toContain('Tap the tiles in the right order')
    await lay(at, fare, ['(4 + 2)', '×', 'k'])
    expect(at.wrapper.text()).toContain('pays the 4 coins again')
    await lay(at, fare, ['4', '+'])
    expect(at.wrapper.text()).toContain('These fit. Something is missing.')
    expect(at.wrapper.findAll('.line .option')).toHaveLength(2)
    // The tile that does not belong has left.
    expect(at.wrapper.findAll('.pool .option')).toHaveLength(3)
    await lay(at, fare, ['4', '+', '2', '×', 'k'])
    expect(at.ended()).toEqual([false])

    const other = open(fare)
    await lay(other, fare, ['2', '×', 'k', '+', '4'])
    expect(other.ended()).toEqual([true])
    expect(other.wrapper.findAll('.line .right')).toHaveLength(5)
  })

  it('take a tile back', async () => {
    const at = open(fare)
    await at.wrapper.findAll('.pool .option')[0]!.trigger('click')
    expect(at.wrapper.findAll('.line .option')).toHaveLength(1)
    await at.wrapper.get('.line .option').trigger('click')
    expect(at.wrapper.findAll('.line .option')).toHaveLength(0)
    expect(at.wrapper.findAll('.pool .option')).toHaveLength(6)
  })

  it('sort steps, checked as a whole', async () => {
    const tea: Question = { order: ['Boil', 'Pour', 'Drink'] }
    const at = open(tea)
    for (const step of ['Boil', 'Drink', 'Pour']) await at.press(step)
    await at.press('Check')
    expect(at.wrapper.findAll('.line .option').map((item) => item.text())).toEqual(['Boil'])
    expect(at.wrapper.text()).toContain('Look at the last fold.')
    for (const step of ['Pour', 'Drink']) await at.press(step)
    await at.press('Check')
    expect(at.ended()).toEqual([false])
  })

  it('fill one box after the other and go on after two misses', async () => {
    const trace: Question = {
      fill: {
        head: ['line', '`a`', '`b`'],
        rows: [
          ['`a = 3`', '3', '–'],
          ['`b = a`', '3', ['3']],
          ['`a = 5`', ['5'], ['3', 'three']],
        ],
      },
      replies: [['5', 'Only the name `a` gets a new value.']],
    }
    const at = open(trace)
    const enter = async (value: string) => {
      await at.wrapper.get('input').setValue(value)
      await at.wrapper.get('form').trigger('submit')
    }
    await enter('3')
    await enter('5')
    expect(at.wrapper.get('input').attributes('aria-label')).toBe('Box 3 of 3')
    await enter('5')
    expect(at.wrapper.text()).toContain('gets a new value')
    expect(at.ended()).toBeUndefined()
    await enter('4')
    // The box is full now, so the way goes on.
    expect(at.ended()).toEqual([false])
    expect(at.wrapper.findAll('td strong').map((cell) => cell.text())).toEqual(['3', '5', '3'])
  })

  it('fill a box with a tile', async () => {
    const at = open({ fill: { rows: [['3', ['<'], '5']] }, from: ['<', '=', '>'] })
    await at.press('=')
    expect(at.ended()).toBeUndefined()
    await at.press('<')
    expect(at.ended()).toEqual([false])
  })

  const animals: Question = {
    figure: { kind: 'bars', bars: [['rabbit', 4], ['mouse', 6], ['owl', 1]] }, // prettier-ignore
    tap: ['rabbit', 'mouse'],
    replies: [['owl', 'The owl eats mice. It eats no plants.']],
  }
  it('tap all parts that fit', async () => {
    const at = open(animals)
    await at.touch('owl')
    await at.touch('mouse')
    expect(at.wrapper.get('[aria-label=mouse]').attributes('aria-pressed')).toBe('true')
    await at.press('Check')
    expect(at.wrapper.text()).toContain('It eats no plants.')
    expect(at.wrapper.get('[aria-label=mouse]').classes()).toContain('found')
    await at.touch('rabbit')
    await at.press('Check')
    expect(at.ended()).toEqual([false])
  })

  it('reacts in the whole row of a bar, also next to it', async () => {
    const at = open({ ...animals, tap: 'mouse' })
    const [, mouse] = at.wrapper.findAll('.hit')
    expect(mouse!.attributes()).toMatchObject({ x: '0', width: '320', height: '44' })
    await mouse!.trigger('click')
    expect(at.ended()).toEqual([true])
  })

  it('says that a part is missing', async () => {
    const at = open(animals)
    await at.touch('rabbit')
    await at.press('Check')
    expect(at.wrapper.text()).toContain('Something is missing.')
    expect(at.ended()).toBeUndefined()
  })

  it('switch boxes until the result fits and tell what they give', async () => {
    const at = open({
      figure: {
        kind: 'switches',
        boxes: [['8', 8], ['4', 4], ['2', 2], ['1', 1]], // prettier-ignore
        total: 'sum',
      },
      switch: 11,
    })
    expect(at.wrapper.get('svg').text()).toContain('sum: ?')
    await at.touch('8')
    await at.touch('1')
    // Nobody finds the result by trying at random, because it stays hidden until the check.
    expect(at.wrapper.get('svg').text()).toContain('sum: ?')
    await at.press('Check')
    expect(at.wrapper.text()).toContain('This is 9 now.')
    expect(at.wrapper.text()).toContain('Look at the last fold.')
    await at.touch('2')
    await at.press('Check')
    expect(at.ended()).toEqual([false])
    expect(at.wrapper.get('svg').text()).toContain('sum: 11')
  })

  it('color any squares of a grid', async () => {
    const at = open({ figure: { kind: 'grid', rows: 2, columns: 5 }, switch: 2 })
    await at.touch('Square 3')
    await at.touch('Square 9')
    await at.press('Check')
    expect(at.ended()).toEqual([true])
  })

  it('move a mark and name the direction after the second miss', async () => {
    const at = open({
      figure: { kind: 'line', from: 0, to: 1, step: 0.5 },
      place: { at: 0.7, snap: 0.05, near: 0.05 },
    })
    const slider = at.wrapper.get('input[type=range]')
    const set = async (value: string) => {
      ;(slider.element as HTMLInputElement).value = value
      await slider.trigger('input')
      await at.press('Check')
    }
    await set('0.4')
    expect(at.wrapper.text()).toContain('Not yet. A first step:')
    await set('0.5')
    expect(at.wrapper.text()).toContain('Further to the right.')
    await set('0.75')
    expect(at.ended()).toEqual([false])
  })

  it('shows the solution of each kind to somebody who does not know', async () => {
    const at = open(fare)
    await at.press('I don’t know yet')
    expect(at.wrapper.findAll('.line .option')).toHaveLength(5)
    const second = open(animals)
    await second.press('I don’t know yet')
    expect(second.wrapper.findAll('svg .found')).toHaveLength(2)
  })

  it('explains a kind only the first three times', async () => {
    for (let i = 0; i < 3; i++) {
      const at = open({ order: ['One', 'Two', 'Three'] })
      expect(at.wrapper.find('.how').exists()).toBe(true)
      for (const step of ['One', 'Two', 'Three']) await at.press(step)
      await at.press('Check')
    }
    expect(
      open({ order: ['One', 'Two', 'Three'] })
        .wrapper.find('.how')
        .exists(),
    ).toBe(false)
    expect(open(fare).wrapper.find('.how').exists()).toBe(true)
  })
})

describe('a problem', () => {
  const unit = { task: 'Three folds. How many layers?', answers: ['8'], solution: WAY }
  const start = (props: Record<string, unknown>) => {
    const wrapper = mount(CourseExercise, { props: { unit, active: true, ...props } })
    const type = async (value: string) => {
      await wrapper.get('input').setValue(value)
      await wrapper.get('form').trigger('submit')
    }
    const press = (name: string) =>
      wrapper
        .findAll('button')
        .find((button) => button.text() === name)!
        .trigger('click')
    return { wrapper, type, press }
  }

  it('counts as a finished lesson with help and comes back soon', async () => {
    const { wrapper, type, press } = start({})
    await type('6')
    expect(wrapper.text()).toContain('Look at the last fold.')
    await type('7')
    await press('Show me how')
    expect(wrapper.text()).toContain('This comes back soon with another case.')
    await press('Save & continue')
    expect(wrapper.emitted('solved')).toEqual([[true]])
  })

  it('takes the first try as the result of a review and still lets the learner repair it', async () => {
    const { wrapper, type, press } = start({ review: true })
    await type('6')
    expect(wrapper.emitted('reviewed')).toEqual([[false]])
    await type('8')
    expect(wrapper.emitted('reviewed')).toEqual([[false]])
    // The round itself says what comes next.
    expect(wrapper.text()).not.toContain('This comes back soon')
    await press('Continue')
    expect(wrapper.emitted('next')).toHaveLength(1)
  })
})

describe('a card that the app checks', () => {
  const card = {
    id: 'unit:course:row/step:1',
    kind: 'theorem' as const,
    front: 'Why is $5 \\times 4$ no power?',
    back: 'Its factors are not equal.',
    wrong: ['It has only two factors.', 'Its factors are too small.'],
    keep: 'A power has equal factors.',
    prerequisites: [],
  }
  const ask = (more: object) => {
    const wrapper = mount(FlashcardPrompt, { props: { card: { ...card, ...more } } })
    const press = (name: string) =>
      wrapper
        .findAll('button')
        .find((button) => button.text() === name)!
        .trigger('click')
    return { wrapper, press }
  }

  it('judges a choice itself', async () => {
    const { wrapper, press } = ask({})
    expect(wrapper.text()).not.toContain('Reveal answer')
    await press('Its factors are not equal.')
    expect(wrapper.get('[role=status]').text()).toBe('Correct')
    await press('Continue')
    expect(wrapper.emitted()).toMatchObject({ reviewed: [[true]], next: [[]] })
  })

  it('shows the answer and the idea after a miss', async () => {
    const { wrapper, press } = ask({})
    await press('It has only two factors.')
    // Somebody who sees no colours finds a sign, and a screen reader says the answer.
    expect(wrapper.get('.option.right').text()).toBe('Its factors are not equal.✓')
    expect(wrapper.get('.option.right [role=img]').attributes('aria-label')).toBe('Right')
    expect(wrapper.get('.option.wrong').text()).toBe('It has only two factors.✗')
    expect(wrapper.get('[role=status].verdict').text()).toContain(
      'The answer is: Its factors are not equal.',
    )
    expect(wrapper.text()).toContain('A power has equal factors.')
    expect(wrapper.text()).not.toContain('My answer means the same')
    await press('Continue')
    expect(wrapper.emitted()).toMatchObject({ reviewed: [[false]], next: [[]] })
  })

  it('lets the learner type one word', async () => {
    const { wrapper, press } = ask({ wrong: undefined, typed: true, back: 'Exponent.' })
    await wrapper.get('input').setValue('exponent')
    await wrapper.get('form').trigger('submit')
    await press('Continue')
    expect(wrapper.emitted()).toMatchObject({ reviewed: [[true]], next: [[]] })
  })

  it('counts another word for the same thing if the learner says so', async () => {
    const word = { wrong: undefined, typed: true, front: 'What does SIT tell a cat?' }
    const { wrapper, press } = ask({ ...word, back: 'Nothing.' })
    await wrapper.get('input').setValue('no effect at all')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('The answer is: Nothing')
    expect(wrapper.get('.verdict').text()).toContain('Not yet.')
    await press('My answer means the same')
    expect(wrapper.get('.verdict').text()).toBe('Correct')
    expect(wrapper.text()).not.toContain('My answer means the same')
    await press('Continue')
    expect(wrapper.emitted()).toMatchObject({ reviewed: [[false], [true]], next: [[]] })

    // There is nothing to compare without an answer, and a number has only one meaning.
    const { wrapper: open, press: tap } = ask({ ...word, back: 'Nothing.' })
    await tap('I don’t know yet')
    expect(open.text()).toContain('The answer is: Nothing')
    expect(open.text()).not.toContain('My answer means the same')
    const { wrapper: number } = ask({ ...word, back: '25' })
    await number.get('input').setValue('24')
    await number.get('form').trigger('submit')
    expect(number.text()).toContain('The answer is: 25')
    expect(number.text()).not.toContain('My answer means the same')
  })

  it('stays after a known card only if there is something to read', async () => {
    const wrapper = mount(FlashcardPrompt, {
      props: { card: { ...card, wrong: undefined }, stay: true, note: 'below' },
      slots: { default: '<p id="below">You still knew this after 3 weeks.</p>' },
    })
    for (const name of ['Reveal answer', 'I knew it'])
      await wrapper
        .findAll('button')
        .find((button) => button.text() === name)!
        .trigger('click')
    expect(wrapper.emitted('reviewed')).toEqual([[true]])
    expect(wrapper.emitted('next')).toBeUndefined()
    expect(wrapper.text()).toContain('You still knew this after 3 weeks.')
    expect(wrapper.get('.reveal-button').attributes('aria-describedby')).toBe('below')
    await wrapper.get('.reveal-button').trigger('click')
    expect(wrapper.emitted('next')).toHaveLength(1)
  })

  it('asks the learner only where it cannot check, and hides the answer until then', async () => {
    const { wrapper, press } = ask({ wrong: undefined })
    expect(wrapper.text()).not.toContain(card.back)
    await press('Reveal answer')
    expect(wrapper.text()).toContain(card.back)
    await press('Not yet')
    // After a miss the learner reads what follows. After a known card nothing stands in the way.
    expect(wrapper.emitted()).toMatchObject({ reviewed: [[false]] })
    expect(wrapper.emitted('next')).toBeUndefined()
    await press('Continue')
    expect(wrapper.emitted('next')).toHaveLength(1)
    const { wrapper: known, press: tap } = ask({ wrong: undefined })
    await tap('Reveal answer')
    await tap('I knew it')
    expect(known.emitted()).toMatchObject({ reviewed: [[true]], next: [[]] })
  })
})
