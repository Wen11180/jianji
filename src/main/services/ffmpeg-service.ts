import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import type { ClipSettings } from '@shared/clip-advisor'
import { detectMediaKind, parseDetailedProbe, type DetailedProbe } from '@shared/media-ingest'
import type { OutputSize } from '@shared/output-settings'
import {
  buildWaveformPeaks,
  classifyAudioEvents,
  detectBeatMarkers,
  detectChorusOrClimaxRanges,
  estimateBpmFromEnergyPeaks,
  findLowEnergyRanges,
  type AudioEnergyFrame as AudioFeatureFrame
} from '@shared/audio-analysis'
import type { EncodingPreset, MediaAsset, ProjectAudioAnalysis, SubtitleStyle, TimeRange } from '@shared/types'
import type { SceneBoundary } from '@shared/visual-analysis'
import { parseSceneDetectOutput, parseSilenceDetectOutput } from './ffmpeg-output'
import { resolveFfmpegPath, resolveFfprobePath } from './path-utils'
import { runProcess } from './process-runner'
import { buildSubtitleForceStyle } from './subtitle-style'
import { buildAudioMixFilter } from './audio-mix-filter'
import type { TimelineAudioExportSegment, TimelineTransition } from '@shared/timeline-composition'
import { throwIfTaskCanceled } from '@shared/task-cancellation'
import { withAtomicOutput } from './atomic-file'

export interface TimelineVideoSegment extends TimeRange {
  inputPath: string
}

export interface ExportTimelineVideoOptions {
  audioSegments?: TimelineAudioExportSegment[]
  transitions?: TimelineTransition[]
  srtContent?: string
  subtitleStyle?: SubtitleStyle
  outputSize?: OutputSize
  encodingPreset?: EncodingPreset
  signal?: AbortSignal
}

export interface SceneDetectionOptions {
  threshold?: number
  signal?: AbortSignal
}

export interface FfmpegRunOptions {
  signal?: AbortSignal
}

const AUDIO_ANALYSIS_SAMPLE_RATE = 4000
const AUDIO_ANALYSIS_FRAME_MS = 250

export class FfmpegService {
  private readonly ffmpegPath: string
  private readonly ffprobePath: string

  constructor(paths: { ffmpegPath?: string; ffprobePath?: string } = {}) {
    this.ffmpegPath = paths.ffmpegPath ?? resolveFfmpegPath()
    this.ffprobePath = paths.ffprobePath ?? resolveFfprobePath()
  }

  async probe(inputPath: string, options: FfmpegRunOptions = {}): Promise<MediaAsset> {
    const detailedProbe = await this.probeDetailed(inputPath, options)
    const parsed = parseDetailedProbe(detailedProbe)

    return {
      id: randomUUID(),
      path: inputPath,
      originalPath: inputPath,
      kind: detectMediaKind({ inputPath, streams: detailedProbe.streams }),
      durationMs: parsed.durationMs,
      width: parsed.width,
      height: parsed.height,
      fps: parsed.fps,
      metadata: parsed.metadata,
      workingFiles: {},
      ingestStatus: 'original'
    }
  }

  async probeDetailed(inputPath: string, options: FfmpegRunOptions = {}): Promise<DetailedProbe> {
    const result = await runProcess(this.ffprobePath, [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      inputPath
    ], { signal: options.signal })

    return JSON.parse(result.stdout) as DetailedProbe
  }

  async detectSilence(inputPath: string, settings: ClipSettings, options: FfmpegRunOptions = {}): Promise<TimeRange[]> {
    const result = await runProcess(this.ffmpegPath, [
      '-hide_banner',
      '-i',
      inputPath,
      '-af',
      `silencedetect=noise=${settings.silenceThresholdDb}dB:d=${settings.minSilenceDurationMs / 1000}`,
      '-f',
      'null',
      '-'
    ], { signal: options.signal })

    return parseSilenceDetectOutput(`${result.stdout}\n${result.stderr}`)
  }

