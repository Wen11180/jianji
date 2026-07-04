import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefaultAudioAnalysisResult, createEmptyProject } from '@shared/project/create-project'
import type { MediaAsset, ProductClip } from '@shared/types'
import App from '@renderer/App'
import { useEditorStore } from '@renderer/store/editor-store'

describe('App export settings', () => {
  afterEach(() => {
    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Export Test'))
    })
  })

  it('passes the selected output aspect ratio size to export', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Vertical Export')
      project.outputSettings.aspectRatio = '9:16'
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        outputSize: { width: 1080, height: 1920 }
      }))
    })
  })

  it('passes batch timeline transitions when a transition preset is selected', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Transition Export')
      project.outputSettings.transitionKind = 'fade'
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
      useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 1000))
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        timelineTransitions: [{ kind: 'fade', durationMs: 500 }]
      }))
    })
  })

  it('omits SRT content from export when subtitle burn-in is disabled', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('No Subtitle Burn In')
      project.outputSettings.subtitlesEnabled = false
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 1000, text: '不要烧录这句字幕' }
      ])
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        srtContent: undefined
      }))
    })
  })

  it('exports every selected aspect ratio with the selected performance preset and records history', async () => {
    const api = mockApi()
    api.chooseExportPath = vi.fn().mockResolvedValue({ canceled: false, path: 'C:/exports/final.mp4' })
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Multi Export')
      project.outputSettings.aspectRatio = '9:16'
      project.outputSettings.aspectRatios = ['9:16', '16:9']
      project.outputSettings.performanceMode = 'speed'
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledTimes(2)
    })
    expect(api.exportVideo).toHaveBeenNthCalledWith(1, expect.objectContaining({
      outputPath: 'C:/exports/final-9x16.mp4',
      outputSize: { width: 1080, height: 1920 },
      encodingPreset: 'veryfast'
    }))
    expect(api.exportVideo).toHaveBeenNthCalledWith(2, expect.objectContaining({
      outputPath: 'C:/exports/final-16x9.mp4',
      outputSize: { width: 1920, height: 1080 },
      encodingPreset: 'veryfast'
    }))
    expect(useEditorStore.getState().project.exportHistory).toHaveLength(2)
  })

  it('exports the current timeline even when completed product clips exist', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Timeline Export Target'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setProject({
        ...useEditorStore.getState().project,
        productClips: [productClip('clip-done', 1000, 2200, 'done')]
      })
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        keepSegments: [{ startMs: 0, endMs: 5000 }],
        timelineSegments: expect.any(Array),
        timelineAudioSegments: expect.any(Array)
      }))
    })
  })

  it('exports the current timeline from Ctrl+E even when completed product clips exist', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Keyboard Timeline Export'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setProject({
        ...useEditorStore.getState().project,
        productClips: [productClip('clip-done', 1000, 2200, 'done')]
      })
    })

    render(<App />)

    fireEvent.keyDown(window, { key: 'e', ctrlKey: true })

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        keepSegments: [{ startMs: 0, endMs: 5000 }],
        timelineSegments: expect.any(Array),
        timelineAudioSegments: expect.any(Array)
      }))
    })
  })

  it('exports the current timeline from the Electron menu even when completed product clips exist', async () => {
    const api = mockApi()
    let menuHandler: ((action: string) => void) | undefined
    api.onMenuAction = vi.fn((handler) => {
      menuHandler = handler
      return vi.fn()
    })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Menu Timeline Export'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setProject({
        ...useEditorStore.getState().project,
        productClips: [productClip('clip-done', 1000, 2200, 'done')]
      })
    })

    render(<App />)
    await waitFor(() => expect(api.onMenuAction).toHaveBeenCalled())

    act(() => {
      menuHandler?.('video:export')
    })

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        keepSegments: [{ startMs: 0, endMs: 5000 }],
        timelineSegments: expect.any(Array),
        timelineAudioSegments: expect.any(Array)
      }))
    })
  })

  it('stops before the save dialog when export preflight has errors', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Invalid Export')
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 0))
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(useEditorStore.getState().status).toBe('当前视频缺少有效时长')
    })
    expect(api.chooseExportPath).not.toHaveBeenCalled()
    expect(api.exportVideo).not.toHaveBeenCalled()
  })

  it('auto-fixes fixable finished review blockers before export preflight', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Auto Fixed Finished Review')
      project.outputSettings.subtitlesEnabled = true
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 70,
          grade: 'B',
          issues: []
        }
      }
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    chooseTimelineExport()

    await waitFor(() => {
      expect(api.chooseExportPath).toHaveBeenCalledWith('Auto Fixed Finished Review.mp4')
    })
    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        srtContent: undefined
      }))
    })
    expect(useEditorStore.getState().project.smartEdit.titleSuggestions).toEqual(['Auto Fixed Finished Review'])
    expect(useEditorStore.getState().project.smartEdit.selectedCoverFrameMs).toBe(1000)
    expect(useEditorStore.getState().project.outputSettings.subtitlesEnabled).toBe(false)
  })

  it('keeps finished review warnings visible after exporting', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      const project = createEmptyProject('Review Warning Export')
      project.outputSettings.subtitlesEnabled = false
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 82,
          grade: 'B',
          issues: []
        },
        titleSuggestions: ['测试标题'],
        selectedCoverFrameMs: 1000
      }
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('tab', { name: /^输出/ }))
    chooseTimelineExport()

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalled()
    })
    expect(useEditorStore.getState().status).toBe('导出完成，仍有终审提醒：B-roll 覆盖不足')
    expect(screen.getByRole('tab', { name: /^AI/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('renders product clips under the source directory for Windows media paths', async () => {
    const api = mockApi()
    api.renderClip = vi.fn().mockResolvedValue({ success: true, outputPath: 'C:\\media\\outputs\\clip.mp4' })
    api.verifyClip = vi.fn().mockResolvedValue({ success: true, duration: 2, fileSize: 1024 })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Windows Render Path'))
      useEditorStore.getState().addMedia(media('video-1', 'C:\\media\\source.mp4', 'video', 5000))
      useEditorStore.getState().addProductClip({
        id: 'rec-1',
        templateId: 'talking-head',
        startMs: 1000,
        endMs: 3000,
        title: '片段',
        reason: '高光'
      })
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '展开成品片段' }))
    fireEvent.click(screen.getByRole('button', { name: '渲染 clip_01' }))

    await waitFor(() => {
      expect(api.renderClip).toHaveBeenCalledWith(expect.objectContaining({
        inputPath: 'C:\\media\\source.mp4',
        outputDir: 'C:\\media\\outputs'
      }))
    })
  })

  it('exports only completed product clips without timeline segment payloads', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Product Clip Export'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 8000))
      useEditorStore.getState().setProject({
        ...useEditorStore.getState().project,
        productClips: [
          productClip('clip-done-1', 1000, 2200, 'done'),
          productClip('clip-pending', 2200, 3000, 'pending'),
          productClip('clip-done-2', 4000, 5500, 'done')
        ]
      })
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '导出' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '导出已完成片段（2）' }))

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
        keepSegments: [
          { startMs: 1000, endMs: 2200 },
          { startMs: 4000, endMs: 5500 }
        ],
        timelineSegments: undefined,
        timelineAudioSegments: undefined
      }))
    })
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
    chooseExportPath: vi.fn().mockResolvedValue({ canceled: false, path: 'output.mp4' }),
    exportVideo: vi.fn().mockResolvedValue({ outputPath: 'output.mp4' }),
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

function media(id: string, path: string, kind: MediaAsset['kind'], durationMs: number): MediaAsset {
  return { id, path, kind, durationMs }
}

function productClip(id: string, startMs: number, endMs: number, status: ProductClip['status']): ProductClip {
  return {
    id,
    name: id,
    title: id,
    reason: '测试片段',
    templateId: 'talking-head',
    sourceRecommendationId: id,
    startMs,
    endMs,
    status
  }
}

function chooseTimelineExport(): void {
  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  fireEvent.click(screen.getByRole('menuitem', { name: '导出当前时间线' }))
}
