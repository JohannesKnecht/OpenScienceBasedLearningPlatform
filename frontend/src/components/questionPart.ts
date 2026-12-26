import type { Component } from 'vue'
import type { Recall } from '../lib/round'
import CourseExercise from './CourseExercise.vue'
import FlashcardPrompt from './FlashcardPrompt.vue'
import InlineReview from './InlineReview.vue'

export interface Part {
  part: Component
  props: object
}
/** The component for a later question. It tells how the first try went and shows its slot at the end. */
export function partOf(question: Recall, stay = false): Part {
  if (question.kind === 'problem')
    return { part: CourseExercise, props: { unit: question.problem, active: true, review: true } }
  if (question.kind === 'card')
    return { part: FlashcardPrompt, props: { card: question.card, stay } }
  return { part: InlineReview, props: { assessment: question.assessment } }
}
