# Timeline Program Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make project timeline time drive the real preview video, then add Space, J/K/L, frame stepping, frame timecode, and verified cross-clip playback.

**Architecture:** A pure shared module builds and resolves a timeline playback program and owns frame/shuttle math. `VideoPlayer` owns the media element and transport execution, `Timeline` owns frame timecode and aligned lane coordinates, and `App` is the only global-keyboard integration point.

**Tech Stack:** Electron, React, TypeScript, Zustand, Vitest, Testing Library, Playwright Electron, lucide-react

---

This workspace is not a Git repository. Each task ends with focused verification instead of a commit.

Tasks 1 and 2 have disjoint ownership and may run in parallel. Task 3 starts after Task 1. Task 4 starts only after Tasks 1-3 are integrated.

### Task 1: Timeline playback resolver and transport math

**Files:**
- Create: `src/shared/timeline-playback.ts`
- Create: `tests/unit/timeline-playback.test.ts`

- [ ] **Step 1: Write failing resolver, frame-step, and shuttle tests**

Create tests for this public contract:

```ts
import { describe, expect, it } from 'vitest'
import {
  buildTimelinePlaybackProgram,
  nextShuttleRate,
  resolveTimelinePlaybackTarget,
  stepTimelineFrame
} from '@shared/timeline-playback'
import { createEmptyProject } from '@shared/project/create-project'

describe('timeline playback', () => {
  it('maps project time to normalized media source time and preserves gaps', () => {
    const project = createEmptyProject('Playback')
    project.media = [
      {
        id: 'a',
        path: 'a.mp4',
        originalPath: 'a.mp4',
        name: 'a.mp4',
        kind: 'video',
        durationMs: 10_000,
        ingestStatus: 'normalized',
        workingFiles: { normalizedPath: 'normalized-a.mp4' }
      },
      {
        id: 'b',
        path: 'b.mp4',
        originalPath: 'b.mp4',
        name: 'b.mp4',
        kind: 'video',
        durationMs: 10_000,
        ingestStatus: 'ready',
        workingFiles: {}
      }
    ]
    project.tracks = [{
      id: 'video-track',
      kind: 'video',
      name: '视频轨',
      clips: [
        { id: 'c1', mediaId: 'a', trackId: 'video-track', sourceStartMs: 1000, sourceEndMs: 3000, timelineStartMs: 0, timelineEndMs: 2000 },
        { id: 'c2', mediaId: 'b', trackId: 'video-track', sourceStartMs: 4000, sourceEndMs: 6000, timelineStartMs: 3000, timelineEndMs: 5000 },
        { id: 'missing', mediaId: 'missing-media', trackId: 'video-track', sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 5000, timelineEndMs: 6000 }
      ]
    }]

    const program = buildTimelinePlaybackProgram(project)

    expect(resolveTimelinePlaybackTarget(program, 1500)).toMatchObject({ clipId: 'c1', mediaPath: 'normalized-a.mp4', sourceTimeMs: 2500 })
    expect(resolveTimelinePlaybackTarget(program, 2500)).toBeUndefined()
    expect(resolveTimelinePlaybackTarget(program, 3000)).toMatchObject({ clipId: 'c2', mediaPath: 'b.mp4', sourceTimeMs: 4000 })
    expect(resolveTimelinePlaybackTarget(program, 5000)).toMatchObject({ clipId: 'missing', missingMedia: true })
  })

  it('steps using absolute frame numbers without accumulating drift', () => {
    let timeMs = 0
    for (let index = 0; index < 300; index += 1) {
      timeMs = stepTimelineFrame(timeMs, 1, 29.97, 20_000)
    }
    expect(timeMs).toBeCloseTo(300 * 1000 / 29.97, 6)
    expect(stepTimelineFrame(0, -1, 30, 1000)).toBe(0)
    expect(stepTimelineFrame(1000, 1, 30, 1000)).toBe(1000)
  })

  it('cycles shuttle rates by direction', () => {
    expect(nextShuttleRate(0, 1)).toBe(1)
    expect(nextShuttleRate(1, 1)).toBe(2)
    expect(nextShuttleRate(2, 1)).toBe(4)
    expect(nextShuttleRate(4, 1)).toBe(1)
    expect(nextShuttleRate(4, -1)).toBe(-1)
    expect(nextShuttleRate(-1, -1)).toBe(-2)
    expect(nextShuttleRate(-2, -1)).toBe(-4)
    expect(nextShuttleRate(-4, -1)).toBe(-1)
  })
})
```

