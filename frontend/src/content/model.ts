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

export interface Lesson extends SmallSteps {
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

/** A picture as data. `lib/figure.ts` draws it, and `python/osblp/figures.py` checks it. Names of parts can be tapped. */
export type Figure = { mark?: string[] } & (
  | {
      kind: 'line'
      from: number
      to: number
      step?: number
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
      /** Each change is a moment and the value from then on. */
      rows: [name: string, changes: [time: number, value: number][]][]
      /** Names for the values 0, 1, 2 and so on. */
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
      /** Boxes that are off or on. The result is the sum of the values that are on or a formula in a, b, c and d. */
      kind: 'switches'
      boxes: [name: string, value: number][]
      rule?: string
      total?: string
      /** Names for the results 0, 1 and so on. */
      levels?: string[]
      unit?: string
    }
)

/**
 * What the learner does. Exactly one kind stands in a question: `choices`, `answers`, `order`, `pairs`, `tap`, `build`,
 * `fill`, `place` or `switch`. `python/osblp/questions.py` holds the rules, and `lib/questions.ts` judges a try.
 */
export interface Question {
  figure?: Figure
  /** The right choice stands first. The view mixes them. */
  choices?: [choice: string, feedback: string][]
  answers?: string[]
  order?: string[]
  pairs?: [left: string, right: string][]
  /** One part of the figure, or all parts that fit. */
  tap?: string | string[]
  /** Tiles in their right order. `also` holds the other right orders, and `as` says what they form. */
  build?: string[]
  also?: string[][]
  as?: 'math' | 'code' | 'lines'
  /** A list is an empty box with its right answers. */
  fill?: { head?: string[]; rows: (string | string[])[][] }
  /** The place of a marker on a line or in a plot, its steps and how far off still counts. */
  place?: { at: number | number[]; snap: number | number[]; near?: number | number[] }
  /** The result that the boxes of the figure have to reach, or the number of squares to color. */
  switch?: number
  /** Items or tiles that do not belong, each with a reply for whoever takes it. */
  spare?: [item: string, reply: string][]
  /** Tiles for the empty boxes, or the parts of the figure that can be tapped. */
  from?: string[]
  /** What to say to a typical mistake. Only a program reads the calculation behind a wrong number. */
  replies?: [mistake: string, reply: string, calculation?: string][]
}

/** One small step of a lesson. The learner acts, then `why` or the text beside a choice gives the reason. */
export interface Screen extends Question {
  text?: string
  ask?: string
  /** The way to the answer, line by line. The first line is also the help after a miss. */
  why?: string
}

/**
 * A published lesson can stand at the end of a row of small lessons with one new thing each. It then puts their pieces
 * together. The index knows only the length of a row, and the texts arrive in files of their own.
 */
export interface SmallSteps {
  /** The number of lessons in the row, the published one included. */
  size?: number
  /** The small lessons in front of the published one. Their IDs have the form `lesson/step`. */
  steps?: CourseUnit[]
  /** What the learner can do after this lesson. */
  can?: string
  /** The learner acts on each screen. `lesson` then holds the sentence to keep. */
  screens?: Screen[]
  /** Explanations that the learner opens by tapping a word. */
  words?: Record<string, string>
  /** More problems for later days. */
  reviews?: CourseProblem[]
}

export interface CourseUnit extends CourseProblem, SmallSteps {
  tutorial?: CourseTutorial
  review?: CourseProblem
  id: string
  title: string
  source?: string
  lesson: string
  cards: Card[]
}

/** The app checks a card with two wrong answers or with an answer that can be typed. Learners rate the other cards. */
export type Card = [question: string, answer: string, wrong?: string[]]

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
