import type { Assessment, CourseProblem, DegreeModule, Lesson } from '../content/model'
import { courseContents } from './courseContents'
import type { Flashcard } from './flashcardEngine'
import { t } from './language'
import { hasRoom, morning, pick, rules, type Idea } from './memory'
import { courseStatus } from './programCourse'
import { cardsOf, lessonOf, nextInRow, playRoute, rowKey, solvedRows } from './smallLessons'
import type { Learning } from './workspace'

/**
 * A round is what a learner does in one go: a few questions about earlier lessons, then one new lesson. If many
 * questions wait, a round has only questions. It never grows, however much waits. A lesson has the key `course:lesson`
 * or `course:lesson/step`, the case study at the end of an older course has the key `module:course`.
 */
export interface RoundStep {
  key: string
  /**
   * A repeat asks once more after a miss and changes no date. A check looks whether the learner knows a topic that they have
   * skipped.
   */
  kind: 'ask' | 'repeat' | 'check' | 'lesson'
  /** The question about the last lesson after a long break. A miss brings this lesson back in place of a new one. */
  back?: true
  /** How the first try went. */
  right?: boolean
}
export interface Round {
  at: number
  /** The first round of a day has the number 1. */
  count: number
  steps: RoundStep[]
  done: number
  /** The rounds in a row without anything new, up to this one. */
  dry?: number
  /** An earlier round of this day has asked about a skipped topic. */
  checked?: true
}

/**
 * What follows a miss: another question soon, the same after a second miss, the lesson now or in a later round, a rest, no
 * more today, or a skipped topic from the start. `below` brings another new topic first that this one builds on.
 */
export type After = 'soon' | 'hard' | 'now' | 'again' | 'rest' | 'tomorrow' | 'open' | 'below'
/** A question on the screen: the step `done` of the round that began `at`. */
export interface Shown {
  key: string
  at: number
  done: number
}

/** Something to answer on a later day. */
export type Recall =
  | { kind: 'problem'; problem: CourseProblem }
  | { kind: 'card'; card: Flashcard }
  /** The older lessons of a base course check their skill with questions of their own. */
  | { kind: 'check'; assessment: Assessment }

/** Everything the app can ask about a lesson. Problems and cards take turns, so each date brings something else. */
export function questionsOf(learning: Learning, key: string): Recall[] {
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

  /** The cards of an older lesson have the numbers 1, 2, 3 and so on. */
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
  const quick = (cards ?? []).map((card): Recall => ({ kind: 'card', card }))
  return Array.from({ length: Math.max(problems.length, quick.length) }, (_, n) =>
    [problems[n], quick[n]].filter((question) => question !== undefined),
  ).flat()
}

/** The problems of a topic show whether somebody knows it. A single card would show too little. */
export const problemsOf = (learning: Learning, key: string) =>
  questionsOf(learning, key).filter((question) => question.kind !== 'card')

/** The question for a step of the round. After a miss in the search a check brings another problem if the topic has one. */
export function questionOf(learning: Learning, { key, kind }: RoundStep): Recall | undefined {
  const asked = learning.progress.progressState.ideas?.[key]?.asked ?? 0
  const problems = kind === 'check' ? problemsOf(learning, key) : []
  const questions = questionsOf(learning, key)
  return problems[asked ? 1 : 0] ?? problems[0] ?? questions[asked % questions.length]
}

export const courseOf = (key: string) => key.split(':')[key.startsWith('module:') ? 1 : 0]!
/** The course and the row whose texts a lesson needs. */
export const textsOf = (key: string) =>
  key.startsWith('module:') ? [courseOf(key)] : [courseOf(key), rowKey(key)]

/** The title arrives with the texts of the course. */
export function titleOf({ catalog }: Learning, key: string): string {
  const course = catalog.curriculum.degreeModules?.find((row) => 'module:' + row.id === key)
  if (course) return course.caseTitle ?? t('Case study')
  return lessonOf(catalog, key)?.title ?? catalog.getRow(rowKey(key))?.title ?? ''
}