- [ ] **Step 2: Run the new tests and verify RED**

Run:

```powershell
npm test -- tests/unit/timeline-playback.test.ts
```

Expected: FAIL because `@shared/timeline-playback` does not exist.

- [ ] **Step 3: Implement the shared contract**

Create these exported types and functions:

```ts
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
        mediaPath: media?.workingFiles?.normalizedPath ?? media?.path,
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

export function resolveTimelinePlaybackTarget(program: TimelinePlaybackItem[], timeMs: number): TimelinePlaybackTarget | undefined {
  const safeTimeMs = Math.max(0, timeMs)
  const item = program.find((candidate) => safeTimeMs >= candidate.timelineStartMs && safeTimeMs < candidate.timelineEndMs)
  if (!item) return undefined
  return {
    ...item,
    sourceTimeMs: item.sourceStartMs + safeTimeMs - item.timelineStartMs
  }
}

export function stepTimelineFrame(timeMs: number, direction: -1 | 1, frameRate: number, durationMs: number): number {
  const safeFrameRate = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30
  const framePosition = Math.max(0, timeMs) * safeFrameRate / 1000
  const nextFrame = direction > 0
    ? Math.floor(framePosition + 1e-9) + 1
    : Math.ceil(framePosition - 1e-9) - 1
  return Math.min(Math.max(0, durationMs), Math.max(0, nextFrame * 1000 / safeFrameRate))
}

export function nextShuttleRate(current: ShuttleRate, direction: -1 | 1): ShuttleRate {
  if (direction > 0) {
    if (current === 1) return 2
    if (current === 2) return 4
    return 1
  }
  if (current === -1) return -2
  if (current === -2) return -4
  return -1
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run `npm test -- tests/unit/timeline-playback.test.ts`.

Expected: all new playback tests pass.

### Task 2: Frame timecode and aligned timeline lanes

**Files:**
- Create: `src/shared/timecode.ts`
- Create: `tests/unit/timecode.test.ts`
- Modify: `src/renderer/src/components/Timeline.tsx`
- Modify: `tests/unit/timeline.test.tsx`

- [ ] **Step 1: Write failing timecode tests**

```ts
import { describe, expect, it } from 'vitest'
import { formatFrameTimecode } from '@shared/timecode'

describe('frame timecode', () => {
  it.each([
    [0, 24, '00:00:00:00'],
    [1500, 24, '00:00:01:12'],
    [1000, 25, '00:00:01:00'],
    [1001.1, 29.97, '00:00:01:00'],
    [1000, 30, '00:00:01:00'],
    [1000, 60, '00:00:01:00']
  ])('formats %sms at %sfps', (timeMs, frameRate, expected) => {
    expect(formatFrameTimecode(timeMs, frameRate)).toBe(expected)
  })

  it('falls back to 30fps for invalid rates', () => {
    expect(formatFrameTimecode(1500, 0)).toBe('00:00:01:15')
  })
})
```

- [ ] **Step 2: Run timecode tests and verify RED**

Run `npm test -- tests/unit/timecode.test.ts`.

Expected: FAIL because `@shared/timecode` does not exist.

- [ ] **Step 3: Implement frame timecode**

```ts
export function formatFrameTimecode(timeMs: number, frameRate: number): string {
  const actualRate = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30
  const nominalRate = Math.max(1, Math.round(actualRate))
  const totalFrames = Math.floor(Math.max(0, timeMs) * actualRate / 1000 + 1e-9)
  const frames = totalFrames % nominalRate
  const totalSeconds = Math.floor(totalFrames / nominalRate)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)
  return [hours, minutes, seconds, frames].map((value) => String(value).padStart(2, '0')).join(':')
}
```

- [ ] **Step 4: Add failing Timeline assertions**

In `tests/unit/timeline.test.tsx`, replace the inline `onSeek={vi.fn()}` with `const onSeek = vi.fn()` and `onSeek={onSeek}`, then add:

```ts
expect(screen.getByText('00:00:01:15 / 00:00:06:00')).toBeVisible()
expect(screen.getByTestId('timeline-playhead-lane')).toHaveStyle({ left: '124px', right: '0px' })
expect(screen.getByTestId('timeline-playhead')).toHaveStyle({ left: '25%' })
expect(screen.getByTestId('timeline-layer-subtitle-track')).toHaveClass('grid-cols-[112px_1fr]')
expect(screen.getByTestId('timeline-layer-effects')).toHaveClass('grid-cols-[112px_1fr]')

