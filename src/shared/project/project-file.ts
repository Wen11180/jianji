import type { ProjectAudioAnalysis, ProjectFile, ProjectSmartEditState } from '../types'
import { normalizeMediaAsset } from '../media-ingest'
import { createDefaultAudioAnalysisResult, createDefaultSmartEditState } from './create-project'

type ProjectFileInput = Partial<Omit<ProjectFile, 'version'>> & {
  version?: number
}

export const CURRENT_PROJECT_VERSION = 2

export function serializeProject(project: ProjectFile): string {
  return `${JSON.stringify(project, null, 2)}\n`
}

export function readProjectFileVersion(input: string): number | undefined {
  const parsed = JSON.parse(input) as ProjectFileInput
  return parsed.version
}

export function deserializeProject(input: string): ProjectFile {
  const parsed = JSON.parse(input) as ProjectFileInput

  if (parsed.version !== 1 && parsed.version !== CURRENT_PROJECT_VERSION) {
    throw new Error(`Unsupported project version: ${String(parsed.version)}`)
  }

  if (!parsed.name || !parsed.createdAt || !parsed.updatedAt) {
    throw new Error('Invalid project file: missing metadata')
  }

  return {
    version: CURRENT_PROJECT_VERSION,
    name: parsed.name,
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
    selectedTemplateId: parsed.selectedTemplateId ?? 'talking-head',
    outputSettings: {
      aspectRatio: parsed.outputSettings?.aspectRatio ?? '9:16',
      aspectRatios: parsed.outputSettings?.aspectRatios ?? [parsed.outputSettings?.aspectRatio ?? '9:16'],
      durationLabel: parsed.outputSettings?.durationLabel ?? '30-60 秒',
      transitionKind: parsed.outputSettings?.transitionKind ?? 'cut',
      subtitlesEnabled: parsed.outputSettings?.subtitlesEnabled ?? true,
      watermarkEnabled: parsed.outputSettings?.watermarkEnabled ?? true,
      platformPresetId: parsed.outputSettings?.platformPresetId ?? 'douyin',
      safeFrameEnabled: parsed.outputSettings?.safeFrameEnabled ?? true,
      performanceMode: parsed.outputSettings?.performanceMode ?? 'balanced'
    },
    runtimeSettings: {
      modelMode: parsed.runtimeSettings?.modelMode ?? 'local',
      gpuAcceleration: parsed.runtimeSettings?.gpuAcceleration ?? 'off',
      telemetryEnabled: parsed.runtimeSettings?.telemetryEnabled ?? false
    },
    media: (parsed.media ?? []).map(normalizeMediaAsset),
    tracks: parsed.tracks ?? [],
    markers: parsed.markers ?? [],
    subtitles: parsed.subtitles ?? [],
    speakers: parsed.speakers ?? [],
    multicam: {
      speakerCameraMediaIds: parsed.multicam?.speakerCameraMediaIds ?? {},
      ...(parsed.multicam?.wideCameraMediaId ? { wideCameraMediaId: parsed.multicam.wideCameraMediaId } : {})
    },
    productClips: parsed.productClips ?? [],
    exportHistory: (parsed.exportHistory ?? []).map((item, index) => ({
      id: item.id ?? `history-${index + 1}`,
      outputPath: item.outputPath,
      aspectRatio: item.aspectRatio,
      platformPresetId: item.platformPresetId,
      durationMs: item.durationMs,
      createdAt: item.createdAt ?? parsed.updatedAt
    })),
    audioAnalysis: normalizeAudioAnalysis(parsed.audioAnalysis),
    smartEdit: normalizeSmartEdit(parsed.smartEdit),
    ...(parsed.knowledgeCreatorVersions
      ? { knowledgeCreatorVersions: structuredClone(parsed.knowledgeCreatorVersions) }
      : {}),
    settings: parsed.settings ?? {
      width: 1920,
      height: 1080,
      frameRate: 30
    }
  }
}

function normalizeAudioAnalysis(input: ProjectFileInput['audioAnalysis']): ProjectAudioAnalysis {
  const defaults = createDefaultAudioAnalysisResult()

  return {
    bpm: input?.bpm ?? defaults.bpm,
    beatMarkersMs: input?.beatMarkersMs ?? defaults.beatMarkersMs,
    lowEnergyRanges: input?.lowEnergyRanges ?? defaults.lowEnergyRanges,
    events: input?.events ?? defaults.events,
    chorusOrClimaxRanges: input?.chorusOrClimaxRanges ?? defaults.chorusOrClimaxRanges,
    waveformPeaks: input?.waveformPeaks ?? defaults.waveformPeaks,
    duckingAutomation: {
      enabled: input?.duckingAutomation?.enabled ?? defaults.duckingAutomation.enabled,
      reductionDb: input?.duckingAutomation?.reductionDb ?? defaults.duckingAutomation.reductionDb,
      fadeMs: input?.duckingAutomation?.fadeMs ?? defaults.duckingAutomation.fadeMs,
      keyframes: input?.duckingAutomation?.keyframes ?? defaults.duckingAutomation.keyframes
    },
    enhancementSummary: input?.enhancementSummary ?? defaults.enhancementSummary
  }
}

function normalizeSmartEdit(input: ProjectFileInput['smartEdit']): ProjectSmartEditState {
  const defaults = createDefaultSmartEditState(input?.mode)
  const smartEdit: ProjectSmartEditState = {
    mode: input?.mode ?? defaults.mode,
    highlightScores: input?.highlightScores ?? defaults.highlightScores,
    narrativeArc: input?.narrativeArc ?? defaults.narrativeArc,
    titleSuggestions: input?.titleSuggestions ?? defaults.titleSuggestions,
    roughCutPlans: input?.roughCutPlans ?? defaults.roughCutPlans
  }

  if (input?.selectedCoverFrameMs !== undefined) {
    smartEdit.selectedCoverFrameMs = input.selectedCoverFrameMs
  }
  if (input?.qualityScore !== undefined) {
    smartEdit.qualityScore = input.qualityScore
  }

  return smartEdit
}
