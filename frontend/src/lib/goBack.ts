import type { RouteLocationRaw, Router } from 'vue-router'

/**
 * Leave a page for the one that led here. A step back keeps the place there, and the back button of the phone does not open this
 * page again. Somebody who came by an address has no such page.
 */
export function goBack(router: Router, to: RouteLocationRaw) {
  const { back } = router.options.history.state
  const isThere = typeof back === 'string' && router.resolve(back).name === router.resolve(to).name
  if (isThere) router.back()
  else void router.replace(to)
}
