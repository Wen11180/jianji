export const TASK_CANCELED_MESSAGE = '任务已取消'

export function createTaskCanceledError(): Error {
  const error = new Error(TASK_CANCELED_MESSAGE)
  error.name = 'TaskCanceledError'
  return error
}

export function isTaskCanceledError(error: unknown): boolean {
  if (!error) {
    return false
  }

  if (error instanceof Error) {
    return error.name === 'TaskCanceledError' || error.message.includes(TASK_CANCELED_MESSAGE)
  }

  return String(error).includes(TASK_CANCELED_MESSAGE)
}

export function throwIfTaskCanceled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createTaskCanceledError()
  }
}
