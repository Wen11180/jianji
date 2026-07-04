import { describe, expect, it } from 'vitest'
import { MediaIngestService } from '@main/services/media-ingest-service'
import type { DetailedProbe } from '@shared/media-ingest'

describe('MediaIngestService', () => {
  it('inspects and sorts mixed media assets from detailed probe results', async () => {
    const service = new MediaIngestService({
      probeDetailed: async (inputPath) => probes[inputPath]
    }, { createId: (path) => `asset:${path}` })

    const assets = await service.ingestMany(['late.mp4', 'cover.jpg', 'early.wav'])

    expect(assets.map((asset) => asset.path)).toEqual(['early.wav', 'late.mp4', 'cover.jpg'])
    expect(assets[0]).toMatchObject({
      id: 'asset:early.wav',
      kind: 'audio',
      originalPath: 'early.wav',
      durationMs: 3000,
      metadata: {
        audioCodec: 'pcm_s16le',
        sampleRate: 48000,
        channels: 2,
        createdAt: '2026-06-08T09:00:00.000Z'
      },
      ingestStatus: 'original',
      workingFiles: {}
    })
    expect(assets[1].kind).toBe('video')
    expect(assets[2].kind).toBe('image')
  })

  it('marks a video asset normalized without changing its original path', async () => {
    const calls: Array<{ inputPath: string; outputPath: string; frameRate?: number }> = []
    const service = new MediaIngestService({
      probeDetailed: async (inputPath) => probes[inputPath],
      normalizeVideo: async (inputPath, outputPath, options) => {
        calls.push({ inputPath, outputPath, frameRate: options?.frameRate })
      }
    }, { createId: (path) => `asset:${path}` })

    const [asset] = await service.ingestMany(['late.mp4'])
    const normalized = await service.normalize(asset, 'work/late-normalized.mp4', { frameRate: 30 })

    expect(calls).toEqual([{ inputPath: 'late.mp4', outputPath: 'work/late-normalized.mp4', frameRate: 30 }])
    expect(normalized.path).toBe('late.mp4')
    expect(normalized.originalPath).toBe('late.mp4')
    expect(normalized.workingFiles?.normalizedPath).toBe('work/late-normalized.mp4')
    expect(normalized.ingestStatus).toBe('normalized')
  })
})

const probes: Record<string, DetailedProbe> = {
  'late.mp4': {
    format: {
      duration: '8',
      format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
      tags: { creation_time: '2026-06-08T10:00:00Z' }
    },
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, avg_frame_rate: '30/1' },
      { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 }
    ]
  },
  'early.wav': {
    format: {
      duration: '3',
      format_name: 'wav',
      tags: { creation_time: '2026-06-08T09:00:00Z' }
    },
    streams: [
      { codec_type: 'audio', codec_name: 'pcm_s16le', sample_rate: '48000', channels: 2 }
    ]
  },
  'cover.jpg': {
    format: { format_name: 'image2' },
    streams: []
  }
}
