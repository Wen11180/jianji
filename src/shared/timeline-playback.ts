import type { ProjectFile } from './types'

export type ShuttleRate = -4 | -2 | -1 | 0 | 1 | 2 | 4

export type TransportCommandPayload =
  | { type: 'seek'; timeMs: number }
  | { type: 'toggle-play' | 'pause' | 'shuttle-forward' | 'shuttle-reverse' }
  | { type: 'step-frame'; direction: -1 | 1 }

export type TransportCommand = TransportCommandPayload & { id: number }

export interface TimelinePlaybackItem {
  clipId: string
  trackId: string
  mediaId: string
  mediaPath?: string
  missingMedia: boolean
  sourceStartMs: number
  sourceEndMs: number
  timelineStartMs: number
  timelineEndMs: number
}

export interface TimelinePlaybackTarget extends TimelinePlaybackItem {
  sourceTimeMs: number
}

export function buildTimelinePlaybackProgram(project: ProjectFile): TimelinePlaybackItem[] {
  const mediaById = new Map(project.media.map((media) => [media.id, media]))

  return project.tracks
    .filter((track) => track.kind === 'video')
    .flatMap((track) => track.clips.map((clip) => {
      const media = mediaById.get(clip.mediaId)

      return {
        clipId: clip.id,
        trackId: track.id,
        mediaId: clip.mediaId,
        ...(media ? { mediaPath: media.workingFiles?.normalizedPath ?? media.path } : {}),
        missingMedia: !media,
        sourceStartMs: clip.sourceStartMs,
        sourceEndMs: clip.sourceEndMs,
        timelineStartMs: clip.timelineStartMs,
        timelineEndMs: clip.timelineEndMs
      }
    }))
    .sort((left, right) => left.timelineStartMs - right.timelineStartMs)
}

export function getTimelinePlaybackDuration(program: TimelinePlaybackItem[]): number {
  return Math.max(0, ...program.map((item) => item.timelineEndMs))
}

export function resolveTimelinePlaybackTarget(
  program: TimelinePlaybackItem[],
  timeMs: number
): TimelinePlaybackTarget | undefined {
  const timelineTimeMs = Math.max(0, timeMs)
  const item = program.find(
    (candidate) => timelineTimeMs >= candidate.timelineStartMs && timelineTimeMs < candidate.timelineEndMs
  )

  if (!item) {
    return undefined
  }

  return {
    ...item,
    sourceTimeMs: item.sourceStartMs + timelineTimeMs - item.timelineStartMs
  }
}

export function stepTimelineFrame(
  timeMs: number,
  direction: -1 | 1,
  frameRate: number,
  durationMs: number
): number {
  const framesPerSecond = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30
  const frameDurationMs = 1000 / framesPerSecond
  const clampedDurationMs = Math.max(0, durationMs)
  const clampedTimeMs = Math.min(Math.max(0, timeMs), clampedDurationMs)
  const framePosition = clampedTimeMs / frameDurationMs
  const nearestFrameIndex = Math.round(framePosition)
  const normalizedFramePosition =
    Math.abs(framePosition - nearestFrameIndex) < 1e-9 ? nearestFrameIndex : framePosition
  const nextFrameIndex =
    direction === 1 ? Math.floor(normalizedFramePosition) + 1 : Math.ceil(normalizedFramePosition) - 1
  const nextTimeMs = nextFrameIndex * frameDurationMs

  return Math.min(Math.max(0, nextTimeMs), clampedDurationMs)
}

export function nextShuttleRate(current: ShuttleRate, direction: -1 | 1): ShuttleRate {
  if (direction === 1) {
    if (current <= 0 || current === 4) {
      return 1
    }

    return current === 1 ? 2 : 4
  }

  if (current >= 0 || current === -4) {
    return -1
  }

  return current === -1 ? -2 : -4
}
