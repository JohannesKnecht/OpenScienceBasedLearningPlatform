import { createCurriculumCatalog } from './catalog'
import { publicCurriculum } from './data'

export { createCurriculumCatalog } from './catalog'
export type { CurriculumCatalog, LessonGraphNode, LessonGraphEdge } from './catalog'

export { authoredFlashcards } from './data'

export const publicCatalog = createCurriculumCatalog(publicCurriculum)

export const {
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
} = publicCatalog
