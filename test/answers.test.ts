import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { acceptsAnswer, acceptsText, wantedForm } from '../src/lib/answers.ts'

const variants = Array.from({ length: 32 }, (_, i) => String(121 + i * 7))
const check = (condition: boolean) => assert.ok(condition, 'Unexpected comparison result')

describe('Written input', () => {
  it('distinguishes adjacent integers and fractions beyond floating point precision', () => {
    for (const prefix of variants) {
      const integer = prefix.padEnd(48, '0')
      const fraction = '0.' + prefix.padStart(48, '0')
      check(!acceptsText([integer], String(BigInt(integer) + 1n)))
      check(!acceptsText([fraction], fraction + '1'))
      check(!acceptsText([integer.repeat(8)], integer.repeat(8) + '1'))
      check(!acceptsText(['0'], '0.' + '0'.repeat(350) + prefix))
      check(acceptsText([integer], '+' + integer + ',00'))
    }
  })

  it('keeps negative signs symmetric across separator choices', () => {
    for (const value of variants) {
      for (const sign of ['-', '−']) {
        const keys = [sign + value + '.1']
        check(acceptsText(keys, '−' + value + ',1'))
        check(acceptsText(keys, '-' + value + '.10'))
        check(!acceptsText(keys, value + '.1'))
        check(!acceptsAnswer({ answers: keys, literal: true }, sign + value + ',1'))
      }
    }
  })

  it('keeps list aliases and fixed-width forms distinct from scalar input', () => {
    for (const value of variants) {
      const list = [value + ',1', value + ', 1']
      const code = ['0' + value, value]
      check(acceptsText(list, list[0]!))
      check(acceptsText(list, list[1]!))
      check(!acceptsText(list, value + '.1'))
      check(!acceptsAnswer({ answers: list }, value + '.1'))
      const percentList = [value + ',1%', value + ',\u00a01 %']
      check(!acceptsText(percentList, value + '.1%'))
      check(!acceptsAnswer({ answers: percentList }, value + '.1%'))
      check(acceptsText(code, value))
      check(!acceptsText(code, '00' + value))
      check(acceptsText(['0' + value, value + '.1'], value + ',1'))
      check(!acceptsText([value], value + '%'))
      check(!acceptsText([value], ''))
    }
  })

  it('uses the interface locale and prompt to resolve ambiguous grouping', () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'document')
    try {
      for (const lang of ['en', 'de']) {
        Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { lang } } })
        const separator = lang === 'en' ? ',' : '.'
        const opposite = lang === 'en' ? '.' : ','
        for (const value of variants) {
          const digits = value + value
          const group = value + separator + value
          const keys = [value + opposite + value]
          check(!acceptsText(keys, group, digits))
          check(!acceptsAnswer({ answers: keys, task: digits }, group))
          check(acceptsText([group], group, digits))
          const percentKeys = [group + '%', digits + '%']
          const other = keys[0]! + '%'
          check(acceptsText(percentKeys, group + ' %'))
          check(!acceptsText(percentKeys, other))
          check(!acceptsAnswer({ answers: percentKeys }, other))
          check(!acceptsText([other], group + '%', digits))
          check(!acceptsAnswer({ answers: [other], task: digits }, group + '%'))
          for (const gap of ["'", '’', ' ', '\u00a0', '\u202f']) {
            const task = value + gap + value
            check(!acceptsText([other], group + '%', task))
            check(!acceptsAnswer({ answers: [other], task }, group + '%'))
          }
        }
      }
    } finally {
      if (saved) Object.defineProperty(globalThis, 'document', saved)
      else Reflect.deleteProperty(globalThis, 'document')
    }
  })

  it('preserves explicit percent markers and requested precision', () => {
    for (const value of variants) {
      const keys = ['−' + value + '.00%']
      for (const gap of ['', ' ', '\u00a0', '\u202f']) {
        const input = '-' + value + ',00' + gap + '%'
        check(acceptsText(keys, input))
        check(acceptsAnswer({ answers: keys }, input))
      }
      for (const end of [',00', ',0%', ',000%', ',00\n%', ',00%%']) {
        const input = '-' + value + end
        check(!acceptsText(keys, input))
        check(!acceptsAnswer({ answers: keys }, input))
      }
    }
  })

  it('offers format hints only for equal rational values', () => {
    for (const n of variants) {
      const scaled = n.padEnd(38, '0')
      const other = String(BigInt(scaled) + 1n)
      check(wantedForm({ answers: [scaled] }, other + '/1') === undefined)
      check(wantedForm({ answers: [scaled] }, scaled + '/1') === 'whole')
      check(wantedForm({ answers: [n + '/2'] }, String(2 * Number(n)) + '/4') === 'smaller')
      check(wantedForm({ answers: [n] }, n + '/0') === undefined)
      check(wantedForm({ answers: [n] }, n.repeat(120) + '/1') === undefined)
    }
  })
})