const videoLane = screen.getByTestId('timeline-lane-video-track')
vi.spyOn(videoLane, 'getBoundingClientRect').mockReturnValue({ left: 100, width: 400, top: 0, right: 500, bottom: 40, height: 40, x: 100, y: 0, toJSON: () => ({}) })
fireEvent.click(videoLane, { clientX: 300 })
expect(onSeek).toHaveBeenCalledWith(3000)
```

- [ ] **Step 5: Run Timeline test and verify RED**

Run `npm test -- tests/unit/timeline.test.tsx`.

Expected: FAIL because frame timecode and aligned playhead lane are absent.

- [ ] **Step 6: Implement aligned lanes and frame timecode**

In `Timeline.tsx`:

```ts
import { formatFrameTimecode } from '@shared/timecode'

const TIMELINE_LABEL_WIDTH_PX = 112
const TIMELINE_GAP_PX = 12
const TIMELINE_LANE_OFFSET_PX = TIMELINE_LABEL_WIDTH_PX + TIMELINE_GAP_PX
```

Replace the rounded `MM:SS` header with:

```tsx
<span className="ml-2 tabular-nums">
  {formatFrameTimecode(props.currentTimeMs, props.frameRate ?? 30)} / {formatFrameTimecode(props.durationMs, props.frameRate ?? 30)}
</span>
```

Render the playhead inside an aligned lane:

```tsx
<div
  data-testid="timeline-playhead-lane"
  className="pointer-events-none absolute bottom-3 top-3"
  style={{ left: `${TIMELINE_LANE_OFFSET_PX}px`, right: 0 }}
>
  <div
    data-testid="timeline-playhead"
    className="absolute bottom-0 top-0 w-px bg-red-600"
    style={{ left: `${(props.currentTimeMs / duration) * 100}%` }}
  />
</div>
```

Add `data-testid="timeline-scroll-container"` to the `overflow-auto` element. Use `grid-cols-[112px_1fr]` for video, audio, subtitle, effect, and marker rows. Wrap the marker lane in the same two-column grid with an empty label cell. Keep clip click propagation unchanged.

Add a shared lane click helper inside `Timeline`:

```ts
function seekFromLane(element: HTMLElement, clientX: number): void {
  const rect = element.getBoundingClientRect()
  const rawTimeMs = Math.min(duration, Math.max(0, ((clientX - rect.left) / Math.max(1, rect.width)) * duration))
  props.onSeek(snapTimeMs(rawTimeMs, {
    mode: snapMode,
    frameRate: props.frameRate ?? 30,
    subtitleTracks,
    beatMarkersMs
  }))
  props.onSelectClip(undefined)
}
```

Pass `onSeekFromLane` to video/audio, subtitle, effect, and marker rows. Give each lane `data-testid="timeline-lane-${id}"` and call the helper from its `onClick`; clip and lock buttons continue to stop propagation.

- [ ] **Step 7: Run focused timecode and Timeline tests**

Run:

```powershell
npm test -- tests/unit/timecode.test.ts tests/unit/timeline.test.tsx
```

Expected: both files pass.

### Task 3: Multi-source VideoPlayer transport

**Depends on:** Task 1

**Files:**
- Modify: `src/renderer/src/components/VideoPlayer.tsx`
- Modify: `src/renderer/src/components/PreviewWorkspace.tsx`
- Create: `tests/unit/video-player.test.tsx`

- [ ] **Step 1: Write failing media-adapter tests**

Create a jsdom test that stubs `HTMLMediaElement.prototype.play`, `pause`, `currentTime`, and `playbackRate`:

```ts
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VideoPlayer } from '@renderer/components/VideoPlayer'
import type { TimelinePlaybackItem } from '@shared/timeline-playback'

