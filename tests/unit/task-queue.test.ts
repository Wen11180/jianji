import { describe, expect, it } from 'vitest'
import { createSerialTaskQueue } from '@shared/task-queue'

describe('serial task queue', () => {
  it('runs enqueued tasks one at a time in order', async () => {
    const queue = createSerialTaskQueue()
    const first = deferred<string>()
    const second = deferred<string>()
    const events: string[] = []

    const firstResult = queue.enqueue(async () => {
      events.push('first:start')
      await first.promise
      events.push('first:end')
      return 'first'
    })
    const secondResult = queue.enqueue(async () => {
      events.push('second:start')
      await second.promise
      events.push('second:end')
      return 'second'
    })

    await Promise.resolve()
    expect(events).toEqual(['first:start'])
    expect(queue.pendingCount()).toBe(1)
    expect(queue.isRunning()).toBe(true)

    first.resolve('first')
    await expect(firstResult).resolves.toBe('first')
    await Promise.resolve()
    expect(events).toEqual(['first:start', 'first:end', 'second:start'])

    second.resolve('second')
    await expect(secondResult).resolves.toBe('second')
    expect(events).toEqual(['first:start', 'first:end', 'second:start', 'second:end'])
    expect(queue.isIdle()).toBe(true)
  })

  it('continues running queued tasks after a failure', async () => {
    const queue = createSerialTaskQueue()
    const events: string[] = []

    const firstResult = queue.enqueue(async () => {
      events.push('first')
      throw new Error('first failed')
    })
    const secondResult = queue.enqueue(async () => {
      events.push('second')
      return 'second'
    })

    await expect(firstResult).rejects.toThrow('first failed')
    await expect(secondResult).resolves.toBe('second')
    expect(events).toEqual(['first', 'second'])
    expect(queue.isIdle()).toBe(true)
  })
})

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
} {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}