/** The page that teaches a lesson, as a step of the round or for free. */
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
/** The same page for a learner who looks at a lesson again in the middle of a round. It shows the way back. */
export function lookAgain(learning: Learning, key: string) {
  const page = lessonPage(learning, key)
  return { ...page, query: { ...page.query, from: 'round' } }
}

/** An older course can end with a case study, which has no row of its own. A small lesson is known once its texts are there. */
function exists({ catalog }: Learning, key: string) {
  const [course, id] = key.split(':')
  if (course === 'module') return !!catalog.curriculum.degreeModules?.some((row) => row.id === id)
  const row = catalog.getRow(rowKey(key))
  return !!row && (rowKey(key) === key || (row.steps ? !!lessonOf(catalog, key) : !!row.size))
}

/** The way to a course: its own lessons and all lessons of other courses that it needs. */
interface Path {
  courseId: string
  targets: string[]
  ids: string[]
}

interface Goals {
  paths: Path[]
  courses: DegreeModule[]
}

/** The lesson of a base course that has this key. Some lessons of other courses have the same ID. */
function baseIdOf({ catalog }: Learning, key: string) {
  const id = rowKey(key).split(':')[1]!
  return catalog.getLessonModule(id)?.courseId === courseOf(key) ? id : undefined
}

/** Whether nothing of a course is left. */
export function isFinished({ catalog, progress }: Learning, id: string) {
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  if (course) return courseStatus(course, progress.progressState).done
  const lessons = catalog.getOrderedCourseLessons(id)
  return lessons.every((lesson) => progress.getLessonState(lesson.id) === 'mastered')
}

function pathTo({ catalog }: Learning, courseId: string): Path {
  const targets = catalog.getOrderedCourseLessons(courseId).map((lesson) => lesson.id)
  return { courseId, targets, ids: catalog.getLessonStudyOrder(targets) }
}

/**
 * The courses in which a learner without a plan has settled, the present one last. At the beginning each lesson decides anew.
 * Later another course takes over after three lessons in a row, or after a single one if the learner has finished the present
 * course or has settled in the other one before. A search for a place decides at once. A lesson that the present course needs
 * from another one is only a detour and changes nothing.
 */
function homesOf(learning: Learning): string[] {
  const { ideas = {}, first = [], start } = learning.progress.progressState
  // The ideas stand in the order in which the learner has solved their lessons.
  const keys = Object.keys(ideas)
  const needs = new Map<string, Set<string>>()
  function isNeeded(key: string, course: string) {
    if (!needs.has(course)) needs.set(course, new Set(pathTo(learning, course).ids))
    return needs.get(course)!.has(baseIdOf(learning, key) ?? '')
  }
  /** A skipped topic that turned out to be new to the learner has lost its place in the order, but it still counts. */
  const isLook = (course: string, solved: string[]) =>
    solved.length + first.filter((key) => courseOf(key) === course).length < 3
  /** These courses and what the learner has solved there. */
  const homes = new Map<string, string[]>()
  let home = ''
  let look: string[] = []
  function settle(course: string, solved: string[]) {
    // A short visit leaves nothing behind, and a course that has only prepared for the new one is no goal of its own.
    for (const [id, own] of homes)
      if (id !== course && (isLook(id, own) || own.every((key) => isNeeded(key, course))))
        homes.delete(id)
    const own = [...(homes.get(course) ?? []), ...solved]
    homes.delete(course)
    homes.set(course, own)
    home = course
    look = []
  }
  for (const [n, key] of keys.entries()) {
    if (n === start?.after) settle(start.course, [])
    const course = courseOf(key)
    const own = homes.get(home)
    if (own && course === home) {
      own.push(key)
      look = []
      continue
    }
    if (isNeeded(key, home)) continue
    look = courseOf(look[0] ?? key) === course ? [...look, key] : [key]
    if (
      !own ||
      isLook(home, own) ||
      homes.has(course) ||
      !isLook(course, look) ||
      isFinished(learning, home)
    )
      settle(course, look)
  }
  if (start && start.after >= keys.length) settle(start.course, [])
  return [...homes.keys()]
}

