import { onMounted, onUnmounted, ref } from 'vue'

/** Refresh the round and calendar together after a night or a trip to another tab. */
export function useLearningClock() {
  const now = ref(Date.now())
  function look() {
    now.value = Date.now()
  }
  let clock = 0
  onMounted(() => {
    clock = window.setInterval(look, 60_000)
    window.addEventListener('pageshow', look)
    document.addEventListener('visibilitychange', look)
  })
  onUnmounted(() => {
    window.clearInterval(clock)
    window.removeEventListener('pageshow', look)
    document.removeEventListener('visibilitychange', look)
  })
  return now
}
