import { useEffect, useMemo, useRef, useState } from 'react'
import { builtInAnalysisModules, createAnalysisRegistry } from '@shared/analysis-plugins'
import { buildAudioDuckingAutomation } from '@shared/audio-analysis'
import { defaultClipSettings } from '@shared/clip-advisor'
import { reviewFinishedEdit, type FinishedEditReviewIssue } from '@shared/finished-edit-review'
import { toFriendlyError } from '@shared/friendly-error'
import { sortMediaAssets } from '@shared/media-ingest'
import { buildBatchTransitions, buildExportJobs, buildExportPreflight, getPerformanceEncodingPreset } from '@shared/output-settings'
import { createEmptyProject } from '@shared/project/create-project'
import { evaluateKnowledgeCreatorPlanStatus } from '@shared/knowledge-creator-editing'
import { buildSmartEditSegmentEvidence } from '@shared/smart-edit-segment-evidence'
import {
  buildNarrativeArc,
  compareRoughCutPlans,
  matchBrollForSegment,
  scoreFinishedVideo,
  scoreHighlights,
  selectCoverFrame,
  suggestTitles,
  type SmartEditSegment
} from '@shared/smart-editing'
import { serializeSrt } from '@shared/subtitles/srt'
import { createSerialTaskQueue } from '@shared/task-queue'
import { isTaskCanceledError } from '@shared/task-cancellation'
import { buildTimelinePlaybackProgram, type TransportCommand, type TransportCommandPayload } from '@shared/timeline-playback'
import type { CameraAngle } from '@shared/talking-head-analysis'
import type { AiRecommendation, KnowledgeCreatorVersionKind, MediaAsset, MediaKind, ProductClip, ProjectAudioAnalysis, ProjectFile, ProjectSmartEditMode, ProjectSmartEditResult, SubtitleCue, SubtitleTrack, TransitionKind } from '@shared/types'
import { AiRecommendationsPanel } from './components/AiRecommendationsPanel'
import { AudioAnalysisPanel } from './components/AudioAnalysisPanel'
import { ClipAdvisorPanel } from './components/ClipAdvisorPanel'
import { InspectorDock, type InspectorTab } from './components/InspectorDock'
import { KnowledgeCreatorPanel } from './components/KnowledgeCreatorPanel'
import { PreviewWorkspace } from './components/PreviewWorkspace'
import { ProductClipList } from './components/ProductClipList'
import { ProjectPanel } from './components/ProjectPanel'
import { ReviewCommandLayout, type WorkspaceDrawer } from './components/ReviewCommandLayout'
import { SmartEditPanel, type SmartEditPanelBrollMatch, type SmartEditPanelResult } from './components/SmartEditPanel'
import { StatusBar } from './components/StatusBar'
import { SubtitleEditor } from './components/SubtitleEditor'
import { TaskCenter } from './components/TaskCenter'
import { Timeline, type TimelineEffect } from './components/Timeline'
import { Toolbar } from './components/Toolbar'
import {
  defaultSubtitleStyle,
  getActiveMedia,
  getKeepSegmentsFromProject,
  getProjectDuration,
  getTimelineAudioSegmentsFromProject,
  getTimelineExportSegmentsFromProject,
  useEditorStore
} from './store/editor-store'

const editorTaskQueue = createSerialTaskQueue()
const analysisRegistry = createAnalysisRegistry(builtInAnalysisModules)

type ExportTarget = 'timeline' | 'product-clips'

interface FinishedReviewExportAutoFix {
  project: ProjectFile
  messages: string[]
  smartEditChanged: boolean
  subtitlesChanged: boolean
}

