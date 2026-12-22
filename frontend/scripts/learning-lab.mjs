/**
 * Policy experiment. The scheduler is the app's. Learners are deliberately
 * synthetic. No backup, API, training set or private material enters the lab.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { scheduleRetrieval } from '../src/lib/flashcardEngine.ts'

const DAY = 86_400_000
const START = Date.UTC(2026, 0, 1, 12)
export const policies = [
  { id: 'one', goal: 1, spacing: 'fsrs' },
  { id: 'two', goal: 2, spacing: 'fsrs' },
  { id: 'four', goal: 4, spacing: 'fsrs' },
  { id: 'fixed', goal: 2, spacing: 'fixed' },
  { id: 'no-review', goal: 2, spacing: 'none' },
]

// Do not let the scheduling algorithm predict its own exam score. Simulated
// memory operates independently, including a different forgetting law on test.
export const profiles = [
  { name: 'early', halfLife: 1.8, aptitude: 0.62, curve: 'exponential' },
  { name: 'typical', halfLife: 4.5, aptitude: 0.77, curve: 'exponential' },
  { name: 'slow-decay', halfLife: 7, aptitude: 0.8, curve: 'power' },
]
export const holdouts = [
  { name: 'fragile', halfLife: 1.1, aptitude: 0.51, curve: 'power' },
  { name: 'intermediate', halfLife: 3.2, aptitude: 0.72, curve: 'power' },
  { name: 'fluent', halfLife: 9, aptitude: 0.93, curve: 'exponential' },
]

function ensure(ok, message) {
  if (!ok) throw new Error(message)
}

// Common random numbers: a learner's draw at a given opportunity stays
// identical across policies even if an earlier lesson used more time.
function draw(...parts) {
  let n = 2166136261
  for (const c of parts.join('/')) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function blueprint(doc, course) {
  const units = doc.degreeModules.find((m) => m.id === course)?.units
  if (units?.length)
    return units.map((u) => ({
      id: course + ':' + u.id,
      cards: u.cards.length,
      seconds:
        65 +
        Math.ceil(
          [u.lesson, u.tutorial?.primer, u.tutorial?.insight].filter(Boolean).join(' ').split(/\s+/)
            .length / 2,
        ) +
        32 * (u.tutorial?.steps.length ?? 0),
      required: 1,
      review: !!u.review,
    }))

  const modules = new Set(doc.modules.filter((m) => m.courseId === course).map((m) => m.id))
  const rows = doc.lessons.filter((l) => modules.has(l.moduleId))
  ensure(rows.length, 'Unknown or empty course ' + course)
  const parents = new Map(rows.flatMap((l) => l.skillIds.map((id) => [id, l.id])))
  const done = new Set()
  const plan = []
  const counts = new Map()
  // Only dependencies within the requested course are simulated. Upstream
  // courses are an explicit entry assumption in this experiment.
  while (done.size < rows.length) {
    const row = rows.find(
      (l) =>
        !done.has(l.id) &&
        l.prerequisiteSkillIds.every((p) => !parents.has(p) || done.has(parents.get(p))),
    )
    ensure(row, 'Cycle in local prerequisites')
    const bank = doc.assessments.find((b) => b.id === row.assessmentId)
    done.add(row.id)
    const words = row.sections
      .flatMap((s) => s.body)
      .join(' ')
      .split(/\s+/).length
    const lesson = {
      id: row.id,
      cards: row.definitions.length,
      required: bank.passRule.minCorrect,
      seconds:
        65 + Math.ceil(words / 2) + row.workedExamples.reduce((n, e) => n + 32 * e.steps.length, 0),
      review: doc.assessments.some(
        (b) => b.type === 'review' && b.items.some((x) => row.skillIds.includes(x.skillId)),
      ),
    }
    plan.push(lesson)
    for (const skill of row.skillIds) counts.set(skill, lesson)
  }
  const facts = new Map(doc.flashcards.map((c) => [c.id, c]))
  for (const card of doc.flashcards) {
    const pending = [...card.prerequisites]
    const seen = new Set()
    let owner = !pending.length && course === doc.courses[0].id ? plan[0] : null
    while (pending.length) {
      const key = pending.pop()
      if (seen.has(key)) continue
      seen.add(key)
      if (counts.has(key)) {
        const match = counts.get(key)
        if (!owner || plan.indexOf(match) > plan.indexOf(owner)) owner = match
      } else if (facts.has(key)) pending.push(...facts.get(key).prerequisites)
    }
    if (owner) owner.cards++
  }
  return plan
}

export function recall(memory, at, curve) {
  if (!memory) return 0
  const gap = Math.max(0, (at - memory.at) / DAY) / memory.halfLife
  return curve === 'power' ? 1 / (1 + gap) : 2 ** -gap
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const round = (v) => Math.round(v * 1000) / 1000
const average = (a, key) => round(mean(a.map((x) => x[key])))

export function simulate(plan, policy, person, trial, options = {}) {
  const { days = 21, minutes = 20 } = options
  const allowance = minutes * 60
  ensure(
    Number.isInteger(days) &&
      days > 0 &&
      days <= 365 &&
      Number.isInteger(minutes) &&
      minutes > 0 &&
      minutes <= 240,
    'Use 1–365 days and 1–240 minutes',
  )
  ensure(plan.length && new Set(plan.map((l) => l.id)).size === plan.length, 'Use distinct lessons')
  const store = new Map()
  const key = person.name + ':' + trial
  let used = 0,
    completed = 0,
    attempts = 0,
    independent = 0,
    first = 0,
    started = 0
  let reviews = 0,
    reviewMisses = 0,
    overloaded = 0
  let active = null
  let maxSpent = 0

  function train(id, at, correct, kind) {
    const p = store.get(id)
    const retrievability = recall(p, at, person.curve)
    // An immediate repeat gives little delayed evidence. Errors get feedback.
    const gain = correct ? 1.04 + 1.7 * (1 - retrievability) : 0.65
    const halfLife = p
      ? Math.max(person.halfLife * 0.6, p.halfLife * gain)
      : person.halfLife * (correct ? 1 : 0.7)
    let schedule
    if (policy.spacing === 'fsrs') {
      schedule = scheduleRetrieval(
        p ? { item: p.schedule } : {},
        'item',
        correct ? 'good' : 'again',
        at,
      ).item
    } else {
      ensure(['none', 'fixed'].includes(policy.spacing), 'Unknown schedule')
      schedule = { dueAt: policy.spacing === 'none' ? Infinity : at + DAY * (correct ? 3 : 1) }
    }
    store.set(id, { id, kind, halfLife, at, schedule, tries: (p?.tries ?? 0) + 1 })
  }
  const facts = (lesson, at) =>
    mean(
      Array.from({ length: lesson.cards }, (_, i) =>
        recall(store.get(lesson.id + '/c' + i), at, person.curve),
      ),
    )
  for (let day = 0; day < days; day++) {
    let daily = 0,
      spent = 0
    const at = () => START + day * DAY + spent * 1000
    // Older due work first, independent of the day's new lesson count.
    while (spent < allowance) {
      let next
      for (const entry of store.values()) {
        if (entry.schedule.dueAt <= at() && (!next || entry.schedule.dueAt < next.schedule.dueAt))
          next = entry
      }
      if (next) {
        const cost = next.kind === 'fact' ? 18 : 75
        if (spent + cost > allowance) break
        const ok = draw(key, next.id, 'recall', next.tries) < recall(next, at(), person.curve)
        reviews++
        if (!ok) reviewMisses++
        train(next.id, at(), ok, next.kind)
        spent += cost
        continue
      }
      if (daily >= policy.goal || completed === plan.length) break
      const lesson = plan[completed]
      if (!active)
        active = { cards: 0, reading: lesson.seconds, tries: 0, streak: 0, missed: false }
      if (active.cards < lesson.cards) {
        if (spent + 30 > allowance) break
        const id = lesson.id + '/c' + active.cards++
        train(id, at(), draw(key, id, 'new') < person.aptitude, 'fact')
        spent += 30
        continue
      }
      if (active.reading) {
        const chunk = Math.min(allowance - spent, active.reading)
        spent += chunk
        active.reading -= chunk
        continue
      }
      if (spent + 75 > allowance) break
      const ready = !lesson.cards ? 1 : facts(lesson, at())
      const chance = Math.min(
        0.99,
        person.aptitude * (0.45 + 0.55 * ready) + (active.missed ? 0.17 : 0),
      )
      const ok = draw(key, lesson.id, 'practice', active.tries) < chance
      if (active.tries === 0) {
        started++
        if (ok) first++
      }
      attempts++
      active.tries++
      if (!ok) active.missed = true
      active.streak = ok ? active.streak + 1 : 0
      spent += 75
      if (active.streak === lesson.required) {
        if (!active.missed) independent++
        train(lesson.id, at(), !active.missed, 'problem')
        active = null
        completed++
        daily++
      }
    }
    if ([...store.values()].some((p) => p.schedule.dueAt <= at())) overloaded++
    used += spent
    maxSpent = Math.max(maxSpent, spent)
  }

  // Withheld probes never update memory. Unseen lessons count as zero. A
  // repeated problem can support recall but cannot earn novel-transfer credit.
  function eligible(gap) {
    const at = START + (days - 1 + gap) * DAY + allowance * 1000
    return plan.slice(0, completed).filter((l) => {
      if (!l.review) return false
      const p = recall(store.get(l.id), at, person.curve) * (l.cards ? 0.5 + 0.5 * facts(l, at) : 1)
      return draw(key, l.id, 'held-out') < p
    }).length
  }
  return {
    started,
    completed,
    first,
    independent,
    attempts,
    reviews,
    reviewMisses,
    overloaded,
    pending: started - completed,
    day7: eligible(7),
    day28: eligible(28),
    seconds: used,
    maxSpent,
  }
}

function experiments(plan, list, options) {
  const rows = []
  for (const profile of list)
    for (let i = 0; i < options.trials; i++)
      for (const policy of policies)
        rows.push({
          policy: policy.id,
          person: profile.name + '-' + i,
          ...simulate(plan, policy, profile, i, options),
        })
  return rows
}

function aggregate(rows, id) {
  const own = rows.filter((r) => r.policy === id)
  const metrics = [
    'started',
    'first',
    'completed',
    'independent',
    'pending',
    'day7',
    'day28',
    'attempts',
    'reviews',
    'reviewMisses',
    'overloaded',
    'seconds',
  ]
  return { id, ...Object.fromEntries(metrics.map((m) => [m, average(own, m)])) }
}

export function compare(plan, args = {}) {
  const options = { days: 21, minutes: 20, trials: 10, ...args }
  ensure(
    Number.isInteger(options.trials) && options.trials > 0 && options.trials <= 100,
    'Use 1–100 trials',
  )
  const fit = experiments(plan, profiles, options)
  const candidates = policies.map(({ id }) => aggregate(fit, id))
  // Delayed performance with a fixed budget. Count unaided completion only as
  // a tie breaker. Never use withheld learners to select another winner.
  const selected = [...candidates].sort(
    (a, b) =>
      b.day28 - a.day28 ||
      b.day7 - a.day7 ||
      b.independent - a.independent ||
      a.seconds - b.seconds,
  )[0]
  const test = experiments(plan, holdouts, options)
  const paired = test
    .filter((r) => r.policy === selected.id)
    .map((r) => {
      const base = test.find((v) => v.policy === 'one' && v.person === r.person)
      return r.day28 - base.day28
    })
  return {
    interpretation:
      'Synthetic policy comparison only. No human outcome, optimal dose or causal effect is established.',
    options,
    lessons: plan.length,
    distinctReviewAvailable: plan.filter((l) => l.review).length,
    training: candidates,
    selected: selected.id,
    holdout: policies.map(({ id }) => aggregate(test, id)),
    paired28vsOne: {
      mean: round(mean(paired)),
      wins: paired.filter((v) => v > 0).length,
      ties: paired.filter((v) => v === 0).length,
      losses: paired.filter((v) => v < 0).length,
    },
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      course: { type: 'string', default: 'linear-algebra' },
      days: { type: 'string', default: '21' },
      minutes: { type: 'string', default: '20' },
      trials: { type: 'string', default: '10' },
    },
  })
  const doc = JSON.parse(
    readFileSync(new URL('../src/content/curriculum.json', import.meta.url), 'utf8'),
  )
  const plan = blueprint(doc, values.course)
  console.log(
    JSON.stringify(
      {
        course: values.course,
        ...compare(plan, {
          days: Number(values.days),
          minutes: Number(values.minutes),
          trials: Number(values.trials),
        }),
      },
      null,
      2,
    ),
  )
}
