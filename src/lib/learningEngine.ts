import { maxCatalogLessons } from './catalogLimits.ts'
import type { FlashcardSchedule } from './flashcardEngine'
import { isCoursePlacementResult } from './coursePlacement'
import { previousPlace } from './place'
import { computed, reactive, toRaw } from 'vue'
import { settle, visit, wayTo, type Home } from './goals'
import {
  answered,
  assumed,
  known,
  learned,
  marked,
  morning,
  rests,
  type Idea,
  type Ideas,
} from './memory'
import type { Round } from './round'
import type { ContentLoader } from './remote'
import { rowKey, solvedRows, solvedSteps } from './smallLessons'
import { daysOf, localDate, withDay, type Days, type OlderDays } from './days'
import type { CurriculumCatalog } from '../runtime/catalog'
import type { AssessmentRunResult, LessonState, SkillState } from '../runtime/model'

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

  used?: number
  evidence?: LearningEvidence[]
  days?: Days

  dailyActivity?: OlderDays
  xp: number
  lastActiveDate: string | null

  streak?: number

  lastLessonId?: string | null
  targetLessonIds: string[]
  selectedModules?: string[]
  completedModules?: string[]
  solvedUnits?: string[]

  ideas?: Ideas
  round?: Round

  tries?: string

  placed?: string[]
  placement?: { digest: string; ids: string[] }
  coursePlacement?: string[]

  homes?: Home[]

  look?: Home

  first?: string[]

  unitReviews?: FlashcardSchedule
  openedLessons?: Record<string, string>
  dailyLessonGoal?: number
  // Legacy backups keep the last opened lesson. Its date is never an access criterion.
  dailyLesson?: { date: string; key: string; completedBefore?: number }
  lastStudyFormat?: 'module' | 'lesson'
  diagnosticCompleted: boolean
  diagnosticSkipped: boolean
  skillProgress: Record<string, SkillProgress>
  assessmentProgress: Record<string, AssessmentProgress>
}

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
  lastActiveDate: null,
  targetLessonIds: [],
  diagnosticCompleted: false,
  diagnosticSkipped: false,
  skillProgress: {},
  assessmentProgress: {},
}

export interface LearningPersistence {
  load(): Partial<LearningProgress> | null
  save(snapshot: LearningProgress): void | boolean
  changed?(): boolean

  watch?(changed: () => void): void
}

export function currentProgress<T extends Partial<LearningProgress>>(record: T) {
  const copy = { ...record }
  delete copy.streak
  delete copy.lastLessonId
  return copy
}

const mostUnknown = 5_000

const isId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= 256 && !(id in Object.prototype)

export function recordedSkills(skills: LearningProgress['skillProgress']) {
  return Object.fromEntries(
    Object.entries(skills).filter(
      ([, s]) =>
        s.state !== 'not_started' ||
        s.lastAssessedAt ||
        s.reviewDueAt ||
        s.masteryAchievedAt ||
        s.reviewCount ||
        s.masteryCount,
    ),
  )
}

