import { describe, expect, it, vi } from 'vitest'
import { createContentLoader } from '../contentLoader'

const files = [
  { file: 'a', owners: ['one', 'two'] },
  { file: 'b', owners: ['three'] },
]
const flush = () => new Promise((resolve) => setTimeout(resolve))

describe('content loader', () => {
  it('fetches a shared file once and ignores courses without a file', async () => {
    const read = vi.fn<(file: string, background: boolean) => Promise<void>>().mockResolvedValue()
    const loader = createContentLoader(files, read)
    await Promise.all([loader.load(['one']), loader.load(['two']), loader.load(['unknown'])])
    expect(read.mock.calls).toEqual([['a', false]])
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 1 })
    loader.warm(['one', 'three'])
    expect(read.mock.calls).toEqual([
      ['a', false],
      ['b', true],
    ])
    // A view that already shows the course list notices the file.
    await flush()
    expect(loader.state.loaded).toBe(2)
  })

  it('keeps a request waiting until a retry succeeds', async () => {
    let online = false
    const loader = createContentLoader(files, async () => {
      if (!online) throw Error('offline')
    })
    let done = false
    const request = loader.load(['one']).then(() => (done = true))
    await flush()
    expect(loader.state).toEqual({ waiting: true, failed: true, loaded: 0 })
    loader.retry()
    await flush()
    expect(done).toBe(false)
    expect(loader.state.failed).toBe(true)
    online = true
    loader.retry()
    await request
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 1 })
  })

  it('resumes every failed request as soon as one file arrives', async () => {
    let online = false
    const loader = createContentLoader(files, async () => {
      if (!online) throw Error('offline')
    })
    const first = loader.load(['one'])
    await flush()
    expect(loader.state.failed).toBe(true)
    online = true
    await loader.load(['three'])
    await first
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 2 })
  })

  it('forgets what a page needed once the learner has left it', async () => {
    const stop: ((error: Error) => void)[] = []
    let online = false
    const loader = createContentLoader(files, (file) =>
      online ? Promise.resolve() : new Promise((_, fail) => file && stop.push(fail)),
    )
    const old = vi.fn<() => void>()
    void loader.load(['one']).then(old)
    stop[0]!(Error('offline'))
    void loader.load(['three']).then(old)
    await flush()
    expect(loader.state).toEqual({ waiting: true, failed: true, loaded: 0 })
    loader.leave()
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 0 })
    // The second file fails only now. The next page does not need it, so it says nothing.
    stop[1]!(Error('offline'))
    await flush()
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 0 })
    // The next page asks for its own texts, and its message comes and goes as before.
    const next = loader.load(['one'])
    stop[2]!(Error('offline'))
    await flush()
    expect(loader.state).toEqual({ waiting: true, failed: true, loaded: 0 })
    online = true
    loader.retry()
    await next
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 1 })
    expect(old).not.toHaveBeenCalled()
  })

  it('shows no error message for a file that it fetches ahead', async () => {
    const loader = createContentLoader(files, async () => {
      throw Error('offline')
    })
    loader.warm(['three'])
    await flush()
    expect(loader.state).toEqual({ waiting: false, failed: false, loaded: 0 })
  })
})
