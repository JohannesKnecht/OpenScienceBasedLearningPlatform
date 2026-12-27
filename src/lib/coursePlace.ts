import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { useRoute, useRouter, type Router } from 'vue-router'
import { language } from './language'

interface Place {
  search: Ref<string>
  expanded: Ref<Set<string>>
}

export const MANY = 40

// Browse state lives only in this app instance and is discarded on reload.
const placesByRouter = new WeakMap<Router, Map<string, Place>>()
const recentPlaces = 64

export function useCoursePlace(first: () => string | undefined) {
  const route = useRoute()
  const router = useRouter()
  const routeName = route.name
  const places = placesByRouter.get(router) ?? new Map<string, Place>()
  placesByRouter.set(router, places)
  const place = shallowRef<Place>({ search: ref(''), expanded: ref(new Set()) })

  watch(
    () => JSON.stringify([
      language, route.path, route.query.field, route.query.view ?? 'lessons',
      route.query.lesson, route.query.prerequisite,
    ]),
    (key) => {
      if (route.name !== routeName) return
      const kept = places.get(key)
      const start = kept ? undefined : first()
      place.value = kept ?? { search: ref(''), expanded: ref(new Set(start ? [start] : [])) }

      places.delete(key)
      places.set(key, place.value)
      if (places.size > recentPlaces) {
        const oldest = places.keys().next()
        if (!oldest.done) places.delete(oldest.value)
      }
    },
    { immediate: true },
  )

  return {
    search: computed({
      get: () => place.value.search.value,
      set: (value: string) => { place.value.search.value = value },
    }),
    expanded: computed({
      get: () => place.value.expanded.value,
      set: (value: Set<string>) => { place.value.expanded.value = value },
    }),
  }
}