export default function App(): JSX.Element {
  const {
    project,
    projectPath,
    activeMediaId,
    suggestions,
    recommendations,
    exceedsMaxCutRatio,
    selectedClipId,
    currentTimeMs,
    busy,
    status,
    statusTone,
    analysisState,
    tasks,
    rejectedRecommendationIds,
    undoStack,
    redoStack,
    knowledgeCreatorPreview,
    startTask,
    appendTaskLog,
    markTaskRunning,
    markTaskCanceling,
    markTaskCanceled,
    updateTaskStep,
    completeTask,
    failTask,
    recordTelemetry,
    setBusy,
    setError,
    setStatus,
    addMedia,
    setProject,
    setProjectPath,
    setActiveMedia,
    setTemplate,
    setOutputAspectRatio,
    toggleOutputAspectRatio,
    setPlatformPreset,
    setPerformanceMode,
    setSafeFrameEnabled,
    setTransitionKind,
    setSubtitlesEnabled,
    recordExportHistory,
    setMulticamSpeakerCamera,
    setMulticamWideCamera,
    setMediaThumbnail,
    setAudioAnalysisResult,
    setSuggestionsFromSilence,
    generateRecommendations,
    setSmartEditResult,
    applySmartEditPlan,
    rejectRecommendation,
    applySuggestions,
    addProductClip,
    removeProductClip,
    setProductClipStatus,
    setSubtitleCues,
    updateSubtitleCue,
    deleteSubtitleCue,
    deleteSubtitleWord,
    cleanSubtitleFillers,
    compressLongPauses,
    detectSpeechIssues,
    detectSpeakers,
    renameSpeaker,
    applyMulticamSwitches,
    splitSelectedClip,
    deleteSelectedClip,
    toggleClipLock,
    toggleTrackLock,
    addTimelineMarker,
    selectClip,
    setCurrentTime,
    setAnalysisState,
    setSmartEditMode,
    setKnowledgeCreatorPreview,
    clearKnowledgeCreatorPreview,
    generateKnowledgeCreatorDraft,
    applyKnowledgeCreatorCommand,
    applyKnowledgeCreatorPlan,
    undo,
    redo
  } = useEditorStore()

  const [previewClipId, setPreviewClipId] = useState<string | null>(null)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [autoSaveStatus, setAutoSaveStatus] = useState('自动保存：等待首次保存')
  const [transportCommand, setTransportCommand] = useState<TransportCommand>()
  const [activeInspectorTab, setActiveInspectorTab] = useState<InspectorTab>('ai')
  const [activeWorkspaceDrawer, setActiveWorkspaceDrawer] = useState<WorkspaceDrawer>(null)
  const [workspaceMode, setWorkspaceMode] = useState<'standard' | 'knowledge'>('standard')
  const [activeKnowledgeVersion, setActiveKnowledgeVersion] = useState<KnowledgeCreatorVersionKind>('short')
  const [outputTrayExpanded, setOutputTrayExpanded] = useState(false)
  const canceledTaskIds = useRef(new Set<string>())
  const transportCommandIdRef = useRef(0)

  const activeMedia = getActiveMedia(project, activeMediaId)
  const previewClip = useMemo(
    () => project.productClips.find((clip) => clip.id === previewClipId) ?? null,
    [previewClipId, project.productClips]
  )
  const subtitleTrack = project.subtitles[0]
  const hasMedia = Boolean(activeMedia)
  const hasProductClips = project.productClips.length > 0
  const completedProductClipCount = project.productClips.filter((clip) => clip.status === 'done').length
  const appliedRecommendationIds = project.productClips.map((clip) => clip.sourceRecommendationId)
  const projectTimelineDurationMs = getProjectDuration(project)
  const timelineDurationMs = Math.max(
    projectTimelineDurationMs > 0 ? projectTimelineDurationMs : activeMedia?.durationMs ?? 0,
    getSubtitleDuration(project.subtitles)
  )
  const playbackProgram = useMemo(() => buildTimelinePlaybackProgram(project), [project])
  const timelineEffects = buildTimelineEffects(project)
  const knowledgePlanStatus = evaluateKnowledgeCreatorPlanStatus(project)
  const renderedPlaybackProgram = knowledgeCreatorPreview?.playbackProgram ?? playbackProgram
  const renderedTimelineDurationMs = knowledgeCreatorPreview?.durationMs ?? timelineDurationMs
  const renderedTracks = knowledgeCreatorPreview?.tracks ?? project.tracks
  const renderedSubtitleTracks = knowledgeCreatorPreview?.subtitleTracks ?? project.subtitles
  const renderedTimelineEffects = knowledgeCreatorPreview ? [] : timelineEffects
  const smartEditPanelResult = buildSmartEditPanelResult(project, recommendations, activeMediaId)
  const autoMulticamCameras = buildAutoMulticamCameras(project)
  const canApplyMulticam = project.speakers.length > 0 && autoMulticamCameras.length >= 2

  useEffect(() => {
    if (!projectPath) {
      setAutoSaveStatus('自动保存：等待首次保存')
      return
    }

    setAutoSaveStatus('自动保存：等待变更')
    const timer = window.setTimeout(() => {
      setAutoSaveStatus('自动保存中...')
      api().saveProject({ project, path: projectPath })
        .then((result) => {
          setAutoSaveStatus(result.canceled ? '自动保存：未保存' : '自动保存：已保存')
        })
        .catch(() => {
          setAutoSaveStatus('自动保存：失败')
        })
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [project, projectPath])

  useEffect(() => {
    setWorkspaceMode('standard')
    setActiveKnowledgeVersion(project.knowledgeCreatorVersions?.appliedPlan ?? 'short')
  }, [project.name, project.createdAt])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveProject()
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void loadProject()
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'e') {
        event.preventDefault()
        void exportVideo('timeline')
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'b' && !isEditableTarget(event.target)) {
        event.preventDefault()
        splitSelectedClip()
        return
      }
      if (event.ctrlKey && (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))) {
        event.preventDefault()
        redo()
        return
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        undo()
        return
      }
      if (!isEditableTarget(event.target) && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat) {
        const key = event.key.toLowerCase()
        if (event.key === ' ') {
          sendTransportCommand({ type: 'toggle-play' })
        } else if (key === 'j') {
          sendTransportCommand({ type: 'shuttle-reverse' })
        } else if (key === 'k') {
          sendTransportCommand({ type: 'pause' })
        } else if (key === 'l') {
          sendTransportCommand({ type: 'shuttle-forward' })
        } else if (event.key === 'ArrowLeft') {
          sendTransportCommand({ type: 'step-frame', direction: -1 })
        } else if (event.key === 'ArrowRight') {
          sendTransportCommand({ type: 'step-frame', direction: 1 })
        } else {
          return
        }
        event.preventDefault()
        return
      }
      if (event.key === 'Delete' && !isEditableTarget(event.target)) {
        deleteSelectedClip()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    const api = window.videoEditor
    if (!api?.onMenuAction) {
      return
    }

    return api.onMenuAction((action) => {
      if (action === 'project:new') {
        setProject(createEmptyProject('未命名项目'))
        setStatus('已创建新项目', 'success')
      } else if (action === 'project:open') {
        void loadProject()
      } else if (action === 'project:save') {
        void saveProject()
      } else if (action === 'project:save-as') {
        void saveProject(true)
      } else if (action === 'media:import') {
        void importMedia()
      } else if (action === 'video:export') {
        void exportVideo('timeline')
      } else if (action === 'edit:undo') {
        undo()
      } else if (action === 'edit:redo') {
        redo()
      } else if (action === 'edit:delete') {
        deleteSelectedClip()
      } else if (action === 'help:shortcuts') {
        setStatus('快捷键：Ctrl+O 打开，Ctrl+S 保存，Ctrl+E 导出时间线，Ctrl+B 分割，Space 播放/暂停，J/L 快退/快进，←/→ 逐帧，Ctrl+Z 撤销，Ctrl+Y 重做', 'normal')
      } else if (action === 'help:about') {
        setStatus('自动剪辑工具 MVP：AI 推荐片段、字幕和竖屏导出工作台', 'normal')
      } else {
        setStatus('该功能暂未开放', 'normal')
      }
    })
  })

  async function runTask(label: string, task: (taskId?: string) => Promise<void>, options: { tracked?: boolean } = {}): Promise<void> {
    const taskStatus = editorTaskQueue.isIdle() ? 'running' : 'queued'
    const taskId = options.tracked === false
      ? undefined
      : startTask({ label, status: taskStatus, steps: [{ id: 'main', label }] })
    if (taskId) {
      appendTaskLog(taskId, taskStatus === 'queued' ? '任务已排队' : '任务已创建')
    }
    setBusy(true, label)
    setError(undefined)
    try {
      await editorTaskQueue.enqueue(async () => {
        if (taskId && canceledTaskIds.current.has(taskId)) {
          markTaskCanceled(taskId)
          return
        }
        if (taskId) {
          markTaskRunning(taskId)
          appendTaskLog(taskId, '任务开始执行')
        }
        await task(taskId)
        if (taskId) {
          appendTaskLog(taskId, '任务完成')
          completeTask(taskId)
        }
      })
    } catch (taskError) {
      if (isTaskCanceledError(taskError)) {
        if (taskId) {
          appendTaskLog(taskId, '任务已取消', 'warn')
          markTaskCanceled(taskId)
        }
        setStatus('任务已取消', 'normal')
        return
      }

      if (taskId) {
        appendTaskLog(taskId, toFriendlyError(taskError), 'error')
        failTask(taskId, taskError)
      }
      recordTelemetry('task_failed', { label })
      setError(taskError)
    } finally {
      if (taskId) {
        canceledTaskIds.current.delete(taskId)
      }
      if (editorTaskQueue.isIdle()) {
        setBusy(false)
      }
    }
  }

  async function cancelTask(taskId: string): Promise<void> {
    canceledTaskIds.current.add(taskId)
    markTaskCanceling(taskId)
    appendTaskLog(taskId, '收到取消请求', 'warn')
    setStatus('正在取消任务...', 'processing')

    try {
      const result = await api().cancelTask(taskId)
      if (!result.canceled) {
        markTaskCanceled(taskId)
        setStatus('任务已取消', 'normal')
      }
    } catch {
      markTaskCanceled(taskId)
      setStatus('任务已取消', 'normal')
    }
  }

  function api(): Window['videoEditor'] {
    if (!window.videoEditor) {
      throw new Error('window.videoEditor is not initialized')
    }
    return window.videoEditor
  }

  function sendTransportCommand(payload: TransportCommandPayload): void {
    setPreviewClipId(null)
    transportCommandIdRef.current += 1
    setTransportCommand({ ...payload, id: transportCommandIdRef.current })
  }

  function seekTimeline(timeMs: number): void {
    setCurrentTime(timeMs)
    sendTransportCommand({ type: 'seek', timeMs })
  }

  async function importMedia(kind?: MediaKind): Promise<void> {
    await runTask('正在导入素材', async () => {
      const opened = await api().openMedia({ kind })
      if (opened.canceled) {
        setStatus('未导入素材', 'normal')
        return
      }

      const taskId = startTask({
        label: '导入素材',
        steps: [
          { id: 'open', label: '选择素材' },
          ...opened.paths.flatMap((path, index) => [
            { id: probeStepId(index), label: `探测 ${fileNameFromPath(path)}` },
            { id: normalizeStepId(index), label: `预处理 ${fileNameFromPath(path)}` }
          ])
        ]
      })
      appendTaskLog(taskId, `选择了 ${opened.paths.length} 个素材`)
      updateTaskStep(taskId, 'open', 'done')

      const importedMedia: MediaAsset[] = []
      for (const [index, path] of opened.paths.entries()) {
        setStatus(`正在读取 ${fileNameFromPath(path)}...`, 'processing')
        appendTaskLog(taskId, `开始探测 ${fileNameFromPath(path)}`)
        updateTaskStep(taskId, probeStepId(index), 'running')
        const media = await api().probeMedia(path)
        appendTaskLog(taskId, `探测完成 ${fileNameFromPath(path)}`)
        updateTaskStep(taskId, probeStepId(index), 'done')
        importedMedia.push(await normalizeImportedMedia(media, taskId, normalizeStepId(index)))
      }

      const sortedMedia = sortMediaAssets(importedMedia)
      for (const media of sortedMedia) {
        addMedia(media)
      }

      const failedCount = sortedMedia.filter((media) => media.ingestStatus === 'failed').length
      const normalizedCount = sortedMedia.filter((media) => media.ingestStatus === 'normalized').length
      recordTelemetry('media_imported', {
        mediaCount: sortedMedia.length,
        videoCount: sortedMedia.filter((media) => media.kind === 'video').length,
        audioCount: sortedMedia.filter((media) => media.kind === 'audio').length,
        imageCount: sortedMedia.filter((media) => media.kind === 'image').length
      })
      if (failedCount > 0) {
        appendTaskLog(taskId, `${failedCount} 个素材预处理失败`, 'warn')
        failTask(taskId, `${failedCount} 个素材预处理失败`)
        setStatus(`已导入 ${sortedMedia.length} 个素材，${failedCount} 个预处理失败`, 'error')
      } else if (normalizedCount > 0) {
        completeTask(taskId)
        setStatus(`已导入 ${sortedMedia.length} 个素材，已预处理 ${normalizedCount} 个`, 'success')
      } else {
        completeTask(taskId)
      }
    }, { tracked: false })
  }

  async function normalizeImportedMedia(media: MediaAsset, taskId?: string, stepId?: string): Promise<MediaAsset> {
    if (media.kind === 'image') {
      if (taskId && stepId) {
        updateTaskStep(taskId, stepId, 'done')
      }
      return media
    }

    setStatus(`正在预处理 ${fileNameFromPath(media.path)}...`, 'processing')
      if (taskId && stepId) {
        updateTaskStep(taskId, stepId, 'running')
        appendTaskLog(taskId, `开始预处理 ${fileNameFromPath(media.path)}`)
      }

    try {
      const normalized = await api().normalizeMedia({ asset: media, frameRate: 30, taskId })
      if (taskId && stepId) {
        updateTaskStep(taskId, stepId, 'done')
        appendTaskLog(taskId, `预处理完成 ${fileNameFromPath(media.path)}`)
      }
      return normalized
    } catch (error) {
      if (isTaskCanceledError(error)) {
        if (taskId) {
          markTaskCanceled(taskId)
        }
        throw error
      }

      if (taskId && stepId) {
        updateTaskStep(taskId, stepId, 'failed')
        appendTaskLog(taskId, `预处理失败 ${fileNameFromPath(media.path)}`, 'warn')
      }
      return {
        ...media,
        originalPath: media.originalPath ?? media.path,
        workingFiles: media.workingFiles ?? {},
        ingestStatus: 'failed'
      }
    }
  }

  async function analyzeSilence(): Promise<void> {
    await runTask('正在分析', async (taskId) => {
      if (!activeMedia?.path || !activeMedia.durationMs || (activeMedia.kind !== 'video' && activeMedia.kind !== 'audio')) {
        throw new Error('请先导入视频或音频')
      }
      const analysisModules = analysisRegistry.listForMedia(activeMedia.kind)
      const enabledModuleIds = new Set(analysisModules.map((module) => module.id))
      appendTaskLog(taskId ?? '', `分析模块：${analysisModules.map((module) => module.displayName).join('、')}`)
      recordTelemetry('analysis_started', { modules: analysisModules.map((module) => module.id).join(',') })

      setAnalysisState('analyzing')
      setStatus(activeMedia.kind === 'audio' ? '正在分析音频...' : '正在检测静音和镜头边界...', 'processing')
      const [silenceRanges, sceneBoundaries, audioAnalysis] = await Promise.all([
        enabledModuleIds.has('silence')
          ? api().detectSilence({
              inputPath: activeMedia.path,
              settings: defaultClipSettings,
              taskId
            })
          : Promise.resolve([]),
        enabledModuleIds.has('scene-boundaries')
          ? api().detectSceneBoundaries({ inputPath: activeMedia.path, taskId })
          : Promise.resolve([]),
        api().analyzeAudio({ inputPath: activeMedia.path, taskId })
      ])
      const projectAudioAnalysis = {
        ...audioAnalysis,
        lowEnergyRanges: silenceRanges,
        duckingAutomation: buildAudioDuckingAutomation(subtitleTrack?.cues ?? [], { reductionDb: -10, fadeMs: 160 })
      }
      setAudioAnalysisResult(projectAudioAnalysis)
      const silencePlan = setSuggestionsFromSilence(activeMedia.durationMs, silenceRanges, sceneBoundaries)

      const hasSubtitles = subtitleTrack?.cues && subtitleTrack.cues.length > 0
      if (!hasSubtitles) {
        setAnalysisState('done')
        setStatus(`已生成 ${silencePlan.suggestions.length} 条静音剪辑建议，拆分为 ${silencePlan.keepSegments.length} 个镜头段`, 'success')
        return
      }

      // 字幕质量检查
      const cues = subtitleTrack.cues
      const durationSec = activeMedia.durationMs / 1000

      // 检查 1: 字幕条数是否过少（每 8 秒至少 1 条）
      const minCues = Math.max(1, Math.floor(durationSec / 8))
      if (cues.length < minCues && durationSec > 10) {
        setStatus('字幕质量较低，请重新识别或导入 SRT', 'error')
        return
      }

      // 检查 2: 是否有超过 10 秒的字幕段
      const hasVeryLongCue = cues.some(c => (c.endMs - c.startMs) > 10000)
      if (hasVeryLongCue) {
        setStatus('字幕质量较低，存在超过 10 秒的字幕段', 'error')
        return
      }

      // 检查 3: 每秒字符数是否异常（正常中文约 2-4 字/秒）
      const totalChars = cues.reduce((sum, c) => sum + c.text.length, 0)
      const charsPerSecond = totalChars / durationSec
      if (charsPerSecond > 8) {
        setStatus('字幕质量较低，可能存在重复或识别错误', 'error')
        return
      }

      // 检查 4: 字幕总字数是否过少
      if (totalChars < 10 && durationSec > 10) {
        setStatus('字幕质量较低，内容过少', 'error')
        return
      }

      setStatus('正在分析字幕内容...', 'processing')

      // 基于字幕生成推荐片段
      const smartRecommendations = generateRecommendations(activeMedia.durationMs)
      if (smartRecommendations.length > 0) {
        setSmartEditResult(buildSmartEditResultFromRecommendations({
          recommendations: smartRecommendations,
          cues,
          mode: project.smartEdit.mode,
          topic: project.name,
          durationMs: activeMedia.durationMs,
          audioAnalysis: projectAudioAnalysis
        }))
        setStatus(`已生成 ${smartRecommendations.length} 条剪辑建议和智能成片方案`, 'success')
      }
    })
  }

  async function transcribe(): Promise<void> {
    // 如果已有字幕，提示用户确认重新识别
    const hasSubtitles = subtitleTrack?.cues && subtitleTrack.cues.length > 0
    if (hasSubtitles) {
      const confirmed = window.confirm('当前已有字幕，是否重新识别？\n\n确认后将清空现有字幕、AI 建议和成品片段。')
      if (!confirmed) {
        return
      }
      // 清空旧数据
      setSubtitleCues([])
      // 清空 AI 建议
      useEditorStore.getState().setAnalysisState('idle')
    }

    await runTask('正在生成字幕', async (taskId) => {
      if (!activeMedia?.path) {
        throw new Error('请先导入视频')
      }

      setStatus('正在检查语音识别引擎...', 'processing')
      const whisperStatus = await api().getWhisperStatus()

      if (!whisperStatus.ready) {
        const errorMsg = whisperStatus.message || '语音识别引擎未就绪'
        throw new Error(`${errorMsg}\n\n建议：\n1. 安装 faster-whisper: pip install faster-whisper\n2. 或配置 whisper.cpp\n3. 或导入 SRT 字幕文件`)
      }

      setStatus(`正在提取音频并使用 ${whisperStatus.engine} 识别...`, 'processing')
      const result = await api().transcribe({ mediaPath: activeMedia.path, taskId })

      // 构建识别信息
      const engineInfo = result.engine || whisperStatus.engine

      // 处理质量结果
      if (result.quality === 'poor') {
        setStatus(`字幕识别完成，但质量较低：${result.qualityMessage || '建议重新识别或导入 SRT'} [${engineInfo}]`, 'error')
      } else if (result.quality === 'low') {
        setStatus(`字幕识别完成，但质量较低：${result.qualityMessage || '建议重新识别或导入 SRT'} [${engineInfo}]`, 'normal')
      } else {
        setStatus(`字幕识别完成：共 ${result.cues.length} 条 [${engineInfo}]`, 'success')
      }

      setSubtitleCues(result.cues)
    })
  }

  async function importSrt(): Promise<void> {
    await runTask('正在导入字幕', async () => {
      const result = await api().importSrt()
      if (!result.canceled && result.cues) {
        setSubtitleCues(result.cues)
      }
    })
  }

  async function exportSrt(): Promise<void> {
    await runTask('正在导出字幕', async () => {
      if (!subtitleTrack?.cues.length) {
        throw new Error('暂无字幕')
      }
      await api().exportSrt({ cues: subtitleTrack.cues })
      setStatus('字幕导出完成', 'success')
    })
  }

  async function generateThumbnail(mediaId: string): Promise<void> {
    await runTask('正在生成封面', async (taskId) => {
      const media = project.media.find((item) => item.id === mediaId)
      if (!media || media.kind !== 'video') {
        throw new Error('请先选择视频素材')
      }

      const result = await api().extractThumbnail({ inputPath: media.path, taskId })
      setMediaThumbnail(media.id, result.outputPath)
    })
  }

  async function saveProject(forcePicker = false): Promise<void> {
    await runTask('正在保存项目', async () => {
      if (project.media.length === 0 && project.productClips.length === 0 && project.subtitles.length === 0) {
        setStatus('请先导入素材或创建项目', 'error')
        return
      }

      const result = await api().saveProject({ project, path: forcePicker ? undefined : projectPath })
      if (!result.canceled && result.path) {
        setProjectPath(result.path)
        setStatus('项目已保存', 'success')
      }
    })
  }

  async function loadProject(): Promise<void> {
    await runTask('正在打开项目', async () => {
      const result = await api().loadProject()
      if (result.canceled || !result.project) {
        return
      }
      setProject(result.project, result.path)
      if (result.missingMedia.length > 0) {
        const suffix = result.migrationPlan?.riskLevel === 'high' ? '；建议先重新定位素材后检查时间线' : ''
        setError(`缺失媒体：${result.missingMedia.join(', ')}${suffix}`)
      } else if (result.migrationPlan?.riskLevel === 'medium') {
        setStatus('旧版本项目已兼容导入，建议另存备份并检查时间线', 'normal')
      }
    })
  }

  async function exportVideo(target: ExportTarget): Promise<void> {
    await runTask('正在导出', async (taskId) => {
      if (!activeMedia?.path) {
        throw new Error('请先导入视频')
      }

      const autoFix = autoFixFinishedReviewBlockersForExport(project, activeMedia)
      const projectForExport = autoFix.project
      if (autoFix.smartEditChanged) {
        setSmartEditResult({
          highlightScores: projectForExport.smartEdit.highlightScores,
          narrativeArc: projectForExport.smartEdit.narrativeArc,
          titleSuggestions: projectForExport.smartEdit.titleSuggestions,
          selectedCoverFrameMs: projectForExport.smartEdit.selectedCoverFrameMs,
          roughCutPlans: projectForExport.smartEdit.roughCutPlans,
          qualityScore: projectForExport.smartEdit.qualityScore
        })
      }
      if (autoFix.subtitlesChanged) {
        setSubtitlesEnabled(projectForExport.outputSettings.subtitlesEnabled)
      }
      for (const message of autoFix.messages) {
        appendTaskLog(taskId ?? '', message)
      }

      const completedProductClips = projectForExport.productClips.filter((clip) => clip.status === 'done')
      if (target === 'product-clips' && completedProductClips.length === 0) {
        setStatus('没有已完成片段可导出', 'error')
        return
      }

      const finishedReviewForExport = buildSmartEditPanelResult(projectForExport, recommendations, activeMedia.id)?.finishedReview
      const preflight = buildExportPreflight(projectForExport, activeMedia.id, finishedReviewForExport)
      for (const item of preflight.items) {
        appendTaskLog(taskId ?? '', item.message, item.level === 'error' ? 'error' : 'warn')
      }
      const finishedReviewWarning = preflight.items
        .find((item) => item.level === 'warning' && item.message.startsWith('成片终审提醒：'))
        ?.message.replace('成片终审提醒：', '')
      if (finishedReviewWarning) {
        setActiveInspectorTab('ai')
        setWorkspaceMode('standard')
      }
      if (!preflight.canExport) {
        setStatus(preflight.items.find((item) => item.level === 'error')?.message ?? '导出预检未通过', 'error')
        return
      }

      const chosen = await api().chooseExportPath(`${projectForExport.name || 'output'}.mp4`)
      if (chosen.canceled || !chosen.path) {
        return
      }

      const keepSegments = target === 'timeline'
        ? getKeepSegmentsFromProject(projectForExport)
        : completedProductClips.map((clip) => ({ startMs: clip.startMs, endMs: clip.endMs }))
      const timelineSegments = target === 'timeline' ? getTimelineExportSegmentsFromProject(projectForExport) : undefined
      const timelineAudioSegments = target === 'timeline' ? getTimelineAudioSegmentsFromProject(projectForExport) : undefined
      const timelineTransitions = timelineSegments
        ? buildBatchTransitions(projectForExport.outputSettings.transitionKind, timelineSegments.length)
        : undefined
      const subtitleTrackForExport = projectForExport.subtitles[0]
      const srtContent = projectForExport.outputSettings.subtitlesEnabled && subtitleTrackForExport?.cues.length
        ? serializeSrt(subtitleTrackForExport.cues)
        : undefined
      const exportJobs = buildExportJobs(chosen.path, projectForExport.outputSettings)
      const encodingPreset = getPerformanceEncodingPreset(projectForExport.outputSettings.performanceMode)

      for (const job of exportJobs) {
        appendTaskLog(taskId ?? '', `导出 ${job.aspectRatio}：${fileNameFromPath(job.outputPath)}`)
        await api().exportVideo({
          inputPath: activeMedia.path,
          outputPath: job.outputPath,
          keepSegments,
          outputSize: job.outputSize,
          timelineSegments,
          timelineAudioSegments,
          timelineTransitions,
          srtContent,
          subtitleStyle: srtContent ? subtitleTrackForExport?.style ?? defaultSubtitleStyle : undefined,
          encodingPreset,
          taskId
        })
        recordExportHistory({
          outputPath: job.outputPath,
          aspectRatio: job.aspectRatio,
          platformPresetId: projectForExport.outputSettings.platformPresetId,
          durationMs: timelineDurationMs
        })
      }
      recordTelemetry('export_completed', {
        segmentCount: keepSegments.length,
        timelineSegmentCount: timelineSegments?.length ?? 0,
        hasSubtitles: Boolean(srtContent),
        exportJobCount: exportJobs.length
      })
      setStatus(exportSuccessStatus(exportJobs.length, finishedReviewWarning), 'success')
    })
  }

  function applyRecommendation(recommendation: AiRecommendation): void {
    addProductClip(recommendation)
  }

  function applySmartEditPanelPlan(planId: string): void {
    const plan = smartEditPanelResult?.roughCutPlans.find((item) => item.id === planId)
    if (!plan) {
      setStatus('粗剪方案不存在', 'error')
      return
    }

    applySmartEditPlan(plan.segmentIds)
  }

  function handleFinishedReviewFix(issue: FinishedEditReviewIssue): void {
    if (issue.message === '缺少标题建议') {
      const fallbackTitle = project.name.trim() || (activeMedia ? fileNameFromPath(activeMedia.path).replace(/\.[^.]+$/, '') : '自动生成标题')
      setSmartEditResult({
        highlightScores: project.smartEdit.highlightScores,
        narrativeArc: project.smartEdit.narrativeArc,
        roughCutPlans: project.smartEdit.roughCutPlans,
        qualityScore: project.smartEdit.qualityScore,
        selectedCoverFrameMs: project.smartEdit.selectedCoverFrameMs,
        titleSuggestions: [fallbackTitle]
      })
      setWorkspaceMode('standard')
      setActiveInspectorTab('ai')
      setStatus('已补齐终审标题建议', 'success')
      return
    }

    if (issue.message === '缺少封面候选') {
      const coverFrameMs = activeMedia?.durationMs && activeMedia.durationMs > 1000 ? 1000 : 0
      setSmartEditResult({
        highlightScores: project.smartEdit.highlightScores,
        narrativeArc: project.smartEdit.narrativeArc,
        roughCutPlans: project.smartEdit.roughCutPlans,
        qualityScore: project.smartEdit.qualityScore,
        titleSuggestions: project.smartEdit.titleSuggestions,
        selectedCoverFrameMs: coverFrameMs
      })
      setWorkspaceMode('standard')
      setActiveInspectorTab('ai')
      setStatus('已补齐终审封面候选', 'success')
      return
    }

    if (issue.category === 'subtitles') {
      if (issue.message === '已开启字幕但没有可导出的字幕') {
        setSubtitlesEnabled(false)
        setStatus('已关闭空字幕导出', 'success')
      } else if (issue.message === '字幕阅读速度过快') {
        const fastCue = findFirstFastSubtitleCue(project.subtitles[0]?.cues ?? [])
        if (fastCue) {
          seekTimeline(fastCue.startMs)
          setStatus('已定位到过快字幕', 'normal')
        } else {
          setStatus('已打开字幕面板，处理成片终审问题', 'normal')
        }
      } else {
        setStatus('已打开字幕面板，处理成片终审问题', 'normal')
      }
      setActiveInspectorTab('subtitles')
      return
    }

    if (issue.category === 'audio') {
      if (issue.message === '检测到疑似爆音峰值') {
        const clippedPeak = findFirstClippedAudioPeakTime(project.audioAnalysis.waveformPeaks)
        if (clippedPeak !== undefined) {
          seekTimeline(clippedPeak)
          setStatus('已定位到疑似爆音峰值', 'normal')
        } else {
          setStatus('已打开音频面板，处理成片终审问题', 'normal')
        }
      } else {
        setStatus('已打开音频面板，处理成片终审问题', 'normal')
      }
      setActiveInspectorTab('audio')
      return
    }

    if (issue.category === 'broll' && issue.message === 'B-roll 覆盖不足') {
      const missingBrollRecommendation = findFirstRecommendationWithoutBroll(
        recommendations,
        smartEditPanelResult?.brollMatches ?? []
      )
      if (missingBrollRecommendation) {
        seekTimeline(missingBrollRecommendation.startMs)
        setStatus('已定位到缺少 B-roll 的片段', 'normal')
      } else {
        setStatus('已打开智能成片面板，处理成片终审问题', 'normal')
      }
      setActiveInspectorTab('ai')
      setWorkspaceMode('standard')
      return
    }

    setActiveInspectorTab('ai')

    if (issue.category === 'packaging') {
      setWorkspaceMode('knowledge')
      setStatus('已打开知识博主精剪，补齐标题和封面', 'normal')
      return
    }

    setWorkspaceMode('standard')
    setStatus('已打开智能成片面板，处理成片终审问题', 'normal')
  }

  function applyRecommendationsBatch(items: AiRecommendation[]): void {
    for (const item of items) {
      addProductClip(item)
    }
  }

  function rejectRecommendationsBatch(items: AiRecommendation[]): void {
    for (const item of items) {
      rejectRecommendation(item.id)
    }
  }

  function previewProductClip(clip: ProductClip): void {
    if (!activeMedia) {
      setStatus('请先导入视频', 'error')
      return
    }
    setPreviewClipId(clip.id)
    setStatus(`正在预览 ${clip.name}`, 'normal')
  }

  function handlePreviewEnd(): void {
    setPreviewClipId(null)
  }

  async function renderProductClip(clip: ProductClip): Promise<void> {
    if (!activeMedia?.path) {
      setStatus('请先导入视频', 'error')
      return
    }

    setProductClipStatus(clip.id, 'rendering')
    setStatus(`正在渲染 ${clip.name}...`, 'processing')

    try {
      // 步骤 1: 调用 FFmpeg 渲染
      const result = await api().renderClip({
        inputPath: activeMedia.path,
        outputDir: buildMediaOutputsDir(activeMedia.path),
        clipName: clip.name,
        startMs: clip.startMs,
        endMs: clip.endMs,
        width: activeMedia.width,
        height: activeMedia.height
      })

      if (!result.success || !result.outputPath) {
        setProductClipStatus(clip.id, 'failed')
        setStatus(`渲染失败：${result.error || '未知错误'}`, 'error')
        return
      }

      // 步骤 2: 验证渲染结果
      const expectedDurationMs = clip.endMs - clip.startMs
      const verifyResult = await api().verifyClip(result.outputPath, expectedDurationMs)

      if (!verifyResult.success) {
        setProductClipStatus(clip.id, 'failed')
        setStatus(`渲染失败：${verifyResult.error || '文件验证失败'}`, 'error')
        return
      }

      // 步骤 3: 一次性更新状态和 outputPath
      setProductClipStatus(clip.id, 'done', result.outputPath)

      const fileSizeMB = verifyResult.fileSize ? (verifyResult.fileSize / 1024 / 1024).toFixed(1) : '?'
      setStatus(`渲染完成：${clip.name} (${fileSizeMB}MB, ${verifyResult.duration?.toFixed(1)}s)`, 'success')
    } catch (error) {
      setProductClipStatus(clip.id, 'failed')
      setStatus(`渲染失败：${error instanceof Error ? error.message : '未知错误'}`, 'error')
    }
  }

  async function downloadProductClip(clip: ProductClip): Promise<void> {
    if (clip.status !== 'done') {
      setStatus('请先渲染该片段', 'error')
      return
    }

    if (!clip.outputPath) {
      setStatus('文件不存在，请重新渲染', 'error')
      return
    }

    try {
      const result = await api().downloadClip({
        sourcePath: clip.outputPath,
        defaultName: `${clip.name}.mp4`
      })

      if (result.success) {
        setStatus(`下载完成：${result.filePath}`, 'success')
      } else if (result.canceled) {
        setStatus('已取消下载', 'normal')
      } else {
        setStatus(`下载失败：${result.error || '未知错误'}`, 'error')
      }
    } catch (error) {
      setStatus(`下载失败：${error instanceof Error ? error.message : '未知错误'}`, 'error')
    }
  }

  function showUnavailable(): void {
    setStatus('该功能暂未开放', 'normal')
  }

  function applyAutoMulticam(): void {
    if (!canApplyMulticam) {
      setStatus('请先识别说话人并导入至少两个视频机位', 'error')
      return
    }

    applyMulticamSwitches(autoMulticamCameras)
  }

  function renderProjectPanel(view: 'assets' | 'project' | 'output'): JSX.Element {
    return (
      <ProjectPanel
        view={view}
        projectName={project.name}
        media={project.media}
        selectedTemplateId={project.selectedTemplateId}
        activeMediaId={activeMediaId}
        outputSettings={project.outputSettings}
        exportHistory={project.exportHistory}
        speakers={project.speakers}
        multicam={project.multicam}
        onImportMedia={(kind) => void importMedia(kind)}
        onSelectMedia={setActiveMedia}
        onSelectTemplate={(templateId) => setTemplate(templateId, activeMedia?.durationMs)}
        onSetAspectRatio={setOutputAspectRatio}
        onToggleAspectRatio={toggleOutputAspectRatio}
        onSetPlatformPreset={setPlatformPreset}
        onSetPerformanceMode={setPerformanceMode}
        onSetSafeFrameEnabled={setSafeFrameEnabled}
        onSetTransitionKind={setTransitionKind}
        onSetSubtitlesEnabled={setSubtitlesEnabled}
        onGenerateThumbnail={(mediaId) => void generateThumbnail(mediaId)}
        onSetSpeakerCamera={setMulticamSpeakerCamera}
        onSetWideCamera={setMulticamWideCamera}
      />
    )
  }

  function openShortcutReference(): void {
    setActiveInspectorTab('ai')
    setShowShortcuts((value) => activeInspectorTab === 'ai' ? !value : true)
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--ui-canvas)] text-[var(--ui-text-primary)]">
      <Toolbar
        busy={busy}
        hasMedia={hasMedia}
        completedProductClipCount={completedProductClipCount}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onImport={() => void importMedia()}
        onAnalyze={() => void analyzeSilence()}
        onTranscribe={() => void transcribe()}
        onImportSrt={() => void importSrt()}
        onSave={() => void saveProject()}
        onLoad={() => void loadProject()}
        onExportTimeline={() => void exportVideo('timeline')}
        onExportProductClips={() => void exportVideo('product-clips')}
        onUndo={undo}
        onRedo={redo}
        onShowShortcuts={openShortcutReference}
        onShowReason={(reason) => setStatus(reason, 'normal')}
      />

      <div className="min-h-0 flex-1">
        <ReviewCommandLayout
          activeWorkspaceDrawer={activeWorkspaceDrawer}
          onWorkspaceDrawerChange={setActiveWorkspaceDrawer}
          outputTrayExpanded={outputTrayExpanded}
          onOutputTrayExpandedChange={setOutputTrayExpanded}
          drawer={activeWorkspaceDrawer ? renderProjectPanel(activeWorkspaceDrawer) : null}
          preview={(
            <PreviewWorkspace
              media={activeMedia}
              playbackProgram={renderedPlaybackProgram}
              durationMs={renderedTimelineDurationMs}
              frameRate={project.settings.frameRate}
              currentTimeMs={currentTimeMs}
              transportCommand={transportCommand}
              analysisState={analysisState}
              recommendationCount={recommendations.length}
              previewClip={previewClip}
              onImport={() => void importMedia()}
              onTimeUpdate={setCurrentTime}
              onStatusChange={(status, tone) => setStatus(status, tone)}
              onPreviewEnd={handlePreviewEnd}
            />
          )}
          inspector={(
            <InspectorDock
              activeTab={activeInspectorTab}
              onTabChange={setActiveInspectorTab}
              badges={{
                ai: suggestions.length + recommendations.length,
                subtitles: subtitleTrack?.cues.length ?? 0,
                output: tasks.filter((task) => task.status === 'running' || task.status === 'failed').length
              }}
              ai={(
                <div className="flex min-h-0 flex-col">
                  {showShortcuts ? (
                    <section className="border-b border-[var(--ui-border-subtle)] bg-[var(--ui-control)] px-3 py-2 text-[11px] text-[var(--ui-text-secondary)]">
                      <div className="mb-1 text-[12px] font-semibold text-[var(--ui-text-primary)]">快捷键体系</div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                        <span>Ctrl+O 打开</span>
                        <span>Ctrl+S 保存</span>
                        <span>Ctrl+E 导出时间线</span>
                        <span>Ctrl+B 分割</span>
                        <span>Space 播放/暂停</span>
                        <span>J/L 快退/快进</span>
                        <span>←/→ 逐帧</span>
                        <span>Delete 删除</span>
                        <span>Ctrl+Z 撤销</span>
                        <span>Ctrl+Y 重做</span>
                      </div>
                    </section>
                  ) : null}
                  <h2 className="border-b border-[var(--ui-border-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--ui-text-muted)]">应用到时间线</h2>
                  {workspaceMode === 'knowledge' ? (
                    <KnowledgeCreatorPanel
                      versions={project.knowledgeCreatorVersions}
                      activeVersion={activeKnowledgeVersion}
                      status={knowledgePlanStatus.state}
                      statusReasons={knowledgePlanStatus.reasons}
                      onPreview={setKnowledgeCreatorPreview}
                      onApply={applyKnowledgeCreatorPlan}
                      onGenerate={generateKnowledgeCreatorDraft}
                      onCommand={applyKnowledgeCreatorCommand}
                      onSwitchVersion={(kind) => {
                        setActiveKnowledgeVersion(kind)
                        setKnowledgeCreatorPreview(kind)
                      }}
                      onExitToEditor={() => {
                        setWorkspaceMode('standard')
                        clearKnowledgeCreatorPreview()
                      }}
                    />
                  ) : (
                    <SmartEditPanel
                      currentMode={project.smartEdit.mode}
                      result={smartEditPanelResult}
                      onSelectMode={setSmartEditMode}
                      onApplyPlan={applySmartEditPanelPlan}
                      onFixReviewIssue={handleFinishedReviewFix}
                      onOpenKnowledgeCreator={() => {
                        setWorkspaceMode('knowledge')
                        setActiveInspectorTab('ai')
                      }}
                    />
                  )}
                  <ClipAdvisorPanel
                    suggestions={suggestions}
                    exceedsMaxCutRatio={exceedsMaxCutRatio}
                    onApply={applySuggestions}
                  />
                  <h2 className="border-y border-[var(--ui-border-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--ui-text-muted)]">加入成品片段</h2>
                  <AiRecommendationsPanel
                    recommendations={recommendations}
                    hasMedia={hasMedia}
                    hasSubtitles={Boolean(subtitleTrack?.cues.length)}
                    analysisState={analysisState}
                    errorMessage={analysisState === 'analyzing' && statusTone === 'error' ? toFriendlyStatus(status) : undefined}
                    appliedRecommendationIds={appliedRecommendationIds}
                    rejectedRecommendationIds={rejectedRecommendationIds}
                    onApply={applyRecommendation}
                    onReject={rejectRecommendation}
                    onApplyAll={applyRecommendationsBatch}
                    onRejectAll={rejectRecommendationsBatch}
                    onShowMessage={(message) => setStatus(message, 'normal')}
                  />
                </div>
              )}
              subtitles={(
                <SubtitleEditor
                  cues={subtitleTrack?.cues ?? []}
                  speakers={project.speakers}
                  onChangeCue={updateSubtitleCue}
                  onDeleteCue={deleteSubtitleCue}
                  onDeleteWord={deleteSubtitleWord}
                  onCleanFillers={cleanSubtitleFillers}
                  onCompressPauses={compressLongPauses}
                  onDetectSpeechIssues={detectSpeechIssues}
                  onDetectSpeakers={detectSpeakers}
                  onRenameSpeaker={renameSpeaker}
                  canApplyMulticam={canApplyMulticam}
                  onApplyMulticam={applyAutoMulticam}
                  onExportSrt={() => void exportSrt()}
                />
              )}
              audio={<AudioAnalysisPanel analysis={project.audioAnalysis} />}
              output={(
                <div className="space-y-3">
                  {renderProjectPanel('output')}
                  <TaskCenter tasks={tasks} onCancelTask={(taskId) => void cancelTask(taskId)} />
                </div>
              )}
            />
          )}
          timeline={(
            <Timeline
              tracks={renderedTracks}
              markers={project.markers}
              subtitleTracks={renderedSubtitleTracks}
              effects={renderedTimelineEffects}
              durationMs={renderedTimelineDurationMs}
              currentTimeMs={currentTimeMs}
              frameRate={project.settings.frameRate}
              beatMarkersMs={project.audioAnalysis.beatMarkersMs}
              selectedClipId={selectedClipId}
              onSelectClip={selectClip}
              onSeek={seekTimeline}
              onToggleClipLock={toggleClipLock}
              onToggleTrackLock={toggleTrackLock}
              onAddMarker={addTimelineMarker}
              onSplitSelectedClip={splitSelectedClip}
            />
          )}
          productClips={(
            <ProductClipList
              compact
              clips={project.productClips}
              previewClipId={previewClip?.id}
              onPreview={previewProductClip}
              onDelete={removeProductClip}
              onRender={renderProductClip}
              onDownload={downloadProductClip}
            />
          )}
        />
      </div>

      <StatusBar status={toFriendlyStatus(status)} tone={statusTone} rightText={[hasProductClips ? `${project.productClips.length} 个成品片段` : undefined, autoSaveStatus].filter(Boolean).join(' · ')} />
    </div>
  )
}

