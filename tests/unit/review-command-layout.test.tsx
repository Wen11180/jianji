import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReviewCommandLayout } from '@renderer/components/ReviewCommandLayout'

describe('ReviewCommandLayout', () => {
  it('renders the controlled workspace shell without a drawer by default', () => {
    renderReviewCommandLayout({ activeWorkspaceDrawer: null })

    expect(screen.getByRole('main', { name: '审片指挥台工作区' })).toBeVisible()
    expect(screen.queryByRole('complementary', { name: '工作区抽屉' })).toBeNull()
    expect(screen.getByText('预览槽')).toBeVisible()
    expect(screen.getByText('检查器槽')).toBeVisible()
    expect(screen.getByTestId('review-command-timeline')).toHaveTextContent('时间线槽')
    expect(screen.getByRole('button', { name: '展开成品片段' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: '素材' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('成品片段槽')).not.toBeVisible()
  })

  it('renders the controlled workspace drawer when active', () => {
    renderReviewCommandLayout({ activeWorkspaceDrawer: 'assets' })

    expect(screen.getByRole('complementary', { name: '工作区抽屉' })).toHaveTextContent('抽屉槽')
    expect(screen.getByRole('button', { name: '素材' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the active workspace drawer in its own grid column', () => {
    renderReviewCommandLayout({ activeWorkspaceDrawer: 'assets' })

    const main = screen.getByRole('main', { name: '审片指挥台工作区' })
    const drawer = screen.getByRole('complementary', { name: '工作区抽屉' })
    const preview = screen.getByRole('region', { name: '预览区' })
    const timeline = screen.getByTestId('review-command-timeline')

    expect(main).toHaveStyle({
      gridTemplateColumns: '52px clamp(280px, 24vw, 360px) minmax(0, 1fr) clamp(288px, 22vw, 320px)'
    })
    expect(drawer).not.toHaveClass('absolute')
    expect(drawer).toHaveStyle({ gridColumn: '2', gridRow: '1 / span 3' })
    expect(preview).toHaveStyle({ gridColumn: '3', gridRow: '1' })
    expect(timeline).toHaveStyle({ gridColumn: '3 / span 2', gridRow: '2' })
  })

  it('routes rail actions to the requested workspace drawer', () => {
    const onWorkspaceDrawerChange = vi.fn()

    renderReviewCommandLayout({ onWorkspaceDrawerChange })

    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    fireEvent.click(screen.getByRole('button', { name: '项目' }))

    expect(onWorkspaceDrawerChange).toHaveBeenNthCalledWith(1, 'assets')
    expect(onWorkspaceDrawerChange).toHaveBeenNthCalledWith(2, 'project')
  })

  it.each([
    { activeWorkspaceDrawer: 'assets' as const, label: '素材' },
    { activeWorkspaceDrawer: 'project' as const, label: '项目' }
  ])('requests the active $label rail item close the drawer', ({ activeWorkspaceDrawer, label }) => {
    const onWorkspaceDrawerChange = vi.fn()

    renderReviewCommandLayout({ activeWorkspaceDrawer, onWorkspaceDrawerChange })

    fireEvent.click(screen.getByRole('button', { name: label }))

    expect(onWorkspaceDrawerChange).toHaveBeenCalledWith(null)
  })

  it('requests output tray expansion changes from the tray toggle', () => {
    const onOutputTrayExpandedChange = vi.fn()

    renderReviewCommandLayout({
      outputTrayExpanded: false,
      onOutputTrayExpandedChange
    })

    fireEvent.click(screen.getByRole('button', { name: '展开成品片段' }))

    expect(onOutputTrayExpandedChange).toHaveBeenCalledWith(true)
  })

  it('reflects the expanded output tray state in button aria attributes', () => {
    renderReviewCommandLayout({ outputTrayExpanded: true })

    const toggle = screen.getByRole('button', { name: '收起成品片段' })
    const contentId = toggle.getAttribute('aria-controls')

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(contentId).toBe('review-command-product-tray-content')
    expect(document.getElementById(contentId ?? '')).toHaveTextContent('成品片段槽')
    expect(screen.getByText('成品片段槽')).toBeVisible()
  })
})

function renderReviewCommandLayout(patch: Partial<Parameters<typeof ReviewCommandLayout>[0]> = {}): void {
  render(
    <ReviewCommandLayout
      activeWorkspaceDrawer={null}
      onWorkspaceDrawerChange={vi.fn()}
      outputTrayExpanded={false}
      onOutputTrayExpandedChange={vi.fn()}
      drawer={<div>抽屉槽</div>}
      preview={<div>预览槽</div>}
      inspector={<div>检查器槽</div>}
      timeline={<div>时间线槽</div>}
      productClips={<div>成品片段槽</div>}
      {...patch}
    />
  )
}