/**
 * The courses that the learner wants to learn. Somebody without a plan stays with their latest course until it is finished, and
 * then goes back to the one before it. Nothing comes back for a learner without a goal.
 */
function goalsOf(learning: Learning): Goals | undefined {
  const { catalog, progress } = learning
  if (progress.hasExplicitSelection.value)
    return { paths: progress.selectedPaths.value, courses: progress.selectedModules.value }
  const id = homesOf(learning)
    .reverse()
    .find((course) => !isFinished(learning, course))
  if (!id) return undefined
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  return course ? { paths: [], courses: [course] } : { paths: [pathTo(learning, id)], courses: [] }
}

/** Tells whether a topic belongs to what the learner wants to learn or to something that this builds on. */
function neededTopics(learning: Learning): (key: string) => boolean {
  const goals = goalsOf(learning)
  if (!goals) return () => true
  const { catalog } = learning
  const courses = new Set(goals.courses.map((course) => course.id))
  // The set grows during the loop, which also visits what was added.
  for (const id of courses) {
    const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
    for (const need of course?.requires ?? []) courses.add(need)
  }
  const lessons = [...courses].flatMap((id) => catalog.getOrderedCourseLessons(id))
  const ids = new Set([
    ...goals.paths.flatMap((path) => path.ids),
    ...catalog.getLessonStudyOrder(lessons.map((lesson) => lesson.id)),
  ])
  return (key) => {
    const id = baseIdOf(learning, key)
    return id ? ids.has(id) : courses.has(courseOf(key))
  }
}

/** The course that needs this lesson, if the lesson comes from another one. */
export function neededFor(learning: Learning, key: string): string | undefined {
  const { paths = [], courses = [] } = goalsOf(learning) ?? {}
  const own = courseOf(key)
  const id = baseIdOf(learning, key)
  if (paths.some((path) => path.courseId === own) || courses.some((course) => course.id === own))
    return undefined
  return id && paths.find((path) => path.ids.includes(id))?.courseId
}

/** Everything that builds on a topic waits when a skipped one turns out to be new to the learner. */
function waits(learning: Learning, key: string) {
  const { catalog, progress } = learning
  const id = baseIdOf(learning, key)
  if (!id) return false
  const needs = catalog.getLessonStudyOrder([id]).filter((row) => row !== id)
  return needs.some((row) => progress.getLessonState(row) !== 'mastered')
}

/**
 * The lesson that comes next: a topic that has to come first, the rest of a row that the learner has begun, then the subject
 * that waited longest.
 */
export function nextLesson(learning: Learning): string | undefined {
  const { catalog, progress } = learning
  const state = progress.progressState
  const rows = solvedRows(state.solvedUnits)
  const goals = goalsOf(learning)
  const firsts = (state.first ?? []).filter(
    (key) => !progress.isUnitSolved(key) && exists(learning, key),
  )
  const first = firsts.length && firsts.filter(neededTopics(learning)).pop()
  if (first) {
    // What this topic builds on comes before it.
    const id = baseIdOf(learning, first)
    const way = id ? catalog.getLessonStudyOrder([id]) : []
    const open = way.find((row) => progress.getLessonState(row) !== 'mastered')
    const key = open ? catalog.getLessonModule(open)?.courseId + ':' + open : first
    return courseOf(key) + ':' + nextInRow(catalog.getRow(key)!, rows.get(key)).id
  }
  const courses = goals?.courses ?? catalog.curriculum.degreeModules ?? []
  const lessons = goals
    ? [...new Set(goals.paths.flatMap((path) => path.ids))]
    : catalog.allLessons.map((lesson) => lesson.id)
  const status = new Map(courses.map((course) => [course.id, courseStatus(course, state)]))
  const mastered = (id: string) => progress.getLessonState(id) === 'mastered'

  // A course waits until the learner has finished the courses of the plan that it builds on.
  const open = new Set(courses.map((course) => course.id).filter((id) => !status.get(id)!.done))
  for (const { courseId, targets } of goals?.paths ?? [])
    if (!targets.every(mastered)) open.add(courseId)
  if (!goals)
    for (const { id } of catalog.allCourses)
      if (!catalog.getOrderedCourseLessons(id).every((lesson) => mastered(lesson.id))) open.add(id)

  function inCourse(course: DegreeModule) {
    const next = status.get(course.id)!.next
    return next ? course.id + ':' + next.id : 'module:' + course.id
  }
  function inBase(lesson: Lesson) {
    const course = catalog.getLessonModule(lesson.id)?.courseId + ':'
    return course + nextInRow(lesson, rows.get(course + lesson.id)).id
  }
  const inBases = lessons
    .filter((id) => ['ready', 'learning'].includes(progress.getLessonState(id)))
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
    // A finished course leads to one that builds on it.
    const after = ready.find((course) => course.requires.length)
    return after ? inCourse(after) : (inBases[0] ?? inCourses[0])
  }
  // Base courses and degree courses of a plan take turns.
  return state.lastStudyFormat === 'module'
    ? (inBases[0] ?? inCourses[0])
    : (inCourses[0] ?? inBases[0])
}

