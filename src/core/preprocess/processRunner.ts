import { execFile, type ChildProcess } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

export interface ProcessResult {
  stdout: string
  stderr: string
  exitCode: number
}

export interface ProcessOptions {
  timeout?: number
  maxBuffer?: number
}

/**
 * 执行外部进程
 */
export async function runProcess(
  command: string,
  args: string[],
  options: ProcessOptions = {}
): Promise<ProcessResult> {
  const { timeout = 300000, maxBuffer = 50 * 1024 * 1024 } = options

  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      timeout,
      maxBuffer,
      windowsHide: true
    })

    return {
      stdout: stdout || '',
      stderr: stderr || '',
      exitCode: 0
    }
  } catch (error: any) {
    return {
      stdout: error.stdout || '',
      stderr: error.stderr || '',
      exitCode: error.code || 1
    }
  }
}

/**
 * 执行进程并实时输出
 */
export function runProcessStreaming(
  command: string,
  args: string[],
  onStdout?: (data: string) => void,
  onStderr?: (data: string) => void
): ChildProcess {
  const proc = execFile(command, args, { windowsHide: true })

  if (proc.stdout) {
    proc.stdout.on('data', (data) => onStdout?.(data.toString()))
  }
  if (proc.stderr) {
    proc.stderr.on('data', (data) => onStderr?.(data.toString()))
  }

  return proc
}
