import { describe, expect, it } from 'vitest'
import { createCurriculumCatalog } from '..'
import { fillCurriculum, OUTLINES, splitCurriculum } from '../split'
import { definitionCards, degreeCards } from '../../lib/flashcardEngine'
import { published as curriculum } from './published'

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
  })

  it('keeps the titles of later lessons out of the index, which every visitor loads', () => {
    const titles = (document: typeof curriculum) =>
      document.degreeModules!.map((row) => row.units?.map((unit) => unit.title))
    const all = titles(curriculum)
    expect(titles(index)).toEqual(all.map((row) => row?.map((title, i) => (i ? undefined : title))))
    const copy = structuredClone(index)
    fillCurriculum(copy, chunks.find((chunk) => chunk.owners.includes(OUTLINES))!.part)
    expect(titles(copy)).toEqual(all)
  })

  it('assigns every course to one file', () => {
    const owners = chunks.flatMap((chunk) => chunk.owners)
    expect(new Set(owners).size).toBe(owners.length)
    expect(new Set(owners)).toEqual(
      new Set([
        ...[...curriculum.courses, ...curriculum.degreeModules!].map((row) => row.id),
        OUTLINES,
      ]),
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