/** The topics of a course that still lie on the way and that the learner has never touched, in the order of learning. */
export function topicsAhead(learning: Learning, course: string): string[] {
  const { catalog, progress } = learning
  const units = catalog.curriculum.degreeModules?.find((row) => row.id === course)?.units
  const paths = goalsOf(learning)?.paths.flatMap((path) => path.ids) ?? []
  const inPath = paths.filter((id) => catalog.getLessonModule(id)?.courseId === course)
  const whole = (units ?? catalog.getOrderedCourseLessons(course)).map((row) => row.id)
  const isNeeded = neededTopics(learning)
  const needed = inPath.length ? inPath : whole.filter((id) => isNeeded(course + ':' + id))
  const ids = needed.length ? needed : whole
  const { ideas = {}, solvedUnits } = progress.progressState
  const touched = solvedRows(solvedUnits)
  return [...new Set(ids)]
    .map((id) => course + ':' + id)
    .filter((key) => !touched.has(key) && !ideas[key] && !progress.isUnitSolved(key))
}

/**
 * Whether it is worth looking for a later start before this lesson. With few topics ahead, and also after such a search, it
 * is quicker to skip one topic after the other.
 */
export function canFindPlace(learning: Learning, key: string) {
  if (learning.progress.progressState.placed?.includes(courseOf(key))) return false
  const topics = topicsAhead(learning, courseOf(key))
  return topics.length > 3 && topics.includes(rowKey(key))
}

/** What follows if the learner knows the first topics of a course. */
export interface Start {
  /** The topic to start at. It can belong to the course that needs these topics, if that one can go on now. */
  key?: string
  /** The topics of other courses that this one builds on. They come before it. */
  detour: string[]
  /** All topics that count as known from now on. */
  known: string[]
}
/** `topics` are the topics ahead in the course, and the learner knows as many of them as `place` says. */
export function startAfter(learning: Learning, topics: readonly string[], place: number): Start {
  const { catalog, progress } = learning
  const keyOf = (id: string) => catalog.getLessonModule(id)?.courseId + ':' + id
  const isNew = (id: string) => progress.getLessonState(id) !== 'mastered'
  const way = (keys: readonly string[]) =>
    catalog.getLessonStudyOrder(keys.flatMap((row) => baseIdOf(learning, row) ?? [])).filter(isNew)
  const skipped = topics.slice(0, place)
  const known = new Set(way(skipped))
  const isOpen = (id: string) => isNew(id) && !known.has(id)
  const needs = neededFor(learning, topics[0]!)
  const path = goalsOf(learning)?.paths.find((path) => path.courseId === needs)
  const open = path?.ids.find(isOpen)
  const key = path ? open && keyOf(open) : topics[place]
  const before = way(key ? [key] : []).filter(isOpen)
  return {
    key,
    detour: before.map(keyOf).filter((row) => courseOf(row) !== courseOf(key!)),
    known: [...new Set([...[...known].map(keyOf), ...skipped])],
  }
}

