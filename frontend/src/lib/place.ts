/** Life interrupts lessons. The step that the learner has reached stays for a week, also after the app was closed. */
const NAME = 'osblp.place.v1'
const WEEK = 7 * 86_400_000

export function place(lesson: string, now = Date.now()): number {
  try {
    const [name, step, at] = JSON.parse(localStorage.getItem(NAME) ?? '[]') as [
      string,
      number,
      number,
    ]
    return name === lesson && Number.isInteger(step) && step > 0 && now - at < WEEK ? step : 0
  } catch {
    return 0
  }
}

export function keepPlace(lesson: string, step: number, now = Date.now()) {
  try {
    localStorage.setItem(NAME, JSON.stringify([lesson, step, now]))
  } catch {
    // Without storage the lesson starts again after a reload.
  }
}
