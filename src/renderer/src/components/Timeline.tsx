import { useState, type MouseEvent } from 'react'
import { AlertTriangle, Bookmark, Flag, Lock, Scissors, Unlock, ZoomIn, ZoomOut } from 'lucide-react'
import { formatFrameTimecode } from '@shared/timecode'
import type { SubtitleCue, SubtitleTrack, TimelineClip, TimelineMarker, TimelineMarkerKind, TimelineTrack, TrackKind } from '@shared/types'

export type TimelineSnapMode = 'none' | 'frame' | 'second' | 'subtitle' | 'beat'

const TIMELINE_LABEL_WIDTH_PX = 112
const TIMELINE_LANE_GAP_PX = 12
const TIMELINE_LANE_OFFSET_PX = TIMELINE_LABEL_WIDTH_PX + TIMELINE_LANE_GAP_PX

interface SnapTimeOptions {
  mode: TimelineSnapMode
  frameRate: number
  subtitleTracks: SubtitleTrack[]
  beatMarkersMs: number[]
}

export interface TimelineEffect {
  id: string
  label: string
  startMs: number
  endMs: number
}

interface TimelineProps {
  tracks: TimelineTrack[]
  markers?: TimelineMarker[]
  subtitleTracks?: SubtitleTrack[]
  effects?: TimelineEffect[]
  durationMs: number
  currentTimeMs: number
  frameRate?: number
  beatMarkersMs?: number[]
  selectedClipId?: string
  onSelectClip: (clipId?: string) => void
  onSeek: (timeMs: number) => void
  onToggleClipLock?: (clipId: string) => void
  onToggleTrackLock?: (trackId: string) => void
  onAddMarker?: (kind: TimelineMarkerKind) => void
  onSplitSelectedClip?: () => void
}

