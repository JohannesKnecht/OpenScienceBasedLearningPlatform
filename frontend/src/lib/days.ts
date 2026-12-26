import { morning } from './memory'

/** The days with learning. Days in a row are one entry: the first of them and how many they are. */
export type Days = Record<string, number>
/** An earlier version counted the answers of the last 90 days. */
export type OlderDays = Record<string, { cards: number; answers: number }>

// Step through calendar dates, since a local day can have 23 or 25 hours.
export function localDate(at: number, offset = 0): string {
  const d = new Date(at)
  if (offset) d.setDate(d.getDate() + offset)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
const after = (date: string, days: number) => localDate(Date.parse(date + 'T12:00'), days)

export const datesOf = (days: Days = {}) =>
  Object.entries(days).flatMap(([first, count]) =>
    Array.from({ length: count }, (_, n) => after(first, n)),
  )
export function daysOf(dates: readonly string[]): Days {
  const days: Days = {}
  let first = ''
  for (const date of [...new Set(dates)].sort()) {
    if (first && after(first, days[first]!) === date) days[first]!++
    else days[(first = date)] = 1
  }
  return days
}

/** A late evening belongs to the day before, as everywhere in the app. */
export function withDay(days: Days | undefined, at: number): Days {
  return daysOf([...datesOf(days), localDate(morning(at))])
}
export const joinDays = (a?: Days, b?: Days) => daysOf([...datesOf(a), ...datesOf(b)])
export const countDays = (days: Days = {}) => Object.values(days).reduce((sum, n) => sum + n, 0)
