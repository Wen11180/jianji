import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  resolvePackagedAppPath,
  runPackagedAppSmoke,
  verifyPackagedAppFile
} from '../../scripts/packaged-app-smoke'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('packaged app smoke', () => {
  it('resolves the default win-unpacked exe path', () => {
    expect(resolvePackagedAppPath('C:\\workspace')).toBe(
      'C:\\workspace\\release\\win-unpacked\\自动剪辑工具.exe'
    )
  })

  it('verifies that the packaged app exe exists and is not empty', async () => {
    const dir = await createTempDir()
    const exePath = join(dir, '自动剪辑工具.exe')
    await writeFile(exePath, 'fake exe')

    await expect(verifyPackagedAppFile(exePath)).resolves.toBeUndefined()
    await expect(verifyPackagedAppFile(join(dir, 'missing.exe'))).rejects.toThrow(
      'Packaged app was not found'
    )
  })

  it('can run a static-only smoke without launching the app', async () => {
    const dir = await createTempDir()
    const exePath = join(dir, '自动剪辑工具.exe')
    await writeFile(exePath, 'fake exe')

    await expect(runPackagedAppSmoke({ appPath: exePath, launch: false })).resolves.toEqual({
      appPath: exePath,
      launched: false
    })
  })

  it('launches the packaged app, waits for it to stay alive, and terminates it', async () => {
    const dir = await createTempDir()
    const exePath = join(dir, '自动剪辑工具.exe')
    await writeFile(exePath, 'fake exe')
    const child = new FakeChildProcess(1234)

    await expect(
      runPackagedAppSmoke({
        appPath: exePath,
        spawnProcess: () => child,
        startupMs: 1,
        stopTimeoutMs: 50
      })
    ).resolves.toEqual({
      appPath: exePath,
      launched: true,
      pid: 1234
    })
    expect(child.wasKilled).toBe(true)
  })
})

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'packaged-app-smoke-'))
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
    setTimeout(() => {
      this.exitCode = 0
      this.emit('close', 0, null)
    }, 0)
    return true
  }
}
