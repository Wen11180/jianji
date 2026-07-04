import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { InspectorDock } from '@renderer/components/InspectorDock'

describe('InspectorDock', () => {
  it('selects the active AI tab and keeps inactive subtitle content mounted but hidden', () => {
    render(<TestDock activeTab="ai" />)

    expect(screen.getByRole('tablist', { name: '检查器' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'AI' })).toBeVisible()

    const subtitleInput = screen.getByLabelText('字幕文本')

    expect(subtitleInput).toBeInTheDocument()
    expect(subtitleInput).not.toBeVisible()

    const subtitlePanel = panelForTab('字幕')

    expect(subtitlePanel).toHaveAttribute('role', 'tabpanel')
    expect(subtitlePanel).toHaveAttribute('aria-label', '字幕')
    expect(subtitlePanel).toHaveAttribute('aria-hidden', 'true')
    expect(subtitlePanel).toHaveAttribute('hidden')
    expect(subtitlePanel).toHaveAttribute('inert')
  })

  it('uses roving tab focus and routes arrow, Home, and End keys', () => {
    const onTabChange = vi.fn()

    render(<TestDock activeTab="ai" onTabChange={onTabChange} />)

    const ai = screen.getByRole('tab', { name: 'AI' })
    const subtitles = screen.getByRole('tab', { name: '字幕' })
    const output = screen.getByRole('tab', { name: '输出' })

    expect(ai).toHaveAttribute('tabindex', '0')
    expect(subtitles).toHaveAttribute('tabindex', '-1')
    expect(output).toHaveAttribute('tabindex', '-1')

    fireEvent.keyDown(ai, { key: 'ArrowRight' })

    expect(onTabChange).toHaveBeenLastCalledWith('subtitles')
    expect(subtitles).toHaveFocus()

    fireEvent.keyDown(subtitles, { key: 'End' })

    expect(onTabChange).toHaveBeenLastCalledWith('output')
    expect(output).toHaveFocus()

    fireEvent.keyDown(output, { key: 'Home' })

    expect(onTabChange).toHaveBeenLastCalledWith('ai')
    expect(ai).toHaveFocus()
  })

  it('keeps only the active tab in the document tab order', () => {
    render(<TestDock activeTab="ai" />)

    expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: '字幕' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tab', { name: '音频' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tab', { name: '输出' })).toHaveAttribute('tabindex', '-1')
  })

  it('routes subtitle tab clicks through the controlled change callback', () => {
    const onTabChange = vi.fn()

    render(<TestDock activeTab="ai" onTabChange={onTabChange} />)

    fireEvent.click(screen.getByRole('tab', { name: '字幕' }))

    expect(onTabChange).toHaveBeenCalledWith('subtitles')
  })

  it('adds truthy badge counts to tab names and marks output selected', () => {
    render(<TestDock activeTab="output" badges={{ ai: 3, subtitles: 2, audio: 0, output: 1 }} />)

    const aiTab = screen.getByRole('tab', { name: 'AI 3' })
    const subtitleTab = screen.getByRole('tab', { name: '字幕 2' })
    const audioTab = screen.getByRole('tab', { name: '音频' })
    const outputTab = screen.getByRole('tab', { name: '输出 1' })

    expect(aiTab).toHaveAttribute('aria-selected', 'false')
    expect(within(aiTab).getByText('3')).toBeVisible()
    expect(subtitleTab).toHaveAttribute('aria-selected', 'false')
    expect(within(subtitleTab).getByText('2')).toBeVisible()
    expect(audioTab).toHaveAttribute('aria-selected', 'false')
    expect(within(audioTab).queryByText('0')).not.toBeInTheDocument()
    expect(outputTab).toHaveAttribute('aria-selected', 'true')
    expect(within(outputTab).getByText('1')).toBeVisible()
    expect(panelForTab('输出 1')).toHaveAttribute('aria-label', '输出')
    expect(panelForTab('输出 1')).toBeVisible()
  })
})

function TestDock(props: {
  activeTab: 'ai' | 'subtitles' | 'audio' | 'output'
  onTabChange?: (tab: 'ai' | 'subtitles' | 'audio' | 'output') => void
  badges?: Partial<Record<'ai' | 'subtitles' | 'audio' | 'output', number>>
}): JSX.Element {
  return (
    <InspectorDock
      activeTab={props.activeTab}
      onTabChange={props.onTabChange ?? vi.fn()}
      badges={props.badges}
      ai={<div>AI 面板</div>}
      subtitles={<input aria-label="字幕文本" defaultValue="保持挂载" />}
      audio={<div>音频面板</div>}
      output={<div>输出面板</div>}
    />
  )
}

function panelForTab(tabName: string): HTMLElement {
  const panelId = screen.getByRole('tab', { name: tabName }).getAttribute('aria-controls')
  const panel = panelId ? document.getElementById(panelId) : null

  expect(panel).not.toBeNull()

  return panel as HTMLElement
}
