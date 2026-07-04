import {
  KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
  buildKnowledgeCreatorSourceFingerprint
} from './knowledge-creator-editing'
import type { OutputSettings, ProjectAudioAnalysis, ProjectFile, SubtitleCue } from './types'

export type AnalysisCueQualitySignal = 'low-energy'

export interface AnalysisSnapshotCue {
  id: string
  startMs: number
  endMs: number
  text: string
  qualitySignals: AnalysisCueQualitySignal[]
}

export interface AnalysisSnapshot {
  projectName: string
  primaryMediaId: string
  sourceFingerprint: string
  algorithmVersion: number
  cues: AnalysisSnapshotCue[]
  audioAnalysis: ProjectAudioAnalysis
  outputSettings: OutputSettings
}

export function buildAnalysisSnapshot(project: ProjectFile): AnalysisSnapshot {
  const primaryMedia = project.media.find((media) => media.kind === 'video')
  if (!primaryMedia) {
    throw new Error('请先导入视频素材')
  }

  const subtitleTrack = project.subtitles.find((track) => track.cues.length > 0)
  if (!subtitleTrack) {
    throw new Error('请先生成字幕')
  }

  const cues = subtitleTrack.cues
    .filter((cue) => isLegalCue(cue) && cue.text.trim().length > 0)
    .map((cue) => ({
      id: cue.id,
      startMs: cue.startMs,
      endMs: cue.endMs,
      text: cue.text.trim(),
      qualitySignals: qualitySignalsForCue(cue, project.audioAnalysis)
    }))

  if (cues.length === 0) {
    throw new Error('字幕内容为空，无法生成精剪计划')
  }

  return {
    projectName: project.name,
    primaryMediaId: primaryMedia.id,
    sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project),
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    cues,
    audioAnalysis: project.audioAnalysis,
    outputSettings: project.outputSettings
  }
}

function qualitySignalsForCue(cue: SubtitleCue, audioAnalysis: ProjectAudioAnalysis): AnalysisCueQualitySignal[] {
  const lowEnergyOverlapMs = audioAnalysis.lowEnergyRanges.reduce((sum, range) => (
    sum + overlapMs(cue.startMs, cue.endMs, range.startMs, range.endMs)
  ), 0)
  const cueDurationMs = cue.endMs - cue.startMs

  return lowEnergyOverlapMs / cueDurationMs >= 0.5 ? ['low-energy'] : []
}

function overlapMs(leftStartMs: number, leftEndMs: number, rightStartMs: number, rightEndMs: number): number {
  return Math.max(0, Math.min(leftEndMs, rightEndMs) - Math.max(leftStartMs, rightStartMs))
}

function isLegalCue(cue: SubtitleCue): boolean {
  return Number.isFinite(cue.startMs) && Number.isFinite(cue.endMs) && cue.startMs >= 0 && cue.endMs > cue.startMs
}
