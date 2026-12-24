export type AssessmentItem =
  | {
      id: string
      skillId: string
      type: 'multiple-choice'
      prompt: string
      options: string[]
      correctAnswer: string
      explanation: string
    }
  | {
      id: string
      skillId: string
      type: 'order'
      prompt: string
      options: string[]
      correctOrder: string[]
      explanation: string
    }
  | {
      id: string
      skillId: string
      type: 'text'
      prompt: string
      placeholder: string
      acceptedAnswers: string[]
      explanation: string
    }

export interface WorkedExample {
  trace?: { instruction: string; label: string; result: string; alternative: string }[]
  id: string
  prompt: string
  steps: string[]
}

export interface LessonSection {
  id: string
  title: string
  body: string[]
  checkpoint?: string
}

export interface Track {
  id: string
  title: string
  tagline: string
  description: string
  courseIds: string[]
  grades?: Record<string, number>
  semesters?: Record<string, number>
  tags: string[]
}

export interface CourseChallenge {
  parts?: { prompt: string; solution: string }[]
  title: string
  task: string
  checks: string[]
  targets: string[]
}

export interface Course {
  entry?: string
  challenges?: CourseChallenge[]
  id: string
  trackId: string
  title: string
  tagline: string
  description: string
  moduleIds: string[]
  entryAssessmentId: string
  dailyXpGoal: number
  weeklyStudyDays: number
}

export interface Module {
  id: string
  courseId: string
  badge: string
  title: string
  summary: string
  lessonIds: string[]
  skillIds: string[]
}

export interface Skill {
  id: string
  title: string
  description: string
  prerequisiteSkillIds: string[]
  lessonIds: string[]
  masteryAssessmentIds: string[]
  reviewIds: string[]
  metadata: {
    domain: string
    difficulty: number
    tags: string[]
  }
}

export interface Lesson {
  id: string
  moduleId: string
  title: string
  shortTitle?: string
  summary: string
  objective: string
  estimatedMinutes: number
  skillIds: string[]
  prerequisiteSkillIds: string[]
  definitions: { term: string; meaning: string; question?: string; answer?: string }[]
  sections: LessonSection[]
  workedExamples: WorkedExample[]
  assessmentId: string
  metadata: {
    author: string
    status: string
    project?: { label: string; url: string }
    source?: { label: string; url: string }
  }
}

export interface Assessment {
  application?: AssessmentItem
  id: string
  type: 'diagnostic' | 'lesson-check' | 'review'
  title: string
  description: string
  skillIds: string[]
  lessonId?: string
  items: AssessmentItem[]
  passRule: {
    minCorrect: number
    maxAttemptsBeforeReview?: number
  }
  metadata: {
    difficulty: number
    calculatorAllowed: boolean
  }
}

export interface Review {
  id: string
  skillId: string
  title: string
  assessmentId: string
  initialIntervalDays: number
}

export interface CourseProblem {
  task: string
  answers: string[]
  solution: string
}

export interface CourseTutorial {
  primer?: string
  insight: string
  prompt: string
  steps: [action: string, reason: string][]
  check: string
}

export interface CourseUnit extends CourseProblem {
  tutorial?: CourseTutorial
  review?: CourseProblem
  id: string
  title: string
  source?: string
  lesson: string
  cards: [question: string, answer: string][]
}

export interface DegreeModule {
  units?: CourseUnit[]
  challenges?: CourseChallenge[]
  caseTitle?: string
  outcome?: string
  /** Named groups of lessons. Each one starts at the lesson in `from`. */
  sections?: { title: string; from: string }[]
  id: string
  fieldId: string
  title: string
  semester: number
  requires: string[]
  source?: string
  lesson: string
  cards: [question: string, answer: string][]
  task: string
  solution: string
}

export interface CurriculumDocument {
  degreeModules?: DegreeModule[]
  schemaVersion: string
  metadata: {
    projectName: string
    defaultLocale: string
    contributionModel: string
  }
  warmup?: AssessmentItem
  tracks: Track[]
  courses: Course[]
  modules: Module[]
  skills: Skill[]
  lessons: Lesson[]
  assessments: Assessment[]
  reviews: Review[]
  xp: {
    events: {
      diagnosticComplete: number
      lessonComplete: number
      skillMastery: number
      reviewSuccess: number
    }
  }
}

export interface AssessmentItemResult {
  itemId: string
  skillId: string
  correct: boolean
}

export interface AssessmentRunResult {
  passed: boolean
  correctCount: number
  totalCount: number
  itemResults: AssessmentItemResult[]
}

export type LessonState = 'locked' | 'ready' | 'learning' | 'mastered'
export type SkillState = 'not_started' | 'learning' | 'mastered'
