import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { language } from './language'
import { keepHere, keptHere } from './goBack'

interface Place {
  language: string
  path: string
  search: string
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

      search.value = here?.language === language ? here.search : ''
      expanded.value = new Set(here?.expanded ?? (start ? [start] : []))
    },
    { immediate: true },
  )
  watch(
    [search, expanded],
    () => {
      const path = route.fullPath

      if (window.history.state?.current !== path) return
      keepHere('coursePlace', {
        language,
        path,
        search: search.value,
        expanded: [...expanded.value],
      })
    },
    { deep: true },
  )
  return { search, expanded }
}
