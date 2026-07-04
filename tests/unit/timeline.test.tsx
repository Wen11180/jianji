import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Timeline } from '@renderer/components/Timeline'
import type { SubtitleTrack, TimelineMarker, TimelineTrack } from '@shared/types'

describe('Timeline layered tracks', () => {
  it('renders video, audio, subtitle, and effect layers separately', () => {
    const onSelectClip = vi.fn()
    const onToggleClipLock = vi.fn()
    const onToggleTrackLock = vi.fn()
    const onAddMarker = vi.fn()
    const onSplitSelectedClip = vi.fn()
    const onSeek = vi.fn()
    const videoTrack: TimelineTrack = {
      id: 'video-track',
      kind: 'video',
      name: '视频轨',
      clips: [clip('video-clip', 'video-track', 0, 4000)]
    }
    const audioTrack: TimelineTrack = {
      id: 'audio-track',
      kind: 'audio',
      name: '音频轨',
      clips: [clip('audio-clip', 'audio-track', 1000, 5000)]
    }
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
      cues: [{ id: 'cue-1', startMs: 1200, endMs: 2600, text: '这里是字幕' }]
    }]
    const markers: TimelineMarker[] = [
      { id: 'marker-highlight', kind: 'highlight', label: '高光', timeMs: 1200 },
      { id: 'marker-issue', kind: 'issue', label: '问题段', timeMs: 2800 },
      { id: 'marker-chapter', kind: 'chapter', label: '章节', timeMs: 4200 }
    ]

    render(
      <Timeline
        tracks={[videoTrack, audioTrack]}
        subtitleTracks={subtitles}
        markers={markers}
        effects={[{ id: 'effect-1', label: '淡入转场', startMs: 3800, endMs: 4300 }]}
        durationMs={6000}
        currentTimeMs={1500}
        onSelectClip={onSelectClip}
        onSeek={onSeek}
        onToggleClipLock={onToggleClipLock}
        onToggleTrackLock={onToggleTrackLock}
        onAddMarker={onAddMarker}
        onSplitSelectedClip={onSplitSelectedClip}
      />
    )

    expect(screen.getByRole('heading', { name: '时间轴' })).toBeVisible()
    expect(screen.getByText('00:00:01:15 / 00:00:06:00')).toBeVisible()
    expect(screen.getByTestId('timeline-layer-video-track')).toHaveTextContent('视频轨')
    expect(screen.getByTestId('timeline-layer-audio-track')).toHaveTextContent('音频轨')
    expect(screen.getByTestId('timeline-layer-subtitle-track')).toHaveTextContent('字幕轨')
    expect(screen.getByTestId('timeline-layer-effects')).toHaveTextContent('特效轨')
    expect(screen.getByTestId('timeline-layer-subtitle-track')).toHaveClass('grid-cols-[112px_1fr]')
    expect(screen.getByTestId('timeline-layer-effects')).toHaveClass('grid-cols-[112px_1fr]')
    expect(screen.getByTestId('timeline-scroll-container')).toBeVisible()
    expect(screen.getByTestId('timeline-playhead-lane')).toHaveStyle({ left: '124px', right: '0px' })
    expect(screen.getByTestId('timeline-playhead')).toHaveStyle({ left: '25%' })
    expect(screen.getByText('这里是字幕')).toBeVisible()
    expect(screen.getByText('淡入转场')).toBeVisible()
    expect(screen.getByText('高光')).toBeVisible()
    expect(screen.getByText('问题段')).toBeVisible()
    expect(screen.getByText('章节')).toBeVisible()
    expect(screen.getByRole('button', { name: '放大时间线' })).toBeVisible()
    expect(screen.getByRole('button', { name: '缩小时间线' })).toBeVisible()
    expect(screen.getByRole('button', { name: '吸附到帧' })).toBeVisible()
    expect(screen.getByRole('button', { name: '吸附到秒' })).toBeVisible()
    expect(screen.getByRole('button', { name: '吸附到字幕' })).toBeVisible()
    expect(screen.getByRole('button', { name: '吸附到节拍' })).toBeVisible()
    expect(screen.getByRole('button', { name: '添加高光标记' })).toBeVisible()
    expect(screen.getByRole('button', { name: '添加问题段标记' })).toBeVisible()
    expect(screen.getByRole('button', { name: '添加章节标记' })).toBeVisible()
    expect(screen.getByRole('button', { name: '在播放头处分割片段' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: '在播放头处分割片段' }))
    expect(onSplitSelectedClip).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: '添加高光标记' }))
    expect(onAddMarker).toHaveBeenCalledWith('highlight')
    fireEvent.click(screen.getByRole('button', { name: '添加问题段标记' }))
    expect(onAddMarker).toHaveBeenCalledWith('issue')
    fireEvent.click(screen.getByRole('button', { name: '添加章节标记' }))
    expect(onAddMarker).toHaveBeenCalledWith('chapter')

    fireEvent.click(screen.getByRole('button', { name: '锁定轨道 视频轨' }))
    expect(onToggleTrackLock).toHaveBeenCalledWith('video-track')

    fireEvent.click(screen.getByRole('button', { name: '锁定片段 00:00 - 00:04' }))
    expect(onToggleClipLock).toHaveBeenCalledWith('video-clip')

    fireEvent.click(within(screen.getByTestId('timeline-layer-video-track')).getByRole('button', { name: '00:00 - 00:04' }))
    expect(onSelectClip).toHaveBeenCalledWith('video-clip')

    const videoLane = screen.getByTestId('timeline-lane-video-track')
    vi.spyOn(videoLane, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 400
    } as DOMRect)
    fireEvent.click(videoLane, { clientX: 300 })
    expect(onSeek).toHaveBeenCalledWith(3000)
    expect(onSelectClip).toHaveBeenLastCalledWith(undefined)
  })

  it('renders controls and lanes on the dark review surface', () => {
    render(
      <Timeline
        tracks={[{ id: 'video-track', kind: 'video', name: '视频轨', clips: [] }]}
        durationMs={6000}
        currentTimeMs={0}
        onSelectClip={vi.fn()}
        onSeek={vi.fn()}
      />
    )

    const timeline = screen.getByRole('heading', { name: '时间轴' }).closest('section')

    expect(timeline).toHaveClass('bg-[var(--ui-panel)]')
    expect(screen.getByRole('button', { name: '缩小时间线' })).toHaveClass('bg-[var(--ui-control)]')
    expect(screen.getByRole('button', { name: '吸附到帧' })).toHaveClass('border-[var(--ui-border-control)]')
    expect(screen.getByRole('button', { name: '锁定轨道 视频轨' })).toHaveClass('bg-[var(--ui-control)]')
    expect(screen.getByTestId('timeline-lane-video-track')).toHaveClass('bg-[var(--ui-control)]')
    expect(screen.getByTestId('timeline-lane-markers')).toHaveClass('bg-[var(--ui-control)]')
  })

  it('exposes the active snap mode as pressed state', () => {
    render(
      <Timeline
        tracks={[{ id: 'video-track', kind: 'video', name: '视频轨', clips: [] }]}
        durationMs={6000}
        currentTimeMs={0}
        onSelectClip={vi.fn()}
        onSeek={vi.fn()}
      />
    )

    const frameSnap = screen.getByRole('button', { name: '吸附到帧' })
    const secondSnap = screen.getByRole('button', { name: '吸附到秒' })

    expect(frameSnap).toHaveAttribute('aria-pressed', 'false')
    expect(secondSnap).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(frameSnap)
    expect(frameSnap).toHaveAttribute('aria-pressed', 'true')
    expect(secondSnap).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(frameSnap)
    expect(frameSnap).toHaveAttribute('aria-pressed', 'false')
  })

  it('clamps snapped lane seeking to the timeline duration', () => {
    const onSeek = vi.fn()

    render(
      <Timeline
        tracks={[{ id: 'video-track', kind: 'video', name: '视频轨', clips: [] }]}
        durationMs={4500}
        currentTimeMs={0}
        onSelectClip={vi.fn()}
        onSeek={onSeek}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '吸附到秒' }))

    const videoLane = screen.getByTestId('timeline-lane-video-track')
    vi.spyOn(videoLane, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 400
    } as DOMRect)

    fireEvent.click(videoLane, { clientX: 500 })

    expect(onSeek).toHaveBeenCalledWith(4500)
  })

  it('keeps marker label clicks from seeking the marker lane', () => {
    const onSeek = vi.fn()
    const onSelectClip = vi.fn()

    render(
      <Timeline
        tracks={[{ id: 'video-track', kind: 'video', name: '视频轨', clips: [] }]}
        markers={[{ id: 'marker-highlight', kind: 'highlight', label: '高光', timeMs: 1200 }]}
        durationMs={6000}
        currentTimeMs={0}
        onSelectClip={onSelectClip}
        onSeek={onSeek}
      />
    )

    const markerLane = screen.getByTestId('timeline-lane-markers')
    vi.spyOn(markerLane, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 400
    } as DOMRect)

    fireEvent.click(screen.getByText('高光'), { clientX: 180 })

    expect(onSeek).not.toHaveBeenCalled()
    expect(onSelectClip).not.toHaveBeenCalled()
  })
})

function clip(id: string, trackId: string, startMs: number, endMs: number) {
  return {
    id,
    mediaId: `${id}-media`,
    trackId,
    sourceStartMs: startMs,
    sourceEndMs: endMs,
    timelineStartMs: startMs,
    timelineEndMs: endMs
  }
}