function toFriendlyStatus(value: string): string {
  return toFriendlyError(new Error(value)) === value ? value : value
}

function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function buildAutoMulticamCameras(project: ProjectFile): CameraAngle[] {
  if (project.speakers.length === 0) {
    return []
  }

  const videoMedia = project.media.filter((media) => media.kind === 'video')
  const videoMediaIds = new Set(videoMedia.map((media) => media.id))
  const mappedWideMediaId = project.multicam?.wideCameraMediaId
  const reservedWideMediaId = mappedWideMediaId && videoMediaIds.has(mappedWideMediaId) ? mappedWideMediaId : undefined
  const usedMediaIds = new Set<string>()
  const speakerCameras = project.speakers.flatMap<CameraAngle>((speaker, index) => {
    const mappedMediaId = project.multicam?.speakerCameraMediaIds[speaker.id]
    const fallbackMedia = videoMedia
      .slice(index)
      .find((media) => !usedMediaIds.has(media.id) && media.id !== reservedWideMediaId)
      ?? videoMedia.find((media) => !usedMediaIds.has(media.id) && media.id !== reservedWideMediaId)
    const mediaId = mappedMediaId && videoMediaIds.has(mappedMediaId) ? mappedMediaId : fallbackMedia?.id
    if (!mediaId) {
      return []
    }

    usedMediaIds.add(mediaId)
    return [{ id: mediaId, kind: 'speaker', speakerId: speaker.id }]
  })
  const wideMedia = reservedWideMediaId
    ?? (usedMediaIds.has(videoMedia[project.speakers.length]?.id ?? '')
      ? videoMedia.find((media) => !usedMediaIds.has(media.id))?.id
      : videoMedia[project.speakers.length]?.id)

  return wideMedia ? [...speakerCameras, { id: wideMedia, kind: 'wide' }] : speakerCameras
}