export function browserLearningPersistence(
  storage: () => Storage = () => window.localStorage,
  key = STORAGE_KEY,
  validate?: (input: unknown) => Partial<LearningProgress>,
  onFailure?: () => void,
): LearningPersistence {
  let readOnly = false
  let memory: LearningProgress | null = null

  let seen: string | null = null
  return {
    load() {
      try {
        const source = storage()
        seen = source.getItem(key)
        const raw = seen ?? (key === STORAGE_KEY ? source.getItem(LEGACY_KEY) : null)
        if (raw === null) return memory
        const input: unknown = JSON.parse(raw)
        return validate ? validate(input) : input as Partial<LearningProgress>
      } catch {
        readOnly = true
        onFailure?.()
        return memory
      }
    },
    changed() {
      try {
        return storage().getItem(key) !== seen
      } catch {
        return true
      }
    },
    save(snapshot) {
      const current = {
        ...currentProgress(snapshot),
        skillProgress: recordedSkills(snapshot.skillProgress),
      }
      if (readOnly) return false
      try {
        const text = JSON.stringify(current)
        if (storage().getItem(key) !== seen) throw Error()
        storage().setItem(key, text)
        memory = current
        seen = text
        return true
      } catch {
        readOnly = true
        onFailure?.()
        return false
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

      window.addEventListener('pageshow', look)
      document.addEventListener('visibilitychange', look)
    },
  }
}

export function createLearningProgress(
  catalog: CurriculumCatalog,
  persistence: LearningPersistence,
  trackOpenings = false,
  session?: { active: boolean; begin(): void },
  placement?: Pick<ContentLoader, 'placementDigest' | 'acceptsPlacement' | 'state'>,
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

  const isModule = (id: string) => modules.has(id)
  const isBaseLesson = (key: string) => !modules.has(key.split(':')[0]!)

  function isUnit(key: string) {
    const row = catalog.getRow(rowKey(key))
    return !!row && (rowKey(key) === key ? !isBaseLesson(key) : !!row.size)
  }

  function kept(ids: unknown, isKnown: (id: string) => boolean) {
    const all = [...new Set(Array.isArray(ids) ? ids.filter(isId) : [])]
    const old = new Set(all.filter((id) => !isKnown(id)).slice(0, -mostUnknown))
    return all.filter((id) => !old.has(id))
  }
  const withoutUnknown = (ids: readonly string[]) => ids.filter((id) => getLesson(id))
  const unknownTargets = () => progressState.targetLessonIds.filter((id) => !getLesson(id))

  function solvedIn({ solvedUnits, ideas = {} }: Partial<LearningProgress>) {

    const isTopic = (key: string) => !!catalog.getRow(key) && !isUnit(key)
    const solved = kept(solvedUnits, isUnit).filter((key) => !isTopic(key))

    const lost = Object.keys(ideas).filter((key) => rowKey(key) !== key && isUnit(key))
    return [...lost.filter((key) => !solved.includes(key)), ...solved]
  }

  function loadProgress(): LearningProgress {
    const stored = session?.active === false ? null : persistence.load()
    if (!stored) return structuredClone(defaultProgress)
    const { dailyActivity, ...parsed } = currentProgress(structuredClone(stored))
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
      selectedModules: kept(parsed.selectedModules, isModule),
      completedModules: kept(parsed.completedModules, isModule),
      solvedUnits: solvedIn(parsed),
      days: daysIn({ ...parsed, dailyActivity }),
      targetLessonIds: kept(parsed.targetLessonIds, (id) => !!getLesson(id)),
      skillProgress: parsed.skillProgress ?? {},
      assessmentProgress,
    }
  }

  const progressState = reactive<LearningProgress>(loadProgress())

  function reload() {
    const saved = loadProgress()
    for (const key of Object.keys(progressState))
      delete progressState[key as keyof LearningProgress]
    Object.assign(progressState, saved)
    initializeSkillRecords()
  }

  function persist(changes: Partial<LearningProgress> = {}) {
    if (session?.active === false) return false
    const update = { ...changes, used: Date.now() }
    const snapshot = JSON.parse(JSON.stringify({ ...toRaw(progressState), ...update })) as LearningProgress
    if (persistence.save(snapshot) === false) return false
    Object.assign(progressState, update)
    return true
  }

  function getSkillProgressRecord(skillId: string): SkillProgress {
    if (!progressState.skillProgress[skillId]) {
      progressState.skillProgress[skillId] = createDefaultSkillProgress()
    }

    return progressState.skillProgress[skillId]
  }

  function markActiveDay(at = Date.now()): void {
    progressState.days = withDay(progressState.days, at)
    progressState.lastActiveDate = localDate(at)
  }

  function addXp(amount: number): void {
    progressState.xp += amount
  }

  function markSkillMastered(skillId: string): void {
    const record = getSkillProgressRecord(skillId)
    const wasMastered = isSkillMastered(skillId)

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
    const record = progressState.skillProgress[skillId]
    if (record?.state !== 'mastered') return false
    // Older placement flows could mark an untested topic as mastered.
    if (trackOpenings && !record.masteryCount) {
      const id = getSkill(skillId)?.lessonIds[0]
      const idea = id && progressState.ideas?.[catalog.getLessonModule(id)?.courseId + ':' + id]
      if (idea && (idea.assumed || idea.skipped)) return false
    }
    return true
  }

  function isSkillUnlocked(skillId: string): boolean {
    const skill = getSkill(skillId)
    return !!skill && (!trackOpenings || skill.lessonIds.some(isLessonUnlocked))
  }

  function published(id: string) {
    const lesson = getLesson(id)
    return !!lesson && lesson.metadata.status !== 'unpublished'
  }

  const placed = computed(() => {
    const entry = progressState.placement
    const fixed = entry && entry.digest === placement?.placementDigest ? entry.ids : []
    return new Set([...fixed, ...(progressState.coursePlacement ?? [])])
  })

  function isPlaced(id: string): boolean {
    return placed.value.has(id) && published(id)
  }

  function recordPlacement(ids: string[]): boolean {
    const digest = placement?.placementDigest
    if (session?.active === false || !digest || !ids.length || ids.length > 1500 ||
        !placement.acceptsPlacement(ids) || !ids.every(published)) return false
    const entry = progressState.placement
    const previous = new Set(entry?.digest === digest ? entry.ids : [])
    const combined = new Set([...previous, ...ids])
    if (combined.size > 1500) return false
    if (combined.size === previous.size) return true

    // Credit is independent of XP, review schedules and lesson completion.
    return persist({ placement: { digest, ids: [...combined] } })
  }

  function recordCoursePlacement(courseId: string, ids: readonly string[]): boolean {
    if (!placement || placement.state.readOnly || session?.active !== true ||
        !ids.length || !isCoursePlacementResult(ids)) return false
    if (!ids.every(id => {
      const lesson = getLesson(id)
      return lesson && published(id) && catalog.getLessonModule(id)?.courseId === courseId &&
        !!lesson.assessmentId && (getAssessment(lesson.assessmentId)?.items.length ?? 0) >= 2
    })) return false

    // Keep directly demonstrated placement separate from lesson completion and review history.
    const coursePlacement = [...new Set([...(progressState.coursePlacement ?? []), ...ids])]
    return coursePlacement.length <= maxCatalogLessons && persist({ coursePlacement })
  }

  function passed(id: string): boolean {
    const lesson = getLesson(id)
    return !!lesson && (!!progressState.assessmentProgress[lesson.assessmentId]?.passed ||
      (lesson.skillIds.length > 0 && lesson.skillIds.every(isSkillMastered)))
  }

  function isLessonKnown(id: string): boolean {
    return published(id) && (placed.value.has(id) || passed(id))
  }

  function isLessonUnlocked(id: string): boolean {
    return isLessonKnown(id) || (published(id) &&
      catalog.getLessonGraphNode(id)?.prerequisiteLessonIds.every(isLessonKnown) === true)
  }

  function canRecord(key: string) {
    if (session?.active === false) return false
    if (!trackOpenings) return true
    const lesson = catalog.getRow(key)
    return !!lesson && 'metadata' in lesson && isLessonUnlocked(lesson.id)
  }

  function canReview(key: string) {
    if (!trackOpenings) return true
    const idea = progressState.ideas?.[key]
    return canRecord(key) && !!idea && !idea.assumed &&
      (!idea.skipped || passed(catalog.getRow(key)!.id))
  }

  const prior = computed(() => trackOpenings && session?.active !== false ? previousPlace() : undefined)
  const solvedKeys = computed(() => new Set(progressState.solvedUnits))

  function hasOpened(key: string) {
    const id = key.split(':')[1]!
    const lesson = getLesson(id)
    if (!lesson || lesson.metadata.status === 'unpublished' ||
        catalog.getLessonModule(id)?.courseId + ':' + id !== key) return false
    const idea = progressState.ideas?.[key]
    return !!(progressState.openedLessons?.[key] || progressState.dailyLesson?.key === key ||
      key === prior.value || solvedKeys.value.has(key) || (idea && !idea.assumed) ||
      progressState.assessmentProgress[lesson.assessmentId]?.attempts ||
      lesson.skillIds.some(skill => getSkillProgressRecord(skill).state !== 'not_started'))
  }

  function access(id: string) {
    const lesson = getLesson(id)
    if (!lesson) return '1'
    if (lesson.metadata.status === 'unpublished') return 'unpublished'
    if (!isLessonUnlocked(id)) return 'prerequisite'
    if (trackOpenings && hasOpened(catalog.getLessonModule(id)?.courseId + ':' + id)) return 'open'
    return 'ready'
  }

  function recordOpening(key: string) {
    if (!canRecord(key)) return false
    if (!trackOpenings || hasOpened(key)) return true
    return persist({ openedLessons: { ...progressState.openedLessons, [key]: localDate(Date.now()) } })
  }

  function getLessonState(lessonId: string): LessonState {
    const lesson = getLesson(lessonId)
    if (!lesson || !isLessonUnlocked(lessonId)) {
      return 'locked'
    }

    if (passed(lessonId)) {
      return 'mastered'
    }

    if ((trackOpenings && hasOpened(catalog.getLessonModule(lessonId)?.courseId + ':' + lessonId)) ||
        lesson.skillIds.some((skillId) => getSkillProgressRecord(skillId).state === 'learning')) {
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

  const targetLessonIds = computed(() => withoutUnknown(progressState.targetLessonIds))
  const targetLessons = computed(() =>
    targetLessonIds.value
      .map((lessonId) => getLesson(lessonId))
      .filter((lesson): lesson is NonNullable<typeof lesson> => lesson !== undefined),
  )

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
        ...unknownTargets(),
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
    progressState.targetLessonIds = [
      ...new Set([...withoutUnknown(lessonIds), ...unknownTargets()]),
    ]
    persist()
  }

  function toggleSelection(ids: string[]) {
    // Honour the visible action. An initial “Add” must never remove an existing selection.
    const removing = ids.every(isTargetLesson)
    if (session?.active === false) {
      session.begin()
      if (!removing && ids.every(isTargetLesson)) return
    }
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
      isLessonKnown,
      isLessonUnlocked,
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

  function toggleProgram(fieldId: string) {
    const plan = programSelection(fieldId)
    if (!plan.total) return
    if (session?.active === false) {
      session.begin()
      if (!plan.all && programSelection(fieldId).all) return
    }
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
    progressState.targetLessonIds = [...lessons, ...unknownTargets()]
    progressState.selectedModules = [...chosenModules]
    persist()
  }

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
    progressState.targetLessonIds = [...lessons, ...unknownTargets()]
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

  function isUnitSolved(key: string) {
    const row = solvedRows(progressState.solvedUnits).get(rowKey(key))
    if (row?.whole) return true
    if (isBaseLesson(key) && getLessonState(rowKey(key).split(':')[1]!) === 'mastered') return true
    return row?.steps.has(key.slice(key.indexOf(':') + 1)) ?? false
  }

  function isTaught(key: string) {
    const row = catalog.getRow(key)
    const solved = solvedRows(progressState.solvedUnits).get(key)
    return !row?.size || solvedSteps(row, solved) + 1 === row.size
  }

  function remember(key: string, at = Date.now()) {
    const ideas = (progressState.ideas ??= {})
    const idea = ideas[key]
    if (!idea || idea.assumed) visit(learner, key)

    if (idea?.assumed) delete ideas[key]
    else if (idea?.skipped && isTaught(key)) delete idea.skipped
    ideas[key] ??= learned(undefined, at)
    for (const [name, idea] of Object.entries(ideas))
      if (idea.again && (name === key || rowKey(name) === key)) ideas[name] = learned(idea, at)
    comesFirst(key, false)
  }

  function comesFirst(key: string, first = true) {
    const others = progressState.first?.filter((row) => row !== key) ?? []
    progressState.first = first ? [...others, key] : others
  }

  function solveUnit(courseId: string, unitId: string) {
    const key = courseId + ':' + unitId
    if (!isUnit(key) || !canRecord(key)) return
    const solved = (progressState.solvedUnits ??= [])
    if (!solved.includes(key)) solved.push(key)
    remember(key)
    recordCourseActivity(isBaseLesson(key) ? 'lesson' : 'module')
  }

  function knew(key: string, at = Date.now()) {
    if (trackOpenings) return
    const { [key]: idea, ...others } = progressState.ideas ?? {}
    if (!idea) return
    const topic = rowKey(key) === key
    progressState.ideas![key] = { ...known(others, at), ...(topic && { skipped: true }) }
    persist()
  }

  function skipTopic(key: string, idea: Idea) {
    if (trackOpenings) return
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

  function skipTopics(
    keys: readonly string[],
    tried?: ReadonlyMap<string, boolean>,
    at = Date.now(),
  ) {
    if (trackOpenings) return
    const base = wayTo(
      learner,
      keys.filter(isBaseLesson).map((key) => key.split(':')[1]!),
    ).map((id) => catalog.getLessonModule(id)?.courseId + ':' + id)
    for (const key of [...base, ...keys.filter((key) => !isBaseLesson(key))]) {
      if (isUnitSolved(key)) continue
      const right = tried?.get(key)

      skipTopic(
        key,
        right
          ? { ...known(progressState.ideas ?? {}, at, 1), skipped: true }
          : assumed(at, right === false ? 2 : 0),
      )
    }
  }

  function startAt(
    course: string,
    skipped: readonly string[],
    tried: ReadonlyMap<string, boolean>,
    topic?: string,
    goal = course,
  ) {
    if (trackOpenings) return
    progressState.placed = [...new Set([...(progressState.placed ?? []), course])]
    skipTopics(skipped, tried)
    settle(progressState, goal)
    if (topic) comesFirst(topic)
    persist()
  }

  function openTopic(key: string) {
    delete progressState.ideas?.[key]
    comesFirst(key)
    if (!isBaseLesson(key))
      progressState.solvedUnits = progressState.solvedUnits?.filter((unit) => unit !== key)
    else
      for (const id of getLesson(key.split(':')[1]!)?.skillIds ?? [])
        progressState.skillProgress[id] = { ...createDefaultSkillProgress(), state: 'learning' }
  }

  function answerIdea(
    key: string,
    right: boolean,
    at = Date.now(),
    miss: { again?: boolean; open?: boolean } = {},
  ) {
    if (!canReview(key)) return
    const idea = progressState.ideas?.[key]
    if (!idea) return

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

  function answerCard(key: string, card: number, right: boolean, at = Date.now()) {
    if (!canRecord(key)) return
    const idea = progressState.ideas?.[key]
    if (idea && !idea.assumed) progressState.ideas![key] = marked(idea, card, right, at)
    markActiveDay(at)
    persist()
  }

  function practiseIdea(key: string, right: boolean, at = Date.now()) {
    if (!canRecord(key)) return
    const idea = progressState.ideas?.[key]
    if (idea && (idea.due <= at || (!right && idea.due > morning(at, 1) && !rests(idea)))) {
      progressState.ideas![key] = { ...idea, due: Math.min(idea.due, at) }
      return answerIdea(key, right, at)
    }
    markActiveDay(at)
    persist()
  }

  function keepRound(round: Round) {
    if (session?.active === false) return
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

  function recordEvidence(
    item: Pick<LearningEvidence, 'itemId' | 'skillId' | 'correct'>,
    kind: LearningEvidence['kind'],
    assisted = false,
    save = true,
  ) {
    if (session?.active === false || !isSkillUnlocked(item.skillId)) return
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
    if (!assessment || session?.active === false ||
        (trackOpenings && assessment.type !== 'lesson-check')) {
      return
    }

    if (assessment.type === 'lesson-check') {
      if (!assessment.lessonId || !isLessonUnlocked(assessment.lessonId)) return
      const known = new Map(assessment.items.map((item) => [item.id, item.skillId]))
      if (result.itemResults.some((item) => known.get(item.itemId) !== item.skillId)) return
      const right = result.itemResults.filter(
        (item) => item.correct && known.get(item.itemId) === item.skillId,
      )
      if (
        result.passed &&
        new Set(right.map((item) => item.itemId)).size < assessment.passRule.minCorrect
      )
        return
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
    if (trackOpenings) return
    progressState.diagnosticSkipped = true
    persist()
  }

  return {
    progressState,
    reload,
    hasOpened,
    access,
    isPlaced,
    recordPlacement,
    recordCoursePlacement,
    isLessonKnown,
    canReview,
    recordOpening,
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
    answerCard,
    practiseIdea,
    keepRound,
    removeTargetLesson,
    clearTargetLessons,
    isTargetLesson,

    touchLesson: (_lessonId: string): void => undefined,
    recordEvidence,
    completeAssessment,
    skipDiagnostic,
    isSkillMastered,
    isSkillUnlocked,
    isLessonUnlocked,
    getLessonState,
  }
}
