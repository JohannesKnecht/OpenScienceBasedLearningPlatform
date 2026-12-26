import test from 'node:test'
import assert from 'node:assert/strict'
import { change, compare, laws, live, names, settings, train } from './learning-lab.mjs'
import { rules } from '../src/lib/memory.ts'

const memory = (more) => ({ days: 4, hard: 5, last: 0, talent: 1, ...more })
const row = (options, name = 'round') => compare(options, 2, [name])[0]

test('each law of memory forgets with time and holds longer after a right answer', () => {
  for (const [name, law] of Object.entries(laws)) {
    assert.equal(law.chance(memory(), 0), 1, name)
    assert.ok(Math.abs(law.chance(memory(), 4) - 0.9) < 1e-9, name)
    assert.ok(law.chance(memory(), 40) < law.chance(memory(), 10), name)
    const [whole, part, early, missed] = [memory(), memory(), memory(), memory({ days: 30 })]
    train(law, whole, 4, true)
    train(law, part, 4, true, 1 / 3)
    assert.ok(whole.days > part.days && part.days > 4, name)
    assert.ok(whole.last > part.last && part.last > 0, name)
    // Asked again at once, a question teaches nothing.
    train(law, early, 0, true)
    assert.equal(early.days, 4, name)
    train(law, missed, 30, false)
    assert.ok(missed.days < 30 && missed.last === 30, name)
  }
  const doubled = memory()
  train(laws.doubling, doubled, 400, true)
  assert.equal(doubled.days, 8)
})

test('a learner lives the same life twice and never solves more than was taught', () => {
  const options = { days: 60, minutes: 10 }
  for (const name of names) {
    const life = live(name, options, 5)
    assert.deepEqual(life, live(name, options, 5))
    assert.notDeepEqual(life, live(name, options, 6))
    assert.ok(life.later <= life.now && life.now <= life.lessons, name)
    // Ten minutes a day are enough for two and a half lessons and not for more.
    assert.ok(life.lessons <= 60 * 2.5 + 2, name)
  }
})

test('the rounds of the app beat the ways that they replaced, whatever law memory follows', () => {
  for (const memory of Object.keys(laws)) {
    const rows = compare({ memory, minutes: 10, talent: 0.7, days: 500 })
    const { round, scheduler, fixed, dates, none } = Object.fromEntries(
      rows.map((entry) => [entry.name, entry]),
    )
    assert.ok(round.later > 1.15 * dates.later, memory)
    assert.ok(round.later > 1.1 * fixed.later, memory)
    assert.ok(round.later > 1.5 * none.later, memory)
    assert.ok(round.later > 0.9 * scheduler.later, memory)
    // Nothing piles up, and no round is long.
    assert.ok(round.waiting < 40 && fixed.waiting > 80, memory)
    assert.ok(round.minutes < 16, memory)
  }
})

test('something new comes often, and a break does not stop it', () => {
  const usual = row({ minutes: 15 })
  assert.ok(usual.newDays > 0.85 && usual.longestDry <= rules.patience)
  const away = row({ minutes: 15, days: 425, away: 60 })
  assert.ok(away.newDays > 0.85 && away.waiting < 20)
  assert.ok(away.later > 0.8 * usual.later)
})

test('somebody whom a right answer helps only a quarter as much still gets something new every few rounds', () => {
  for (const memory of ['measured', 'steep']) {
    const options = { talent: 0.25, minutes: 15, memory }
    const [round, dates] = compare(options, 2, ['round', 'dates'])
    // A lesson that comes again is nothing new. Without a limit it took up to 84 rounds.
    assert.ok(round.longestDry <= rules.patience, memory)
    assert.ok(round.newDays > 0.6, memory)
    assert.ok(round.later > 1.3 * dates.later, memory)
  }
})

test('an experiment can change the numbers of the app and puts them back', () => {
  const before = { ...rules }
  const list = settings.main.filter((options) => options.memory === 'doubling').slice(0, 2)
  // Where a right answer only doubles the time, gaps that grow four times as fast end in misses.
  const { mean, worst } = change(list, { growth: 3 })
  assert.ok(worst <= mean && mean < -0.3)
  assert.deepEqual(rules, before)
  assert.deepEqual(change(list, {}), { mean: 0, worst: 0 })
})
