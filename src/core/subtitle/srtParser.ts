export interface SubtitleSegment {
  id: string
  index: number
  startTime: string
  endTime: string
  startMs: number
  endMs: number
  text: string
}

/**
 * 解析 SRT 文本为字幕段落
 */
export function parseSrt(srtContent: string): SubtitleSegment[] {
  const segments: SubtitleSegment[] = []
  const blocks = srtContent.trim().split(/\n\s*\n/)

  for (const block of blocks) {
    const lines = block.trim().split('\n')
    if (lines.length < 3) continue

    const index = parseInt(lines[0], 10)
    const timeMatch = lines[1].match(/(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})/)
    if (!timeMatch) continue

    const startTime = timeMatch[1]
    const endTime = timeMatch[2]
    const text = lines.slice(2).join('\n').trim()

    segments.push({
      id: `subtitle-${index}`,
      index,
      startTime,
      endTime,
      startMs: srtTimeToMs(startTime),
      endMs: srtTimeToMs(endTime),
      text
    })
  }

  return segments
}

/**
 * 将字幕段落导出为 SRT 文本
 */
export function exportSrt(segments: SubtitleSegment[]): string {
  return segments
    .map((seg, i) => {
      const index = i + 1
      const startTime = msToSrtTime(seg.startMs)
      const endTime = msToSrtTime(seg.endMs)
      return `${index}\n${startTime} --> ${endTime}\n${seg.text}`
    })
    .join('\n\n')
}

/**
 * SRT 时间格式转毫秒
 */
export function srtTimeToMs(time: string): number {
  const [hours, minutes, rest] = time.split(':')
  const [seconds, ms] = rest.split(',')
  return (
    parseInt(hours) * 3600000 +
    parseInt(minutes) * 60000 +
    parseInt(seconds) * 1000 +
    parseInt(ms)
  )
}

/**
 * 毫秒转 SRT 时间格式
 */
export function msToSrtTime(ms: number): string {
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor((ms % 3600000) / 60000)
  const seconds = Math.floor((ms % 60000) / 1000)
  const milliseconds = ms % 1000

  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0')
  ].join(':') + ',' + String(milliseconds).padStart(3, '0')
}

/**
 * 格式化时间为显示格式（mm:ss）
 */
export function formatTime(ms: number): string {
  const minutes = Math.floor(ms / 60000)
  const seconds = Math.floor((ms % 60000) / 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