function probeStepId(index: number): string {
  return `probe-${index}`
}

function normalizeStepId(index: number): string {
  return `normalize-${index}`
}

function getSubtitleDuration(subtitles: SubtitleTrack[]): number {
  return Math.max(0, ...subtitles.flatMap((track) => track.cues.map((cue) => cue.endMs)))
}

function buildMediaOutputsDir(mediaPath: string): string {
  const slashIndex = mediaPath.lastIndexOf('/')
  const backslashIndex = mediaPath.lastIndexOf('\\')
  const separatorIndex = Math.max(slashIndex, backslashIndex)
  if (separatorIndex < 0) {
    return 'outputs'
  }

  const separator = backslashIndex > slashIndex ? '\\' : '/'
  return `${mediaPath.slice(0, separatorIndex)}${separator}outputs`
}

function buildTimelineEffects(project: ProjectFile): TimelineEffect[] {
  if (project.outputSettings.transitionKind === 'cut') {
    return []
  }

  const videoTracks = project.tracks.filter((track) => track.kind === 'video')
  return videoTracks.flatMap((track) => {
    const clips = [...track.clips].sort((left, right) => left.timelineStartMs - right.timelineStartMs)
    return clips.slice(1).map((clip, index) => ({
      id: `${track.id}-transition-${index}`,
      label: transitionEffectLabel(project.outputSettings.transitionKind),
      startMs: Math.max(0, clip.timelineStartMs - 250),
      endMs: clip.timelineStartMs + 250
    }))
  })
}

