import type { RouteLocation } from 'vue-router'
import type { Assessment, CourseProblem, DegreeModule, Lesson } from '../runtime/model'
import { courseContents } from './courseContents'
import type { Flashcard } from './flashcardEngine'
import {
  baseIdOf,
  courseOf,
  goalsOf,
  isFinished,
  masteredTopics,
  neededFor,
  neededTopics,
  wayTo,
} from './goals'
import { t } from './language'
import {
  bringsProblem,
  cardsNow,
  hasOpenCards,
  hasRoom,
  marked,
  morning,
  pick,
  problemNow,
  rests,
  rules,
  wentWell,
  type Idea,
  type Ideas,
} from './memory'
import { courseStatus } from './programCourse'
import { cardsOf, lessonOf, nextInRow, playRoute, rowKey, solvedRows } from './smallLessons'
import type { Learning, LearningWorkspace } from './workspace'

export interface RoundStep {
  key: string

  kind: 'ask' | 'repeat' | 'check' | 'lesson'

  card?: number

  back?: true

  extra?: true

  right?: boolean
}
export interface Round {
  at: number

  count: number

  steps: RoundStep[]
  dealt?: true
  done: number

  dry?: number

  checked?: true
}

export type After =
  'soon' | 'hard' | 'now' | 'again' | 'rest' | 'tomorrow' | 'open' | 'below' | 'card' | 'later'

export interface Shown {
  key: string
  card?: number
  at: number
  done: number
}

export type Recall =
  | { kind: 'problem'; problem: CourseProblem }
  | { kind: 'card'; card: Flashcard }

  | { kind: 'check'; assessment: Assessment }

function askable(learning: Learning, key: string) {
  const { catalog, findCard } = learning
  const [course, id] = key.split(':') as [string, string]
  const unit = lessonOf(catalog, key)
  const base = unit && 'skillIds' in unit ? unit : undefined
  const later = [
    ...(unit && 'review' in unit && unit.review ? [unit.review] : []),
    ...(unit?.reviews ?? []),
  ]
  const problems: Recall[] = later.map((problem) => ({ kind: 'problem', problem }))
  if (base && !later.length)
    for (const skill of base.skillIds) {
      const bank = catalog.getReviewAssessmentForSkill(skill)
      for (const items of [bank?.items, bank?.application && [bank.application]])
        if (bank && items) problems.push({ kind: 'check', assessment: { ...bank, items } })
    }
  else if (unit && !base && !later.length)
    problems.push({ kind: 'problem', problem: unit as CourseProblem })

  function numbered(prefix: string) {
    const cards: Flashcard[] = []
    for (let card; (card = findCard(prefix + (cards.length + 1)));) cards.push(card)
    return cards
  }
  const cards = base
    ? courseContents(learning, course).find((row) => row.lesson.id === id)?.cards
    : rowKey(key) === key
      ? numbered((course === 'module' ? '' : 'unit:') + key + ':')
      : cardsOf(catalog, key)
  return { problems, cards: (cards ?? []).map((card): Recall => ({ kind: 'card', card })) }
}
export function questionsOf(learning: Learning, key: string): Recall[] {
  const { problems, cards } = askable(learning, key)
  return [...problems, ...cards]
}

export const problemsOf = (learning: Learning, key: string) => askable(learning, key).problems

export function questionOf(learning: Learning, { key, kind, card }: RoundStep): Recall | undefined {
  if (!learning.progress.canReview(key)) return
  const asked = learning.progress.progressState.ideas?.[key]?.asked ?? 0
  const { problems, cards } = askable(learning, key)
  if (card) return cards[card - 1]
  if (kind === 'check' && problems.length) return problems[asked ? 1 : 0] ?? problems[0]
  return problems[problemNow(asked, problems.length, cards.length)] ?? cards[asked % cards.length]
}

export interface Practice {

  id: string
  key: string

  card?: number
  question: Recall
}

