import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { Assessment, AssessmentItem } from '../../content/model'
import AssessmentRunner from '../AssessmentRunner.vue'

const about = { skillId: 'skill', prompt: 'What comes?', explanation: 'Look at the order.' }
const check = (item: AssessmentItem): Assessment => ({
  id: 'check',
  type: 'lesson-check',
  title: 'Check',
  description: '',
  skillIds: ['skill'],
  items: [item],
  passRule: { minCorrect: 1 },
  metadata: { difficulty: 1, calculatorAllowed: false },
})
const items: [string, AssessmentItem, string][] = [
  [
    'a choice',
    { ...about, id: 'a', type: 'multiple-choice', options: ['one', 'two'], correctAnswer: 'two' },
    'two',
  ],
  [
    'a text',
    { ...about, id: 'b', type: 'text', placeholder: '', acceptedAnswers: ['17', 'seventeen'] },
    '17',
  ],
  [
    'an order',
    { ...about, id: 'c', type: 'order', options: ['b', 'a'], correctOrder: ['a', 'b'] },
    'a | b',
  ],
]

describe('a question with a single try', () => {
  it.each(items)('ends a miss with the right answer to %s', async (_, item, right) => {
    const runner = mount(AssessmentRunner, {
      props: { assessment: check(item), singleAttempt: true, hideScore: true },
    })
    const wrong = item.type === 'multiple-choice' ? 'one' : 'nothing'
    if (item.type === 'multiple-choice') await runner.get(`input[value=${wrong}]`).setValue()
    else await runner.get('input').setValue(wrong)
    expect(runner.text()).not.toContain('The answer is')
    await runner.get('button').trigger('click')
    expect(runner.text()).toContain('Not yet.')
    expect(runner.get('[role=status]').text()).toContain('The answer is: ' + right)
    expect(runner.text()).toContain('Look at the order.')
    // The learner can no longer answer, so no dead button stays.
    expect(runner.find('button').exists()).toBe(false)
    const marked = runner.findAll('.is-correct').map((option) => option.text())
    expect(marked).toEqual(item.type === 'multiple-choice' ? ['two'] : [])
    runner.unmount()
  })

  it.each(items.slice(1))('takes %s with the Enter key', async (_, item, right) => {
    const runner = mount(AssessmentRunner, {
      props: { assessment: check(item), singleAttempt: true, hideScore: true },
      attachTo: document.body,
    })
    const field = runner.get('input')
    // A screen reader says the question as the name of the field.
    const name = document.getElementById(field.attributes('aria-labelledby')!)
    expect(name?.textContent).toBe('What comes?')
    await field.trigger('keydown', { key: 'Enter' })
    expect(runner.find('button').exists()).toBe(true)
    await field.setValue(right)
    await field.trigger('keydown', { key: 'Enter' })
    expect(runner.get('[role=status]').text()).toContain('Correct!')
    runner.unmount()
  })

  it('leaves out the answer when somebody can try again', async () => {
    const runner = mount(AssessmentRunner, { props: { assessment: check(items[0]![1]) } })
    await runner.get('input[value=one]').setValue()
    await runner.get('button').trigger('click')
    expect(runner.text()).toContain('Not yet.')
    expect(runner.text()).not.toContain('The answer is')
    expect(runner.find('button').exists()).toBe(true)
    runner.unmount()
  })
})
