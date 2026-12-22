import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blueprint, compare, policies, profiles, recall, simulate } from './learning-lab.mjs'

const doc = JSON.parse(
  readFileSync(new URL('../src/content/curriculum.json', import.meta.url), 'utf8'),
)
const sequence = blueprint(doc, 'linear-algebra')
const lesson = { id: 'step', cards: 2, seconds: 60, required: 2, review: true }
const minute = 60_000

test('time, spacing and the day budget have physical bounds', () => {
  for (const profile of profiles) {
    for (const policy of policies) {
      const row = simulate(sequence, policy, profile, 3, { days: 6, minutes: 12 })
      assert.ok(row.maxSpent <= 12 * 60 && row.seconds <= 12 * 60 * 6)
      assert.ok(row.completed <= row.started && row.independent <= row.first)
      assert.ok(row.first <= row.started && row.completed <= 6 * policy.goal)
      assert.ok(row.day28 <= row.day7 && row.day7 <= row.completed)
      assert.ok(row.attempts >= row.completed * 2)
      if (policy.spacing === 'none') assert.equal(row.reviews, 0)
    }
  }
})

test('the first card cannot grant completion or delayed credit', () => {
  const x = simulate([lesson], policies[0], profiles[0], 5, { days: 1, minutes: 1 })
  assert.equal(x.seconds, 60)
  assert.equal(x.completed, 0)
  assert.equal(x.day7, 0)
  assert.equal(x.attempts, 0)
})

test('initial errors prevent independent credit even after a successful retry', () => {
  const x = simulate([lesson], policies.at(-1), { ...profiles[0], aptitude: 0 }, 3, { days: 60 })
  assert.equal(x.first, 0)
  assert.equal(x.independent, 0)
  assert.ok(x.attempts > 2)
  assert.equal(x.completed, 1)
})

test('a rehearsal with the same wording cannot stand in for transfer', () => {
  const x = simulate(
    [{ ...lesson, review: false }],
    policies[0],
    { ...profiles[2], halfLife: 1e5 },
    6,
  )
  assert.equal(x.completed, 1)
  assert.equal(x.day7, 0)
  assert.equal(x.day28, 0)
})

test('use the course graph, every fact, and the actual pass requirement', () => {
  assert.ok(sequence.every((l) => l.required === 2))
  const p = blueprint(doc, 'computer-science').find((l) => l.id === 'program')
  assert.equal(p.cards, 4)
  const u = blueprint(doc, 'ee-analog')[0]
  assert.equal(u.required, 1)
  const c = doc.degreeModules.find((m) => m.id === 'ee-analog')
  assert.equal(u.cards, c.units[0].cards.length)
  assert.throws(() => blueprint(doc, 'does-not-exist'), /Unknown/)
})

test('a held-out probe does not update the simulated memory', () => {
  const state = Object.freeze({ at: 0, halfLife: 1 })
  for (const law of ['power', 'exponential']) {
    assert.equal(recall(null, 0, law), 0)
    assert.equal(recall(state, 0, law), 1)
    assert.equal(recall(state, 24 * 60 * minute, law), 0.5)
    assert.ok(recall(state, 48 * 60 * minute, law) < 0.5)
  }
})

test('experiments repeat exactly and keep validation results out of selection', () => {
  const options = { days: 6, minutes: 12, trials: 2 }
  const a = compare(sequence, options)
  assert.deepEqual(a, compare(sequence, options))
  assert.equal(a.training.length, policies.length)
  assert.equal(a.holdout.length, policies.length)
  assert.equal(
    a.training.find((x) => x.id === a.selected).day28,
    Math.max(...a.training.map((x) => x.day28)),
  )
  const { wins, losses, ties } = a.paired28vsOne
  assert.equal(wins + losses + ties, 6)
  assert.throws(() => compare(sequence, { trials: 0 }), /1–100/)
  assert.throws(() => simulate(sequence, policies[0], profiles[0], 0, { days: -2 }), /1–365/)
})
