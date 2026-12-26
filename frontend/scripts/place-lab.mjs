/**
 * Compare ways to find the place of a learner who knows a part of a subject. The learners are simulated. The way `search`
 * runs the code of the app. See docs/studies/find-the-place.
 */
import { parseArgs } from 'node:util'
import { rules, search } from '../src/lib/placement.ts'

function numbers() {
  let state = 7
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}
const steep = (topic, border, width) => 1 / (1 + Math.exp((topic - border) / width))
/** Which topics somebody knows. Each learner gets a list with one entry for each topic. */
export const learners = {
  /** Knows the first topics well, the last ones not at all, and in between it varies. */
  rusty(topics, random) {
    const border = random() * topics
    return (topic) => random() < steep(topic, border, topics / 12)
  },
  holes(topics, random) {
    const border = Math.floor(random() * (topics + 1))
    return (topic) => topic < border && random() > 0.1
  },
  sharp(topics, random) {
    const border = Math.floor(random() * (topics + 1))
    return (topic) => topic < border
  },
  /** Knows at most the first topics. */
  little(topics, random) {
    const border = random() * topics * 0.12
    return (topic) => random() < steep(topic, border, topics / 40)
  },
  beginner: () => () => false,
  expert: () => () => true,
}

/** Each way asks about topics and returns how many of them count as known. */
export const ways = {
  search(topics, ask, luck) {
    const tries = []
    for (;;) {
      const next = search(topics, tries)
      if ('place' in next) return next.place
      tries.push({ topic: next.ask, right: ask(next.ask), luck })
    }
  },
  /** Always the middle of what is left. Each answer counts as certain. */
  halving(topics, ask) {
    let [low, asked] = ask(1) ? [2, 1] : ask(0) ? [1, 2] : [0, rules.most]
    for (let high = topics; low < high && asked < rules.most; asked++) {
      const middle = (low + high) >> 1
      if (ask(middle)) low = middle + 1
      else high = middle
    }
    return low
  },
  /** One topic after the other until the first miss. */
  climbing(topics, ask) {
    let place = 0
    while (place < topics && ask(place)) place++
    return place
  },
}

/**
 * After the start the app asks about one skipped topic each day: first those that the learner has missed in the search, then
 * the one closest to the place. A miss opens the topic again. A topic solved in the search has a later date, so a gap there
 * stays hidden here.
 */
function later(known, place, tries) {
  const of = (right) => new Set(tries.filter((one) => one.right === right).map((one) => one.topic))
  const [solved, missed] = [of(true), of(false)]
  const skipped = Array.from({ length: place }, (_, topic) => topic)
  const days = skipped
    .filter((topic) => !solved.has(topic))
    .sort((a, b) => missed.has(b) - missed.has(a) || b - a)
  return { days, hidden: skipped.filter((topic) => solved.has(topic) && !known[topic]).length }
}

export const measures = {
  problems: 'Problems',
  right: 'Right',
  series: 'Three misses in a row',
  gaps: 'Gaps',
  again: 'Known topics once more',
  month: 'Gaps after 30 days',
  needless: 'Opened without need',
}
export function run(way, learner, { topics = 40, slip = 0.12, luck = 0.07, runs = 2000 } = {}) {
  const random = numbers()
  const sum = Object.fromEntries(Object.keys(measures).map((name) => [name, 0]))
  for (let n = 0; n < runs; n++) {
    const knows = learners[learner](topics, random)
    const known = Array.from({ length: topics }, (_, topic) => knows(topic))
    const answers = (topic) => random() < (known[topic] ? 1 - slip : luck)
    const tries = []
    const place = ways[way](
      topics,
      (topic) => {
        const right = answers(topic)
        tries.push({ topic, right })
        return right
      },
      luck,
    )
    const rights = tries.filter((one) => one.right).length
    sum.problems += tries.length
    sum.right += rights
    sum.series += /000/.test(tries.map((one) => Number(one.right)).join(''))
    sum.gaps += known.slice(0, place).filter((one) => !one).length
    sum.again += known.slice(place).filter(Boolean).length
    const { days, hidden } = later(known, place, tries)
    let open = hidden + days.filter((topic) => !known[topic]).length
    for (const topic of days.slice(0, 30)) {
      if (answers(topic)) continue
      if (known[topic]) sum.needless++
      else open--
    }
    sum.month += open
  }
  return {
    ...Object.fromEntries(Object.entries(sum).map(([name, all]) => [name, all / runs])),
    right: sum.right / sum.problems,
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      topics: { type: 'string', default: '40' },
      /** So often somebody misses a problem about a topic that they know. */
      slip: { type: 'string', default: '0.12' },
      /** The chance of a right answer without knowing it. */
      luck: { type: 'string', default: '0.07' },
      runs: { type: 'string', default: '2000' },
      way: { type: 'string', multiple: true, default: Object.keys(ways) },
      /** Change a number of the app, for example `--with border=0.1`. */
      with: { type: 'string', multiple: true, default: [] },
    },
  })
  for (const change of values.with) {
    const [name, value] = change.split('=')
    if (!(name in rules))
      throw new Error('Unknown rule ' + name + '. Use ' + Object.keys(rules).join(', '))
    rules[name] = Number(value)
  }
  const settings = Object.fromEntries(
    ['topics', 'slip', 'luck', 'runs'].map((name) => [name, Number(values[name])]),
  )
  const share = (value) => (100 * value).toFixed(0) + ' %'
  console.log('Simulated learners. The numbers show no effect on a person.\n')
  console.log('| Learner | Way | ' + Object.values(measures).join(' | ') + ' |')
  console.log('| --- | --- |' + ' ---: |'.repeat(Object.keys(measures).length))
  for (const learner of Object.keys(learners))
    for (const way of values.way) {
      const row = Object.entries(run(way, learner, settings)).map(([name, value]) =>
        ['right', 'series'].includes(name) ? share(value) : value.toFixed(1),
      )
      console.log(`| ${learner} | ${way} | ${row.join(' | ')} |`)
    }
}
