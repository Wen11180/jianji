import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '@shared/project/create-project'
import type { MediaAsset } from '@shared/types'
import { getTimelineAudioSegmentsFromProject } from '../../src/renderer/src/store/editor-store'

describe('timeline audio export segments', () => {
  it('derives audio export segments with input paths and timeline offsets', () => {
    const project = createEmptyProject('Audio Timeline')
    project.media = [
      media('video-1', 'video.mp4', 'video'),
      media('music-1', 'music.wav', 'audio')
    ]
    project.tracks = [
      {
        id: 'audio-track',
        kind: 'audio',
        name: '音频轨',
        clips: [
          {
            id: 'music-clip',
            mediaId: 'music-1',
            trackId: 'audio-track',
            sourceStartMs: 1000,
            sourceEndMs: 4000,
            timelineStartMs: 2000,
            timelineEndMs: 5000
          }
        ]
      }
    ]

    expect(getTimelineAudioSegmentsFromProject(project)).toEqual([
      {
        inputPath: 'music.wav',
        startMs: 1000,
        endMs: 4000,
        timelineStartMs: 2000,
        volume: 1
      }
    ])
  })

  it('adds subtitle cue windows to audio export segments for automatic ducking', () => {
    const project = createEmptyProject('Audio Timeline')
    project.media = [
      media('music-1', 'music.wav', 'audio')
    ]
    project.tracks = [
      {
        id: 'audio-track',
        kind: 'audio',
        name: '音频轨',
        clips: [
          {
            id: 'music-clip',
            mediaId: 'music-1',
            trackId: 'audio-track',
            sourceStartMs: 0,
            sourceEndMs: 5000,
            timelineStartMs: 2000,
            timelineEndMs: 7000
          }
        ]
      }
    ]
    project.subtitles = [
      {
        id: 'subtitle-track',
        name: '字幕轨',
        language: 'zh-CN',
        style: { fontFamily: 'Arial', fontSize: 24, color: '#ffffff', position: 'bottom' },
        cues: [
          { id: 'before', startMs: 500, endMs: 1500, text: 'before music' },
          { id: 'voice', startMs: 2500, endMs: 3400, text: 'voice over music' },
          { id: 'after', startMs: 7100, endMs: 8000, text: 'after music' }
        ]
      }
    ]

    expect(getTimelineAudioSegmentsFromProject(project)).toEqual([
      {
        inputPath: 'music.wav',
        startMs: 0,
        endMs: 5000,
        timelineStartMs: 2000,
        volume: 1,
        duckingWindows: [
          { startMs: 2500, endMs: 3400 }
        ]
      }
    ])
  })
})

function media(id: string, path: string, kind: MediaAsset['kind']): MediaAsset {
  return { id, path, kind }
}