/** Only small lessons can come again. The older ones take too long for that, and skipped ones were never there. */
export const playsAgain = (learning: Learning, key: string) =>
  !!learning.catalog.getRow(rowKey(key))?.size &&
  exists(learning, key) &&
  !learning.progress.progressState.ideas?.[key]?.skipped

/** What a round teaches. A lesson that was missed twice in a row comes again before anything new, but not for ever. */
function lessonToCome(learning: Learning) {
  const { ideas = {}, round } = learning.progress.progressState
  const next = nextLesson(learning)
  if (next && (round?.dry ?? 0) >= rules.patience) return next
  const again = Object.keys(ideas).find((key) => ideas[key]!.again && playsAgain(learning, key))
  return again ?? next
}

/** The courses that this learner needs next: the plan, everything started and the course of the next lesson. */
export function learnersCourses(learning: Learning) {
  const { catalog, progress } = learning
  const { ideas, skillProgress } = progress.progressState
  const known = new Set(
    [...catalog.allCourses, ...(catalog.curriculum.degreeModules ?? [])].map((row) => row.id),
  )
  const next = nextLesson(learning)
  const begun = Object.entries(skillProgress).filter(([, skill]) => skill.state === 'learning')
  // The way to a chosen lesson can start in another course.
  const ahead = progress.selectedPaths.value.flatMap(
    (path) => path.ids.find((id) => progress.getLessonState(id) !== 'mastered') ?? [],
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

/** These courses, all rows with something to repeat, the next checks and the next rows of each course. */
export function learnersTexts(learning: Learning) {
  const { catalog, progress } = learning
  const courses = learnersCourses(learning)
  const { ideas = {} } = progress.progressState
  const rows = Object.keys(ideas).filter((key) => !ideas[key]!.assumed)
  const checks = checksAhead(learning).slice(0, 7)
  const ahead = courses.flatMap((id) => {
    const units = catalog.curriculum.degreeModules?.find((row) => row.id === id)?.units
    const next = units
      ? units.filter((unit) => !progress.isUnitSolved(id + ':' + unit.id))
      : catalog
          .getOrderedCourseLessons(id)
          .filter((lesson) => progress.getLessonState(lesson.id) !== 'mastered')
    return next.slice(0, 12).map((row) => id + ':' + row.id)
  })
  return [...new Set([...courses, ...ahead, ...checks, ...rows.map(rowKey)])]
}

/**
 * One question a day looks whether the learner knows what they have skipped. First come the topics whose problem went wrong
 * during the search, then the ones closest below the next lesson. A topic that the present plan does not need can wait.
 */
function checksAhead(learning: Learning): string[] {
  const { catalog, progress } = learning
  const { ideas = {} } = progress.progressState
  const skipped = Object.keys(ideas).filter((key) => ideas[key]!.assumed && exists(learning, key))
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
/** The days until the next question for somebody who has nothing to do now. Nobody asks about skipped topics without need. */
export function daysToQuestion(learning: Learning, now: number): number | undefined {
  if (checksAhead(learning).length) return 1
  const { ideas = {} } = learning.progress.progressState
  const first = Object.keys(ideas)
    .filter((key) => !ideas[key]!.assumed && exists(learning, key))
    .reduce((least, key) => Math.min(least, ideas[key]!.due), Infinity)
  if (first === Infinity) return undefined
  return Math.max(1, Math.round((morning(first) - morning(now)) / DAY))
}

/** One from the future comes from a clock that was wrong. */
const isOfToday = (round: Round, now: number) => round.at >= morning(now) && round.at <= now + DAY

/** Plan the round that starts now. */
export function planRound(learning: Learning, now: number): Round {
  const { ideas = {}, round, tries } = learning.progress.progressState
  const all = Object.entries(ideas)
    .map(([key, idea]) => ({ key, ...idea }))
    .filter((idea) => exists(learning, idea.key))
  const next = lessonToCome(learning)
  const again = !!next && !!ideas[next]?.again
  // What has to be taught again waits for its lesson. Another miss before it would help nobody.
  const due = all.filter(
    (idea) =>
      idea.due <= now &&
      idea.key !== next &&
      !idea.assumed &&
      !(idea.again && playsAgain(learning, idea.key)),
  )
  const today = round && isOfToday(round, now) ? round : undefined
  const checked = !!today && (!!today.checked || today.steps.some((step) => step.kind === 'check'))

  let asked: RoundStep[]
  let room = !!next
  // A miss opens the topic at once, so the check needs a round that has room for a lesson. It never comes on the same day.
  const check = () =>
    checked || (next && !room)
      ? undefined
      : checksAhead(learning).find((key) => ideas[key]!.last < morning(now))
  const last = all.reduce((latest, idea) => Math.max(latest, idea.last), 0)
  const seen = [...due].sort((a, b) => b.last - a.last)
  const recent = seen.find((idea) => idea.gap < 2) ?? seen[0]
  if (now - last >= 7 * DAY && recent) {
    // After a long break the learner first meets two things that they know well.
    const sure = due.filter((idea) => idea !== recent && idea.gap > 1 && !idea.misses)
    sure.sort((a, b) => b.gap - a.gap || a.due - b.due)
    asked = [...sure.slice(0, 2), recent].map(({ key }) => ({ key, kind: 'ask' }))
    asked[asked.length - 1]!.back = true
  } else {
    room &&= again || hasRoom(due.length, round?.dry, tries)
    asked = pick(due, room, now, Number(!!check())).map(({ key }) => ({ key, kind: 'ask' }))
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

/** The round of this study day. It waits for the learner until the next morning. */
export function createRounds(learning: Learning) {
  const { progress } = learning
  function current(now = Date.now()) {
    const { round } = progress.progressState
    if (!round || !isOfToday(round, now)) return undefined
    return round.steps.every((step) => exists(learning, step.key)) ? round : undefined
  }
  const stepOf = (round?: Round) => round?.steps[round.done]
  /** What the last answer has changed. */
  let before: { key: string; idea?: Idea; round?: Round; tries?: string } | undefined
  /** The lesson of an open round. Another one takes its place if the learner solved it elsewhere or chose another subject. */
  function lessonNow(key: string) {
    if (progress.progressState.ideas?.[key]?.again) return key
    const next = nextLesson(learning)
    // Before the texts of a topic arrive, the app does not know which of its small lessons comes next.
    if (next && rowKey(next) === key) return next
    const unknown = next === rowKey(key) && !progress.isUnitSolved(key)
    return next === key || unknown ? key : lessonToCome(learning)
  }
  /**
   * What is left of the open round, or what a new one brings. The title names the lesson, and `needed` the course that
   * needs it. `again` says that the lesson comes back, `back` that the learner does after a long break.
   */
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
      lesson,
      title: lesson ? titleOf(learning, lesson) : practice,
      needed: lesson && !again ? neededFor(learning, lesson) : undefined,
      again,
      back: steps.some((step) => step.back),
    }
  }
  /** Go on with the open round of today or start another one. */
  function begin(now = Date.now()) {
    if (!stepOf(current(now))) progress.keepRound(planRound(learning, now))
  }
  /** The step that comes now, or nothing at the end of the round. */
  function open(now = Date.now()): RoundStep | undefined {
    if (!current(now)) begin(now)
    const round = current(now)!
    const step = stepOf(round)
    if (!step || step.kind === 'ask' || step.kind === 'repeat') return step
    // The learner may have learned a skipped topic or changed the plan since this round was planned.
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
  return {
    current,
    step: (now = Date.now()) => stepOf(current(now)),
    ahead,
    begin,
    open,
    /**
     * How much of the round is done, from 0 to 1. A repeat does not push the end further away, but only the end fills the bar.
     * A page of yesterday keeps its bar.
     */
    share(part = 0) {
      const { steps, done } = progress.progressState.round ?? { steps: [], done: 0 }
      const planned = steps.map((step) => Number(step.kind !== 'repeat'))
      const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
      const all = sum(planned)
      if (!all || done >= steps.length) return 1
      return Math.min(0.92, (sum(planned.slice(0, done)) + part) / all)
    },
    /**
     * The first try of a question counts, and the round goes on at once. So nobody answers twice after closing the app.
     * The page names its question. If the round is over since the night or went on in another tab, only the date changes.
     */
    answer(right: boolean, shown?: Shown, now = Date.now()): After | undefined {
      const { ideas, round, tries } = progress.progressState
      const step = stepOf(round)
      const asked = shown?.key ?? step?.key ?? ''
      before = { key: asked, idea: ideas?.[asked], round, tries }
      const goesOn = round?.at === shown?.at && round?.done === shown?.done && !!current(now)
      if (shown && !goesOn) {
        progress.answerIdea(shown.key, right, now)
        return
      }
      if (!round || !step || step.kind === 'lesson') return
      const { key } = step
      const old = progress.progressState.ideas?.[key]
      const counts = (old?.due ?? Infinity) <= now
      const again = !!step.back && playsAgain(learning, key)
      // One miss shows that the learner does not know a skipped topic. If they have solved a problem about it before, it takes
      // two in a row.
      const twice = counts && !!old?.skipped && !!old.misses
      const open = step.kind === 'check' || (twice && neededTopics(learning)(key))
      progress.answerIdea(key, right, now, { again, open })
      const idea = progress.progressState.ideas?.[key]
      const steps: RoundStep[] = round.steps.map((row, n) =>
        n === round.done ? { ...row, right } : row,
      )
      let after: After | undefined
      if (!right && (open || again)) {
        // This lesson comes at once and in place of the planned one. Another missed topic would be too much today, so every
        // question that could open one has to wait.
        const later = steps.splice(round.done + 1).filter((row) => {
          const { skipped, misses } = progress.progressState.ideas?.[row.key] ?? {}
          return row.kind === 'repeat' || (row.kind === 'ask' && !(skipped && misses))
        })
        const lesson = open ? nextLesson(learning)! : key
        after = !open ? 'now' : rowKey(lesson) === key ? 'open' : 'below'
        steps.push({ key: lesson, kind: 'lesson' }, ...later)
      } else if (!right && step.kind === 'ask') {
        if (counts && !idea?.misses) after = 'rest'
        else if (idea?.again && playsAgain(learning, key)) after = 'again'
        else {
          // Another question on the same lesson follows two steps later.
          after = idea?.again ? 'hard' : 'soon'
          steps.splice(Math.min(round.done + 3, steps.length), 0, { key, kind: 'repeat' })
        }
      } else if (!right) after = 'tomorrow'
      progress.keepRound({ ...round, steps, done: round.done + 1 })
      return after
    },
    /** The learner meant the same with another word. The miss has never happened, and a right answer follows. */
    takeBack() {
      const state = progress.progressState
      if (!before) return
      state.tries = before.tries
      // A miss can have opened a skipped topic.
      if (before.idea?.skipped && !progress.isUnitSolved(before.key))
        progress.skipTopic(before.key, before.idea)
      else if (before.idea) state.ideas![before.key] = before.idea
      // Another tab may have gone on with the round.
      const { round } = before
      if (round && state.round?.at === round.at && state.round.done === round.done + 1)
        state.round = round
    },
    /**
     * What this round has brought: how many questions about earlier topics it asked, how many of them went well at once and
     * how many at the second try, and the new lesson.
     */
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
        // A lesson that came back had questions before.
        lesson: past.find((step) => step.kind === 'lesson' && !ideas[step.key]?.asked)?.key,
      }
    },
    /** This lesson is solved. Only the lesson of the round counts, not an older one that another tab still showed. */
    taught(key: string, now = Date.now()) {
      const round = current(now)
      const step = stepOf(round)
      if (step?.kind === 'lesson' && [key, rowKey(key)].includes(step.key))
        progress.keepRound({ ...round!, done: round!.done + 1 })
    },
  }
}
export type Rounds = ReturnType<typeof createRounds>
