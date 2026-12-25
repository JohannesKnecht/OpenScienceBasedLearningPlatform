/** A short line says what to do with a kind of question until the learner has solved it three times. */
import type { Question } from '../content/model'
import { t } from './language'
import { kindOf } from './questions'

const NAME = 'osblp.kinds.v1'
const TIMES = 3

function counts(): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(NAME) ?? '{}') ?? {}) as Record<string, number>
  } catch {
    return {}
  }
}

/** Questions that work in the same way for a hand have one name. */
function manner(question: Question) {
  const kind = kindOf(question)
  if (kind === 'tap' && Array.isArray(question.tap)) return 'tap all'
  if (kind === 'fill' && question.from) return 'fill from tiles'
  return kind === 'switch' && question.figure?.kind === 'grid' ? 'color' : (kind ?? '')
}

export function howTo(question: Question): string {
  const name = manner(question)
  if ((counts()[name] ?? 0) >= TIMES) return ''
  const lines: Record<string, string> = {
    order: t('Tap what comes first, then what follows. Then tap Check.'),
    pairs: t('Tap two things that belong together.'),
    tap: t('Tap the right part of the picture.'),
    'tap all': t('Tap everything that fits. Then tap Check.'),
    build: t('Tap the tiles in the right order. Then tap Check.'),
    fill: t('Fill one box after the other.'),
    'fill from tiles': t('Tap what belongs into the empty box.'),
    switch: t('Tap the boxes until it fits. Then tap Check.'),
    color: t('Tap squares until it fits. Then tap Check.'),
    place: t('Move the mark to its place. Then tap Check.'),
  }
  return lines[name] ?? ''
}

export function learned(question: Question) {
  const known = counts()
  const name = manner(question)
  if ((known[name] ?? 0) >= TIMES) return
  try {
    localStorage.setItem(NAME, JSON.stringify({ ...known, [name]: (known[name] ?? 0) + 1 }))
  } catch {
    // Without storage the line stays. It disturbs nobody.
  }
}
