import { reactive, readonly } from 'vue'

export function createSessionRun(limit = 1) {
  const state = reactive({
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
    limit,
    start() {
      if (!state.active) {
        stop()
        state.active = true
      }
    },
    stop,
    select(label: string, lessonId: string | null = null) {
      state.label = label
      state.lessonId = lessonId
    },
    complete() {
      if (!state.active || state.completed >= limit) return
      state.completed++
      state.lessonId = null
    },
  }
}
