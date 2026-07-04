import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { builtInAnalysisModules } from '@shared/analysis-plugins'
import { createDefaultAudioAnalysisResult, createEmptyProject } from '@shared/project/create-project'
import type { MediaAsset, ProjectFile } from '@shared/types'
import App, { buildAutoMulticamCameras } from '@renderer/App'
import { useEditorStore } from '@renderer/store/editor-store'

let mediaCurrentTime = 0
let mediaPlaybackRate = 1
const originalCurrentTime = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')
const originalPlaybackRate = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate')

describe('App layout', () => {
  afterEach(() => {
    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Layout Test'))
    })
    vi.restoreAllMocks()
    restoreMediaElementProperty('currentTime', originalCurrentTime)
    restoreMediaElementProperty('playbackRate', originalPlaybackRate)
  })

  it('shows both silence cut suggestions and AI recommendation panels', () => {
    window.videoEditor = mockApi()

    render(<App />)

    expect(screen.getByRole('heading', { name: '应用到时间线' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '剪辑建议' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '加入成品片段' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '成品片段推荐' })).toBeVisible()
  })

  it('shows real inspector tab badges from recommendations, subtitles, and active output tasks', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Inspector Badge Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 1000, text: '字幕一' },
        { id: 'cue-2', startMs: 1200, endMs: 2200, text: '字幕二' }
      ])
      useEditorStore.getState().setSuggestionsFromSilence(5000, [{ startMs: 1000, endMs: 1600 }])
      useEditorStore.getState().generateRecommendations(5000)
      useEditorStore.getState().startTask({ label: '导出', status: 'running', steps: [{ id: 'main', label: '导出' }] })
    })

    render(<App />)

    expect(screen.getByRole('tab', { name: /AI [1-9]/ })).toBeVisible()
    expect(screen.getByRole('tab', { name: '字幕 2' })).toBeVisible()
    expect(screen.getByRole('tab', { name: '输出 1' })).toBeVisible()
  })

  it('renders the review command shell with AI inspector selected by default', () => {
    window.videoEditor = mockApi()

    render(<App />)

    expect(screen.getByRole('main', { name: '审片指挥台工作区' })).toBeVisible()
    expect(screen.getByRole('tab', { name: /^AI/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: '素材' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: '项目' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('heading', { name: '时间轴' })).toBeVisible()
  })

  it('opens knowledge creator mode and can return to the standard editor', () => {
    window.videoEditor = mockApi()

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))

    expect(screen.getByRole('heading', { name: '知识博主精剪' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: '进入传统编辑器' }))

    expect(screen.queryByRole('heading', { name: '知识博主精剪' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '智能成片' })).toBeVisible()
  })

  it('returns to the standard editor when the project changes', async () => {
    window.videoEditor = mockApi()

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))
    expect(screen.getByRole('heading', { name: '知识博主精剪' })).toBeVisible()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Different Project'))
    })

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '知识博主精剪' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: '智能成片' })).toBeVisible()
  })

  it('switching inspector tabs preserves the selected clip and playhead', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Inspector State Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(1800)
    })
    const selectedClipId = useEditorStore.getState().selectedClipId

    render(<App />)

    fireEvent.click(screen.getByRole('tab', { name: /^字幕/ }))
    fireEvent.click(screen.getByRole('tab', { name: /^音频/ }))
    fireEvent.click(screen.getByRole('tab', { name: /^输出/ }))
    fireEvent.click(screen.getByRole('tab', { name: /^AI/ }))

    expect(useEditorStore.getState().selectedClipId).toBe(selectedClipId)
    expect(useEditorStore.getState().currentTimeMs).toBe(1800)
  })

  it('keeps inactive inspector panel content hidden until its tab is selected', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Hidden Panel Test'))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 1000, text: '默认隐藏的字幕' }
      ])
    })

    render(<App />)

    const subtitlePanel = panelForInspectorTab('字幕')
    expect(within(subtitlePanel).getByText('已识别 1 条字幕')).not.toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: /^字幕/ }))

    expect(within(subtitlePanel).getByText('已识别 1 条字幕')).toBeVisible()
  })

  it('opens the subtitle inspector from a finished-review subtitle fix action', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('Finished Review Fix Test')
      project.outputSettings.subtitlesEnabled = true
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 72,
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

    fireEvent.click(screen.getByRole('button', { name: '处理字幕：已开启字幕但没有可导出的字幕' }))

    expect(screen.getByRole('tab', { name: /^字幕/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('seeks to the first fast subtitle from a finished-review subtitle fix action', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('Fast Subtitle Locate Test')
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 80,
          grade: 'B',
          issues: []
        },
        titleSuggestions: ['测试标题'],
        selectedCoverFrameMs: 1000
      }
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-normal', startMs: 0, endMs: 2000, text: '正常字幕' },
        { id: 'cue-fast', startMs: 2200, endMs: 3200, text: '这是一条非常非常长的字幕观众完全来不及看完' }
      ])
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '处理字幕：字幕阅读速度过快' }))

    expect(screen.getByRole('tab', { name: /^字幕/ })).toHaveAttribute('aria-selected', 'true')
    expect(useEditorStore.getState().currentTimeMs).toBe(2200)
  })

  it('seeks to the first clipped audio peak from a finished-review audio fix action', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('Clipped Audio Locate Test')
      project.outputSettings.subtitlesEnabled = false
      project.audioAnalysis = {
        ...createDefaultAudioAnalysisResult(),
        waveformPeaks: [
          { timeMs: 900, min: -0.4, max: 0.5, rms: 0.2 },
          { timeMs: 3300, min: -1, max: 0.6, rms: 0.85 }
        ]
      }
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 80,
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

    fireEvent.click(screen.getByRole('button', { name: '处理音频：检测到疑似爆音峰值' }))

    expect(screen.getByRole('tab', { name: /^音频/ })).toHaveAttribute('aria-selected', 'true')
    expect(useEditorStore.getState().currentTimeMs).toBe(3300)
  })

  it('auto-fixes missing review packaging with a title and cover candidate', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('终审自动修复')
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 68,
          grade: 'C',
          issues: []
        },
        titleSuggestions: [],
        selectedCoverFrameMs: undefined
      }
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'demo-video.mp4', 'video', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '处理包装：缺少标题建议' }))
    fireEvent.click(screen.getByRole('button', { name: '处理包装：缺少封面候选' }))

    const smartEdit = useEditorStore.getState().project.smartEdit
    expect(smartEdit.titleSuggestions).toEqual(['终审自动修复'])
    expect(smartEdit.selectedCoverFrameMs).toBe(1000)
    expect(screen.queryByRole('button', { name: '处理包装：缺少标题建议' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '处理包装：缺少封面候选' })).not.toBeInTheDocument()
  })

  it('auto-fixes empty subtitle export by disabling subtitle burn-in', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('Empty Subtitle Fix Test')
      project.outputSettings.subtitlesEnabled = true
      project.smartEdit = {
        ...project.smartEdit,
        qualityScore: {
          score: 72,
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

    fireEvent.click(screen.getByRole('button', { name: '处理字幕：已开启字幕但没有可导出的字幕' }))

    expect(useEditorStore.getState().project.outputSettings.subtitlesEnabled).toBe(false)
    expect(screen.queryByRole('button', { name: '处理字幕：已开启字幕但没有可导出的字幕' })).not.toBeInTheDocument()
  })

  it('opens the assets drawer without changing active media, playhead, or selected clip', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Drawer State Test'))
      useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 5000))
      useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 6000))
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(2400)
    })
    const before = {
      activeMediaId: useEditorStore.getState().activeMediaId,
      selectedClipId: useEditorStore.getState().selectedClipId,
      currentTimeMs: useEditorStore.getState().currentTimeMs
    }

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '素材' }))

    const drawer = screen.getByRole('complementary', { name: '工作区抽屉' })
    expect(within(drawer).getByRole('heading', { name: '素材' })).toBeVisible()
    expect(within(drawer).getByText('a.mp4')).toBeVisible()
    expect(within(drawer).queryByRole('heading', { name: '剪辑模板' })).not.toBeInTheDocument()
    expect(useEditorStore.getState().activeMediaId).toBe(before.activeMediaId)
    expect(useEditorStore.getState().selectedClipId).toBe(before.selectedClipId)
    expect(useEditorStore.getState().currentTimeMs).toBe(before.currentTimeMs)
  })

  it('maps speakers and imported video assets to automatic multicam cameras', () => {
    const project = createEmptyProject('Multicam Mapping Test')
    project.speakers = [
      { id: 'speaker-1', name: '主持人', cueCount: 2 },
      { id: 'speaker-2', name: '嘉宾', cueCount: 1 }
    ]
    project.media = [
      media('cam-host', 'host.mp4', 'video', 10_000),
      media('cam-guest', 'guest.mp4', 'video', 10_000),
      media('cam-wide', 'wide.mp4', 'video', 10_000),
      media('mic', 'mic.wav', 'audio', 10_000)
    ]

    expect(buildAutoMulticamCameras(project)).toEqual([
      { id: 'cam-host', kind: 'speaker', speakerId: 'speaker-1' },
      { id: 'cam-guest', kind: 'speaker', speakerId: 'speaker-2' },
      { id: 'cam-wide', kind: 'wide' }
    ])
  })

  it('prefers saved multicam mappings over imported video order', () => {
    const project = createEmptyProject('Mapped Multicam Test')
    project.speakers = [{ id: 'speaker-1', name: '主持人', cueCount: 1 }]
    project.media = [
      media('wrong-order', 'wrong.mp4', 'video', 10_000),
      media('cam-host', 'host.mp4', 'video', 10_000),
      media('cam-wide', 'wide.mp4', 'video', 10_000)
    ]
    project.multicam = {
      speakerCameraMediaIds: { 'speaker-1': 'cam-host' },
      wideCameraMediaId: 'cam-wide'
    }

    expect(buildAutoMulticamCameras(project)).toEqual([
      { id: 'cam-host', kind: 'speaker', speakerId: 'speaker-1' },
      { id: 'cam-wide', kind: 'wide' }
    ])
  })

  it('falls back to import order for speakers without saved multicam mappings', () => {
    const project = createEmptyProject('Partial Multicam Mapping Test')
    project.speakers = [
      { id: 'speaker-1', name: '主持人', cueCount: 2 },
      { id: 'speaker-2', name: '嘉宾', cueCount: 1 }
    ]
    project.media = [
      media('wrong-order', 'wrong.mp4', 'video', 10_000),
      media('cam-host', 'host.mp4', 'video', 10_000),
      media('cam-guest', 'guest.mp4', 'video', 10_000),
      media('cam-wide', 'wide.mp4', 'video', 10_000)
    ]
    project.multicam = {
      speakerCameraMediaIds: { 'speaker-1': 'cam-host' },
      wideCameraMediaId: 'cam-wide'
    }

    expect(buildAutoMulticamCameras(project)).toEqual([
      { id: 'cam-host', kind: 'speaker', speakerId: 'speaker-1' },
      { id: 'cam-guest', kind: 'speaker', speakerId: 'speaker-2' },
      { id: 'cam-wide', kind: 'wide' }
    ])
  })

  it('shows layered timeline tracks in the main workspace', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Layered Timeline Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().addMedia(media('audio-1', 'music.wav', 'audio', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 500, endMs: 2500, text: '字幕层内容' }
      ])
    })

    render(<App />)

    const timeline = screen.getByRole('heading', { name: '时间轴' }).closest('section')
    expect(timeline).not.toBeNull()
    expect(within(timeline as HTMLElement).getByText('视频轨')).toBeVisible()
    expect(within(timeline as HTMLElement).getByText('音频轨')).toBeVisible()
    expect(within(timeline as HTMLElement).getByText('字幕轨')).toBeVisible()
    expect(within(timeline as HTMLElement).getByText('特效轨')).toBeVisible()
    expect(within(timeline as HTMLElement).getByText('字幕层内容')).toBeVisible()
  })

  it('runs silence detection when analyzing a video without subtitles', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([{ startMs: 1000, endMs: 2500 }])
    api.detectSceneBoundaries = vi.fn().mockResolvedValue([{ timeMs: 4000 }])
    api.analyzeAudio = vi.fn().mockResolvedValue({
      ...createDefaultAudioAnalysisResult(),
      bpm: 128,
      beatMarkersMs: [0, 469]
    })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Analysis Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    await waitFor(() => {
      expect(api.detectSilence).toHaveBeenCalledWith(expect.objectContaining({
        inputPath: 'video.mp4',
        settings: expect.objectContaining({ silenceThresholdDb: expect.any(Number) })
      }))
    })
    expect(api.detectSceneBoundaries).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'video.mp4' }))
    expect(api.analyzeAudio).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'video.mp4' }))
    expect(useEditorStore.getState().project.audioAnalysis).toMatchObject({
      bpm: 128,
      beatMarkersMs: [0, 469],
      lowEnergyRanges: [{ startMs: 1000, endMs: 2500 }]
    })

    expect(await screen.findByText(/已生成 1 条静音剪辑建议，拆分为 3 个镜头段/)).toBeVisible()
  })

  it('runs audio analysis for imported audio assets', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([{ startMs: 500, endMs: 1200 }])
    api.analyzeAudio = vi.fn().mockResolvedValue({
      ...createDefaultAudioAnalysisResult(),
      bpm: 92,
      beatMarkersMs: [0, 652],
      waveformPeaks: [{ timeMs: 0, min: -0.2, max: 0.4, rms: 0.2 }]
    })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Audio Analysis Test'))
      useEditorStore.getState().addMedia(media('audio-1', 'voice.wav', 'audio', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    await waitFor(() => {
      expect(api.analyzeAudio).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'voice.wav' }))
    })
    expect(api.detectSilence).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'voice.wav' }))
    expect(api.detectSceneBoundaries).not.toHaveBeenCalled()
    expect(useEditorStore.getState().project.audioAnalysis).toMatchObject({
      bpm: 92,
      beatMarkersMs: [0, 652],
      lowEnergyRanges: [{ startMs: 500, endMs: 1200 }]
    })
  })

  it('surfaces audio analysis failures instead of saving an empty result', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([])
    api.detectSceneBoundaries = vi.fn().mockResolvedValue([])
    api.analyzeAudio = vi.fn().mockRejectedValue(new Error('音频分析失败'))
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Audio Failure Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    await waitFor(() => {
      expect(useEditorStore.getState().status).toBe('音频分析失败')
    })
    expect(useEditorStore.getState().project.audioAnalysis.bpm).toBe(0)
    expect(useEditorStore.getState().tasks[0].status).toBe('failed')
  })

  it('honors disabled analysis modules from the plugin registry', async () => {
    const sceneModule = builtInAnalysisModules.find((module) => module.id === 'scene-boundaries')
    if (!sceneModule) {
      throw new Error('Missing scene-boundaries analysis module')
    }

    const previousEnabledByDefault = sceneModule.enabledByDefault
    sceneModule.enabledByDefault = false
    const api = mockApi()
    window.videoEditor = api

    try {
      act(() => {
        useEditorStore.getState().setProject(createEmptyProject('Plugin Analysis Test'))
        useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      })

      render(<App />)
      fireEvent.click(screen.getByRole('button', { name: '分析' }))

      await waitFor(() => expect(api.detectSilence).toHaveBeenCalled())
      expect(api.detectSceneBoundaries).not.toHaveBeenCalled()
    } finally {
      sceneModule.enabledByDefault = previousEnabledByDefault
    }
  })

  it('analyzes the video selected from the media panel', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([])
    api.detectSceneBoundaries = vi.fn().mockResolvedValue([])
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Selected Analysis Test'))
      useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
      useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 2000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    fireEvent.click(screen.getByRole('button', { name: '选择素材 a.mp4' }))
    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    await waitFor(() => {
      expect(api.detectSilence).toHaveBeenCalledWith(expect.objectContaining({
        inputPath: 'a.mp4',
        settings: expect.objectContaining({ silenceThresholdDb: expect.any(Number) })
      }))
    })
    expect(api.detectSceneBoundaries).toHaveBeenCalledWith(expect.objectContaining({ inputPath: 'a.mp4' }))
  })

  it('generates smart edit results when analysis has usable subtitles', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([])
    api.detectSceneBoundaries = vi.fn().mockResolvedValue([])
    api.analyzeAudio = vi.fn().mockResolvedValue({
      ...createDefaultAudioAnalysisResult(),
      events: [
        { kind: 'applause', startMs: 1000, endMs: 2400, confidence: 0.9 }
      ],
      chorusOrClimaxRanges: [
        { kind: 'climax', startMs: 800, endMs: 5200, score: 88 }
      ],
      waveformPeaks: [
        { timeMs: 2000, min: -0.3, max: 0.99, rms: 0.48 }
      ]
    })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Smart Edit Analysis Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 20_000))
      useEditorStore.getState().addMedia(media('image-1', 'product-detail.jpg', 'image', 0))
      useEditorStore.getState().addMedia(media('image-2', 'family-holiday.jpg', 'image', 0))
      useEditorStore.getState().setSmartEditMode('product-demo')
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 6000, text: '这个产品最惊喜的地方来了' },
        { id: 'cue-2', startMs: 6000, endMs: 9000, text: '一秒展开就能直接使用' },
        { id: 'cue-3', startMs: 10_000, endMs: 16_000, text: '最后收纳效果非常明显' }
      ])
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    expect(await screen.findByText(/已生成 2 条剪辑建议和智能成片方案/)).toBeVisible()
    expect(useEditorStore.getState().project.smartEdit.titleSuggestions.length).toBeGreaterThan(0)
    expect(useEditorStore.getState().project.smartEdit.roughCutPlans.length).toBeGreaterThan(0)
    const broll = screen.getByRole('region', { name: 'B-roll 匹配' })
    expect(within(broll).queryByText('暂无 B-roll 匹配')).not.toBeInTheDocument()
    expect(within(broll).getAllByText(/-> image-1/).length).toBeGreaterThan(0)
    expect(within(broll).queryByText(/-> image-2/)).not.toBeInTheDocument()
    expect(within(broll).getAllByText('文件名标签匹配').length).toBeGreaterThan(0)
    expect(within(broll).queryByText('视觉标签匹配')).not.toBeInTheDocument()
    const highlights = screen.getByRole('region', { name: '高光评分' })
    expect(within(highlights).getByText('重叠高潮音频段')).toBeVisible()
    expect(within(highlights).getByText('包含 applause 音频事件')).toBeVisible()
    expect(within(highlights).getByText('检测到疑似爆音峰值，发布前需要复听')).toBeVisible()
  })

  it('seeks to the first recommendation without B-roll from a finished-review B-roll fix action', () => {
    window.videoEditor = mockApi()

    act(() => {
      const project = createEmptyProject('B-roll Locate Test')
      project.outputSettings.subtitlesEnabled = false
      project.smartEdit = {
        ...project.smartEdit,
        mode: 'vlog',
        qualityScore: {
          score: 82,
          grade: 'B',
          issues: []
        },
        titleSuggestions: ['测试标题'],
        selectedCoverFrameMs: 1000
      }
      useEditorStore.getState().setProject(project)
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 20_000))
      useEditorStore.getState().addMedia(media('image-1', '生活素材.jpg', 'image', 0))
      useEditorStore.setState({
        recommendations: [
          {
            id: 'rec-covered',
            title: '生活记录片段',
            reason: '匹配 B-roll',
            templateId: 'vlog',
            startMs: 1000,
            endMs: 3000
          },
          {
            id: 'rec-missing',
            title: '完全无关的口播段落',
            reason: '需要补画面',
            templateId: 'vlog',
            startMs: 7200,
            endMs: 9000
          },
          {
            id: 'rec-missing-later',
            title: '另一个无关片段',
            reason: '也需要补画面',
            templateId: 'vlog',
            startMs: 11_000,
            endMs: 13_000
          }
        ]
      })
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '处理B-roll：B-roll 覆盖不足' }))

    expect(screen.getByRole('tab', { name: /^AI/ })).toHaveAttribute('aria-selected', 'true')
    expect(useEditorStore.getState().currentTimeMs).toBe(7200)
  })

  it('does not match unrelated B-roll filenames from smart edit mode keywords alone', async () => {
    const api = mockApi()
    api.detectSilence = vi.fn().mockResolvedValue([])
    api.detectSceneBoundaries = vi.fn().mockResolvedValue([])
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Smart Edit Broll Filter Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 20_000))
      useEditorStore.getState().addMedia(media('image-2', 'family-holiday.jpg', 'image', 0))
      useEditorStore.getState().setSmartEditMode('product-demo')
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 6000, text: '这个产品最惊喜的地方来了' },
        { id: 'cue-2', startMs: 6000, endMs: 9000, text: '一秒展开就能直接使用' },
        { id: 'cue-3', startMs: 10_000, endMs: 16_000, text: '最后收纳效果非常明显' }
      ])
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '分析' }))

    expect(await screen.findByText(/已生成 2 条剪辑建议和智能成片方案/)).toBeVisible()
    const broll = screen.getByRole('region', { name: 'B-roll 匹配' })
    expect(within(broll).queryByText(/-> image-2/)).not.toBeInTheDocument()
    expect(within(broll).getByText('暂无 B-roll 匹配')).toBeVisible()
  })

  it('does not delete a selected clip when Delete is pressed inside subtitle editing fields', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Focused Delete Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 1000, text: '字幕内容' }
      ])
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
    })

    render(<App />)

    fireEvent.click(screen.getByRole('tab', { name: /^字幕/ }))
    fireEvent.click(screen.getByRole('button', { name: '编辑' }))
    fireEvent.keyDown(screen.getByDisplayValue('字幕内容'), { key: 'Delete' })

    expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(1)
    expect(useEditorStore.getState().selectedClipId).toBeDefined()
  })

  it('splits the selected clip from the timeline button', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Split Button Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(2000)
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '在播放头处分割片段' }))

    expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(2)
  })

  it('splits the selected clip with Ctrl+B', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Split Shortcut Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(2000)
    })

    render(<App />)
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true })

    expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(2)
  })

  it('does not split with Ctrl+B inside subtitle editing fields', () => {
    window.videoEditor = mockApi()

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Focused Split Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
      useEditorStore.getState().setSubtitleCues([
        { id: 'cue-1', startMs: 0, endMs: 1000, text: '字幕内容' }
      ])
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(2000)
    })

    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: /^字幕/ }))
    fireEvent.click(screen.getByRole('button', { name: '编辑' }))
    fireEvent.keyDown(screen.getByDisplayValue('字幕内容'), { key: 'b', ctrlKey: true })

    expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(1)
  })

  it('sends guarded playback shortcuts to the program monitor', async () => {
    window.videoEditor = mockApi()
    const { playSpy, pauseSpy } = mockMediaPlayback()
    const project = twoClipPlaybackProject()
    project.subtitles = [{
      id: 'subtitle-track',
      name: '字幕轨',
      language: 'zh-CN',
      style: {
        fontFamily: 'Microsoft YaHei',
        fontSize: 32,
        color: '#ffffff',
        position: 'bottom'
      },
      cues: [{ id: 'cue-1', startMs: 0, endMs: 1000, text: '字幕内容' }]
    }]

    act(() => {
      useEditorStore.getState().setProject(project)
    })

    render(<App />)
    fireEvent.loadedMetadata(screen.getByTestId('program-monitor-video'))

    fireEvent.keyDown(window, { key: ' ' })
    await waitFor(() => expect(playSpy).toHaveBeenCalledTimes(1))
    expect(mediaPlaybackRate).toBe(1)

    fireEvent.keyDown(window, { key: 'l' })
    await waitFor(() => expect(mediaPlaybackRate).toBe(2))

    fireEvent.keyDown(window, { key: 'k' })
    expect(pauseSpy).toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await waitFor(() => {
      expect(useEditorStore.getState().currentTimeMs).toBeCloseTo(1000 / 30)
    })

    const playCalls = playSpy.mock.calls.length
    fireEvent.click(screen.getByRole('tab', { name: /^字幕/ }))
    fireEvent.click(screen.getByRole('button', { name: '编辑' }))
    fireEvent.keyDown(screen.getByDisplayValue('字幕内容'), { key: 'l' })
    fireEvent.keyDown(window, { key: 'l', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'l', repeat: true })
    expect(playSpy).toHaveBeenCalledTimes(playCalls)

    fireEvent.click(screen.getByRole('button', { name: '快捷键' }))
    expect(screen.getByText('Ctrl+E 导出时间线')).toBeVisible()
    expect(screen.getByText('Space 播放/暂停')).toBeVisible()
    expect(screen.getByText('J/L 快退/快进')).toBeVisible()
    expect(screen.getByText('←/→ 逐帧')).toBeVisible()
  })

  it('uses timeline seeking to switch the program monitor to the matching source offset', () => {
    window.videoEditor = mockApi()
    mockMediaPlayback()

    act(() => {
      useEditorStore.getState().setProject(twoClipPlaybackProject())
    })

    render(<App />)
    let video = screen.getByTestId('program-monitor-video')
    fireEvent.loadedMetadata(video)
    expect(video).toHaveAttribute('src', expect.stringContaining('camera-a.mp4'))

    const videoLane = screen.getByTestId('timeline-lane-video-track')
    vi.spyOn(videoLane, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 400
    } as DOMRect)

    fireEvent.click(videoLane, { clientX: 350 })

    expect(useEditorStore.getState().currentTimeMs).toBe(2500)
    video = screen.getByTestId('program-monitor-video')
    expect(video).toHaveAttribute('src', expect.stringContaining('camera-b.mp4'))

    fireEvent.loadedMetadata(video)

    expect(mediaCurrentTime).toBeCloseTo(5.5)
  })

  it('normalizes imported video assets before adding them to the project', async () => {
    const api = mockApi()
    const inspected = media('video-1', 'raw.mp4', 'video', 5000)
    const normalized = {
      ...inspected,
      ingestStatus: 'normalized' as const,
      workingFiles: { normalizedPath: 'outputs/normalized/raw-normalized.mp4' }
    }
    api.openMedia = vi.fn().mockResolvedValue({ canceled: false, paths: ['raw.mp4'] })
    api.probeMedia = vi.fn().mockResolvedValue(inspected)
    api.normalizeMedia = vi.fn().mockResolvedValue(normalized)
    window.videoEditor = api

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '导入' }))

    await waitFor(() => {
      expect(api.normalizeMedia).toHaveBeenCalledWith(expect.objectContaining({
        asset: inspected,
        frameRate: 30
      }))
    })
    expect(useEditorStore.getState().project.media[0].workingFiles?.normalizedPath).toBe('outputs/normalized/raw-normalized.mp4')
    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    expect(screen.getAllByText('已预处理')[0]).toBeVisible()
  })

  it('manual save updates the project path without resetting editing state or pending edits', async () => {
    const api = mockApi()
    const save = deferred<{ canceled: boolean; path: string }>()
    api.saveProject = vi.fn(() => save.promise)
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Manual Save Test'))
      useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 5000))
      const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
      useEditorStore.getState().selectClip(clipId)
      useEditorStore.getState().setCurrentTime(1800)
    })
    const selectedClipId = useEditorStore.getState().selectedClipId

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(api.saveProject).toHaveBeenCalled())

    act(() => {
      useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 4000))
      useEditorStore.getState().setCurrentTime(2400)
      save.resolve({ canceled: false, path: 'C:/projects/saved.avp' })
    })

    await waitFor(() => expect(useEditorStore.getState().projectPath).toBe('C:/projects/saved.avp'))
    const state = useEditorStore.getState()
    expect(state.project.media.map((item) => item.id)).toEqual(['video-1', 'video-2'])
    expect(state.selectedClipId).toBe(selectedClipId)
    expect(state.currentTimeMs).toBe(2400)
  })

  it('shows import probe and preprocessing progress in the task center', async () => {
    const api = mockApi()
    const inspected = media('video-1', 'raw.mp4', 'video', 5000)
    api.openMedia = vi.fn().mockResolvedValue({ canceled: false, paths: ['raw.mp4'] })
    api.probeMedia = vi.fn().mockResolvedValue(inspected)
    api.normalizeMedia = vi.fn().mockResolvedValue({
      ...inspected,
      ingestStatus: 'normalized' as const,
      workingFiles: { normalizedPath: 'outputs/normalized/raw-normalized.mp4' }
    })
    window.videoEditor = api

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '导入' }))

    fireEvent.click(screen.getByRole('tab', { name: /^输出/ }))
    expect(await screen.findByRole('heading', { name: '任务中心' })).toBeVisible()
    expect(await screen.findByText('导入素材')).toBeVisible()
    expect(screen.getByText('选择素材')).toBeVisible()
    expect(screen.getByText('探测 raw.mp4')).toBeVisible()
    expect(screen.getByText('预处理 raw.mp4')).toBeVisible()
    expect((await screen.findAllByText('完成'))[0]).toBeVisible()
  })

  it('keeps imported video assets when preprocessing fails', async () => {
    const api = mockApi()
    const inspected = media('video-1', 'raw.mp4', 'video', 5000)
    api.openMedia = vi.fn().mockResolvedValue({ canceled: false, paths: ['raw.mp4'] })
    api.probeMedia = vi.fn().mockResolvedValue(inspected)
    api.normalizeMedia = vi.fn().mockRejectedValue(new Error('ffmpeg failed'))
    window.videoEditor = api

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '导入' }))

    await waitFor(() => {
      expect(useEditorStore.getState().project.media[0]).toMatchObject({
        path: 'raw.mp4',
        ingestStatus: 'failed'
      })
    })
    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    expect(screen.getAllByText('预处理失败')[0]).toBeVisible()
  })

  it('queues repeated menu export tasks until the running export finishes', async () => {
    const api = mockApi()
    const firstExport = deferred<void>()
    let menuHandler: ((action: string) => void) | undefined
    api.onMenuAction = vi.fn((handler) => {
      menuHandler = handler
      return vi.fn()
    })
    api.chooseExportPath = vi.fn().mockResolvedValue({ canceled: false, path: 'out.mp4' })
    api.exportVideo = vi.fn()
      .mockImplementationOnce(() => firstExport.promise)
      .mockResolvedValue(undefined)
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Queued Export Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)
    await waitFor(() => {
      expect(api.onMenuAction).toHaveBeenCalled()
    })

    act(() => {
      menuHandler?.('video:export')
      menuHandler?.('video:export')
    })

    await waitFor(() => {
      expect(api.exportVideo).toHaveBeenCalledTimes(1)
    })
    expect(api.chooseExportPath).toHaveBeenCalledTimes(1)

    await act(async () => {
      firstExport.resolve()
      await firstExport.promise
    })

    await waitFor(() => {
      expect(api.chooseExportPath).toHaveBeenCalledTimes(2)
    })
    expect(api.exportVideo).toHaveBeenCalledTimes(2)
  })

  it('cancels a running export from the task center', async () => {
    const api = mockApi()
    const exportTask = deferred<void>()
    api.chooseExportPath = vi.fn().mockResolvedValue({ canceled: false, path: 'out.mp4' })
    api.exportVideo = vi.fn(() => exportTask.promise)
    api.cancelTask = vi.fn().mockResolvedValue({ canceled: true })
    window.videoEditor = api

    act(() => {
      useEditorStore.getState().setProject(createEmptyProject('Cancel Export Test'))
      useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    })

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '导出' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '导出当前时间线' }))

    fireEvent.click(screen.getByRole('tab', { name: /^输出/ }))
    expect(await screen.findByRole('heading', { name: '任务中心' })).toBeVisible()
    fireEvent.click(await screen.findByRole('button', { name: '取消 正在导出' }))

    await waitFor(() => {
      expect(api.cancelTask).toHaveBeenCalledWith(expect.any(String))
    })

    await act(async () => {
      exportTask.reject(new Error('任务已取消'))
      await expect(exportTask.promise).rejects.toThrow('任务已取消')
    })

    expect((await screen.findAllByText('已取消'))[0]).toBeVisible()
  })

  it('shows migration feedback when opening an older project', async () => {
    const api = mockApi()
    const legacyProject = createEmptyProject('Legacy Project')
    api.loadProject = vi.fn().mockResolvedValue({
      canceled: false,
      path: 'C:/projects/legacy.veproj',
      project: legacyProject,
      missingMedia: [],
      migrationPlan: {
        projectVersion: 1,
        currentVersion: 2,
        riskLevel: 'medium',
        canAutoImport: true,
        resources: [],
        reasons: ['项目版本 1 低于当前版本 2，需要兼容迁移'],
        actions: []
      }
    })
    window.videoEditor = api

    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '打开' }))

    await waitFor(() => {
      expect(useEditorStore.getState().project.name).toBe('Legacy Project')
    })
    expect(useEditorStore.getState().status).toBe('旧版本项目已兼容导入，建议另存备份并检查时间线')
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
    getWhisperStatus: vi.fn(),
    transcribe: vi.fn(),
    cancelTask: vi.fn(),
    importSrt: vi.fn(),
    exportSrt: vi.fn(),
    onMenuAction: vi.fn(() => vi.fn())
  }
}

