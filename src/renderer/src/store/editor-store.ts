import { create } from 'zustand'
import { createClipPlan, defaultClipSettings, type ClipPlan } from '@shared/clip-advisor'
import {
  applyKnowledgeCreatorCommand as applyKnowledgeCreatorCommandToVersions,
  buildKnowledgePreviewRenderState,
  clearAppliedKnowledgeCreatorPlan,
  evaluateKnowledgeCreatorPlanStatus,
  getKnowledgeCreatorPlan,
  validateKnowledgeCreatorVersions,
  type KnowledgeCreatorPreviewRenderState
} from '@shared/knowledge-creator-editing'
import {
  buildKnowledgeCreatorSnapshot,
  generateKnowledgeCreatorVersions
} from '@shared/knowledge-creator-generation'
import { toFriendlyError } from '@shared/friendly-error'
import { applyPlatformPreset, toggleExportAspectRatio } from '@shared/output-settings'
import { createDefaultAudioAnalysisResult, createDefaultSmartEditState, createEmptyProject } from '@shared/project/create-project'
import { createTelemetryEvent, type TelemetryEvent, type TelemetryEventName } from '@shared/telemetry'
import {
  buildTimelineCompositionPlan,
  type TimelineAudioExportSegment,
  type TimelineVideoExportSegment
} from '@shared/timeline-composition'
import {
  planMulticamSwitches,
  type CameraAngle,
  type MulticamSwitch,
  type MulticamSwitchOptions
} from '@shared/talking-head-analysis'
import { buildPauseCompressionRanges, cleanFillerWords, detectSpeechMistakes, diarizeTranscriptSpeakers, removeRangesFromKeepRanges } from '@shared/transcript-editing'
import type { SceneBoundary } from '@shared/visual-analysis'
import { getTemplateRecommendations, productClipFromRecommendation } from '@shared/workbench'
import type {
  AiRecommendation,
  ClipTemplateId,
  CutSuggestion,
  ExportHistoryItem,
  KnowledgeCreatorCommand,
  MediaAsset,
  PerformanceMode,
  PlatformPresetId,
  ProjectAudioAnalysis,
  ProductClipStatus,
  ProjectFile,
  ProjectSmartEditMode,
  ProjectSmartEditResult,
  SubtitleCue,
  SubtitleStyle,
  SubtitleWord,
  TimelineClip,
  TimelineMarkerKind,
  TimeRange
} from '@shared/types'

export type StatusTone = 'normal' | 'processing' | 'success' | 'error'
export type AnalysisState = 'idle' | 'analyzing' | 'done'
export type EditorTaskStatus = 'queued' | 'running' | 'canceling' | 'done' | 'failed' | 'canceled'
export type EditorTaskStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'canceled'
export type EditorTaskLogLevel = 'info' | 'warn' | 'error'

export interface EditorTaskStep {
  id: string
  label: string
  status: EditorTaskStepStatus
}

export interface EditorTaskLogEntry {
  id: string
  level: EditorTaskLogLevel
  message: string
  createdAt: number
}

export interface EditorTask {
  id: string
  label: string
  status: EditorTaskStatus
  steps: EditorTaskStep[]
  createdAt: number
  updatedAt: number
  logs?: EditorTaskLogEntry[]
  error?: string
}

interface StartTaskInput {
  id?: string
  label: string
  status?: Extract<EditorTaskStatus, 'queued' | 'running'>
  steps: Array<{ id: string; label: string }>
}

type ExportHistoryInput = Omit<ExportHistoryItem, 'id' | 'createdAt'> & Partial<Pick<ExportHistoryItem, 'id' | 'createdAt'>>
type TaskHistoryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const defaultSubtitleStyle: SubtitleStyle = {
  fontFamily: 'Microsoft YaHei',
  fontSize: 32,
  color: '#ffffff',
  position: 'bottom'
}
const taskHistoryStorageKey = 'auto-video-editor-task-history-v1'
const maxTaskHistoryItems = 8
const maxTaskLogEntries = 20

export function persistTaskHistory(
  tasks: EditorTask[],
  storage: TaskHistoryStorage | undefined = getTaskHistoryStorage()
): void {
  if (!storage) {
    return
  }

  const snapshot = tasks.slice(0, maxTaskHistoryItems).map((task) => ({
    ...task,
    logs: task.logs?.slice(-maxTaskLogEntries)
  }))

  try {
    if (snapshot.length === 0) {
      storage.removeItem(taskHistoryStorageKey)
      return
    }
    storage.setItem(taskHistoryStorageKey, JSON.stringify(snapshot))
  } catch {
    // Storage may be unavailable in private or quota-limited contexts.
  }
}

export function readPersistedTaskHistory(
  storage: TaskHistoryStorage | undefined = getTaskHistoryStorage()
): EditorTask[] {
  if (!storage) {
    return []
  }

  try {
    const raw = storage.getItem(taskHistoryStorageKey)
    if (!raw) {
      return []
    }

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .slice(0, maxTaskHistoryItems)
      .map((task) => normalizePersistedTask(task as EditorTask))
  } catch {
    return []
  }
}

interface EditorStore {
  project: ProjectFile
  projectPath?: string
  activeMediaId?: string
  suggestions: CutSuggestion[]
  recommendations: AiRecommendation[]
  keepSegments: TimeRange[]
  exceedsMaxCutRatio: boolean
  selectedClipId?: string
  currentTimeMs: number
  knowledgeCreatorPreview?: KnowledgeCreatorPreviewRenderState
  busy: boolean
  status: string
  statusTone: StatusTone
  error?: string
  analysisState: AnalysisState
  tasks: EditorTask[]
  telemetryEvents: TelemetryEvent[]
  rejectedRecommendationIds: string[]
  undoStack: ProjectFile[]
  redoStack: ProjectFile[]
  undoNames: string[]
  redoNames: string[]
  startTask: (task: StartTaskInput) => string
  appendTaskLog: (taskId: string, message: string, level?: EditorTaskLogLevel) => void
  markTaskRunning: (taskId: string) => void
  markTaskCanceling: (taskId: string) => void
  markTaskCanceled: (taskId: string) => void
  updateTaskStep: (taskId: string, stepId: string, status: EditorTaskStepStatus) => void
  completeTask: (taskId: string) => void
  failTask: (taskId: string, error: unknown) => void
  recordTelemetry: (name: TelemetryEventName, properties?: Record<string, unknown>) => void
  setBusy: (busy: boolean, status?: string) => void
  setStatus: (status: string, tone?: StatusTone) => void
  setError: (error?: unknown) => void
  addMedia: (media: MediaAsset) => void
  setProject: (project: ProjectFile, path?: string) => void
  setProjectPath: (path?: string) => void
  setActiveMedia: (mediaId: string) => void
  setTemplate: (templateId: ClipTemplateId, durationMs?: number) => void
  setOutputAspectRatio: (aspectRatio: ProjectFile['outputSettings']['aspectRatio']) => void
  toggleOutputAspectRatio: (aspectRatio: ProjectFile['outputSettings']['aspectRatio']) => void
  setPlatformPreset: (presetId: PlatformPresetId) => void
  setPerformanceMode: (mode: PerformanceMode) => void
  setSafeFrameEnabled: (enabled: boolean) => void
  setTransitionKind: (transitionKind: ProjectFile['outputSettings']['transitionKind']) => void
  setSubtitlesEnabled: (enabled: boolean) => void
  recordExportHistory: (item: ExportHistoryInput) => void
  setMediaThumbnail: (mediaId: string, thumbnailPath: string) => void
  setAudioAnalysisResult: (result: ProjectAudioAnalysis) => void
  setSmartEditMode: (mode: ProjectSmartEditMode) => void
  setSmartEditResult: (result: ProjectSmartEditResult) => void
  applySmartEditPlan: (segmentIds: string[]) => void
  generateKnowledgeCreatorDraft: () => void
  setKnowledgeCreatorPreview: (kind: 'short' | 'main') => void
  clearKnowledgeCreatorPreview: () => void
  applyKnowledgeCreatorCommand: (command: KnowledgeCreatorCommand) => void
  applyKnowledgeCreatorPlan: (kind: 'short' | 'main') => void
  clearAnalysisResults: () => void
  setSuggestionsFromSilence: (durationMs: number, ranges: TimeRange[], sceneBoundaries?: SceneBoundary[]) => ClipPlan
  generateRecommendations: (durationMs: number) => AiRecommendation[]
  rejectRecommendation: (recommendationId: string) => void
  addProductClip: (recommendation: AiRecommendation) => void
  removeProductClip: (clipId: string) => void
  setProductClipStatus: (clipId: string, status: ProductClipStatus, outputPath?: string) => void
  applySuggestions: () => void
  setSubtitleCues: (cues: SubtitleCue[]) => void
  updateSubtitleCue: (cueId: string, patch: Partial<SubtitleCue>) => void
  deleteSubtitleCue: (cueId: string) => void
  deleteSubtitleWord: (cueId: string, wordId: string) => void
  cleanSubtitleFillers: () => void
  compressLongPauses: () => void
  detectSpeechIssues: () => void
  detectSpeakers: () => void
  renameSpeaker: (speakerId: string, name: string) => void
  applyMulticamSwitches: (cameras: CameraAngle[], options?: MulticamSwitchOptions) => void
  setMulticamSpeakerCamera: (speakerId: string, mediaId: string) => void
  setMulticamWideCamera: (mediaId: string) => void
  splitSelectedClip: () => void
  deleteSelectedClip: () => void
  toggleClipLock: (clipId: string) => void
  toggleTrackLock: (trackId: string) => void
  addTimelineMarker: (kind: TimelineMarkerKind) => void
  selectClip: (clipId?: string) => void
  setCurrentTime: (timeMs: number) => void
  setAnalysisState: (state: AnalysisState) => void
  undo: () => void
  redo: () => void
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  project: createEmptyProject('未命名项目'),
  suggestions: [],
  recommendations: [],
  keepSegments: [],
  exceedsMaxCutRatio: false,
  currentTimeMs: 0,
  knowledgeCreatorPreview: undefined,
  busy: false,
  status: '未导入素材',
  statusTone: 'normal',
  analysisState: 'idle',
  tasks: readPersistedTaskHistory(),
  telemetryEvents: [],
  rejectedRecommendationIds: [],
  undoStack: [],
  redoStack: [],
  undoNames: [],
  redoNames: [],

