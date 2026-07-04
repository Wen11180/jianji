import { describe, expect, it } from 'vitest'
import type { MediaAsset } from '@shared/types'
import {
  detectMediaKind,
  normalizeMediaAsset,
  parseDetailedProbe,
  sortMediaAssets
} from '@shared/media-ingest'

describe('media ingest helpers', () => {
  it('detects video, audio, and image assets from probe streams and paths', () => {
    expect(detectMediaKind({
      inputPath: 'C:/clips/take.mov',
      streams: [{ codec_type: 'video' }, { codec_type: 'audio' }]
    })).toBe('video')

    expect(detectMediaKind({
      inputPath: 'C:/clips/music.wav',
      streams: [{ codec_type: 'audio' }]
    })).toBe('audio')

    expect(detectMediaKind({
      inputPath: 'C:/clips/cover.jpeg',
      streams: []
    })).toBe('image')

    expect(detectMediaKind({
      inputPath: 'C:/clips/frame.png',
      streams: [{ codec_type: 'video', codec_name: 'png' }]
    })).toBe('image')
  })

  it('parses detailed ffprobe metadata needed for sorting and normalization decisions', () => {
    const metadata = parseDetailedProbe({
      format: {
        duration: '12.345',
        format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
        tags: {
          creation_time: '2026-06-08T10:11:12.000000Z',
          location: '+31.2304+121.4737/'
        }
      },
      streams: [
        {
          codec_type: 'video',
          codec_name: 'h264',
          width: 1920,
          height: 1080,
          avg_frame_rate: '30000/1001'
        },
        {
          codec_type: 'audio',
          codec_name: 'aac',
          sample_rate: '48000',
          channels: 2
        }
      ]
    })

    expect(metadata.durationMs).toBe(12_345)
    expect(metadata.width).toBe(1920)
    expect(metadata.height).toBe(1080)
    expect(metadata.fps).toBe(29.97)
    expect(metadata.metadata).toEqual({
      container: 'mov,mp4,m4a,3gp,3g2,mj2',
      videoCodec: 'h264',
      audioCodec: 'aac',
      sampleRate: 48000,
      channels: 2,
      createdAt: '2026-06-08T10:11:12.000Z',
      gps: {
        latitude: 31.2304,
        longitude: 121.4737
      }
    })
  })

  it('sorts assets by captured time before falling back to filename', () => {
    const assets: MediaAsset[] = [
      asset('z-last.mp4', '2026-06-08T10:00:00.000Z'),
      asset('b-no-date.mp4'),
      asset('a-no-date.mp4'),
      asset('early.mp4', '2026-06-08T09:00:00.000Z')
    ]

    expect(sortMediaAssets(assets).map((item) => item.path)).toEqual([
      'early.mp4',
      'z-last.mp4',
      'a-no-date.mp4',
      'b-no-date.mp4'
    ])
  })

  it('normalizes legacy assets with ingest defaults without changing original paths', () => {
    const legacy: MediaAsset = {
      id: 'legacy-1',
      path: 'C:/clips/legacy.mp4',
      kind: 'video',
      durationMs: 1000
    }

    expect(normalizeMediaAsset(legacy)).toEqual({
      ...legacy,
      ingestStatus: 'original',
      originalPath: 'C:/clips/legacy.mp4',
      metadata: {},
      workingFiles: {}
    })
  })
})

function asset(path: string, createdAt?: string): MediaAsset {
  return {
    id: path,
    path,
    kind: 'video',
    metadata: createdAt ? { createdAt } : {}
  }
}
