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

it('reproduces the sensor challenge and its changed load', () => {
  const nominal = sensor(10, 30, 30, 150)
  expect(nominal.checks.every((c) => c.ok)).toBe(true)
  expect(nominal.voltage).toBeCloseTo(3)
  expect(nominal.tau).toBeCloseTo(0.9)
  expect(nominal.gain(2)).toBeCloseTo(0.0528, 4)
  expect(nominal.t90).toBeLessThan(2.2)
  const changed = sensor(10, 30, 60, 150)
  expect(changed.voltage).toBeCloseTo(10 / 3)
  expect(changed.tau).toBeCloseTo(1)
  expect(changed.t90).toBeGreaterThan(2.2)
})
