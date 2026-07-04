import { describe, expect, it } from 'vitest'
import { KNOWLEDGE_CREATOR_ALGORITHM_VERSION, buildKnowledgeCreatorSourceFingerprint, getKnowledgeCreatorPlanStatus } from '@shared/knowledge-creator-editing'
import { createEmptyProject } from '@shared/project/create-project'
import type { KnowledgeCreatorVersions, MediaAsset, ProductClip, ProjectFile, SubtitleCue, SubtitleStyle } from '@shared/types'
import {
  getExportSegmentsFromProject,
  getKeepSegmentsFromProject,
  readPersistedTaskHistory,
  persistTaskHistory,
  getTimelineAudioSegmentsFromProject,
  getTimelineExportSegmentsFromProject,
  useEditorStore
} from '../../src/renderer/src/store/editor-store'

describe('editor store media import behavior', () => {
  it('adds audio and image assets without creating video timeline clips', () => {
    resetStore()

    useEditorStore.getState().addMedia(media('audio-1', 'audio.wav', 'audio', 8_000))
    useEditorStore.getState().addMedia(media('image-1', 'cover.jpg', 'image'))

    const project = useEditorStore.getState().project
    expect(project.media.map((item) => item.kind)).toEqual(['audio', 'image'])
    expect(project.tracks.find((track) => track.kind === 'video')).toBeUndefined()
    expect(project.tracks.find((track) => track.kind === 'audio')?.clips).toHaveLength(1)
    expect(getTimelineAudioSegmentsFromProject(project)).toEqual([
      {
        inputPath: 'audio.wav',
        startMs: 0,
        endMs: 8_000,
        timelineStartMs: 0,
        volume: 1
      }
    ])
  })

  it('creates a video clip and active media only for imported video assets', () => {
    resetStore()

    useEditorStore.getState().addMedia(media('audio-1', 'audio.wav', 'audio'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 10_000))

    const state = useEditorStore.getState()
    const videoTrack = state.project.tracks.find((track) => track.kind === 'video')

    expect(state.activeMediaId).toBe('video-1')
    expect(videoTrack?.clips).toHaveLength(1)
    expect(videoTrack?.clips[0].mediaId).toBe('video-1')
  })

  it('appends imported video clips after existing video timeline content', () => {
    resetStore()

    useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 2000))

    const project = useEditorStore.getState().project
    const videoTrack = project.tracks.find((track) => track.kind === 'video')
    expect(videoTrack?.clips.map((clip) => ({
      mediaId: clip.mediaId,
      timelineStartMs: clip.timelineStartMs,
      timelineEndMs: clip.timelineEndMs
    }))).toEqual([
      { mediaId: 'video-1', timelineStartMs: 0, timelineEndMs: 1000 },
      { mediaId: 'video-2', timelineStartMs: 1000, timelineEndMs: 3000 }
    ])
    expect(getTimelineExportSegmentsFromProject(project)).toEqual([
      { inputPath: 'a.mp4', startMs: 0, endMs: 1000 },
      { inputPath: 'b.mp4', startMs: 0, endMs: 2000 }
    ])
  })

  it('selects the active video media used by analysis workflows', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 2000))

    useEditorStore.getState().setActiveMedia('video-1')

    const state = useEditorStore.getState()
    expect(state.activeMediaId).toBe('video-1')
    expect(state.keepSegments).toEqual([{ startMs: 0, endMs: 1000 }])
    expect(state.recommendations).toEqual([])
    expect(state.status).toBe('当前素材：a.mp4')
  })

  it('selects imported audio media for audio analysis workflows', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('audio-1', 'voice.wav', 'audio', 2000))

    useEditorStore.getState().setActiveMedia('audio-1')

    const state = useEditorStore.getState()
    expect(state.activeMediaId).toBe('audio-1')
    expect(state.keepSegments).toEqual([{ startMs: 0, endMs: 2000 }])
    expect(state.status).toBe('当前素材：voice.wav')
  })

  it('tracks task progress with step-level status and failure details', () => {
    resetStore()

    useEditorStore.getState().startTask({
      id: 'task-import',
      label: '导入素材',
      steps: [
        { id: 'open', label: '选择素材' },
        { id: 'probe', label: '探测 raw.mp4' },
        { id: 'normalize', label: '预处理 raw.mp4' }
      ]
    })
    useEditorStore.getState().updateTaskStep('task-import', 'open', 'done')
    useEditorStore.getState().updateTaskStep('task-import', 'probe', 'running')
    useEditorStore.getState().failTask('task-import', 'ffmpeg failed')

    expect(useEditorStore.getState().tasks[0]).toMatchObject({
      id: 'task-import',
      label: '导入素材',
      status: 'failed',
      error: 'ffmpeg failed',
      steps: [
        { id: 'open', label: '选择素材', status: 'done' },
        { id: 'probe', label: '探测 raw.mp4', status: 'failed' },
        { id: 'normalize', label: '预处理 raw.mp4', status: 'pending' }
      ]
    })
  })

  it('keeps bounded logs for background tasks', () => {
    resetStore()

    useEditorStore.getState().startTask({
      id: 'task-import',
      label: '导入素材',
      steps: [{ id: 'main', label: '导入素材' }]
    })

    for (let index = 1; index <= 22; index++) {
      useEditorStore.getState().appendTaskLog('task-import', `事件 ${index}`, index === 22 ? 'warn' : 'info')
    }

    const logs = useEditorStore.getState().tasks[0].logs ?? []
    expect(logs).toHaveLength(20)
    expect(logs[0]).toMatchObject({ message: '事件 3', level: 'info' })
    expect(logs.at(-1)).toMatchObject({ message: '事件 22', level: 'warn' })
  })

  it('persists bounded task history and marks interrupted tasks after restart', () => {
    const storage = (globalThis as typeof globalThis & { window: { localStorage: { clear: () => void } } }).window.localStorage
    storage.clear()
    const now = Date.now()
    const task = {
      id: 'task-import',
      label: '导入素材',
      status: 'running' as const,
      steps: [
        { id: 'open', label: '选择素材', status: 'done' as const },
        { id: 'probe', label: '探测素材', status: 'running' as const }
      ],
      createdAt: now,
      updatedAt: now,
      logs: Array.from({ length: 24 }, (_, index) => ({
        id: `log-${index + 1}`,
        level: 'info' as const,
        message: `事件 ${index + 1}`,
        createdAt: now + index
      }))
    }

    persistTaskHistory(Array.from({ length: 10 }, (_, index) => ({
      ...task,
      id: `task-${index + 1}`,
      updatedAt: now + index
    })))

    const restored = readPersistedTaskHistory()
    expect(restored).toHaveLength(8)
    expect(restored[0]).toMatchObject({
      id: 'task-1',
      status: 'failed',
      error: '应用重启，任务已中断',
      steps: [
        { id: 'open', status: 'done' },
        { id: 'probe', status: 'failed' }
      ]
    })
    expect(restored[0].logs).toHaveLength(20)
    expect(restored[0].logs?.[0]).toMatchObject({ message: '事件 5' })
  })

  it('records sanitized telemetry only when the project opts in', () => {
    resetStore()

    useEditorStore.getState().recordTelemetry('media_imported', {
      mediaKind: 'video',
      filePath: 'C:/private/raw.mp4'
    })
    expect(useEditorStore.getState().telemetryEvents).toEqual([])

    const optedInProject = {
      ...useEditorStore.getState().project,
      runtimeSettings: {
        ...useEditorStore.getState().project.runtimeSettings,
        telemetryEnabled: true
      }
    }
    useEditorStore.getState().setProject(optedInProject)
    useEditorStore.getState().recordTelemetry('media_imported', {
      mediaKind: 'video',
      filePath: 'C:/private/raw.mp4'
    })

    expect(useEditorStore.getState().telemetryEvents[0]).toMatchObject({
      name: 'media_imported',
      properties: {
        mediaKind: 'video'
      }
    })
  })

  it('marks queued tasks as running when execution begins', () => {
    resetStore()

    useEditorStore.getState().startTask({
      id: 'task-export',
      label: '正在导出',
      status: 'queued',
      steps: [{ id: 'main', label: '正在导出' }]
    })

    expect(useEditorStore.getState().tasks[0]).toMatchObject({
      id: 'task-export',
      status: 'queued',
      steps: [{ id: 'main', status: 'pending' }]
    })

    useEditorStore.getState().markTaskRunning('task-export')

    expect(useEditorStore.getState().tasks[0]).toMatchObject({
      id: 'task-export',
      status: 'running',
      steps: [{ id: 'main', status: 'running' }]
    })
  })

  it('updates the project output aspect ratio setting', () => {
    resetStore()

    useEditorStore.getState().setOutputAspectRatio('16:9')

    const outputSettings = useEditorStore.getState().project.outputSettings
    expect(outputSettings.aspectRatio).toBe('16:9')
    expect(outputSettings.durationLabel).toBe('30-60 秒')
  })

  it('updates the project transition kind setting', () => {
    resetStore()

    useEditorStore.getState().setTransitionKind('slide')

    expect(useEditorStore.getState().project.outputSettings.transitionKind).toBe('slide')
  })

  it('updates the project subtitle burn-in setting', () => {
    resetStore()

    useEditorStore.getState().setSubtitlesEnabled(false)

    expect(useEditorStore.getState().project.outputSettings.subtitlesEnabled).toBe(false)
    expect(useEditorStore.getState().status).toBe('字幕烧录已关闭')
  })

  it('applies platform presets and multi-output ratios from the store', () => {
    resetStore()

    useEditorStore.getState().setPlatformPreset('xiaohongshu')
    useEditorStore.getState().toggleOutputAspectRatio('16:9')

    const outputSettings = useEditorStore.getState().project.outputSettings
    expect(outputSettings).toMatchObject({
      platformPresetId: 'xiaohongshu',
      aspectRatio: '9:16',
      aspectRatios: ['9:16', '1:1', '16:9'],
      durationLabel: '15-90 秒',
      safeFrameEnabled: true
    })
    expect(useEditorStore.getState().status).toBe('已加入 16:9 输出')
  })

  it('updates performance mode and records export history', () => {
    resetStore()

    useEditorStore.getState().setPerformanceMode('speed')
    for (let index = 0; index < 22; index += 1) {
      useEditorStore.getState().recordExportHistory({
        id: `history-${index}`,
        outputPath: `C:/exports/final-${index}.mp4`,
        aspectRatio: '9:16',
        platformPresetId: 'douyin',
        durationMs: 12_000 + index,
        createdAt: `2026-06-15T00:00:${String(index).padStart(2, '0')}.000Z`
      })
    }

    const state = useEditorStore.getState()
    expect(state.project.outputSettings.performanceMode).toBe('speed')
    expect(state.project.exportHistory).toHaveLength(20)
    expect(state.project.exportHistory[0]).toMatchObject({
      id: 'history-21',
      outputPath: 'C:/exports/final-21.mp4',
      aspectRatio: '9:16',
      platformPresetId: 'douyin',
      durationMs: 12_021
    })
    expect(state.project.exportHistory.at(-1)?.id).toBe('history-2')
  })

  it('tracks rejected AI recommendations for manual review decisions', () => {
    resetStore()

    useEditorStore.getState().setTemplate('talking-head', 60_000)
    const firstRecommendation = useEditorStore.getState().recommendations[0]

    useEditorStore.getState().rejectRecommendation(firstRecommendation.id)

    expect(useEditorStore.getState().rejectedRecommendationIds).toEqual([firstRecommendation.id])
    expect(useEditorStore.getState().status).toBe('已拒绝该剪辑建议')
  })

  it('stores a generated thumbnail path on the matching media asset', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 1000))

    useEditorStore.getState().setMediaThumbnail('video-1', 'video-cover.jpg')

    expect(useEditorStore.getState().project.media[0].workingFiles?.thumbnailPath).toBe('video-cover.jpg')
    expect(useEditorStore.getState().status).toBe('封面已生成')
  })

  it('stores audio analysis and smart edit results through project actions', () => {
    resetStore()

    useEditorStore.getState().setAudioAnalysisResult({
      bpm: 120,
      beatMarkersMs: [0, 500, 1000],
      lowEnergyRanges: [{ startMs: 3000, endMs: 4200 }],
      events: [{ kind: 'cheer', startMs: 5000, endMs: 5600, confidence: 0.82 }],
      chorusOrClimaxRanges: [{ kind: 'climax', startMs: 4800, endMs: 6500, score: 84 }],
      waveformPeaks: [{ timeMs: 0, min: -0.5, max: 0.6, rms: 0.35 }],
      duckingAutomation: {
        enabled: true,
        reductionDb: -10,
        fadeMs: 120,
        keyframes: [{ timeMs: 3000, gainDb: -10 }]
      },
      enhancementSummary: ['已降低背景噪声']
    })
    useEditorStore.getState().setSmartEditMode('sports')
    useEditorStore.getState().setSmartEditResult({
      highlightScores: [{ segmentId: 'seg-1', score: 92, label: '高光', reasons: ['音频事件突出'] }],
      narrativeArc: [{ role: 'climax', segmentId: 'seg-1' }],
      titleSuggestions: ['最后一秒绝杀'],
      selectedCoverFrameMs: 5000,
      roughCutPlans: [{
        mode: 'sports',
        title: '体育模式',
        segmentIds: ['seg-1'],
        score: 91,
        pacing: [{ segmentId: 'seg-1', targetDurationMs: 3500, speed: 1.2 }]
      }],
      qualityScore: {
        score: 90,
        grade: 'A',
        issues: []
      }
    })

    const project = useEditorStore.getState().project
    expect(project.audioAnalysis.bpm).toBe(120)
    expect(project.audioAnalysis.events).toEqual([
      { kind: 'cheer', startMs: 5000, endMs: 5600, confidence: 0.82 }
    ])
    expect(project.smartEdit.mode).toBe('sports')
    expect(project.smartEdit.titleSuggestions).toEqual(['最后一秒绝杀'])
    expect(project.smartEdit.qualityScore?.grade).toBe('A')
  })

  it('applies a smart edit rough cut plan to the active video track', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 12_000))
    useEditorStore.setState({
      recommendations: [
        {
          id: 'rec-a',
          templateId: 'talking-head',
          startMs: 0,
          endMs: 4000,
          title: '开场',
          reason: '信息密度高'
        },
        {
          id: 'rec-b',
          templateId: 'talking-head',
          startMs: 6000,
          endMs: 9000,
          title: '高潮',
          reason: '高光片段'
        }
      ]
    })

    useEditorStore.getState().applySmartEditPlan(['rec-b', 'rec-a'])

    const state = useEditorStore.getState()
    const videoClips = state.project.tracks.find((track) => track.kind === 'video')!.clips
    expect(videoClips.map((clip) => ({
      sourceStartMs: clip.sourceStartMs,
      sourceEndMs: clip.sourceEndMs,
      timelineStartMs: clip.timelineStartMs,
      timelineEndMs: clip.timelineEndMs
    }))).toEqual([
      { sourceStartMs: 6000, sourceEndMs: 9000, timelineStartMs: 0, timelineEndMs: 3000 },
      { sourceStartMs: 0, sourceEndMs: 4000, timelineStartMs: 3000, timelineEndMs: 7000 }
    ])
    expect(state.keepSegments).toEqual([
      { startMs: 6000, endMs: 9000 },
      { startMs: 0, endMs: 4000 }
    ])
    expect(state.status).toBe('已应用智能粗剪方案')
  })

  it('builds a knowledge creator preview without mutating project state or undo history', () => {
    resetStore()
    useEditorStore.getState().setProject(knowledgeCreatorProject())
    useEditorStore.setState({ currentTimeMs: 3210 })

    const beforeProject = useEditorStore.getState().project
    const beforeSnapshot = structuredClone(beforeProject)
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().setKnowledgeCreatorPreview('short')

    const state = useEditorStore.getState()
    expect(state.project).toBe(beforeProject)
    expect(state.project).toEqual(beforeSnapshot)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.knowledgeCreatorPreview).toMatchObject({
      kind: 'short',
      tracks: [{
        kind: 'video',
        clips: [{
          id: 'short-preview-item-1',
          sourceStartMs: 1000,
          sourceEndMs: 5000,
          timelineStartMs: 0,
          timelineEndMs: 4000
        }]
      }]
    })
    expect(state.currentTimeMs).toBe(0)
  })

  it('includes persisted knowledge creator warnings in preview state', () => {
    resetStore()
    const project = knowledgeCreatorProject()
    project.knowledgeCreatorVersions!.warnings = [{
      severity: 'warning',
      scope: 'short',
      message: '短版缺少风险限定',
      cueIds: ['cue-2']
    }]
    useEditorStore.getState().setProject(project)

    useEditorStore.getState().setKnowledgeCreatorPreview('short')

    expect(useEditorStore.getState().knowledgeCreatorPreview?.warnings).toContainEqual({
      severity: 'warning',
      scope: 'short',
      message: '短版缺少风险限定',
      cueIds: ['cue-2']
    })
  })

  it('generates ready knowledge creator versions from the current project', () => {
    resetStore()
    const project = knowledgeCreatorProject()
    delete project.knowledgeCreatorVersions
    useEditorStore.getState().setProject(project)

    useEditorStore.getState().generateKnowledgeCreatorDraft()

    const state = useEditorStore.getState()
    expect(state.project.knowledgeCreatorVersions).toBeDefined()
    expect(getKnowledgeCreatorPlanStatus(state.project)).toEqual({
      state: 'ready',
      reasons: []
    })
    expect(state.status).toBe('已生成知识博主第一版草稿')
    expect(state.undoNames.at(-1)).toBe('生成知识博主第一版草稿')
  })

  it('applies a knowledge creator plan as a single undoable transaction', () => {
    resetStore()
    useEditorStore.getState().setProject(knowledgeCreatorProject())

    const beforeProject = structuredClone(useEditorStore.getState().project)

    useEditorStore.getState().applyKnowledgeCreatorPlan('short')

    let state = useEditorStore.getState()
    const videoTrack = state.project.tracks.find((track) => track.kind === 'video')
    const audioTrack = state.project.tracks.find((track) => track.kind === 'audio')
    expect(videoTrack?.clips.map((clip) => ({
      id: clip.id,
      sourceStartMs: clip.sourceStartMs,
      sourceEndMs: clip.sourceEndMs,
      timelineStartMs: clip.timelineStartMs,
      timelineEndMs: clip.timelineEndMs
    }))).toEqual([
      {
        id: 'short-preview-item-1',
        sourceStartMs: 1000,
        sourceEndMs: 5000,
        timelineStartMs: 0,
        timelineEndMs: 4000
      }
    ])
    expect(audioTrack).toEqual(beforeProject.tracks.find((track) => track.kind === 'audio'))
    expect(state.project.subtitles[0].cues.map((cue) => ({
      id: cue.id,
      startMs: cue.startMs,
      endMs: cue.endMs
    }))).toEqual([
      {
        id: 'short-preview-item-1:cue-1',
        startMs: 0,
        endMs: 3000
      }
    ])
    expect(state.project.knowledgeCreatorVersions?.appliedPlan).toBe('short')
    expect(state.keepSegments).toEqual([{ startMs: 1000, endMs: 5000 }])
    expect(state.undoNames.at(-1)).toBe('应用知识博主短版')

    useEditorStore.getState().undo()

    state = useEditorStore.getState()
    expect(state.project.tracks).toEqual(beforeProject.tracks)
    expect(state.project.subtitles).toEqual(beforeProject.subtitles)
    expect(state.project.knowledgeCreatorVersions?.appliedPlan).toBeUndefined()
  })

  it('rejects stale knowledge creator plans without mutating project state or undo history', () => {
    resetStore()
    const project = knowledgeCreatorProject()
    project.knowledgeCreatorVersions = {
      ...project.knowledgeCreatorVersions!,
      sourceFingerprint: 'stale-fingerprint'
    }
    useEditorStore.getState().setProject(project)

    const beforeProject = useEditorStore.getState().project
    const beforeSnapshot = structuredClone(beforeProject)
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().applyKnowledgeCreatorPlan('short')

    const state = useEditorStore.getState()
    expect(state.project).toBe(beforeProject)
    expect(state.project).toEqual(beforeSnapshot)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.statusTone).toBe('error')
  })

  it('rejects persisted blocking knowledge creator warnings without mutating project state or undo history', () => {
    resetStore()
    const project = knowledgeCreatorProject()
    project.knowledgeCreatorVersions!.warnings = [{
      severity: 'blocking',
      scope: 'short',
      message: '短版缺少关键事实',
      cueIds: ['cue-2']
    }]
    useEditorStore.getState().setProject(project)

    const beforeProject = useEditorStore.getState().project
    const beforeSnapshot = structuredClone(beforeProject)
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().applyKnowledgeCreatorPlan('short')

    const state = useEditorStore.getState()
    expect(state.project).toBe(beforeProject)
    expect(state.project).toEqual(beforeSnapshot)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.status).toBe('短版缺少关键事实')
    expect(state.statusTone).toBe('error')
  })

  it('clears the applied knowledge creator marker after a manual timeline divergence', () => {
    resetStore()
    useEditorStore.getState().setProject(knowledgeCreatorProject())
    useEditorStore.getState().applyKnowledgeCreatorPlan('short')

    const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
    useEditorStore.getState().selectClip(clipId)
    useEditorStore.getState().setCurrentTime(2000)

    useEditorStore.getState().splitSelectedClip()

    expect(useEditorStore.getState().project.knowledgeCreatorVersions?.appliedPlan).toBeUndefined()
  })

  it('applies a knowledge creator command as a single undoable plan edit', () => {
    resetStore()
    useEditorStore.getState().setProject(knowledgeCreatorProject())
    useEditorStore.getState().setKnowledgeCreatorPreview('short')

    useEditorStore.getState().applyKnowledgeCreatorCommand({ kind: 'keep-fact', factId: 'fact-2' })

    let state = useEditorStore.getState()
    expect(state.project.knowledgeCreatorVersions?.shortPlan.factIds).toEqual(['fact-1', 'fact-2'])
    expect(state.project.knowledgeCreatorVersions?.shortPlan.estimatedDurationMs).toBe(9000)
    expect(state.knowledgeCreatorPreview).toBeUndefined()
    expect(state.undoNames.at(-1)).toBe('调整知识博主短版')
    expect(state.status).toBe('已按要求保留这句话')

    useEditorStore.getState().undo()

    state = useEditorStore.getState()
    expect(state.project.knowledgeCreatorVersions?.shortPlan.factIds).toEqual(['fact-1'])
  })

  it('clears stored analysis results while keeping the selected smart edit mode', () => {
    resetStore()

    useEditorStore.getState().setSmartEditMode('travel')
    useEditorStore.getState().setAudioAnalysisResult({
      bpm: 96,
      beatMarkersMs: [0],
      lowEnergyRanges: [],
      events: [],
      chorusOrClimaxRanges: [],
      waveformPeaks: [],
      duckingAutomation: {
        enabled: false,
        reductionDb: 0,
        fadeMs: 0,
        keyframes: []
      },
      enhancementSummary: ['已增强人声']
    })
    useEditorStore.getState().setSmartEditResult({
      highlightScores: [{ segmentId: 'seg-1', score: 75, label: '高光', reasons: ['画面素材匹配'] }],
      narrativeArc: [{ role: 'hook', segmentId: 'seg-1' }],
      titleSuggestions: ['旅行第一站'],
      selectedCoverFrameMs: 1200,
      roughCutPlans: [],
      qualityScore: {
        score: 78,
        grade: 'B',
        issues: ['B-roll 覆盖不足']
      }
    })

    useEditorStore.getState().clearAnalysisResults()

    const project = useEditorStore.getState().project
    expect(project.audioAnalysis).toEqual({
      bpm: 0,
      beatMarkersMs: [],
      lowEnergyRanges: [],
      events: [],
      chorusOrClimaxRanges: [],
      waveformPeaks: [],
      duckingAutomation: {
        enabled: false,
        reductionDb: 0,
        fadeMs: 0,
        keyframes: []
      },
      enhancementSummary: []
    })
    expect(project.smartEdit).toEqual({
      mode: 'travel',
      highlightScores: [],
      narrativeArc: [],
      titleSuggestions: [],
      roughCutPlans: []
    })
  })

  it('derives keep segments from the timeline composition order', () => {
    const project = createEmptyProject('Timeline Export')
    project.media = [media('video-1', 'video.mp4', 'video', 10_000)]
    project.tracks = [
      {
        id: 'video-track',
        kind: 'video',
        name: '视频轨',
        clips: [
          {
            id: 'clip-b',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 5000,
            sourceEndMs: 7000,
            timelineStartMs: 3000,
            timelineEndMs: 5000
          },
          {
            id: 'clip-a',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 1000,
            sourceEndMs: 4000,
            timelineStartMs: 0,
            timelineEndMs: 3000
          }
        ]
      }
    ]

    expect(getKeepSegmentsFromProject(project)).toEqual([
      { startMs: 1000, endMs: 4000 },
      { startMs: 5000, endMs: 7000 }
    ])
  })

  it('prefers rendered product clips before falling back to timeline segments for export', () => {
    const project = createEmptyProject('Export Choice')
    project.media = [media('video-1', 'video.mp4', 'video', 10_000)]
    project.tracks = [
      {
        id: 'video-track',
        kind: 'video',
        name: '视频轨',
        clips: [
          {
            id: 'clip-a',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 1000,
            sourceEndMs: 4000,
            timelineStartMs: 0,
            timelineEndMs: 3000
          }
        ]
      }
    ]

    expect(getExportSegmentsFromProject(project)).toEqual([{ startMs: 1000, endMs: 4000 }])

    project.productClips = [
      {
        id: 'product-1',
        name: 'clip_01',
        title: 'Done',
        reason: 'selected',
        status: 'done',
        sourceRecommendationId: 'rec-1',
        startMs: 2000,
        endMs: 3000
      },
      {
        id: 'product-2',
        name: 'clip_02',
        title: 'Pending',
        reason: 'selected',
        status: 'pending',
        sourceRecommendationId: 'rec-2',
        startMs: 6000,
        endMs: 7000
      }
    ]

    expect(getExportSegmentsFromProject(project)).toEqual([{ startMs: 2000, endMs: 3000 }])
  })

  it('updates product clip render status without adding undo history', () => {
    resetStore()
    const project = createEmptyProject('Render Status Undo Test')
    project.productClips = [productClip('product-1', 'pending')]
    useEditorStore.getState().setProject(project)
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().setProductClipStatus('product-1', 'rendering')
    useEditorStore.getState().setProductClipStatus('product-1', 'done', 'out.mp4')

    let state = useEditorStore.getState()
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.project.productClips[0]).toMatchObject({ status: 'done', outputPath: 'out.mp4' })

    useEditorStore.getState().undo()

    state = useEditorStore.getState()
    expect(state.project.productClips[0]).toMatchObject({ status: 'done', outputPath: 'out.mp4' })
  })

  it('derives timeline export segments with per-segment input paths', () => {
    const project = createEmptyProject('Timeline Inputs')
    project.media = [
      media('camera-a', 'a.mp4', 'video', 10_000),
      media('camera-b', 'b.mp4', 'video', 10_000)
    ]
    project.tracks = [
      {
        id: 'video-track',
        kind: 'video',
        name: '视频轨',
        clips: [
          {
            id: 'clip-a',
            mediaId: 'camera-a',
            trackId: 'video-track',
            sourceStartMs: 0,
            sourceEndMs: 1000,
            timelineStartMs: 0,
            timelineEndMs: 1000
          },
          {
            id: 'clip-b',
            mediaId: 'camera-b',
            trackId: 'video-track',
            sourceStartMs: 2000,
            sourceEndMs: 4000,
            timelineStartMs: 1000,
            timelineEndMs: 3000
          }
        ]
      }
    ]

    expect(getTimelineExportSegmentsFromProject(project)).toEqual([
      { inputPath: 'a.mp4', startMs: 0, endMs: 1000 },
      { inputPath: 'b.mp4', startMs: 2000, endMs: 4000 }
    ])
  })

  it('cleans subtitle filler words and applies filler-only cue cuts to the video timeline', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 4000))
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 500, text: '嗯' },
      { id: 'cue-2', startMs: 500, endMs: 2000, text: '然后 我们开始' },
      { id: 'cue-3', startMs: 2000, endMs: 2600, text: '啊' },
      { id: 'cue-4', startMs: 2600, endMs: 4000, text: '正式讲重点' }
    ])

    useEditorStore.getState().cleanSubtitleFillers()

    const state = useEditorStore.getState()
    expect(state.project.subtitles[0].cues.map((cue) => cue.text)).toEqual(['我们开始', '正式讲重点'])
    expect(getKeepSegmentsFromProject(state.project)).toEqual([
      { startMs: 1250, endMs: 2000 },
      { startMs: 2600, endMs: 4000 }
    ])
    expect(state.status).toBe('已清理 3 个语气词')
  })

  it('cleans timestamped filler words and cuts only the matching word ranges', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 4000))
    useEditorStore.getState().setSubtitleCues([{
      id: 'cue-1',
      startMs: 0,
      endMs: 3000,
      text: '嗯 正式 开始',
      words: [
        { id: 'word-1', text: '嗯', startMs: 0, endMs: 500 },
        { id: 'word-2', text: '正式', startMs: 500, endMs: 1800 },
        { id: 'word-3', text: '开始', startMs: 1800, endMs: 3000 }
      ]
    }])

    useEditorStore.getState().cleanSubtitleFillers()

    const state = useEditorStore.getState()
    expect(state.project.subtitles[0].cues[0]).toMatchObject({
      startMs: 500,
      endMs: 3000,
      text: '正式 开始',
      words: [
        { id: 'word-2', text: '正式', startMs: 500, endMs: 1800 },
        { id: 'word-3', text: '开始', startMs: 1800, endMs: 3000 }
      ]
    })
    expect(getKeepSegmentsFromProject(state.project)).toEqual([{ startMs: 500, endMs: 4000 }])
    expect(state.status).toBe('已清理 1 个语气词')
  })

  it('compresses long pauses while preserving a natural pause gap', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))
    useEditorStore.getState().setSubtitleCues([{
      id: 'cue-1',
      startMs: 0,
      endMs: 4000,
      text: '第一句 第二句',
      words: [
        { id: 'word-1', text: '第一句', startMs: 0, endMs: 1000 },
        { id: 'word-2', text: '第二句', startMs: 3000, endMs: 4000 }
      ]
    }])

    useEditorStore.getState().compressLongPauses()

    const state = useEditorStore.getState()
    expect(getKeepSegmentsFromProject(state.project)).toEqual([
      { startMs: 0, endMs: 1500 },
      { startMs: 3000, endMs: 6000 }
    ])
    expect(state.status).toBe('已压缩 1 段长停顿，保留自然停顿')
  })

  it('detects speech mistakes and adds issue markers on the timeline', () => {
    resetStore()
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 1000, text: '大家好' },
      { id: 'cue-2', startMs: 1100, endMs: 2000, text: '大家好' },
      { id: 'cue-3', startMs: 2200, endMs: 3000, text: '我们今天讲' },
      { id: 'cue-4', startMs: 3100, endMs: 5000, text: '我们今天讲剪辑工具' },
      { id: 'cue-5', startMs: 5200, endMs: 5800, text: '但是' }
    ])

    useEditorStore.getState().detectSpeechIssues()

    const state = useEditorStore.getState()
    expect(state.project.markers.map((marker) => ({
      kind: marker.kind,
      label: marker.label,
      timeMs: marker.timeMs
    }))).toEqual([
      { kind: 'issue', label: '口误：重复句', timeMs: 1100 },
      { kind: 'issue', label: '口误：重说句', timeMs: 2200 },
      { kind: 'issue', label: '口误：半句话', timeMs: 5200 }
    ])
    expect(state.status).toBe('已标记 3 个口误片段')
  })

  it('detects speakers from subtitle prefixes and stores speaker assignments', () => {
    resetStore()
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 1000, text: '主持人：你好' },
      { id: 'cue-2', startMs: 1200, endMs: 2500, text: '嘉宾: 大家好' },
      { id: 'cue-3', startMs: 2600, endMs: 4000, text: '主持人：欢迎来到节目' }
    ])

    useEditorStore.getState().detectSpeakers()

    const state = useEditorStore.getState()
    expect(state.project.speakers).toEqual([
      { id: 'speaker-1', name: '主持人', cueCount: 2 },
      { id: 'speaker-2', name: '嘉宾', cueCount: 1 }
    ])
    expect(state.project.subtitles[0].cues.map((cue) => ({
      text: cue.text,
      speakerId: cue.speakerId,
      speakerName: cue.speakerName
    }))).toEqual([
      { text: '你好', speakerId: 'speaker-1', speakerName: '主持人' },
      { text: '大家好', speakerId: 'speaker-2', speakerName: '嘉宾' },
      { text: '欢迎来到节目', speakerId: 'speaker-1', speakerName: '主持人' }
    ])
    expect(state.status).toBe('已识别 2 位说话人')
  })

  it('renames a speaker without changing speaker ids or multicam mappings', () => {
    resetStore()
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 1000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' },
      { id: 'cue-2', startMs: 1200, endMs: 2500, text: '大家好', speakerId: 'speaker-2', speakerName: '说话人 2' },
      { id: 'cue-3', startMs: 2600, endMs: 4000, text: '继续', speakerId: 'speaker-1', speakerName: '说话人 1' }
    ])
    useEditorStore.getState().setProject({
      ...useEditorStore.getState().project,
      speakers: [
        { id: 'speaker-1', name: '说话人 1', cueCount: 2 },
        { id: 'speaker-2', name: '说话人 2', cueCount: 1 }
      ],
      multicam: { speakerCameraMediaIds: { 'speaker-1': 'cam-host' } }
    })

    useEditorStore.getState().renameSpeaker('speaker-1', ' 主持人 ')

    const state = useEditorStore.getState()
    expect(state.project.speakers).toEqual([
      { id: 'speaker-1', name: '主持人', cueCount: 2 },
      { id: 'speaker-2', name: '说话人 2', cueCount: 1 }
    ])
    expect(state.project.subtitles[0].cues.map((cue) => ({
      id: cue.id,
      speakerId: cue.speakerId,
      speakerName: cue.speakerName
    }))).toEqual([
      { id: 'cue-1', speakerId: 'speaker-1', speakerName: '主持人' },
      { id: 'cue-2', speakerId: 'speaker-2', speakerName: '说话人 2' },
      { id: 'cue-3', speakerId: 'speaker-1', speakerName: '主持人' }
    ])
    expect(state.project.multicam.speakerCameraMediaIds).toEqual({ 'speaker-1': 'cam-host' })
    expect(state.status).toBe('说话人已重命名为 主持人')
  })

  it('applies multicam speaker switches as exportable timeline video clips', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('cam-host', 'host.mp4', 'video', 10_000))
    useEditorStore.getState().addMedia(media('cam-guest', 'guest.mp4', 'video', 10_000))
    useEditorStore.getState().addMedia(media('cam-wide', 'wide.mp4', 'video', 10_000))
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 1000, text: '开场', speakerId: 'host' },
      { id: 'cue-2', startMs: 2200, endMs: 6800, text: '重点说明', speakerId: 'guest' },
      { id: 'cue-3', startMs: 8200, endMs: 9200, text: '总结', speakerId: 'host' }
    ])

    useEditorStore.getState().applyMulticamSwitches([
      { id: 'cam-host', kind: 'speaker', speakerId: 'host' },
      { id: 'cam-guest', kind: 'speaker', speakerId: 'guest' },
      { id: 'cam-wide', kind: 'wide' }
    ])

    const state = useEditorStore.getState()
    const videoTrack = state.project.tracks.find((track) => track.kind === 'video')
    expect(videoTrack?.name).toBe('自动多机位')
    expect(videoTrack?.clips.map((clip) => ({
      mediaId: clip.mediaId,
      sourceStartMs: clip.sourceStartMs,
      sourceEndMs: clip.sourceEndMs,
      timelineStartMs: clip.timelineStartMs,
      timelineEndMs: clip.timelineEndMs
    }))).toEqual([
      { mediaId: 'cam-host', sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 0, timelineEndMs: 1000 },
      { mediaId: 'cam-wide', sourceStartMs: 1000, sourceEndMs: 2200, timelineStartMs: 1000, timelineEndMs: 2200 },
      { mediaId: 'cam-guest', sourceStartMs: 2200, sourceEndMs: 6200, timelineStartMs: 2200, timelineEndMs: 6200 },
      { mediaId: 'cam-wide', sourceStartMs: 6200, sourceEndMs: 6800, timelineStartMs: 6200, timelineEndMs: 6800 },
      { mediaId: 'cam-wide', sourceStartMs: 6800, sourceEndMs: 8200, timelineStartMs: 6800, timelineEndMs: 8200 },
      { mediaId: 'cam-host', sourceStartMs: 8200, sourceEndMs: 9200, timelineStartMs: 8200, timelineEndMs: 9200 }
    ])
    expect(getTimelineExportSegmentsFromProject(state.project)).toEqual([
      { inputPath: 'host.mp4', startMs: 0, endMs: 1000 },
      { inputPath: 'wide.mp4', startMs: 1000, endMs: 2200 },
      { inputPath: 'guest.mp4', startMs: 2200, endMs: 6200 },
      { inputPath: 'wide.mp4', startMs: 6200, endMs: 6800 },
      { inputPath: 'wide.mp4', startMs: 6800, endMs: 8200 },
      { inputPath: 'host.mp4', startMs: 8200, endMs: 9200 }
    ])
    expect(state.status).toBe('已生成 6 段多机位切换')
  })

  it('stores multicam speaker and wide camera mappings', () => {
    resetStore()

    useEditorStore.getState().setMulticamSpeakerCamera('speaker-1', 'cam-host')
    useEditorStore.getState().setMulticamWideCamera('cam-wide')

    expect(useEditorStore.getState().project.multicam).toEqual({
      speakerCameraMediaIds: { 'speaker-1': 'cam-host' },
      wideCameraMediaId: 'cam-wide'
    })
  })

  it('clears multicam mappings to restore automatic camera matching', () => {
    resetStore()

    useEditorStore.getState().setMulticamSpeakerCamera('speaker-1', 'cam-host')
    useEditorStore.getState().setMulticamWideCamera('cam-wide')
    useEditorStore.getState().setMulticamSpeakerCamera('speaker-1', '')
    useEditorStore.getState().setMulticamWideCamera('')

    expect(useEditorStore.getState().project.multicam).toEqual({
      speakerCameraMediaIds: {}
    })
  })

  it('deletes a subtitle cue and cuts the matching source range from the video timeline', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    useEditorStore.getState().setSubtitleCues([
      { id: 'cue-1', startMs: 0, endMs: 1000, text: '开头' },
      { id: 'cue-2', startMs: 1000, endMs: 2500, text: '删掉这一段' },
      { id: 'cue-3', startMs: 2500, endMs: 5000, text: '结尾' }
    ])

    useEditorStore.getState().deleteSubtitleCue('cue-2')

    const state = useEditorStore.getState()
    expect(state.project.subtitles[0].cues.map((cue) => cue.id)).toEqual(['cue-1', 'cue-3'])
    expect(getKeepSegmentsFromProject(state.project)).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 2500, endMs: 5000 }
    ])
    expect(state.status).toBe('已删除字幕并剪除对应视频段')
  })

  it('deletes a timestamped subtitle word and cuts the matching source range from the video timeline', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 4000))
    useEditorStore.getState().setSubtitleCues([{
      id: 'cue-1',
      startMs: 0,
      endMs: 3000,
      text: '开头 删除 结尾',
      words: [
        { id: 'word-1', text: '开头', startMs: 0, endMs: 1000 },
        { id: 'word-2', text: '删除', startMs: 1000, endMs: 2000 },
        { id: 'word-3', text: '结尾', startMs: 2000, endMs: 3000 }
      ]
    }])

    useEditorStore.getState().deleteSubtitleWord('cue-1', 'word-2')

    const state = useEditorStore.getState()
    expect(state.project.subtitles[0].cues[0]).toMatchObject({
      id: 'cue-1',
      startMs: 0,
      endMs: 3000,
      text: '开头 结尾',
      words: [
        { id: 'word-1', text: '开头', startMs: 0, endMs: 1000 },
        { id: 'word-3', text: '结尾', startMs: 2000, endMs: 3000 }
      ]
    })
    expect(getKeepSegmentsFromProject(state.project)).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 2000, endMs: 4000 }
    ])
    expect(state.status).toBe('已删除词：删除')
  })

  it('splits the selected timeline clip', () => {
    resetStore()
    const project = createEmptyProject('Split Test')
    project.media = [
      media('video-1', 'video.mp4', 'video', 9000),
      media('audio-1', 'audio.wav', 'audio', 2000)
    ]
    project.tracks = [
      {
        id: 'video-track',
        kind: 'video',
        name: 'Video',
        clips: [
          {
            id: 'clip-before',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 0,
            sourceEndMs: 1000,
            timelineStartMs: 0,
            timelineEndMs: 1000
          },
          {
            id: 'clip-selected',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 1200,
            sourceEndMs: 7200,
            timelineStartMs: 2000,
            timelineEndMs: 8000
          },
          {
            id: 'clip-after',
            mediaId: 'video-1',
            trackId: 'video-track',
            sourceStartMs: 7500,
            sourceEndMs: 8500,
            timelineStartMs: 9000,
            timelineEndMs: 10000
          }
        ]
      },
      {
        id: 'audio-track',
        kind: 'audio',
        name: 'Audio',
        clips: [{
          id: 'audio-clip',
          mediaId: 'audio-1',
          trackId: 'audio-track',
          sourceStartMs: 300,
          sourceEndMs: 1300,
          timelineStartMs: 500,
          timelineEndMs: 1500
        }]
      }
    ]
    useEditorStore.getState().setProject(project)

    const originalVideoClips = structuredClone(project.tracks[0].clips)
    const originalAudioTrack = structuredClone(project.tracks[1])
    useEditorStore.setState({ keepSegments: [{ startMs: 99, endMs: 100 }] })
    useEditorStore.getState().selectClip('clip-selected')
    useEditorStore.getState().setCurrentTime(4499.6)

    useEditorStore.getState().splitSelectedClip()

    const state = useEditorStore.getState()
    const videoClips = state.project.tracks.find((track) => track.kind === 'video')!.clips
    const [, leftClip, rightClip] = videoClips
    expect(leftClip).toMatchObject({
      id: 'clip-selected',
      mediaId: 'video-1',
      trackId: 'video-track',
      sourceStartMs: 1200,
      sourceEndMs: 3700,
      timelineStartMs: 2000,
      timelineEndMs: 4500
    })
    expect(rightClip).toMatchObject({
      mediaId: 'video-1',
      trackId: 'video-track',
      sourceStartMs: 3700,
      sourceEndMs: 7200,
      timelineStartMs: 4500,
      timelineEndMs: 8000
    })
    expect(rightClip.id).not.toBe('clip-selected')
    expect(videoClips[0]).toEqual(originalVideoClips[0])
    expect(videoClips[3]).toEqual(originalVideoClips[2])
    expect(state.project.tracks.find((track) => track.kind === 'audio')).toEqual(originalAudioTrack)
    expect(state.keepSegments).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 1200, endMs: 3700 },
      { startMs: 3700, endMs: 7200 },
      { startMs: 7500, endMs: 8500 }
    ])
    expect(state.keepSegments).toEqual(getKeepSegmentsFromProject(state.project))
    expect(state.selectedClipId).toBe(rightClip.id)
    expect(state.undoNames.at(-1)).toBe('分割片段')
    expect(state.status).toBe('已在播放头处分割片段')
    expect(state.statusTone).toBe('success')
    expect(state.error).toBeUndefined()

    useEditorStore.getState().undo()

    expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips)
      .toEqual(originalVideoClips)
  })

  it('reports missing selections without changing the project', () => {
    resetStore()
    const project = useEditorStore.getState().project
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().splitSelectedClip()

    let state = useEditorStore.getState()
    expect(state.project).toBe(project)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.status).toBe('请先选择要分割的片段')
    expect(state.statusTone).toBe('normal')

    useEditorStore.getState().selectClip('missing-clip')
    useEditorStore.getState().splitSelectedClip()

    state = useEditorStore.getState()
    expect(state.project).toBe(project)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.selectedClipId).toBeUndefined()
    expect(state.status).toBe('片段不存在')
    expect(state.statusTone).toBe('normal')
  })

  it.each([
    ['the exact start', 0],
    ['the exact end', 6000],
    ['a fractional time that rounds to the start', 0.4],
    ['a fractional time that rounds to the end', 5999.6]
  ])('does not split at %s', (_case, currentTimeMs) => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))
    const clip = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0]
    useEditorStore.getState().selectClip(clip.id)
    useEditorStore.getState().setCurrentTime(currentTimeMs)
    const project = useEditorStore.getState().project
    const undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().splitSelectedClip()

    const state = useEditorStore.getState()
    expect(state.project).toBe(project)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.status).toBe('请将播放头移动到片段内部')
    expect(state.statusTone).toBe('error')
  })

  it('does not split a locked clip or a clip on a locked track', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))
    const videoTrack = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!
    const clipId = videoTrack.clips[0].id
    useEditorStore.getState().toggleClipLock(clipId)
    useEditorStore.getState().selectClip(clipId)
    useEditorStore.getState().setCurrentTime(2500)
    let project = useEditorStore.getState().project
    let undoCount = useEditorStore.getState().undoStack.length

    useEditorStore.getState().splitSelectedClip()

    let state = useEditorStore.getState()
    expect(state.project).toBe(project)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.status).toBe('片段已锁定，无法分割')
    expect(state.statusTone).toBe('error')

    useEditorStore.getState().toggleClipLock(clipId)
    useEditorStore.getState().toggleTrackLock(videoTrack.id)
    project = useEditorStore.getState().project
    undoCount = useEditorStore.getState().undoStack.length
    useEditorStore.getState().splitSelectedClip()

    state = useEditorStore.getState()
    expect(state.project).toBe(project)
    expect(state.undoStack).toHaveLength(undoCount)
    expect(state.status).toBe('轨道已锁定，无法分割片段')
    expect(state.statusTone).toBe('error')
  })

  it('ripples later clips left when deleting the selected timeline clip', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 2000))
    useEditorStore.getState().addMedia(media('video-3', 'c.mp4', 'video', 3000))

    const clipToDelete = useEditorStore.getState().project.tracks
      .find((track) => track.kind === 'video')!
      .clips[1]
    useEditorStore.getState().selectClip(clipToDelete.id)

    useEditorStore.getState().deleteSelectedClip()

    const state = useEditorStore.getState()
    const videoClips = state.project.tracks.find((track) => track.kind === 'video')!.clips
    expect(videoClips.map((clip) => ({
      mediaId: clip.mediaId,
      timelineStartMs: clip.timelineStartMs,
      timelineEndMs: clip.timelineEndMs
    }))).toEqual([
      { mediaId: 'video-1', timelineStartMs: 0, timelineEndMs: 1000 },
      { mediaId: 'video-3', timelineStartMs: 1000, timelineEndMs: 4000 }
    ])
    expect(getTimelineExportSegmentsFromProject(state.project)).toEqual([
      { inputPath: 'a.mp4', startMs: 0, endMs: 1000 },
      { inputPath: 'c.mp4', startMs: 0, endMs: 3000 }
    ])
    expect(state.selectedClipId).toBeUndefined()
    expect(state.status).toBe('已删除片段')
  })

  it('does not delete a locked selected clip', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 1000))

    const clipId = useEditorStore.getState().project.tracks
      .find((track) => track.kind === 'video')!
      .clips[0]
      .id
    useEditorStore.getState().toggleClipLock(clipId)
    useEditorStore.getState().selectClip(clipId)

    useEditorStore.getState().deleteSelectedClip()

    const state = useEditorStore.getState()
    expect(state.project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(2)
    expect(state.project.tracks.find((track) => track.kind === 'video')!.clips[0].locked).toBe(true)
    expect(state.status).toBe('片段已锁定，无法删除')
  })

  it('does not delete clips from a locked track', () => {
    resetStore()
    useEditorStore.getState().addMedia(media('video-1', 'a.mp4', 'video', 1000))
    useEditorStore.getState().addMedia(media('video-2', 'b.mp4', 'video', 1000))

    const videoTrack = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!
    useEditorStore.getState().toggleTrackLock(videoTrack.id)
    useEditorStore.getState().selectClip(videoTrack.clips[0].id)

    useEditorStore.getState().deleteSelectedClip()

    const state = useEditorStore.getState()
    const lockedTrack = state.project.tracks.find((track) => track.kind === 'video')!
    expect(lockedTrack.locked).toBe(true)
    expect(lockedTrack.clips).toHaveLength(2)
    expect(state.status).toBe('轨道已锁定，无法删除片段')
  })

  it('adds highlight, issue, and chapter markers at the current timeline time', () => {
    resetStore()

    useEditorStore.getState().setCurrentTime(1200)
    useEditorStore.getState().addTimelineMarker('highlight')
    useEditorStore.getState().setCurrentTime(2400)
    useEditorStore.getState().addTimelineMarker('issue')
    useEditorStore.getState().setCurrentTime(3600)
    useEditorStore.getState().addTimelineMarker('chapter')

    const state = useEditorStore.getState()
    expect(state.project.markers.map((marker) => ({
      kind: marker.kind,
      label: marker.label,
      timeMs: marker.timeMs
    }))).toEqual([
      { kind: 'highlight', label: '高光', timeMs: 1200 },
      { kind: 'issue', label: '问题段', timeMs: 2400 },
      { kind: 'chapter', label: '章节', timeMs: 3600 }
    ])
    expect(state.status).toBe('已添加章节标记')
  })

  it('supports named multi-step undo and redo', () => {
    resetStore()

    useEditorStore.getState().setOutputAspectRatio('16:9')
    useEditorStore.getState().setTransitionKind('fade')

    useEditorStore.getState().undo()
    let state = useEditorStore.getState()
    expect(state.project.outputSettings.aspectRatio).toBe('16:9')
    expect(state.project.outputSettings.transitionKind).toBe('cut')
    expect(state.status).toBe('已撤销：切换转场')

    useEditorStore.getState().undo()
    state = useEditorStore.getState()
    expect(state.project.outputSettings.aspectRatio).toBe('9:16')
    expect(state.project.outputSettings.transitionKind).toBe('cut')
    expect(state.status).toBe('已撤销：切换输出比例')

    useEditorStore.getState().redo()
    state = useEditorStore.getState()
    expect(state.project.outputSettings.aspectRatio).toBe('16:9')
    expect(state.project.outputSettings.transitionKind).toBe('cut')
    expect(state.status).toBe('已重做：切换输出比例')

    useEditorStore.getState().setSubtitlesEnabled(false)
    expect(useEditorStore.getState().redoStack).toHaveLength(0)
  })
})