export function practiceOf(learning: Learning, key: string): Practice[] {
  const course = courseOf(key)
  const steps = rowKey(key) === key ? (learning.catalog.getRow(key)?.steps ?? []) : []
  function mixed(key: string) {
    const { problems, cards } = askable(learning, key)

    const asked = learning.progress.progressState.ideas?.[key]?.asked ?? 0
    const next = problemNow(asked | Number(!!cards.length), problems.length, cards.length)
    return [
      ...problems.map((question, n) => ({
        row: { id: `${key}#${n}`, key, question },
        place: Math.random() + Number(n === next),
      })),
      ...cards.map((question, n) => ({
        row: { id: `${key}#card ${n}`, key, card: n + 1, question },
        place: Math.random(),
      })),
    ]
  }
  const inOrder = (rows: { row: Practice; place: number }[], isCard = false) =>
    rows
      .filter(({ row }) => (row.question.kind === 'card') === isCard)
      .sort((a, b) => a.place - b.place)
      .map(({ row }) => row)
  const own = mixed(key)
  const small = steps.flatMap((step) => mixed(course + ':' + step.id))
  const problems = [...inOrder(own), ...inOrder(small)]
  return problems.length > 2 ? problems : [...problems, ...inOrder(own, true)]
}

export const textsOf = (key: string) =>
  key.startsWith('module:') ? [courseOf(key)] : [courseOf(key), rowKey(key)]

export function titleOf({ catalog }: Learning, key: string): string {
  const course = catalog.curriculum.degreeModules?.find((row) => 'module:' + row.id === key)
  if (course) return course.caseTitle ?? t('Case study')
  return lessonOf(catalog, key)?.title ?? catalog.getRow(rowKey(key))?.title ?? ''
}

export function lessonPage({ catalog }: Learning, key: string, inRound = false) {
  if (catalog.getRow(rowKey(key))?.size) return playRoute(key, inRound)
  const course = courseOf(key)
  const id = key.split(':')[1]!
  if (!catalog.getCourse(course)) {
    const place = key.startsWith('module:') ? { view: 'challenges' } : { lesson: id }
    return {
      name: 'module',
      params: { id: course },
      query: inRound ? { session: 'active' } : place,
    }
  }
  return inRound
    ? { name: 'lesson', params: { lessonSlug: id } }
    : { name: 'course', params: { courseId: course }, query: { lesson: id } }
}

export function practicePage(key: string) {
  const [course, id] = key.split(':') as [string, string]
  const [row, step] = id.split('/')
  return { name: 'again', params: { course, row, step: step ?? null } }
}

export function learnPage({ catalog, progress }: Learning, key: string) {
  const row = catalog.getRow(rowKey(key))
  if (!row?.size) return undefined
  const solved = solvedRows(progress.progressState.solvedUnits).get(rowKey(key))
  return playRoute(courseOf(key) + ':' + nextInRow(row, solved).id)
}

export function lookAgain(
  learning: LearningWorkspace,
  key: string,
  from: 'round' | 'again' = 'round',
  viaCourse = false,
) {
  const [courseId, lesson] = rowKey(key).split(':')
  const page = learning.content && courseId && learning.catalog.getCourse(courseId)
    ? { name: 'course', params: { courseId }, query: { lesson } }
    : lessonPage(learning, key)
  return { ...page, query: { ...page.query, from, ...(viaCourse ? { via: 'course' } : {}) } }
}

export function wayBack({ query, params }: Pick<RouteLocation, 'query' | 'params'>) {
  if (query.from === 'round') return { to: { name: 'round' }, says: t('Go on with the round') }
  if (query.from !== 'again') return undefined
  const { course, row, step, courseId, id } = params
  const key = row
    ? `${course}:${row}${step ? '/' + step : ''}`
    : query.lesson
      ? `${courseId ?? id}:${query.lesson}`
      : 'module:' + id

  const to =
    query.via === 'course'
      ? { ...practicePage(rowKey(key)), query: { from: 'course' } }
      : practicePage(key)
  return { to, says: t('Go on practising') }
}

function exists({ catalog, progress }: Learning, key: string) {
  const [course, id] = key.split(':')
  if (course === 'module') return !!catalog.curriculum.degreeModules?.some((row) => row.id === id)
  const row = catalog.getRow(rowKey(key))
  // Retain previous attempts in storage while a lesson is absent from the current edition.
  if (!row || ('metadata' in row && !progress.isLessonUnlocked(row.id))) return false
  return rowKey(key) === key || (row.steps ? !!lessonOf(catalog, key) : (row.size ?? 0) > 1)
}

