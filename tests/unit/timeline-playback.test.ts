import { describe, expect, it } from 'vitest'
import {
  buildTimelinePlaybackProgram,
  getTimelinePlaybackDuration,
  nextShuttleRate,
  resolveTimelinePlaybackTarget,
  stepTimelineFrame
} from '@shared/timeline-playback'
import { createDefaultAudioAnalysisResult, createDefaultSmartEditState } from '@shared/project/create-project'
import type { ProjectFile, TimelineClip, TimelineTrack } from '@shared/types'

describe('timeline playback', () => {
  it('builds video playback items and resolves source time, gaps, boundaries, and missing media', () => {
    const project = projectWith({
      media: [
        {
          id: 'camera-a',
          path: 'original-a.mp4',
          kind: 'video',
          workingFiles: { normalizedPath: 'normalized-a.mp4' }
        },
        { id: 'camera-b', path: 'original-b.mp4', kind: 'video' },
        { id: 'music', path: 'music.wav', kind: 'audio' }
      ],
      tracks: [
        track('video-track', 'video', [
          clip('clip-a', 'camera-a', 'video-track', 1000, 2000, 0, 1000),
          clip('clip-b', 'camera-b', 'video-track', 200, 1200, 1500, 2500),
          clip('missing-clip', 'missing-camera', 'video-track', 500, 1000, 2500, 3000)
        ]),
        track('audio-track', 'audio', [
          clip('music-clip', 'music', 'audio-track', 0, 3000, 0, 3000)
        ])
      ]
    })

    const program = buildTimelinePlaybackProgram(project)

    expect(program).toEqual([
      {
        clipId: 'clip-a',
        trackId: 'video-track',
        mediaId: 'camera-a',
        mediaPath: 'normalized-a.mp4',
        missingMedia: false,
        sourceStartMs: 1000,
        sourceEndMs: 2000,
        timelineStartMs: 0,
        timelineEndMs: 1000
      },
      {
        clipId: 'clip-b',
        trackId: 'video-track',
        mediaId: 'camera-b',
        mediaPath: 'original-b.mp4',
        missingMedia: false,
        sourceStartMs: 200,
        sourceEndMs: 1200,
        timelineStartMs: 1500,
        timelineEndMs: 2500
      },
      {
        clipId: 'missing-clip',
        trackId: 'video-track',
        mediaId: 'missing-camera',
        missingMedia: true,
        sourceStartMs: 500,
        sourceEndMs: 1000,
        timelineStartMs: 2500,
        timelineEndMs: 3000
      }
    ])
    expect(resolveTimelinePlaybackTarget(program, -100)?.sourceTimeMs).toBe(1000)
    expect(resolveTimelinePlaybackTarget(program, 400)?.sourceTimeMs).toBe(1400)
    expect(resolveTimelinePlaybackTarget(program, 1000)).toBeUndefined()
    expect(resolveTimelinePlaybackTarget(program, 1500)).toMatchObject({
      clipId: 'clip-b',
      sourceTimeMs: 200
    })
    expect(resolveTimelinePlaybackTarget(program, 2500)).toMatchObject({
      clipId: 'missing-clip',
      missingMedia: true,
      sourceTimeMs: 500
    })
    expect(resolveTimelinePlaybackTarget(program, 3000)).toBeUndefined()
  })

  it('preserves track and clip order for equal starts and reports the maximum duration', () => {
    const project = projectWith({
      media: [{ id: 'camera', path: 'camera.mp4', kind: 'video' }],
      tracks: [
        track('track-one', 'video', [
          clip('later', 'camera', 'track-one', 0, 500, 500, 1000),
          clip('first-equal', 'camera', 'track-one', 0, 500, 100, 600),
          clip('second-equal', 'camera', 'track-one', 0, 800, 100, 900)
        ]),
        track('track-two', 'video', [
          clip('third-equal', 'camera', 'track-two', 0, 700, 100, 800)
        ])
      ]
    })

    const program = buildTimelinePlaybackProgram(project)

    expect(program.map((item) => item.clipId)).toEqual([
      'first-equal',
      'second-equal',
      'third-equal',
      'later'
    ])
    expect(getTimelinePlaybackDuration(program)).toBe(1000)
    expect(getTimelinePlaybackDuration([])).toBe(0)
  })

  it('steps by absolute frame index at 29.97 fps and clamps at timeline limits', () => {
    const frameRate = 29.97
    const frameDurationMs = 1000 / frameRate
    let timeMs = 0

    for (let index = 0; index < 300; index += 1) {
      timeMs = stepTimelineFrame(timeMs, 1, frameRate, 20_000)
    }

    expect(timeMs).toBe(300 * frameDurationMs)
    expect(stepTimelineFrame(timeMs, -1, frameRate, 20_000)).toBe(299 * frameDurationMs)
    expect(stepTimelineFrame(0, -1, frameRate, 20_000)).toBe(0)
    expect(stepTimelineFrame(20_000, 1, frameRate, 20_000)).toBe(20_000)
    expect(stepTimelineFrame(999, 1, 30, 1000)).toBe(1000)
  })

  it('steps from non-frame-aligned times to the next or previous absolute frame boundary', () => {
    expect(stepTimelineFrame(60, 1, 30, 1000)).toBeCloseTo(1000 / 15)
    expect(stepTimelineFrame(40, -1, 30, 1000)).toBeCloseTo(1000 / 30)
  })

  it.each([
    [24, 1000 / 24],
    [25, 40],
    [29.97, 1000 / 29.97],
    [30, 1000 / 30],
    [60, 1000 / 60]
  ])('steps a single absolute frame at %s fps', (frameRate, frameDurationMs) => {
    expect(stepTimelineFrame(0, 1, frameRate, 1000)).toBeCloseTo(frameDurationMs)
    expect(stepTimelineFrame(frameDurationMs, -1, frameRate, 1000)).toBeCloseTo(0)
  })

  it.each([0, -24, Number.NaN, Number.POSITIVE_INFINITY])(
    'falls back to 30 fps for invalid frame rate %s',
    (frameRate) => {
      expect(stepTimelineFrame(0, 1, frameRate, 1000)).toBe(1000 / 30)
    }
  )

  it('cycles forward shuttle rates and resets when switching direction', () => {
    expect(nextShuttleRate(0, 1)).toBe(1)
    expect(nextShuttleRate(1, 1)).toBe(2)
    expect(nextShuttleRate(2, 1)).toBe(4)
    expect(nextShuttleRate(4, 1)).toBe(1)
    expect(nextShuttleRate(-4, 1)).toBe(1)
  })

  it('cycles reverse shuttle rates and resets when switching direction', () => {
    expect(nextShuttleRate(0, -1)).toBe(-1)
    expect(nextShuttleRate(-1, -1)).toBe(-2)
    expect(nextShuttleRate(-2, -1)).toBe(-4)
    expect(nextShuttleRate(-4, -1)).toBe(-1)
    expect(nextShuttleRate(4, -1)).toBe(-1)
  })
})

function projectWith(patch: Partial<ProjectFile>): ProjectFile {
  return {
    version: 2,
    name: 'Timeline playback',
    createdAt: '2026-06-20T00:00:00.000Z',
    updatedAt: '2026-06-20T00:00:00.000Z',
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
    markers: [],
    subtitles: [],
    speakers: [],
    multicam: { speakerCameraMediaIds: {} },
    productClips: [],
    exportHistory: [],
    audioAnalysis: createDefaultAudioAnalysisResult(),
    smartEdit: createDefaultSmartEditState(),
    settings: {
      width: 1920,
      height: 1080,
      frameRate: 30
    },
    ...patch
  }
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