export function Timeline(props: TimelineProps): JSX.Element {
  const [zoomLevel, setZoomLevel] = useState(1)
  const [snapMode, setSnapMode] = useState<TimelineSnapMode>('none')
  const duration = Math.max(props.durationMs, 1)
  const tracks = orderTracks(props.tracks)
  const subtitleTracks = props.subtitleTracks ?? []
  const beatMarkersMs = props.beatMarkersMs ?? []
  const frameRate = props.frameRate ?? 30

  const handleLaneClick = (event: MouseEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    const rawTimeMs = Math.min(duration, Math.max(0, ((event.clientX - rect.left) / rect.width) * duration))
    const snappedTimeMs = snapTimeMs(rawTimeMs, {
      mode: snapMode,
      frameRate,
      subtitleTracks,
      beatMarkersMs
    })
    props.onSeek(Math.min(duration, Math.max(0, snappedTimeMs)))
    props.onSelectClip(undefined)
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <div className="flex h-9 shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3 text-xs text-[var(--ui-text-muted)]">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">时间轴</h2>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="缩小时间线"
            title="缩小时间线"
            onClick={() => setZoomLevel((value) => Math.max(1, Number((value - 0.25).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            aria-label="放大时间线"
            title="放大时间线"
            onClick={() => setZoomLevel((value) => Math.min(4, Number((value + 0.25).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]"
          >
            <ZoomIn size={13} />
          </button>
          <SnapButton mode="frame" label="帧" activeMode={snapMode} onChange={setSnapMode} />
          <SnapButton mode="second" label="秒" activeMode={snapMode} onChange={setSnapMode} />
          <SnapButton mode="subtitle" label="字幕" activeMode={snapMode} onChange={setSnapMode} />
          <SnapButton mode="beat" label="节拍" activeMode={snapMode} onChange={setSnapMode} />
          <button
            type="button"
            aria-label="在播放头处分割片段"
            title="在播放头处分割片段 (Ctrl+B)"
            onClick={() => props.onSplitSelectedClip?.()}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]"
          >
            <Scissors size={13} />
          </button>
          <MarkerButton kind="highlight" label="高光" onAddMarker={props.onAddMarker} />
          <MarkerButton kind="issue" label="问题段" onAddMarker={props.onAddMarker} />
          <MarkerButton kind="chapter" label="章节" onAddMarker={props.onAddMarker} />
          <span className="ml-2 font-mono">
            {formatFrameTimecode(props.currentTimeMs, frameRate)} / {formatFrameTimecode(props.durationMs, frameRate)}
          </span>
        </div>
      </div>
      <div data-testid="timeline-scroll-container" className="relative min-h-0 flex-1 overflow-auto px-3 py-3">
        <div
          className="relative min-h-full"
          style={{ width: `${zoomLevel * 100}%`, minWidth: '100%' }}
        >
          <div
            data-testid="timeline-playhead-lane"
            className="pointer-events-none absolute bottom-3 top-3 z-10"
            style={{ left: `${TIMELINE_LANE_OFFSET_PX}px`, right: 0 }}
          >
            <div
              data-testid="timeline-playhead"
              className="absolute bottom-0 top-0 w-px bg-red-600"
              style={{ left: `${(props.currentTimeMs / duration) * 100}%` }}
            />
          </div>
          <MarkerLayer markers={props.markers ?? []} durationMs={duration} onLaneClick={handleLaneClick} />
          {tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              durationMs={duration}
              selectedClipId={props.selectedClipId}
              onSelectClip={props.onSelectClip}
              onToggleClipLock={props.onToggleClipLock}
              onToggleTrackLock={props.onToggleTrackLock}
              onLaneClick={handleLaneClick}
            />
          ))}
          {subtitleTracks.map((track) => (
            <SubtitleRow key={track.id} track={track} durationMs={duration} onLaneClick={handleLaneClick} />
          ))}
          <EffectRow effects={props.effects ?? []} durationMs={duration} onLaneClick={handleLaneClick} />
        </div>
      </div>
    </section>
  )
}

function MarkerButton(props: { kind: TimelineMarkerKind; label: string; onAddMarker?: (kind: TimelineMarkerKind) => void }): JSX.Element {
  const Icon = props.kind === 'issue' ? AlertTriangle : props.kind === 'chapter' ? Bookmark : Flag

  return (
    <button
      type="button"
      aria-label={`添加${props.label}标记`}
      title={`添加${props.label}标记`}
      onClick={() => props.onAddMarker?.(props.kind)}
      className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]"
    >
      <Icon size={13} />
    </button>
  )
}

function SnapButton(props: { mode: Exclude<TimelineSnapMode, 'none'>; label: string; activeMode: TimelineSnapMode; onChange: (mode: TimelineSnapMode) => void }): JSX.Element {
  const active = props.activeMode === props.mode

  return (
    <button
      type="button"
      aria-label={`吸附到${props.label}`}
      aria-pressed={active}
      title={`吸附到${props.label}`}
      onClick={() => props.onChange(active ? 'none' : props.mode)}
      className={[
        'h-7 rounded border px-2 text-[11px] font-medium',
        active ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]'
      ].join(' ')}
    >
      {props.label}
    </button>
  )
}

function MarkerLayer(props: {
  markers: TimelineMarker[]
  durationMs: number
  onLaneClick: (event: MouseEvent<HTMLDivElement>) => void
}): JSX.Element {
  return (
    <div data-testid="timeline-marker-layer" className="mb-2 grid grid-cols-[112px_1fr] items-center gap-3">
      <div />
      <div
        data-testid="timeline-lane-markers"
        className="relative h-6 rounded border border-dashed border-[var(--ui-border-control)] bg-[var(--ui-control)]"
        onClick={props.onLaneClick}
      >
        {props.markers.map((marker) => (
          <div
            key={marker.id}
            className={[
              'absolute top-1 flex h-4 -translate-x-1/2 items-center rounded px-1.5 text-[10px] font-semibold',
              markerPalette(marker.kind)
            ].join(' ')}
            style={{ left: `${(marker.timeMs / props.durationMs) * 100}%` }}
            title={`${marker.label} ${formatDuration(marker.timeMs)}`}
            onClick={(event) => event.stopPropagation()}
          >
            {marker.label}
          </div>
        ))}
        {props.markers.length === 0 ? <div className="flex h-full items-center px-2 text-[11px] text-[var(--ui-text-disabled)]">暂无标记</div> : null}
      </div>
    </div>
  )
}

function TrackRow(props: {
  track: TimelineTrack
  durationMs: number
  selectedClipId?: string
  onSelectClip: (clipId: string) => void
  onToggleClipLock?: (clipId: string) => void
  onToggleTrackLock?: (trackId: string) => void
  onLaneClick: (event: MouseEvent<HTMLDivElement>) => void
}): JSX.Element {
  return (
    <div data-testid={`timeline-layer-${props.track.id}`} className="mb-3 grid grid-cols-[112px_1fr] items-center gap-3">
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          aria-label={`${props.track.locked ? '解锁轨道' : '锁定轨道'} ${props.track.name}`}
          title={props.track.locked ? '解锁轨道' : '锁定轨道'}
          onClick={() => props.onToggleTrackLock?.(props.track.id)}
          className={[
            'flex h-7 w-7 shrink-0 items-center justify-center rounded border text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]',
            props.track.locked ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border-control)] bg-[var(--ui-control)]'
          ].join(' ')}
        >
          {props.track.locked ? <Lock size={13} /> : <Unlock size={13} />}
        </button>
        <div className="truncate text-xs font-medium text-[var(--ui-text-secondary)]">{props.track.name}</div>
      </div>
      <div
        data-testid={`timeline-lane-${props.track.id}`}
        className={['relative h-11 rounded border bg-[var(--ui-control)]', props.track.locked ? 'border-[var(--ui-accent)]' : 'border-[var(--ui-border-subtle)]'].join(' ')}
        onClick={props.onLaneClick}
      >
        {props.track.clips.map((clip) => (
          <ClipBlock
            key={clip.id}
            clip={clip}
            durationMs={props.durationMs}
            selected={clip.id === props.selectedClipId}
            kind={props.track.kind}
            onSelectClip={props.onSelectClip}
            onToggleClipLock={props.onToggleClipLock}
          />
        ))}
        {props.track.clips.length === 0 ? <EmptyLayerLabel label="暂无片段" /> : null}
      </div>
    </div>
  )
}

