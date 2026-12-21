import { it, expect } from 'vitest'
import { sensor } from '../public/sensor'

it('agrees with midpoint integration and detects loading outside specification', () => {
  const s = sensor(6.8, 15, 30, 220)
  expect(s.checks.every((c) => c.ok)).toBe(true)
  expect(s.trace(0)).toBe(0)
  expect(s.trace(2.2)).toBeCloseTo(2.7246, 5)
  expect(s.trace(s.t90)).toBeCloseTo(0.9 * s.voltage, 8)
  expect(s.gain(2)).toBeCloseTo(0.05298, 5)
  for (const load of [15, 60]) expect(sensor(6.8, 15, load, 220).checks[0]!.ok).toBe(false)
})
