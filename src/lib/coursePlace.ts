import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { keepHere, keptHere } from './goBack'

interface Place {
  path: string
  expanded: string[]
}

export const MANY = 40

export function useCoursePlace(first: () => string | undefined) {
  const route = useRoute()
  const search = ref('')
  const expanded = ref(new Set<string>())
  watch(
    () => route.fullPath,
    (path) => {
      const kept = keptHere<Place>('coursePlace')
      const here = kept?.path === path ? kept : undefined
      const start = first()

      search.value = ''
      expanded.value = new Set(here?.expanded ?? (start ? [start] : []))
    },
    { immediate: true },
  )
  watch(
    expanded,
    () => {
      const path = route.fullPath

      if (window.history.state?.current !== path) return
      keepHere('coursePlace', {
        path,
        expanded: [...expanded.value],
      })
    },
    { deep: true },
  )
  return { search, expanded }
}
