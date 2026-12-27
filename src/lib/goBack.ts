import type { RouteLocationRaw, Router } from 'vue-router'

export function goBack(router: Router, to: RouteLocationRaw) {
  const { state } = router.options.history
  const { back } = state
  const isThere = typeof back === 'string' && router.resolve(back).name === router.resolve(to).name
  if (!isThere) return void router.replace(to)

  if (state !== left) router.back()
  left = state
}
let left: object | undefined

export const keptHere = <T>(name: string) => window.history.state?.[name] as T | undefined
export function keepHere(name: string, value: unknown) {
  window.history.replaceState({ ...window.history.state, [name]: value }, '')
}
