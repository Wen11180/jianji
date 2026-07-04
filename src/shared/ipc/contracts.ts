import type { ClipSettings } from '../clip-advisor'
import type { MigrationPlan } from '../migration-assistant'
import type { OutputSize } from '../output-settings'
import type { TimelineAudioExportSegment, TimelineTransition } from '../timeline-composition'
import type { EncodingPreset, MediaAsset, MediaKind, ProjectAudioAnalysis, ProjectFile, SubtitleCue, SubtitleStyle, TimeRange } from '../types'
import type { SceneBoundary } from '../visual-analysis'

export interface TranscribeResult {
  cues: SubtitleCue[]
  quality: 'good' | 'low' | 'poor'
  qualityMessage?: string
  modelWarning?: string
  engine?: string
}

export interface AppInfo {
  name: string
  version: string
  isPackaged: boolean
}

export interface OpenMediaResult {
  canceled: boolean
  paths: string[]
}

export interface OpenMediaParams {
  kind?: MediaKind
}

export interface SaveProjectParams {
  project: ProjectFile
  path?: string
}

export interface SaveProjectResult {
  canceled: boolean
  path?: string
}

export interface LoadProjectResult {
  canceled: boolean
  path?: string
  project?: ProjectFile
  missingMedia: string[]
  migrationPlan?: MigrationPlan
}

export interface DetectSilenceParams {
  inputPath: string
  settings: ClipSettings
  taskId?: string
}

export interface AnalyzeAudioParams {
  inputPath: string
  taskId?: string
}

export interface NormalizeMediaParams {
  asset: MediaAsset
  outputPath?: string
  frameRate?: number
  taskId?: string
}

export interface DetectSceneParams {
  inputPath: string
  threshold?: number
  taskId?: string
}

export interface ExtractThumbnailParams {
  inputPath: string
  outputPath?: string
  taskId?: string
}

export interface ExtractThumbnailResult {
  outputPath: string
}

export interface ExportVideoParams {
  inputPath: string
  outputPath: string
  keepSegments: TimeRange[]
  taskId?: string
  outputSize?: OutputSize
  timelineSegments?: TimelineExportSegment[]
  timelineAudioSegments?: TimelineAudioExportSegment[]
  timelineTransitions?: TimelineTransition[]
  srtContent?: string
  subtitleStyle?: SubtitleStyle
  encodingPreset?: EncodingPreset
}

export interface TimelineExportSegment extends TimeRange {
  inputPath: string
}

export interface TranscribeParams {
  mediaPath: string
  modelPath?: string
  taskId?: string
}

export interface WhisperStatus {
  ready: boolean
  engine: string
  executablePath?: string
  modelPaths: string[]
  message?: string
}

export interface ImportSrtResult {
  canceled: boolean
  path?: string
  cues?: SubtitleCue[]
}

export interface ExportSrtParams {
  cues: SubtitleCue[]
  path?: string
}

export interface ExportSrtResult {
  canceled: boolean
  path?: string
}

export interface RenderClipParams {
  inputPath: string
  outputDir: string
  clipName: string
  startMs: number
  endMs: number
  taskId?: string
  width?: number
  height?: number
}

export interface RenderClipResult {
  success: boolean
  outputPath?: string
  error?: string
}

export interface VerifyClipResult {
  success: boolean
  error?: string
  fileSize?: number
  duration?: number
}

export interface DownloadClipParams {
  sourcePath: string
  defaultName: string
}

export interface DownloadClipResult {
  success: boolean
  canceled?: boolean
  filePath?: string
  error?: string
}

export interface CancelTaskResult {
  canceled: boolean
}

export interface VideoEditorApi {
  getAppInfo(): Promise<AppInfo>
  openMedia(params?: OpenMediaParams): Promise<OpenMediaResult>
  probeMedia(path: string): Promise<MediaAsset>
  normalizeMedia(params: NormalizeMediaParams): Promise<MediaAsset>
  detectSilence(params: DetectSilenceParams): Promise<TimeRange[]>
  analyzeAudio(params: AnalyzeAudioParams): Promise<ProjectAudioAnalysis>
  detectSceneBoundaries(params: DetectSceneParams): Promise<SceneBoundary[]>
  extractThumbnail(params: ExtractThumbnailParams): Promise<ExtractThumbnailResult>
  saveProject(params: SaveProjectParams): Promise<SaveProjectResult>
  loadProject(): Promise<LoadProjectResult>
  chooseExportPath(defaultName?: string): Promise<SaveProjectResult>
  exportVideo(params: ExportVideoParams): Promise<{ outputPath: string }>
  renderClip(params: RenderClipParams): Promise<RenderClipResult>
  verifyClip(outputPath: string, expectedDurationMs: number): Promise<VerifyClipResult>
  downloadClip(params: DownloadClipParams): Promise<DownloadClipResult>
  cancelTask(taskId: string): Promise<CancelTaskResult>
  getWhisperStatus(): Promise<WhisperStatus>
  transcribe(params: TranscribeParams): Promise<TranscribeResult>
  importSrt(): Promise<ImportSrtResult>
  exportSrt(params: ExportSrtParams): Promise<ExportSrtResult>
  onMenuAction(callback: (action: string) => void): () => void
}
