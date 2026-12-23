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
    expect(loader.state.waiting).toBe(false)
    expect(await loader.preload()).toBe(true)
    expect(read.mock.calls).toEqual([
      ['a', false],
      ['b', true],
    ])
  })

  it('keeps a request waiting until a retry succeeds', async () => {
    let online = false
    const loader = createContentLoader(files, async () => {
      if (!online) throw Error('offline')
    })
    let done = false
    const request = loader.load(['one']).then(() => (done = true))
    await flush()
    expect(loader.state).toEqual({ waiting: true, failed: true })
    loader.retry()
    await flush()
    expect(done).toBe(false)
    expect(loader.state.failed).toBe(true)
    online = true
    loader.retry()
    await request
    expect(loader.state).toEqual({ waiting: false, failed: false })
  })

  it('reports an incomplete preload without an error message', async () => {
    const loader = createContentLoader(files, async (file) => {
      if (file === 'b') throw Error('offline')
    })
    loader.warm(['three'])
    expect(await loader.preload()).toBe(false)
    expect(loader.state.failed).toBe(false)
  })
})
