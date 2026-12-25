/** A phone often drops a page that waits in the background. The open tab keeps the step that the learner has reached. */
const NAME = 'osblp.place'

export function place(lesson: string): number {
  try {
    const [name, step] = JSON.parse(sessionStorage.getItem(NAME) ?? '[]') as [string, number]
    return name === lesson && Number.isInteger(step) && step > 0 ? step : 0
  } catch {
    return 0
  }
}

export function keepPlace(lesson: string, step: number) {
  try {
    sessionStorage.setItem(NAME, JSON.stringify([lesson, step]))
  } catch {
    // Without storage the lesson starts again after a reload.
  }
}
