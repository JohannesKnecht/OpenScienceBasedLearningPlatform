import { shallowReactive } from 'vue'

export interface ContentLoader {
  /** For the loading message and the retry button. */
  state: { waiting: boolean; failed: boolean }
  /** Resolves once the texts of these courses are ready. It keeps waiting for a retry. */
  load(courses: string[]): Promise<void>
  /** Fetch likely next texts without a loading message. */
  warm(courses: string[]): void
  /** Fetch everything else. Resolves to false if a file is still missing. */
  preload(): Promise<boolean>
  retry(): void
}

/** Each file holds the texts of the courses listed in `owners`. */
export function createContentLoader(
  files: readonly { file: string; owners: readonly string[] }[],
  read: (file: string, background: boolean) => Promise<void>,
): ContentLoader {
  const state = shallowReactive({ waiting: false, failed: false })
  const fileOf = new Map(files.flatMap((row) => row.owners.map((id) => [id, row.file] as const)))
  const ready = new Set<string>()
  const jobs = new Map<string, Promise<void>>()
  let blocked: (() => void)[] = []
  let waiting = 0

  function start(file: string, background: boolean) {
    let job = jobs.get(file)
    if (!job) {
      job = read(file, background).then(
        () => void ready.add(file),
        (error) => {
          jobs.delete(file)
          throw error
        },
      )
      jobs.set(file, job)
    }
    return job
  }
  function missing(courses: string[]) {
    const wanted = new Set(courses.flatMap((id) => fileOf.get(id) ?? []))
    return [...wanted].filter((file) => !ready.has(file))
  }

  return {
    state,
    async load(courses) {
      if (!missing(courses).length) return
      waiting++
      state.waiting = true
      try {
        for (;;) {
          try {
            await Promise.all(missing(courses).map((file) => start(file, false)))
            return
          } catch {
            state.failed = true
            await new Promise<void>((resolve) => blocked.push(resolve))
          }
        }
      } finally {
        state.waiting = --waiting > 0
      }
    },
    warm(courses) {
      for (const file of missing(courses)) start(file, true).catch(() => {})
    },
    async preload() {
      const queue = files.map((row) => row.file)
      async function work() {
        for (let file = queue.shift(); file; file = queue.shift()) {
          if (!ready.has(file)) await start(file, true).catch(() => {})
        }
      }
      await Promise.all([work(), work(), work()])
      return files.every((row) => ready.has(row.file))
    },
    retry() {
      state.failed = false
      const resume = blocked
      blocked = []
      for (const resolve of resume) resolve()
    },
  }
}
