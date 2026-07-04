import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefaultAudioAnalysisResult, createEmptyProject } from '@shared/project/create-project'
import type { MediaAsset } from '@shared/types'
import App from '@renderer/App'
import { useEditorStore } from '@renderer/store/editor-store'

describe('App thumbnail generation', () => {
  afterEach(() => {
    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Thumbnail Test'))
    })
  })

  it('generates a thumbnail for a video asset and stores the output path', async () => {
    const api = mockApi()
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Thumbnail Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 1000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    fireEvent.click(screen.getByRole('button', { name: '生成封面' }))

    await waitFor(() => {
      expect(api.extractThumbnail).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'video.mp4' }))
    })
    expect(useEditorStore.getState().project.media[0].workingFiles?.thumbnailPath).toBe('video-cover.jpg')
    expect(screen.getByText('封面：video-cover.jpg')).toBeVisible()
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
    extractThumbnail: vi.fn().mockResolvedValue({ outputPath: 'video-cover.jpg' }),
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

function media(id: string, path: string, durationMs: number): MediaAsset {
  return { id, path, kind: 'video', durationMs }
}
