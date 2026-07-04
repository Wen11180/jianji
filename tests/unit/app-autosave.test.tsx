import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultAudioAnalysisResult, createEmptyProject } from '@shared/project/create-project'
import App from '@renderer/App'
import { useEditorStore } from '@renderer/store/editor-store'

describe('App auto save', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Autosave Test'))
    })
  })

  it('saves an existing project after the debounce window', async () => {
    const api = mockApi()
    api.saveProject = vi.fn().mockResolvedValue({ canceled: false, path: 'C:/projects/demo.avp' })
    window.videoEditor = api

    const project = createEmptyProject('Existing Project')
    act(() => {
      useEditorStore.getState().setProject(project, 'C:/projects/demo.avp')
    })

    render(<App />)

    act(() => {
      vi.advanceTimersByTime(1199)
    })
    expect(api.saveProject).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(1)
      await Promise.resolve()
    })

    expect(api.saveProject).toHaveBeenCalledWith({ project, path: 'C:/projects/demo.avp' })
    expect(screen.getByText(/自动保存：已保存/)).toBeVisible()
  })

  it('does not auto-save before the project has a file path', () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Unsaved Project'))
    })

    render(<App />)

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(api.saveProject).not.toHaveBeenCalled()
    expect(screen.getByText(/自动保存：等待首次保存/)).toBeVisible()
  })

  it('does not auto-save when switching knowledge preview tabs without project changes', async () => {
    const api = mockApi()
    api.saveProject = vi.fn().mockResolvedValue({ canceled: false, path: 'C:/projects/knowledge-preview.avp' })
    window.videoEditor = api

    const project = createEmptyProject('Knowledge Preview Tabs')
    act(() => {
      useEditorStore.getState().setProject(project, 'C:/projects/knowledge-preview.avp')
    })

    render(<App />)

    await act(async () => {
      vi.advanceTimersByTime(1200)
      await Promise.resolve()
    })
    vi.clearAllTimers()
    vi.mocked(api.saveProject).mockClear()

    fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))
    fireEvent.click(screen.getByRole('button', { name: '完整版 0 秒' }))

    act(() => {
      vi.advanceTimersByTime(1500)
    })

    expect(api.saveProject).not.toHaveBeenCalled()
  })

  it('shows a failed auto-save status when saving rejects', async () => {
    const api = mockApi()
    api.saveProject = vi.fn().mockRejectedValue(new Error('disk full'))
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Failing Project'), 'C:/projects/failing.avp')
    })

    render(<App />)

    await act(async () => {
      vi.advanceTimersByTime(1200)
      await Promise.resolve()
    })

    expect(api.saveProject).toHaveBeenCalled()
    expect(screen.getByText(/自动保存：失败/)).toBeVisible()
  })
})

function mockApi(): Window['videoEditor'] {
  return {
    getAppInfo: vi.fn(),
    openMedia: vi.fn(),
    probeMedia: vi.fn(),
    normalizeMedia: vi.fn(),
    detectSilence: vi.fn().mockResolvedValue([]),
    analyzeAudio: vi.fn().mockResolvedValue(createDefaultAudioAnalysisResult()),
    detectSceneBoundaries: vi.fn().mockResolvedValue([]),
    extractThumbnail: vi.fn(),
    saveProject: vi.fn(),
    loadProject: vi.fn(),
    chooseExportPath: vi.fn(),
    exportVideo: vi.fn(),
    renderClip: vi.fn(),
    verifyClip: vi.fn(),
    downloadClip: vi.fn(),
    cancelTask: vi.fn(),
    getWhisperStatus: vi.fn(),
    transcribe: vi.fn(),
    importSrt: vi.fn(),
    exportSrt: vi.fn(),
    onMenuAction: vi.fn(() => vi.fn())
  }
}
