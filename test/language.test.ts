import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import german from '../src/i18n/de.ts'
import one from '../src/i18n/one.ts'
import { languages, translate } from '../src/lib/language.ts'

const answers = '{n} right answers and you are done: {done} of {n}'

describe('Texts with a number', () => {
  it('names one right answer in the singular, before and after it', () => {
    for (const done of [0, 1]) {
      assert.equal(translate(answers, { n: 1, done }, 'en'), 'One right answer and you are done.')
      assert.equal(translate(answers, { n: 1, done }, 'de'), 'Eine richtige Antwort, dann bist du fertig.')
    }
  })

  it('keeps the plural for every other number', () => {
    const [en, de] = languages.map((into) => translate(answers, { n: 2, done: 1 }, into))
    assert.equal(en, '2 right answers and you are done: 1 of 2')
    assert.equal(de, '2 richtige Antworten, dann bist du fertig: 1 von 2')
    assert.equal(translate('{n} lessons', { n: 0 }, 'de'), '0 Lektionen')
  })

  it('treats two numbers in one text separately', () => {
    const text = '{lessons} lessons across {courses} courses'
    const found = [[5, 2], [5, 1], [1, 2], [1, 1]].map(([lessons = 0, courses = 0]) =>
      translate(text, { lessons, courses }, 'de'))
    assert.deepEqual(found, [
      '5 Lektionen in 2 Kursen', '5 Lektionen in einem Kurs', '1 Lektion in 2 Kursen', '1 Lektion in einem Kurs',
    ])
  })

  it('has other words for one thing in both languages', () => {
    for (const [text, singles] of Object.entries(one))
      for (const [name, single] of Object.entries(singles)) {
        assert.ok(text in german && single in german, `${text} needs a German text for one`)
        for (const into of languages) {
          const [first, second] = [1, 2].map((value) => translate(text, { [name]: value }, into))
          assert.notEqual(first, second!.replace('2', '1'))
        }
      }
  })

  it('has a text for one thing wherever a number stands before several', () => {
    // These numbers are never one, or the app shows the text only for several things.
    const several = [
      'At most {n} problems. The first one is easy, then we jump ahead.',
      'Keep all {n} digits. A zero at the start takes a place too.',
      'The next question comes in about {n} months.',
      'The next question comes in about {n} weeks.',
      'We also take {n} topics from other subjects as known.',
      'You still knew this after {n} months.',
      'You still knew this after {n} weeks.',
      'You still knew {n} of {m} things.',
      '{done} of {total} lessons',
    ]
    const counted = /\{(?:n|m|total|count|lessons|courses)\} (?:[a-z]+ )?[a-z]+s\b/
    const singles = Object.values(one).flatMap((texts) => Object.values(texts))
    const missing = Object.keys(german)
      .filter((text) => counted.test(text) && !(text in one) && !singles.includes(text))
    assert.deepEqual(missing.sort(), several.sort())
  })
})
