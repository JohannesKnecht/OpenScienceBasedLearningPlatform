/**
 * Compare ways to repeat with simulated learners. The way `round` runs the rules of the app itself. The memory of the
 * learners follows one of three laws, because a law can favour a way: `doubling` fits the rounds and `measured` the usual
 * scheduler. See docs/studies/daily-round.
 */
import { parseArgs } from 'node:util'
import { createEmptyCard, fsrs, generatorParameters, Rating } from 'ts-fsrs'
import { answered, hasRoom, learned, morning, pick, rules } from '../src/lib/memory.ts'

/** Seconds. A miss takes longer because the learner reads the way to the answer. */
const cost = {
  lesson: 240,
  problem: { right: 45, wrong: 75 },
  card: { right: 12, wrong: 25 },
  /** An earlier idea that the new lesson needs and that is gone. */
  gap: 60,
}
/** The lessons of a topic. */
const TOPIC = 10

function numbers(seed) {
  let state = seed
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const normal = () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next())
  return { next, normal }
}

const w = generatorParameters().w
const bend = 0.9 ** (-1 / w[20]) - 1
/** The usual formula for the growth after a right answer. Its numbers come from many real reviews. */
const growth = (m, chance) =>
  Math.exp(w[8]) * (11 - m.hard) * m.days ** -w[9] * (Math.exp((1 - chance) * w[10]) - 1)
/** Three laws of memory. After `days` the chance to know an idea is 90 %. `talent` says how much a right answer helps. */
export const laws = {
  measured: {
    chance: (m, at) => (1 + (bend * Math.max(0, at - m.last)) / m.days) ** -w[20],
    grow: (m, chance) => growth(m, chance),
    left: (m, chance) =>
      w[11] * m.hard ** -w[12] * ((m.days + 1) ** w[13] - 1) * Math.exp((1 - chance) * w[14]),
  },
  // Here an idea that nobody asks about is soon gone for good.
  steep: {
    chance: (m, at) => 0.9 ** (Math.max(0, at - m.last) / m.days),
    grow: (m, chance) => growth(m, Math.max(0.3, chance)),
    left: (m) => m.days / 4,
  },
  // Here a right answer only doubles the time, however long the learner waited.
  doubling: {
    chance: (m, at) => 0.9 ** (Math.max(0, at - m.last) / m.days),
    grow: (m, chance) => Number(chance < 0.975),
    left: (m) => m.days / 2,
  },
}
/** A question about one part of an idea trains the idea only by the `share` of this part. */
export function train(law, m, at, right, share = 1) {
  const chance = law.chance(m, at)
  if (right) {
    m.days *= 1 + share * m.talent * law.grow(m, chance)
    m.last += (at - m.last) * share
  } else {
    m.days = Math.max(0.5, Math.min(m.days, law.left(m, chance)))
    m.hard = Math.min(8, m.hard + 0.7)
    m.last = at
  }
}

const HALF = 43_200_000
/** The rounds of the app. Another way can replace its dates. An item belongs to an idea and holds what the app knows. */
function rounds({ learn = learned, answer = answered } = {}) {
  let tries = ''
  let dry = 0
  return {
    learn: (idea, now) => [{ idea, memory: learn(undefined, now) }],
    plan(items, now) {
      // A lesson that has to come again asks nothing before. After some rounds something new goes first.
      const again = dry < rules.patience && items.find((item) => item.memory.again)
      const due = items
        .filter((item) => item.memory.due <= now && !item.memory.again)
        .map((item) => ({ ...item.memory, item }))
      const lesson = !!again || hasRoom(due.length, dry, tries)
      dry = lesson && !again ? 0 : dry + 1
      return { list: pick(due, lesson, now).map(({ item }) => item), lesson, again }
    },
    isCard: (item) => item.memory.asked % 2 === 1,
    answer(item, right, now) {
      tries = (tries + Number(right)).slice(-100)
      item.memory = answer(item.memory, right, now)
    },
    repeat(item, now) {
      item.memory = learn(item.memory, now)
    },
  }
}
/** What happens after a miss, the same for all rounds. */
const missed = (memory, misses, now) =>
  misses > 2
    ? { ...memory, due: morning(now, rules.rest) }
    : { ...memory, due: morning(now, 1), misses, ...(misses > 1 && { again: true }) }