let mediaCurrentTime = 0
let mediaPlaybackRate = 1
const playMock = vi.fn().mockResolvedValue(undefined)
const pauseMock = vi.fn()

beforeEach(() => {
  mediaCurrentTime = 0
  mediaPlaybackRate = 1
  playMock.mockClear()
  pauseMock.mockClear()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(playMock)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pauseMock)
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    configurable: true,
    get: () => mediaCurrentTime,
    set: (value: number) => { mediaCurrentTime = value }
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', {
    configurable: true,
    get: () => mediaPlaybackRate,
    set: (value: number) => { mediaPlaybackRate = value }
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const program: TimelinePlaybackItem[] = [
  { clipId: 'a', trackId: 'v', mediaId: 'a', mediaPath: 'a.mp4', missingMedia: false, sourceStartMs: 1000, sourceEndMs: 3000, timelineStartMs: 0, timelineEndMs: 2000 },
  { clipId: 'b', trackId: 'v', mediaId: 'b', mediaPath: 'b.mp4', missingMedia: false, sourceStartMs: 4000, sourceEndMs: 6000, timelineStartMs: 2000, timelineEndMs: 4000 }
]

it('seeks the media element from project timeline time', () => {
  render(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={vi.fn()} />)
  const video = screen.getByTestId('program-monitor-video')
  expect(video).toHaveAttribute('src', expect.stringContaining('a.mp4'))
  fireEvent.loadedMetadata(video)
  expect(mediaCurrentTime).toBeCloseTo(2.5)
})

it('maps media time updates back to project time and switches adjacent clips', () => {
  const onTimeUpdate = vi.fn()
  const view = render(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} />)
  let video = screen.getByTestId('program-monitor-video')
  fireEvent.loadedMetadata(video)
  mediaCurrentTime = 2.8
  fireEvent.timeUpdate(video)
  expect(onTimeUpdate).toHaveBeenCalledWith(1800)
  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={2000} onTimeUpdate={onTimeUpdate} />)
  video = screen.getByTestId('program-monitor-video')
  expect(video).toHaveAttribute('src', expect.stringContaining('b.mp4'))
  fireEvent.loadedMetadata(video)
  expect(mediaCurrentTime).toBeCloseTo(4)
})

it('continues forward playback across adjacent clips', () => {
  const onTimeUpdate = vi.fn()
  const command = { id: 1, type: 'toggle-play' } as const
  const view = render(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={command} />)
  let video = screen.getByTestId('program-monitor-video')
  fireEvent.loadedMetadata(video)
  playMock.mockClear()
  mediaCurrentTime = 3
  fireEvent.timeUpdate(video)
  expect(pauseMock).toHaveBeenCalled()
  expect(onTimeUpdate).toHaveBeenCalledWith(2000)

  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={2000} onTimeUpdate={onTimeUpdate} transportCommand={command} />)
  video = screen.getByTestId('program-monitor-video')
  fireEvent.loadedMetadata(video)
  expect(playMock).toHaveBeenCalled()
})

