/**
 * Somebody who knows a part of a subject wants to start where the new things begin. The app asks a problem of one topic, then
 * of another one. For each place in the list it keeps a weight: how well do the answers fit a learner who knows the topics
 * up to there? A simulation chose this way and its numbers, see docs/studies/find-the-place.
 */
export interface Try {
  /** The topic has this number in the list. The first one is 0. */
  topic: number
  right: boolean
  /** The chance of a right answer without knowing it. */
  luck: number
}

/** The numbers of the search. The simulation changes them to compare other choices. */
export const rules = {
  /** Nobody solves more problems than this. */
  most: 8,
  /** So many misses in a row end the search. One more would tell little and discourage. */
  misses: 2,
  /** The border between known and new is not sharp. It is so wide, as a share of the list. */
  border: 0.05,
  /** So often a learner misses a problem about a topic that they know. */
  slip: 0.12,
  /** So often a learner who asks for the search knows none of the topics. */
  beginner: 0.15,
  /** The learner should solve the next problem with this chance. Harder ones tell a little more but discourage. */
  chance: 0.6,
  /** The search ends as soon as so much of the weight lies on two places next to each other. */
  sure: 0.8,
  /** Of all places that fit, a low one wins. To learn a topic twice costs less than a gap. */
  low: 0.33,
}

/** The topic of the next problem, or the place of the learner: so many topics of the list count as known. */
export function search(topics: number, tries: readonly Try[]): { ask: number } | { place: number } {
  // The first problems are easy. A beginner is done after two of them.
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
  /** The first place that has this share of the weight up to it. */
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