function waits(learning: Learning, key: string) {
  const { catalog, progress } = learning
  const id = baseIdOf(learning, key)
  if (!id) return false
  const { first = [] } = progress.progressState
  const needs = catalog.getLessonStudyOrder([id]).filter((row) => row !== id)
  return needs.some(
    (row) =>
      !progress.isLessonKnown(row) &&
      first.includes(catalog.getLessonModule(row)?.courseId + ':' + row),
  )
}

export function nextLesson(learning: Learning): string | undefined {
  const { catalog, progress } = learning
  const state = progress.progressState
  const rows = solvedRows(state.solvedUnits)
  const goals = goalsOf(learning)
  const firsts = (state.first ?? []).filter(
    (key) => !progress.isUnitSolved(key) && exists(learning, key) &&
      !progress.isPlaced(baseIdOf(learning, key) ?? ''),
  )
  const first = firsts.length && firsts.filter(neededTopics(learning, goals)).pop()
  if (first) {
    const id = baseIdOf(learning, first)
    const open = id && wayTo(learning, [id]).find(progress.isLessonUnlocked)
    const key = open ? catalog.getLessonModule(open)?.courseId + ':' + open : first
    if (exists(learning, key)) return courseOf(key) + ':' + nextInRow(catalog.getRow(key)!, rows.get(key)).id
  }
  const courses = goals?.courses ?? catalog.curriculum.degreeModules ?? []
  const lessons = goals
    ? wayTo(learning, goals.paths.flatMap((path) => path.targets))
    : catalog.allLessons.map((lesson) => lesson.id)
  function inBase(lesson: Lesson) {
    const course = catalog.getLessonModule(lesson.id)?.courseId + ':'
    return course + nextInRow(lesson, rows.get(course + lesson.id)).id
  }
  const readyLesson = (id: string) => !progress.isLessonKnown(id) && progress.isLessonUnlocked(id)
  // Without modules or partial rows, only the first reachable lesson matters.
  if (!courses.length && !rows.size) {
    const allSelected = goals && goals.paths.length > 1 && goals.paths.length === catalog.allCourses.length
    if (allSelected && catalog.primaryCourse && !state.homes?.length && !state.placed?.length &&
        !Object.keys(state.ideas ?? {}).length) {
      // Use the catalogue's starter course for a new plan covering every course.
      const selected = new Set(lessons)
      const start = catalog.getOrderedCourseLessons(catalog.primaryCourse.id)
        .find(lesson => selected.has(lesson.id) && readyLesson(lesson.id))
      if (start) return inBase(start)
    }
    const id = lessons.find(readyLesson)
    return id ? inBase(catalog.getLesson(id)!) : undefined
  }
  const status = new Map(courses.map((course) => [course.id, courseStatus(course, state)]))

  const open = new Set(courses.map((course) => course.id).filter((id) => !status.get(id)!.done))
  for (const { courseId, targets } of goals?.paths ?? [])
    if (!targets.every(progress.isLessonKnown)) open.add(courseId)
  if (!goals) for (const { id } of catalog.allCourses) if (!isFinished(learning, id)) open.add(id)

  function inCourse(course: DegreeModule) {
    const next = status.get(course.id)!.next
    return next ? course.id + ':' + next.id : 'module:' + course.id
  }
  const inBases = lessons
    .filter(readyLesson)
    .map((id) => inBase(catalog.getLesson(id)!))
  const ready = courses
    .filter((course) => open.has(course.id) && course.requires.every((id) => !open.has(id)))
    .sort((a, b) => status.get(a.id)!.latest - status.get(b.id)!.latest)
  const inCourses = ready.map(inCourse)

  const latest = (key: string) => rows.get(rowKey(key))?.latest ?? -1
  const [begun] = [...inBases, ...inCourses]
    .filter((key) => latest(key) >= 0)
    .sort((a, b) => latest(b) - latest(a))
  if (begun) return begun
  if (!goals) {

    const after = ready.find((course) => course.requires.length)
    return after ? inCourse(after) : (inBases[0] ?? inCourses[0])
  }

  return state.lastStudyFormat === 'module'
    ? (inBases[0] ?? inCourses[0])
    : (inCourses[0] ?? inBases[0])
}

