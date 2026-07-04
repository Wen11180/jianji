import { spawn } from 'node:child_process'
import { createTaskCanceledError, throwIfTaskCanceled } from '@shared/task-cancellation'

export interface RunProcessOptions {
  cwd?: string
  signal?: AbortSignal
  onStdout?: (chunk: string) => void
  onStderr?: (chunk: string) => void
}

export interface RunProcessResult {
  stdout: string
  stderr: string
}

export function runProcess(command: string, args: string[], options: RunProcessOptions = {}): Promise<RunProcessResult> {
  return new Promise((resolve, reject) => {
    try {
      throwIfTaskCanceled(options.signal)
    } catch (error) {
      reject(error)
      return
    }

    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: true
    })

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      stdout += text
      options.onStdout?.(text)
    })

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      stderr += text
      options.onStderr?.(text)
    })

    const cleanup = (): void => {
      options.signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = (): void => {
      child.kill()
    }

    options.signal?.addEventListener('abort', onAbort, { once: true })

    child.on('error', (error) => {
      cleanup()
      reject(error)
    })
    child.on('close', (code) => {
      cleanup()
      if (options.signal?.aborted) {
        reject(createTaskCanceledError())
        return
      }

      if (code === 0) {
        resolve({ stdout, stderr })
        return
      }

      const error = new Error(`${command} exited with code ${code}`)
      Object.assign(error, { stdout, stderr, code })
      reject(error)
    })
  })
}
