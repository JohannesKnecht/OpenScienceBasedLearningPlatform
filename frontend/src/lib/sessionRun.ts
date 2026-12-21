import { reactive, readonly } from 'vue'

export function createSessionRun(limit = 5) {
  const state = reactive({
    active: false,
    completed: 0,
    label: '',
    lessonId: null as string | null,
    introducedCard: false,
  })

  function stop() {
    Object.assign(state, {
      active: false,
      completed: 0,
      label: '',
      lessonId: null,
      introducedCard: false,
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
    complete(introducedCard = false) {
      if (!state.active || state.completed >= limit) return
      state.completed++
      state.introducedCard ||= introducedCard
      if (state.lessonId) state.introducedCard = false
      state.lessonId = null
    },
  }
}
