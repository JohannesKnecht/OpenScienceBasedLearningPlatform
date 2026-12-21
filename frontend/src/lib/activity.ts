export const activityDays = 90

type Counts = { cards: number; answers: number }
export type ActivityHistory = Record<string, Counts>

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

export function countActivity(history: ActivityHistory, at: number, kind: keyof Counts) {
  const day = localDate(at)
  if (!history[day]) {
    const first = localDate(at, 1 - activityDays)
    for (const date of Object.keys(history)) {
      if (date < first) delete history[date]
    }
    // A transfer across time zones can move the device date backwards.
    const retained = Object.keys(history)
    if (retained.length >= activityDays) delete history[retained.sort()[0]!]
    history[day] = { cards: 0, answers: 0 }
  }
  history[day][kind]++
}

// Earlier snapshots retain timestamped answers, but no complete card-rating history.
export function fromEvidence(evidence: readonly { at: number }[], now: number): ActivityHistory {
  const history: ActivityHistory = {}
  const first = localDate(now, 1 - activityDays)
  for (const { at } of evidence) {
    if (at <= now && localDate(at) >= first) countActivity(history, at, 'answers')
  }
  return history
}

export function activityWindow(history: ActivityHistory, days: number, now: number) {
  const length = Math.max(1, Math.min(Math.floor(days), activityDays))
  return Array.from({ length }, (_, index) => {
    const date = localDate(now, index + 1 - length)
    const { cards, answers } = history[date] ?? { cards: 0, answers: 0 }
    return { date, cards, answers, total: cards + answers }
  })
}
