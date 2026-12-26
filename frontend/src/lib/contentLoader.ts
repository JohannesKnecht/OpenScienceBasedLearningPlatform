import { shallowReactive } from 'vue'

export interface ContentLoader {
  /** For the loading message and the retry button. A view that shows a text early reads `loaded` to notice its arrival. */
  state: { waiting: boolean; failed: boolean; loaded: number }
  /** Resolves once the texts of these courses are ready. It keeps waiting for a retry. */
  load(courses: string[]): Promise<void>
  /** Fetch likely next texts without a loading message. */
  warm(courses: string[]): void
  retry(): void
  /** The learner has gone to another page. Nobody waits for the texts of the page before any more. */
  leave(): void
  /** Replaces the message about missing texts, for example in a file that holds only some courses. */
  failure?: string
}

/** Each file holds the texts of the courses listed in `owners`. */
export function createContentLoader(
  files: readonly { file: string; owners: readonly string[] }[],
  read: (file: string, background: boolean) => Promise<void>,
): ContentLoader {
  const state = shallowReactive({ waiting: false, failed: false, loaded: 0 })
  const fileOf = new Map(files.flatMap((row) => row.owners.map((id) => [id, row.file] as const)))
  const ready = new Set<string>()
  const jobs = new Map<string, Promise<void>>()
  let blocked: (() => void)[] = []
  let waiting = 0
  let page = 0

  function start(file: string, background: boolean) {
    let job = jobs.get(file)
    if (!job) {
      job = read(file, background).then(
        () => {
          ready.add(file)
          state.loaded = ready.size
          // The connection works again, so every request that failed before can go on.
          if (state.failed) retry()
        },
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
  function retry() {
    state.failed = false
    const resume = blocked
    blocked = []
    for (const resolve of resume) resolve()
  }

  return {
    state,
    async load(courses) {
      if (!missing(courses).length) return
      const asked = page
      waiting++
      state.waiting = true
      try {
        for (;;) {
          try {
            await Promise.all(missing(courses).map((file) => start(file, false)))
            return
          } catch {
            await new Promise<void>((resolve) => {
              if (asked !== page) return
              state.failed = true
              blocked.push(resolve)
            })
          }
        }
      } finally {
        if (asked === page) state.waiting = --waiting > 0
      }
    },
    warm(courses) {
      for (const file of missing(courses)) start(file, true).catch(() => {})
    },
    retry,
    leave() {
      page++
      blocked = []
      waiting = 0
      state.waiting = state.failed = false
    },
  }
}
