import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProductClipList } from '@renderer/components/ProductClipList'
import type { ProductClip, ProductClipStatus } from '@shared/types'

describe('ProductClipList compact mode', () => {
  it('renders compact product clips without progress text and keeps actions reachable', () => {
    const clips = [
      productClip('pending-clip', '待处理片段', 'pending'),
      productClip('rendering-clip', '渲染片段', 'rendering'),
      productClip('done-clip', '完成片段', 'done', 'C:\\outputs\\done.mp4'),
      productClip('failed-clip', '失败片段', 'failed')
    ]
    const onPreview = vi.fn()
    const onDelete = vi.fn()
    const onRender = vi.fn()
    const onDownload = vi.fn()

    render(
      <ProductClipList
        compact
        clips={clips}
        onPreview={onPreview}
        onDelete={onDelete}
        onRender={onRender}
        onDownload={onDownload}
      />
    )

    const list = screen.getByRole('heading', { name: '成品片段' }).closest('section')
    expect(list).toHaveClass('h-full')
    expect(list).toHaveClass('w-full')
    expect(list).toHaveClass('min-w-0')
    expect(list).toHaveClass('bg-[var(--ui-panel)]')
    expect(list?.querySelector('.custom-scrollbar')).toHaveClass('overflow-x-auto')

    expect(screen.getByText('待渲染')).toBeVisible()
    expect(screen.getByText('渲染中')).toBeVisible()
    expect(screen.getByText('已完成')).toBeVisible()
    expect(screen.getByText('失败')).toBeVisible()
    expect(list).not.toHaveTextContent(/\d+%/)

    fireEvent.click(screen.getByRole('button', { name: '预览 待处理片段' }))
    expect(onPreview).toHaveBeenCalledWith(clips[0])

    fireEvent.click(screen.getByRole('button', { name: '渲染 待处理片段' }))
    expect(onRender).toHaveBeenCalledWith(clips[0])

    fireEvent.click(screen.getByRole('button', { name: '重试 失败片段' }))
    expect(onRender).toHaveBeenCalledWith(clips[3])

    fireEvent.click(screen.getByRole('button', { name: '下载 完成片段' }))
    expect(onDownload).toHaveBeenCalledWith(clips[2])

    fireEvent.click(screen.getByRole('button', { name: '删除 待处理片段' }))
    expect(onDelete).toHaveBeenCalledWith('pending-clip')
  })

  it('does not expose rendering state as a fake action', () => {
    const onPreview = vi.fn()
    const onDelete = vi.fn()
    const onRender = vi.fn()
    const onDownload = vi.fn()

    render(
      <ProductClipList
        compact
        clips={[productClip('rendering-clip', '渲染片段', 'rendering')]}
        onPreview={onPreview}
        onDelete={onDelete}
        onRender={onRender}
        onDownload={onDownload}
      />
    )

    const renderingAction = screen.queryByRole('button', { name: '渲染中' })

    if (renderingAction) {
      expect(renderingAction).toBeDisabled()
      fireEvent.click(renderingAction)
    } else {
      fireEvent.click(screen.getByText('渲染中'))
    }

    expect(onPreview).not.toHaveBeenCalled()
    expect(onDelete).not.toHaveBeenCalled()
    expect(onRender).not.toHaveBeenCalled()
    expect(onDownload).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '删除 渲染片段' })).toBeEnabled()
  })
})

describe('ProductClipList standard mode', () => {
  it('keeps the standard list on the same dark review surface', () => {
    render(
      <ProductClipList
        clips={[productClip('pending-clip', '待处理片段', 'pending')]}
        onPreview={vi.fn()}
        onDelete={vi.fn()}
        onRender={vi.fn()}
        onDownload={vi.fn()}
      />
    )

    const list = screen.getByRole('heading', { name: '成品片段' }).closest('section')
    const row = screen.getByText('待处理片段').closest('[data-testid="product-clip-row"]')

    expect(list).toHaveClass('bg-[var(--ui-panel)]')
    expect(list).toHaveClass('border-[var(--ui-border-subtle)]')
    expect(list).not.toHaveClass('bg-white')
    expect(row).toHaveClass('bg-[var(--ui-control)]')
    expect(screen.getByRole('button', { name: '渲染 待处理片段' })).toHaveClass('bg-[var(--ui-control)]')
  })
})

function productClip(id: string, name: string, status: ProductClipStatus, outputPath?: string): ProductClip {
  return {
    id,
    name,
    title: `${name}标题`,
    reason: `${name}原因`,
    status,
    sourceRecommendationId: `${id}-recommendation`,
    startMs: 1000,
    endMs: 9000,
    outputPath
  }
}
