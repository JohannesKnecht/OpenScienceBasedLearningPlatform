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

describe('Quantities', () => {
  // The screens of a lesson and the final check must judge the same spelling alike, in both languages.
  function judge(answers: string[], inputs: string[], expected: boolean, task = '') {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'document')
    try {
      for (const lang of ['en', 'de']) {
        Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { lang } } })
        for (const input of inputs) {
          const place = `${lang}: "${input}" for ${JSON.stringify(answers)} ${task}`
          assert.equal(acceptsAnswer({ answers, task }, input), expected, 'screen, ' + place)
          assert.equal(acceptsText(answers, input, task), expected, 'final check, ' + place)
        }
      }
    } finally {
      if (saved) Object.defineProperty(globalThis, 'document', saved)
      else Reflect.deleteProperty(globalThis, 'document')
    }
  }

  it('accepts a unit that is written out, shortened or joined to the number', () => {
    judge(['29 s'], ['29 s', '29s', '29 s.', '29 Sek', '29 Sek.', '29 sec', '29 Sekunden', '29 seconds', '29,0 s', '+29 s'], true)
    judge(['1.2 s'], ['1,2 Sekunden', '1.2 seconds', '1,2s', '1.20 Sek.'], true)
    judge(['-3 m'], ['–3 Meter', '− 3 m', '-3 metres'], true)
    judge(['5 V'], ['5V', '5 Volt', '5 volts'], true)
    judge(['0.45 A'], ['0,45A', '0.45 Ampere', '0,45 amps'], true)
    judge(['10 Ω'], ['10Ω', '10 Ohm', '10 ohms'], true)
    judge(['3 zqvfx'], ['3zqvfx', '3 Zqvfx'], true)
    judge(['50 %'], ['50%', '50 Prozent', '50 percent'], true)
  })

  it('needs both the number and the unit', () => {
    judge(['29 s'], ['29', '29 min', '29 ms', '29 m', '30 Sekunden', '2.9 s', '-29 s', '29 s s', '29 s 5', '29 zqvfx', 's', 's 29'], false)
    judge(['1.2 s'], ['1,2 Minuten', '12 Sekunden', '1.3 s', '1.2'], false)
    judge(['5 V'], ['5 A', '5 Watt', '50 V'], false)
    judge(['3 zqvfx'], ['3 qvznk', '4 zqvfx', '3 zqvfx xztq'], false)
    judge(['a 3'], ['3 a', '3 Ampere'], false)
    judge(['50 %'], ['50', '0.5', '51 Prozent'], false)
  })

  it('reads a sign as a sign, however it is typed', () => {
    judge(['-4'], ['-4', '−4', '–4', '- 4', '– 4', '-4,0', '-4.'], true)
    judge(['-4'], ['4', '+4', '--4', '−5'], false)
    judge(['4'], ['+4', '+ 4', '4.'], true)
    judge(['4'], ['–4', '- 4'], false)
  })

  it('accepts a percent marker only in the matching context', () => {
    judge(['64'], ['64 %', '64%', '64 Prozent'], true, 'percentage')
    judge(['64'], ['64 %', '64%'], false, '80 %')
    judge(['64'], ['64 %', '64%', '64 Prozent'], true, 'What percentage of zqv is xztq?')
    judge(['64'], ['64 %', '64%'], false, 'How many of 80 zqv are 80 %?')
    judge(['64'], ['64 %', '64%'], true, 'Wie viel Prozent von zqv sind xztq?')
    judge(['64'], ['64 %', '64%'], false, 'Wie viele von 80 zqv sind 80 %?')
    for (const context of ['Write zqv (64 percent) as a decimal.', 'Schreibe zqv (64 Prozent) als Dezimalzahl.']) {
      judge(['0.64'], ['0.64 %', '0,64%'], false, context)
      judge(['0.64'], ['0.64', '0,64'], true, context)
    }
  })

  it('keeps codes and literal answers exact', () => {
    judge(['0029'], ['0029'], true)
    judge(['0029'], ['29', '029', '0029 s', '0029.0'], false)
    for (const input of ['29 Sekunden', '29s', '29 s.', '29,0 s'])
      check(!acceptsAnswer({ answers: ['29 s'], literal: true }, input))
    check(acceptsAnswer({ answers: ['29 s'], literal: true }, ' 29 s '))
    judge(['f(29)'], ['F(29)'], false)
    judge(['f(29)'], ['f(29)', 'f( 29 )'.replaceAll(' ', '')], true)
  })
})