it('executes Space, J/K/L and frame-step commands', () => {
  vi.useFakeTimers()
  const onTimeUpdate = vi.fn()
  const view = render(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 1, type: 'toggle-play' }} />)
  const video = screen.getByTestId('program-monitor-video')
  fireEvent.loadedMetadata(video)
  expect(playMock).toHaveBeenCalled()
  expect(mediaPlaybackRate).toBe(1)

  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 2, type: 'shuttle-forward' }} />)
  expect(mediaPlaybackRate).toBe(2)
  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 3, type: 'shuttle-forward' }} />)
  expect(mediaPlaybackRate).toBe(4)

  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 4, type: 'shuttle-reverse' }} />)
  vi.advanceTimersByTime(120)
  expect(onTimeUpdate.mock.calls.at(-1)?.[0]).toBeLessThan(1500)

  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 5, type: 'pause' }} />)
  onTimeUpdate.mockClear()
  vi.advanceTimersByTime(120)
  expect(onTimeUpdate).not.toHaveBeenCalled()

  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={onTimeUpdate} transportCommand={{ id: 6, type: 'step-frame', direction: 1 }} />)
  expect(onTimeUpdate).toHaveBeenCalledWith(expect.closeTo(1533.333333, 5))
})

it('shows black for a gap or missing media and reports playback failures', async () => {
  const onStatusChange = vi.fn()
  const view = render(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={2500} onTimeUpdate={vi.fn()} onStatusChange={onStatusChange} />)
  expect(screen.getByText('暂无可预览画面')).toBeVisible()

  const missingProgram: TimelinePlaybackItem[] = [...program, {
    clipId: 'missing', trackId: 'v', mediaId: 'missing', missingMedia: true,
    sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 4000, timelineEndMs: 5000
  }]
  view.rerender(<VideoPlayer program={missingProgram} durationMs={5000} frameRate={30} currentTimeMs={4500} onTimeUpdate={vi.fn()} onStatusChange={onStatusChange} />)
  expect(screen.getByText('暂无可预览画面')).toBeVisible()
  expect(onStatusChange).toHaveBeenCalledWith('预览素材缺失', 'error')

  playMock.mockRejectedValueOnce(new Error('blocked'))
  view.rerender(<VideoPlayer program={program} durationMs={4000} frameRate={30} currentTimeMs={1500} onTimeUpdate={vi.fn()} onStatusChange={onStatusChange} transportCommand={{ id: 1, type: 'toggle-play' }} />)
  await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('视频播放失败', 'error'))
})

