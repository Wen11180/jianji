import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SmartEditPanel, type SmartEditPanelResult } from '@renderer/components/SmartEditPanel'

describe('SmartEditPanel P1 display', () => {
  it('shows the current mode and an empty state without results', () => {
    render(<SmartEditPanel currentMode="vlog" onSelectMode={vi.fn()} />)

    expect(screen.getByRole('heading', { name: '智能成片' })).toBeVisible()
    expect(screen.getByText('当前模式：Vlog')).toBeVisible()
    expect(screen.getByText('暂无智能成片结果')).toBeVisible()
    expect(screen.getByText('分析完成后展示高光、标题、封面、B-roll 和粗剪方案。')).toBeVisible()
  })

  it('routes mode button clicks to the selected smart edit mode', () => {
    const onSelectMode = vi.fn()

    render(<SmartEditPanel currentMode="vlog" onSelectMode={onSelectMode} />)

    expect(screen.getByRole('button', { name: 'Vlog' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '旅行' })).toBeVisible()
    expect(screen.getByRole('button', { name: '商品讲解' })).toBeVisible()
    expect(screen.getByRole('button', { name: '直播切片' })).toBeVisible()
    expect(screen.getByRole('button', { name: '游戏集锦' })).toBeVisible()
    expect(screen.getByRole('button', { name: '课程切片' })).toBeVisible()
    expect(screen.getByRole('button', { name: '播客' })).toBeVisible()
    expect(screen.getByRole('button', { name: '探店' })).toBeVisible()
    expect(screen.getByRole('button', { name: '体育' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: '商品讲解' }))

    expect(onSelectMode).toHaveBeenCalledWith('product-demo')
  })

  it('renders smart edit results for highlights, story, assets, plans, pacing, and quality', () => {
    render(<SmartEditPanel currentMode="travel" result={result} onSelectMode={vi.fn()} />)

    expect(screen.getByText('当前模式：旅行')).toBeVisible()

    const highlights = screen.getByRole('region', { name: '高光评分' })
    expect(within(highlights).getByText('clip-1')).toBeVisible()
    expect(within(highlights).getByText('高光 · 88')).toBeVisible()
    expect(within(highlights).getByText('情绪峰值')).toBeVisible()

    const story = screen.getByRole('region', { name: '叙事弧线' })
    expect(within(story).getByText('开场')).toBeVisible()
    expect(within(story).getByText('高潮')).toBeVisible()

    const titles = screen.getByRole('region', { name: '自动标题建议' })
    expect(within(titles).getByText('48 小时上海 Citywalk 路线')).toBeVisible()

    const cover = screen.getByRole('region', { name: '自动封面选择' })
    expect(within(cover).getByText('00:12')).toBeVisible()
    expect(within(cover).getByText('92')).toBeVisible()

    const broll = screen.getByRole('region', { name: 'B-roll 匹配' })
    expect(within(broll).getByText('clip-1 -> broll-1')).toBeVisible()
    expect(within(broll).getByText('景点环境匹配')).toBeVisible()

    const roughCuts = screen.getByRole('region', { name: 'AI 粗剪方案对比' })
    expect(within(roughCuts).getByText('旅行快剪')).toBeVisible()
    expect(within(roughCuts).getByText('4 段 · 24 秒 · 93')).toBeVisible()

    const pacing = screen.getByRole('region', { name: '自动节奏控制' })
    expect(within(pacing).getByText('clip-1')).toBeVisible()
    expect(within(pacing).getByText('1.2x')).toBeVisible()

    const quality = screen.getByRole('region', { name: '成片质量评分' })
    expect(within(quality).getByText('A')).toBeVisible()
    expect(within(quality).getByText('91')).toBeVisible()
    expect(within(quality).getByText('B-roll 覆盖略低')).toBeVisible()

    const review = screen.getByRole('region', { name: '成片终审' })
    expect(within(review).getByText('需要复查')).toBeVisible()
    expect(within(review).getByText('字幕阅读速度过快')).toBeVisible()
  })

  it('routes rough cut apply clicks to the selected plan', () => {
    const onApplyPlan = vi.fn()

    render(<SmartEditPanel currentMode="travel" result={result} onSelectMode={vi.fn()} onApplyPlan={onApplyPlan} />)

    fireEvent.click(screen.getByRole('button', { name: '应用粗剪方案 旅行快剪' }))

    expect(onApplyPlan).toHaveBeenCalledWith('travel-plan')
  })

  it('opens knowledge creator mode from the smart edit panel', () => {
    const onOpenKnowledgeCreator = vi.fn()

    render(<SmartEditPanel currentMode="course-slice" onOpenKnowledgeCreator={onOpenKnowledgeCreator} />)

    fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))

    expect(onOpenKnowledgeCreator).toHaveBeenCalledTimes(1)
  })

  it('routes finished review fix actions with the issue category and message', () => {
    const onFixReviewIssue = vi.fn()

    render(<SmartEditPanel currentMode="travel" result={result} onFixReviewIssue={onFixReviewIssue} />)

    fireEvent.click(screen.getByRole('button', { name: '处理字幕：字幕阅读速度过快' }))

    expect(onFixReviewIssue).toHaveBeenCalledWith({
      severity: 'warning',
      category: 'subtitles',
      message: '字幕阅读速度过快'
    })
  })
})

const result: SmartEditPanelResult = {
  highlights: [
    {
      segmentId: 'clip-1',
      label: '高光',
      score: 88,
      reasons: ['情绪峰值', '画面稳定']
    }
  ],
  narrativeArc: [
    { role: 'hook', segmentId: 'clip-1' },
    { role: 'climax', segmentId: 'clip-3' }
  ],
  titleSuggestions: ['48 小时上海 Citywalk 路线', '第一次来上海就这样玩'],
  selectedCover: {
    timeMs: 12_000,
    score: 92,
    reason: '人脸清晰，街景信息完整'
  },
  brollMatches: [
    {
      segmentId: 'clip-1',
      brollId: 'broll-1',
      score: 78,
      reasons: ['景点环境匹配']
    }
  ],
  roughCutPlans: [
    {
      id: 'travel-plan',
      title: '旅行快剪',
      mode: 'travel',
      segmentIds: ['clip-1', 'clip-3'],
      segmentCount: 4,
      durationMs: 24_000,
      score: 93
    }
  ],
  pacing: [
    {
      segmentId: 'clip-1',
      targetDurationMs: 4_000,
      speed: 1.2
    }
  ],
  quality: {
    grade: 'A',
    score: 91,
    issues: ['B-roll 覆盖略低']
  },
  finishedReview: {
    status: 'needs-review',
    score: 82,
    issues: [
      {
        severity: 'warning',
        category: 'subtitles',
        message: '字幕阅读速度过快'
      }
    ]
  }
}
