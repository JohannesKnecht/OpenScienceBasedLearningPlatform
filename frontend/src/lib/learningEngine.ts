import { scheduleRetrieval, type FlashcardSchedule } from './flashcardEngine'
import { computed, reactive, toRaw } from 'vue'
import { t } from './language'
import { rowKey, solvedRows } from './smallLessons'
import {
  activityWindow,
  countActivity,
  fromEvidence,
  localDate,
  type ActivityHistory,
} from './activity'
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
  evidence?: LearningEvidence[]
  dailyActivity?: ActivityHistory
  xp: number
  streak: number
  lastActiveDate: string | null
  lastLessonId: string | null
  targetLessonIds: string[]
  selectedModules?: string[]
  completedModules?: string[]
  solvedUnits?: string[]
  unitReviews?: FlashcardSchedule
  dailyLessonGoal?: number
  dailyLesson?: { date: string; key: string; completedBefore?: number }
  lastStudyFormat?: 'module' | 'lesson'
  diagnosticCompleted: boolean
  diagnosticSkipped: boolean
  skillProgress: Record<string, SkillProgress>
  assessmentProgress: Record<string, AssessmentProgress>
}

export const maxDailyLessons = 30

function lessonGoal(value: unknown, usual: number): number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= maxDailyLessons
    ? value
    : usual
}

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
}

