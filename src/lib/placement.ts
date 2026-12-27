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