function resetStore(): void {
  useEditorStore.getState().setProject(createEmptyProject('Store Test'))
}

function media(id: string, path: string, kind: MediaAsset['kind'], durationMs?: number): MediaAsset {
  return {
    id,
    path,
    kind,
    durationMs
  }
}

function productClip(id: string, status: ProductClip['status']): ProductClip {
  return {
    id,
    name: id,
    title: id,
    reason: 'test',
    sourceRecommendationId: `${id}-rec`,
    status,
    startMs: 1000,
    endMs: 3000
  }
}

function knowledgeCreatorProject(): ProjectFile {
  const project = createEmptyProject('Knowledge creator store test')
  const style: SubtitleStyle = {
    fontFamily: 'Inter',
    fontSize: 42,
    color: '#ffffff',
    position: 'bottom'
  }

  const baseProject: ProjectFile = {
    ...project,
    media: [
      {
        id: 'media-1',
        path: 'C:/media/source.mp4',
        originalPath: 'C:/camera/source.mov',
        kind: 'video',
        durationMs: 12_000,
        width: 1920,
        height: 1080,
        fps: 30,
        workingFiles: {
          normalizedPath: 'C:/work/source-normalized.mp4',
          thumbnailPath: 'C:/thumbs/source.jpg'
        }
      },
      {
        id: 'audio-1',
        path: 'C:/media/voice.wav',
        kind: 'audio',
        durationMs: 4000
      }
    ],
    tracks: [
      {
        id: 'video-track',
        kind: 'video',
        name: '视频轨',
        clips: [
          {
            id: 'original-video-clip',
            mediaId: 'media-1',
            trackId: 'video-track',
            sourceStartMs: 0,
            sourceEndMs: 10_000,
            timelineStartMs: 0,
            timelineEndMs: 10_000
          }
        ]
      },
      {
        id: 'audio-track',
        kind: 'audio',
        name: '音频轨',
        clips: [
          {
            id: 'audio-clip-1',
            mediaId: 'audio-1',
            trackId: 'audio-track',
            sourceStartMs: 0,
            sourceEndMs: 4000,
            timelineStartMs: 0,
            timelineEndMs: 4000
          }
        ]
      }
    ],
    subtitles: [
      {
        id: 'subtitle-track-1',
        name: 'Transcript',
        language: 'zh-CN',
        style,
        cues: [
          cueWithWords('cue-1', 1000, 4000, 'Opening claim', [
            { id: 'word-1', text: 'Opening', startMs: 1000, endMs: 2000 },
            { id: 'word-2', text: 'claim', startMs: 2000, endMs: 4000 }
          ]),
          cueWithWords('cue-2', 4500, 9000, 'Evidence body', [
            { id: 'word-3', text: 'Evidence', startMs: 4500, endMs: 6500 },
            { id: 'word-4', text: 'body', startMs: 6500, endMs: 9000 }
          ])
        ]
      }
    ],
    speakers: [
      { id: 'speaker-1', name: 'Speaker One', cueCount: 2 }
    ]
  }

  const versions: KnowledgeCreatorVersions = {
    generationId: 'generation-1',
    sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(baseProject),
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    factTrunk: [
      {
        id: 'fact-1',
        cueIds: ['cue-1'],
        sourceRanges: [{ startMs: 1000, endMs: 4000 }],
        sourceText: 'Opening claim',
        role: 'hook',
        verification: 'transcript-grounded-unverified'
      },
      {
        id: 'fact-2',
        cueIds: ['cue-2'],
        sourceRanges: [{ startMs: 4500, endMs: 9000 }],
        sourceText: 'Evidence body',
        role: 'evidence',
        verification: 'transcript-grounded-unverified'
      }
    ],
    mainPlan: {
      id: 'main-plan',
      kind: 'main',
      targetDurationMs: 9000,
      factIds: ['fact-1', 'fact-2'],
      estimatedDurationMs: 9000,
      timelineItems: [
        {
          id: 'preview-item-1',
          factId: 'fact-1',
          mediaId: 'media-1',
          sourceStartMs: 1000,
          sourceEndMs: 5000,
          timelineStartMs: 0,
          timelineEndMs: 4000,
          cueIds: ['cue-1']
        },
        {
          id: 'preview-item-2',
          factId: 'fact-2',
          mediaId: 'media-1',
          sourceStartMs: 5000,
          sourceEndMs: 10_000,
          timelineStartMs: 4000,
          timelineEndMs: 9000,
          cueIds: ['cue-2']
        }
      ]
    },
    shortPlan: {
      id: 'short-plan',
      kind: 'short',
      targetDurationMs: 4000,
      factIds: ['fact-1'],
      estimatedDurationMs: 4000,
      timelineItems: [
        {
          id: 'short-preview-item-1',
          factId: 'fact-1',
          mediaId: 'media-1',
          sourceStartMs: 1000,
          sourceEndMs: 5000,
          timelineStartMs: 0,
          timelineEndMs: 4000,
          cueIds: ['cue-1']
        }
      ]
    },
    evidence: [
      {
        factId: 'fact-1',
        decision: 'include',
        reason: 'Strong opening',
        cueIds: ['cue-1']
      }
    ],
    warnings: []
  }

  return {
    ...baseProject,
    knowledgeCreatorVersions: versions
  }
}

function cueWithWords(
  id: string,
  startMs: number,
  endMs: number,
  text: string,
  words: NonNullable<SubtitleCue['words']>
): SubtitleCue {
  return {
    id,
    startMs,
    endMs,
    text,
    speakerId: 'speaker-1',
    speakerName: 'Speaker One',
    words
  }
}