  async analyzeAudio(inputPath: string, options: FfmpegRunOptions = {}): Promise<ProjectAudioAnalysis> {
    const workDir = join(tmpdir(), `audio-analysis-${randomUUID()}`)
    const rawPath = join(workDir, 'audio.f32le')
    await mkdir(workDir, { recursive: true })

    try {
      await runProcess(this.ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        String(AUDIO_ANALYSIS_SAMPLE_RATE),
        '-f',
        'f32le',
        rawPath
      ], { signal: options.signal })

      const samples = readFloat32Samples(await readFile(rawPath))
      if (samples.length === 0) {
        return emptyAudioAnalysis()
      }

      const frames = buildAudioFeatureFrames(samples, AUDIO_ANALYSIS_SAMPLE_RATE, AUDIO_ANALYSIS_FRAME_MS)
      const durationMs = Math.round((samples.length / AUDIO_ANALYSIS_SAMPLE_RATE) * 1000)
      const bpmEstimate = estimateBpmFromEnergyPeaks(frames)

      return {
        bpm: bpmEstimate.bpm,
        beatMarkersMs: detectBeatMarkers(frames, { bpm: bpmEstimate.bpm, durationMs }),
        lowEnergyRanges: findLowEnergyRanges(frames, { thresholdRms: 0.04, minDurationMs: 1000, mergeGapMs: 300 }),
        events: classifyAudioEvents(frames).slice(0, 50),
        chorusOrClimaxRanges: detectChorusOrClimaxRanges(frames, { minDurationMs: 2500 }),
        waveformPeaks: buildWaveformPeaks(samples, { sampleRate: AUDIO_ANALYSIS_SAMPLE_RATE, bucketMs: 100 }).slice(0, 600),
        duckingAutomation: {
          enabled: false,
          reductionDb: 0,
          fadeMs: 0,
          keyframes: []
        },
        enhancementSummary: ['音量标准化可用', '降噪滤镜可用', '人声增强可用']
      }
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }

  async detectSceneBoundaries(inputPath: string, options: SceneDetectionOptions = {}): Promise<SceneBoundary[]> {
    const threshold = options.threshold ?? 0.35
    const result = await runProcess(this.ffmpegPath, [
      '-hide_banner',
      '-i',
      inputPath,
      '-vf',
      `select='gt(scene,${threshold})',showinfo`,
      '-f',
      'null',
      '-'
    ], { signal: options.signal })

    return parseSceneDetectOutput(`${result.stdout}\n${result.stderr}`)
  }

