import learnerData from './curriculum.json'
import { createCurriculumCatalog } from './catalog'
import type { CurriculumDocument } from './model'

export { createCurriculumCatalog } from './catalog'
export type { CurriculumCatalog, LessonGraphNode, LessonGraphEdge } from './catalog'

const { flashcards: authoredFlashcards, ...curriculumData } = learnerData
export { authoredFlashcards }

export const publicCatalog = createCurriculumCatalog(curriculumData as CurriculumDocument)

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
