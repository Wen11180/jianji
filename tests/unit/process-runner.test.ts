import { describe, expect, it } from 'vitest'
import { runProcess } from '../../src/main/services/process-runner'

describe('runProcess cancellation', () => {
  it('kills a running child process when the signal is aborted', async () => {
    const controller = new AbortController()
    const running = runProcess(
      process.execPath,
      ['-e', 'setTimeout(() => {}, 1000)'],
      { signal: controller.signal } as never
    )

    setTimeout(() => controller.abort(), 10)

    await expect(running).rejects.toThrow('任务已取消')
  })
})
