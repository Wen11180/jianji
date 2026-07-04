import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  class FakeEmitter {
    private readonly listeners = new Map<string, Array<(...args: unknown[]) => void>>()

    on(event: string, handler: (...args: unknown[]) => void): this {
      this.listeners.set(event, [...(this.listeners.get(event) ?? []), handler])
      return this
    }

    emit(event: string, ...args: unknown[]): boolean {
      for (const handler of this.listeners.get(event) ?? []) {
        handler(...args)
      }
      return true
    }
  }

  const child = new FakeEmitter() as FakeEmitter & {
    stdout: FakeEmitter
    stderr: FakeEmitter
    kill: ReturnType<typeof vi.fn>
  }
  child.stdout = new FakeEmitter()
  child.stderr = new FakeEmitter()
  child.kill = vi.fn()

  return {
    child,
    spawn: vi.fn(() => child)
  }
})

vi.mock('node:child_process', () => ({
  default: { spawn: mocks.spawn },
  spawn: mocks.spawn
}))

describe('runProcess close handling', () => {
  it('waits for close before rejecting an aborted process', async () => {
    const { runProcess } = await import('../../src/main/services/process-runner')
    const controller = new AbortController()
    let settled = false

    const running = runProcess('ffmpeg', ['-version'], { signal: controller.signal })
    running.catch(() => {
      settled = true
    })

    controller.abort()
    await Promise.resolve()

    expect(mocks.child.kill).toHaveBeenCalledTimes(1)
    expect(settled).toBe(false)

    mocks.child.emit('close', null)

    await expect(running).rejects.toThrow('任务已取消')
  })
})
