import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const electronState = vi.hoisted(() => ({
  isPackaged: true
}))

vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return electronState.isPackaged
    },
    getPath: vi.fn(() => 'C:/user-data')
  }
}))

import {
  resolveFfmpegPath,
  resolveFfprobePath,
  resolveFasterWhisperScript
} from '../../src/main/services/path-utils'

let resourcesPath: string
const originalResourcesPath = process.resourcesPath

beforeAll(async () => {
  resourcesPath = await mkdtemp(join(tmpdir(), 'auto-video-editor-resources-'))
  Object.defineProperty(process, 'resourcesPath', { configurable: true, value: resourcesPath })

  await createFile(join(resourcesPath, 'resources', 'ffmpeg', 'ffmpeg.exe'))
  await createFile(join(resourcesPath, 'resources', 'ffmpeg', 'ffprobe.exe'))
  await createFile(join(resourcesPath, 'resources', 'asr', 'transcribe_faster_whisper.py'))
})

afterAll(async () => {
  Object.defineProperty(process, 'resourcesPath', { configurable: true, value: originalResourcesPath })
  await rm(resourcesPath, { recursive: true, force: true })
})

describe('packaged tool paths', () => {
  it('uses the bundled FFmpeg executable', () => {
    expect(resolveFfmpegPath()).toBe(join(resourcesPath, 'resources', 'ffmpeg', 'ffmpeg.exe'))
  })

  it('uses the bundled FFprobe executable', () => {
    expect(resolveFfprobePath()).toBe(join(resourcesPath, 'resources', 'ffmpeg', 'ffprobe.exe'))
  })

  it('uses the bundled faster-whisper script', () => {
    expect(resolveFasterWhisperScript()).toBe(join(resourcesPath, 'resources', 'asr', 'transcribe_faster_whisper.py'))
  })
})

async function createFile(path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, '')
}
