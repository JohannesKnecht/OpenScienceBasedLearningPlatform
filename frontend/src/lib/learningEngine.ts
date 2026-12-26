import type { FlashcardSchedule } from './flashcardEngine'
import { computed, reactive, toRaw } from 'vue'
import { settle, visit, type Home } from './goals'
import { answered, assumed, known, learned, morning, rests, type Idea, type Ideas } from './memory'
import type { Round } from './round'
import { rowKey, solvedRows } from './smallLessons'
import { daysOf, localDate, withDay, type Days, type OlderDays } from './days'
import type { CurriculumCatalog } from '../content/catalog'
import type { AssessmentRunResult, LessonState, SkillState } from '../content/model'

export interface SkillProgress {
  state: SkillState
  masteryCount: number
  masteryAchievedAt: string | null
  reviewDueAt: string | null
  reviewCount: number
  lastAssessedAt: string | null
}

export interface AssessmentProgress {
  attempts: number
  lastScore: number
  passed: boolean
  lastAttemptedAt: string | null
}

export interface LearningEvidence {
  at: number
  skillId: string
  itemId: string
  kind: 'practice' | 'review' | 'application' | 'guided'
  correct: boolean
  elapsedMs: number | null
  retry: boolean
  assisted: boolean
}
export interface LearningProgress {
  /** The last time that the learner answered or chose something on this device. */
  used?: number
  evidence?: LearningEvidence[]
  days?: Days
  /** The time before `days`. */
  dailyActivity?: OlderDays
  xp: number
  streak: number
  lastActiveDate: string | null
  lastLessonId: string | null
  targetLessonIds: string[]
  selectedModules?: string[]
  completedModules?: string[]
  solvedUnits?: string[]
  /** One date for each solved lesson. */
  ideas?: Ideas
  round?: Round
  /** The last hundred first tries, `1` for a right one and `0` for a miss. */
  tries?: string
  /** The courses in which the learner has looked for the topic where the new things begin. */
  placed?: string[]
  /** The courses in which a learner without a plan has settled, the present one last. */
  homes?: Home[]
  /** The lessons in a row with which they have only looked into another course. */
  look?: Home
  /**
   * Topics that come before everything else, the latest one first: where the learner wanted to start, and skipped topics that
   * turned out to be new to them.
   */
  first?: string[]
  /** The dates and the daily goal of the time before `ideas`. A backup keeps them. */
  unitReviews?: FlashcardSchedule
  dailyLessonGoal?: number
  dailyLesson?: { date: string; key: string; completedBefore?: number }
  lastStudyFormat?: 'module' | 'lesson'
  diagnosticCompleted: boolean
  diagnosticSkipped: boolean
  skillProgress: Record<string, SkillProgress>
  assessmentProgress: Record<string, AssessmentProgress>
}

/** The days with learning, also from a record of an earlier version. */
export const daysIn = ({
  days,
  dailyActivity = {},
  evidence = [],
}: Pick<LearningProgress, 'days' | 'dailyActivity' | 'evidence'>) =>
  days ?? daysOf([...Object.keys(dailyActivity), ...evidence.map(({ at }) => localDate(at))])

export const STORAGE_KEY = 'osblp.learning.progress.v1'
const LEGACY_KEY = 'osblp-software-demo-progress-v1'
const LEGACY_PLACEMENT = 'demo-diagnostic'

const defaultProgress: LearningProgress = {
  xp: 0,
  streak: 0,
  lastActiveDate: null,
  lastLessonId: null,
  targetLessonIds: [],
  diagnosticCompleted: false,
  diagnosticSkipped: false,
  skillProgress: {},
  assessmentProgress: {},
}

/** Local state boundary. A downstream app can hydrate from its own service and
 * persist to an outbox/cache. A successful call does not imply server receipt. */
export interface LearningPersistence {
  load(): Partial<LearningProgress> | null
  save(snapshot: LearningProgress): void
  /** Calls back when somebody else has saved newer progress, for example another tab. Then the app loads it. */
  watch?(changed: () => void): void
}

