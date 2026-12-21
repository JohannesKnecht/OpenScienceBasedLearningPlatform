/** Counts by model score on a fictional validation set of forest recordings. */
interface ScoreGroup {
  score: number
  calls: number
  others: number
}

export const recordings: readonly ScoreGroup[] = [
  { score: 0, calls: 0, others: 4 },
  { score: 1, calls: 0, others: 4 },
  { score: 2, calls: 0, others: 4 },
  { score: 3, calls: 1, others: 2 },
  { score: 4, calls: 0, others: 3 },
  { score: 5, calls: 1, others: 1 },
  { score: 6, calls: 0, others: 1 },
  { score: 7, calls: 0, others: 1 },
  { score: 8, calls: 1, others: 0 },
  { score: 9, calls: 1, others: 0 },
  { score: 10, calls: 0, others: 0 },
]

export function evaluateThreshold(
  groups: readonly ScoreGroup[],
  threshold: number,
  falseAlarmCost: number,
  missCost: number,
) {
  let hits = 0
  let falseAlarms = 0
  let misses = 0
  let correctSkips = 0
  for (const { score, calls, others } of groups) {
    if (score >= threshold) {
      hits += calls
      falseAlarms += others
    } else {
      misses += calls
      correctSkips += others
    }
  }
  const flagged = hits + falseAlarms
  const actual = hits + misses
  return {
    hits,
    falseAlarms,
    misses,
    correctSkips,
    flagged,
    actual,
    precision: flagged ? hits / flagged : null,
    recall: actual ? hits / actual : null,
    cost: falseAlarms * falseAlarmCost + misses * missCost,
  }
}
