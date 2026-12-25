import { ratingDelays, type CardRating, type FlashcardSchedule } from './flashcardEngine'
import { t } from './language'

const minute = 60_000
const day = 1440 * minute

/** The next review for each rating, for example 10 min or 3 d. */
export function ratingLabels(state: FlashcardSchedule, id: string, now: number) {
  const delays = Object.entries(ratingDelays(state, id, now))
  return Object.fromEntries(
    delays.map(([rating, delay]) => [
      rating,
      delay >= day
        ? t('{n} d', { n: Math.round(delay / day) })
        : t('{n} min', { n: Math.round(delay / minute) }),
    ]),
  ) as Record<CardRating, string>
}
