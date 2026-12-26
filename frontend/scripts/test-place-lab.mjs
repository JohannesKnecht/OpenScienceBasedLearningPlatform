import test from 'node:test'
import assert from 'node:assert/strict'
import { learners, run, ways } from './place-lab.mjs'
import { rules } from '../src/lib/placement.ts'

const sizes = [12, 40, 90]

test('a learner takes the same search twice', () => {
  for (const way of Object.keys(ways))
    assert.deepEqual(run(way, 'rusty', { runs: 50 }), run(way, 'rusty', { runs: 50 }))
})

test('the search is short, and nobody misses three problems in a row', () => {
  for (const topics of sizes)
    for (const learner of Object.keys(learners)) {
      const { problems, series } = run('search', learner, { topics, runs: 400 })
      assert.ok(problems <= rules.most, learner)
      assert.equal(series, 0, learner)
    }
  // Somebody who knows nothing yet is done after two problems.
  assert.ok(run('search', 'beginner', { runs: 400 }).problems < 2.5)
})

test('the search leaves fewer gaps than halving the list and repeats less than climbing it', () => {
  for (const topics of sizes)
    for (const learner of ['rusty', 'holes', 'sharp', 'little']) {
      const [search, halving, climbing] = Object.keys(ways).map((way) =>
        run(way, learner, { topics, runs: 1000 }),
      )
      const name = `${learner} with ${topics} topics`
      assert.ok(search.gaps < 0.85 * halving.gaps, name)
      assert.ok(search.right > halving.right, name)
      if (learner !== 'little') assert.ok(search.again < 0.6 * climbing.again, name)
    }
})

test('the questions of the next days find most gaps', () => {
  for (const learner of ['rusty', 'holes', 'sharp', 'little']) {
    const { gaps, month } = run('search', learner, { runs: 1000 })
    assert.ok(month < 0.35 * gaps, learner)
  }
})