export function browserLearningPersistence(
  storage: () => Storage = () => window.localStorage,
  key = STORAGE_KEY,
): LearningPersistence {
  let memory: LearningProgress | null = null
  return {
    load() {
      try {
        const source = storage()
        const raw = source.getItem(key) ?? (key === STORAGE_KEY ? source.getItem(LEGACY_KEY) : null)
        return raw ? (JSON.parse(raw) as Partial<LearningProgress>) : memory
      } catch {
        return memory
      }
    },
    save(snapshot) {
      memory = snapshot
      try {
        storage().setItem(key, JSON.stringify(snapshot))
      } catch {
        /* local browser storage may be unavailable */
      }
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
    getReviewForSkill,
    getReviewAssessmentForSkill,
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
    const parsed = structuredClone(stored)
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
      dailyActivity: parsed.dailyActivity ?? fromEvidence(parsed.evidence ?? [], Date.now()),
      targetLessonIds: parsed.targetLessonIds?.filter((id) => getLesson(id)) ?? [],
      skillProgress: parsed.skillProgress ?? {},
      assessmentProgress,
    }
  }

  const progressState = reactive<LearningProgress>(loadProgress())

  function persist(): void {
    persistence.save(JSON.parse(JSON.stringify(toRaw(progressState))) as LearningProgress)
  }

  function getSkillProgressRecord(skillId: string): SkillProgress {
    if (!progressState.skillProgress[skillId]) {
      progressState.skillProgress[skillId] = createDefaultSkillProgress()
    }

    return progressState.skillProgress[skillId]
  }

  function recentActivity(days = 7, now = Date.now()) {
    return activityWindow(progressState.dailyActivity ?? {}, days, now)
  }

  function setDailyLessonGoal(value: number) {
    if (lessonGoal(value, -1) < 0) throw new RangeError('Invalid daily lesson goal')
    progressState.dailyLessonGoal = value
    persist()
  }

  // Existing backups only have a date and a key. Count a lesson once, when
  // its assessment is passed, the exercise is saved or the case is completed.
  // Revealing its cards or reopening it does not advance the count.
  function dailyPlan(at = Date.now()) {
    const goal = lessonGoal(progressState.dailyLessonGoal, usualGoal.value)
    const day = progressState.dailyLesson
    if (!day || day.date !== localDate(at))
      return { goal, completed: 0, current: undefined, remaining: goal }

    const prior = day.completedBefore ?? 0
    const key = day.key
    const finished = key.startsWith('lesson:')
      ? getLessonState(key.slice(7)) === 'mastered'
      : key.startsWith('unit:')
        ? isUnitSolved(key.slice(5))
        : key.startsWith('module:') && progressState.completedModules?.includes(key.slice(7))
    const completed = prior + Number(!!finished)
    return {
      goal,
      completed,
      current: finished ? undefined : key,
      remaining: Math.max(0, goal - completed),
    }
  }

  function startDailyLesson(key: string, at = Date.now(), replaceUnselected = false) {
    const { remaining, current, completed } = dailyPlan(at)
    if (!remaining || (current && !replaceUnselected)) return
    progressState.dailyLesson = {
      date: localDate(at),
      key,
      ...(completed ? { completedBefore: completed } : {}),
    }
    persist()
  }

  function recordCardRating(at = Date.now()): void {
    countActivity((progressState.dailyActivity ??= {}), at, 'cards')
    markActiveDay(at)
    persist()
  }

  function markActiveDay(at = Date.now()): void {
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

  function scheduleReview(skillId: string, multiplier = 1): void {
    const review = getReviewForSkill(skillId)
    const record = getSkillProgressRecord(skillId)
    const intervalDays = Math.max(1, Math.round((review?.initialIntervalDays ?? 2) * multiplier))
    const dueDate = new Date()
    dueDate.setDate(dueDate.getDate() + intervalDays)
    record.reviewDueAt = dueDate.toISOString()
  }

  function markSkillMastered(skillId: string): void {
    const record = getSkillProgressRecord(skillId)
    const wasMastered = record.state === 'mastered'

    record.state = 'mastered'
    record.masteryAchievedAt = new Date().toISOString()
    record.lastAssessedAt = new Date().toISOString()
    record.masteryCount += 1
    scheduleReview(skillId, 1 + record.reviewCount)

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

  const entryAssessment = primaryEntryAssessment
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

  function reviewsDueAt(now: number): string[] {
    return allSkills
      .filter((skill) => {
        const record = getSkillProgressRecord(skill.id)
        return record.reviewDueAt !== null && new Date(record.reviewDueAt).getTime() <= now
      })
      .map((skill) => skill.id)
  }

  const dueReviewSkillIds = computed(() => reviewsDueAt(Date.now()))

  const dueReviewAssessments = computed(() =>
    dueReviewSkillIds.value.map((skillId) => getReviewAssessmentForSkill(skillId)).filter(Boolean),
  )

  const continueLesson = computed(() => {
    if (progressState.lastLessonId) {
      return getLesson(progressState.lastLessonId) ?? null
    }

    return (
      allLessons.find((lesson) => getLessonState(lesson.id) === 'ready') ?? allLessons[0] ?? null
    )
  })

  const nextRecommendedAction = computed(() => {
    if (dueReviewAssessments.value.length > 0) {
      return {
        type: 'review' as const,
        title: t('Review is due'),
        description:
          dueReviewAssessments.value.length === 1
            ? t('1 skill review are ready.')
            : t('{n} skill reviews are ready.', { n: dueReviewAssessments.value.length }),
        route: '/learn',
      }
    }

    if (targetLessonIds.value.length === 0) {
      return {
        type: 'target' as const,
        title: t('Choose target lessons'),
        description: t(
          'Pick one or more lesson nodes from the graph so the system can build a path toward them.',
        ),
        route: '/graph',
      }
    }

    if (!progressState.diagnosticCompleted && !progressState.diagnosticSkipped && entryAssessment) {
      return {
        type: 'diagnostic' as const,
        title: t('Run the entry diagnostic'),
        description: t('Place the learner before working toward the selected target nodes.'),
        route: '/diagnostic',
      }
    }

    const nextTargetLesson = targetPathLessons.value.find((lesson) => {
      const state = getLessonState(lesson.id)
      return state === 'ready' || state === 'learning'
    })

    if (nextTargetLesson) {
      return {
        type: 'lesson' as const,
        title: nextTargetLesson.title,
        description: nextTargetLesson.summary,
        route: `/learn/${nextTargetLesson.id}`,
      }
    }

    if (targetPathLessons.value.length > 0) {
      return {
        type: 'complete' as const,
        title: t('Target path completed'),
        description: t(
          'All lessons required for the selected target nodes are mastered. Pick another target to continue.',
        ),
        route: '/graph',
      }
    }

    const nextLesson = allLessons.find((lesson) => {
      const state = getLessonState(lesson.id)
      return state === 'ready' || state === 'learning'
    })

    if (nextLesson) {
      return {
        type: 'lesson' as const,
        title: nextLesson.title,
        description: nextLesson.summary,
        route: `/learn/${nextLesson.id}`,
      }
    }

    return {
      type: 'complete' as const,
      title: t('All available lessons completed'),
      description: t(
        'Keep reviews clear to retain the mastered skills, or add more lesson nodes to the curriculum.',
      ),
      route: '/learn',
    }
  })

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

  // A small lesson takes a few minutes, an older one takes a quarter of an hour.
  const usualGoal = computed(() => {
    const units = selectedModules.value.flatMap((course) => course.units ?? [])
    const rows = hasExplicitSelection.value ? [...targetLessons.value, ...units] : allLessons
    return rows.some((row) => row.size) ? 3 : 1
  })

  // An empty explicit selection is the unrestricted plan. The learner can
  // focus it by adding a course or program without writing thousands of IDs.
  const hasExplicitSelection = computed(
    () => targetLessonIds.value.length > 0 || selectedModules.value.length > 0,
  )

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
    recordCourseActivity()
  }

  /** A small lesson also counts once the learner has solved the lesson at the end of its row. */
  function isUnitSolved(key: string) {
    const row = solvedRows(progressState.solvedUnits).get(rowKey(key))
    if (row?.whole) return true
    if (isBaseLesson(key) && getLessonState(rowKey(key).split(':')[1]!) === 'mastered') return true
    return row?.steps.has(key.slice(key.indexOf(':') + 1)) ?? false
  }

  function solveUnit(courseId: string, unitId: string, assisted = false) {
    const key = courseId + ':' + unitId
    if (!isUnit(key) || progressState.solvedUnits?.includes(key)) return
    ;(progressState.solvedUnits ??= []).push(key)
    progressState.unitReviews = scheduleRetrieval(
      progressState.unitReviews ?? {},
      key,
      assisted ? 'again' : 'good',
      Date.now(),
    )
    recordCourseActivity(isBaseLesson(key) ? 'lesson' : 'module')
  }

  function reviewUnit(key: string, correct: boolean, at = Date.now()) {
    const schedule = progressState.unitReviews
    if (!isUnit(key) || !schedule?.[key] || schedule[key].dueAt > at) return
    progressState.unitReviews = scheduleRetrieval(schedule, key, correct ? 'good' : 'again', at)
    countActivity((progressState.dailyActivity ??= {}), at, 'answers')
    markActiveDay(at)
    persist()
  }

  function recordCourseActivity(format: 'module' | 'lesson' = 'module') {
    progressState.lastStudyFormat = format
    const at = Date.now()
    countActivity((progressState.dailyActivity ??= {}), at, 'answers')
    markActiveDay(at)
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
    countActivity((progressState.dailyActivity ??= {}), at, 'answers')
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
      const required = assessment.passRule.minCorrect
      const proof = result.itemResults.slice(-required)
      const known = new Map(assessment.items.map((item) => [item.id, item.skillId]))
      if (
        result.passed &&
        (proof.length !== required ||
          new Set(proof.map((item) => item.itemId)).size !== required ||
          !proof.every((item) => item.correct && known.get(item.itemId) === item.skillId))
      )
        return
      if (assessment.lessonId && !isLessonUnlocked(assessment.lessonId)) return
    }

    if (assessment.type === 'review') {
      for (const row of result.itemResults) {
        recordEvidence(
          row,
          row.itemId === assessment.application?.id ? 'application' : 'review',
          false,
          false,
        )
      }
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

    if (assessment.type === 'review') {
      if (result.passed) {
        assessment.skillIds.forEach((skillId) => {
          const record = getSkillProgressRecord(skillId)
          record.state = 'mastered'
          record.reviewCount += 1
          record.lastAssessedAt = new Date().toISOString()
          scheduleReview(skillId, 1 + record.reviewCount)
        })

        addXp(xpConfig.events.reviewSuccess * assessment.skillIds.length)
      } else {
        assessment.skillIds.forEach((skillId) => {
          const record = getSkillProgressRecord(skillId)
          record.state = 'learning'
          record.reviewDueAt = new Date().toISOString()
          record.lastAssessedAt = new Date().toISOString()
        })
      }

      markActiveDay()
      persist()
    }
  }

  function skipDiagnostic(): void {
    progressState.diagnosticSkipped = true
    persist()
  }

  function postponeReview(skillId: string): void {
    if (!getReviewForSkill(skillId) || !getSkillProgressRecord(skillId).reviewDueAt) return
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    getSkillProgressRecord(skillId).reviewDueAt = tomorrow.toISOString()
    persist()
  }

  function resetProgress(): void {
    progressState.evidence = []
    progressState.dailyActivity = {}
    progressState.xp = 0
    progressState.streak = 0
    progressState.lastActiveDate = null
    progressState.lastLessonId = null
    progressState.targetLessonIds = []
    progressState.selectedModules = []
    progressState.completedModules = []
    progressState.solvedUnits = []
    progressState.unitReviews = {}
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
    dueReviewSkillIds,
    reviewsDueAt,
    dueReviewAssessments,
    continueLesson,
    nextRecommendedAction,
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
    reviewUnit,
    removeTargetLesson,
    clearTargetLessons,
    isTargetLesson,
    touchLesson,
    recordEvidence,
    dailyPlan,
    setDailyLessonGoal,
    startDailyLesson,
    recordCardRating,
    recentActivity,
    completeAssessment,
    skipDiagnostic,
    postponeReview,
    resetProgress,
    isSkillMastered,
    isSkillUnlocked,
    isLessonUnlocked,
    getLessonState,
  }
}