function buildSmartEditResultFromRecommendations(input: {
  recommendations: AiRecommendation[]
  cues: SubtitleCue[]
  mode: ProjectSmartEditMode
  topic: string
  durationMs: number
  audioAnalysis: ProjectAudioAnalysis
}): ProjectSmartEditResult {
  const baseSegments = input.recommendations.map((recommendation, index) => recommendationToSmartSegment(recommendation, input.cues, input.mode, index))
  const segmentEvidence = buildSmartEditSegmentEvidence({
    segments: baseSegments,
    audioAnalysis: input.audioAnalysis
  })
  const evidenceBySegmentId = new Map(segmentEvidence.map((item) => [item.segmentId, item]))
  const segments = baseSegments.map((segment) => {
    const evidence = evidenceBySegmentId.get(segment.id)
    if (!evidence) {
      return segment
    }

    return {
      ...segment,
      energy: Math.max(segment.energy ?? 0, evidence.energy),
      audioEvents: uniqueStrings([...(segment.audioEvents ?? []), ...evidence.audioEvents])
    }
  })
  const highlights = scoreHighlights(segments, input.mode).map((highlight) => {
    const evidence = evidenceBySegmentId.get(highlight.segmentId)
    return evidence
      ? { ...highlight, reasons: uniqueStrings([...highlight.reasons, ...evidence.reasons]) }
      : highlight
  })
  const narrativeArc = buildNarrativeArc(segments)
  const titleSuggestions = suggestTitles({
    topic: input.topic || '自动成片',
    mode: input.mode,
    highlightTexts: input.recommendations.map((recommendation) => recommendation.title)
  })
  const cover = selectCoverFrame(segments.map((segment) => ({
    timeMs: segment.startMs + Math.round((segment.endMs - segment.startMs) / 2),
    faceConfidence: segment.faceConfidence ?? 0.5,
    productConfidence: segment.productConfidence ?? 0.35,
    textConfidence: segment.transcript ? 0.72 : 0.2,
    sharpness: 0.78,
    brightness: 0.55
  })))
  const roughCutPlans = compareRoughCutPlans(segments, uniqueSmartEditModes([input.mode, 'vlog', 'product-demo', 'sports']))
  const activePlan = roughCutPlans.find((plan) => plan.mode === input.mode) ?? roughCutPlans[0]
  const averageHighlightScore = average(highlights.map((highlight) => highlight.score))
  const qualityScore = scoreFinishedVideo({
    durationMs: activePlan?.pacing.reduce((sum, item) => sum + item.targetDurationMs, 0) ?? input.durationMs,
    selectedSegmentCount: activePlan?.segmentIds.length ?? segments.length,
    averageHighlightScore,
    narrativeComplete: narrativeArc.length >= 3,
    hasTitle: titleSuggestions.length > 0,
    hasCover: cover !== undefined,
    brollCoverage: input.mode === 'podcast' ? 0.25 : 0.45,
    pacingVariance: pacingVariance(activePlan?.pacing.map((item) => item.speed) ?? [])
  })

  return {
    highlightScores: highlights,
    narrativeArc,
    titleSuggestions,
    ...(cover ? { selectedCoverFrameMs: cover.timeMs } : {}),
    roughCutPlans,
    qualityScore
  }
}