function ClipBlock(props: {
  clip: TimelineClip
  durationMs: number
  selected: boolean
  kind: TrackKind
  onSelectClip: (clipId: string) => void
  onToggleClipLock?: (clipId: string) => void
}): JSX.Element {
  const left = (props.clip.timelineStartMs / props.durationMs) * 100
  const width = Math.max(1, ((props.clip.timelineEndMs - props.clip.timelineStartMs) / props.durationMs) * 100)
  const palette = clipPalette(props.kind, props.selected)
  const label = `${formatDuration(props.clip.sourceStartMs)} - ${formatDuration(props.clip.sourceEndMs)}`

  return (
    <div
      className={[
        'absolute top-1 h-9 overflow-hidden rounded-md border px-2 text-left text-xs font-medium',
        palette
      ].join(' ')}
      style={{ left: `${left}%`, width: `${width}%` }}
    >
      <button
        type="button"
        aria-label={label}
        className="absolute inset-0 truncate px-2 pr-8 text-left"
        onClick={(event) => {
          event.stopPropagation()
          props.onSelectClip(props.clip.id)
        }}
      >
        {label}
      </button>
      <button
        type="button"
        aria-label={`${props.clip.locked ? '解锁片段' : '锁定片段'} ${label}`}
        title={props.clip.locked ? '解锁片段' : '锁定片段'}
        className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded bg-black/35 text-white hover:bg-black/50"
        onClick={(event) => {
          event.stopPropagation()
          props.onToggleClipLock?.(props.clip.id)
        }}
      >
        {props.clip.locked ? <Lock size={13} /> : <Unlock size={13} />}
      </button>
    </div>
  )
}

function SubtitleRow(props: {
  track: SubtitleTrack
  durationMs: number
  onLaneClick: (event: MouseEvent<HTMLDivElement>) => void
}): JSX.Element {
  return (
    <div data-testid={`timeline-layer-${props.track.id}`} className="mb-3 grid grid-cols-[112px_1fr] items-center gap-3">
      <div className="truncate text-xs font-medium text-[var(--ui-text-secondary)]">{props.track.name}</div>
      <div
        data-testid={`timeline-lane-${props.track.id}`}
        className="relative h-11 rounded border border-amber-500/45 bg-amber-950/25"
        onClick={props.onLaneClick}
      >
        {props.track.cues.map((cue) => (
          <SubtitleBlock key={cue.id} cue={cue} durationMs={props.durationMs} />
        ))}
        {props.track.cues.length === 0 ? <EmptyLayerLabel label="暂无字幕" /> : null}
      </div>
    </div>
  )
}