export function topicsAhead(learning: Learning, course: string): string[] {
  const { catalog, progress } = learning
  const units = catalog.curriculum.degreeModules?.find((row) => row.id === course)?.units
  const goals = goalsOf(learning)
  const paths = goals ? wayTo(learning, goals.paths.flatMap((path) => path.targets)) : []
  const inPath = paths.filter((id) => catalog.getLessonModule(id)?.courseId === course)
  const whole = (units ?? catalog.getOrderedCourseLessons(course)).map((row) => row.id)
  const isNeeded = neededTopics(learning, goals)
  const needed = inPath.length ? inPath : whole.filter((id) => isNeeded(course + ':' + id))
  const ids = needed.length ? needed : whole
  const { ideas = {}, solvedUnits } = progress.progressState
  const touched = solvedRows(solvedUnits)
  return [...new Set(ids)]
    .map((id) => course + ':' + id)
    .filter((key) => !touched.has(key) && !ideas[key] && !progress.isUnitSolved(key) &&
      !progress.isPlaced(baseIdOf(learning, key) ?? '') && exists(learning, key))
}

export function canFindPlace(learning: Learning, key: string) {
  if (learning.progress.progressState.placed?.includes(courseOf(key))) return false
  const topics = topicsAhead(learning, courseOf(key))
  return topics.length > 3 && topics.includes(rowKey(key))
}

export interface Start {

  key?: string

  detour: string[]

  known: string[]
}

export function startAfter(learning: Learning, topics: readonly string[], place: number): Start {
  const { catalog } = learning
  const keyOf = (id: string) => catalog.getLessonModule(id)?.courseId + ':' + id
  const idsOf = (keys: readonly string[]) => keys.flatMap((row) => baseIdOf(learning, row) ?? [])
  const skipped = topics.slice(0, place)
  const mastered = masteredTopics(learning)
  const known = wayTo(learning, idsOf(skipped), mastered)
  const later = new Set([...mastered, ...known])
  const needs = neededFor(learning, topics[0]!)
  const path = goalsOf(learning)?.paths.find((path) => path.courseId === needs)
  const [open] = path ? wayTo(learning, path.targets, later) : []
  const key = path ? open && keyOf(open) : topics[place]
  const before = wayTo(learning, idsOf(key ? [key] : []), later)
  return {
    key,
    detour: before.map(keyOf).filter((row) => courseOf(row) !== courseOf(key!)),
    known: [...new Set([...known.map(keyOf), ...skipped])],
  }
}

export const playsAgain = (learning: Learning, key: string) =>
  !!learning.catalog.getRow(rowKey(key))?.size &&
  exists(learning, key) &&
  learning.progress.canReview(key) &&
  !learning.progress.progressState.ideas?.[key]?.skipped

function lessonToCome(learning: Learning) {
  const { ideas = {}, round } = learning.progress.progressState
  const next = nextLesson(learning)
  if (next && (round?.dry ?? 0) >= rules.patience) return next
  const again = Object.keys(ideas).find((key) => ideas[key]!.again && playsAgain(learning, key))
  return again ?? next
}

export function learnersCourses(learning: Learning) {
  const { catalog, progress } = learning
  const { ideas, skillProgress } = progress.progressState
  const known = new Set(
    [...catalog.allCourses, ...(catalog.curriculum.degreeModules ?? [])].map((row) => row.id),
  )
  const next = nextLesson(learning)
  const begun = Object.entries(skillProgress).filter(([, skill]) => skill.state === 'learning')

  const paths = progress.selectedPaths.value
  const mastered = paths.length > 1 ? masteredTopics(learning) : undefined
  const ahead = paths.flatMap(
    (path) => wayTo(learning, path.targets, mastered).find(progress.isLessonUnlocked) ?? [],
  )
  return [
    ...new Set([
      ...(next ? [courseOf(next)] : []),
      ...progress.selectedPaths.value.map((path) => path.courseId),
      ...progress.selectedModules.value.map((course) => course.id),
      ...Object.keys(ideas ?? {}).map(courseOf),
      ...[...ahead, ...begun.map(([id]) => catalog.getSkill(id)?.lessonIds[0] ?? '')].map(
        (id) => catalog.getLessonModule(id)?.courseId ?? '',
      ),
    ]),
  ].filter((id) => known.has(id))
}

