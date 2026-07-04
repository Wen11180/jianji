import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { withAtomicOutput, writeFileAtomic } from '../../src/main/services/atomic-file'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((path) => rm(path, { recursive: true, force: true })))
})

describe('atomic file output', () => {
  it('replaces an existing text file only after the new content is complete', async () => {
    const dir = await createTempDir()
    const targetPath = join(dir, 'project.veproj')
    await writeFile(targetPath, 'old', 'utf8')

    await writeFileAtomic(targetPath, 'new', 'utf8')

    expect(await readFile(targetPath, 'utf8')).toBe('new')
    expect(await readdir(dir)).toEqual(['project.veproj'])
  })

  it('keeps the existing output and removes the temporary file when production fails', async () => {
    const dir = await createTempDir()
    const targetPath = join(dir, 'output.mp4')
    await writeFile(targetPath, 'old-video')

    await expect(withAtomicOutput(targetPath, async (temporaryPath) => {
      await writeFile(temporaryPath, 'partial-video')
      throw new Error('render failed')
    })).rejects.toThrow('render failed')

    expect(await readFile(targetPath, 'utf8')).toBe('old-video')
    expect(await readdir(dir)).toEqual(['output.mp4'])
  })

  it('commits a completed output using a temporary path with the original extension', async () => {
    const dir = await createTempDir()
    const targetPath = join(dir, 'output.mp4')
    let temporaryPath = ''

    await withAtomicOutput(targetPath, async (path) => {
      temporaryPath = path
      await writeFile(path, 'complete-video')
    })

    expect(temporaryPath).toMatch(/\.tmp\.mp4$/)
    expect(await readFile(targetPath, 'utf8')).toBe('complete-video')
    expect(await readdir(dir)).toEqual(['output.mp4'])
  })
})

async function createTempDir(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), 'auto-video-editor-atomic-'))
  tempDirs.push(path)
  return path
}
