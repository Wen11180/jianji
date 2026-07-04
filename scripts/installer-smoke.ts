import { spawn } from 'node:child_process'
import type { SpawnOptions } from 'node:child_process'
import { readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

type SpawnedProcess = {
  pid?: number
  exitCode: number | null
  signalCode: NodeJS.Signals | null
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

export const SAFE_INSTALLER_PROBE_ARGS = ['/?'] as const

export type InstallerSmokeOptions = {
  installerPath?: string
  releaseDir?: string
  cwd?: string
  spawnCheck?: boolean
  earlyStateMs?: number
  stopTimeoutMs?: number
  spawnProcess?: SpawnProcess
}

export type InstallerSmokeResult = {
  installerPath: string
  mode: 'static-only' | 'spawn-check'
  spawned: boolean
  pid?: number
  status?: 'responded' | 'early-state-timeout'
  exitCode?: number | null
  signalCode?: NodeJS.Signals | null
}

export async function resolveInstallerPath(options: {
  cwd?: string
  releaseDir?: string
} = {}): Promise<string> {
  const releaseDir = options.releaseDir ?? join(options.cwd ?? process.cwd(), 'release')
  const entries = await readdir(releaseDir)
  const installerName = entries
    .filter((name) => name.endsWith('.exe') && name.includes('Setup'))
    .sort()
    .at(-1)

  if (!installerName) {
    throw new Error(`No NSIS installer was found in ${releaseDir}`)
  }

  return join(releaseDir, installerName)
}

export async function verifyInstallerFile(installerPath: string): Promise<void> {
  let info

  try {
    info = await stat(installerPath)
  } catch {
    throw new Error(`Installer was not found: ${installerPath}`)
  }

  if (!info.isFile() || info.size <= 0) {
    throw new Error(`Installer is empty or not a file: ${installerPath}`)
  }
}

export async function runInstallerSmoke(
  options: InstallerSmokeOptions = {}
): Promise<InstallerSmokeResult> {
  const installerPath =
    options.installerPath ?? await resolveInstallerPath({
      cwd: options.cwd,
      releaseDir: options.releaseDir
    })

  await verifyInstallerFile(installerPath)

  if (!options.spawnCheck) {
    return {
      installerPath,
      mode: 'static-only',
      spawned: false
    }
  }

  const spawnProcess = options.spawnProcess ?? spawn
  const child = spawnProcess(installerPath, SAFE_INSTALLER_PROBE_ARGS, {
    cwd: dirname(installerPath),
    stdio: 'ignore',
    windowsHide: true
  })
  const pid = child.pid

  if (!pid) {
    throw new Error('Installer probe did not return a process id')
  }

  const probeResult = await waitForInstallerProbe(child, options.earlyStateMs ?? 1500)

  if (probeResult.status === 'early-state-timeout') {
    await stopProcess(child, options.stopTimeoutMs ?? 2000)
    return {
      installerPath,
      mode: 'spawn-check',
      spawned: true,
      pid,
      status: probeResult.status
    }
  }

  return {
    installerPath,
    mode: 'spawn-check',
    spawned: true,
    pid,
    status: probeResult.status,
    exitCode: probeResult.exitCode,
    signalCode: probeResult.signalCode
  }
}

async function waitForInstallerProbe(
  child: SpawnedProcess,
  earlyStateMs: number
): Promise<
  | { status: 'responded'; exitCode: number | null; signalCode: NodeJS.Signals | null }
  | { status: 'early-state-timeout' }
> {
  return await new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      resolvePromise({ status: 'early-state-timeout' })
    }, earlyStateMs)

    const onError = (error: Error): void => {
      cleanup()
      reject(error)
    }

    const onClose = (code: number | null, signal: NodeJS.Signals | null): void => {
      cleanup()
      resolvePromise({
        status: 'responded',
        exitCode: code,
        signalCode: signal
      })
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

function readCliOptions(args: string[]): InstallerSmokeOptions {
  const options: InstallerSmokeOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--installer') {
      options.installerPath = resolve(args[++index] ?? '')
    } else if (arg === '--release-dir') {
      options.releaseDir = resolve(args[++index] ?? '')
    } else if (arg === '--spawn-check') {
      options.spawnCheck = true
    } else if (arg === '--static-only') {
      options.spawnCheck = false
    } else if (arg === '--early-state-ms') {
      options.earlyStateMs = readNumber(args[++index], arg)
    } else if (arg === '--stop-timeout-ms') {
      options.stopTimeoutMs = readNumber(args[++index], arg)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

async function main(): Promise<void> {
  const result = await runInstallerSmoke(readCliOptions(process.argv.slice(2)))
  console.log(JSON.stringify(result, null, 2))
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && currentFile === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