function checksAhead(learning: Learning): string[] {
  const { catalog, progress } = learning
  const { ideas = {} } = progress.progressState
  const skipped = Object.keys(ideas).filter((key) =>
    ideas[key]!.assumed && exists(learning, key) && progress.canReview(key))
  if (!skipped.length) return skipped
  const open = skipped.filter(neededTopics(learning))
  const next = nextLesson(learning)
  const id = next && baseIdOf(learning, next)
  const order = catalog.getLessonStudyOrder(id ? [id] : [])
  const below = new Set(order.map((row) => catalog.getLessonModule(row)?.courseId + ':' + row))
  const near = (key: string) => (id ? below.has(key) : !!next && courseOf(key) === courseOf(next))
  const rank = (key: string) => (ideas[key]!.asked ? 0 : near(key) ? 1 : 2)
  return open
    .filter((key) => !waits(learning, key))
    .reverse()
    .sort((a, b) => rank(a) - rank(b))
}

const DAY = 86_400_000

export function daysToQuestion(learning: Learning, now: number): number | undefined {
  if (checksAhead(learning).length) return 1
  const { ideas = {} } = learning.progress.progressState
  const first = Object.keys(ideas)
    .filter((key) => !ideas[key]!.assumed && exists(learning, key) && learning.progress.canReview(key))
    .flatMap((key) => [ideas[key]!.due, ...Object.values(ideas[key]!.open ?? {})])
    .reduce((least, at) => Math.min(least, at), Infinity)
  if (first === Infinity) return undefined
  return Math.max(1, Math.round((morning(first) - morning(now)) / DAY))
}

const isOfToday = (round: Round, now: number) => round.at >= morning(now) && round.at <= now + DAY

export function planRound(learning: Learning, now: number): Round {
  const { ideas = {}, round, tries } = learning.progress.progressState
  const all = Object.entries(ideas)
    .map(([key, idea]) => ({ key, ...idea }))
    .filter((idea) => exists(learning, idea.key) && learning.progress.canReview(idea.key))
  const next = lessonToCome(learning)
  const again = !!next && !!ideas[next]?.again

  const ready = all.filter(
    (idea) => idea.key !== next && !idea.assumed && !(idea.again && playsAgain(learning, idea.key)),
  )
  const due = ready.filter((idea) => idea.due <= now)

  const open = ready
    .filter((idea) => idea.due > now && hasOpenCards(idea, now))
    .slice(0, rules.before)
  const today = round && isOfToday(round, now) ? round : undefined
  const checked = !!today && (!!today.checked || today.steps.some((step) => step.kind === 'check'))

  let asked: RoundStep[]
  let room = !!next

  const check = () =>
    checked || (next && !room)
      ? undefined
      : checksAhead(learning).find((key) => ideas[key]!.last < morning(now))
  const last = all.reduce((latest, idea) => Math.max(latest, idea.last), 0)
  const seen = [...due].sort((a, b) => b.last - a.last)
  const recent = seen.find((idea) => idea.gap < 2) ?? seen[0]
  if (now - last >= 7 * DAY && recent) {

    const [sure] = due
      .filter((idea) => idea !== recent && idea.gap > 1 && !idea.misses)
      .sort((a, b) => b.gap - a.gap || a.due - b.due)
    asked = [...(sure ? [sure] : []), recent].map(({ key }) => ({ key, kind: 'ask' }))
    asked[asked.length - 1]!.back = true
  } else {
    room &&= again || hasRoom(due.length, round?.dry, tries)
    const dates = pick(due, room, now, Number(!!check()))
    asked = [...dates, ...open].map(({ key }) => ({ key, kind: 'ask' }))
  }
  const skipped = check()
  if (skipped) asked.push({ key: skipped, kind: 'check' })
  return {
    at: now,
    count: (today?.count ?? 0) + 1,
    steps: [...asked, ...(room ? [{ key: next!, kind: 'lesson' as const }] : [])],
    done: 0,
    ...(next && (again || !room) && { dry: (round?.dry ?? 0) + 1 }),
    ...(checked && { checked }),
  }
}

