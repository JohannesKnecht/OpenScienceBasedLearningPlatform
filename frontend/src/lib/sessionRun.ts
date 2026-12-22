import { reactive, readonly } from 'vue'

export type SessionPhase = 'lesson' | 'review' | 'newCards'
export type SessionCounts = Record<SessionPhase, number>
const zero = (): SessionCounts => ({ lesson: 0, review: 0, newCards: 0 })

export function createSessionRun(defaultLimit = 1) {
  const state = reactive({
    limit: defaultLimit,
    active: false,
    completed: 0,
    label: '',
    lessonId: null as string | null,
    phase: null as SessionPhase | null,
    done: zero(),
    remaining: zero(),
  })

  function stop() {
    Object.assign(state, {
      active: false,
      completed: 0,
      label: '',
      lessonId: null,
      phase: null,
      done: zero(),
      remaining: zero(),
    })
  }
  function record(phase: SessionPhase) {
    if (!state.active) return
    state.done[phase]++
    state.remaining[phase] = Math.max(0, state.remaining[phase] - 1)
  }

  return {
    state: readonly(state),
    get limit() {
      return state.limit
    },
    get completedSteps() {
      return Object.values(state.done).reduce((a, b) => a + b, 0)
    },
    get totalSteps() {
      return (
        Object.values(state.done).reduce((a, b) => a + b, 0) +
        Object.values(state.remaining).reduce((a, b) => a + b, 0)
      )
    },
    start(limit = defaultLimit) {
      if (!state.active) {
        stop()
        state.limit = Math.max(1, limit)
        state.active = true
      }
    },
    stop,
    plan(remaining: SessionCounts) {
      state.remaining = { ...remaining }
    },
    select(label: string, lessonId: string | null = null) {
      state.label = label
      state.lessonId = lessonId
      state.phase =
        label === 'Daily card'
          ? 'newCards'
          : ['Card review', 'Review', 'Problem review'].includes(label)
            ? 'review'
            : label === 'Session complete'
              ? null
              : 'lesson'
    },
    record,
    complete() {
      if (!state.active || state.completed >= state.limit) return
      state.completed++
      record('lesson')
      state.lessonId = null
    },
  }
}
