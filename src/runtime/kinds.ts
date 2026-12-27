import type { Question } from './model'

export const KINDS = [
  'choices',
  'answers',
  'order',
  'pairs',
  'tap',
  'build',
  'fill',
  'place',
  'switch',
  'make',
] as const
export type Kind = (typeof KINDS)[number]
export const kindsOf = (question: Question): Kind[] =>
  KINDS.filter((kind) => question[kind] !== undefined)