function autoFixFinishedReviewBlockersForExport(project: ProjectFile, activeMedia?: MediaAsset): FinishedReviewExportAutoFix {
  if (!hasSmartEditReviewSurface(project)) {
    return {
      project,
      messages: [],
      smartEditChanged: false,
      subtitlesChanged: false
    }
  }

  const nextProject = structuredClone(project)
  const messages: string[] = []
  let smartEditChanged = false
  let subtitlesChanged = false

  if (nextProject.smartEdit.titleSuggestions.length === 0) {
    nextProject.smartEdit.titleSuggestions = [
      project.name.trim() || (activeMedia ? fileNameFromPath(activeMedia.path).replace(/\.[^.]+$/, '') : '自动生成标题')
    ]
    smartEditChanged = true
    messages.push('已自动补齐终审标题建议')
  }

  if (nextProject.smartEdit.selectedCoverFrameMs === undefined) {
    nextProject.smartEdit.selectedCoverFrameMs = activeMedia?.durationMs && activeMedia.durationMs > 1000 ? 1000 : 0
    smartEditChanged = true
    messages.push('已自动补齐终审封面候选')
  }

  const subtitleCues = nextProject.subtitles[0]?.cues ?? []
  if (nextProject.outputSettings.subtitlesEnabled && subtitleCues.length === 0) {
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      subtitlesEnabled: false
    }
    subtitlesChanged = true
    messages.push('已自动关闭空字幕导出')
  }

  if (!smartEditChanged && !subtitlesChanged) {
    return {
      project,
      messages,
      smartEditChanged,
      subtitlesChanged
    }
  }

  return {
    project: nextProject,
    messages,
    smartEditChanged,
    subtitlesChanged
  }
}

