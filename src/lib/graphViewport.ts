export type Point = { x: number; y: number }
export type View = Point & { scale: number }
export type Size = { width: number; height: number }
export const FIT: View = { scale: 1, x: 0, y: 0 }
export const MAX_ZOOM = 3

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}
export function keepOnScreen(view: View, size: Size): View {
  return {
    scale: view.scale,
    x: clamp(view.x, size.width * (1 - view.scale), 0),
    y: clamp(view.y, size.height * (1 - view.scale), 0),
  }
}
export function zoomBetween(
  start: View,
  requested: number,
  from: Point,
  to: Point,
  size: Size,
): View {
  const scale = clamp(requested, 1, MAX_ZOOM)
  const factor = scale / start.scale
  return keepOnScreen(
    { scale, x: to.x - (from.x - start.x) * factor, y: to.y - (from.y - start.y) * factor },
    size,
  )
}