/** The usual scheduler. It asks as soon as the chance to know something falls to `keep`. */
function scheduler(keep) {
  const plan = fsrs({ enable_fuzz: false, enable_short_term: false, request_retention: keep })
  return (card, right, now) =>
    plan.next(
      card ?? createEmptyCard(new Date(now)),
      new Date(now),
      right ? Rating.Good : Rating.Again,
    ).card
}
const ways = {
  round: () => rounds(),
  // The same rounds, but the usual scheduler chooses the days. It wants 94 % right answers.
  scheduler() {
    const rate = scheduler(0.94)
    const dated = (card, now, asked) => {
      const gap = Math.max(1, Math.round((+card.due - now) / (2 * HALF)))
      return { card, gap, due: morning(now, gap), last: now, asked }
    }
    return rounds({
      learn: (memory, now) => dated(rate(undefined, true, now), now, memory?.asked ?? 0),
      answer({ card, asked, misses = 0 }, right, now) {
        const next = dated(rate(card, right, now), now, asked + 1)
        return right ? next : missed(next, misses + 1, now)
      },
    })
  },
  // The first plan for the rounds: fixed days, three questions and always a lesson.
  fixed() {
    const waits = [1, 4, 14, 45, 150, 450, 900]
    const dated = (stage, now, asked) => ({
      stage,
      gap: waits[stage],
      due: morning(now, waits[stage]),
      last: now,
      asked,
    })
    const way = rounds({
      learn: (memory, now) => dated(0, now, memory?.asked ?? 0),
      answer({ stage, last, asked, misses = 0 }, right, now) {
        if (!right)
          return missed(dated(Math.max(0, Math.min(stage - 1, 2)), now, asked + 1), misses + 1, now)
        const passed = (now - last) / (2 * HALF)
        const later = waits.findIndex((days, n) => n > stage && days > passed)
        return dated(later < 0 ? waits.length - 1 : later, now, asked + 1)
      },
    })
    way.plan = (items, now) => {
      const again = items.find((item) => item.memory.again)
      const due = items.filter((item) => item.memory.due <= now && item !== again)
      due.sort((a, b) => a.memory.due - b.memory.due)
      const old = due.filter((item) => item.memory.stage > 2).slice(0, 1)
      const young = due.filter((item) => item.memory.stage < 3).slice(0, 3 - old.length)
      return { list: [...old, ...young], lesson: true, again }
    }
    return way
  },
  // The app before: each of three cards and the problem has its own date, and all of them come before a lesson.
  dates() {
    const rate = scheduler(0.9)
    const dated = (card) => ({ card, due: +card.due - HALF })
    return {
      learn: (idea, now) =>
        [true, true, true, false].map((isCard) => {
          return { idea, isCard, memory: dated(rate(undefined, true, now)) }
        }),
      plan(items, now) {
        const list = items.filter((item) => item.memory.due <= now)
        list.sort((a, b) => a.memory.due - b.memory.due)
        return { list, lesson: true, all: true }
      },
      isCard: (item) => item.isCard,
      answer(item, right, now) {
        item.memory = dated(rate(item.memory.card, right, now))
      },
    }
  },
  none: () => ({ learn: () => [], plan: () => ({ list: [], lesson: true }) }),
}
export const names = Object.keys(ways)

