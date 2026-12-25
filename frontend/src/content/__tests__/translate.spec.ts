import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { publicCurriculum } from '../data'
import { translated } from '../translate'

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 8)

describe('translated curriculum', () => {
  const course = publicCurriculum.degreeModules!.find((row) => row.units?.length)!
  const unit = course.units![0]!
  const at = `degreeModules/${course.id}/units/${unit.id}/`

  it('replaces known texts, accepts answers in both languages and keeps the original', () => {
    const { document } = translated(publicCurriculum, {
      [at + 'lesson']: [hash(unit.lesson), 'Neuer Text.'],
      [at + 'cards/0/1']: [hash(unit.cards[0]![1]), 'Antwort.'],
      [at + 'answers']: [hash(unit.answers!.join('\n')), ['zwei']],
    })
    const row = document.degreeModules!.find((entry) => entry.id === course.id)!.units![0]!
    expect(row.lesson).toBe('Neuer Text.')
    expect(row.cards[0]).toEqual([unit.cards[0]![0], 'Antwort.'])
    expect(row.answers).toEqual(['zwei', ...unit.answers!])
    expect(unit.lesson).not.toBe('Neuer Text.')
  })

  it('shows English again after the original changed and ignores removed texts', () => {
    const { document, share } = translated(publicCurriculum, {
      [at + 'lesson']: ['00000000', 'Alter Text.'],
      'degreeModules/gone/units/x/lesson': ['00000000', 'Weg.'],
    })
    expect(document).toEqual(publicCurriculum)
    expect(share[course.id]).toBe(0)
  })
})
