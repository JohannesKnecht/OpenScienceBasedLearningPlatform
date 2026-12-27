import { z } from 'zod'

export type Placement = {
  schemaVersion: 1
  sections: {
    id: string
    covers: string[]
    questions: { id: string; prompt: string; options: string[]; correct: number }[]
  }[]
  english: boolean
}

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/)
  .refine(key => !(key in Object.prototype) && key !== 'module' && key !== 'prototype')
const plain = (max: number) => z.string().max(max)
  .refine(text => !/[<>\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff\ud800-\udfff\ufffd]/u.test(text) &&
    !/(?:https?|ftp):\/\/|(?:javascript|vbscript|mailto):|\bdata:(?:[\w+.-]+\/|[,;])|\]\s*\(/i.test(text))
  .trim().min(1)
// Reject large containers before allocating validation issues for their children.
const list = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z.custom<unknown[]>(value => Array.isArray(value) && value.length >= min && value.length <= max)
    .pipe(z.array(item))
const wording = z.strictObject({
  prompt: plain(1024), options: list(plain(320), 2, 6), correct: z.int().min(0).max(5),
}).refine(({ correct, options }) => correct < options.length &&
  new Set(options.map(option => option.normalize().replace(/\s+/g, ' '))).size === options.length)
const question = z.strictObject({ id, en: wording, de: wording.optional() })
const section = z.strictObject({ id, covers: list(id, 1, 150), questions: list(question, 2, 12) })
const placement = z.strictObject({ schemaVersion: z.literal(1), sections: list(section, 1, 60) })

export function parsePlacement(input: unknown, published: ReadonlySet<string>, language: 'en' | 'de'): Placement {
  const { sections } = placement.parse(input)
  const groups = new Set<string>()
  const lessons = new Set<string>()
  const questions = new Set<string>()
  let english = false
  for (const section of sections) {
    if (groups.has(section.id)) throw Error()
    groups.add(section.id)
    for (const key of section.covers) {
      if (!published.has(key) || lessons.has(key) || lessons.size >= 1500) throw Error()
      lessons.add(key)
    }
    for (const item of section.questions) {
      if (questions.has(item.id)) throw Error()
      questions.add(item.id)
      if (language === 'de' && !item.de) english = true
    }
  }
  // Keep the entire test in one language and its verified answers and coverage immutable.
  const selected = sections.map(({ id, covers, questions }) => {
    const items = questions.map(item => {
      const words = language === 'de' && !english ? item.de! : item.en
      Object.freeze(words.options)
      return Object.freeze({ id: item.id, ...words })
    })
    Object.freeze(items)
    Object.freeze(covers)
    return Object.freeze({ id, covers, questions: items })
  })
  Object.freeze(selected)
  return Object.freeze({ schemaVersion: 1, sections: selected, english })
}

// Tie confirmation to a result from this exact attempt without retaining any responses.
const results = new WeakMap<readonly string[], { test: Placement; ids: string[] }>()

export function acceptsPlacement(test: Placement, ids: readonly string[]): boolean {
  const result = results.get(ids)
  return result?.test === test && result.ids.length === ids.length &&
    result.ids.every((id, i) => ids[i] === id)
}

export function gradePlacement(test: Placement, picks: Record<string, number>): string[] {
  const passed: string[] = []
  let answered = 0
  for (const section of test.sections) {
    let correct = true
    for (const question of section.questions) {
      const choice = picks[question.id]
      if (!Object.hasOwn(picks, question.id) || choice === undefined || !Number.isInteger(choice) ||
          choice < 0 || choice >= question.options.length) return []
      if (choice !== question.correct) correct = false
      answered++
    }
    if (correct) passed.push(...section.covers)
  }
  if (answered !== Object.keys(picks).length) return []
  if (passed.length) results.set(passed, { test, ids: passed.slice() })
  return passed
}

export interface Try {

  topic: number
  right: boolean

  luck: number
}

export const rules = {

  most: 8,

  misses: 2,

  border: 0.05,

  slip: 0.12,

  beginner: 0.15,

  chance: 0.6,

  sure: 0.8,

  low: 0.33,
}

export function search(topics: number, tries: readonly Try[]): { ask: number } | { place: number } {

  if (!tries.length) return topics ? { ask: Math.min(1, topics - 1) } : { place: 0 }
  if (tries.every((one) => !one.right))
    return tries.length === 1 && tries[0]!.topic ? { ask: 0 } : { place: 0 }

  const knows = (topic: number, place: number) =>
    1 / (1 + Math.exp((topic + 0.5 - place) / (rules.border * topics)))
  const solves = ({ topic, luck }: Omit<Try, 'right'>, place: number) =>
    luck + (1 - rules.slip - luck) * knows(topic, place)
  const weights = Array.from({ length: topics + 1 }, (_, place) =>
    tries.reduce(
      (weight, one) => weight * (one.right ? solves(one, place) : 1 - solves(one, place)),
      place ? (1 - rules.beginner) / topics : rules.beginner,
    ),
  )
  const all = weights.reduce((a, b) => a + b)

  function upTo(share: number) {
    let sum = 0
    const place = weights.findIndex((weight) => (sum += weight / all) >= share)
    return place < 0 ? topics : place
  }
  const place = upTo(rules.low)
  const narrow = upTo((1 + rules.sure) / 2) - upTo((1 - rules.sure) / 2) < 2
  const missed = tries.slice(-rules.misses).every((one) => !one.right)
  if (narrow || missed || tries.length >= rules.most) return { place }

  const tried = new Set(tries.map((one) => one.topic))
  let ask = -1
  let best = Infinity
  for (let topic = 0; topic < topics; topic++) {
    if (tried.has(topic)) continue
    const right = weights.reduce(
      (sum, weight, at) => sum + (weight / all) * solves({ topic, luck: 0.07 }, at),
      0,
    )
    const distance = Math.abs(right - rules.chance)
    if (distance < best) [best, ask] = [distance, topic]
  }
  return ask < 0 ? { place } : { ask }
}