function hasSmartEditReviewSurface(project: ProjectFile): boolean {
  const smartEdit = project.smartEdit
  return smartEdit.highlightScores.length > 0
    || smartEdit.narrativeArc.length > 0
    || smartEdit.titleSuggestions.length > 0
    || smartEdit.selectedCoverFrameMs !== undefined
    || smartEdit.roughCutPlans.length > 0
    || smartEdit.qualityScore !== undefined
}

function exportSuccessStatus(exportJobCount: number, finishedReviewWarning?: string): string {
  const baseStatus = exportJobCount > 1 ? `已导出 ${exportJobCount} 个比例版本` : '导出完成'
  return finishedReviewWarning ? `${baseStatus}，仍有终审提醒：${finishedReviewWarning}` : baseStatus
}

function findFirstFastSubtitleCue(cues: SubtitleCue[]): SubtitleCue | undefined {
  return cues.find((cue) => subtitleCharsPerSecond(cue) > 9)
}

function subtitleCharsPerSecond(cue: SubtitleCue): number {
  const durationSeconds = Math.max(0.1, (cue.endMs - cue.startMs) / 1000)
  return cue.text.trim().length / durationSeconds
}

function findFirstClippedAudioPeakTime(peaks: ProjectFile['audioAnalysis']['waveformPeaks']): number | undefined {
  return peaks.find((peak) => peak.max >= 0.98 || peak.min <= -0.98)?.timeMs
}

