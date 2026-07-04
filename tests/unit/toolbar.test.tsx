import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Toolbar } from '@renderer/components/Toolbar'

describe('Toolbar export action', () => {
  it('marks the toolbar as the custom window drag region while keeping controls clickable', () => {
    renderToolbar()

    const toolbar = screen.getByRole('toolbar', { name: '应用工具栏' })

    expect(toolbar).toHaveClass('app-drag-region')
    expect(screen.getByRole('button', { name: '导入' })).toHaveClass('app-no-drag')
    expect(screen.getByRole('button', { name: '导出' })).toHaveClass('app-no-drag')
  })

  it('shows the app identity in the custom title area without making it a control region', () => {
    renderToolbar()

    const titleArea = screen.getByLabelText('窗口标题')

    expect(titleArea).toHaveTextContent('自动剪辑工具')
    expect(titleArea).not.toHaveClass('app-no-drag')
  })

  it('opens explicit export choices and runs timeline export', () => {
    const onExportTimeline = vi.fn()

    renderToolbar({ hasMedia: true, completedProductClipCount: 2, onExportTimeline })

    const exportButton = screen.getByRole('button', { name: '导出' })
    expect(exportButton).toBeEnabled()

    fireEvent.click(exportButton)
    fireEvent.click(screen.getByRole('menuitem', { name: '导出当前时间线' }))

    expect(onExportTimeline).toHaveBeenCalledTimes(1)
  })

  it('disables product clip export when there are no completed clips', () => {
    const onExportProductClips = vi.fn()
    const onShowReason = vi.fn()

    renderToolbar({ hasMedia: true, completedProductClipCount: 0, onExportProductClips, onShowReason })

    fireEvent.click(screen.getByRole('button', { name: '导出' }))

    expect(screen.getByRole('menuitem', { name: '导出当前时间线' })).toBeEnabled()
    expect(screen.getByRole('menuitem', { name: '导出已完成片段（0）' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('没有已完成片段可导出')).toHaveClass('sr-only')

    fireEvent.click(screen.getByRole('menuitem', { name: '导出已完成片段（0）' }))

    expect(onExportProductClips).not.toHaveBeenCalled()
    expect(onShowReason).toHaveBeenCalledWith('没有已完成片段可导出')
  })

  it('closes the export menu with Escape and restores focus', () => {
    renderToolbar({ hasMedia: true, completedProductClipCount: 1 })

    const exportButton = screen.getByRole('button', { name: '导出' })
    fireEvent.click(exportButton)

    const menu = screen.getByRole('menu', { name: '导出目标' })
    fireEvent.keyDown(menu, { key: 'Escape' })

    expect(screen.queryByRole('menu', { name: '导出目标' })).not.toBeInTheDocument()
    expect(exportButton).toHaveFocus()
  })

  it('keeps export disabled when no media is imported', () => {
    renderToolbar({ hasMedia: false, completedProductClipCount: 0 })

    expect(screen.getByRole('button', { name: '导出' })).toBeDisabled()
  })

  it('allows redo once redo history is available', () => {
    const onRedo = vi.fn()

    renderToolbar({ canRedo: true, onRedo })

    const redoButton = screen.getByRole('button', { name: '重做' })
    expect(redoButton).toBeEnabled()

    fireEvent.click(redoButton)

    expect(onRedo).toHaveBeenCalledTimes(1)
  })

  it('opens the shortcut reference from the toolbar', () => {
    const onShowShortcuts = vi.fn()

    renderToolbar({ onShowShortcuts })

    fireEvent.click(screen.getByRole('button', { name: '快捷键' }))

    expect(onShowShortcuts).toHaveBeenCalledTimes(1)
  })

  it('highlights import as the first main-path action before media is available', () => {
    renderToolbar({ hasMedia: false, completedProductClipCount: 0 })

    expect(screen.getByRole('button', { name: '导入' })).toHaveClass('border-[var(--ui-accent)]')
    expect(screen.getByRole('button', { name: '分析' })).not.toHaveClass('border-[var(--ui-accent)]')
  })

  it('highlights analysis as the main-path action after media is imported', () => {
    renderToolbar({ hasMedia: true, completedProductClipCount: 0 })

    expect(screen.getByRole('button', { name: '分析' })).toHaveClass('border-[var(--ui-accent)]')
    expect(screen.getByRole('button', { name: '导入' })).not.toHaveClass('border-[var(--ui-accent)]')
    expect(screen.getByRole('button', { name: '导出' })).not.toHaveClass('border-[var(--ui-accent)]')
  })

  it('highlights export once completed clips are available', () => {
    renderToolbar({ hasMedia: true, completedProductClipCount: 1 })

    expect(screen.getByRole('button', { name: '导出' })).toHaveClass('border-[var(--ui-accent)]')
    expect(screen.getByRole('button', { name: '分析' })).not.toHaveClass('border-[var(--ui-accent)]')
  })
})

function renderToolbar(patch: Partial<ComponentProps<typeof Toolbar>> = {}): void {
  render(
    <Toolbar
      busy={false}
      hasMedia={false}
      completedProductClipCount={0}
      canUndo={false}
      canRedo={false}
      onImport={vi.fn()}
      onAnalyze={vi.fn()}
      onTranscribe={vi.fn()}
      onImportSrt={vi.fn()}
      onSave={vi.fn()}
      onLoad={vi.fn()}
      onExportTimeline={vi.fn()}
      onExportProductClips={vi.fn()}
      onUndo={vi.fn()}
      onRedo={vi.fn()}
      onShowShortcuts={vi.fn()}
      onShowReason={vi.fn()}
      {...patch}
    />
  )
}
