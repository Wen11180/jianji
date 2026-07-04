import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import ffmpegStatic from 'ffmpeg-static'
import ffprobeStatic from 'ffprobe-static'
import { FfmpegService } from '@main/services/ffmpeg-service'

const fixturePath = join(process.cwd(), 'fixtures', 'sample-10s.mp4')
const audioFixturePath = join(process.cwd(), 'fixtures', 'sample-10s.wav')
const FFMPEG_EXPORT_TEST_TIMEOUT_MS = 15_000

describe('FfmpegService integration', () => {
  it('probes a real fixture video', async () => {
    expect(existsSync(fixturePath)).toBe(true)

    const service = createService()
    const media = await service.probe(fixturePath)

    expect(media.kind).toBe('video')
    expect(media.durationMs ?? 0).toBeGreaterThanOrEqual(9_500)
    expect(media.width).toBe(1280)
    expect(media.height).toBe(720)
  })

  it('probes detailed video and audio metadata from real fixtures', async () => {
    expect(existsSync(fixturePath)).toBe(true)
    expect(existsSync(audioFixturePath)).toBe(true)

    const service = createService()
    const videoProbe = await service.probeDetailed(fixturePath)
    const audioProbe = await service.probeDetailed(audioFixturePath)

    expect(videoProbe.streams?.some((stream) => stream.codec_type === 'video')).toBe(true)
    expect(videoProbe.streams?.some((stream) => stream.codec_type === 'audio')).toBe(true)
    expect(audioProbe.streams?.some((stream) => stream.codec_type === 'audio')).toBe(true)
  })

  it('normalizes a real fixture video to a probeable working MP4', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-normalize-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'normalized.mp4')

    try {
      await service.normalizeVideo(fixturePath, outputPath, { frameRate: 30 })

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.kind).toBe('video')
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(9_500)
      expect(exported.fps).toBe(30)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('normalizes a real fixture audio file to 48kHz stereo WAV', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-normalize-audio-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'normalized.wav')

    try {
      await service.normalizeAudio(audioFixturePath, outputPath)

      expect(existsSync(outputPath)).toBe(true)
      const probe = await service.probeDetailed(outputPath)
      const audioStream = probe.streams?.find((stream) => stream.codec_type === 'audio')
      expect(audioStream?.sample_rate).toBe('48000')
      expect(audioStream?.channels).toBe(2)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('analyzes BPM, beat markers, events, and waveform through real audio decode', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-audio-analysis-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const clickTrackPath = join(workDir, 'click-track.wav')

    try {
      await writeFile(clickTrackPath, createClickTrackWav({ bpm: 120, durationMs: 4000 }))

      const analysis = await service.analyzeAudio(clickTrackPath)

      expect(analysis.bpm).toBe(120)
      expect(analysis.beatMarkersMs.slice(0, 4)).toEqual([0, 500, 1000, 1500])
      expect(analysis.events.length).toBeGreaterThan(0)
      expect(analysis.waveformPeaks.length).toBeGreaterThan(0)
      expect(analysis.enhancementSummary).toContain('音量标准化可用')
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('detects scene boundaries from a real fixture video', async () => {
    const service = createService()

    const boundaries = await service.detectSceneBoundaries(fixturePath, { threshold: 0.35 })

    expect(Array.isArray(boundaries)).toBe(true)
    expect(boundaries.every((boundary) => boundary.timeMs > 0)).toBe(true)
  })

  it('extracts a thumbnail image from a real fixture video', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-thumbnail-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'thumb.jpg')

    try {
      await service.extractThumbnail(fixturePath, outputPath)

      expect(existsSync(outputPath)).toBe(true)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  })

  it('exports the full video when keepSegments is empty', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-service-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'full-export.mp4')

    try {
      await service.exportVideo(fixturePath, outputPath, [])

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(9_500)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports a video with the requested output size', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-output-size-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'vertical-export.mp4')

    try {
      await service.exportVideo(fixturePath, outputPath, [], undefined, undefined, { width: 360, height: 640 })

      const exported = await service.probe(outputPath)
      expect(exported.width).toBe(360)
      expect(exported.height).toBe(640)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports a clip with burned-in SRT subtitles', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-subtitle-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'subtitle-export.mp4')

    try {
      await service.exportVideo(
        fixturePath,
        outputPath,
        [{ startMs: 0, endMs: 2500 }],
        [
          '1',
          '00:00:00,000 --> 00:00:02,000',
          'Hello subtitle',
          ''
        ].join('\n'),
        {
          fontFamily: 'Arial',
          fontSize: 24,
          color: '#ffffff',
          position: 'bottom'
        }
      )

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(2_000)
      expect(exported.durationMs ?? 0).toBeLessThanOrEqual(3_200)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports timeline segments from multiple source videos', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-multisource-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const secondSourcePath = join(workDir, 'second-source.mp4')
    const outputPath = join(workDir, 'multi-source-export.mp4')

    try {
      await service.renderClip(fixturePath, secondSourcePath, 3000, 7000)
      await service.exportTimelineVideo(outputPath, [
        { inputPath: fixturePath, startMs: 0, endMs: 2000 },
        { inputPath: secondSourcePath, startMs: 1000, endMs: 3000 }
      ])

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(3_500)
      expect(exported.durationMs ?? 0).toBeLessThanOrEqual(5_000)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports timeline segments with a fade transition', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-transition-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'transition-export.mp4')

    try {
      await service.exportTimelineVideo(
        outputPath,
        [
          { inputPath: fixturePath, startMs: 0, endMs: 2000 },
          { inputPath: fixturePath, startMs: 3000, endMs: 5000 }
        ],
        {
          transitions: [
            { kind: 'fade', durationMs: 500 }
          ]
        }
      )

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(3_000)
      expect(exported.durationMs ?? 0).toBeLessThan(3_900)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports timeline segments with chained slide and zoom transitions', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-transition-chain-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'transition-chain-export.mp4')

    try {
      await service.exportTimelineVideo(
        outputPath,
        [
          { inputPath: fixturePath, startMs: 0, endMs: 1500 },
          { inputPath: fixturePath, startMs: 2000, endMs: 3500 },
          { inputPath: fixturePath, startMs: 4000, endMs: 5500 }
        ],
        {
          transitions: [
            { kind: 'slide', durationMs: 300 },
            { kind: 'zoom', durationMs: 300 }
          ]
        }
      )

      expect(existsSync(outputPath)).toBe(true)
      const exported = await service.probe(outputPath)
      expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(3_000)
      expect(exported.durationMs ?? 0).toBeLessThan(4_400)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)

  it('exports timeline video with mixed audio track segments', async () => {
    const service = createService()
    const workDir = join(tmpdir(), `ffmpeg-audio-mix-test-${Date.now()}`)
    await mkdir(workDir, { recursive: true })
    const outputPath = join(workDir, 'audio-mix-export.mp4')

    try {
      await service.exportTimelineVideo(
        outputPath,
        [{ inputPath: fixturePath, startMs: 0, endMs: 3000 }],
        {
          audioSegments: [
            {
              inputPath: audioFixturePath,
              startMs: 0,
              endMs: 2000,
              timelineStartMs: 500,
              volume: 0.4,
              duckingWindows: [
                { startMs: 900, endMs: 1600 }
              ]
            }
          ]
        }
      )

      expect(existsSync(outputPath)).toBe(true)
      const probe = await service.probeDetailed(outputPath)
      expect(probe.streams?.some((stream) => stream.codec_type === 'video')).toBe(true)
      expect(probe.streams?.some((stream) => stream.codec_type === 'audio')).toBe(true)
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }, FFMPEG_EXPORT_TEST_TIMEOUT_MS)
})

function createService(): FfmpegService {
  if (!ffmpegStatic) {
    throw new Error('ffmpeg-static did not provide a path')
  }

  return new FfmpegService({
    ffmpegPath: ffmpegStatic,
    ffprobePath: ffprobeStatic.path
  })
}

function createClickTrackWav(options: { bpm: number; durationMs: number }): Buffer {
  const sampleRate = 4000
  const channelCount = 1
  const bitsPerSample = 16
  const bytesPerSample = bitsPerSample / 8
  const sampleCount = Math.round(sampleRate * options.durationMs / 1000)
  const intervalSamples = Math.round(sampleRate * 60_000 / options.bpm / 1000)
  const clickSamples = Math.round(sampleRate * 0.02)
  const dataSize = sampleCount * channelCount * bytesPerSample
  const buffer = Buffer.alloc(44 + dataSize)

  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channelCount, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * channelCount * bytesPerSample, 28)
  buffer.writeUInt16LE(channelCount * bytesPerSample, 32)
  buffer.writeUInt16LE(bitsPerSample, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)

  for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
    const inClick = sampleIndex % intervalSamples < clickSamples
    const value = inClick ? (sampleIndex % 2 === 0 ? 0.95 : -0.95) : 0
    buffer.writeInt16LE(Math.round(value * 32767), 44 + sampleIndex * bytesPerSample)
  }

  return buffer
}