it('preserves product clip preview start and end behavior', () => {
  const onPreviewEnd = vi.fn()
  render(
    <VideoPlayer
      program={program}
      durationMs={4000}
      frameRate={30}
      currentTimeMs={0}
      previewPath="preview.mp4"
      previewClip={{ id: 'preview', name: '预览', title: '预览', reason: '测试', sourceRecommendationId: 'recommendation', startMs: 1000, endMs: 2000, status: 'pending' }}
      onTimeUpdate={vi.fn()}
      onPreviewEnd={onPreviewEnd}
    />
  )
  const video = screen.getByTestId('program-monitor-video')
  fireEvent.loadedMetadata(video)
  expect(mediaCurrentTime).toBe(1)
  expect(playMock).toHaveBeenCalled()
  mediaCurrentTime = 2.01
  fireEvent.timeUpdate(video)
  expect(pauseMock).toHaveBeenCalled()
  expect(onPreviewEnd).toHaveBeenCalledTimes(1)
})
```

- [ ] **Step 2: Run the new test and verify RED**

Run `npm test -- tests/unit/video-player.test.tsx`.

Expected: FAIL because `VideoPlayer` does not accept a program or transport commands.

- [ ] **Step 3: Replace the single-path protocol**

Use this prop contract:

```ts
interface VideoPlayerProps {
  program: TimelinePlaybackItem[]
  durationMs: number
  frameRate: number
  currentTimeMs: number
  transportCommand?: TransportCommand
  previewPath?: string
  onTimeUpdate: (timeMs: number) => void
  onStatusChange?: (status: string, tone?: 'normal' | 'success' | 'error') => void
  previewClip?: ProductClip | null
  onPreviewEnd?: () => void
}
```

Keep these refs inside `VideoPlayer`:

```ts
const videoRef = useRef<HTMLVideoElement>(null)
const shuttleRateRef = useRef<ShuttleRate>(0)
const reverseTimerRef = useRef<number>()
const resumeAfterSourceChangeRef = useRef(false)
const lastCommandIdRef = useRef<number>()
```

Implement small local helpers with these responsibilities:

```ts
function stopReverse(): void
function pauseTransport(): void
function seekProjectTime(timeMs: number): void
async function startForward(rate: 1 | 2 | 4): Promise<void>
function startReverse(rate: -1 | -2 | -4): void
```

`seekProjectTime` clamps to `0..durationMs`, resolves the target, updates the media URL and pending source time, and emits the clamped project time. `startReverse` uses a 40ms timer and elapsed wall time to seek backward. The cleanup effect clears the timer.

When a command ID changes, execute exactly once:

```ts
if (command.type === 'pause') pauseTransport()
if (command.type === 'toggle-play') video.paused ? void startForward(1) : pauseTransport()
if (command.type === 'shuttle-forward') void startForward(nextShuttleRate(shuttleRateRef.current, 1) as 1 | 2 | 4)
if (command.type === 'shuttle-reverse') startReverse(nextShuttleRate(shuttleRateRef.current, -1) as -1 | -2 | -4)
if (command.type === 'step-frame') {
  pauseTransport()
  seekProjectTime(stepTimelineFrame(currentTimeMs, command.direction, frameRate, durationMs))
}
if (command.type === 'seek') seekProjectTime(command.timeMs)
```

On `timeupdate`, map source time back through the active item. At `sourceEndMs`, pause, emit `timelineEndMs`, set `resumeAfterSourceChangeRef` when shuttle rate is positive, and resume after the adjacent source metadata loads. Gaps render a black state with `暂无可预览画面`; missing media also calls `onStatusChange?.('预览素材缺失', 'error')` once per missing target.

Preserve product preview by using `previewPath` and the existing `previewClip.startMs/endMs` behavior whenever `previewClip` is present. Program transport is inactive during product preview.

- [ ] **Step 4: Update PreviewWorkspace props**

Replace the single media path passed to `VideoPlayer` with:

```tsx
<VideoPlayer
  program={props.playbackProgram}
  durationMs={props.durationMs}
  frameRate={props.frameRate}
  currentTimeMs={props.currentTimeMs}
  transportCommand={props.transportCommand}
  previewPath={props.media?.path}
  onTimeUpdate={props.onTimeUpdate}
  onStatusChange={props.onStatusChange}
  previewClip={props.previewClip}
  onPreviewEnd={props.onPreviewEnd}
/>
```

Add `playbackProgram`, `durationMs`, `frameRate`, and optional `transportCommand` to `PreviewWorkspaceProps`. Continue using `media` for import/status and product-preview source only.

- [ ] **Step 5: Run focused player tests and verify GREEN**

Run `npm test -- tests/unit/video-player.test.tsx`.

Expected: all player adapter tests pass with fake timers cleaned up.

### Task 4: App transport integration

**Depends on:** Tasks 1-3

**Files:**
- Modify: `src/renderer/src/App.tsx`
- Modify: `tests/unit/app-layout.test.tsx`

- [ ] **Step 1: Write failing shortcut and seek integration tests**

Add tests that render `App`, load a two-clip project, and assert:

```ts
const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)

fireEvent.keyDown(window, { key: ' ' })
expect(playSpy).toHaveBeenCalledTimes(1)

fireEvent.keyDown(window, { key: 'l' })
expect((screen.getByTestId('program-monitor-video') as HTMLVideoElement).playbackRate).toBe(2)

fireEvent.keyDown(window, { key: 'k' })
expect(pauseSpy).toHaveBeenCalled()

fireEvent.keyDown(window, { key: 'ArrowRight' })
expect(useEditorStore.getState().currentTimeMs).toBeCloseTo(1000 / 30)

