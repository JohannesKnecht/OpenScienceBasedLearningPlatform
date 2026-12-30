import type {
  Assessment,
  Course,
  CurriculumDocument,
  Lesson,
  Module,
  Review,
  Skill,
  Track,
} from './model'
import { rowsOf } from './steps'
import { validateCurriculum } from './validate'

export interface LessonGraphNode {
  lessonId: string
  moduleId: string
  title: string
  shortTitle?: string
  prerequisiteLessonIds: string[]
  level: number
  order: number
}

export interface LessonGraphEdge {
  id: string
  fromLessonId: string
  toLessonId: string
}

export function compareLessonGraphNodes(a: LessonGraphNode, b: LessonGraphNode): number {
  return a.level - b.level || a.order - b.order
}

// Iterative postorder keeps the requested target and prerequisite order, including
// the point at which a known skill cuts off its branch. Shared paths occur once.
function prerequisiteOrder<T>(
  targets: Iterable<string>,
  index: ReadonlyMap<string, T>,
  parents: (item: T) => string[],
  isKnown?: (id: string) => boolean,
): T[] {
  const order: T[] = []
  const finished = new Map<string, boolean>()
  const stack: { id: string; item: T; needs: string[]; next: number }[] = []
  function enter(id: string) {
    const done = finished.get(id)
    if (done === false) throw Error('Cyclic prerequisites')
    const item = index.get(id)
    if (done || !item || isKnown?.(id)) return
    finished.set(id, false)
    stack.push({ id, item, needs: parents(item), next: 0 })
  }
  for (const id of targets) {
    enter(id)
    while (stack.length) {
      const current = stack[stack.length - 1]!
      if (current.next < current.needs.length) {
        enter(current.needs[current.next++]!)
      } else {
        finished.set(current.id, true)
        order.push(current.item)
        stack.pop()
      }
    }
  }
  return order
}

