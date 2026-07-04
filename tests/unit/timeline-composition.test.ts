import { describe, expect, it } from 'vitest'
import { createDefaultAudioAnalysisResult, createDefaultSmartEditState } from '@shared/project/create-project'
import { buildTimelineCompositionPlan } from '@shared/timeline-composition'
import type { ProjectFile, TimelineClip, TimelineTrack } from '@shared/types'

describe('timeline composition plan', () => {
  it('orders timeline clips into video, audio, and subtitle layers', () => {
    const project = projectWith({
      media: [
        media('video-1', 'video.mp4', 'video'),
        media('audio-1', 'music.wav', 'audio')
      ],
      tracks: [
        track('audio-track', 'audio', [
          clip('audio-clip', 'audio-1', 'audio-track', 0, 8000, 0, 8000)
        ]),
        track('video-track', 'video', [
          clip('video-b', 'video-1', 'video-track', 5000, 7000, 3000, 5000),
          clip('video-a', 'video-1', 'video-track', 1000, 4000, 0, 3000)
        ])
      ],
      subtitles: [
        {
          id: 'subtitle-track',
          name: '字幕',
          language: 'zh-CN',
          style: { fontFamily: 'Arial', fontSize: 24, color: '#fff', position: 'bottom' },
          cues: [
            { id: 'cue-1', startMs: 500, endMs: 2500, text: 'hello' }
          ]
        }
      ]
    })

    const plan = buildTimelineCompositionPlan(project)

    expect(plan.durationMs).toBe(8000)
    expect(plan.videoItems.map((item) => item.clipId)).toEqual(['video-a', 'video-b'])
    expect(plan.audioItems.map((item) => item.clipId)).toEqual(['audio-clip'])
    expect(plan.subtitleItems).toEqual([
      {
        cueId: 'cue-1',
        trackId: 'subtitle-track',
        timeline: { startMs: 500, endMs: 2500 },
        text: 'hello'
      }
    ])
    expect(plan.singleSourceVideoExport).toEqual({
      inputPath: 'video.mp4',
      mediaId: 'video-1',
      keepSegments: [
        { startMs: 1000, endMs: 4000 },
        { startMs: 5000, endMs: 7000 }
      ]
    })
    expect(plan.warnings).toEqual([])
  })

  it('creates timeline export segments when video timeline uses multiple source media files', () => {
    const project = projectWith({
      media: [
        media('camera-a', 'a.mp4', 'video'),
        media('camera-b', 'b.mp4', 'video')
      ],
      tracks: [
        track('video-track', 'video', [
          clip('clip-a', 'camera-a', 'video-track', 0, 1000, 0, 1000),
          clip('clip-b', 'camera-b', 'video-track', 0, 1000, 1000, 2000)
        ])
      ]
    })

    const plan = buildTimelineCompositionPlan(project)

    expect(plan.singleSourceVideoExport).toBeUndefined()
    expect(plan.timelineVideoExport).toEqual({
      segments: [
        { inputPath: 'a.mp4', startMs: 0, endMs: 1000 },
        { inputPath: 'b.mp4', startMs: 0, endMs: 1000 }
      ]
    })
    expect(plan.warnings).toEqual([])
  })
})

function projectWith(patch: Partial<ProjectFile>): ProjectFile {
  return {
    version: 2,
    name: 'Composition',
    createdAt: '2026-06-08T00:00:00.000Z',
    updatedAt: '2026-06-08T00:00:00.000Z',
    selectedTemplateId: 'talking-head',
    outputSettings: {
      aspectRatio: '16:9',
      durationLabel: 'full',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: false
    },
    runtimeSettings: {
      modelMode: 'local',
      gpuAcceleration: 'off',
      telemetryEnabled: false
    },
    media: [],
    tracks: [],
    subtitles: [],
    productClips: [],
    settings: {
      width: 1920,
      height: 1080,
      frameRate: 30
    },
    ...patch,
    markers: patch.markers ?? [],
    speakers: patch.speakers ?? [],
    multicam: patch.multicam ?? { speakerCameraMediaIds: {} },
    exportHistory: patch.exportHistory ?? [],
    audioAnalysis: patch.audioAnalysis ?? createDefaultAudioAnalysisResult(),
    smartEdit: patch.smartEdit ?? createDefaultSmartEditState()
  }
}

function media(id: string, path: string, kind: ProjectFile['media'][number]['kind']): ProjectFile['media'][number] {
  return { id, path, kind }
}

function track(id: string, kind: TimelineTrack['kind'], clips: TimelineClip[]): TimelineTrack {
  return { id, kind, name: id, clips }
}

function clip(
  id: string,
  mediaId: string,
  trackId: string,
  sourceStartMs: number,
  sourceEndMs: number,
  timelineStartMs: number,
  timelineEndMs: number
): TimelineClip {
  return {
    id,
    mediaId,
    trackId,
    sourceStartMs,
    sourceEndMs,
    timelineStartMs,
    timelineEndMs
  }
}