const playCalls = playSpy.mock.calls.length
fireEvent.keyDown(subtitleInput, { key: 'l' })
fireEvent.keyDown(window, { key: 'l', ctrlKey: true })
fireEvent.keyDown(window, { key: 'l', repeat: true })
expect(playSpy).toHaveBeenCalledTimes(playCalls)
```

Add a Timeline seek test. Mock `timeline-lane-video-track.getBoundingClientRect()` with a 400px lane, click at 250px from the left for a 4-second timeline, then fire `loadedMetadata` and assert the video source is the second media and its `currentTime` is close to 5.5 seconds.

- [ ] **Step 2: Run focused App tests and verify RED**

Run:

```powershell
npm test -- tests/unit/app-layout.test.tsx -t "program monitor|playback shortcut"
```

Expected: FAIL because App does not build a playback program or send transport commands.

- [ ] **Step 3: Build the program and command dispatcher**

Add:

```ts
const playbackProgram = useMemo(() => buildTimelinePlaybackProgram(project), [project])
const [transportCommand, setTransportCommand] = useState<TransportCommand>()
const transportCommandIdRef = useRef(0)

function sendTransportCommand(payload: TransportCommandPayload): void {
  setPreviewClip(null)
  transportCommandIdRef.current += 1
  setTransportCommand({ ...payload, id: transportCommandIdRef.current })
}

function seekTimeline(timeMs: number): void {
  setCurrentTime(timeMs)
  sendTransportCommand({ type: 'seek', timeMs })
}
```

Pass `playbackProgram`, `timelineDurationMs`, frame rate, and `transportCommand` to `PreviewWorkspace`. Pass `seekTimeline` to `Timeline.onSeek`.

- [ ] **Step 4: Add guarded playback shortcuts**

After existing Ctrl shortcuts and before Delete, add a branch that only runs when the target is not editable, `ctrlKey/altKey/metaKey` are false, and `repeat` is false:

```ts
if (!isEditableTarget(event.target) && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat) {
  const key = event.key.toLowerCase()
  if (event.key === ' ') sendTransportCommand({ type: 'toggle-play' })
  else if (key === 'j') sendTransportCommand({ type: 'shuttle-reverse' })
  else if (key === 'k') sendTransportCommand({ type: 'pause' })
  else if (key === 'l') sendTransportCommand({ type: 'shuttle-forward' })
  else if (event.key === 'ArrowLeft') sendTransportCommand({ type: 'step-frame', direction: -1 })
  else if (event.key === 'ArrowRight') sendTransportCommand({ type: 'step-frame', direction: 1 })
  else return
  event.preventDefault()
  return
}
```

Update both shortcut help surfaces with Space, J/K/L, and left/right frame step.

- [ ] **Step 5: Run App and related tests**

Run:

```powershell
npm test -- tests/unit/timeline-playback.test.ts tests/unit/timecode.test.ts tests/unit/video-player.test.tsx tests/unit/timeline.test.tsx tests/unit/app-layout.test.tsx
```

Expected: all focused program-monitor tests pass.

### Task 5: Real Electron playback verification

**Files:**
- Create: `tests/e2e/program-monitor.spec.ts`

- [ ] **Step 1: Create a deterministic project fixture in the test**

Import `test`, `expect`, `_electron as electron`, and `type Page` from `@playwright/test`. Write a temporary `.veproj` under `test-results/program-monitor` referencing `fixtures/sample-10s.mp4` with two timeline clips:

```ts
const first = { sourceStartMs: 1000, sourceEndMs: 3000, timelineStartMs: 0, timelineEndMs: 2000 }
const second = { sourceStartMs: 5000, sourceEndMs: 7000, timelineStartMs: 2000, timelineEndMs: 4000 }
```

Use a valid version-2 project shape from `createEmptyProject`, add the fixture media and video track, and write it with `writeFile`.

- [ ] **Step 2: Load the project through the real Electron dialog path**

Launch Electron, patch `dialog.showOpenDialog` inside `electronApp.evaluate`, click Open, and wait for metadata:

```ts
const app = await electron.launch({ args: ['.'], env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' } })
const page = await app.firstWindow()
await app.evaluate(({ dialog }, projectPath) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [projectPath] })
}, projectPath)
await page.getByRole('button', { name: '打开', exact: true }).click()
await page.getByTestId('program-monitor-video').waitFor()
await page.waitForFunction(() => {
  const video = document.querySelector<HTMLVideoElement>('[data-testid="program-monitor-video"]')
  return Boolean(video && video.readyState >= 1)
})
```

Wrap the test body in `try/finally` and call `await app.close()` in `finally`.

- [ ] **Step 3: Verify real seek, frame step, cross-clip source mapping, and shuttle**

Use DOM media properties as authoritative evidence:

```ts
async function videoCurrentTime(page: Page): Promise<number> {
  return page.getByTestId('program-monitor-video').evaluate((element) => (element as HTMLVideoElement).currentTime)
}

