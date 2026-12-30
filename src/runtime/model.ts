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
  | {
      id: string
      skillId: string
      type: 'problem'
      prompt: string

      question: Question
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
  bachelorSemesters?: number
  aliases?: string[]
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
  laterCount?: number
  later?: { id: string; title: string }[]
  foundations?: string[]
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

export interface Lesson extends SmallSteps {
  tutorial?: CourseTutorial
  id: string
  moduleId: string
  title: string
  shortTitle?: string
  summary: string
  objective: string
  estimatedMinutes: number
  skillIds: string[]
  prerequisiteSkillIds: string[]
  definitions: {
    term: string
    meaning: string
    question?: string
    answer?: string
    wrong?: string[]
  }[]
  sections: LessonSection[]
  workedExamples: WorkedExample[]
  assessmentId: string
  metadata: {
    status: string
  }
}

export interface Assessment {
  diagnostic?: AssessmentItem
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

export interface CourseProblem extends Question {
  task: string
  solution: string
}

export interface CourseTutorial {
  primer?: string
  insight: string
  prompt: string
  steps: [action: string, reason: string][]
  check: string
}

export type Figure = { mark?: string[]; after?: Record<string, unknown> } & (
  | {
      kind: 'line'
      from: number
      to: number
      step?: number

      divisions?: number
      unit?: string
      ranges?: [from: number, to: number, name: string][]
      points?: [value: number, name: string][]
    }
  | { kind: 'bars'; bars: [name: string, value: number][]; unit?: string }
  | { kind: 'cells'; rows: [name: string, cells: string[]][]; below?: string[] }
  | { kind: 'grid'; rows: number; columns: number; fill?: [name: string, count: number][] }
  | {
      kind: 'graph'
      edges: [from: string, to: string, label?: string][]
      nodes?: string[]
      arrows?: boolean
    }
  | {
      kind: 'time'
      from?: number
      to: number
      unit?: string
      rows: [name: string, spans: [from: number, to: number][]][]
    }
  | {
      kind: 'wave'
      from?: number
      to: number
      unit?: string

      rows: [name: string, changes: [time: number, value: number][]][]

      levels?: string[]
      points?: [time: number, name: string][]
      slope?: boolean
    }
  | {
      kind: 'plot'
      x: [name: string, from: number, to: number]
      y: [name: string, from: number, to: number]
      curves?: [formula: string, name: string][]
      points?: [x: number, y: number, name: string][]
      slider?: [name: string, from: number, to: number, step: number, start?: number]
    }
  | {
      kind: 'draw'
      points: Record<string, [x: number, y: number]>
      lines?: [from: string, to: string, label?: string][]
      arrows?: [from: string, to: string, label?: string][]
      circles?: [center: string, radius: number][]
      angles?: [from: string, vertex: string, to: string, label: string][]
    }
  | { kind: 'lines'; lines: string[] }
  | {

      kind: 'switches'
      boxes: [name: string, value: number][]
      rule?: string
      total?: string

      levels?: string[]
      unit?: string
    }
  | Circuit
)

export type Place = [x: number, y: number]

export type Quantity = number | string
export type Part = [part: string, name: string, from: Place, to: Place, value?: Quantity]

export interface Circuit {
  kind: 'circuit'

  parts: Part[]

  wires?: Place[][]

  closed?: string[]
  points?: [place: Place, name: string][]

  slider?: [part: string, from: number, to: number, step: number, start?: number]

  swap?: [part: string, things: [name: string, part: string, value?: Quantity][]]

  probe?: [name: string, red: string, black: string]

  charged?: [part: string, volts: number][]

  trace?: [part: string, what: 'volts' | 'amps', label?: string][]

  span?: number

  show?: CircuitView[]

  secret?: boolean
}

export type CircuitView = 'values' | 'volts' | 'heights' | 'levels' | 'signs' | 'still'

export type Goal = Record<string, string | number | [low: number, high: number]>

export interface Question {
  figure?: Figure

  choices?: [choice: string, feedback: string][]
  answers?: string[]

  literal?: boolean
  order?: string[]
  pairs?: [left: string, right: string][]

  tap?: string | string[]

  build?: string[]
  also?: string[][]
  as?: 'math' | 'code' | 'lines' | 'row'

  fill?: { head?: string[]; rows: (string | string[])[][] }

  place?: { at: number | number[]; snap: number | number[]; near?: number | number[] }

  switch?: number

  make?: Goal

  spare?: [item: string, reply: string][]

  from?: string[]

  replies?: [mistake: string, reply: string, calculation?: string][]
}

export interface Screen extends Question {
  text?: string
  ask?: string

  why?: string
}

export interface SmallSteps {

  size?: number

  steps?: CourseUnit[]

  can?: string

  screens?: Screen[]

  words?: Record<string, string>

  reviews?: CourseProblem[]
}

export interface CourseUnit extends CourseProblem, SmallSteps {
  tutorial?: CourseTutorial
  review?: CourseProblem
  id: string
  title: string
  lesson: string
  cards: Card[]
}

export type Card = [question: string, answer: string, wrong?: string[], figure?: Figure]

export interface DegreeModule {
  units?: CourseUnit[]
  challenges?: CourseChallenge[]
  caseTitle?: string
  outcome?: string

  sections?: { title: string; from: string }[]
  id: string
  fieldId: string
  title: string
  semester: number
  requires: string[]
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
