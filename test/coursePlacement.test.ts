import assert from 'node:assert/strict'
import { it } from 'node:test'
import { createCoursePlacement, isCoursePlacementResult } from '../src/lib/coursePlacement.ts'

it('probes the middle of a chain and credits only demonstrated lessons', () => {
  const nodes = Array.from({ length: 31 }, (_, i) => ({
    id: `test-${i}`,
    parents: i === 0 ? [] : [`test-${i - 1}`],
  }))
  const placement = createCoursePlacement(nodes, [])
  assert.equal(placement.next(), 'test-15')
  assert.equal(placement.record('test-15', 'pass'), true)
  assert.ok(Number(placement.next()?.split('-')[1]) > 15)
  const result = placement.result()
  assert.deepEqual(result.passed, ['test-15'])
  assert.equal(result.nextLesson, 'test-0')
  assert.ok(isCoursePlacementResult(result.passed))
  assert.ok(!isCoursePlacementResult([...result.passed]))
})

it('keeps an independent branch open after a missed prerequisite', () => {
  const placement = createCoursePlacement([
    { id: 'test-a', parents: [] },
    { id: 'test-b', parents: [] },
    { id: 'test-c', parents: ['test-a'] },
    { id: 'test-d', parents: ['test-b'] },
    { id: 'test-e', parents: ['test-c', 'test-d'] },
  ], [])
  assert.equal(placement.next(), 'test-c')
  assert.ok(placement.record('test-c', 'fail'))
  const probed = new Set<string>()
  for (let id = placement.next(); id; id = placement.next()) {
    probed.add(id)
    assert.ok(placement.record(id, 'skip'))
  }
  assert.ok(probed.has('test-d'))
  assert.ok(!probed.has('test-e'))
  assert.deepEqual(placement.result().failed, ['test-c'])
})

it('respects the probe budget and preserves an external prerequisite', () => {
  const nodes = Array.from({ length: 15 }, (_, i) => ({
    id: `test-${i}`,
    parents: ['test-external'],
  }))
  const placement = createCoursePlacement(nodes, [])
  for (let probes = 0; probes < 8; probes++) {
    assert.ok(placement.record(placement.next()!, 'skip'))
  }
  assert.equal(placement.next(), undefined)
  assert.equal(placement.result().nextLesson, undefined)
  assert.equal(createCoursePlacement(nodes, ['test-external']).result().nextLesson, 'test-0')
})
