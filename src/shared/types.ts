export type MediaKind = 'video' | 'audio' | 'image'
export type TrackKind = 'video' | 'audio' | 'subtitle'
export type ClipTemplateId = 'talking-head' | 'ecommerce-mix' | 'graphic-story'
export type ProductClipStatus = 'pending' | 'rendering' | 'done' | 'failed'
export type MediaIngestStatus = 'original' | 'normalized' | 'failed'
export type TransitionKind = 'cut' | 'fade' | 'slide' | 'zoom'
export type TimelineMarkerKind = 'highlight' | 'issue' | 'chapter'
export type ProjectModelMode = 'local' | 'cloud'
export type ProjectGpuAcceleration = 'off' | 'auto' | 'on'
export type PlatformPresetId = 'douyin' | 'xiaohongshu' | 'bilibili' | 'youtube'
export type PerformanceMode = 'speed' | 'balanced' | 'quality'
export type EncodingPreset = 'veryfast' | 'fast' | 'slow'
export type ProjectAudioEventKind = 'laughter' | 'applause' | 'cheer' | 'explosion' | 'gunshot'
export type ProjectSmartEditMode =
  | 'vlog'
  | 'travel'
  | 'product-demo'
  | 'live-slice'
  | 'game-highlight'
  | 'course-slice'
  | 'podcast'
  | 'local-shop'
  | 'sports'
export type ProjectNarrativeRole = 'hook' | 'setup' | 'build' | 'climax' | 'resolution'

export interface TimeRange {
  startMs: number
  endMs: number
}

export interface ProjectAudioEvent extends TimeRange {
  kind: ProjectAudioEventKind
  confidence: number
}

export interface ProjectChorusOrClimaxRange extends TimeRange {
  kind: 'chorus' | 'climax'
  score: number
}

export interface ProjectWaveformPeak {
  timeMs: number
  min: number
  max: number
  rms: number
}

export interface ProjectAudioDuckingAutomation {
  enabled: boolean
  reductionDb: number
  fadeMs: number
  keyframes: Array<{
    timeMs: number
    gainDb: number
  }>
}

export interface ProjectAudioAnalysis {
  bpm: number
  beatMarkersMs: number[]
  lowEnergyRanges: TimeRange[]
  events: ProjectAudioEvent[]
  chorusOrClimaxRanges: ProjectChorusOrClimaxRange[]
  waveformPeaks: ProjectWaveformPeak[]
  duckingAutomation: ProjectAudioDuckingAutomation
  enhancementSummary: string[]
}

export interface ProjectHighlightScore {
  segmentId: string
  score: number
  label: string
  reasons: string[]
}

export interface ProjectNarrativeArcItem {
  role: ProjectNarrativeRole
  segmentId: string
}

export interface ProjectRoughCutPlan {
  mode: ProjectSmartEditMode
  title: string
  segmentIds: string[]
  score: number
  pacing: Array<{
    segmentId: string
    targetDurationMs: number
    speed: number
  }>
}

export interface ProjectSmartEditQualityScore {
  score: number
  grade: 'A' | 'B' | 'C' | 'D'
  issues: string[]
}

export interface ProjectSmartEditState {
  mode: ProjectSmartEditMode
  highlightScores: ProjectHighlightScore[]
  narrativeArc: ProjectNarrativeArcItem[]
  titleSuggestions: string[]
  selectedCoverFrameMs?: number
  roughCutPlans: ProjectRoughCutPlan[]
  qualityScore?: ProjectSmartEditQualityScore
}

export type ProjectSmartEditResult = Omit<ProjectSmartEditState, 'mode'>

export type KnowledgeCreatorVersionKind = 'short' | 'main'
export type KnowledgeCreatorFactRole = 'hook' | 'context' | 'claim' | 'evidence' | 'example' | 'risk' | 'conclusion'
export type KnowledgeCreatorVerification = 'transcript-grounded-unverified'
export type KnowledgeCreatorDecision = 'include' | 'exclude' | 'order' | 'compress'
export type KnowledgeCreatorFactCommandKind = 'keep-fact' | 'remove-fact'
export type KnowledgeCreatorGlobalCommandKind = 'restore-explanation' | 'tighten-short'
export type KnowledgeCreatorCommandKind = KnowledgeCreatorFactCommandKind | KnowledgeCreatorGlobalCommandKind
export type KnowledgeCreatorWarningSeverity = 'info' | 'warning' | 'blocking'
export type KnowledgeCreatorWarningScope = 'trunk' | 'short' | 'main'

export interface KnowledgeCreatorPreviewTimelineItem {
  id: string
  factId: string
  mediaId: string
  sourceStartMs: number
  sourceEndMs: number
  timelineStartMs: number
  timelineEndMs: number
  cueIds: string[]
}

export interface KnowledgeCreatorFactUnit {
  id: string
  cueIds: string[]
  sourceRanges: TimeRange[]
  sourceText: string
  role: KnowledgeCreatorFactRole
  verification: KnowledgeCreatorVerification
}

export interface KnowledgeCreatorVersionPlan {
  id: string
  kind: KnowledgeCreatorVersionKind
  targetDurationMs: number
  factIds: string[]
  estimatedDurationMs: number
  timelineItems: KnowledgeCreatorPreviewTimelineItem[]
}

export interface KnowledgeCreatorDecisionEvidence {
  factId: string
  decision: KnowledgeCreatorDecision
  reason: string
  cueIds: string[]
}

export type KnowledgeCreatorCommand =
  | KnowledgeCreatorFactCommand
  | KnowledgeCreatorGlobalCommand