  async extractAudio(inputPath: string, outputPath: string, options: FfmpegRunOptions = {}): Promise<void> {
    // 提取音频并进行预处理：
    // 1. loudnorm: 响度标准化
    // 2. highpass=f=80: 高通滤波，去除低频噪音
    // 3. lowpass=f=8000: 低通滤波，去除高频噪音
    // 4. afftdn=nf=-25: FFT 降噪
    // 5. acompressor: 动态压缩，使音量更均匀
    const afilters = 'loudnorm,highpass=f=80,lowpass=f=8000,afftdn=nf=-25,acompressor=threshold=-20dB:ratio=3:attack=5:release=50'

    try {
      await runProcess(this.ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-sample_fmt',
        's16',
        '-af',
        afilters,
        '-f',
        'wav',
        outputPath
      ], { signal: options.signal })
    } catch (error) {
      throwIfTaskCanceled(options.signal)
      // 如果高级滤波器失败，使用简化方案
      console.warn('[FfmpegService] 高级音频滤波失败，使用简化方案')
      await runProcess(this.ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-sample_fmt',
        's16',
        '-af',
        'volume=1.5,highpass=f=80,lowpass=f=8000',
        '-f',
        'wav',
        outputPath
      ], { signal: options.signal })
    }
  }

  async renderClip(
    inputPath: string,
    outputPath: string,
    startMs: number,
    endMs: number,
    width?: number,
    height?: number,
    options: FfmpegRunOptions = {}
  ): Promise<void> {
    await mkdir(dirname(outputPath), { recursive: true })

    const args = [
      '-y',
      '-ss',
      String(startMs / 1000),
      '-to',
      String(endMs / 1000),
      '-i',
      inputPath,
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      '-preset',
      'fast'
    ]

    // 如果指定了宽高，添加缩放滤镜
    if (width && height) {
      args.push('-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`)
    }

    args.push('-movflags', '+faststart', outputPath)

    await runProcess(this.ffmpegPath, args, { signal: options.signal })
  }

  async normalizeVideo(inputPath: string, outputPath: string, options: { frameRate?: number; signal?: AbortSignal } = {}): Promise<void> {
    await mkdir(dirname(outputPath), { recursive: true })
    const frameRate = options.frameRate ?? 30

    await runProcess(this.ffmpegPath, [
      '-y',
      '-i',
      inputPath,
      '-vf',
      `fps=${frameRate}`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      outputPath
    ], { signal: options.signal })
  }

  async normalizeAudio(inputPath: string, outputPath: string, options: FfmpegRunOptions = {}): Promise<void> {
    await mkdir(dirname(outputPath), { recursive: true })

    await runProcess(this.ffmpegPath, [
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s16le',
      outputPath
    ], { signal: options.signal })
  }

  async extractThumbnail(inputPath: string, outputPath: string, options: FfmpegRunOptions = {}): Promise<void> {
    await mkdir(dirname(outputPath), { recursive: true })

    await runProcess(this.ffmpegPath, [
      '-y',
      '-ss',
      '0',
      '-i',
      inputPath,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      outputPath
    ], { signal: options.signal })
  }

  async fileExists(filePath: string): Promise<boolean> {
    try {
      await access(filePath)
      return true
    } catch {
      return false
    }
  }

  async exportVideo(
    inputPath: string,
    outputPath: string,
    keepSegments: TimeRange[],
    srtContent?: string,
    subtitleStyle?: SubtitleStyle,
    outputSize?: OutputSize,
    encodingPreset?: EncodingPreset,
    options: FfmpegRunOptions = {}
  ): Promise<void> {
    await withAtomicOutput(outputPath, (temporaryPath) => this.exportVideoToPath(
      inputPath,
      temporaryPath,
      keepSegments,
      srtContent,
      subtitleStyle,
      outputSize,
      encodingPreset,
      options
    ))
  }

  private async exportVideoToPath(
    inputPath: string,
    outputPath: string,
    keepSegments: TimeRange[],
    srtContent?: string,
    subtitleStyle?: SubtitleStyle,
    outputSize?: OutputSize,
    encodingPreset?: EncodingPreset,
    options: FfmpegRunOptions = {}
  ): Promise<void> {
    const workDir = join(tmpdir(), `auto-video-editor-${randomUUID()}`)
    await mkdir(workDir, { recursive: true })

    try {
      const segmentPaths: string[] = []
      const segments = keepSegments.length > 0 ? keepSegments : [await this.fullInputRange(inputPath, options)]
      for (const [index, segment] of segments.entries()) {
        throwIfTaskCanceled(options.signal)
        const segmentPath = join(workDir, `segment-${String(index + 1).padStart(3, '0')}.mp4`)
        await this.cutSegment(inputPath, segmentPath, segment, options)
        segmentPaths.push(segmentPath)
      }

      const joinedPath = join(workDir, `joined-${basename(outputPath)}`)
      await this.concatSegments(segmentPaths, joinedPath, options)

      if (srtContent?.trim()) {
        const srtPath = join(workDir, 'subtitles.srt')
        await writeFile(srtPath, srtContent, 'utf8')
        await this.renderFinalVideo(joinedPath, outputPath, { srtPath, subtitleStyle, outputSize, encodingPreset, signal: options.signal })
        return
      }

      await this.renderFinalVideo(joinedPath, outputPath, { outputSize, encodingPreset, signal: options.signal })
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }

  async exportTimelineVideo(
    outputPath: string,
    segments: TimelineVideoSegment[],
    optionsOrSrtContent: ExportTimelineVideoOptions | string = {},
    subtitleStyle?: SubtitleStyle
  ): Promise<void> {
    await withAtomicOutput(outputPath, (temporaryPath) => this.exportTimelineVideoToPath(
      temporaryPath,
      segments,
      optionsOrSrtContent,
      subtitleStyle
    ))
  }

  private async exportTimelineVideoToPath(
    outputPath: string,
    segments: TimelineVideoSegment[],
    optionsOrSrtContent: ExportTimelineVideoOptions | string = {},
    subtitleStyle?: SubtitleStyle
  ): Promise<void> {
    if (segments.length === 0) {
      throw new Error('No timeline segments to export')
    }

    const workDir = join(tmpdir(), `auto-video-editor-timeline-${randomUUID()}`)
    await mkdir(workDir, { recursive: true })
    const options = typeof optionsOrSrtContent === 'string'
      ? { srtContent: optionsOrSrtContent, subtitleStyle }
      : optionsOrSrtContent

    try {
      const segmentPaths: string[] = []
      for (const [index, segment] of segments.entries()) {
        throwIfTaskCanceled(options.signal)
        const segmentPath = join(workDir, `timeline-segment-${String(index + 1).padStart(3, '0')}.mp4`)
        await this.cutSegment(segment.inputPath, segmentPath, segment, options)
        segmentPaths.push(segmentPath)
      }

      const joinedPath = join(workDir, `joined-${basename(outputPath)}`)
      const renderableTransitions = getRenderableTransitions(options.transitions, segments)
      if (renderableTransitions) {
        await this.renderTimelineTransitions(segmentPaths, joinedPath, segments, renderableTransitions, options)
      } else {
        await this.concatSegments(segmentPaths, joinedPath, options)
      }

      let renderInputPath = joinedPath
      if (options.audioSegments?.length) {
        const mixedPath = options.srtContent?.trim() || options.outputSize
          ? join(workDir, `mixed-${basename(outputPath)}`)
          : outputPath
        await this.mixTimelineAudio(joinedPath, mixedPath, options.audioSegments, options)

        if (!options.srtContent?.trim() && !options.outputSize) {
          return
        }

        renderInputPath = mixedPath
      }

      if (options.srtContent?.trim()) {
        const srtPath = join(workDir, 'subtitles.srt')
        await writeFile(srtPath, options.srtContent, 'utf8')
        await this.renderFinalVideo(renderInputPath, outputPath, {
          srtPath,
          subtitleStyle: options.subtitleStyle,
          outputSize: options.outputSize,
          encodingPreset: options.encodingPreset,
          signal: options.signal
        })
        return
      }

      await this.renderFinalVideo(renderInputPath, outputPath, { outputSize: options.outputSize, encodingPreset: options.encodingPreset, signal: options.signal })
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  }

  private async mixTimelineAudio(inputPath: string, outputPath: string, audioSegments: TimelineAudioExportSegment[], options: FfmpegRunOptions = {}): Promise<void> {
    const filter = buildAudioMixFilter(audioSegments)
    await runProcess(this.ffmpegPath, [
      '-y',
      '-i',
      inputPath,
      ...filter.inputArgs,
      '-filter_complex',
      filter.filterComplex,
      '-map',
      '0:v:0',
      '-map',
      filter.outputLabel,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-shortest',
      '-movflags',
      '+faststart',
      outputPath
    ], { signal: options.signal })
  }

  private async renderTimelineTransitions(
    segmentPaths: string[],
    outputPath: string,
    segments: TimelineVideoSegment[],
    transitions: TimelineTransition[],
    options: FfmpegRunOptions = {}
  ): Promise<void> {
    const filter = buildTransitionFilter(segments, transitions)

    await runProcess(this.ffmpegPath, [
      '-y',
      ...segmentPaths.flatMap((segmentPath) => ['-i', segmentPath]),
      '-filter_complex',
      filter.filterComplex,
      '-map',
      filter.videoLabel,
      '-map',
      filter.audioLabel,
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      outputPath
    ], { signal: options.signal })
  }

  private async cutSegment(inputPath: string, outputPath: string, segment: TimeRange, options: FfmpegRunOptions = {}): Promise<void> {
    await runProcess(this.ffmpegPath, [
      '-y',
      '-ss',
      String(segment.startMs / 1000),
      '-to',
      String(segment.endMs / 1000),
      '-i',
      inputPath,
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      '-preset',
      'veryfast',
      outputPath
    ], { signal: options.signal })
  }

  private async concatSegments(segmentPaths: string[], outputPath: string, options: FfmpegRunOptions = {}): Promise<void> {
    if (segmentPaths.length === 0) {
      throw new Error('No video segments to export')
    }

    if (segmentPaths.length === 1) {
      await runProcess(this.ffmpegPath, ['-y', '-i', segmentPaths[0], '-c', 'copy', outputPath], { signal: options.signal })
      return
    }

    const listPath = join(tmpdir(), `concat-${randomUUID()}.txt`)
    const listContent = segmentPaths.map((path) => `file '${path.replace(/\\/g, '/')}'`).join('\n')
    await writeFile(listPath, listContent, 'utf8')
    try {
      await runProcess(this.ffmpegPath, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', outputPath], { signal: options.signal })
    } finally {
      await rm(listPath, { force: true })
    }
  }

  private async renderFinalVideo(
    inputPath: string,
    outputPath: string,
    options: { srtPath?: string; subtitleStyle?: SubtitleStyle; outputSize?: OutputSize; encodingPreset?: EncodingPreset; signal?: AbortSignal } = {}
  ): Promise<void> {
    const videoFilters = buildFinalVideoFilters(options)
    const args = [
      '-y',
      '-i',
      inputPath,
      ...(videoFilters.length ? ['-vf', videoFilters.join(',')] : []),
      '-c:v',
      'libx264',
      '-preset',
      options.encodingPreset ?? 'fast',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      outputPath
    ]

    await runProcess(this.ffmpegPath, args, { signal: options.signal })
  }

  private async fullInputRange(inputPath: string, options: FfmpegRunOptions = {}): Promise<TimeRange> {
    const media = await this.probe(inputPath, options)
    if (!media.durationMs || media.durationMs <= 0) {
      throw new Error('Unable to determine input duration for export')
    }

    return { startMs: 0, endMs: media.durationMs }
  }
}

function parseFps(value?: string): number | undefined {
  if (!value || value === '0/0') {
    return undefined
  }

  const [numerator, denominator] = value.split('/').map(Number)
  if (!denominator) {
    return numerator
  }

  return Math.round((numerator / denominator) * 100) / 100
}

function escapeFilterPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/:/g, '\\:')
}

function buildFinalVideoFilters(options: { srtPath?: string; subtitleStyle?: SubtitleStyle; outputSize?: OutputSize }): string[] {
  const filters: string[] = []

  if (options.outputSize) {
    filters.push(buildOutputSizeFilter(options.outputSize))
  }

  if (options.srtPath) {
    filters.push(`subtitles='${escapeFilterPath(options.srtPath)}':force_style='${buildSubtitleForceStyle(options.subtitleStyle)}'`)
  }

  return filters
}

function buildOutputSizeFilter(size: OutputSize): string {
  return [
    `scale=${size.width}:${size.height}:force_original_aspect_ratio=increase`,
    `crop=${size.width}:${size.height}:(iw-ow)/2:(ih-oh)/2`
  ].join(',')
}

function getRenderableTransitions(
  transitions: TimelineTransition[] | undefined,
  segments: TimelineVideoSegment[]
): TimelineTransition[] | undefined {
  if (segments.length < 2 || !transitions?.length) {
    return undefined
  }

  const boundaryCount = segments.length - 1
  const boundaryTransitions = transitions.slice(0, boundaryCount)

  if (boundaryTransitions.length !== boundaryCount) {
    return undefined
  }

  if (boundaryTransitions.some((transition) => transition.kind === 'cut' || transition.durationMs <= 0)) {
    return undefined
  }

  return boundaryTransitions
}

interface TransitionFilter {
  filterComplex: string
  videoLabel: string
  audioLabel: string
}

function buildTransitionFilter(segments: TimelineVideoSegment[], transitions: TimelineTransition[]): TransitionFilter {
  const filters: string[] = []
  let videoLabel = '0:v'
  let audioLabel = '0:a'
  let elapsedMs = segmentDurationMs(segments[0])

  for (let index = 1; index < segments.length; index += 1) {
    const transition = transitions[index - 1]
    const durationMs = Math.min(
      transition.durationMs,
      segmentDurationMs(segments[index - 1]),
      segmentDurationMs(segments[index])
    )
    const durationSeconds = formatSeconds(durationMs)
    const offsetSeconds = formatSeconds(Math.max(0, elapsedMs - durationMs))
    const nextVideoLabel = index === segments.length - 1 ? 'vout' : `v${index}`
    const nextAudioLabel = index === segments.length - 1 ? 'aout' : `a${index}`

    filters.push(
      `[${videoLabel}][${index}:v]xfade=transition=${toXfadeTransition(transition.kind)}:duration=${durationSeconds}:offset=${offsetSeconds}[${nextVideoLabel}]`
    )
    filters.push(`[${audioLabel}][${index}:a]acrossfade=d=${durationSeconds}[${nextAudioLabel}]`)

    videoLabel = nextVideoLabel
    audioLabel = nextAudioLabel
    elapsedMs += segmentDurationMs(segments[index]) - durationMs
  }

  return {
    filterComplex: filters.join(';'),
    videoLabel: `[${videoLabel}]`,
    audioLabel: `[${audioLabel}]`
  }
}

function toXfadeTransition(kind: TimelineTransition['kind']): string {
  if (kind === 'slide') {
    return 'slideleft'
  }

  if (kind === 'zoom') {
    return 'zoomin'
  }

  return 'fade'
}

function segmentDurationMs(segment: TimeRange): number {
  return Math.max(0, segment.endMs - segment.startMs)
}

function formatSeconds(ms: number): string {
  const seconds = ms / 1000
  return Number.isInteger(seconds) ? String(seconds) : String(Number(seconds.toFixed(6)))
}

function readFloat32Samples(buffer: Buffer): number[] {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const samples: number[] = []

  for (let offset = 0; offset + 4 <= buffer.byteLength; offset += 4) {
    const sample = view.getFloat32(offset, true)
    if (Number.isFinite(sample)) {
      samples.push(Math.max(-1, Math.min(1, sample)))
    }
  }

  return samples
}

function buildAudioFeatureFrames(samples: number[], sampleRate: number, frameMs: number): AudioFeatureFrame[] {
  const frameSize = Math.max(1, Math.round((sampleRate * frameMs) / 1000))
  const frames: AudioFeatureFrame[] = []
  let previousRms = 0

  for (let index = 0; index < samples.length; index += frameSize) {
    const frameSamples = samples.slice(index, index + frameSize)
    if (frameSamples.length === 0) {
      continue
    }

    const rms = Math.sqrt(average(frameSamples.map((sample) => sample ** 2)))
    const peak = Math.max(...frameSamples.map((sample) => Math.abs(sample)))
    const zeroCrossingRate = zeroCrossingCount(frameSamples) / Math.max(1, frameSamples.length - 1)
    const transientScore = Math.max(peak, Math.min(1, rms + Math.max(0, rms - previousRms) * 2))
    previousRms = rms

    frames.push({
      timeMs: Math.round((index / sampleRate) * 1000),
      durationMs: Math.round((frameSamples.length / sampleRate) * 1000),
      rms: rounded(rms, 3),
      peak: rounded(peak, 3),
      zeroCrossingRate: rounded(zeroCrossingRate, 3),
      spectralCentroidHz: Math.round(zeroCrossingRate * sampleRate),
      transientScore: rounded(transientScore, 3),
      tonalEnergy: rounded(Math.max(0, 1 - zeroCrossingRate * 2), 3),
      voiceProbability: estimateVoiceProbability(rms, zeroCrossingRate),
      crowdProbability: rms > 0.55 && zeroCrossingRate > 0.12 ? rounded(Math.min(1, rms + zeroCrossingRate), 2) : 0
    })
  }

  return frames
}

function emptyAudioAnalysis(): ProjectAudioAnalysis {
  return {
    bpm: 0,
    beatMarkersMs: [],
    lowEnergyRanges: [],
    events: [],
    chorusOrClimaxRanges: [],
    waveformPeaks: [],
    duckingAutomation: {
      enabled: false,
      reductionDb: 0,
      fadeMs: 0,
      keyframes: []
    },
    enhancementSummary: []
  }
}

function zeroCrossingCount(samples: number[]): number {
  let count = 0

  for (let index = 1; index < samples.length; index += 1) {
    if ((samples[index - 1] < 0 && samples[index] >= 0) || (samples[index - 1] >= 0 && samples[index] < 0)) {
      count += 1
    }
  }

  return count
}

function estimateVoiceProbability(rms: number, zeroCrossingRate: number): number {
  if (rms < 0.04) {
    return 0
  }

  const speechBandFit = 1 - Math.min(1, Math.abs(zeroCrossingRate - 0.18) / 0.18)
  return rounded(Math.max(0, Math.min(1, speechBandFit * 0.8 + rms * 0.2)), 2)
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function rounded(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}