/** Let one learner use the app every day for the same number of minutes. */
export function live(name, options = {}, seed = 1) {
  const { days = 365, minutes = 15, talent = 1, memory = 'measured' } = options
  // `share` belongs to a card. `links` says whether lessons build on earlier ones. A break ends 90 days before the end.
  const { share = 1 / 3, links = true, away = 0 } = options
  const { next, normal } = numbers(seed)
  const law = laws[memory]
  const way = ways[name]()
  const ideas = []
  const items = []
  const sum = { asked: 0, right: 0, rounds: 0, dry: 0, days: 0, newDays: 0 }
  const longest = { dry: 0, seconds: 0 }
  let purse = 0
  let dry = 0

  function question(item, day, now) {
    const card = way.isCard(item)
    const right = next() < law.chance(item.idea, day)
    sum.asked++
    sum.right += Number(right)
    train(law, item.idea, day, right, card ? share : 1)
    way.answer(item, right, now)
    purse -= cost[card ? 'card' : 'problem'][right ? 'right' : 'wrong']
    // A missed question comes back in the same round.
    if (!right) purse -= cost.card.right
  }
  /** A lesson needs the one before it, another one of its topic and one of an earlier topic. */
  function needs() {
    const n = ideas.length
    const place = n % TOPIC
    const before = n - place - 1 - Math.floor(-Math.log(next() + 1e-9) * 5 * TOPIC)
    return new Set([
      ...(links && place ? [ideas[n - 1]] : []),
      ...(links && place > 1 ? [ideas[n - 1 - Math.floor(next() * place)]] : []),
      ...(links && n >= TOPIC ? [ideas[Math.max(0, before)]] : []),
    ])
  }
  function lesson(day, now) {
    const uses = [...needs()]
    const gone = uses.filter((idea) => {
      const right = next() < law.chance(idea, day)
      if (!right || day > idea.last) train(law, idea, day, right, 0.5)
      return !right
    }).length
    // On shaky ground a new idea does not hold for long.
    const start = w[2] * talent * Math.exp(0.5 * normal()) * 0.6 ** gone
    const idea = { days: start, hard: 5, last: day, talent, uses }
    ideas.push(idea)
    items.push(...way.learn(idea, now))
    purse -= cost.lesson + gone * cost.gap
  }
  for (let day = 0; day < days; day++) {
    if (away && day >= days - 90 - away && day < days - 90) continue
    const now = new Date(2026, 0, 1 + day, 18).getTime()
    const before = ideas.length
    // A learner who took longer today stops earlier tomorrow.
    purse = Math.min(purse, 0) + minutes * 60
    while (purse > 0) {
      const plan = way.plan(items, now)
      const start = purse
      for (const item of plan.list) if (purse > 0) question(item, day, now)
      // Without rounds the learner stops anywhere.
      if (plan.all && purse <= 0) break
      if (plan.again) {
        train(law, plan.again.idea, day, true)
        way.repeat(plan.again, now)
        purse -= cost.lesson
      } else if (plan.lesson) lesson(day, now)
      dry = plan.lesson && !plan.again ? 0 : dry + 1
      sum.rounds++
      sum.dry += Number(!plan.lesson)
      longest.dry = Math.max(longest.dry, dry)
      longest.seconds = Math.max(longest.seconds, start - purse)
    }
    sum.days++
    sum.newDays += Number(ideas.length > before)
  }
  /** A task needs its own idea and the ideas below it. */
  const solved = (at) =>
    ideas.reduce(
      (all, idea) =>
        all + idea.uses.reduce((p, use) => p * law.chance(use, at), law.chance(idea, at)),
      0,
    )
  const end = new Date(2026, 0, days, 18).getTime()
  return {
    lessons: ideas.length,
    now: solved(days),
    later: solved(days + 90),
    right: sum.right / Math.max(1, sum.asked),
    waiting: items.filter((item) => item.memory.due <= end).length,
    dry: sum.dry / sum.rounds,
    longestDry: longest.dry,
    minutes: longest.seconds / 60,
    newDays: sum.newDays / sum.days,
  }
}

const mean = (list) => list.reduce((all, value) => all + value, 0) / list.length
/** The mean of some learners for each way. */
export function compare(options = {}, learners = 2, chosen = names) {
  return chosen.map((name) => {
    const rows = Array.from({ length: learners }, (_, n) => live(name, options, 77 + n * 991))
    const keys = Object.keys(rows[0])
    return {
      name,
      ...Object.fromEntries(keys.map((key) => [key, mean(rows.map((row) => row[key]))])),
    }
  })
}

const each = (key, values, list) =>
  list.flatMap((row) => values.map((value) => ({ ...row, [key]: value })))
const usual = [{ memory: 'measured' }, { memory: 'steep' }]
/**
 * `main` chose the rules. `held` was not used for that. `break` has 60 days without the app in it. In `slow` a right
 * answer helps much less than usual. The law `doubling` is missing there, because such a memory keeps almost nothing
 * under it, whatever the rule.
 */