export interface KnowledgeCreatorFactCommand {
  kind: KnowledgeCreatorFactCommandKind
  factId: string
}

export interface KnowledgeCreatorGlobalCommand {
  kind: KnowledgeCreatorGlobalCommandKind
}

export type KnowledgeCreatorFact = KnowledgeCreatorFactUnit
export type KnowledgeCreatorEvidence = KnowledgeCreatorDecisionEvidence
export type KnowledgeCreatorTimelineItem = KnowledgeCreatorPreviewTimelineItem
export type KnowledgeCreatorPlan = KnowledgeCreatorVersionPlan

export interface KnowledgeCreatorVersionEntry {
  key: string
  plan: KnowledgeCreatorPlan
}

export interface KnowledgeCreatorRiskWarning {
  severity: KnowledgeCreatorWarningSeverity
  scope: KnowledgeCreatorWarningScope
  message: string
  cueIds: string[]
}

export interface KnowledgeCreatorVersions {
  generationId: string
  sourceFingerprint: string
  algorithmVersion: number
  factTrunk: KnowledgeCreatorFactUnit[]
  mainPlan: KnowledgeCreatorVersionPlan
  shortPlan: KnowledgeCreatorVersionPlan
  versionEntries?: KnowledgeCreatorVersionEntry[]
  evidence: KnowledgeCreatorDecisionEvidence[]
  warnings: KnowledgeCreatorRiskWarning[]
  appliedPlan?: KnowledgeCreatorVersionKind
}

export interface ProjectMulticamSettings {
  speakerCameraMediaIds: Record<string, string>
  wideCameraMediaId?: string
}

export interface MediaAsset {
  id: string
  path: string
  originalPath?: string
  kind: MediaKind
  durationMs?: number
  width?: number
  height?: number
  fps?: number
  metadata?: MediaMetadata
  workingFiles?: MediaWorkingFiles
  ingestStatus?: MediaIngestStatus
}

export interface MediaMetadata {
  container?: string
  videoCodec?: string
  audioCodec?: string
  sampleRate?: number
  channels?: number
  createdAt?: string
  gps?: {
    latitude: number
    longitude: number
  }
}

export interface MediaWorkingFiles {
  normalizedPath?: string
  proxyPath?: string
  thumbnailPath?: string
}

export interface TimelineClip {
  id: string
  mediaId: string
  trackId: string
  sourceStartMs: number
  sourceEndMs: number
  timelineStartMs: number
  timelineEndMs: number
  locked?: boolean
}

export interface TimelineTrack {
  id: string
  kind: TrackKind
  name: string
  clips: TimelineClip[]
  locked?: boolean
}

export interface TimelineMarker {
  id: string
  kind: TimelineMarkerKind
  label: string
  timeMs: number
}

export interface SubtitleStyle {
  fontFamily: string
  fontSize: number
  color: string
  position: 'top' | 'center' | 'bottom'
}

export interface SubtitleWord extends TimeRange {
  id: string
  text: string
  confidence?: number
}

export interface SpeakerProfile {
  id: string
  name: string
  cueCount: number
}

export interface SubtitleCue {
  id: string
  startMs: number
  endMs: number
  text: string
  words?: SubtitleWord[]
  speakerId?: string
  speakerName?: string
  style?: Partial<SubtitleStyle>
}

export interface SubtitleTrack {
  id: string
  name: string
  language?: string
  cues: SubtitleCue[]
  style: SubtitleStyle
}

export interface CutSuggestion extends TimeRange {
  id: string
  action: 'keep' | 'cut'
  reason: 'silence' | 'visual'
  confidence: number
}

export interface AiRecommendation extends TimeRange {
  id: string
  title: string
  reason: string
  templateId: ClipTemplateId
  example?: boolean
}

export interface ProductClip extends TimeRange {
  id: string
  name: string
  title: string
  reason: string
  status: ProductClipStatus
  sourceRecommendationId: string
  outputPath?: string
}

export interface OutputSettings {
  aspectRatio: '9:16' | '16:9' | '1:1'
  aspectRatios?: ReadonlyArray<OutputSettings['aspectRatio']>
  durationLabel: string
  transitionKind: TransitionKind
  subtitlesEnabled: boolean
  watermarkEnabled: boolean
  platformPresetId?: PlatformPresetId
  safeFrameEnabled?: boolean
  performanceMode?: PerformanceMode
}

export interface ExportHistoryItem {
  id: string
  outputPath: string
  aspectRatio: OutputSettings['aspectRatio']
  platformPresetId?: PlatformPresetId
  durationMs?: number
  createdAt: string
}

export interface ProjectRuntimeSettings {
  modelMode: ProjectModelMode
  gpuAcceleration: ProjectGpuAcceleration
  telemetryEnabled: boolean
}

export interface ProjectFile {
  version: 2
  name: string
  createdAt: string
  updatedAt: string
  selectedTemplateId: ClipTemplateId
  outputSettings: OutputSettings
  runtimeSettings: ProjectRuntimeSettings
  media: MediaAsset[]
  tracks: TimelineTrack[]
  markers: TimelineMarker[]
  subtitles: SubtitleTrack[]
  speakers: SpeakerProfile[]
  multicam: ProjectMulticamSettings
  productClips: ProductClip[]
  exportHistory: ExportHistoryItem[]
  audioAnalysis: ProjectAudioAnalysis
  smartEdit: ProjectSmartEditState
  knowledgeCreatorVersions?: KnowledgeCreatorVersions
  settings: {
    width: number
    height: number
    frameRate: number
  }
}
