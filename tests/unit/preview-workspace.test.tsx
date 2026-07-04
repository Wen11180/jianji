import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PreviewWorkspace } from '@renderer/components/PreviewWorkspace'
import type { TimelinePlaybackItem } from '@shared/timeline-playback'

describe('PreviewWorkspace', () => {
  it('renders the empty import state on the dark review surface', () => {
    render(
      <PreviewWorkspace
        currentTimeMs={0}
        analysisState="idle"
        recommendationCount={0}
        onImport={vi.fn()}
        onTimeUpdate={vi.fn()}
      />
    )

    const emptyPanel = screen.getByRole('heading', { name: '上传视频，开始自动剪辑' }).closest('.text-center')?.parentElement

    expect(emptyPanel).toHaveClass('bg-[var(--ui-panel)]')
    expect(emptyPanel).toHaveClass('border-[var(--ui-border-strong)]')
    expect(emptyPanel).not.toHaveClass('bg-white')
    expect(screen.getByRole('button', { name: '导入视频开始' })).toHaveClass('bg-[var(--ui-accent)]')
  })

  it('renders the program monitor when a playback program exists without active media', () => {
    const playbackProgram: TimelinePlaybackItem[] = [{
      clipId: 'missing',
      trackId: 'video-track',
      mediaId: 'missing-media',
      missingMedia: true,
      sourceStartMs: 0,
      sourceEndMs: 1000,
      timelineStartMs: 0,
      timelineEndMs: 1000
    }]

    render(
      <PreviewWorkspace
        playbackProgram={playbackProgram}
        durationMs={1000}
        frameRate={30}
        currentTimeMs={500}
        analysisState="idle"
        recommendationCount={0}
        onImport={vi.fn()}
        onTimeUpdate={vi.fn()}
      />
    )

    expect(screen.getByText('暂无可预览画面')).toBeVisible()
    expect(screen.queryByRole('button', { name: '导入视频开始' })).not.toBeInTheDocument()
  })
})
