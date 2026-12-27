export const glide = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'

export function intoSight(
  element: Element | null | undefined,
  block: ScrollLogicalPosition = 'nearest',
  behavior = glide(),
) {
  element?.scrollIntoView?.({ block, behavior })
}