function findFirstRecommendationWithoutBroll(
  recommendations: AiRecommendation[],
  brollMatches: SmartEditPanelBrollMatch[]
): AiRecommendation | undefined {
  const coveredRecommendationIds = new Set(brollMatches.map((match) => match.segmentId))
  return recommendations.find((recommendation) => !coveredRecommendationIds.has(recommendation.id))
}

function buildSmartEditPanelResult(
  project: ProjectFile,
  recommendations: AiRecommendation[],
  activeMediaId?: string
): SmartEditPanelResult | undefined {
  const smartEdit = project.smartEdit
  const hasResult = smartEdit.highlightScores.length > 0
    || smartEdit.narrativeArc.length > 0
    || smartEdit.titleSuggestions.length > 0
    || smartEdit.selectedCoverFrameMs !== undefined
    || smartEdit.roughCutPlans.length > 0
    || smartEdit.qualityScore !== undefined

  if (!hasResult) {
    return undefined
  }

  const activePlan = smartEdit.roughCutPlans.find((plan) => plan.mode === smartEdit.mode) ?? smartEdit.roughCutPlans[0]
  const cues = project.subtitles[0]?.cues ?? []
  const brollCandidates = project.media
    .filter((media) => media.id !== activeMediaId && media.kind !== 'audio')
    .map((media) => {
      const transcript = fileNameFromPath(media.path).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
      return {
        id: media.id,
        startMs: 0,
        endMs: media.durationMs ?? 0,
        transcript,
        visualLabels: []
      }
    })
  const brollMatches = recommendations.flatMap((recommendation, index) => {
    const segment = recommendationToSmartSegment(recommendation, cues, smartEdit.mode, index)
    return matchBrollForSegment(segment, brollCandidates, smartEdit.mode)
      .slice(0, 1)
      .map((match) => ({
        segmentId: segment.id,
        ...match,
        reasons: ['文件名标签匹配', ...match.reasons.filter((reason) => reason !== '视觉标签匹配' && reason !== '文件名标签匹配')]
      }))
  })
  const activePlanDurationMs = activePlan?.pacing.reduce((sum, item) => sum + item.targetDurationMs, 0) ?? 0
  const finishedReview = reviewFinishedEdit({
    durationMs: activePlanDurationMs > 0 ? activePlanDurationMs : Math.max(
      0,
      ...project.tracks.flatMap((track) => track.clips.map((clip) => clip.timelineEndMs)),
      ...project.subtitles.flatMap((track) => track.cues.map((cue) => cue.endMs))
    ),
    titleCount: smartEdit.titleSuggestions.length,
    hasCover: smartEdit.selectedCoverFrameMs !== undefined,
    subtitlesEnabled: project.outputSettings.subtitlesEnabled,
    subtitleCues: cues,
    audioAnalysis: project.audioAnalysis,
    brollCoverage: recommendations.length === 0 ? 0 : brollMatches.length / recommendations.length,
    qualityIssues: smartEdit.qualityScore?.issues ?? []
  })

  return {
    highlights: smartEdit.highlightScores,
    narrativeArc: smartEdit.narrativeArc,
    titleSuggestions: smartEdit.titleSuggestions,
    selectedCover: smartEdit.selectedCoverFrameMs !== undefined
      ? {
          timeMs: smartEdit.selectedCoverFrameMs,
          score: smartEdit.qualityScore?.score ?? 0
        }
      : undefined,
    brollMatches,
    roughCutPlans: smartEdit.roughCutPlans.map((plan, index) => ({
      id: `${plan.mode}-${index + 1}`,
      title: plan.title,
      mode: plan.mode,
      segmentIds: plan.segmentIds,
      segmentCount: plan.segmentIds.length,
      durationMs: plan.pacing.reduce((sum, item) => sum + item.targetDurationMs, 0),
      score: plan.score
    })),
    pacing: activePlan?.pacing ?? [],
    quality: smartEdit.qualityScore,
    finishedReview
  }
}

function recommendationToSmartSegment(
  recommendation: AiRecommendation,
  cues: SubtitleCue[],
  mode: ProjectSmartEditMode,
  index: number
): SmartEditSegment {
  const transcript = cues
    .filter((cue) => cue.endMs > recommendation.startMs && cue.startMs < recommendation.endMs)
    .map((cue) => cue.text)
    .join(' ')
  const productMode = mode === 'product-demo' || recommendation.templateId === 'ecommerce-mix'

  return {
    id: recommendation.id,
    startMs: recommendation.startMs,
    endMs: recommendation.endMs,
    transcript: transcript || recommendation.title,
    visualLabels: productMode ? ['product', 'feature'] : modeVisualLabels(mode),
    energy: Math.min(0.95, 0.62 + index * 0.07),
    motion: Math.min(0.85, 0.35 + index * 0.06),
    productConfidence: productMode ? 0.86 : 0.32,
    faceConfidence: mode === 'podcast' || mode === 'course-slice' ? 0.82 : 0.55,
    audioEvents: index === 0 ? ['highlight'] : []
  }
}

function modeVisualLabels(mode: ProjectSmartEditMode): string[] {
  if (mode === 'travel') return ['landscape', 'street']
  if (mode === 'local-shop') return ['store', 'coffee']
  if (mode === 'sports') return ['score', 'crowd']
  if (mode === 'game-highlight') return ['game', 'battle']
  if (mode === 'course-slice') return ['slide', 'screen']
  if (mode === 'podcast') return ['speaker', 'microphone']
  return ['host', 'daily']
}

function uniqueSmartEditModes(modes: ProjectSmartEditMode[]): ProjectSmartEditMode[] {
  return Array.from(new Set(modes))
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values))
}

function pacingVariance(values: number[]): number {
  if (values.length <= 1) {
    return 0
  }

  const mean = average(values)
  return Math.min(1, average(values.map((value) => Math.abs(value - mean))) / Math.max(mean, 0.01))
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function transitionEffectLabel(kind: TransitionKind): string {
  if (kind === 'fade') return '淡入转场'
  if (kind === 'slide') return '滑动转场'
  if (kind === 'zoom') return '缩放转场'
  return '硬切'
}
