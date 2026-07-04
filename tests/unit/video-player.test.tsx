import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VideoPlayer } from '@renderer/components/VideoPlayer'
import type { TimelinePlaybackItem } from '@shared/timeline-playback'

let mediaCurrentTime = 0
let mediaPlaybackRate = 1
const playMock = vi.fn().mockResolvedValue(undefined)
const pauseMock = vi.fn()
const originalCurrentTime = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')
const originalPlaybackRate = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate')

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
    set: (value: number) => {
      mediaCurrentTime = value
    }
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', {
    configurable: true,
    get: () => mediaPlaybackRate,
    set: (value: number) => {
      mediaPlaybackRate = value
    }
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  if (originalCurrentTime) {
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', originalCurrentTime)
  }
  if (originalPlaybackRate) {
    Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', originalPlaybackRate)
  }
})

const program: TimelinePlaybackItem[] = [
  {
    clipId: 'a',
    trackId: 'v',
    mediaId: 'a',
    mediaPath: 'a.mp4',
    missingMedia: false,
    sourceStartMs: 1000,
    sourceEndMs: 3000,
    timelineStartMs: 0,
    timelineEndMs: 2000
  },
  {
    clipId: 'b',
    trackId: 'v',
    mediaId: 'b',
    mediaPath: 'b.mp4',
    missingMedia: false,
    sourceStartMs: 4000,
    sourceEndMs: 6000,
    timelineStartMs: 2000,
    timelineEndMs: 4000
  }
]

describe('VideoPlayer timeline program transport', () => {
  it('seeks the media element from project timeline time', () => {
    render(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={vi.fn()}
      />
    )

    const video = screen.getByTestId('program-monitor-video')
    expect(video).toHaveAttribute('src', expect.stringContaining('a.mp4'))

    fireEvent.loadedMetadata(video)

    expect(mediaCurrentTime).toBeCloseTo(2.5)
  })

  it('maps media time updates back to project time and switches adjacent clips', () => {
    const onTimeUpdate = vi.fn()
    const view = render(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
      />
    )

    let video = screen.getByTestId('program-monitor-video')
    fireEvent.loadedMetadata(video)
    mediaCurrentTime = 2.8
    fireEvent.timeUpdate(video)
    expect(onTimeUpdate).toHaveBeenCalledWith(1800)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={2000}
        onTimeUpdate={onTimeUpdate}
      />
    )
    video = screen.getByTestId('program-monitor-video')
    expect(video).toHaveAttribute('src', expect.stringContaining('b.mp4'))

    fireEvent.loadedMetadata(video)

    expect(mediaCurrentTime).toBeCloseTo(4)
  })

  it('continues forward playback across adjacent clips', () => {
    const onTimeUpdate = vi.fn()
    const command = { id: 1, type: 'toggle-play' } as const
    const view = render(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={command}
      />
    )

    let video = screen.getByTestId('program-monitor-video')
    fireEvent.loadedMetadata(video)
    playMock.mockClear()
    mediaCurrentTime = 3
    fireEvent.timeUpdate(video)
    expect(pauseMock).toHaveBeenCalled()
    expect(onTimeUpdate).toHaveBeenCalledWith(2000)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={2000}
        onTimeUpdate={onTimeUpdate}
        transportCommand={command}
      />
    )
    video = screen.getByTestId('program-monitor-video')
    fireEvent.loadedMetadata(video)
    expect(playMock).toHaveBeenCalled()
  })

  it('executes transport commands for play, shuttle, pause, and frame step', () => {
    vi.useFakeTimers()
    const onTimeUpdate = vi.fn()
    const view = render(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 1, type: 'toggle-play' }}
      />
    )

    const video = screen.getByTestId('program-monitor-video')
    fireEvent.loadedMetadata(video)
    expect(playMock).toHaveBeenCalled()
    expect(mediaPlaybackRate).toBe(1)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 2, type: 'shuttle-forward' }}
      />
    )
    expect(mediaPlaybackRate).toBe(2)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 3, type: 'shuttle-forward' }}
      />
    )
    expect(mediaPlaybackRate).toBe(4)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 4, type: 'shuttle-reverse' }}
      />
    )
    vi.advanceTimersByTime(120)
    expect(onTimeUpdate.mock.calls.at(-1)?.[0]).toBeLessThan(1500)

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 5, type: 'pause' }}
      />
    )
    onTimeUpdate.mockClear()
    vi.advanceTimersByTime(120)
    expect(onTimeUpdate).not.toHaveBeenCalled()

    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={onTimeUpdate}
        transportCommand={{ id: 6, type: 'step-frame', direction: 1 }}
      />
    )
    expect(onTimeUpdate.mock.calls.at(-1)?.[0]).toBeCloseTo(1533.333333, 5)
  })

  it('shows black for timeline gaps and missing media, and reports playback failures', async () => {
    const onStatusChange = vi.fn()
    const gapProgram: TimelinePlaybackItem[] = [
      program[0],
      { ...program[1], timelineStartMs: 3000, timelineEndMs: 5000 }
    ]
    const view = render(
      <VideoPlayer
        program={gapProgram}
        durationMs={5000}
        frameRate={30}
        currentTimeMs={2500}
        onTimeUpdate={vi.fn()}
        onStatusChange={onStatusChange}
      />
    )
    expect(screen.getByText('暂无可预览画面')).toBeVisible()

    const missingProgram: TimelinePlaybackItem[] = [
      ...program,
      {
        clipId: 'missing',
        trackId: 'v',
        mediaId: 'missing',
        missingMedia: true,
        sourceStartMs: 0,
        sourceEndMs: 1000,
        timelineStartMs: 4000,
        timelineEndMs: 5000
      }
    ]
    view.rerender(
      <VideoPlayer
        program={missingProgram}
        durationMs={5000}
        frameRate={30}
        currentTimeMs={4500}
        onTimeUpdate={vi.fn()}
        onStatusChange={onStatusChange}
      />
    )
    expect(screen.getByText('暂无可预览画面')).toBeVisible()
    expect(onStatusChange).toHaveBeenCalledWith('预览素材缺失', 'error')

    playMock.mockRejectedValueOnce(new Error('blocked'))
    view.rerender(
      <VideoPlayer
        program={program}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={1500}
        onTimeUpdate={vi.fn()}
        onStatusChange={onStatusChange}
        transportCommand={{ id: 1, type: 'toggle-play' }}
      />
    )
    await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('视频播放失败', 'error'))
  })

  it('preserves direct media preview when no timeline program exists', () => {
    render(
      <VideoPlayer
        program={[]}
        durationMs={4000}
        frameRate={30}
        currentTimeMs={0}
        previewPath="direct.mp4"
        onTimeUpdate={vi.fn()}
      />
    )

    expect(screen.getByTestId('program-monitor-video')).toHaveAttribute('src', expect.stringContaining('direct.mp4'))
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
        previewClip={{
          id: 'preview',
          name: '预览',
          title: '预览',
          reason: '测试',
          sourceRecommendationId: 'recommendation',
          startMs: 1000,
          endMs: 2000,
          status: 'pending'
        }}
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
})