function media(id: string, path: string, kind: MediaAsset['kind'], durationMs: number): MediaAsset {
  return { id, path, kind, durationMs }
}

function panelForInspectorTab(tabName: string): HTMLElement {
  const panelId = screen.getByRole('tab', { name: new RegExp(`^${tabName}`) }).getAttribute('aria-controls')
  const panel = panelId ? document.getElementById(panelId) : null

  expect(panel).not.toBeNull()

  return panel as HTMLElement
}

function twoClipPlaybackProject(): ProjectFile {
  const project = createEmptyProject('Program Monitor Test')
  project.media = [
    media('camera-a', 'camera-a.mp4', 'video', 10_000),
    media('camera-b', 'camera-b.mp4', 'video', 10_000)
  ]
  project.tracks = [{
    id: 'video-track',
    kind: 'video',
    name: '视频轨',
    clips: [
      {
        id: 'clip-a',
        mediaId: 'camera-a',
        trackId: 'video-track',
        sourceStartMs: 1000,
        sourceEndMs: 3000,
        timelineStartMs: 0,
        timelineEndMs: 2000
      },
      {
        id: 'clip-b',
        mediaId: 'camera-b',
        trackId: 'video-track',
        sourceStartMs: 5000,
        sourceEndMs: 7000,
        timelineStartMs: 2000,
        timelineEndMs: 4000
      }
    ]
  }]
  project.settings.frameRate = 30
  return project
}

function mockMediaPlayback(): {
  playSpy: ReturnType<typeof vi.fn>
  pauseSpy: ReturnType<typeof vi.fn>
} {
  mediaCurrentTime = 0
  mediaPlaybackRate = 1
  const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    configurable: true,
    get: () => mediaCurrentTime,
    set: (value: number) => {
      mediaCurrentTime = value
    }
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', {
    configurable: true,
    get: () => mediaPlaybackRate,
    set: (value: number) => {
      mediaPlaybackRate = value
    }
  })

  return { playSpy, pauseSpy }
}

function restoreMediaElementProperty(
  property: 'currentTime' | 'playbackRate',
  descriptor: PropertyDescriptor | undefined
): void {
  if (descriptor) {
    Object.defineProperty(HTMLMediaElement.prototype, property, descriptor)
  }
}

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
} {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}