function deal(learning: Learning, round: Round, now: number): RoundStep[] {
  const { ideas = {} } = learning.progress.progressState
  const rest = round.steps.slice(round.done)
  const rows = rest
    .filter((step) => step.kind === 'ask')
    .map((step) => {
      const idea = ideas[step.key]!
      const { problems, cards } = askable(learning, step.key)
      const isDue = idea.due <= now
      const own = cardsNow(idea, cards.length, now).map((card) => ({ ...step, card }))

      // A lazy lesson has a check even before the question is requested.
      const hasCheck = !!problems.length || learning.catalog.getRow(rowKey(step.key))?.size === 1
      const problem = isDue && (hasCheck ? bringsProblem(idea, cards.length) : !own.length)
      return { isDue, cards: own, problems: problem ? [step] : [] }
    })
  const dates = rows.filter((row) => row.isDue)
  const groups = Array.from({ length: Math.ceil(dates.length / 2) }, (_, n) =>
    dates.slice(2 * n, 2 * n + 2),
  )

  const open = rows.filter((row) => !row.isDue)
  groups[0] = [...(groups[0] ?? []), ...open]
  const inTurns = (lists: RoundStep[][]) =>
    Array.from({ length: Math.max(0, ...lists.map((list) => list.length)) }, (_, n) =>
      lists.flatMap((list) => list[n] ?? []),
    ).flat()
  return [
    ...round.steps.slice(0, round.done),
    ...groups.flatMap((group) => [
      ...inTurns(group.map((row) => row.cards)),
      ...group.flatMap((row) => row.problems),
    ]),
    ...rest.filter((step) => step.kind !== 'ask'),
  ]
}

const isOf = (row: RoundStep, step: RoundStep) => row.kind === 'ask' && row.key === step.key
function hasHeld(steps: readonly RoundStep[], step: RoundStep) {
  const own = steps.filter((row) => isOf(row, step))
  const answers = (cards: boolean) =>
    own.filter((row) => !!row.card === cards).map((row) => !!row.right)
  return wentWell(answers(true), answers(false))
}

function minutesFor({ steps, done, dealt }: Round, ideas: Ideas, now: number) {
  function seconds({ key, kind, card }: RoundStep) {
    if (kind === 'lesson') return 0
    if (card) return 10
    const idea = ideas[key]
    if (dealt || kind !== 'ask' || !idea) return 45
    return idea.due <= now ? 55 : 10 * Object.keys(idea.open ?? {}).length
  }
  return steps.slice(done).reduce((sum, step) => sum + seconds(step), 0) / 60
}

