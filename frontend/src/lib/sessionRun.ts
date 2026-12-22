import { reactive, readonly } from 'vue'

export function createSessionRun(defaultLimit = 1) {
  const state = reactive({
    limit: defaultLimit,
    active: false,
    completed: 0,
    label: '',
    lessonId: null as string | null,
  })

  function stop() {
    Object.assign(state, {
      active: false,
      completed: 0,
      label: '',
      lessonId: null,
    })
  }

  return {
    state: readonly(state),
    get limit() {
      return state.limit
    },
    start(limit = defaultLimit) {
      if (!state.active) {
        stop()
        state.limit = Math.max(1, limit)
        state.active = true
      }
    },
    stop,
    select(label: string, lessonId: string | null = null) {
      state.label = label
      state.lessonId = lessonId
    },
    complete() {
      if (!state.active || state.completed >= state.limit) return
      state.completed++
      state.lessonId = null
    },
  }
}
