import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBar } from '@renderer/components/StatusBar'

describe('StatusBar live region semantics', () => {
  it('announces normal and success statuses politely', () => {
    const { rerender } = render(<StatusBar status="准备就绪" tone="normal" />)

    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')

    rerender(<StatusBar status="导出完成" tone="success" />)

    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  })

  it('announces error statuses assertively', () => {
    render(<StatusBar status="导出失败" tone="error" />)

    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive')
  })

  it('constrains long status and right rail text in the 24px footer', () => {
    const status = '正在导出一个文件名非常长的视频片段并等待编码器返回最终结果'
    const rightText = '自动保存：刚刚完成 · 成品片段数量很多需要保持在同一条状态栏内'

    render(<StatusBar status={status} tone="processing" rightText={rightText} />)

    const rail = screen.getByRole('status')
    const statusText = screen.getByText(status)
    const trailingText = screen.getByText(rightText)

    expect(rail).toHaveClass('h-6')
    expect(rail).toHaveClass('min-w-0')
    expect(statusText).toHaveClass('min-w-0')
    expect(statusText).toHaveClass('flex-1')
    expect(statusText).toHaveClass('truncate')
    expect(statusText).toHaveAttribute('title', status)
    expect(trailingText).toHaveClass('min-w-0')
    expect(trailingText).toHaveClass('truncate')
    expect(trailingText).toHaveAttribute('title', rightText)
  })
})
