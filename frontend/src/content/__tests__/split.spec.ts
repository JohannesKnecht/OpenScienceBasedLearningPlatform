import { describe, expect, it } from 'vitest'
import { curriculum, createCurriculumCatalog } from '..'
import { fillCurriculum, splitCurriculum } from '../split'
import { definitionCards, degreeCards } from '../../lib/flashcardEngine'

describe('course index and texts', () => {
  const { index, chunks } = splitCurriculum(curriculum)
  const cards = (document: typeof curriculum) => [
    ...definitionCards(document.lessons),
    ...degreeCards(document.degreeModules ?? []),
  ]
  const early = cards(index)

  it('plans and searches with the small index alone', () => {
    const size = (value: unknown) => JSON.stringify(value).length
    expect(size(index)).toBeLessThan(size(curriculum) / 3)
    const full = createCurriculumCatalog(curriculum)
    const small = createCurriculumCatalog(index, { validated: true })
    expect(small.lessonGraphNodes).toEqual(full.lessonGraphNodes)
    expect(early.map((card) => card.id)).toEqual(cards(curriculum).map((card) => card.id))
    expect(index.degreeModules!.flatMap((row) => row.units?.map((unit) => unit.title))).toEqual(
      curriculum.degreeModules!.flatMap((row) => row.units?.map((unit) => unit.title)),
    )
  })

  it('assigns every course to one file', () => {
    const owners = chunks.flatMap((chunk) => chunk.owners)
    expect(new Set(owners).size).toBe(owners.length)
    expect(new Set(owners)).toEqual(
      new Set([...curriculum.courses, ...curriculum.degreeModules!].map((row) => row.id)),
    )
  })

  it('restores the complete curriculum in objects that are already in use', () => {
    const before = JSON.stringify(curriculum)
    const unit = index.degreeModules![0]!.units![0]!
    expect(unit.lesson).toBeUndefined()
    for (const { part } of JSON.parse(JSON.stringify(chunks))) fillCurriculum(index, part)
    expect(unit.lesson).toBe(curriculum.degreeModules![0]!.units![0]!.lesson)
    expect(index).toEqual(curriculum)
    expect(early).toEqual(cards(curriculum))
    expect(JSON.stringify(curriculum)).toBe(before)
  })

  it('never copies a prototype from a file', () => {
    const part = JSON.parse(
      '{"courses":[{"id":"' + index.courses[0]!.id + '","__proto__":{"polluted":true}}]}',
    )
    fillCurriculum(index, part)
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
    expect(Object.keys(index.courses[0]!)).not.toContain('polluted')
  })
})
