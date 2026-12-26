import type { RouteLocationRaw, Router } from 'vue-router'

/**
 * Leave a page for the one that led here. A step back keeps the place there, and the back button of the phone does not open this
 * page again. Somebody who came by an address has no such page.
 */
export function goBack(router: Router, to: RouteLocationRaw) {
  const { state } = router.options.history
  const { back } = state
  const isThere = typeof back === 'string' && router.resolve(back).name === router.resolve(to).name
  if (!isThere) return void router.replace(to)
  // The browser takes a moment. A second tap must not take another step.
  if (state !== left) router.back()
  left = state
}
let left: object | undefined

/** Something small about a page that a step back finds again. The browser keeps it together with the address. */
export const keptHere = <T>(name: string) => window.history.state?.[name] as T | undefined
export function keepHere(name: string, value: unknown) {
  window.history.replaceState({ ...window.history.state, [name]: value }, '')
}
