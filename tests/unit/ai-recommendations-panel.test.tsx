import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AiRecommendationsPanel } from '@renderer/components/AiRecommendationsPanel'
import type { AiRecommendation } from '@shared/types'

describe('AiRecommendationsPanel P2 actions', () => {
  it('supports joining, rejecting, and batch actions', () => {
    const onApply = vi.fn()
    const onReject = vi.fn()
    const onApplyAll = vi.fn()
    const onRejectAll = vi.fn()

    render(
      <AiRecommendationsPanel
        recommendations={recommendations}
        hasMedia={true}
        hasSubtitles={true}
        analysisState="done"
        appliedRecommendationIds={[]}
        rejectedRecommendationIds={['rec-2']}
        onApply={onApply}
        onReject={onReject}
        onApplyAll={onApplyAll}
        onRejectAll={onRejectAll}
        onShowMessage={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '全部加入' }))
    fireEvent.click(screen.getByRole('button', { name: '全部拒绝' }))
    fireEvent.click(screen.getByRole('button', { name: '加入成品片段 推荐片段 1' }))
    fireEvent.click(screen.getByRole('button', { name: '拒绝 推荐片段 1' }))

    expect(onApplyAll).toHaveBeenCalledWith([recommendations[0]])
    expect(onRejectAll).toHaveBeenCalledWith([recommendations[0]])
    expect(onApply).toHaveBeenCalledWith(recommendations[0])
    expect(onReject).toHaveBeenCalledWith('rec-1')
    expect(screen.getByText('已拒绝')).toBeVisible()
  })

  it.each([
    [
      { hasMedia: false, hasSubtitles: false, analysisState: 'idle' as const },
      '请先导入素材',
      '导入视频或音频后可开始分析。'
    ],
    [
      { hasMedia: true, hasSubtitles: false, analysisState: 'idle' as const },
      '请先生成或导入字幕',
      '字幕可帮助 AI 定位可传播片段。'
    ],
    [
      { hasMedia: true, hasSubtitles: true, analysisState: 'analyzing' as const },
      '正在分析',
      '推荐将在分析完成后显示。'
    ],
    [
      { hasMedia: true, hasSubtitles: true, analysisState: 'idle' as const },
      '尚未分析',
      '点击顶部“分析”开始生成建议。'
    ],
    [
      { hasMedia: true, hasSubtitles: true, analysisState: 'done' as const },
      '分析完成，但没有生成推荐',
      '可调整字幕后重新分析。'
    ]
  ])('shows the correct recommendation empty state', (state, title, detail) => {
    render(
      <AiRecommendationsPanel
        recommendations={[]}
        appliedRecommendationIds={[]}
        rejectedRecommendationIds={[]}
        onApply={vi.fn()}
        onShowMessage={vi.fn()}
        {...state}
      />
    )

    expect(screen.getByText(title)).toBeVisible()
    expect(screen.getByText(detail)).toBeVisible()
  })

  it('shows an error before the analyzing state', () => {
    render(
      <AiRecommendationsPanel
        recommendations={[]}
        hasMedia={true}
        hasSubtitles={true}
        analysisState="analyzing"
        errorMessage="音频分析失败"
        appliedRecommendationIds={[]}
        onApply={vi.fn()}
        onShowMessage={vi.fn()}
      />
    )

    expect(screen.getByRole('alert')).toHaveTextContent('音频分析失败')
    expect(screen.getByRole('alert')).toHaveTextContent('请查看任务详情后重试。')
    expect(screen.queryByText('正在分析')).not.toBeInTheDocument()
  })

  it('uses product-clip semantics and the dark panel tokens', () => {
    const { container } = render(
      <AiRecommendationsPanel
        recommendations={recommendations}
        hasMedia={true}
        hasSubtitles={true}
        analysisState="done"
        appliedRecommendationIds={[]}
        rejectedRecommendationIds={[]}
        onApply={vi.fn()}
        onShowMessage={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '成品片段推荐' })).toBeVisible()

    const panel = container.querySelector('section')
    expect(panel).toHaveClass('bg-[var(--ui-panel)]', 'text-[var(--ui-text-secondary)]')

    const joinAll = screen.getByRole('button', { name: '全部加入' })
    expect(joinAll).toHaveClass('rounded-[4px]', 'bg-[var(--ui-accent)]', 'text-[var(--ui-on-accent)]')

    const rejectAll = screen.getByRole('button', { name: '全部拒绝' })
    expect(rejectAll).toHaveClass('rounded-[4px]', 'bg-[var(--ui-control)]', 'border-[var(--ui-border-control)]')

    const join = screen.getByRole('button', { name: '加入成品片段 推荐片段 1' })
    expect(join).toHaveTextContent('加入成品片段')
    expect(join).toHaveClass('rounded-[4px]', 'bg-[var(--ui-accent)]', 'text-[var(--ui-on-accent)]')

    const firstRecommendation = screen.getByText('第一段').closest('article')
    expect(firstRecommendation).toHaveClass('border-[var(--ui-border-subtle)]')
    expect(firstRecommendation).not.toHaveClass('rounded-lg', 'bg-white')
  })
})

const recommendations: AiRecommendation[] = [
  {
    id: 'rec-1',
    templateId: 'talking-head',
    startMs: 0,
    endMs: 10_000,
    title: '第一段',
    reason: '信息密度高'
  },
  {
    id: 'rec-2',
    templateId: 'talking-head',
    startMs: 12_000,
    endMs: 20_000,
    title: '第二段',
    reason: '适合传播'
  }
]