export function createRounds(learning: Learning) {
  const { progress } = learning
  function current(now = Date.now()): Round | undefined {
    const { ideas = {}, round } = progress.progressState
    if (!round || !isOfToday(round, now)) return undefined
    if (round.done > round.steps.length || !round.steps.every((step, i) =>
      exists(learning, step.key) && (i < round.done || step.kind === 'lesson' ||
        (progress.canReview(step.key) && ideas[step.key] &&
          (!step.card || step.card <= askable(learning, step.key).cards.length)))
    )) return undefined

    const isLeft = ({ kind, key }: RoundStep, n: number) =>
      n < round.done || kind !== 'ask' || (ideas[key]?.last ?? Infinity) <= round.at
    return round.steps.every(isLeft) ? round : { ...round, steps: round.steps.filter(isLeft) }
  }
  const stepOf = (round?: Round) => round?.steps[round.done]

  let before: { key: string; at: number; idea?: Idea; round?: Round; tries?: string } | undefined

  function lessonNow(key: string) {
    if (progress.progressState.ideas?.[key]?.again && playsAgain(learning, key)) return key
    const next = nextLesson(learning)

    if (next && rowKey(next) === key) return next
    const unknown = next === rowKey(key) && !progress.isUnitSolved(key)
    return next === key || unknown ? key : lessonToCome(learning)
  }

  function ahead(now = Date.now()) {
    const open = current(now)
    const round = stepOf(open) ? open! : planRound(learning, now)
    const steps = round.steps.slice(round.done)
    const key = steps.find((step) => step.kind === 'lesson')?.key
    const lesson = key && lessonNow(key)
    const questions = steps.filter((step) => step.kind !== 'lesson').length
    const practice = questions ? t('A few questions about things you have learned') : ''
    const again = !!lesson && !!progress.progressState.ideas?.[lesson]?.again
    return {
      questions,
      minutes: minutesFor(round, progress.progressState.ideas ?? {}, now),
      lesson,
      title: lesson ? titleOf(learning, lesson) : practice,
      needed: lesson && !again ? neededFor(learning, lesson) : undefined,
      again,
      back: steps.some((step) => step.back),
    }
  }

  function begin(now = Date.now()) {
    if (!stepOf(current(now))) progress.keepRound(planRound(learning, now))
  }

  function open(now = Date.now()): RoundStep | undefined {
    if (!current(now)) begin(now)
    const round = current(now)
    if (!round) return undefined
    const step = stepOf(round)
    if (!step || step.kind === 'ask' || step.kind === 'repeat') return step

    const key =
      step.kind === 'lesson' ? lessonNow(step.key) : isAsked(step.key) ? step.key : undefined
    if (key === step.key) return step
    const steps = round.steps.flatMap((row) =>
      row !== step ? [row] : key ? [{ ...row, key }] : [],
    )
    progress.keepRound({ ...round, steps })
    return open(now)
  }
  const isAsked = (key: string) =>
    !!progress.progressState.ideas?.[key]?.assumed && neededTopics(learning)(key)

  function toDeal(now = Date.now()): string[] {
    const round = current(now)
    if (!round || round.dealt || stepOf(round)?.kind === 'lesson') return []
    const asked = round.steps.slice(round.done).filter((step) => step.kind === 'ask')
    return [...new Set(asked.flatMap((step) => textsOf(step.key)))]
  }

  const weightOf = ({ kind, card, extra }: RoundStep) =>
    kind === 'repeat' ? 0 : card || extra ? 1 : kind === 'lesson' ? 8 : 3
  return {
    current,
    step: (now = Date.now()) => stepOf(current(now)),
    ahead,
    begin,
    open,
    toDeal,

    deal(now = Date.now()) {
      const round = current(now)
      if (!round || !toDeal(now).length) return
      const { ideas = {} } = progress.progressState

      for (const { key } of round.steps.filter((step) => step.kind === 'ask')) {
        const count = askable(learning, key).cards.length
        for (const card of Object.keys(ideas[key]?.open ?? {}).map(Number))
          if (card > count) ideas[key] = marked(ideas[key]!, card, true, now)
      }
      progress.keepRound({ ...round, steps: deal(learning, round, now), dealt: true })
    },

    decides(now = Date.now()) {
      const round = current(now)
      const step = stepOf(round)
      if (step?.kind !== 'ask') return false
      return !round!.steps.slice(round!.done + 1).some((row) => isOf(row, step))
    },

    run(now = Date.now()) {
      const round = current(now)
      const rest = round?.steps.slice(round.done) ?? []
      const end = rest.findIndex((step) => !step.card)
      return end < 0 ? rest.length : end
    },

    share(part = 0) {
      const { steps, done } = current() ?? progress.progressState.round ?? { steps: [], done: 0 }
      const sum = (list: RoundStep[]) => list.reduce((all, step) => all + weightOf(step), 0)
      const all = sum(steps)
      if (!all || done >= steps.length) return 1
      return Math.min(0.92, (sum(steps.slice(0, done)) + part * weightOf(steps[done]!)) / all)
    },

    answer(right: boolean, shown?: Shown, now = Date.now()): After | undefined {
      const { ideas, tries } = progress.progressState
      const round = current(now)
      const step = stepOf(round)
      const asked = shown?.key ?? step?.key ?? ''
      if (!exists(learning, asked) || !progress.canReview(asked)) return
      before = { key: asked, at: now, idea: ideas?.[asked], round, tries }
      const goesOn =
        round?.at === shown?.at && round?.done === shown?.done && step?.key === shown?.key
      if (shown && !goesOn) {
        if (shown.card) progress.answerCard(shown.key, shown.card, right, now)
        else progress.answerIdea(shown.key, right, now)
        return
      }
      if (!round || !step || step.kind === 'lesson') return
      const { key, card, kind } = step
      let steps: RoundStep[] = round.steps.map((row, n) =>
        n === round.done ? { ...row, right } : row,
      )
      const old = progress.progressState.ideas?.[key]
      const isDue = (old?.due ?? Infinity) <= now
      if (card && kind === 'ask') progress.answerCard(key, card, right, now)

      let after: After | undefined
      const decides = !steps.slice(round.done + 1).some((row) => isOf(row, step))
      if (kind === 'ask' ? decides && (isDue || !card) : !card) {
        const held = kind === 'ask' ? hasHeld(steps.slice(0, round.done + 1), step) : right
        const again = !!step.back && playsAgain(learning, key)

        const twice = isDue && !!old?.skipped && !!old.misses
        const open = kind === 'check' || (twice && neededTopics(learning)(key))
        progress.answerIdea(key, held, now, { again, open })
        const idea = progress.progressState.ideas?.[key]
        const comesBack = !!idea?.again && playsAgain(learning, key)
        if (!held && (open || again || comesBack || (kind === 'ask' && isDue && !idea?.misses)))

          steps = steps.filter(
            (row, n) => n <= round.done || row.kind !== 'repeat' || row.key !== key,
          )
        if (!held && (open || again)) {

          const later = steps.splice(round.done + 1).filter((row) => {
            const { skipped, misses } = progress.progressState.ideas?.[row.key] ?? {}
            return row.kind === 'repeat' || (row.kind === 'ask' && !(skipped && misses))
          })
          const lesson = open ? nextLesson(learning) ?? key : key
          after = !open ? 'now' : rowKey(lesson) === key ? 'open' : 'below'
          const planned = round.steps.some((row) => row.kind === 'lesson')
          steps.push({ key: lesson, kind: 'lesson', ...(!planned && { extra: true }) }, ...later)
        } else if (!held && kind === 'ask') {
          if (isDue && !idea?.misses) after = 'rest'
          else if (comesBack) after = 'again'
          else if (!right) after = idea?.again ? 'hard' : card ? 'card' : 'soon'
        } else if (!right) after = card ? 'card' : 'tomorrow'
      } else if (!right) after = 'card'

      if (after && ['soon', 'hard', 'card'].includes(after)) {
        const repeat: RoundStep = { key, kind: 'repeat', ...(card && { card }) }
        const often = steps.filter(
          (row) => row.kind === 'repeat' && row.key === key && row.card === card,
        )

        if (card && (often.length > 1 || round.done + 1 === steps.length)) after = 'later'
        else {

          const least = round.done + 3
          let place = card ? round.done + 1 : least
          if (card || steps[place - 1]?.card) while (steps[place]?.card) place++
          steps.splice(Math.min(Math.max(place, least), steps.length), 0, repeat)
        }
      }
      progress.keepRound({ ...round, steps, done: round.done + 1 })
      return after
    },

    practise(
      { key, card }: Pick<Practice, 'key' | 'card'>,
      right: boolean,
      now = Date.now(),
    ): After | undefined {
      if (!exists(learning, key)) return
      const { ideas, tries } = progress.progressState
      before = { key, at: now, idea: ideas?.[key], tries }
      if (card) {
        progress.answerCard(key, card, right, now)
        return progress.progressState.ideas?.[key]?.open?.[card] ? 'later' : undefined
      }
      progress.practiseIdea(key, right, now)
      const idea = progress.progressState.ideas?.[key]
      if (right || !idea) return undefined
      if (idea.again && playsAgain(learning, key)) return 'again'
      if (rests(idea)) return idea.last === now ? 'rest' : undefined
      return idea.due === morning(now, 1) ? 'tomorrow' : undefined
    },

    takeBack() {
      const state = progress.progressState
      if (!before || !exists(learning, before.key)) return
      const { last } = state.ideas?.[before.key] ?? {}

      if (last && ![before.idea?.last, before.at].includes(last)) return
      state.tries = before.tries

      if (before.idea?.skipped && !progress.isUnitSolved(before.key))
        progress.skipTopic(before.key, before.idea)
      else if (before.idea) state.ideas![before.key] = before.idea

      const { round } = before
      if (round && state.round?.at === round.at && state.round.done === round.done + 1)
        state.round = round
    },

    result() {
      const { steps, done } = current() ?? { steps: [], done: 0 }
      const past = steps.slice(0, done)
      const asked = past.filter(
        (step) => ['ask', 'check'].includes(step.kind) && step.right !== undefined,
      )
      const ideas = progress.progressState.ideas ?? {}
      return {
        asked: asked.length,
        right: asked.filter((step) => step.right).length,
        repaired: past.filter((step) => step.kind === 'repeat' && step.right).length,

        lesson: past.find((step) => step.kind === 'lesson' && !ideas[step.key]?.asked)?.key,
      }
    },

    taught(key: string, now = Date.now()) {
      const round = current(now)
      const step = stepOf(round)
      if (step?.kind === 'lesson' && [key, rowKey(key)].includes(step.key))
        progress.keepRound({ ...round!, done: round!.done + 1 })
    },
  }
}
export type Rounds = ReturnType<typeof createRounds>
