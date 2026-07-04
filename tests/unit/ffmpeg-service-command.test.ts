import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  runProcess: vi.fn().mockResolvedValue({ stdout: '', stderr: '' }),
  withAtomicOutput: vi.fn(async (targetPath: string, produce: (path: string) => Promise<void>) => produce(targetPath))
}))

vi.mock('../../src/main/services/process-runner', () => ({
  runProcess: mocks.runProcess
}))

vi.mock('../../src/main/services/atomic-file', () => ({
  withAtomicOutput: mocks.withAtomicOutput
}))

import { FfmpegService } from '../../src/main/services/ffmpeg-service'

describe('FfmpegService export commands', () => {
  beforeEach(() => {
    mocks.runProcess.mockClear()
    mocks.withAtomicOutput.mockClear()
  })

  it('stages final video exports through atomic output replacement', async () => {
    const service = new FfmpegService({ ffmpegPath: 'ffmpeg-test', ffprobePath: 'ffprobe-test' })

    await service.exportVideo(
      'C:/clips/input.mp4',
      'C:/exports/final.mp4',
      [{ startMs: 0, endMs: 1000 }]
    )

    expect(mocks.withAtomicOutput).toHaveBeenCalledWith('C:/exports/final.mp4', expect.any(Function))
  })

  it('passes the selected encoding preset to final export renders', async () => {
    const service = new FfmpegService({ ffmpegPath: 'ffmpeg-test', ffprobePath: 'ffprobe-test' })

    await service.exportVideo(
      'C:/clips/input.mp4',
      'C:/exports/final.mp4',
      [{ startMs: 0, endMs: 1000 }],
      undefined,
      undefined,
      undefined,
      'slow'
    )

    expectFinalPreset('slow')
  })

  it('passes the selected encoding preset to timeline export renders', async () => {
    const service = new FfmpegService({ ffmpegPath: 'ffmpeg-test', ffprobePath: 'ffprobe-test' })

    await service.exportTimelineVideo(
      'C:/exports/timeline.mp4',
      [{ inputPath: 'C:/clips/input.mp4', startMs: 0, endMs: 1000 }],
      { encodingPreset: 'veryfast' }
    )

    expectFinalPreset('veryfast')
  })
})

function expectFinalPreset(expectedPreset: string): void {
  const lastArgs = mocks.runProcess.mock.calls.at(-1)?.[1]

  expect(lastArgs).toEqual(expect.arrayContaining(['-preset', expectedPreset]))
}
