import type { CourseUnit, Lesson, Question, Screen } from '../runtime/model'
import { itemsOf } from './questions.ts'

function seed(text: string) {
  let value = 2166136261
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619)
  return value >>> 0
}

export function shuffled(key: string, question: Question): number[] {
  const count = (question.choices ?? question.pairs ?? itemsOf(question)).length
  const order = Array.from({ length: count }, (_, i) => i)
  let state = seed(key)
  for (let i = count - 1; i > 0; i--) {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0
    const j = state % (i + 1)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }

  const sorted = order.every((value, i) => value === i)
  return sorted && count > 1 && !question.choices ? [...order.slice(1), order[0]!] : order
}

// The data often names the right option first. The id of a task keeps its order in both languages.
export function mixed(id: string, options: string[]) {
  const choices = options.map((option): [string, string] => [option, ''])
  return shuffled(id, { choices }).map((i) => options[i]!)
}

export type TextPart = { text: string; word?: string }

const LETTER = String.raw`[\p{L}\p{N}_-]`
const patterns = new WeakMap<Record<string, string>, RegExp | null>()

function pattern(words: Record<string, string>) {
  let found = patterns.get(words)
  if (found === undefined) {
    const terms = Object.keys(words)
      .filter((term) => !/[$`]/.test(term))
      .sort((a, b) => b.length - a.length)
      .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ +/g, '\\s+'))

    found = terms.length
      ? new RegExp(`(?<!${LETTER})(${terms.join('|')})(?:s|es|e|en|n|er|ern)?(?!${LETTER})`, 'giu')
      : null
    patterns.set(words, found)
  }
  return found
}

export function explained(text: string, words: Record<string, string>, seen: Set<string>) {
  const parts: TextPart[] = []
  const search = pattern(words)
  let from = 0
  for (const match of search ? text.matchAll(search) : []) {
    const name = match[1]!.toLowerCase().replace(/\s+/g, ' ')
    const word = Object.keys(words).find((term) => term.toLowerCase() === name)
    if (!word || seen.has(word)) continue
    seen.add(word)
    if (match.index > from) parts.push({ text: text.slice(from, match.index) })
    parts.push({ text: match[0], word })
    from = match.index + match[0].length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

export interface Marks {
  text: Record<string, string>
  ask: Record<string, string>

  reply: Record<string, string>
}

export function marks(screens: Screen[], words: Record<string, string> = {}): Marks[] {
  const seen = new Set<string>()
  const pick = (text = '') => {
    const plain = text.replace(/`[^`]*`|\$[^$]*\$/g, ' ')
    const found = explained(plain, words, seen).flatMap((part) => part.word ?? [])
    return Object.fromEntries(found.map((word) => [word, words[word]!]))
  }
  return screens.map((screen) => {
    const text = pick(screen.text)
    const ask = pick(screen.ask)
    const rest = Object.entries(words).filter(([word]) => !seen.has(word))

    pick(screen.why ?? screen.choices?.[0]?.[1])
    return { text, ask, reply: Object.fromEntries(rest) }
  })
}

// A single paragraph is the sentence to keep. Before the first step it would give answers away.
export const explains = ({ sections, tutorial }: Lesson) =>
  !!tutorial || sections.flatMap((section) => section.body).length > 1

export function lessonMinutes(unit: CourseUnit) {
  const guide = unit.tutorial
  const texts = [unit.lesson, guide?.primer, guide?.insight, guide?.prompt, unit.task]
  const words = texts.filter(Boolean).join(' ').split(/\s+/).length
  return Math.ceil(words / 120 + unit.cards.length / 2 + (guide?.steps.length ?? 0) + 2)
}