function SubtitleBlock(props: { cue: SubtitleCue; durationMs: number }): JSX.Element {
  const left = (props.cue.startMs / props.durationMs) * 100
  const width = Math.max(1, ((props.cue.endMs - props.cue.startMs) / props.durationMs) * 100)

  return (
    <div
      className="absolute top-1 h-9 overflow-hidden rounded border border-amber-400/70 bg-amber-500/20 px-2 text-left text-xs font-medium text-amber-200"
      style={{ left: `${left}%`, width: `${width}%` }}
      title={props.cue.text}
    >
      {props.cue.text}
    </div>
  )
}

function EffectRow(props: {
  effects: TimelineEffect[]
  durationMs: number
  onLaneClick: (event: MouseEvent<HTMLDivElement>) => void
}): JSX.Element {
  return (
    <div data-testid="timeline-layer-effects" className="mb-1 grid grid-cols-[112px_1fr] items-center gap-3">
      <div className="truncate text-xs font-medium text-[var(--ui-text-secondary)]">特效轨</div>
      <div
        data-testid="timeline-lane-effects"
        className="relative h-11 rounded border border-violet-400/45 bg-violet-950/25"
        onClick={props.onLaneClick}
      >
        {props.effects.map((effect) => (
          <EffectBlock key={effect.id} effect={effect} durationMs={props.durationMs} />
        ))}
        {props.effects.length === 0 ? <EmptyLayerLabel label="暂无特效" /> : null}
      </div>
    </div>
  )
}

function EffectBlock(props: { effect: TimelineEffect; durationMs: number }): JSX.Element {
  const left = (props.effect.startMs / props.durationMs) * 100
  const width = Math.max(1, ((props.effect.endMs - props.effect.startMs) / props.durationMs) * 100)

  return (
    <div
      className="absolute top-1 h-9 overflow-hidden rounded border border-violet-400/70 bg-violet-500/20 px-2 text-left text-xs font-medium text-violet-200"
      style={{ left: `${left}%`, width: `${width}%` }}
      title={props.effect.label}
    >
      {props.effect.label}
    </div>
  )
}

function EmptyLayerLabel(props: { label: string }): JSX.Element {
  return <div className="flex h-full items-center px-2 text-xs text-[var(--ui-text-disabled)]">{props.label}</div>
}

export function formatDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms / 1000))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function snapTimeMs(timeMs: number, options: SnapTimeOptions): number {
  const safeTimeMs = Math.max(0, timeMs)

  if (options.mode === 'frame') {
    const frameDurationMs = 1000 / Math.max(1, options.frameRate)
    return Math.round(safeTimeMs / frameDurationMs) * frameDurationMs
  }

  if (options.mode === 'second') {
    return Math.round(safeTimeMs / 1000) * 1000
  }

  if (options.mode === 'subtitle') {
    return closestTimeMs(safeTimeMs, options.subtitleTracks.flatMap((track) => (
      track.cues.flatMap((cue) => [cue.startMs, cue.endMs])
    )))
  }

  if (options.mode === 'beat') {
    return closestTimeMs(safeTimeMs, options.beatMarkersMs)
  }

  return safeTimeMs
}

function closestTimeMs(timeMs: number, anchors: number[]): number {
  if (anchors.length === 0) {
    return timeMs
  }

  return anchors.reduce((best, candidate) => (
    Math.abs(candidate - timeMs) < Math.abs(best - timeMs) ? candidate : best
  ), anchors[0])
}

function orderTracks(tracks: TimelineTrack[]): TimelineTrack[] {
  const order: Record<TrackKind, number> = {
    video: 0,
    audio: 1,
    subtitle: 2
  }

  return [...tracks].sort((left, right) => order[left.kind] - order[right.kind])
}

function clipPalette(kind: TrackKind, selected: boolean): string {
  if (selected) {
    return 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
  }

  if (kind === 'audio') {
    return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/25'
  }

  if (kind === 'subtitle') {
    return 'border-amber-400/70 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
  }

  return 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
}

function markerPalette(kind: TimelineMarkerKind): string {
  if (kind === 'issue') {
    return 'bg-red-500/20 text-red-200'
  }

  if (kind === 'chapter') {
    return 'bg-cyan-500/20 text-cyan-100'
  }

  return 'bg-amber-500/20 text-amber-200'
}