export function browserLearningPersistence(
  storage: () => Storage = () => window.localStorage,
  key = STORAGE_KEY,
): LearningPersistence {
  let memory: LearningProgress | null = null
  /** What this tab has read or written last. */
  let seen: string | null = null
  return {
    load() {
      try {
        const source = storage()
        seen = source.getItem(key)
        const raw = seen ?? (key === STORAGE_KEY ? source.getItem(LEGACY_KEY) : null)
        return raw ? (JSON.parse(raw) as Partial<LearningProgress>) : memory
      } catch {
        return memory
      }
    },
    save(snapshot) {
      memory = snapshot
      try {
        const text = JSON.stringify(snapshot)
        storage().setItem(key, text)
        seen = text
      } catch {
        /* local browser storage may be unavailable */
      }
    },
    watch(changed) {
      function look() {
        try {
          const raw = storage().getItem(key)
          if (raw && raw !== seen) changed()
        } catch {
          /* local browser storage may be unavailable */
        }
      }
      window.addEventListener('storage', look)
      // A phone tells a sleeping page nothing. So the page looks when it wakes up.
      window.addEventListener('pageshow', look)
      document.addEventListener('visibilitychange', look)
    },
  }
}

export function createLearningProgress(
  catalog: CurriculumCatalog,
  persistence: LearningPersistence,
) {
  const {
    allLessons,
    allSkills,
    getAssessment,
    getLesson,
    getLessonStudyOrder,
    getSkill,
    primaryEntryAssessment,
    xpConfig,
  } = catalog

  function createDefaultSkillProgress(): SkillProgress {
    return {
      state: 'not_started',
      masteryCount: 0,
      masteryAchievedAt: null,
      reviewDueAt: null,
      reviewCount: 0,
      lastAssessedAt: null,
    }
  }

  const modules = new Map(catalog.curriculum.degreeModules?.map((unit) => [unit.id, unit]))

  const isBaseLesson = (key: string) => !modules.has(key.split(':')[0]!)
  /** A lesson that the learner solves by its own problem. A whole base lesson has a check of its skills instead. */
  function isUnit(key: string) {
    const row = catalog.getRow(rowKey(key))
    return !!row && (rowKey(key) === key ? !isBaseLesson(key) : !!row.size)
  }

  function knownModules(ids?: string[]) {
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => modules.has(id)))] : []
  }

  function loadProgress(): LearningProgress {
    const stored = persistence.load()
    if (!stored) return structuredClone(defaultProgress)
    const { dailyActivity, ...parsed } = structuredClone(stored)
    const assessmentProgress = parsed.assessmentProgress ?? {}
    if (
      primaryEntryAssessment?.id &&
      assessmentProgress[LEGACY_PLACEMENT] &&
      !assessmentProgress[primaryEntryAssessment.id]
    ) {
      assessmentProgress[primaryEntryAssessment.id] = assessmentProgress[LEGACY_PLACEMENT]
    }
    return {
      ...structuredClone(defaultProgress),
      ...parsed,
      selectedModules: knownModules(parsed.selectedModules),
      completedModules: knownModules(parsed.completedModules),
      solvedUnits: Array.isArray(parsed.solvedUnits)
        ? [...new Set(parsed.solvedUnits.filter(isUnit))]
        : [],
      days: daysIn({ ...parsed, dailyActivity }),
      targetLessonIds: parsed.targetLessonIds?.filter((id) => getLesson(id)) ?? [],
      skillProgress: parsed.skillProgress ?? {},
      assessmentProgress,
    }
  }

  const progressState = reactive<LearningProgress>(loadProgress())
  /** Take over what somebody else has saved since. */
  function reload() {
    const saved = loadProgress()
    for (const key of Object.keys(progressState))
      delete progressState[key as keyof LearningProgress]
    Object.assign(progressState, saved)
    initializeSkillRecords()
  }

  function persist(): void {
    progressState.used = Date.now()
    persistence.save(JSON.parse(JSON.stringify(toRaw(progressState))) as LearningProgress)
  }

  function getSkillProgressRecord(skillId: string): SkillProgress {
    if (!progressState.skillProgress[skillId]) {
      progressState.skillProgress[skillId] = createDefaultSkillProgress()
    }

    return progressState.skillProgress[skillId]
  }

  function markActiveDay(at = Date.now()): void {
    progressState.days = withDay(progressState.days, at)
    const today = localDate(at)

    if (!progressState.lastActiveDate) {
      progressState.lastActiveDate = today
      progressState.streak = 1
      return
    }

    if (progressState.lastActiveDate === today) {
      return
    }

    const previous = new Date(`${progressState.lastActiveDate}T00:00:00Z`)
    const current = new Date(`${today}T00:00:00Z`)
    const dayDifference = Math.round((current.getTime() - previous.getTime()) / 86400000)

    progressState.streak = dayDifference === 1 ? progressState.streak + 1 : 1
    progressState.lastActiveDate = today
  }

  function addXp(amount: number): void {
    progressState.xp += amount
  }

  function markSkillMastered(skillId: string): void {
    const record = getSkillProgressRecord(skillId)
    const wasMastered = record.state === 'mastered'

    record.state = 'mastered'
    record.masteryAchievedAt = new Date().toISOString()
    record.lastAssessedAt = new Date().toISOString()
    record.masteryCount += 1
    const lesson = getSkill(skillId)?.lessonIds[0]
    if (lesson) remember(catalog.getLessonModule(lesson)?.courseId + ':' + lesson)

    if (!wasMastered) {
      addXp(xpConfig.events.skillMastery)
    }
  }

  function markSkillLearning(skillId: string): void {
    const record = getSkillProgressRecord(skillId)
    if (record.state !== 'mastered') {
      record.state = 'learning'
    }

    record.lastAssessedAt = new Date().toISOString()
  }

  function isSkillMastered(skillId: string): boolean {
    return getSkillProgressRecord(skillId).state === 'mastered'
  }

  function isSkillUnlocked(skillId: string): boolean {
    const skill = getSkill(skillId)
    return skill ? skill.prerequisiteSkillIds.every(isSkillMastered) : false
  }

  function isLessonUnlocked(lessonId: string): boolean {
    const lesson = getLesson(lessonId)
    return lesson ? lesson.prerequisiteSkillIds.every(isSkillMastered) : false
  }

  function getLessonState(lessonId: string): LessonState {
    const lesson = getLesson(lessonId)
    if (!lesson) {
      return 'locked'
    }

    if (lesson.skillIds.every(isSkillMastered)) {
      return 'mastered'
    }

    if (!isLessonUnlocked(lessonId)) {
      return 'locked'
    }

    if (lesson.skillIds.some((skillId) => getSkillProgressRecord(skillId).state === 'learning')) {
      return 'learning'
    }

    return 'ready'
  }

  function initializeSkillRecords(): void {
    allSkills.forEach((skill) => {
      getSkillProgressRecord(skill.id)
    })
  }

  initializeSkillRecords()

  const targetLessonIds = computed(() =>
    progressState.targetLessonIds.filter((lessonId) => getLesson(lessonId)),
  )
  const targetLessons = computed(() =>
    targetLessonIds.value
      .map((lessonId) => getLesson(lessonId))
      .filter((lesson): lesson is NonNullable<typeof lesson> => lesson !== undefined),
  )
  // Keep the queue order in the existing backup field. A course always
  // contributes a single turn, regardless of how many lessons it contains.
  const selectedPaths = computed(() => {
    const groups = new Map<string, string[]>()
    for (const id of targetLessonIds.value) {
      const courseId = catalog.getLessonModule(id)?.courseId
      if (!courseId) continue
      const group = groups.get(courseId) ?? []
      group.push(id)
      groups.set(courseId, group)
    }
    return [...groups].map(([courseId, targets]) => ({
      courseId,
      targets,
      ids: getLessonStudyOrder(targets),
    }))
  })
  function rotateAfter(lessonId: string) {
    const groups = selectedPaths.value
    if (groups.length < 2) return
    const served = groups.find((group) => group.ids.includes(lessonId))
    if (served)
      progressState.targetLessonIds = [
        ...groups.filter((group) => group !== served).flatMap((group) => group.targets),
        ...served.targets,
      ]
  }

  const targetPathLessonIds = computed(() => getLessonStudyOrder(targetLessonIds.value))
  const targetPathLessons = computed(() =>
    targetPathLessonIds.value
      .map((lessonId) => getLesson(lessonId))
      .filter((lesson): lesson is NonNullable<typeof lesson> => lesson !== undefined),
  )

  const masteredSkillCount = computed(
    () => allSkills.filter((skill) => isSkillMastered(skill.id)).length,
  )

  const completedLessonCount = computed(
    () => allLessons.filter((lesson) => getLessonState(lesson.id) === 'mastered').length,
  )

  const completionPercentage = computed(() =>
    allSkills.length === 0 ? 0 : Math.round((masteredSkillCount.value / allSkills.length) * 100),
  )

  const targetPathCompletedLessonCount = computed(
    () =>
      targetPathLessons.value.filter((lesson) => getLessonState(lesson.id) === 'mastered').length,
  )

  const targetPathTotalLessonCount = computed(() => targetPathLessons.value.length)

  const targetPathCompletionPercentage = computed(() =>
    targetPathTotalLessonCount.value === 0
      ? 0
      : Math.round((targetPathCompletedLessonCount.value / targetPathTotalLessonCount.value) * 100),
  )

  function setTargetLesson(lessonId: string): void {
    if (!getLesson(lessonId) || progressState.targetLessonIds.includes(lessonId)) {
      return
    }

    progressState.targetLessonIds.push(lessonId)
    persist()
  }

  function setLearningGoal(lessonIds: readonly string[]): void {
    progressState.targetLessonIds = [...new Set(lessonIds.filter((id) => getLesson(id)))]
    persist()
  }

  function toggleSelection(ids: string[]) {
    const removing = ids.every(isTargetLesson)
    setLearningGoal(
      removing
        ? targetLessonIds.value.filter((id) => !ids.includes(id))
        : [...targetLessonIds.value, ...ids],
    )
  }

  function removeTargetLesson(lessonId: string): void {
    progressState.targetLessonIds = progressState.targetLessonIds.filter(
      (targetLessonId) => targetLessonId !== lessonId,
    )
    persist()
  }

  const selectedModules = computed(() =>
    (progressState.selectedModules ?? []).flatMap((id) => modules.get(id) ?? []),
  )

  // An empty explicit selection is the unrestricted plan. The learner can
  // focus it by adding a course or program without writing thousands of IDs.
  const hasExplicitSelection = computed(
    () => targetLessonIds.value.length > 0 || selectedModules.value.length > 0,
  )

  const learner = {
    catalog,
    progress: {
      progressState,
      hasExplicitSelection,
      selectedPaths,
      selectedModules,
      getLessonState,
    },
  }

  function programSelection(fieldId: string) {
    const field = catalog.getTrack(fieldId)
    if (!field) return { lessons: [], modules: [], total: 0, selected: 0, all: false }
    const courseLessons = catalog
      .getTrackCourses(fieldId)
      .map((course) => catalog.getOrderedCourseLessons(course.id).map((lesson) => lesson.id))
      .filter((ids) => ids.length > 0)
    const lessons = [...new Set(courseLessons.flat())]
    const courseModules = [...modules.values()]
      .filter((m) => m.fieldId === fieldId)
      .map((m) => m.id)
    const chosenLessons = new Set(targetLessonIds.value)
    const chosenModules = new Set(progressState.selectedModules)
    const total = courseLessons.length + courseModules.length
    const selected =
      courseLessons.filter((ids) => ids.every((id) => chosenLessons.has(id))).length +
      courseModules.filter((id) => chosenModules.has(id)).length
    return {
      lessons,
      modules: courseModules,
      total,
      selected,
      all: total > 0 && selected === total,
    }
  }

  // Add or remove all listed courses in a program atomically. Shared courses
  // are a single selection; the same lesson is never counted or studied twice.
  function toggleProgram(fieldId: string) {
    const plan = programSelection(fieldId)
    if (!plan.total) return
    const lessons = new Set(targetLessonIds.value)
    const chosenModules = new Set(progressState.selectedModules)
    for (const id of plan.lessons) {
      if (plan.all) lessons.delete(id)
      else lessons.add(id)
    }
    for (const id of plan.modules) {
      if (plan.all) chosenModules.delete(id)
      else chosenModules.add(id)
    }
    progressState.targetLessonIds = [...lessons]
    progressState.selectedModules = [...chosenModules]
    persist()
  }

  // Include the complete path only on request. Standalone study and read-only
  // browsing remain available to people who already know the material.
  function addCoursePath(id: string) {
    if (!modules.has(id)) return
    const visited = new Set<string>()
    const selected = new Set(progressState.selectedModules)
    const lessons = new Set(targetLessonIds.value)
    function add(key: string) {
      if (visited.has(key)) return
      visited.add(key)
      const entry = modules.get(key)
      if (!entry) {
        for (const lesson of catalog.getOrderedCourseLessons(key)) lessons.add(lesson.id)
        return
      }
      entry.requires.forEach(add)
      selected.add(key)
    }
    add(id)
    progressState.targetLessonIds = [...lessons]
    progressState.selectedModules = [...selected]
    persist()
  }

  function toggleModule(id: string) {
    if (!modules.has(id)) return
    const selected = new Set(progressState.selectedModules)
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    progressState.selectedModules = [...selected]
    persist()
  }

  function completeModule(id: string) {
    if (!modules.has(id) || progressState.completedModules?.includes(id)) return
    ;(progressState.completedModules ??= []).push(id)
    remember('module:' + id)
    recordCourseActivity()
  }

  /** A small lesson also counts once the learner has solved the lesson at the end of its row. */
  function isUnitSolved(key: string) {
    const row = solvedRows(progressState.solvedUnits).get(rowKey(key))
    if (row?.whole) return true
    if (isBaseLesson(key) && getLessonState(rowKey(key).split(':')[1]!) === 'mastered') return true
    return row?.steps.has(key.slice(key.indexOf(':') + 1)) ?? false
  }

  /** Whether the learner has gone through all small lessons in front of the last one. An older topic has none. */
  function isTaught(key: string) {
    const steps = solvedRows(progressState.solvedUnits).get(key)?.steps.size ?? 0
    return steps + 1 >= (catalog.getRow(key)?.size ?? 1)
  }

  /** A solved lesson gets a date on the next day. Who solves the last lesson of a row needs none of its small ones again. */
  function remember(key: string, at = Date.now()) {
    const ideas = (progressState.ideas ??= {})
    const idea = ideas[key]
    if (!idea || idea.assumed) visit(learner, key)
    // Somebody can still learn a topic that they have skipped.
    if (idea?.assumed) delete ideas[key]
    else if (idea?.skipped && isTaught(key)) delete idea.skipped
    ideas[key] ??= learned(undefined, at)
    for (const [name, idea] of Object.entries(ideas))
      if (idea.again && (name === key || rowKey(name) === key)) ideas[name] = learned(idea, at)
    comesFirst(key, false)
  }

  /** The latest topic that has to come before everything else stands at the end of the list. */
  function comesFirst(key: string, first = true) {
    const others = progressState.first?.filter((row) => row !== key) ?? []
    progressState.first = first ? [...others, key] : others
  }

  function solveUnit(courseId: string, unitId: string) {
    const key = courseId + ':' + unitId
    if (!isUnit(key)) return
    const solved = (progressState.solvedUnits ??= [])
    if (!solved.includes(key)) solved.push(key)
    remember(key)
    recordCourseActivity(isBaseLesson(key) ? 'lesson' : 'module')
  }

  /** The learner has solved the problem of this lesson or topic without taking it. So the next question can wait. */
  function knew(key: string, at = Date.now()) {
    const { [key]: idea, ...others } = progressState.ideas ?? {}
    if (!idea) return
    const topic = rowKey(key) === key
    progressState.ideas![key] = { ...known(others, at), ...(topic && { skipped: true }) }
    persist()
  }

  /** This topic counts as known, although the learner has not learned it here. */
  function skipTopic(key: string, idea: Idea) {
    ;(progressState.ideas ??= {})[key] = idea
    comesFirst(key, false)
    if (!isBaseLesson(key)) (progressState.solvedUnits ??= []).push(key)
    else
      for (const id of getLesson(key.split(':')[1]!)?.skillIds ?? [])
        Object.assign(getSkillProgressRecord(id), {
          state: 'mastered',
          masteryAchievedAt: new Date(idea.last).toISOString(),
        })
    persist()
  }

  /**
   * The learner starts later in a course. These topics count as known, and so does everything that they build on. `tried`
   * tells which problems about them the learner has solved or missed before.
   */
  function skipTopics(
    keys: readonly string[],
    tried?: ReadonlyMap<string, boolean>,
    at = Date.now(),
  ) {
    const base = getLessonStudyOrder(
      keys.filter(isBaseLesson).map((key) => key.split(':')[1]!),
    ).map((id) => catalog.getLessonModule(id)?.courseId + ':' + id)
    for (const key of [...base, ...keys.filter((key) => !isBaseLesson(key))]) {
      if (isUnitSolved(key)) continue
      const right = tried?.get(key)
      // After a miss the check brings another problem.
      skipTopic(
        key,
        right
          ? { ...known(progressState.ideas ?? {}, at, 1), skipped: true }
          : assumed(at, right === false ? 2 : 0),
      )
    }
  }

  /**
   * The learner has looked for their place in a course. They skip these topics and want to start at `topic`. `goal` is the
   * course that they are on the way to.
   */
  function startAt(
    course: string,
    skipped: readonly string[],
    tried: ReadonlyMap<string, boolean>,
    topic?: string,
    goal = course,
  ) {
    progressState.placed = [...new Set([...(progressState.placed ?? []), course])]
    skipTopics(skipped, tried)
    settle(progressState, goal)
    if (topic) comesFirst(topic)
    persist()
  }

  /** The learner does not know a skipped topic after all. Now it comes like any other topic, but before all of them. */
  function openTopic(key: string) {
    delete progressState.ideas?.[key]
    comesFirst(key)
    if (!isBaseLesson(key))
      progressState.solvedUnits = progressState.solvedUnits?.filter((unit) => unit !== key)
    else
      for (const id of getLesson(key.split(':')[1]!)?.skillIds ?? [])
        progressState.skillProgress[id] = { ...createDefaultSkillProgress(), state: 'learning' }
  }

  /**
   * The first answer to a question about an earlier lesson. After a miss with `again` the lesson itself comes back, and with
   * `open` the learner goes through the whole topic that they have skipped.
   */
  function answerIdea(
    key: string,
    right: boolean,
    at = Date.now(),
    miss: { again?: boolean; open?: boolean } = {},
  ) {
    const idea = progressState.ideas?.[key]
    if (!idea) return
    // A miss in a topic that nobody has taught yet says nothing about the memory.
    if (idea.due <= at && !idea.assumed)
      progressState.tries = ((progressState.tries ?? '') + Number(right)).slice(-100)
    if (!right && (idea.assumed || miss.open)) openTopic(key)
    else
      progressState.ideas![key] = {
        ...answered(idea, right, at),
        ...(miss.again && !right ? { again: true } : {}),
      }
    markActiveDay(at)
    persist()
  }

  /**
   * The learner practises a lesson of their own accord. A right answer shows little before the date has come. After a miss the next
   * question comes tomorrow at the latest, but nothing ends a rest.
   */
  function practiseIdea(key: string, right: boolean, at = Date.now()) {
    const idea = progressState.ideas?.[key]
    if (idea && (idea.due <= at || (!right && idea.due > morning(at, 1) && !rests(idea)))) {
      progressState.ideas![key] = { ...idea, due: Math.min(idea.due, at) }
      return answerIdea(key, right, at)
    }
    markActiveDay(at)
    persist()
  }

  function keepRound(round: Round) {
    progressState.round = round
    persist()
  }

  function recordCourseActivity(format: 'module' | 'lesson' = 'module') {
    progressState.lastStudyFormat = format
    markActiveDay()
    persist()
  }

  function clearTargetLessons(): void {
    progressState.selectedModules = []
    progressState.targetLessonIds = []
    persist()
  }

  function isTargetLesson(lessonId: string): boolean {
    return progressState.targetLessonIds.includes(lessonId)
  }

  function touchLesson(lessonId: string): void {
    progressState.lastLessonId = lessonId
    persist()
  }

  function recordEvidence(
    item: Pick<LearningEvidence, 'itemId' | 'skillId' | 'correct'>,
    kind: LearningEvidence['kind'],
    assisted = false,
    save = true,
  ) {
    const history = (progressState.evidence ??= [])
    const at = Date.now()
    markActiveDay(at)
    const previous = [...history].reverse().find((e) => e.itemId === item.itemId)
    const skill = getSkillProgressRecord(item.skillId)
    const last = skill.lastAssessedAt ? Date.parse(skill.lastAssessedAt) : null
    const elapsedMs = last === null ? null : Math.max(0, at - last)
    const retry = !!previous && at - previous.at < 86400000
    history.push({
      itemId: item.itemId,
      skillId: item.skillId,
      correct: item.correct,
      kind,
      at,
      elapsedMs,
      retry,
      assisted,
    })
    if (history.length > 2000) history.splice(0, history.length - 2000)
    if (save) persist()
  }

  function completeAssessment(assessmentId: string, result: AssessmentRunResult): void {
    const assessment = getAssessment(assessmentId)
    if (!assessment) {
      return
    }

    if (assessment.type === 'lesson-check') {
      // The proof is a right answer to so many different questions. A miss in between takes nothing away.
      const known = new Map(assessment.items.map((item) => [item.id, item.skillId]))
      const right = result.itemResults.filter(
        (item) => item.correct && known.get(item.itemId) === item.skillId,
      )
      if (
        result.passed &&
        new Set(right.map((item) => item.itemId)).size < assessment.passRule.minCorrect
      )
        return
      if (assessment.lessonId && !isLessonUnlocked(assessment.lessonId)) return
    }

    const previous = progressState.assessmentProgress[assessmentId]
    const firstPassingAttempt = !previous?.passed && result.passed

    progressState.assessmentProgress[assessmentId] = {
      attempts: (previous?.attempts ?? 0) + 1,
      lastScore: result.correctCount,
      passed: result.passed,
      lastAttemptedAt: new Date().toISOString(),
    }

    result.itemResults.forEach((itemResult) => {
      if (itemResult.correct) {
        getSkillProgressRecord(itemResult.skillId).lastAssessedAt = new Date().toISOString()
      }
    })

    if (assessment.type === 'diagnostic') {
      progressState.diagnosticCompleted = true

      result.itemResults.forEach((itemResult) => {
        if (itemResult.correct) {
          if (!isSkillMastered(itemResult.skillId)) markSkillMastered(itemResult.skillId)
        }
      })

      if (!previous) {
        addXp(xpConfig.events.diagnosticComplete)
      }

      markActiveDay()
      persist()
      return
    }

    if (assessment.type === 'lesson-check') {
      if (assessment.lessonId) {
        progressState.lastLessonId = assessment.lessonId
      }

      if (result.passed) {
        if (firstPassingAttempt) {
          addXp(xpConfig.events.lessonComplete)
        }

        progressState.lastStudyFormat = 'lesson'
        if (assessment.lessonId) rotateAfter(assessment.lessonId)
        assessment.skillIds.forEach((skillId) => {
          markSkillMastered(skillId)
        })
      } else {
        assessment.skillIds.forEach((skillId) => {
          markSkillLearning(skillId)
        })
      }

      markActiveDay()
      persist()
      return
    }
  }

  function skipDiagnostic(): void {
    progressState.diagnosticSkipped = true
    persist()
  }

  function resetProgress(): void {
    progressState.evidence = []
    progressState.days = {}
    progressState.xp = 0
    progressState.streak = 0
    progressState.lastActiveDate = null
    progressState.lastLessonId = null
    progressState.targetLessonIds = []
    progressState.selectedModules = []
    progressState.completedModules = []
    progressState.solvedUnits = []
    progressState.unitReviews = {}
    progressState.ideas = {}
    delete progressState.round
    delete progressState.tries
    delete progressState.placed
    delete progressState.homes
    delete progressState.look
    delete progressState.first
    delete progressState.dailyLesson
    delete progressState.dailyLessonGoal
    delete progressState.lastStudyFormat
    progressState.diagnosticCompleted = false
    progressState.diagnosticSkipped = false
    progressState.skillProgress = {}
    progressState.assessmentProgress = {}
    initializeSkillRecords()
    persist()
  }

  return {
    progressState,
    reload,
    completionPercentage,
    targetLessonIds,
    targetLessons,
    targetPathLessonIds,
    targetPathLessons,
    targetPathCompletedLessonCount,
    targetPathTotalLessonCount,
    targetPathCompletionPercentage,
    completedLessonCount,
    masteredSkillCount,
    setTargetLesson,
    setLearningGoal,
    toggleSelection,
    selectedPaths,
    selectedModules,
    hasExplicitSelection,
    toggleModule,
    programSelection,
    toggleProgram,
    addCoursePath,
    completeModule,
    isUnitSolved,
    solveUnit,
    knew,
    skipTopic,
    skipTopics,
    startAt,
    answerIdea,
    practiseIdea,
    keepRound,
    removeTargetLesson,
    clearTargetLessons,
    isTargetLesson,
    touchLesson,
    recordEvidence,
    completeAssessment,
    skipDiagnostic,
    resetProgress,
    isSkillMastered,
    isSkillUnlocked,
    isLessonUnlocked,
    getLessonState,
  }
}
