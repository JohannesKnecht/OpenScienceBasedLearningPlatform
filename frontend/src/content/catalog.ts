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

export function createCurriculumCatalog(
  curriculum: CurriculumDocument,
  { validated = false } = {},
) {
  if (!validated) validateCurriculum(curriculum)

  const trackMap = new Map(curriculum.tracks.map((track) => [track.id, track]))
  const courseMap = new Map(curriculum.courses.map((course) => [course.id, course]))
  const moduleMap = new Map(curriculum.modules.map((module) => [module.id, module]))
  const skillMap = new Map(curriculum.skills.map((skill) => [skill.id, skill]))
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
  const primaryCourse = primaryTrack ? getCourse(primaryTrack.courseIds[0]) : undefined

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

  /** A published lesson of any course by its key `course:lesson`. */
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

    allLessons.forEach((lesson) => {
      lesson.skillIds.forEach((skillId) => {
        const existing = lessonIdsBySkill.get(skillId) ?? []
        existing.push(lesson.id)
        lessonIdsBySkill.set(skillId, existing)
      })
    })

    const prerequisiteLessonIdsByLesson = new Map<string, string[]>()

    allLessons.forEach((lesson) => {
      const prerequisiteLessons = new Set<string>()

      lesson.prerequisiteSkillIds.forEach((skillId) => {
        ;(lessonIdsBySkill.get(skillId) ?? []).forEach((lessonId) => {
          if (lessonId !== lesson.id) {
            prerequisiteLessons.add(lessonId)
          }
        })
      })

      // Preserve the teaching order of parallel prerequisites across subjects.
      prerequisiteLessonIdsByLesson.set(lesson.id, [...prerequisiteLessons])
    })

    const levelCache = new Map<string, number>()

    function getLevel(lessonId: string): number {
      if (levelCache.has(lessonId)) {
        return levelCache.get(lessonId) ?? 0
      }

      const prerequisiteLessonIds = prerequisiteLessonIdsByLesson.get(lessonId) ?? []
      const level =
        prerequisiteLessonIds.length === 0
          ? 0
          : Math.max(
              ...prerequisiteLessonIds.map((prerequisiteLessonId) =>
                getLevel(prerequisiteLessonId),
              ),
            ) + 1

      levelCache.set(lessonId, level)
      return level
    }

    const nodes: LessonGraphNode[] = allLessons.map((lesson, index) => ({
      lessonId: lesson.id,
      moduleId: lesson.moduleId,
      title: lesson.title,
      ...(lesson.shortTitle ? { shortTitle: lesson.shortTitle } : {}),
      prerequisiteLessonIds: prerequisiteLessonIdsByLesson.get(lesson.id) ?? [],
      level: getLevel(lesson.id),
      order: index,
    }))

    const edges: LessonGraphEdge[] = nodes.flatMap((node) =>
      node.prerequisiteLessonIds.map((prerequisiteLessonId) => ({
        id: `${prerequisiteLessonId}->${node.lessonId}`,
        fromLessonId: prerequisiteLessonId,
        toLessonId: node.lessonId,
      })),
    )

    return { nodes, edges }
  }

  const lessonGraph = buildLessonGraph()

  const lessonGraphNodes = lessonGraph.nodes
  const lessonGraphEdges = lessonGraph.edges

  // The study planner traverses the graph on each selected course. Index the
  // nodes once rather than scanning the entire curriculum for every edge.
  const lessonGraphNodeMap = new Map(lessonGraphNodes.map((node) => [node.lessonId, node]))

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

  function getLessonGraphAncestorIds(lessonId: string): string[] {
    const visited = new Set<string>()

    function visit(currentLessonId: string): void {
      const node = getLessonGraphNode(currentLessonId)
      node?.prerequisiteLessonIds.forEach((prerequisiteLessonId) => {
        if (visited.has(prerequisiteLessonId)) {
          return
        }

        visited.add(prerequisiteLessonId)
        visit(prerequisiteLessonId)
      })
    }

    visit(lessonId)

    return [...visited].sort((left, right) => {
      const leftNode = getLessonGraphNode(left)
      const rightNode = getLessonGraphNode(right)
      return (leftNode?.order ?? 0) - (rightNode?.order ?? 0)
    })
  }

  // Follow each target to its roots before bringing in prerequisites of a
  // later target. A graph's horizontal layers are for display, not a syllabus.
  function getLessonStudyOrder(targets: string[]): string[] {
    const seen = new Set<string>()
    const order: string[] = []
    function visit(id: string) {
      const node = getLessonGraphNode(id)
      if (!node || seen.has(id)) return
      seen.add(id)
      node.prerequisiteLessonIds.forEach(visit)
      order.push(id)
    }
    targets.forEach(visit)
    return order
  }

  function getLessonGraphPathLessonIds(targetLessonIds: string[]): string[] {
    // Visit shared ancestors only once, even for an entire degree program.
    const pathLessonIds = new Set(getLessonStudyOrder(targetLessonIds))

    return lessonGraphNodes
      .filter((node) => pathLessonIds.has(node.lessonId))
      .sort((left, right) => left.level - right.level || left.order - right.order)
      .map((node) => node.lessonId)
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