export const settings = {
  main: [
    ...each('days', [365, 730], each('minutes', [7, 20], each('talent', [1, 0.5], usual))),
    ...each('minutes', [7, 20], each('talent', [1, 0.7], [{ memory: 'doubling', days: 730 }])),
  ],
  held: each(
    'minutes',
    [5, 12],
    each(
      'talent',
      [0.7, 1.4],
      each(
        'memory',
        Object.keys(laws),
        [{ share: 1 }, { share: 0.17 }, { links: false }].map((row) => ({ ...row, days: 500 })),
      ),
    ),
  ),
  break: each('minutes', [7, 15], each('talent', [1, 0.6], usual)).map((row) => ({
    ...row,
    days: 425,
    away: 60,
  })),
  slow: each('minutes', [7, 15], each('talent', [0.25, 0.4], usual)),
}
/** How close each way comes to the best one: on average and in its worst setting. */
export function score(list, learners = 2) {
  const tables = list.map((options) => compare(options, learners))
  return names.map((name, n) => {
    const parts = (key) =>
      tables.map((rows) => rows[n][key] / Math.max(...rows.map((row) => row[key])))
    const plain = (key) => tables.map((rows) => rows[n][key])
    return {
      name,
      now: mean(parts('now')),
      later: mean(parts('later')),
      worst: Math.min(...parts('later')),
      lessons: mean(parts('lessons')),
      right: mean(plain('right')),
      waiting: mean(plain('waiting')),
      dry: mean(plain('dry')),
      longestDry: Math.max(...plain('longestDry')),
      minutes: mean(plain('minutes')),
    }
  })
}

/** What other numbers change for the rounds of the app, 90 days later: on average and in the worst setting. */
export function change(list, numbers, learners = 2) {
  const before = { ...rules }
  const run = () => list.map((options) => compare(options, learners, ['round'])[0].later)
  const usual = run()
  try {
    Object.assign(rules, numbers)
    const parts = run().map((later, n) => later / usual[n] - 1)
    return { mean: mean(parts), worst: Math.min(...parts) }
  } finally {
    Object.assign(rules, before)
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      // Other numbers for the rules of the app, for example growth=0.7,before=8. Each --with is a row of its own.
      with: { type: 'string', multiple: true, default: [] },
      set: { type: 'string', multiple: true, default: ['main'] },
      // Only the settings with this law of memory.
      law: { type: 'string' },
      learners: { type: 'string', default: '6' },
    },
  })
  const learners = Number(values.learners)
  const sets = values.set.map((name) =>
    settings[name].filter((row) => !values.law || row.memory === values.law),
  )
  const share = (value) => (100 * value).toFixed(0) + ' %'
  console.log('Simulated learners. The numbers show no effect on a person.')
  if (values.with.length) {
    const signed = (value) => (value > 0 ? '+' : '') + share(value)
    console.log('Tasks that they solve 90 days later, compared with the rules of the app.')
    console.log('| Change |' + values.set.map((name) => ` ${name} | worst |`).join(''))
    console.log('| --- |' + sets.map(() => ' ---: | ---: |').join(''))
    for (const text of values.with) {
      const numbers = Object.fromEntries(
        text.split(',').map((part) => [part.split('=')[0], Number(part.split('=')[1])]),
      )
      const unknown = Object.keys(numbers).find((key) => !(key in rules))
      if (unknown)
        throw new Error('Unknown rule ' + unknown + '. Use ' + Object.keys(rules).join(', '))
      const cells = sets.map((list) => {
        const { mean, worst } = change(list, numbers, learners)
        return ` ${signed(mean)} | ${signed(worst)} |`
      })
      console.log('| ' + text + ' |' + cells.join(''))
    }
  } else
    for (const [n, list] of sets.entries()) {
      console.log('\n' + values.set[n] + ': ' + list.length + ' settings')
      console.log(
        '| Way | Now | 90 days later | Worst case | Lessons | Right | Waiting | Rounds without a lesson | Longest without anything new | Longest round |',
      )
      console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
      for (const row of score(list, learners))
        console.log(
          `| ${row.name} | ${[row.now, row.later, row.worst, row.lessons, row.right].map(share).join(' | ')} | ` +
            `${row.waiting.toFixed(0)} | ${share(row.dry)} | ${row.longestDry.toFixed(0)} | ${row.minutes.toFixed(0)} min |`,
        )
    }
}
