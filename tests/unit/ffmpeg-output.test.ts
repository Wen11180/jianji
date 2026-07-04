import { describe, expect, it } from 'vitest'
import { parseSceneDetectOutput, parseSilenceDetectOutput } from '@main/services/ffmpeg-output'

describe('FFmpeg output parsing', () => {
  it('parses silencedetect output into millisecond ranges', () => {
    const ranges = parseSilenceDetectOutput([
      '[silencedetect @ 000001] silence_start: 1.234',
      '[silencedetect @ 000001] silence_end: 2.789 | silence_duration: 1.555',
      '[silencedetect @ 000001] silence_start: 5',
      '[silencedetect @ 000001] silence_end: 6.25 | silence_duration: 1.25'
    ].join('\n'))

    expect(ranges).toEqual([
      { startMs: 1234, endMs: 2789 },
      { startMs: 5000, endMs: 6250 }
    ])
  })

  it('parses scene boundary timestamps from showinfo output', () => {
    const boundaries = parseSceneDetectOutput([
      '[Parsed_showinfo_1 @ 000001] n: 12 pts: 14808 pts_time:1.234 pos: 1234',
      '[Parsed_showinfo_1 @ 000001] n: 51 pts: 60000 pts_time:5 pos: 4321',
      '[Parsed_showinfo_1 @ 000001] n: 51 pts: 60000 pts_time:5 pos: 4321'
    ].join('\n'))

    expect(boundaries).toEqual([
      { timeMs: 1234 },
      { timeMs: 5000 }
    ])
  })
})
