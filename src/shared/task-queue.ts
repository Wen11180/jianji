export interface SerialTaskQueue {
  enqueue: <T>(task: () => Promise<T>) => Promise<T>
  pendingCount: () => number
  isRunning: () => boolean
  isIdle: () => boolean
}

export function createSerialTaskQueue(): SerialTaskQueue {
  let running = false
  const pending: Array<() => void> = []

  function runNext(): void {
    if (running || pending.length === 0) {
      return
    }

    const next = pending.shift()
    next?.()
  }

  return {
    enqueue: <T>(task: () => Promise<T>): Promise<T> => new Promise<T>((resolve, reject) => {
      const run = async (): Promise<void> => {
        running = true
        try {
          resolve(await task())
        } catch (error) {
          reject(error)
        } finally {
          running = false
          runNext()
        }
      }

      pending.push(() => {
        void run()
      })
      runNext()
    }),
    pendingCount: () => pending.length,
    isRunning: () => running,
    isIdle: () => !running && pending.length === 0
  }
}