export function createCurriculumCatalog(
  curriculum: CurriculumDocument,
  { validated = false } = {},
) {
  const skillMap = new Map(curriculum.skills.map((skill) => [skill.id, skill]))
  if (skillMap.size !== curriculum.skills.length) throw Error('Duplicate skill')
  if (!validated) {
    // Visit parents first in the local validator too, without changing display order.
    const skills = prerequisiteOrder(skillMap.keys(), skillMap, skill => skill.prerequisiteSkillIds)
    validateCurriculum({ ...curriculum, skills })
  }

  const trackMap = new Map(curriculum.tracks.map((track) => [track.id, track]))
  for (const track of curriculum.tracks) {
    for (const alias of track.aliases ?? []) {
      if (trackMap.has(alias)) throw Error('Duplicate program alias')
      trackMap.set(alias, track)
    }
  }
  const courseMap = new Map(curriculum.courses.map((course) => [course.id, course]))
  const moduleMap = new Map(curriculum.modules.map((module) => [module.id, module]))
  const lessonMap = new Map(curriculum.lessons.map((lesson) => [lesson.id, lesson]))
  const assessmentMap = new Map(
    curriculum.assessments.map((assessment) => [assessment.id, assessment]),
  )
  const reviewMap = new Map(curriculum.reviews.map((review) => [review.id, review]))
  const rowMap = new Map(rowsOf(curriculum))

  const allTracks = curriculum.tracks
  const allCourses = curriculum.courses
  const allModules = curriculum.modules
  const allSkills = curriculum.skills
  const allLessons = curriculum.lessons
  const allAssessments = curriculum.assessments
  const allReviews = curriculum.reviews
  const xpConfig = curriculum.xp
  const curriculumMetadata = curriculum.metadata
  const primaryEntryAssessment = curriculum.assessments.find(
    (assessment) => assessment.type === 'diagnostic',
  )

  const primaryTrack = curriculum.tracks[0]
  const primaryCourse = primaryTrack?.courseIds[0] ? getCourse(primaryTrack.courseIds[0]) : undefined

  function getTrack(trackId: string): Track | undefined {
    return trackMap.get(trackId)
  }

  function getCourse(courseId: string): Course | undefined {
    return courseMap.get(courseId)
  }

  function getModule(moduleId: string): Module | undefined {
    return moduleMap.get(moduleId)
  }

  function getSkill(skillId: string): Skill | undefined {
    return skillMap.get(skillId)
  }

  function getLesson(lessonId: string): Lesson | undefined {
    return lessonMap.get(lessonId)
  }

  function getRow(key: string) {
    return rowMap.get(key)
  }

  function getAssessment(assessmentId: string): Assessment | undefined {
    return assessmentMap.get(assessmentId)
  }

  function getReview(reviewId: string): Review | undefined {
    return reviewMap.get(reviewId)
  }

  function getEntryAssessmentForCourse(courseId: string): Assessment | undefined {
    const course = getCourse(courseId)
    return course ? getAssessment(course.entryAssessmentId) : undefined
  }

  function getCourseModules(courseId: string): Module[] {
    const course = getCourse(courseId)
    return course
      ? (course.moduleIds.map((moduleId) => getModule(moduleId)).filter(Boolean) as Module[])
      : []
  }

  function getModuleLessons(moduleId: string): Lesson[] {
    const module = getModule(moduleId)
    return module
      ? (module.lessonIds.map((lessonId) => getLesson(lessonId)).filter(Boolean) as Lesson[])
      : []
  }

  function getModuleSkills(moduleId: string): Skill[] {
    const module = getModule(moduleId)
    return module
      ? (module.skillIds.map((skillId) => getSkill(skillId)).filter(Boolean) as Skill[])
      : []
  }

  function getOrderedCourseLessons(courseId: string): Lesson[] {
    return getCourseModules(courseId).flatMap((module) => getModuleLessons(module.id))
  }

  function getOrderedCourseSkills(courseId: string): Skill[] {
    return getCourseModules(courseId).flatMap((module) => getModuleSkills(module.id))
  }

  function getLessonModule(lessonId: string): Module | undefined {
    const lesson = getLesson(lessonId)
    return lesson ? getModule(lesson.moduleId) : undefined
  }

  function getNextLesson(courseId: string, lessonId: string): Lesson | undefined {
    const lessons = getOrderedCourseLessons(courseId)
    const currentIndex = lessons.findIndex((lesson) => lesson.id === lessonId)
    return currentIndex >= 0 ? lessons[currentIndex + 1] : undefined
  }

  function getReviewForSkill(skillId: string): Review | undefined {
    return curriculum.reviews.find((review) => review.skillId === skillId)
  }

  function getReviewAssessmentForSkill(skillId: string): Assessment | undefined {
    const review = getReviewForSkill(skillId)
    return review ? getAssessment(review.assessmentId) : undefined
  }

  function getSkillPrerequisites(skillId: string): Skill[] {
    const skill = getSkill(skillId)
    return skill
      ? (skill.prerequisiteSkillIds
          .map((prerequisiteId) => getSkill(prerequisiteId))
          .filter(Boolean) as Skill[])
      : []
  }

  function getLessonPrerequisites(lessonId: string): Skill[] {
    const lesson = getLesson(lessonId)
    return lesson
      ? (lesson.prerequisiteSkillIds.map((skillId) => getSkill(skillId)).filter(Boolean) as Skill[])
      : []
  }

  function getTrackCourses(trackId: string): Course[] {
    const track = getTrack(trackId)
    return track
      ? (track.courseIds.map((courseId) => getCourse(courseId)).filter(Boolean) as Course[])
      : []
  }

  function buildLessonGraph() {
    const lessonIdsBySkill = new Map<string, string[]>()
    for (const lesson of allLessons) {
      for (const skillId of lesson.skillIds) {
        const ids = lessonIdsBySkill.get(skillId) ?? []
        ids.push(lesson.id)
        lessonIdsBySkill.set(skillId, ids)
      }
    }

    const nodes: LessonGraphNode[] = []
    const edges: LessonGraphEdge[] = []
    const index = new Map<string, LessonGraphNode>()
    for (const lesson of allLessons) {
      if (index.has(lesson.id)) throw Error('Duplicate lesson')
      const parents = new Set<string>()
      for (const skillId of lesson.prerequisiteSkillIds) {
        if (!skillMap.has(skillId)) throw Error('Missing prerequisite')
        const teachers = lessonIdsBySkill.get(skillId) ?? []
        if (teachers.length === 1 && teachers[0] === lesson.id) throw Error('Cyclic prerequisites')
        for (const id of teachers) if (id !== lesson.id) parents.add(id)
      }
      const node: LessonGraphNode = {
        lessonId: lesson.id,
        moduleId: lesson.moduleId,
        title: lesson.title,
        ...(lesson.shortTitle ? { shortTitle: lesson.shortTitle } : {}),
        prerequisiteLessonIds: [...parents],
        level: 0,
        order: nodes.length,
      }
      nodes.push(node)
      index.set(lesson.id, node)
      for (const id of parents) {
        edges.push({ id: id + '->' + lesson.id, fromLessonId: id, toLessonId: lesson.id })
      }
    }

    for (const node of prerequisiteOrder(index.keys(), index, item => item.prerequisiteLessonIds)) {
      for (const id of node.prerequisiteLessonIds) {
        node.level = Math.max(node.level, index.get(id)!.level + 1)
      }
    }
    return { lessonGraphNodes: nodes, lessonGraphEdges: edges, lessonGraphNodeMap: index }
  }

  const { lessonGraphNodes, lessonGraphEdges, lessonGraphNodeMap } = buildLessonGraph()

  function getLessonGraphNode(lessonId: string): LessonGraphNode | undefined {
    return lessonGraphNodeMap.get(lessonId)
  }

  function getLessonGraphPredecessors(lessonId: string): LessonGraphNode[] {
    const node = getLessonGraphNode(lessonId)
    return node
      ? (node.prerequisiteLessonIds
          .map((prerequisiteLessonId) => getLessonGraphNode(prerequisiteLessonId))
          .filter(Boolean) as LessonGraphNode[])
      : []
  }

  function studyNodes(targets: string[], isKnown?: (id: string) => boolean) {
    return prerequisiteOrder(targets, lessonGraphNodeMap, node => node.prerequisiteLessonIds, isKnown)
  }

  function getLessonGraphAncestorIds(lessonId: string): string[] {
    const ancestors = studyNodes([lessonId])
    ancestors.pop()
    return ancestors.sort((a, b) => a.order - b.order).map(node => node.lessonId)
  }

  function getLessonStudyOrder(targets: string[], isKnown?: (id: string) => boolean): string[] {
    return studyNodes(targets, isKnown).map(node => node.lessonId)
  }

  function getLessonGraphPathLessonIds(targets: string[]): string[] {
    return studyNodes(targets)
      .sort(compareLessonGraphNodes)
      .map(node => node.lessonId)
  }

  return {
    curriculum,
    allTracks,
    allCourses,
    allModules,
    allSkills,
    allLessons,
    allAssessments,
    allReviews,
    xpConfig,
    curriculumMetadata,
    primaryEntryAssessment,
    primaryTrack,
    primaryCourse,
    getTrack,
    getCourse,
    getModule,
    getSkill,
    getLesson,
    getRow,
    getAssessment,
    getReview,
    getEntryAssessmentForCourse,
    getCourseModules,
    getModuleLessons,
    getModuleSkills,
    getOrderedCourseLessons,
    getOrderedCourseSkills,
    getLessonModule,
    getNextLesson,
    getReviewForSkill,
    getReviewAssessmentForSkill,
    getSkillPrerequisites,
    getLessonPrerequisites,
    getTrackCourses,
    lessonGraphNodes,
    lessonGraphEdges,
    getLessonGraphNode,
    getLessonGraphPredecessors,
    getLessonGraphAncestorIds,
    getLessonGraphPathLessonIds,
    getLessonStudyOrder,
  }
}

export type CurriculumCatalog = ReturnType<typeof createCurriculumCatalog>
