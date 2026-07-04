import {
  KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
} from './knowledge-creator-editing'
import { buildAnalysisSnapshot, type AnalysisSnapshot, type AnalysisSnapshotCue } from './generation-snapshot'
import type {
  KnowledgeCreatorDecisionEvidence,
  KnowledgeCreatorFactRole,
  KnowledgeCreatorRiskWarning,
  KnowledgeCreatorPreviewTimelineItem,
  KnowledgeCreatorVersionKind,
  KnowledgeCreatorVersionPlan,
  KnowledgeCreatorVersions,
  ProjectFile
} from './types'

export type KnowledgeCreatorGenerationCue = AnalysisSnapshotCue

export type KnowledgeCreatorGenerationSnapshot = AnalysisSnapshot

const maxShortFacts = 2

export function buildKnowledgeCreatorSnapshot(project: ProjectFile): KnowledgeCreatorGenerationSnapshot {
  return buildAnalysisSnapshot(project)
}

export function generateKnowledgeCreatorVersions(
  snapshot: KnowledgeCreatorGenerationSnapshot
): KnowledgeCreatorVersions {
  const factTrunk = snapshot.cues.map((cue, index) => ({
    id: factIdForCue(cue.id),
    cueIds: [cue.id],
    sourceRanges: [{ startMs: cue.startMs, endMs: cue.endMs }],
    sourceText: cue.text,
    role: roleForCue(cue.text, index, snapshot.cues.length),
    verification: 'transcript-grounded-unverified' as const
  }))
  const mainPlan = buildPlan('main', snapshot.primaryMediaId, snapshot.cues, factTrunk.map((fact) => fact.id))
  const shortFactIds = selectShortFactIds(snapshot.cues, factTrunk.map((fact) => fact.id))
  const shortCues = snapshot.cues.filter((cue) => shortFactIds.includes(factIdForCue(cue.id)))
  const shortPlan = buildPlan('short', snapshot.primaryMediaId, shortCues, shortFactIds)
  const evidence = buildEvidence(factTrunk.map((fact) => fact.id), shortFactIds, snapshot.cues)
  const warnings = buildWarnings(shortFactIds, snapshot.cues)

  return {
    generationId: `knowledge-creator-${hashString(snapshot.sourceFingerprint)}`,
    sourceFingerprint: snapshot.sourceFingerprint,
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    factTrunk,
    mainPlan,
    shortPlan,
    versionEntries: [
      { key: 'short', plan: shortPlan },
      { key: 'main', plan: mainPlan }
    ],
    evidence,
    warnings
  }
}

function buildPlan(
  kind: KnowledgeCreatorVersionKind,
  mediaId: string,
  cues: KnowledgeCreatorGenerationCue[],
  factIds: string[]
): KnowledgeCreatorVersionPlan {
  let timelineCursorMs = 0
  const timelineItems: KnowledgeCreatorPreviewTimelineItem[] = cues.map((cue) => {
    const durationMs = cue.endMs - cue.startMs
    const timelineStartMs = timelineCursorMs
    const timelineEndMs = timelineStartMs + durationMs
    timelineCursorMs = timelineEndMs

    return {
      id: `${kind}-item-${cue.id}`,
      factId: factIdForCue(cue.id),
      mediaId,
      sourceStartMs: cue.startMs,
      sourceEndMs: cue.endMs,
      timelineStartMs,
      timelineEndMs,
      cueIds: [cue.id]
    }
  })

  return {
    id: `${kind}-plan`,
    kind,
    targetDurationMs: timelineCursorMs,
    factIds,
    estimatedDurationMs: timelineCursorMs,
    timelineItems
  }
}

function buildEvidence(
  factIds: string[],
  shortFactIds: string[],
  cues: KnowledgeCreatorGenerationCue[]
): KnowledgeCreatorDecisionEvidence[] {
  const cueByFactId = new Map(cues.map((cue) => [factIdForCue(cue.id), cue]))
  const shortFactIdSet = new Set(shortFactIds)

  return factIds.map((factId) => {
    const cue = cueByFactId.get(factId)

    return {
      factId,
      decision: shortFactIdSet.has(factId) ? 'include' : 'exclude',
      reason: evidenceReason(cue, shortFactIdSet.has(factId)),
      cueIds: cue ? [cue.id] : []
    }
  })
}

function selectShortFactIds(cues: KnowledgeCreatorGenerationCue[], factIds: string[]): string[] {
  return factIds
    .map((factId, index) => ({
      factId,
      index,
      score: scoreCueForShort(cues[index], index, cues.length)
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, Math.min(maxShortFacts, factIds.length))
    .sort((left, right) => left.index - right.index)
    .map((item) => item.factId)
}

function roleForCue(text: string, index: number, total: number): KnowledgeCreatorFactRole {
  if (/所以结论|最终结论|最后总结/.test(text)) return 'conclusion'
  if (/大家好|欢迎来到|先简单介绍/.test(text)) return 'context'
  if (index === 0) return 'hook'
  if (index === total - 1 && /最后|总结|结论/.test(text)) return 'conclusion'
  if (/风险|注意|不要|不适合/.test(text)) return 'risk'
  if (/例如|比如|案例/.test(text)) return 'example'
  if (/数据|证明|因为|所以/.test(text)) return 'evidence'
  return 'claim'
}

function scoreCueForShort(cue: KnowledgeCreatorGenerationCue, index: number, total: number): number {
  const role = roleForCue(cue.text, index, total)
  const roleScore: Record<KnowledgeCreatorFactRole, number> = {
    hook: 80,
    context: 20,
    claim: 50,
    evidence: 70,
    example: 70,
    risk: 45,
    conclusion: 70
  }
  let score = roleScore[role]

  if (/第一步|步骤|方法/.test(cue.text)) {
    score += 30
  }
  if (/所以结论|最终结论/.test(cue.text)) {
    score += 40
  }
  if (/大家好|欢迎来到|先简单介绍/.test(cue.text)) {
    score -= 40
  }
  if (cue.qualitySignals.includes('low-energy')) {
    score -= 100
  }

  return score
}

function evidenceReason(cue: KnowledgeCreatorGenerationCue | undefined, included: boolean): string {
  if (included) {
    return '短版保留这段作为开头结论或核心步骤'
  }
  if (cue?.qualitySignals.includes('low-energy')) {
    return '短版已避开这段低能量内容'
  }
  if (cue && roleForCue(cue.text, 0, 1) === 'context') {
    return '短版优先保留结论、证据和案例，泛化开场先隐藏'
  }
  return '短版优先保留开头结论和核心步骤，较靠后的补充说明先隐藏'
}

function buildWarnings(
  shortFactIds: string[],
  cues: KnowledgeCreatorGenerationCue[]
): KnowledgeCreatorRiskWarning[] {
  const shortFactIdSet = new Set(shortFactIds)
  const excludedLowEnergyCueIds = cues
    .filter((cue) => cue.qualitySignals.includes('low-energy') && !shortFactIdSet.has(factIdForCue(cue.id)))
    .map((cue) => cue.id)

  return excludedLowEnergyCueIds.length > 0
    ? [{
        severity: 'warning',
        scope: 'short',
        message: '短版已避开低能量片段',
        cueIds: excludedLowEnergyCueIds
      }]
    : []
}

function factIdForCue(cueId: string): string {
  return `fact-${cueId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function hashString(value: string): string {
  let hash = 0

  for (let index = 0; index < value.length; index++) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0
  }

  return Math.abs(hash).toString(36)
}
