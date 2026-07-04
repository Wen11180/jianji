export interface CancelTaskResult {
  canceled: boolean
}

interface CancellationEntry {
  controller: AbortController
  references: number
}

export class CancellationRegistry {
  private readonly tasks = new Map<string, CancellationEntry>()

  async run<T>(taskId: string | undefined, task: (signal?: AbortSignal) => Promise<T>): Promise<T> {
    if (!taskId) {
      return task()
    }

    const entry = this.acquire(taskId)
    try {
      return await task(entry.controller.signal)
    } finally {
      this.release(taskId, entry)
    }
  }

  cancel(taskId: string): CancelTaskResult {
    const entry = this.tasks.get(taskId)
    if (!entry) {
      return { canceled: false }
    }

    entry.controller.abort()
    return { canceled: true }
  }

  private acquire(taskId: string): CancellationEntry {
    const existing = this.tasks.get(taskId)
    if (existing) {
      existing.references += 1
      return existing
    }

    const entry = {
      controller: new AbortController(),
      references: 1
    }
    this.tasks.set(taskId, entry)
    return entry
  }

  private release(taskId: string, entry: CancellationEntry): void {
    entry.references -= 1
    if (entry.references <= 0 && this.tasks.get(taskId) === entry) {
      this.tasks.delete(taskId)
    }
  }
}
