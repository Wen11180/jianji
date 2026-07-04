import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  runInstallerSmoke,
  SAFE_INSTALLER_PROBE_ARGS,
  verifyInstallerFile
} from '../../scripts/installer-smoke'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('installer smoke', () => {
  it('verifies an installer file without launching it by default', async () => {
    const dir = await createTempDir()
    const installerPath = join(dir, '自动剪辑工具 Setup 0.1.0.exe')
    await writeFile(installerPath, 'fake installer')
    let spawned = false

    await expect(
      runInstallerSmoke({
        installerPath,
        spawnProcess: () => {
          spawned = true
          return new FakeChildProcess(1)
        }
      })
    ).resolves.toEqual({
      installerPath,
      mode: 'static-only',
      spawned: false
    })
    expect(spawned).toBe(false)
  })

  it('rejects missing or empty installer files before any spawn check', async () => {
    const dir = await createTempDir()
    const emptyInstallerPath = join(dir, '自动剪辑工具 Setup 0.1.0.exe')
    await writeFile(emptyInstallerPath, '')

    await expect(verifyInstallerFile(join(dir, 'missing.exe'))).rejects.toThrow(
      'Installer was not found'
    )
    await expect(verifyInstallerFile(emptyInstallerPath)).rejects.toThrow(
      'Installer is empty or not a file'
    )
  })

  it('runs the installer only with safe probe arguments and accepts an immediate response', async () => {
    const dir = await createTempDir()
    const installerPath = join(dir, '自动剪辑工具 Setup 0.1.0.exe')
    await writeFile(installerPath, 'fake installer')
    const child = new FakeChildProcess(1234)
    let observedArgs: readonly string[] = []
    let observedWindowsHide: boolean | undefined

    const resultPromise = runInstallerSmoke({
      installerPath,
      spawnCheck: true,
      spawnProcess: (_command, args, options) => {
        observedArgs = args ?? []
        observedWindowsHide = options?.windowsHide
        setTimeout(() => child.close(0), 0)
        return child
      }
    })

    await expect(resultPromise).resolves.toEqual({
      installerPath,
      mode: 'spawn-check',
      spawned: true,
      pid: 1234,
      status: 'responded',
      exitCode: 0,
      signalCode: null
    })
    expect(observedArgs).toEqual(SAFE_INSTALLER_PROBE_ARGS)
    expect(observedWindowsHide).toBe(true)
    expect(child.wasKilled).toBe(false)
  })

  it('kills a safely probed installer after the early-state timeout', async () => {
    const dir = await createTempDir()
    const installerPath = join(dir, '自动剪辑工具 Setup 0.1.0.exe')
    await writeFile(installerPath, 'fake installer')
    const child = new FakeChildProcess(5678)

    await expect(
      runInstallerSmoke({
        installerPath,
        spawnCheck: true,
        spawnProcess: () => child,
        earlyStateMs: 1,
        stopTimeoutMs: 50
      })
    ).resolves.toEqual({
      installerPath,
      mode: 'spawn-check',
      spawned: true,
      pid: 5678,
      status: 'early-state-timeout'
    })
    expect(child.wasKilled).toBe(true)
  })
})

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'installer-smoke-'))
  tempDirs.push(dir)
  return dir
}

class FakeChildProcess extends EventEmitter {
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  wasKilled = false

  constructor(readonly pid: number) {
    super()
  }

  kill(): boolean {
    this.wasKilled = true
    setTimeout(() => this.close(null, 'SIGTERM'), 0)
    return true
  }

  close(code: number | null, signal: NodeJS.Signals | null = null): void {
    this.exitCode = code
    this.signalCode = signal
    this.emit('close', code, signal)
  }
}
