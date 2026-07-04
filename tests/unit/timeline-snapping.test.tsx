import { describe, expect, it } from 'vitest'
import { snapTimeMs } from '@renderer/components/Timeline'
import type { SubtitleTrack } from '@shared/types'

describe('timeline snapping', () => {
  it('snaps timeline seek times by frame, second, subtitle boundary, and beat marker', () => {
    const subtitles: SubtitleTrack[] = [{
      id: 'subtitle-track',
      name: '字幕轨',
      language: 'zh-CN',
      style: {
        fontFamily: 'Microsoft YaHei',
        fontSize: 32,
        color: '#ffffff',
        position: 'bottom'
      },
      cues: [{ id: 'cue-1', startMs: 1000, endMs: 2500, text: '字幕' }]
    }]

    expect(snapTimeMs(34, { mode: 'frame', frameRate: 30, subtitleTracks: subtitles, beatMarkersMs: [] })).toBeCloseTo(33.333, 2)
    expect(snapTimeMs(1510, { mode: 'second', frameRate: 30, subtitleTracks: subtitles, beatMarkersMs: [] })).toBe(2000)
    expect(snapTimeMs(930, { mode: 'subtitle', frameRate: 30, subtitleTracks: subtitles, beatMarkersMs: [] })).toBe(1000)
    expect(snapTimeMs(740, { mode: 'beat', frameRate: 30, subtitleTracks: subtitles, beatMarkersMs: [0, 500, 1000] })).toBe(500)
    expect(snapTimeMs(740, { mode: 'none', frameRate: 30, subtitleTracks: subtitles, beatMarkersMs: [0, 500, 1000] })).toBe(740)
  })
})
