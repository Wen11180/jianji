import { randomUUID } from 'node:crypto'
import {
  detectMediaKind,
  normalizeMediaAsset,
  parseDetailedProbe,
  sortMediaAssets,
  type DetailedProbe
} from '@shared/media-ingest'
import { isTaskCanceledError } from '@shared/task-cancellation'
import type { MediaAsset } from '@shared/types'

interface MediaIngestFfmpeg {
  probeDetailed(inputPath: string): Promise<DetailedProbe>
  normalizeVideo?(inputPath: string, outputPath: string, options?: { frameRate?: number; signal?: AbortSignal }): Promise<void>
  normalizeAudio?(inputPath: string, outputPath: string, options?: { signal?: AbortSignal }): Promise<void>
}

interface MediaIngestOptions {
  createId?: (inputPath: string) => string
}

export class MediaIngestService {
  private readonly createId: (inputPath: string) => string

  constructor(
    private readonly ffmpeg: MediaIngestFfmpeg,
    options: MediaIngestOptions = {}
  ) {
    this.createId = options.createId ?? (() => randomUUID())
  }

  async inspect(inputPath: string): Promise<MediaAsset> {
    const detailedProbe = await this.ffmpeg.probeDetailed(inputPath)
    const parsed = parseDetailedProbe(detailedProbe)

    return normalizeMediaAsset({
      id: this.createId(inputPath),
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
    })
  }

  async ingestMany(inputPaths: string[]): Promise<MediaAsset[]> {
    const assets = await Promise.all(inputPaths.map((inputPath) => this.inspect(inputPath)))
    return sortMediaAssets(assets)
  }

  async normalize(asset: MediaAsset, outputPath: string, options: { frameRate?: number; signal?: AbortSignal } = {}): Promise<MediaAsset> {
    const normalizedAsset = normalizeMediaAsset(asset)

    try {
      if (normalizedAsset.kind === 'video') {
        await this.ffmpeg.normalizeVideo?.(normalizedAsset.path, outputPath, options)
      } else if (normalizedAsset.kind === 'audio') {
        await this.ffmpeg.normalizeAudio?.(normalizedAsset.path, outputPath, { signal: options.signal })
      } else {
        return normalizedAsset
      }

      return {
        ...normalizedAsset,
        ingestStatus: 'normalized',
        workingFiles: {
          ...normalizedAsset.workingFiles,
          normalizedPath: outputPath
        }
      }
    } catch (error) {
      if (isTaskCanceledError(error)) {
        throw error
      }

      return {
        ...normalizedAsset,
        ingestStatus: 'failed'
      }
    }
  }
}
