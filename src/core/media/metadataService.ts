import type { MediaAsset } from '@shared/types'

export interface MediaMetadata {
  durationMs: number
  width: number
  height: number
  fps: number
  codec?: string
}

export interface MetadataService {
  probe(filePath: string): Promise<MediaAsset>
}

/**
 * 从 ffprobe JSON 输出解析媒体元数据
 */
export function parseProbeOutput(output: string): MediaMetadata {
  const parsed = JSON.parse(output)
  const videoStream = parsed.streams?.find((s: any) => s.codec_type === 'video')

  return {
    durationMs: parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 1000) : 0,
    width: videoStream?.width ?? 0,
    height: videoStream?.height ?? 0,
    fps: parseFps(videoStream?.avg_frame_rate),
    codec: videoStream?.codec_name
  }
}

function parseFps(value?: string): number {
  if (!value || value === '0/0') return 0
  const [num, den] = value.split('/').map(Number)
  return den ? Math.round((num / den) * 100) / 100 : num
}
