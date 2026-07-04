import type { MediaAsset, ProjectFile, TimeRange, TimelineClip, TimelineTrack, TrackKind } from './types'

export interface CompositionItem {
  clipId: string
  trackId: string
  trackKind: TrackKind
  mediaId: string
  mediaPath: string
  source: TimeRange
  timeline: TimeRange
}

export interface SubtitleCompositionItem {
  cueId: string
  trackId: string
  timeline: TimeRange
  text: string
}

export interface SingleSourceVideoExport {
  inputPath: string
  mediaId: string
  keepSegments: TimeRange[]
}

export interface TimelineVideoExportSegment extends TimeRange {
  inputPath: string
}

export interface TimelineVideoExport {
  segments: TimelineVideoExportSegment[]
}

export type TimelineTransitionKind = 'cut' | 'fade' | 'slide' | 'zoom'

export interface TimelineTransition {
  kind: TimelineTransitionKind
  durationMs: number
}

export interface TimelineAudioExportSegment extends TimeRange {
  inputPath: string
  timelineStartMs: number
  volume?: number
  duckingWindows?: TimeRange[]
}

export interface TimelineAudioExport {
  segments: TimelineAudioExportSegment[]
}

export interface TimelineCompositionPlan {
  durationMs: number
  videoItems: CompositionItem[]
  audioItems: CompositionItem[]
  subtitleItems: SubtitleCompositionItem[]
  singleSourceVideoExport?: SingleSourceVideoExport
  timelineVideoExport?: TimelineVideoExport
  timelineAudioExport?: TimelineAudioExport
  warnings: string[]
}

export function buildTimelineCompositionPlan(project: ProjectFile): TimelineCompositionPlan {
  const mediaById = new Map(project.media.map((media) => [media.id, media]))
  const videoItems = itemsForKind(project.tracks, mediaById, 'video')
  const audioItems = itemsForKind(project.tracks, mediaById, 'audio')
  const subtitleItems = project.subtitles.flatMap((track) => (
    track.cues.map((cue) => ({
      cueId: cue.id,
      trackId: track.id,
      timeline: { startMs: cue.startMs, endMs: cue.endMs },
      text: cue.text
    }))
  )).sort((a, b) => a.timeline.startMs - b.timeline.startMs)

  const durationMs = Math.max(
    0,
    ...videoItems.map((item) => item.timeline.endMs),
    ...audioItems.map((item) => item.timeline.endMs),
    ...subtitleItems.map((item) => item.timeline.endMs)
  )
  const singleSourceVideoExport = buildSingleSourceVideoExport(videoItems)
  const timelineVideoExport = buildTimelineVideoExport(videoItems)
  const timelineAudioExport = buildTimelineAudioExport(audioItems, subtitleItems)

  return {
    durationMs,
    videoItems,
    audioItems,
    subtitleItems,
    singleSourceVideoExport,
    timelineVideoExport,
    timelineAudioExport,
    warnings: []
  }
}

export function timelineClipToRange(clip: TimelineClip): TimeRange {
  return { startMs: clip.timelineStartMs, endMs: clip.timelineEndMs }
}

function itemsForKind(
  tracks: TimelineTrack[],
  mediaById: Map<string, MediaAsset>,
  trackKind: TrackKind
): CompositionItem[] {
  return tracks
    .filter((track) => track.kind === trackKind)
    .flatMap((track) => (
      track.clips.flatMap((clip) => {
        const media = mediaById.get(clip.mediaId)
        if (!media) {
          return []
        }

        return [{
          clipId: clip.id,
          trackId: track.id,
          trackKind: track.kind,
          mediaId: clip.mediaId,
          mediaPath: media.workingFiles?.normalizedPath ?? media.path,
          source: { startMs: clip.sourceStartMs, endMs: clip.sourceEndMs },
          timeline: timelineClipToRange(clip)
        }]
      })
    ))
    .sort((a, b) => a.timeline.startMs - b.timeline.startMs)
}

function buildSingleSourceVideoExport(videoItems: CompositionItem[]): SingleSourceVideoExport | undefined {
  if (videoItems.length === 0) {
    return undefined
  }

  const mediaIds = new Set(videoItems.map((item) => item.mediaId))
  if (mediaIds.size !== 1) {
    return undefined
  }

  return {
    inputPath: videoItems[0].mediaPath,
    mediaId: videoItems[0].mediaId,
    keepSegments: videoItems.map((item) => item.source)
  }
}

function buildTimelineVideoExport(videoItems: CompositionItem[]): TimelineVideoExport | undefined {
  if (videoItems.length === 0) {
    return undefined
  }

  return {
    segments: videoItems.map((item) => ({
      inputPath: item.mediaPath,
      startMs: item.source.startMs,
      endMs: item.source.endMs
    }))
  }
}

function buildTimelineAudioExport(audioItems: CompositionItem[], subtitleItems: SubtitleCompositionItem[]): TimelineAudioExport | undefined {
  if (audioItems.length === 0) {
    return undefined
  }

  return {
    segments: audioItems.map((item) => {
      const duckingWindows = subtitleItems
        .map((subtitle) => subtitle.timeline)
        .filter((window) => window.endMs > window.startMs && rangesOverlap(window, item.timeline))

      return {
        inputPath: item.mediaPath,
        startMs: item.source.startMs,
        endMs: item.source.endMs,
        timelineStartMs: item.timeline.startMs,
        volume: 1,
        ...(duckingWindows.length > 0 ? { duckingWindows } : {})
      }
    })
  }
}

function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs
}
