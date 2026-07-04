import type { MediaAsset, MediaKind } from './types'

export interface ProbeStream {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  sample_rate?: string
  channels?: number
}

export interface DetailedProbe {
  format?: {
    duration?: string
    format_name?: string
    tags?: Record<string, string | undefined>
  }
  streams?: ProbeStream[]
}

export interface ParsedProbeMetadata {
  durationMs?: number
  width?: number
  height?: number
  fps?: number
  metadata: NonNullable<MediaAsset['metadata']>
}

export function detectMediaKind(params: { inputPath: string; streams?: ProbeStream[] }): MediaKind {
  if (isImagePath(params.inputPath)) {
    return 'image'
  }

  const streams = params.streams ?? []
  if (streams.some((stream) => stream.codec_type === 'video')) {
    return 'video'
  }
  if (streams.some((stream) => stream.codec_type === 'audio')) {
    return 'audio'
  }

  throw new Error(`Unsupported media type: ${params.inputPath}`)
}

export function parseDetailedProbe(probe: DetailedProbe): ParsedProbeMetadata {
  const videoStream = probe.streams?.find((stream) => stream.codec_type === 'video')
  const audioStream = probe.streams?.find((stream) => stream.codec_type === 'audio')
  const tags = probe.format?.tags ?? {}

  return {
    durationMs: parseDurationMs(probe.format?.duration),
    width: videoStream?.width,
    height: videoStream?.height,
    fps: parseFps(videoStream?.avg_frame_rate),
    metadata: {
      container: probe.format?.format_name,
      videoCodec: videoStream?.codec_name,
      audioCodec: audioStream?.codec_name,
      sampleRate: parseNumber(audioStream?.sample_rate),
      channels: audioStream?.channels,
      createdAt: parseIsoDate(tags.creation_time),
      gps: parseGps(tags.location)
    }
  }
}

export function sortMediaAssets(assets: MediaAsset[]): MediaAsset[] {
  return [...assets].sort((a, b) => {
    const aTime = toTimestamp(a.metadata?.createdAt)
    const bTime = toTimestamp(b.metadata?.createdAt)

    if (aTime !== undefined && bTime !== undefined && aTime !== bTime) {
      return aTime - bTime
    }

    if (aTime !== undefined && bTime === undefined) {
      return -1
    }

    if (aTime === undefined && bTime !== undefined) {
      return 1
    }

    return fileName(a.path).localeCompare(fileName(b.path), undefined, { sensitivity: 'base' })
  })
}

export function normalizeMediaAsset(asset: MediaAsset): MediaAsset {
  return {
    ...asset,
    originalPath: asset.originalPath ?? asset.path,
    metadata: asset.metadata ?? {},
    workingFiles: asset.workingFiles ?? {},
    ingestStatus: asset.ingestStatus ?? 'original'
  }
}

function isImagePath(inputPath: string): boolean {
  return /\.(avif|bmp|gif|jpeg|jpg|png|webp)$/i.test(inputPath)
}

function parseDurationMs(value?: string): number | undefined {
  if (!value) {
    return undefined
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed * 1000) : undefined
}

function parseFps(value?: string): number | undefined {
  if (!value || value === '0/0') {
    return undefined
  }

  const [numerator, denominator] = value.split('/').map(Number)
  if (!denominator) {
    return Number.isFinite(numerator) ? numerator : undefined
  }

  return Math.round((numerator / denominator) * 100) / 100
}

function parseNumber(value?: string): number | undefined {
  if (!value) {
    return undefined
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function parseIsoDate(value?: string): string | undefined {
  if (!value) {
    return undefined
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function parseGps(value?: string): NonNullable<MediaAsset['metadata']>['gps'] {
  if (!value) {
    return undefined
  }

  const match = value.match(/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/)
  if (!match) {
    return undefined
  }

  const latitude = Number(match[1])
  const longitude = Number(match[2])
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return undefined
  }

  return { latitude, longitude }
}

function toTimestamp(value?: string): number | undefined {
  if (!value) {
    return undefined
  }

  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? undefined : parsed
}

function fileName(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path
}
