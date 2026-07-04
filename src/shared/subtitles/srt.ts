import type { SubtitleCue } from '../types'

const SRT_TIME_PATTERN = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/

export function formatSrtTime(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms))
  const hours = Math.floor(safeMs / 3_600_000)
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000)
  const seconds = Math.floor((safeMs % 60_000) / 1000)
  const milliseconds = safeMs % 1000

  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0')
  ].join(':') + `,${String(milliseconds).padStart(3, '0')}`
}

export function parseSrtTime(value: string): number {
  const match = value.trim().match(SRT_TIME_PATTERN)
  if (!match) {
    throw new Error(`Invalid SRT timestamp: ${value}`)
  }

  const [, hours, minutes, seconds, milliseconds] = match
  return (
    Number(hours) * 3_600_000 +
    Number(minutes) * 60_000 +
    Number(seconds) * 1000 +
    Number(milliseconds)
  )
}

export function parseSrt(input: string): SubtitleCue[] {
  return input
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, index) => {
      const lines = block.split('\n')
      const timingLine = lines.find((line) => line.includes('-->'))
      if (!timingLine) {
        throw new Error(`Invalid SRT cue at block ${index + 1}`)
      }

      const timingIndex = lines.indexOf(timingLine)
      const [start, end] = timingLine.split('-->').map((part) => part.trim())
      const text = lines.slice(timingIndex + 1).join('\n')

      return {
        id: `cue-${index + 1}`,
        startMs: parseSrtTime(start),
        endMs: parseSrtTime(end),
        text
      }
    })
}

export function serializeSrt(cues: SubtitleCue[]): string {
  return cues
    .map((cue, index) => [
      String(index + 1),
      `${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}`,
      cue.text,
      ''
    ].join('\n'))
    .join('\n')
}
