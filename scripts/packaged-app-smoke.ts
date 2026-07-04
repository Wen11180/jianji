import { spawn } from 'node:child_process'
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { access, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

type SpawnedProcess = {
  pid?: number
  exitCode: number | null
  signalCode: NodeJS.Signals | null
  on(event: 'error', listener: (error: Error) => void): unknown
  once(event: 'error', listener: (error: Error) => void): unknown
  once(event: 'close', listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown
  off(event: 'error', listener: (error: Error) => void): unknown
  off(event: 'close', listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown
  kill(signal?: NodeJS.Signals | number): boolean
}

type SpawnProcess = (
  command: string,
  args?: readonly string[],
  options?: SpawnOptions
) => SpawnedProcess

export type PackagedAppSmokeOptions = {
  appPath?: string
  cwd?: string
  launch?: boolean
  startupMs?: number
  stopTimeoutMs?: number
  spawnProcess?: SpawnProcess
}

export type PackagedAppSmokeResult = {
  appPath: string
  launched: boolean
  pid?: number
}

export function resolvePackagedAppPath(cwd = process.cwd()): string {
  const appDir = process.env.RELEASE_APP_DIR ?? join(cwd, 'release', 'win-unpacked')
  return join(appDir, '自动剪辑工具.exe')
}

export async function verifyPackagedAppFile(appPath: string): Promise<void> {
  try {
    await access(appPath)
  } catch {
    throw new Error(`Packaged app was not found: ${appPath}`)
  }

  const info = await stat(appPath)
  if (!info.isFile() || info.size <= 0) {
    throw new Error(`Packaged app is empty or not a file: ${appPath}`)
  }
}

export async function runPackagedAppSmoke(
  options: PackagedAppSmokeOptions = {}
): Promise<PackagedAppSmokeResult> {
  const appPath = options.appPath ?? resolvePackagedAppPath(options.cwd)
  await verifyPackagedAppFile(appPath)

  if (options.launch === false) {
    return { appPath, launched: false }
  }

  const spawnProcess = options.spawnProcess ?? spawn
  const child = spawnProcess(appPath, ['--disable-gpu'], {
    cwd: dirname(appPath),
    stdio: 'ignore',
    windowsHide: true
  })

  try {
    await waitForStartedProcess(child, options.startupMs ?? 3000)
    return { appPath, launched: true, pid: child.pid }
  } finally {
    await stopProcess(child, options.stopTimeoutMs ?? 2000)
  }
}

async function waitForStartedProcess(child: SpawnedProcess, startupMs: number): Promise<void> {
  if (!child.pid) {
    throw new Error('Packaged app launch did not return a process id')
  }

  await new Promise<void>((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      resolvePromise()
    }, startupMs)

    const onError = (error: Error): void => {
      cleanup()
      reject(error)
    }

    const onClose = (code: number | null, signal: NodeJS.Signals | null): void => {
      cleanup()
      reject(new Error(`Packaged app exited before smoke window: code=${code} signal=${signal}`))
    }

    const cleanup = (): void => {
      clearTimeout(timer)
      child.off('error', onError)
      child.off('close', onClose)
    }

    child.once('error', onError)
    child.once('close', onClose)
  })
}

async function stopProcess(child: SpawnedProcess, stopTimeoutMs: number): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return
  }

  child.kill()

  await new Promise<void>((resolvePromise) => {
    const timer = setTimeout(resolvePromise, stopTimeoutMs)
    child.once('close', () => {
      clearTimeout(timer)
      resolvePromise()
    })
  })
}

function readNumber(value: string | undefined, flag: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${flag} must be a non-negative number`)
  }
  return parsed
}

function readCliOptions(args: string[]): PackagedAppSmokeOptions {
  const options: PackagedAppSmokeOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--static-only' || arg === '--no-launch') {
      options.launch = false
    } else if (arg === '--app') {
      options.appPath = resolve(args[++index] ?? '')
    } else if (arg === '--startup-ms') {
      options.startupMs = readNumber(args[++index], arg)
    } else if (arg === '--stop-timeout-ms') {
      options.stopTimeoutMs = readNumber(args[++index], arg)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

async function main(): Promise<void> {
  const result = await runPackagedAppSmoke(readCliOptions(process.argv.slice(2)))
  if (result.launched) {
    console.log(`Packaged app smoke verified: ${result.appPath} launched with pid ${result.pid}`)
  } else {
    console.log(`Packaged app static smoke verified: ${result.appPath}`)
  }
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && currentFile === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