  startTask: (task) => {
    const taskId = task.id ?? crypto.randomUUID()
    const now = Date.now()
    const status = task.status ?? 'running'
    const steps = task.steps.map((step, index) => ({
      ...step,
      status: status === 'queued' || index > 0 ? 'pending' as const : 'running' as const
    }))

    const newTask: EditorTask = {
      id: taskId,
      label: task.label,
      status,
      steps,
      createdAt: now,
      updatedAt: now
    }

    set((state) => {
      const tasks = [
        newTask,
        ...state.tasks.filter((item) => item.id !== taskId)
      ].slice(0, maxTaskHistoryItems)
      persistTaskHistory(tasks)
      return { tasks }
    })

    return taskId
  },

  appendTaskLog: (taskId, message, level = 'info') => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => {
      if (task.id !== taskId) {
        return task
      }

      return {
        ...task,
        logs: [
          ...(task.logs ?? []),
          {
            id: crypto.randomUUID(),
            level,
            message,
            createdAt: Date.now()
          }
        ].slice(-maxTaskLogEntries),
        updatedAt: Date.now()
      }
    })
    persistTaskHistory(tasks)
    return { tasks }
  }),

  markTaskRunning: (taskId) => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => {
      if (task.id !== taskId || task.status !== 'queued') {
        return task
      }

      const firstPendingIndex = task.steps.findIndex((step) => step.status === 'pending')
      return {
        ...task,
        status: 'running',
        steps: task.steps.map((step, index) => (
          index === firstPendingIndex ? { ...step, status: 'running' } : step
        )),
        updatedAt: Date.now()
      }
    })
    persistTaskHistory(tasks)
    return { tasks }
  }),

  markTaskCanceling: (taskId) => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => (
      task.id === taskId && (task.status === 'queued' || task.status === 'running')
        ? { ...task, status: 'canceling', updatedAt: Date.now() }
        : task
    ))
    persistTaskHistory(tasks)
    return { tasks }
  }),

  markTaskCanceled: (taskId) => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => (
      task.id === taskId
        ? {
            ...task,
            status: 'canceled',
            steps: markActiveStepsCanceled(task.steps),
            error: undefined,
            updatedAt: Date.now()
          }
        : task
    ))
    persistTaskHistory(tasks)
    return { tasks }
  }),

  updateTaskStep: (taskId, stepId, status) => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => {
      if (task.id !== taskId) {
        return task
      }

      return {
        ...task,
        status: status === 'failed' ? 'failed' : task.status,
        steps: task.steps.map((step) => step.id === stepId ? { ...step, status } : step),
        updatedAt: Date.now()
      }
    })
    persistTaskHistory(tasks)
    return { tasks }
  }),

  completeTask: (taskId) => set((state) => {
    const tasks = state.tasks.map<EditorTask>((task) => (
      task.id === taskId
        ? {
            ...task,
            status: 'done',
            steps: task.steps.map((step) => step.status === 'failed' ? step : { ...step, status: 'done' }),
            updatedAt: Date.now(),
            error: undefined
          }
        : task
    ))
    persistTaskHistory(tasks)
    return { tasks }
  }),

  failTask: (taskId, error) => {
    const message = typeof error === 'string' ? error : toFriendlyError(error)
    set((state) => {
      const tasks = state.tasks.map<EditorTask>((task) => (
        task.id === taskId
          ? {
              ...task,
              status: 'failed',
              error: message,
              steps: markRunningStepFailed(task.steps),
              updatedAt: Date.now()
            }
          : task
      ))
      persistTaskHistory(tasks)
      return { tasks }
    })
  },

  recordTelemetry: (name, properties = {}) => set((state) => {
    const event = createTelemetryEvent(name, properties, {
      enabled: state.project.runtimeSettings?.telemetryEnabled
    })

    if (!event) {
      return {}
    }

    return {
      telemetryEvents: [
        event,
        ...state.telemetryEvents
      ].slice(0, 100)
    }
  }),

  setBusy: (busy, status) => set({
    busy,
    status: status ?? get().status,
    statusTone: busy ? 'processing' : get().statusTone
  }),
  setStatus: (status, tone = 'normal') => set({ status, statusTone: tone, error: tone === 'error' ? status : undefined }),
  setError: (error) => {
    if (!error) {
      set({ error: undefined, statusTone: 'normal' })
      return
    }

    const message = toFriendlyError(error)
    set({ error: message, status: message, statusTone: 'error' })
  },

  setProject: (project, path) => {
    persistTaskHistory([])
    set({
      project: normalizeProject(project),
      projectPath: path,
      activeMediaId: project.media[0]?.id,
      suggestions: [],
      recommendations: [],
      keepSegments: getKeepSegmentsFromProject(project),
      exceedsMaxCutRatio: false,
      selectedClipId: undefined,
      currentTimeMs: 0,
      knowledgeCreatorPreview: undefined,
      error: undefined,
      status: project.media.length > 0 ? '已导入视频，请导入 SRT 字幕或配置语音识别后点击分析' : '未导入素材',
      statusTone: 'normal',
      analysisState: 'idle',
      tasks: [],
      telemetryEvents: [],
      rejectedRecommendationIds: [],
      undoStack: [],
      redoStack: [],
      undoNames: [],
      redoNames: []
    })
  },

  setProjectPath: (path) => {
    set({ projectPath: path })
  },

  addMedia: (media) => set((state) => {
    const nextProject = pushUndo(state, '导入素材')

    if (media.kind !== 'video') {
      if (media.kind === 'audio' && media.durationMs && media.durationMs > 0) {
        appendAudioClip(nextProject, media)
      }
      nextProject.media = [...nextProject.media, media]

      return {
        project: nextProject,
        status: media.kind === 'audio' ? '已导入音频素材' : '已导入图片素材',
        statusTone: 'success',
        error: undefined
      }
    }

    const hasVideoTrack = nextProject.tracks.some((track) => track.kind === 'video')
    const trackId = hasVideoTrack ? nextProject.tracks.find((track) => track.kind === 'video')!.id : crypto.randomUUID()
    const existingVideoTrack = nextProject.tracks.find((track) => track.id === trackId)
    const timelineStartMs = Math.max(0, ...(existingVideoTrack?.clips.map((clip) => clip.timelineEndMs) ?? []))
    const durationMs = media.durationMs ?? 0
    const clip: TimelineClip = {
      id: crypto.randomUUID(),
      mediaId: media.id,
      trackId,
      sourceStartMs: 0,
      sourceEndMs: durationMs,
      timelineStartMs,
      timelineEndMs: timelineStartMs + durationMs
    }

    if (hasVideoTrack) {
      nextProject.tracks = nextProject.tracks.map((track) => (
        track.id === trackId ? { ...track, clips: [...track.clips, clip] } : track
      ))
    } else {
      nextProject.tracks = [{ id: trackId, kind: 'video', name: '视频轨', clips: [clip] }, ...nextProject.tracks]
    }

    nextProject.media = [...nextProject.media, media]
    nextProject.productClips = []

    return {
      project: nextProject,
      activeMediaId: media.id,
      recommendations: [],
      keepSegments: media.durationMs ? [{ startMs: 0, endMs: media.durationMs }] : [],
      status: '已导入视频，请导入 SRT 字幕或配置语音识别后点击分析',
      statusTone: 'success',
      analysisState: 'idle',
      error: undefined
    }
  }),

  setActiveMedia: (mediaId) => set((state) => {
    const media = state.project.media.find((item) => item.id === mediaId)
    if (!media || (media.kind !== 'video' && media.kind !== 'audio')) {
      return { status: '请选择视频或音频素材', statusTone: 'error' }
    }

    return {
      activeMediaId: media.id,
      suggestions: [],
      recommendations: [],
      keepSegments: media.durationMs ? [{ startMs: 0, endMs: media.durationMs }] : [],
      exceedsMaxCutRatio: false,
      selectedClipId: undefined,
      currentTimeMs: 0,
      analysisState: 'idle',
      status: `当前素材：${fileNameFromPath(media.path)}`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  setTemplate: (templateId, durationMs) => set((state) => {
    const nextProject = pushUndo(state, '切换模板')
    nextProject.selectedTemplateId = templateId
    return {
      project: nextProject,
      recommendations: getTemplateRecommendations(templateId, durationMs ?? getActiveMedia(state.project, state.activeMediaId)?.durationMs ?? 120_000),
      status: `已切换模板：${templateLabel(templateId)}`,
      statusTone: 'normal'
    }
  }),

  setOutputAspectRatio: (aspectRatio) => set((state) => {
    const nextProject = pushUndo(state, '切换输出比例')
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      aspectRatio
    }

    return {
      project: nextProject,
      status: `输出比例已切换为 ${aspectRatio}`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  toggleOutputAspectRatio: (aspectRatio) => set((state) => {
    const nextProject = pushUndo(state, '切换多比例输出')
    const before = nextProject.outputSettings.aspectRatios?.includes(aspectRatio) ?? nextProject.outputSettings.aspectRatio === aspectRatio
    nextProject.outputSettings = toggleExportAspectRatio(nextProject.outputSettings, aspectRatio)
    const after = nextProject.outputSettings.aspectRatios?.includes(aspectRatio) ?? false

    return {
      project: nextProject,
      status: before && !after ? `已移除 ${aspectRatio} 输出` : `已加入 ${aspectRatio} 输出`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  setPlatformPreset: (presetId) => set((state) => {
    const nextProject = pushUndo(state, '切换平台预设')
    nextProject.outputSettings = applyPlatformPreset(nextProject.outputSettings, presetId)

    return {
      project: nextProject,
      status: `已切换平台预设：${platformPresetLabel(presetId)}`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  setPerformanceMode: (mode) => set((state) => {
    const nextProject = pushUndo(state, '切换性能模式')
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      performanceMode: mode
    }

    return {
      project: nextProject,
      status: `性能模式已切换为 ${performanceModeLabel(mode)}`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  setSafeFrameEnabled: (enabled) => set((state) => {
    const nextProject = pushUndo(state, '切换安全框')
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      safeFrameEnabled: enabled
    }

    return {
      project: nextProject,
      status: enabled ? '安全框已开启' : '安全框已关闭',
      statusTone: 'normal',
      error: undefined
    }
  }),

  setTransitionKind: (transitionKind) => set((state) => {
    const nextProject = pushUndo(state, '切换转场')
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      transitionKind
    }

    return {
      project: nextProject,
      status: `转场已切换为 ${transitionLabel(transitionKind)}`,
      statusTone: 'normal',
      error: undefined
    }
  }),

  setSubtitlesEnabled: (enabled) => set((state) => {
    const nextProject = pushUndo(state, '切换字幕烧录')
    nextProject.outputSettings = {
      ...nextProject.outputSettings,
      subtitlesEnabled: enabled
    }

    return {
      project: nextProject,
      status: enabled ? '字幕烧录已开启' : '字幕烧录已关闭',
      statusTone: 'normal',
      error: undefined
    }
  }),

  recordExportHistory: (item) => set((state) => {
    const nextProject = normalizeProject(structuredClone(state.project))
    nextProject.exportHistory = [
      {
        id: item.id ?? crypto.randomUUID(),
        ...item,
        createdAt: item.createdAt ?? new Date().toISOString()
      },
      ...(nextProject.exportHistory ?? [])
    ].slice(0, 20)

    return {
      project: nextProject
    }
  }),

  setMediaThumbnail: (mediaId, thumbnailPath) => set((state) => {
    if (!state.project.media.some((media) => media.id === mediaId)) {
      return { status: '素材不存在', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '生成封面')
    nextProject.media = nextProject.media.map((media) => (
      media.id === mediaId
        ? {
            ...media,
            workingFiles: {
              ...media.workingFiles,
              thumbnailPath
            }
          }
        : media
    ))

    return {
      project: nextProject,
      status: '封面已生成',
      statusTone: 'success',
      error: undefined
    }
  }),

  setAudioAnalysisResult: (result) => set((state) => {
    const nextProject = pushUndo(state, '保存音频分析')
    nextProject.audioAnalysis = structuredClone(result)

    return {
      project: nextProject,
      analysisState: 'done',
      status: '音频分析结果已保存',
      statusTone: 'success',
      error: undefined
    }
  }),

  setSmartEditMode: (mode) => set((state) => {
    const nextProject = pushUndo(state, '切换智能成片模式')
    nextProject.smartEdit = {
      ...createDefaultSmartEditState(mode),
      ...nextProject.smartEdit,
      mode
    }

    return {
      project: nextProject,
      status: '智能成片模式已更新',
      statusTone: 'normal',
      error: undefined
    }
  }),

  setSmartEditResult: (result) => set((state) => {
    const nextProject = pushUndo(state, '保存智能成片结果')
    const mode = nextProject.smartEdit?.mode ?? 'vlog'
    nextProject.smartEdit = {
      ...createDefaultSmartEditState(mode),
      ...structuredClone(result),
      mode
    }

    return {
      project: nextProject,
      analysisState: 'done',
      status: '智能成片结果已保存',
      statusTone: 'success',
      error: undefined
    }
  }),

  applySmartEditPlan: (segmentIds) => set((state) => {
    const media = state.project.media.find((item) => item.id === state.activeMediaId)
    if (!media || media.kind !== 'video') {
      return { error: '请先选择视频素材', status: '请先选择视频素材', statusTone: 'error' }
    }

    const recommendationsById = new Map(state.recommendations.map((item) => [item.id, item]))
    const keepSegments = segmentIds.flatMap((segmentId) => {
      const recommendation = recommendationsById.get(segmentId)
      return recommendation ? [{ startMs: recommendation.startMs, endMs: recommendation.endMs }] : []
    })
    if (keepSegments.length === 0) {
      return { error: '暂无可应用的智能片段', status: '暂无可应用的智能片段', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '应用智能粗剪方案')
    applyKeepSegmentsToVideoTrack(nextProject, media, keepSegments)
    clearAppliedKnowledgeCreatorPlanMarker(nextProject)

    return {
      project: nextProject,
      keepSegments,
      selectedClipId: undefined,
      status: '已应用智能粗剪方案',
      statusTone: 'success',
      error: undefined
    }
  }),

  generateKnowledgeCreatorDraft: () => set((state) => {
    try {
      const snapshot = buildKnowledgeCreatorSnapshot(state.project)
      const nextProject = pushUndo(state, '生成知识博主第一版草稿')
      nextProject.knowledgeCreatorVersions = generateKnowledgeCreatorVersions(snapshot)

      return {
        project: nextProject,
        knowledgeCreatorPreview: undefined,
        status: '已生成知识博主第一版草稿',
        statusTone: 'success',
        error: undefined
      }
    } catch (error) {
      const message = toFriendlyError(error)

      return {
        error: message,
        status: message,
        statusTone: 'error'
      }
    }
  }),

  setKnowledgeCreatorPreview: (kind) => set((state) => {
    const versions = state.project.knowledgeCreatorVersions
    if (!versions) {
      return {
        error: '缺少知识博主版本计划',
        status: '缺少知识博主版本计划',
        statusTone: 'error'
      }
    }

    const planStatus = evaluateKnowledgeCreatorPlanStatus(state.project, versions)
    if (planStatus.state !== 'ready') {
      const message = planStatus.reasons[0] ?? '知识博主版本计划不可用'
      return {
        error: message,
        status: message,
        statusTone: 'error'
      }
    }

    const preview = buildKnowledgePreviewRenderState(
      state.project,
      getKnowledgeCreatorPlan(versions, kind),
      versions.warnings
    )

    return {
      knowledgeCreatorPreview: preview,
      currentTimeMs: 0,
      status: kind === 'short' ? '已预览知识博主短版' : '已预览知识博主完整版',
      statusTone: 'normal',
      error: undefined
    }
  }),

  clearKnowledgeCreatorPreview: () => set({
    knowledgeCreatorPreview: undefined,
    status: '已退出预览',
    statusTone: 'normal',
    error: undefined
  }),

  applyKnowledgeCreatorCommand: (command) => set((state) => {
    const versions = state.project.knowledgeCreatorVersions
    if (!versions) {
      return {
        error: '缺少知识博主版本计划',
        status: '缺少知识博主版本计划',
        statusTone: 'error'
      }
    }

    const planStatus = evaluateKnowledgeCreatorPlanStatus(state.project, versions)
    if (planStatus.state !== 'ready') {
      const message = planStatus.reasons[0] ?? '知识博主版本计划不可用'
      return {
        error: message,
        status: message,
        statusTone: 'error'
      }
    }

    const nextProject = pushUndo(state, '调整知识博主短版')
    nextProject.knowledgeCreatorVersions = applyKnowledgeCreatorCommandToVersions(versions, command)

    return {
      project: nextProject,
      knowledgeCreatorPreview: undefined,
      status: knowledgeCreatorCommandStatus(command),
      statusTone: 'success',
      error: undefined
    }
  }),

  applyKnowledgeCreatorPlan: (kind) => set((state) => {
    const versions = state.project.knowledgeCreatorVersions
    if (!versions) {
      return {
        error: '缺少知识博主版本计划',
        status: '缺少知识博主版本计划',
        statusTone: 'error'
      }
    }

    const planStatus = evaluateKnowledgeCreatorPlanStatus(state.project, versions)
    if (planStatus.state !== 'ready') {
      const message = planStatus.reasons[0] ?? '知识博主版本计划不可用'
      return {
        error: message,
        status: message,
        statusTone: 'error'
      }
    }

    const validationWarnings = validateKnowledgeCreatorVersions(versions)
    const plan = getKnowledgeCreatorPlan(versions, kind)
    const preview = buildKnowledgePreviewRenderState(
      state.project,
      plan,
      versions.warnings
    )
    const blockingWarnings = [...validationWarnings, ...preview.warnings].filter((warning) => warning.severity === 'blocking')
    if (blockingWarnings.length > 0) {
      const message = blockingWarnings[0]?.message ?? '知识博主版本计划不可应用'
      return {
        error: message,
        status: message,
        statusTone: 'error'
      }
    }

    const nextProject = pushUndo(state, kind === 'short' ? '应用知识博主短版' : '应用知识博主完整版')
    nextProject.tracks = [
      ...preview.tracks,
      ...nextProject.tracks.filter((track) => track.kind !== 'video')
    ]
    nextProject.subtitles = structuredClone(preview.subtitleTracks)
    nextProject.knowledgeCreatorVersions = {
      ...structuredClone(versions),
      appliedPlan: kind
    }

    return {
      project: nextProject,
      knowledgeCreatorPreview: preview,
      keepSegments: planToKeepSegments(plan),
      selectedClipId: undefined,
      currentTimeMs: 0,
      status: kind === 'short' ? '已应用知识博主短版' : '已应用知识博主完整版',
      statusTone: 'success',
      error: undefined
    }
  }),

  clearAnalysisResults: () => set((state) => {
    const nextProject = pushUndo(state, '清空分析结果')
    const mode = nextProject.smartEdit?.mode ?? 'vlog'
    nextProject.audioAnalysis = createDefaultAudioAnalysisResult()
    nextProject.smartEdit = createDefaultSmartEditState(mode)

    return {
      project: nextProject,
      analysisState: 'idle',
      status: '已清空分析结果',
      statusTone: 'normal',
      error: undefined
    }
  }),

  setSuggestionsFromSilence: (durationMs, ranges, sceneBoundaries) => {
    const plan = createClipPlan({ durationMs, silenceRanges: ranges, sceneBoundaries, settings: defaultClipSettings })
    set({
      suggestions: plan.suggestions,
      keepSegments: plan.keepSegments,
      exceedsMaxCutRatio: plan.exceedsMaxCutRatio
    })
    return plan
  },

  generateRecommendations: (durationMs) => {
    const state = get()
    const subtitleTrack = state.project.subtitles[0]
    const hasSubtitles = subtitleTrack?.cues && subtitleTrack.cues.length > 0

    if (!hasSubtitles) {
      set({
        recommendations: [],
        status: '请先导入 SRT 字幕，或配置语音识别引擎',
        statusTone: 'error'
      })
      return []
    }

    const cues = subtitleTrack.cues
    const durationSec = durationMs / 1000

    // 根据视频时长确定目标片段数和片段长度
    let targetCount: number
    let segmentLength: number

    if (durationSec <= 15) {
      targetCount = 1
      segmentLength = durationMs
    } else if (durationSec <= 45) {
      targetCount = Math.min(4, Math.max(2, Math.floor(durationSec / 12)))
      segmentLength = 10_000
    } else if (durationSec <= 120) {
      targetCount = Math.min(6, Math.max(3, Math.floor(durationSec / 20)))
      segmentLength = 12_000
    } else {
      targetCount = Math.min(8, Math.max(4, Math.floor(durationSec / 25)))
      segmentLength = 15_000
    }

    const recommendations: AiRecommendation[] = []
    const reasons = [
      '信息密度高，适合短视频传播',
      '内容完整，适合单独发布',
      '适合作为口播视频开头',
      '时间长度适合短视频平台',
      '话题切入自然，可作为独立片段'
    ]

    // 从字幕中生成推荐片段
    let currentStart = 0
    let currentCueIndex = 0

    while (currentStart < durationMs && recommendations.length < targetCount) {
      const targetEnd = Math.min(currentStart + segmentLength, durationMs)

      // 找到这个时间范围内的字幕
      const rangeCues = cues.filter(c => c.startMs >= currentStart && c.startMs < targetEnd)

      if (rangeCues.length > 0) {
        // 取第一句字幕的前 20 个字作为标题
        const firstCueText = rangeCues[0].text
        const title = firstCueText.length > 20 ? firstCueText.substring(0, 20) + '...' : firstCueText

        // 计算实际的开始和结束时间
        const startMs = rangeCues[0].startMs
        const endMs = Math.min(rangeCues[rangeCues.length - 1].endMs, targetEnd)

        if (endMs - startMs >= 5_000) {
          recommendations.push({
            id: `rec-${recommendations.length + 1}`,
            templateId: state.project.selectedTemplateId,
            startMs,
            endMs,
            title,
            reason: reasons[recommendations.length % reasons.length]
          })
        }
      }

      currentStart = targetEnd
    }

    // 如果推荐片段不足，使用均匀分割
    if (recommendations.length < targetCount && cues.length > 0) {
      const segmentSize = durationMs / targetCount

      for (let i = recommendations.length; i < targetCount; i++) {
        const startMs = Math.round(i * segmentSize)
        const endMs = Math.round(Math.min((i + 1) * segmentSize, durationMs))

        // 找到这个时间点附近的字幕
        const nearCue = cues.find(c => c.startMs >= startMs && c.startMs < endMs)
        if (nearCue) {
          const title = nearCue.text.length > 20 ? nearCue.text.substring(0, 20) + '...' : nearCue.text

          recommendations.push({
            id: `rec-${recommendations.length + 1}`,
            templateId: state.project.selectedTemplateId,
            startMs,
            endMs,
            title,
            reason: reasons[recommendations.length % reasons.length]
          })
        }
      }
    }

    set({
      recommendations,
      analysisState: 'done',
      status: `已生成 ${recommendations.length} 条剪辑建议`,
      statusTone: 'success'
    })

    return recommendations
  },

  rejectRecommendation: (recommendationId) => set((state) => ({
    rejectedRecommendationIds: state.rejectedRecommendationIds.includes(recommendationId)
      ? state.rejectedRecommendationIds
      : [...state.rejectedRecommendationIds, recommendationId],
    recommendations: state.recommendations.filter((item) => item.id !== recommendationId),
    status: '已拒绝该剪辑建议',
    statusTone: 'normal'
  })),













  addProductClip: (recommendation) => set((state) => {
    if (!state.project.media.length) {
      return { status: '请先导入视频并点击分析', statusTone: 'error' }
    }

    if (state.project.productClips.some((clip) => clip.sourceRecommendationId === recommendation.id)) {
      return { status: '该片段已添加', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '添加成品片段')
    const newClip = productClipFromRecommendation(recommendation, nextProject.productClips.length)
    nextProject.productClips = [
      ...nextProject.productClips,
      newClip
    ]

    return {
      project: nextProject,
      keepSegments: productClipsToSegments(nextProject),
      status: `已添加成品片段：${newClip.name}`,
      statusTone: 'success',
      error: undefined
    }
  }),

  removeProductClip: (clipId) => set((state) => {
    const nextProject = pushUndo(state, '删除成品片段')
    nextProject.productClips = nextProject.productClips.filter((clip) => clip.id !== clipId)
    return {
      project: nextProject,
      keepSegments: productClipsToSegments(nextProject),
      status: '已删除成品片段',
      statusTone: 'normal'
    }
  }),

  setProductClipStatus: (clipId, status, outputPath?: string) => set((state) => {
    const nextProject = {
      ...state.project,
      productClips: state.project.productClips.map((clip) =>
        clip.id === clipId
          ? { ...clip, status, ...(outputPath !== undefined ? { outputPath } : {}) }
          : clip
      )
    }
    return { project: nextProject }
  }),

  applySuggestions: () => set((state) => {
    const media = state.project.media.find((item) => item.id === state.activeMediaId)
    if (!media || media.kind !== 'video') {
      return { error: '请先导入视频', status: '请先导入视频', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '应用剪辑建议')
    applyKeepSegmentsToVideoTrack(nextProject, media, state.keepSegments)
    clearAppliedKnowledgeCreatorPlanMarker(nextProject)

    return {
      project: nextProject,
      selectedClipId: undefined,
      status: '已应用剪辑建议',
      statusTone: 'success',
      error: undefined
    }
  }),

  setSubtitleCues: (cues) => set((state) => {
    const nextProject = pushUndo(state, '更新字幕')
    const existing = nextProject.subtitles[0]
    nextProject.subtitles = [{
      id: existing?.id ?? crypto.randomUUID(),
      name: existing?.name ?? '字幕轨',
      language: existing?.language ?? 'zh-CN',
      cues: cues.map((cue) => withSubtitleWords(cue)),
      style: existing?.style ?? defaultSubtitleStyle
    }]
    return { project: nextProject, status: `已识别 ${cues.length} 条字幕`, statusTone: 'success', error: undefined }
  }),

  updateSubtitleCue: (cueId, patch) => set((state) => {
    const nextProject = pushUndo(state, '编辑字幕')
    nextProject.subtitles = nextProject.subtitles.map((track) => ({
      ...track,
      cues: track.cues.map((cue) => cue.id === cueId ? withSubtitleWords({ ...cue, ...patch }, patch.text !== undefined || patch.startMs !== undefined || patch.endMs !== undefined) : cue)
    }))
    return { project: nextProject, status: '字幕已更新', statusTone: 'normal' }
  }),

  deleteSubtitleCue: (cueId) => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    const cue = subtitleTrack?.cues.find((item) => item.id === cueId)
    if (!cue) {
      return { status: '字幕不存在', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '删除字幕')
    nextProject.subtitles = nextProject.subtitles.map((track) => ({
      ...track,
      cues: track.cues.filter((item) => item.id !== cueId)
    }))

    const activeMedia = getActiveMedia(nextProject, state.activeMediaId)
    let keepSegments = state.keepSegments
    if (activeMedia?.kind === 'video' && activeMedia.durationMs) {
      keepSegments = removeRangesFromKeepRanges(getBaseKeepSegments(nextProject, activeMedia.durationMs), [
        { startMs: cue.startMs, endMs: cue.endMs }
      ])
      applyKeepSegmentsToVideoTrack(nextProject, activeMedia, keepSegments)
    }

    return {
      project: nextProject,
      keepSegments,
      recommendations: [],
      selectedClipId: undefined,
      analysisState: 'idle',
      status: activeMedia?.kind === 'video' ? '已删除字幕并剪除对应视频段' : '已删除字幕',
      statusTone: 'success',
      error: undefined
    }
  }),

  deleteSubtitleWord: (cueId, wordId) => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    const cue = subtitleTrack?.cues.find((item) => item.id === cueId)
    const word = cue?.words?.find((item) => item.id === wordId)
    if (!cue || !word) {
      return { status: '字幕词不存在', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '删除字幕词')
    nextProject.subtitles = nextProject.subtitles.map((track) => ({
      ...track,
      cues: track.cues.flatMap((item) => {
        if (item.id !== cueId) {
          return [item]
        }

        const words = (item.words ?? []).filter((candidate) => candidate.id !== wordId)
        if (words.length === 0) {
          return []
        }

        return [{
          ...item,
          words,
          text: joinSubtitleWords(words, /\s/.test(item.text)),
          startMs: Math.min(...words.map((candidate) => candidate.startMs)),
          endMs: Math.max(...words.map((candidate) => candidate.endMs))
        }]
      })
    }))

    const activeMedia = getActiveMedia(nextProject, state.activeMediaId)
    let keepSegments = state.keepSegments
    if (activeMedia?.kind === 'video' && activeMedia.durationMs) {
      keepSegments = removeRangesFromKeepRanges(getBaseKeepSegments(nextProject, activeMedia.durationMs), [
        { startMs: word.startMs, endMs: word.endMs }
      ])
      applyKeepSegmentsToVideoTrack(nextProject, activeMedia, keepSegments)
    }

    return {
      project: nextProject,
      keepSegments,
      recommendations: [],
      selectedClipId: undefined,
      analysisState: 'idle',
      status: `已删除词：${word.text}`,
      statusTone: 'success',
      error: undefined
    }
  }),

  cleanSubtitleFillers: () => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    if (!subtitleTrack?.cues.length) {
      return { status: '暂无字幕可清理', statusTone: 'normal' }
    }

    const cleanup = cleanFillerWords(subtitleTrack.cues)
    const usedWordTimings = subtitleTrack.cues.some((cue) => cue.words?.length)
    const originalTextById = new Map(subtitleTrack.cues.map((cue) => [cue.id, cue.text]))
    const changedText = cleanup.cues.some((cue) => originalTextById.get(cue.id) !== cue.text)
    if (cleanup.cutRanges.length === 0 && !changedText) {
      return { status: '未发现语气词', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '清理语气词')
    nextProject.subtitles = nextProject.subtitles.map((track, index) => (
      index === 0 ? { ...track, cues: cleanup.cues } : track
    ))

    const activeMedia = getActiveMedia(nextProject, state.activeMediaId)
    let keepSegments = state.keepSegments
    if (activeMedia?.durationMs && cleanup.cutRanges.length > 0) {
      keepSegments = removeRangesFromKeepRanges(
        getBaseKeepSegments(nextProject, activeMedia.durationMs),
        cleanup.cutRanges
      )
      applyKeepSegmentsToVideoTrack(nextProject, activeMedia, keepSegments)
    }

    return {
      project: nextProject,
      keepSegments,
      recommendations: [],
      selectedClipId: undefined,
      analysisState: 'idle',
      status: cleanup.cutRanges.length > 0
        ? usedWordTimings ? `已清理 ${cleanup.removedWordCount} 个语气词` : `已清理 ${cleanup.cutRanges.length} 段语气词`
        : '已清理字幕语气词',
      statusTone: 'success',
      error: undefined
    }
  }),

  compressLongPauses: () => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    if (!subtitleTrack?.cues.length) {
      return { status: '暂无字幕可压缩停顿', statusTone: 'normal' }
    }

    const activeMedia = getActiveMedia(state.project, state.activeMediaId)
    if (!activeMedia?.durationMs || activeMedia.kind !== 'video') {
      return { status: '请先导入视频', statusTone: 'error' }
    }

    const compression = buildPauseCompressionRanges(subtitleTrack.cues)
    if (compression.cutRanges.length === 0) {
      return { status: '未发现需要压缩的长停顿', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '压缩长停顿')
    const nextActiveMedia = getActiveMedia(nextProject, state.activeMediaId)
    if (!nextActiveMedia?.durationMs) {
      return { status: '请先导入视频', statusTone: 'error' }
    }

    const keepSegments = removeRangesFromKeepRanges(
      getBaseKeepSegments(nextProject, nextActiveMedia.durationMs),
      compression.cutRanges
    )
    applyKeepSegmentsToVideoTrack(nextProject, nextActiveMedia, keepSegments)

    return {
      project: nextProject,
      keepSegments,
      recommendations: [],
      selectedClipId: undefined,
      analysisState: 'idle',
      status: `已压缩 ${compression.compressedCount} 段长停顿，保留自然停顿`,
      statusTone: 'success',
      error: undefined
    }
  }),

  detectSpeechIssues: () => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    if (!subtitleTrack?.cues.length) {
      return { status: '暂无字幕可识别口误', statusTone: 'normal' }
    }

    const issues = detectSpeechMistakes(subtitleTrack.cues)
    if (issues.length === 0) {
      return { status: '未发现明显口误', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '标记口误')
    nextProject.markers = [
      ...(nextProject.markers ?? []),
      ...issues.map((issue) => ({
        id: crypto.randomUUID(),
        kind: 'issue' as const,
        label: `口误：${issue.label}`,
        timeMs: issue.startMs
      }))
    ].sort((left, right) => left.timeMs - right.timeMs)

    return {
      project: nextProject,
      status: `已标记 ${issues.length} 个口误片段`,
      statusTone: 'success',
      error: undefined
    }
  }),

  detectSpeakers: () => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    if (!subtitleTrack?.cues.length) {
      return { status: '暂无字幕可识别说话人', statusTone: 'normal' }
    }

    const diarization = diarizeTranscriptSpeakers(subtitleTrack.cues)
    if (diarization.speakers.length < 2) {
      return { status: '未识别到多位说话人', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '识别说话人')
    nextProject.subtitles = nextProject.subtitles.map((track, index) => (
      index === 0 ? { ...track, cues: diarization.cues.map((cue) => withSubtitleWords(cue, true)) } : track
    ))
    nextProject.speakers = diarization.speakers

    return {
      project: nextProject,
      status: `已识别 ${diarization.speakers.length} 位说话人`,
      statusTone: 'success',
      error: undefined
    }
  }),

  renameSpeaker: (speakerId, name) => set((state) => {
    const nextName = name.trim()
    if (!nextName) {
      return { status: '说话人名称不能为空', statusTone: 'error' }
    }
    if (!state.project.speakers.some((speaker) => speaker.id === speakerId)) {
      return { status: '说话人不存在', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '重命名说话人')
    nextProject.speakers = nextProject.speakers.map((speaker) => (
      speaker.id === speakerId ? { ...speaker, name: nextName } : speaker
    ))
    nextProject.subtitles = nextProject.subtitles.map((track) => ({
      ...track,
      cues: track.cues.map((cue) => (
        cue.speakerId === speakerId ? { ...cue, speakerName: nextName } : cue
      ))
    }))

    return {
      project: nextProject,
      status: `说话人已重命名为 ${nextName}`,
      statusTone: 'success',
      error: undefined
    }
  }),

  applyMulticamSwitches: (cameras, options) => set((state) => {
    const subtitleTrack = state.project.subtitles[0]
    if (!subtitleTrack?.cues.length) {
      return { status: '暂无字幕可生成多机位', statusTone: 'normal' }
    }

    const videoMediaById = new Map(state.project.media
      .filter((item) => item.kind === 'video')
      .map((item) => [item.id, item]))
    const missingCamera = cameras.find((camera) => !videoMediaById.has(camera.id))
    if (missingCamera) {
      const error = `多机位素材不存在：${missingCamera.id}`
      return { status: error, statusTone: 'error', error }
    }

    const switches = planMulticamSwitches(subtitleTrack.cues, cameras, options)
    if (switches.length === 0) {
      return { status: '未生成多机位切换', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '生成多机位切换')
    applyMulticamSwitchesToVideoTrack(nextProject, switches)
    clearAppliedKnowledgeCreatorPlanMarker(nextProject)

    return {
      project: nextProject,
      keepSegments: getKeepSegmentsFromProject(nextProject),
      recommendations: [],
      selectedClipId: undefined,
      analysisState: 'idle',
      status: `已生成 ${switches.length} 段多机位切换`,
      statusTone: 'success',
      error: undefined
    }
  }),

  setMulticamSpeakerCamera: (speakerId, mediaId) => set((state) => {
    const nextProject = pushUndo(state, '设置多机位映射')
    const speakerCameraMediaIds = { ...(nextProject.multicam?.speakerCameraMediaIds ?? {}) }
    if (mediaId) {
      speakerCameraMediaIds[speakerId] = mediaId
    } else {
      delete speakerCameraMediaIds[speakerId]
    }

    nextProject.multicam = {
      speakerCameraMediaIds,
      ...(nextProject.multicam?.wideCameraMediaId ? { wideCameraMediaId: nextProject.multicam.wideCameraMediaId } : {})
    }

    return {
      project: nextProject,
      status: '多机位映射已更新',
      statusTone: 'success',
      error: undefined
    }
  }),

  setMulticamWideCamera: (mediaId) => set((state) => {
    const nextProject = pushUndo(state, '设置多机位全景')
    nextProject.multicam = {
      speakerCameraMediaIds: nextProject.multicam?.speakerCameraMediaIds ?? {},
      ...(mediaId ? { wideCameraMediaId: mediaId } : {})
    }

    return {
      project: nextProject,
      status: '多机位全景已更新',
      statusTone: 'success',
      error: undefined
    }
  }),

  splitSelectedClip: () => set((state) => {
    if (!state.selectedClipId) {
      return { status: '请先选择要分割的片段', statusTone: 'normal' }
    }

    const selected = findTimelineClip(state.project, state.selectedClipId)
    if (!selected) {
      return { selectedClipId: undefined, status: '片段不存在', statusTone: 'normal' }
    }
    if (selected.track.locked) {
      return { status: '轨道已锁定，无法分割片段', statusTone: 'error' }
    }
    if (selected.clip.locked) {
      return { status: '片段已锁定，无法分割', statusTone: 'error' }
    }

    const splitTimeMs = Math.round(state.currentTimeMs)
    if (splitTimeMs <= selected.clip.timelineStartMs || splitTimeMs >= selected.clip.timelineEndMs) {
      return { status: '请将播放头移动到片段内部', statusTone: 'error' }
    }

    const sourceSplitMs = selected.clip.sourceStartMs + splitTimeMs - selected.clip.timelineStartMs
    const rightClipId = crypto.randomUUID()
    const nextProject = pushUndo(state, '分割片段')
    nextProject.tracks = nextProject.tracks.map((track) => {
      if (track.id !== selected.track.id) {
        return track
      }

      return {
        ...track,
        clips: track.clips.flatMap((clip) => clip.id === state.selectedClipId
          ? [
              { ...clip, sourceEndMs: sourceSplitMs, timelineEndMs: splitTimeMs },
              { ...clip, id: rightClipId, sourceStartMs: sourceSplitMs, timelineStartMs: splitTimeMs }
            ]
          : [clip])
      }
    })
    clearAppliedKnowledgeCreatorPlanMarker(nextProject)

    return {
      project: nextProject,
      keepSegments: getKeepSegmentsFromProject(nextProject),
      selectedClipId: rightClipId,
      status: '已在播放头处分割片段',
      statusTone: 'success',
      error: undefined
    }
  }),

  deleteSelectedClip: () => set((state) => {
    if (!state.selectedClipId) {
      return {}
    }

    const selected = findTimelineClip(state.project, state.selectedClipId)
    if (!selected) {
      return { selectedClipId: undefined, status: '片段不存在', statusTone: 'normal' }
    }
    if (selected.track.locked) {
      return { status: '轨道已锁定，无法删除片段', statusTone: 'error' }
    }
    if (selected.clip.locked) {
      return { status: '片段已锁定，无法删除', statusTone: 'error' }
    }

    const nextProject = pushUndo(state, '删除片段')
    nextProject.tracks = nextProject.tracks.map((track) => {
      const deletedClip = track.clips.find((clip) => clip.id === state.selectedClipId)
      if (!deletedClip) {
        return track
      }

      const rippleOffsetMs = deletedClip.timelineEndMs - deletedClip.timelineStartMs
      return {
        ...track,
        clips: track.clips
          .filter((clip) => clip.id !== state.selectedClipId)
          .map((clip) => {
            if (clip.timelineStartMs < deletedClip.timelineEndMs) {
              return clip
            }

            return {
              ...clip,
              timelineStartMs: Math.max(0, clip.timelineStartMs - rippleOffsetMs),
              timelineEndMs: Math.max(0, clip.timelineEndMs - rippleOffsetMs)
            }
          })
      }
    })
    clearAppliedKnowledgeCreatorPlanMarker(nextProject)

    return {
      project: nextProject,
      keepSegments: getKeepSegmentsFromProject(nextProject),
      selectedClipId: undefined,
      status: '已删除片段',
      statusTone: 'normal'
    }
  }),

  toggleClipLock: (clipId) => set((state) => {
    const selected = findTimelineClip(state.project, clipId)
    if (!selected) {
      return { status: '片段不存在', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '锁定或解锁片段')
    let locked = false
    nextProject.tracks = nextProject.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => {
        if (clip.id !== clipId) {
          return clip
        }
        locked = !clip.locked
        return { ...clip, locked }
      })
    }))

    return {
      project: nextProject,
      status: locked ? '已锁定片段' : '已解锁片段',
      statusTone: 'normal'
    }
  }),

  toggleTrackLock: (trackId) => set((state) => {
    const track = state.project.tracks.find((item) => item.id === trackId)
    if (!track) {
      return { status: '轨道不存在', statusTone: 'normal' }
    }

    const nextProject = pushUndo(state, '锁定或解锁轨道')
    let locked = false
    nextProject.tracks = nextProject.tracks.map((item) => {
      if (item.id !== trackId) {
        return item
      }
      locked = !item.locked
      return { ...item, locked }
    })

    return {
      project: nextProject,
      status: locked ? '已锁定轨道' : '已解锁轨道',
      statusTone: 'normal'
    }
  }),

  addTimelineMarker: (kind) => set((state) => {
    const nextProject = pushUndo(state, '添加时间线标记')
    const label = markerLabel(kind)
    nextProject.markers = [
      ...(nextProject.markers ?? []),
      {
        id: crypto.randomUUID(),
        kind,
        label,
        timeMs: Math.max(0, Math.round(state.currentTimeMs))
      }
    ].sort((left, right) => left.timeMs - right.timeMs)

    return {
      project: nextProject,
      status: `已添加${label}标记`,
      statusTone: 'success',
      error: undefined
    }
  }),

  selectClip: (clipId) => set({ selectedClipId: clipId }),
  setCurrentTime: (timeMs) => set({ currentTimeMs: timeMs }),
  setAnalysisState: (analysisState) => set({ analysisState }),

  undo: () => set((state) => {
    const previous = state.undoStack.at(-1)
    if (!previous) {
      return { status: '暂无可撤销操作', statusTone: 'normal' }
    }

    const operationName = state.undoNames.at(-1) ?? '编辑项目'
    const current = structuredClone(state.project)
    return {
      project: previous,
      keepSegments: getRestoredKeepSegments(previous),
      undoStack: state.undoStack.slice(0, -1),
      undoNames: state.undoNames.slice(0, -1),
      redoStack: [...state.redoStack, current],
      redoNames: [...state.redoNames, operationName],
      selectedClipId: undefined,
      status: `已撤销：${operationName}`,
      statusTone: 'success'
    }
  }),

  redo: () => set((state) => {
    const next = state.redoStack.at(-1)
    if (!next) {
      return { status: '暂无可重做操作', statusTone: 'normal' }
    }

    const operationName = state.redoNames.at(-1) ?? '编辑项目'
    return {
      project: next,
      keepSegments: getRestoredKeepSegments(next),
      undoStack: [...state.undoStack, structuredClone(state.project)],
      undoNames: [...state.undoNames, operationName],
      redoStack: state.redoStack.slice(0, -1),
      redoNames: state.redoNames.slice(0, -1),
      selectedClipId: undefined,
      status: `已重做：${operationName}`,
      statusTone: 'success'
    }
  })
}))

export function getActiveMedia(project: ProjectFile, activeMediaId?: string): MediaAsset | undefined {
  return project.media.find((item) => item.id === activeMediaId) ?? project.media[0]
}

function findTimelineClip(project: ProjectFile, clipId: string) {
  for (const track of project.tracks) {
    const clip = track.clips.find((item) => item.id === clipId)
    if (clip) {
      return { track, clip }
    }
  }
  return undefined
}

export function getProjectDuration(project: ProjectFile): number {
  return Math.max(0, ...project.tracks.flatMap((track) => track.clips.map((clip) => clip.timelineEndMs)))
}

export function getKeepSegmentsFromProject(project: ProjectFile): TimeRange[] {
  return buildTimelineCompositionPlan(project).singleSourceVideoExport?.keepSegments ?? []
}

export function productClipsToSegments(project: ProjectFile): TimeRange[] {
  return project.productClips.map((clip) => ({ startMs: clip.startMs, endMs: clip.endMs }))
}

export function getExportSegmentsFromProject(project: ProjectFile): TimeRange[] {
  const renderedSegments = project.productClips
    .filter((clip) => clip.status === 'done')
    .map((clip) => ({ startMs: clip.startMs, endMs: clip.endMs }))

  return renderedSegments.length > 0 ? renderedSegments : getKeepSegmentsFromProject(project)
}

export function getTimelineExportSegmentsFromProject(project: ProjectFile): TimelineVideoExportSegment[] {
  return buildTimelineCompositionPlan(project).timelineVideoExport?.segments ?? []
}

export function getTimelineAudioSegmentsFromProject(project: ProjectFile): TimelineAudioExportSegment[] {
  return buildTimelineCompositionPlan(project).timelineAudioExport?.segments ?? []
}

function applyKeepSegmentsToVideoTrack(project: ProjectFile, media: MediaAsset, keepSegments: TimeRange[]): void {
  const trackId = project.tracks.find((track) => track.kind === 'video')?.id ?? crypto.randomUUID()
  const clips = keepSegments.map<TimelineClip>((segment, index) => {
    const timelineStartMs = keepSegments.slice(0, index).reduce((sum, item) => sum + item.endMs - item.startMs, 0)
    const timelineEndMs = timelineStartMs + segment.endMs - segment.startMs

    return {
      id: crypto.randomUUID(),
      mediaId: media.id,
      trackId,
      sourceStartMs: segment.startMs,
      sourceEndMs: segment.endMs,
      timelineStartMs,
      timelineEndMs
    }
  })

  project.tracks = [
    { id: trackId, kind: 'video', name: '视频轨', clips },
    ...project.tracks.filter((track) => track.kind !== 'video')
  ]
}

function applyMulticamSwitchesToVideoTrack(project: ProjectFile, switches: MulticamSwitch[]): void {
  const trackId = project.tracks.find((track) => track.kind === 'video')?.id ?? crypto.randomUUID()
  let timelineCursorMs = 0
  const clips = switches.map<TimelineClip>((item) => {
    const durationMs = item.endMs - item.startMs
    const clip: TimelineClip = {
      id: crypto.randomUUID(),
      mediaId: item.cameraId,
      trackId,
      sourceStartMs: item.startMs,
      sourceEndMs: item.endMs,
      timelineStartMs: timelineCursorMs,
      timelineEndMs: timelineCursorMs + durationMs
    }
    timelineCursorMs += durationMs
    return clip
  })

  project.tracks = [
    { id: trackId, kind: 'video', name: '自动多机位', clips },
    ...project.tracks.filter((track) => track.kind !== 'video')
  ]
}

function getBaseKeepSegments(project: ProjectFile, durationMs: number): TimeRange[] {
  const currentKeepSegments = getKeepSegmentsFromProject(project)
  return currentKeepSegments.length > 0 ? currentKeepSegments : [{ startMs: 0, endMs: durationMs }]
}

function appendAudioClip(project: ProjectFile, media: MediaAsset): void {
  const trackId = project.tracks.find((track) => track.kind === 'audio')?.id ?? crypto.randomUUID()
  const existingTrack = project.tracks.find((track) => track.id === trackId)
  const timelineStartMs = Math.max(0, ...(existingTrack?.clips.map((clip) => clip.timelineEndMs) ?? []))
  const clip: TimelineClip = {
    id: crypto.randomUUID(),
    mediaId: media.id,
    trackId,
    sourceStartMs: 0,
    sourceEndMs: media.durationMs ?? 0,
    timelineStartMs,
    timelineEndMs: timelineStartMs + (media.durationMs ?? 0)
  }

  if (existingTrack) {
    project.tracks = project.tracks.map((track) => (
      track.id === trackId ? { ...track, clips: [...track.clips, clip] } : track
    ))
    return
  }

  project.tracks = [
    ...project.tracks,
    { id: trackId, kind: 'audio', name: '音频轨', clips: [clip] }
  ]
}

function getTaskHistoryStorage(): TaskHistoryStorage | undefined {
  const candidate = globalThis as typeof globalThis & { window?: { localStorage?: TaskHistoryStorage } }
  return candidate.window?.localStorage
}

function normalizePersistedTask(task: EditorTask): EditorTask {
  const interrupted = task.status === 'queued' || task.status === 'running' || task.status === 'canceling'
  return {
    ...task,
    status: interrupted ? 'failed' : task.status,
    steps: task.steps.map((step) => ({
      ...step,
      status: interrupted && step.status === 'running' ? 'failed' : step.status
    })),
    logs: task.logs?.slice(-maxTaskLogEntries),
    error: interrupted ? '应用重启，任务已中断' : task.error
  }
}

function markRunningStepFailed(steps: EditorTaskStep[]): EditorTaskStep[] {
  if (steps.some((step) => step.status === 'running')) {
    return steps.map((step) => step.status === 'running' ? { ...step, status: 'failed' } : step)
  }

  const pendingIndex = steps.findIndex((step) => step.status === 'pending')
  if (pendingIndex === -1) {
    return steps
  }

  return steps.map((step, index) => index === pendingIndex ? { ...step, status: 'failed' } : step)
}

function markActiveStepsCanceled(steps: EditorTaskStep[]): EditorTaskStep[] {
  if (steps.some((step) => step.status === 'running')) {
    return steps.map((step) => (
      step.status === 'running' || step.status === 'pending' ? { ...step, status: 'canceled' } : step
    ))
  }

  const pendingIndex = steps.findIndex((step) => step.status === 'pending')
  if (pendingIndex === -1) {
    return steps.map((step) => step.status === 'failed' ? step : { ...step, status: 'canceled' })
  }

  return steps.map((step, index) => index === pendingIndex ? { ...step, status: 'canceled' } : step)
}

function pushUndo(state: EditorStore, operationName = '编辑项目'): ProjectFile {
  const snapshot = structuredClone(state.project)
  state.undoStack.push(snapshot)
  state.undoNames.push(operationName)
  state.redoStack = []
  state.redoNames = []
  return normalizeProject(structuredClone(state.project))
}

function clearAppliedKnowledgeCreatorPlanMarker(project: ProjectFile): void {
  const versions = project.knowledgeCreatorVersions
  if (!versions?.appliedPlan) {
    return
  }

  project.knowledgeCreatorVersions = clearAppliedKnowledgeCreatorPlan(versions)
}

function knowledgeCreatorCommandStatus(command: KnowledgeCreatorCommand): string {
  if (command.kind === 'keep-fact') return '已按要求保留这句话'
  if (command.kind === 'remove-fact') return '已按要求删除这一段'
  if (command.kind === 'restore-explanation') return '已少删一些解释'
  return '已让短版更紧凑'
}

function planToKeepSegments(plan: ReturnType<typeof getKnowledgeCreatorPlan>): TimeRange[] {
  return [...plan.timelineItems]
    .sort((left, right) => left.timelineStartMs - right.timelineStartMs || left.timelineEndMs - right.timelineEndMs)
    .map((item) => ({
      startMs: item.sourceStartMs,
      endMs: item.sourceEndMs
    }))
}

function getRestoredKeepSegments(project: ProjectFile): TimeRange[] {
  const productSegments = productClipsToSegments(project)
  return productSegments.length ? productSegments : getKeepSegmentsFromProject(project)
}

function withSubtitleWords(cue: SubtitleCue, rebuild = false): SubtitleCue {
  if (cue.words?.length && !rebuild) {
    return {
      ...cue,
      words: cue.words.map((word) => ({ ...word }))
    }
  }

  const tokens = tokenizeSubtitleText(cue.text)
  if (tokens.length === 0 || cue.endMs <= cue.startMs) {
    return { ...cue, words: [] }
  }

  const durationPerToken = (cue.endMs - cue.startMs) / tokens.length
  return {
    ...cue,
    words: tokens.map((text, index) => ({
      id: `${cue.id}-word-${index + 1}`,
      text,
      startMs: Math.round(cue.startMs + durationPerToken * index),
      endMs: Math.round(index === tokens.length - 1 ? cue.endMs : cue.startMs + durationPerToken * (index + 1))
    }))
  }
}

function tokenizeSubtitleText(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed) {
    return []
  }

  if (/\s/.test(trimmed)) {
    return trimmed.split(/\s+/).filter(Boolean)
  }

  return Array.from(trimmed).filter((item) => item.trim())
}

function joinSubtitleWords(words: SubtitleWord[], preserveSpaces = false): string {
  const containsLatinText = words.some((word) => /[A-Za-z0-9]/.test(word.text))
  return words.map((word) => word.text).join(preserveSpaces || containsLatinText ? ' ' : '')
}

function normalizeProject(project: ProjectFile): ProjectFile {
  const outputSettings = project.outputSettings ?? {
    aspectRatio: '9:16',
    durationLabel: '30-60 秒',
    transitionKind: 'cut',
    subtitlesEnabled: true,
    watermarkEnabled: true
  }
  const runtimeSettings = project.runtimeSettings ?? {
    modelMode: 'local',
    gpuAcceleration: 'off',
    telemetryEnabled: false
  }
  const defaultAudioAnalysis = createDefaultAudioAnalysisResult()
  const audioAnalysis = project.audioAnalysis ?? defaultAudioAnalysis
  const defaultSmartEdit = createDefaultSmartEditState(project.smartEdit?.mode)
  const smartEdit = project.smartEdit ?? defaultSmartEdit

  return {
    ...project,
    selectedTemplateId: project.selectedTemplateId ?? 'talking-head',
    outputSettings: {
      aspectRatio: outputSettings.aspectRatio ?? '9:16',
      aspectRatios: outputSettings.aspectRatios ?? [outputSettings.aspectRatio ?? '9:16'],
      durationLabel: outputSettings.durationLabel ?? '30-60 秒',
      transitionKind: outputSettings.transitionKind ?? 'cut',
      subtitlesEnabled: outputSettings.subtitlesEnabled ?? true,
      watermarkEnabled: outputSettings.watermarkEnabled ?? true,
      platformPresetId: outputSettings.platformPresetId ?? 'douyin',
      safeFrameEnabled: outputSettings.safeFrameEnabled ?? true,
      performanceMode: outputSettings.performanceMode ?? 'balanced'
    },
    runtimeSettings: {
      modelMode: runtimeSettings.modelMode ?? 'local',
      gpuAcceleration: runtimeSettings.gpuAcceleration ?? 'off',
      telemetryEnabled: runtimeSettings.telemetryEnabled ?? false
    },
    markers: project.markers ?? [],
    speakers: project.speakers ?? [],
    multicam: {
      speakerCameraMediaIds: project.multicam?.speakerCameraMediaIds ?? {},
      ...(project.multicam?.wideCameraMediaId ? { wideCameraMediaId: project.multicam.wideCameraMediaId } : {})
    },
    productClips: project.productClips ?? [],
    exportHistory: project.exportHistory ?? [],
    audioAnalysis: {
      bpm: audioAnalysis.bpm ?? defaultAudioAnalysis.bpm,
      beatMarkersMs: audioAnalysis.beatMarkersMs ?? defaultAudioAnalysis.beatMarkersMs,
      lowEnergyRanges: audioAnalysis.lowEnergyRanges ?? defaultAudioAnalysis.lowEnergyRanges,
      events: audioAnalysis.events ?? defaultAudioAnalysis.events,
      chorusOrClimaxRanges: audioAnalysis.chorusOrClimaxRanges ?? defaultAudioAnalysis.chorusOrClimaxRanges,
      waveformPeaks: audioAnalysis.waveformPeaks ?? defaultAudioAnalysis.waveformPeaks,
      duckingAutomation: {
        enabled: audioAnalysis.duckingAutomation?.enabled ?? defaultAudioAnalysis.duckingAutomation.enabled,
        reductionDb: audioAnalysis.duckingAutomation?.reductionDb ?? defaultAudioAnalysis.duckingAutomation.reductionDb,
        fadeMs: audioAnalysis.duckingAutomation?.fadeMs ?? defaultAudioAnalysis.duckingAutomation.fadeMs,
        keyframes: audioAnalysis.duckingAutomation?.keyframes ?? defaultAudioAnalysis.duckingAutomation.keyframes
      },
      enhancementSummary: audioAnalysis.enhancementSummary ?? defaultAudioAnalysis.enhancementSummary
    },
    smartEdit: {
      mode: smartEdit.mode ?? defaultSmartEdit.mode,
      highlightScores: smartEdit.highlightScores ?? defaultSmartEdit.highlightScores,
      narrativeArc: smartEdit.narrativeArc ?? defaultSmartEdit.narrativeArc,
      titleSuggestions: smartEdit.titleSuggestions ?? defaultSmartEdit.titleSuggestions,
      ...(smartEdit.selectedCoverFrameMs !== undefined ? { selectedCoverFrameMs: smartEdit.selectedCoverFrameMs } : {}),
      roughCutPlans: smartEdit.roughCutPlans ?? defaultSmartEdit.roughCutPlans,
      ...(smartEdit.qualityScore !== undefined ? { qualityScore: smartEdit.qualityScore } : {})
    }
  }
}

function markerLabel(kind: TimelineMarkerKind): string {
  if (kind === 'issue') return '问题段'
  if (kind === 'chapter') return '章节'
  return '高光'
}

function templateLabel(templateId: ClipTemplateId): string {
  if (templateId === 'ecommerce-mix') return '商品混剪'
  if (templateId === 'graphic-story') return '图文成片'
  return '口播切片'
}

function transitionLabel(transitionKind: ProjectFile['outputSettings']['transitionKind']): string {
  if (transitionKind === 'fade') return '淡入'
  if (transitionKind === 'slide') return '滑动'
  if (transitionKind === 'zoom') return '缩放'
  return '硬切'
}

function platformPresetLabel(presetId: PlatformPresetId): string {
  if (presetId === 'xiaohongshu') return '小红书'
  if (presetId === 'bilibili') return 'B 站'
  if (presetId === 'youtube') return 'YouTube'
  return '抖音'
}

function performanceModeLabel(mode: PerformanceMode): string {
  if (mode === 'speed') return '速度优先'
  if (mode === 'quality') return '质量优先'
  return '均衡'
}

function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path
}

export { defaultSubtitleStyle }