await page.keyboard.press('ArrowRight')
await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(0)

const lane = page.getByTestId('timeline-lane-video-track')
const laneBox = await lane.boundingBox()
if (!laneBox) throw new Error('Timeline lane has no bounding box')
await page.mouse.click(laneBox.x + laneBox.width * 0.625, laneBox.y + laneBox.height / 2)
await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(5.4)

await page.keyboard.press('l')
const beforeForward = await videoCurrentTime(page)
await page.waitForTimeout(300)
expect(await videoCurrentTime(page)).toBeGreaterThan(beforeForward)

await page.keyboard.press('j')
const beforeReverse = await videoCurrentTime(page)
await page.waitForTimeout(300)
expect(await videoCurrentTime(page)).toBeLessThan(beforeReverse)
```

The 62.5% lane click targets project time 2.5 seconds on the 4-second timeline. Do not add a production-only test event.

- [ ] **Step 4: Verify lane alignment at 100%, 200%, and 400%**

At each zoom level, compare `timeline-playhead-lane` and `timeline-lane-video-track` bounding boxes. Their left and right edges must differ by at most one pixel. Click `放大时间线` four times for 200%, then eight additional times for the component's 400% cap. Set `timeline-scroll-container.scrollLeft` to half its scrollable width and repeat the 400% assertion.

```ts
async function expectTimelineLanesAligned(page: Page): Promise<void> {
  const playheadBox = await page.getByTestId('timeline-playhead-lane').boundingBox()
  const videoLaneBox = await page.getByTestId('timeline-lane-video-track').boundingBox()
  if (!playheadBox || !videoLaneBox) throw new Error('Timeline lanes are not measurable')
  expect(Math.abs(playheadBox.x - videoLaneBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs((playheadBox.x + playheadBox.width) - (videoLaneBox.x + videoLaneBox.width))).toBeLessThanOrEqual(1)
}
```

- [ ] **Step 5: Run the real Electron test**

Run:

```powershell
npm run build
npx playwright test tests/e2e/program-monitor.spec.ts
```

Expected: fixture loads, real media time changes, second clip maps to its source offset, and forward/reverse transport moves in the expected direction.

### Task 6: Full verification and final review

**Files:**
- No production changes expected

- [ ] **Step 1: Run all unit and integration tests**

Run `npm test`.

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Run TypeScript checks**

Run `npm run typecheck`.

Expected: Node and web TypeScript projects pass with zero errors.

- [ ] **Step 3: Run the production build**

Run `npm run build`.

Expected: main, preload, and renderer bundles build successfully.

- [ ] **Step 4: Run Electron E2E**

Run:

```powershell
npm run test:e2e
```

Expected: existing smoke/export tests and the new program-monitor test pass.

- [ ] **Step 5: Review final scope**

Confirm no I/O range, range-export, reverse-audio, magnetic dragging, proxy generation, or real-time transition preview was added. Confirm every production behavior in the design spec has direct unit or E2E evidence.
