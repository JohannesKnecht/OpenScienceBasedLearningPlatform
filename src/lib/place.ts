const NAME = 'osblp.place.v1'
const WEEK = 7 * 86_400_000

export function previousPlace() {
  try {
    const [key] = JSON.parse(localStorage.getItem(NAME) ?? '[]')
    return typeof key === 'string' && place(key) ? key : undefined
  } catch {
    return undefined
  }
}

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

  }
}
