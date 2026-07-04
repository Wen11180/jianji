import type { TimelinePlaybackItem } from './timeline-playback'
import type {
  KnowledgeCreatorCommand,
  KnowledgeCreatorPreviewTimelineItem,
  KnowledgeCreatorRiskWarning,
  KnowledgeCreatorVersionKind,
  KnowledgeCreatorVersionPlan,
  KnowledgeCreatorVersions,
  ProjectFile,
  SubtitleCue,
  SubtitleTrack,
  TimelineTrack
} from './types'

export const KNOWLEDGE_CREATOR_ALGORITHM_VERSION = 1

export interface KnowledgeCreatorPlanStatus {
  state: 'ready' | 'missing' | 'stale' | 'invalid'
  reasons: string[]
}

export interface KnowledgeCreatorPreviewRenderState {
  kind: KnowledgeCreatorVersionKind
  durationMs: number
  tracks: TimelineTrack[]
  subtitleTracks: SubtitleTrack[]
  playbackProgram: TimelinePlaybackItem[]
  warnings: KnowledgeCreatorRiskWarning[]
}

const SHORT_PLAN_FACT_WARNING = '短版引用了不存在或不属于完整版的事实单元'
const MISSING_MEDIA_WARNING = '版本计划引用了缺失素材'
const UNKNOWN_PLAN_KEY_WARNING = '未知知识创作者版本计划'
const EMPTY_FACT_TRUNK_WARNING = '事实主干为空'
const PLAN_KEY_KIND_MISMATCH_WARNING = '版本计划 key 与 kind 不一致'

export function validateKnowledgeCreatorVersions(versions: KnowledgeCreatorVersions): KnowledgeCreatorRiskWarning[] {
  const warnings: KnowledgeCreatorRiskWarning[] = []
  const factIds = new Set<string>()
  let hasDuplicateFactId = false
  const duplicateCueIds: string[] = []

  if (versions.factTrunk.length === 0) {
    warnings.push({
      severity: 'blocking',
      scope: 'trunk',
      message: EMPTY_FACT_TRUNK_WARNING,
      cueIds: []
    })
  }

  for (const entry of versions.versionEntries ?? []) {
    const entryKey = entry.key

    if (entryKey !== 'short' && entryKey !== 'main') {
      warnings.push({
        severity: 'warning',
        scope: 'trunk',
        message: UNKNOWN_PLAN_KEY_WARNING,
        cueIds: []
      })

      continue
    }

    if (entry.plan.kind !== entryKey) {
      warnings.push({
        severity: 'blocking',
        scope: entryKey,
        message: PLAN_KEY_KIND_MISMATCH_WARNING,
        cueIds: []
      })
    }
  }

  for (const fact of versions.factTrunk) {
    if (factIds.has(fact.id)) {
      hasDuplicateFactId = true
      duplicateCueIds.push(...fact.cueIds)
      continue
    }

    factIds.add(fact.id)
  }

  if (hasDuplicateFactId) {
    warnings.push({
      severity: 'blocking',
      scope: 'trunk',
      message: 'Duplicate fact ids',
      cueIds: uniqueStrings(duplicateCueIds)
    })
  }

  const mainReferences = collectPlanFactIds(versions.mainPlan)
  const missingMainReferences = mainReferences.filter((factId) => !factIds.has(factId))

  if (missingMainReferences.length > 0) {
    warnings.push({
      severity: 'blocking',
      scope: 'main',
      message: 'Main plan references missing fact unit',
      cueIds: []
    })
  }

  const mainFactIds = new Set(mainReferences.filter((factId) => factIds.has(factId)))
  const invalidShortReferences = collectPlanFactIds(versions.shortPlan).filter(
    (factId) => !factIds.has(factId) || !mainFactIds.has(factId)
  )

  if (invalidShortReferences.length > 0) {
    warnings.push({
      severity: 'blocking',
      scope: 'short',
      message: SHORT_PLAN_FACT_WARNING,
      cueIds: []
    })
  }

  if (versions.factTrunk.some((fact) => fact.sourceRanges.some((range) => !isLegalRange(range.startMs, range.endMs)))) {
    warnings.push({
      severity: 'blocking',
      scope: 'trunk',
      message: 'Fact trunk contains illegal source range',
      cueIds: uniqueStrings(versions.factTrunk.flatMap((fact) => fact.cueIds))
    })
  }

  if (hasIllegalTimelineItemRange(versions.mainPlan)) {
    warnings.push({
      severity: 'blocking',
      scope: 'main',
      message: 'Main plan contains illegal source or timeline range',
      cueIds: uniqueStrings(versions.mainPlan.timelineItems.flatMap((item) => item.cueIds))
    })
  }

  if (hasIllegalTimelineItemRange(versions.shortPlan)) {
    warnings.push({
      severity: 'blocking',
      scope: 'short',
      message: 'Short plan contains illegal source or timeline range',
      cueIds: uniqueStrings(versions.shortPlan.timelineItems.flatMap((item) => item.cueIds))
    })
  }

  return warnings
}

export function buildKnowledgeCreatorSourceFingerprint(project: ProjectFile): string {
  return JSON.stringify({
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    media: project.media.map((media) => ({
      id: media.id,
      path: media.path,
      originalPath: media.originalPath ?? null,
      kind: media.kind,
      durationMs: media.durationMs ?? null,
      width: media.width ?? null,
      height: media.height ?? null,
      fps: media.fps ?? null
    })).sort(compareById),
    subtitleTracks: project.subtitles.map((track) => ({
      id: track.id,
      name: track.name,
      language: track.language ?? null,
      style: {
        fontFamily: track.style.fontFamily,
        fontSize: track.style.fontSize,
        color: track.style.color,
        position: track.style.position
      },
      cues: track.cues.map((cue) => ({
        id: cue.id,
        startMs: cue.startMs,
        endMs: cue.endMs,
        text: cue.text,
        speakerId: cue.speakerId ?? null,
        speakerName: cue.speakerName ?? null,
        style: cue.style ? {
          fontFamily: cue.style.fontFamily ?? null,
          fontSize: cue.style.fontSize ?? null,
          color: cue.style.color ?? null,
          position: cue.style.position ?? null
        } : null,
        words: cue.words?.map((word) => ({
          id: word.id,
          text: word.text,
          startMs: word.startMs,
          endMs: word.endMs,
          confidence: word.confidence ?? null
        })) ?? []
      }))
    })),
    speakers: project.speakers.map((speaker) => ({
      id: speaker.id,
      name: speaker.name,
      cueCount: speaker.cueCount
    })).sort(compareById)
  })
}

export function evaluateKnowledgeCreatorPlanStatus(
  project: ProjectFile,
  versions: KnowledgeCreatorVersions | undefined = project.knowledgeCreatorVersions
): KnowledgeCreatorPlanStatus {
  if (!versions) {
    return {
      state: 'missing',
      reasons: ['Missing knowledge creator versions']
    }
  }

  const blockingWarnings = validateKnowledgeCreatorVersions(versions).filter(
    (warning) => warning.severity === 'blocking'
  )

  if (blockingWarnings.length > 0) {
    return {
      state: 'invalid',
      reasons: blockingWarnings.map((warning) => warning.message)
    }
  }

  if (versions.algorithmVersion !== KNOWLEDGE_CREATOR_ALGORITHM_VERSION) {
    return {
      state: 'stale',
      reasons: ['算法版本已变化']
    }
  }

  if (versions.sourceFingerprint !== buildKnowledgeCreatorSourceFingerprint(project)) {
    return {
      state: 'stale',
      reasons: ['素材或字幕来源已变化']
    }
  }

  return {
    state: 'ready',
    reasons: []
  }
}

export function getKnowledgeCreatorPlanStatus(
  project: ProjectFile,
  versions: KnowledgeCreatorVersions | undefined = project.knowledgeCreatorVersions
): KnowledgeCreatorPlanStatus {
  return evaluateKnowledgeCreatorPlanStatus(project, versions)
}

export function clearAppliedKnowledgeCreatorPlan(versions: KnowledgeCreatorVersions): KnowledgeCreatorVersions {
  return {
    generationId: versions.generationId,
    sourceFingerprint: versions.sourceFingerprint,
    algorithmVersion: versions.algorithmVersion,
    factTrunk: versions.factTrunk.map((fact) => ({
      ...fact,
      cueIds: [...fact.cueIds],
      sourceRanges: fact.sourceRanges.map((range) => ({ ...range }))
    })),
    mainPlan: clonePlan(versions.mainPlan),
    shortPlan: clonePlan(versions.shortPlan),
    ...(versions.versionEntries ? {
      versionEntries: versions.versionEntries.map((entry) => ({
        ...entry,
        plan: clonePlan(entry.plan)
      }))
    } : {}),
    evidence: versions.evidence.map((evidence) => ({
      ...evidence,
      cueIds: [...evidence.cueIds]
    })),
    warnings: versions.warnings.map((warning) => ({
      ...warning,
      cueIds: [...warning.cueIds]
    }))
  }
}

export function clearKnowledgeCreatorAppliedPlan(versions: KnowledgeCreatorVersions): KnowledgeCreatorVersions {
  return clearAppliedKnowledgeCreatorPlan(versions)
}

export function getKnowledgeCreatorPlan(
  versions: KnowledgeCreatorVersions,
  kind: KnowledgeCreatorVersionKind
): KnowledgeCreatorVersionPlan {
  return kind === 'short' ? versions.shortPlan : versions.mainPlan
}

export function applyKnowledgeCreatorCommand(
  versions: KnowledgeCreatorVersions,
  command: KnowledgeCreatorCommand
): KnowledgeCreatorVersions {
  const next = clearAppliedKnowledgeCreatorPlan(versions)
  const shortFactIds = new Set(next.shortPlan.factIds)

  if (command.kind === 'restore-explanation') {
    const factId = selectExplanationFactToRestore(next)
    if (!factId) {
      return next
    }

    shortFactIds.add(factId)
    next.shortPlan = rebuildShortPlan(next.shortPlan, next.mainPlan, shortFactIds)
    next.evidence = replaceCommandEvidence(next, factId, 'include', '用户要求少删一些解释')
    next.warnings = removeResolvedShortWarnings(next, factId)
    return next
  }

  if (command.kind === 'tighten-short') {
    const factId = selectFactToTighten(next)
    if (!factId) {
      return next
    }

    shortFactIds.delete(factId)
    next.shortPlan = rebuildShortPlan(next.shortPlan, next.mainPlan, shortFactIds)
    next.evidence = replaceCommandEvidence(next, factId, 'exclude', '用户要求再紧凑一点')
    return next
  }

  if (command.kind === 'keep-fact') {
    if (!next.mainPlan.factIds.includes(command.factId)) {
      return next
    }

    shortFactIds.add(command.factId)
    next.shortPlan = rebuildShortPlan(next.shortPlan, next.mainPlan, shortFactIds)
    next.evidence = replaceCommandEvidence(next, command.factId, 'include', '用户要求保留这句话')
    next.warnings = removeResolvedShortWarnings(next, command.factId)
    return next
  }

  if (command.kind === 'remove-fact') {
    shortFactIds.delete(command.factId)
    next.shortPlan = rebuildShortPlan(next.shortPlan, next.mainPlan, shortFactIds)
    next.evidence = replaceCommandEvidence(next, command.factId, 'exclude', '用户要求删除这一段')
  }

  return next
}

export function buildKnowledgePreviewRenderState(
  project: ProjectFile,
  plan: KnowledgeCreatorVersionPlan,
  warnings: KnowledgeCreatorRiskWarning[] = []
): KnowledgeCreatorPreviewRenderState {
  const trackId = `knowledge-creator-${plan.kind}-video`
  const mediaById = new Map(project.media.map((media) => [media.id, media]))
  const timelineItems = [...plan.timelineItems].sort(compareTimelineItems)
  const clips = timelineItems.map((item) => ({
    id: item.id,
    mediaId: item.mediaId,
    trackId,
    sourceStartMs: item.sourceStartMs,
    sourceEndMs: item.sourceEndMs,
    timelineStartMs: item.timelineStartMs,
    timelineEndMs: item.timelineEndMs
  }))
  const playbackProgram: TimelinePlaybackItem[] = timelineItems.map((item) => {
    const media = mediaById.get(item.mediaId)

    return {
      clipId: item.id,
      trackId,
      mediaId: item.mediaId,
      ...(media ? { mediaPath: media.workingFiles?.normalizedPath ?? media.path } : {}),
      missingMedia: !media,
      sourceStartMs: item.sourceStartMs,
      sourceEndMs: item.sourceEndMs,
      timelineStartMs: item.timelineStartMs,
      timelineEndMs: item.timelineEndMs
    }
  })
  const previewWarnings = warnings.map((warning) => ({
    ...warning,
    cueIds: [...warning.cueIds]
  }))
  const missingCueIds = timelineItems
    .filter((item) => !mediaById.has(item.mediaId))
    .flatMap((item) => item.cueIds)

  if (missingCueIds.length > 0 || playbackProgram.some((item) => item.missingMedia)) {
    previewWarnings.push({
      severity: 'blocking',
      scope: plan.kind,
      message: MISSING_MEDIA_WARNING,
      cueIds: uniqueStrings(missingCueIds)
    })
  }

  return {
    kind: plan.kind,
    durationMs: Math.max(0, ...timelineItems.map((item) => item.timelineEndMs)),
    tracks: [{
      id: trackId,
      kind: 'video',
      name: 'Knowledge Creator Preview',
      clips
    }],
    subtitleTracks: remapSubtitleTracks(project.subtitles, timelineItems),
    playbackProgram,
    warnings: previewWarnings
  }
}

export function buildKnowledgeCreatorPreview(
  project: ProjectFile,
  plan: KnowledgeCreatorVersionPlan,
  warnings: KnowledgeCreatorRiskWarning[] = []
): KnowledgeCreatorPreviewRenderState {
  return buildKnowledgePreviewRenderState(project, plan, warnings)
}

function collectPlanFactIds(plan: KnowledgeCreatorVersionPlan): string[] {
  return uniqueStrings([
    ...plan.factIds,
    ...plan.timelineItems.map((item) => item.factId)
  ])
}

function hasIllegalTimelineItemRange(plan: KnowledgeCreatorVersionPlan): boolean {
  return plan.timelineItems.some((item) => (
    !isLegalRange(item.sourceStartMs, item.sourceEndMs) ||
    !isLegalRange(item.timelineStartMs, item.timelineEndMs)
  ))
}

function isLegalRange(startMs: number, endMs: number): boolean {
  return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs >= 0 && endMs > startMs
}

function clonePlan(plan: KnowledgeCreatorVersionPlan): KnowledgeCreatorVersionPlan {
  return {
    ...plan,
    factIds: [...plan.factIds],
    timelineItems: plan.timelineItems.map((item) => ({
      ...item,
      cueIds: [...item.cueIds]
    }))
  }
}

function rebuildShortPlan(
  shortPlan: KnowledgeCreatorVersionPlan,
  mainPlan: KnowledgeCreatorVersionPlan,
  factIds: Set<string>
): KnowledgeCreatorVersionPlan {
  const existingItems = new Map<string, KnowledgeCreatorPreviewTimelineItem[]>()

  for (const item of shortPlan.timelineItems) {
    const items = existingItems.get(item.factId) ?? []
    items.push({
      ...item,
      cueIds: [...item.cueIds]
    })
    existingItems.set(item.factId, items)
  }

  const nextFactIds = mainPlan.factIds.filter((factId) => factIds.has(factId))
  const nextItems = nextFactIds.flatMap((factId) => {
    const currentItems = existingItems.get(factId)
    if (currentItems?.length) {
      return currentItems
    }

    return mainPlan.timelineItems
      .filter((item) => item.factId === factId)
      .map((item) => ({
        ...item,
        id: toShortTimelineItemId(item.id),
        cueIds: [...item.cueIds]
      }))
  })

  const timelineItems = retimeTimelineItems(nextItems)

  return {
    ...shortPlan,
    factIds: nextFactIds,
    estimatedDurationMs: Math.max(0, ...timelineItems.map((item) => item.timelineEndMs)),
    timelineItems
  }
}

function selectExplanationFactToRestore(versions: KnowledgeCreatorVersions): string | undefined {
  const shortFactIds = new Set(versions.shortPlan.factIds)
  const factById = new Map(versions.factTrunk.map((fact) => [fact.id, fact]))
  const candidates = versions.mainPlan.factIds.filter((factId) => !shortFactIds.has(factId))

  return candidates.sort((left, right) => (
    explanationRestorePriority(factById.get(left)?.role) - explanationRestorePriority(factById.get(right)?.role) ||
    versions.mainPlan.factIds.indexOf(left) - versions.mainPlan.factIds.indexOf(right)
  ))[0]
}

function selectFactToTighten(versions: KnowledgeCreatorVersions): string | undefined {
  if (versions.shortPlan.factIds.length <= 1) {
    return undefined
  }

  const factById = new Map(versions.factTrunk.map((fact) => [fact.id, fact]))

  return [...versions.shortPlan.factIds].sort((left, right) => (
    tightenRemovalPriority(factById.get(left)?.role) - tightenRemovalPriority(factById.get(right)?.role) ||
    versions.shortPlan.factIds.indexOf(right) - versions.shortPlan.factIds.indexOf(left)
  ))[0]
}

function explanationRestorePriority(role?: string): number {
  if (role === 'context') return 0
  if (role === 'evidence') return 1
  if (role === 'example') return 2
  if (role === 'risk') return 3
  if (role === 'claim') return 4
  if (role === 'conclusion') return 5
  if (role === 'hook') return 6
  return 7
}

function tightenRemovalPriority(role?: string): number {
  if (role === 'context') return 0
  if (role === 'example') return 1
  if (role === 'evidence') return 2
  if (role === 'risk') return 3
  if (role === 'conclusion') return 4
  if (role === 'claim') return 5
  if (role === 'hook') return 6
  return 7
}

function retimeTimelineItems(items: KnowledgeCreatorPreviewTimelineItem[]): KnowledgeCreatorPreviewTimelineItem[] {
  let cursorMs = 0

  return items.map((item) => {
    const durationMs = item.timelineEndMs - item.timelineStartMs
    const timelineStartMs = cursorMs
    const timelineEndMs = timelineStartMs + durationMs
    cursorMs = timelineEndMs

    return {
      ...item,
      timelineStartMs,
      timelineEndMs
    }
  })
}

function toShortTimelineItemId(id: string): string {
  return id.startsWith('short-') ? id : `short-${id}`
}

function replaceCommandEvidence(
  versions: KnowledgeCreatorVersions,
  factId: string,
  decision: 'include' | 'exclude',
  reason: string
) {
  const fact = versions.factTrunk.find((item) => item.id === factId)

  return [
    ...versions.evidence.filter((item) => item.factId !== factId),
    {
      factId,
      decision,
      reason,
      cueIds: fact?.cueIds ? [...fact.cueIds] : []
    }
  ]
}

function removeResolvedShortWarnings(
  versions: KnowledgeCreatorVersions,
  factId: string
): KnowledgeCreatorRiskWarning[] {
  const fact = versions.factTrunk.find((item) => item.id === factId)
  if (!fact) {
    return versions.warnings
  }

  const cueIds = new Set(fact.cueIds)

  return versions.warnings.filter((warning) => (
    warning.scope !== 'short' ||
    warning.cueIds.length === 0 ||
    !warning.cueIds.every((cueId) => cueIds.has(cueId))
  ))
}

function remapSubtitleTracks(
  tracks: SubtitleTrack[],
  timelineItems: KnowledgeCreatorPreviewTimelineItem[]
): SubtitleTrack[] {
  return tracks.map((track) => ({
    ...track,
    style: { ...track.style },
    cues: timelineItems.flatMap((item) => remapTrackCues(track.cues, item))
  }))
}

function remapTrackCues(cues: SubtitleCue[], item: KnowledgeCreatorPreviewTimelineItem): SubtitleCue[] {
  const cueIds = new Set(item.cueIds)

  return cues.flatMap((cue) => {
    if (!cueIds.has(cue.id)) {
      return []
    }

    const overlap = getOverlap(cue.startMs, cue.endMs, item.sourceStartMs, item.sourceEndMs)

    if (!overlap) {
      return []
    }

    const timelineOffsetMs = item.timelineStartMs - item.sourceStartMs
    const mappedCue: SubtitleCue = {
      ...cue,
      id: `${item.id}:${cue.id}`,
      style: cue.style ? { ...cue.style } : undefined,
      startMs: overlap.startMs + timelineOffsetMs,
      endMs: overlap.endMs + timelineOffsetMs
    }

    if (cue.words) {
      mappedCue.words = cue.words.flatMap((word) => {
        const wordOverlap = getOverlap(word.startMs, word.endMs, overlap.startMs, overlap.endMs)

        if (!wordOverlap) {
          return []
        }

        return [{
          ...word,
          id: `${item.id}:${cue.id}:${word.id}`,
          startMs: wordOverlap.startMs + timelineOffsetMs,
          endMs: wordOverlap.endMs + timelineOffsetMs
        }]
      })
    }

    return [mappedCue]
  })
}

function getOverlap(
  leftStartMs: number,
  leftEndMs: number,
  rightStartMs: number,
  rightEndMs: number
): { startMs: number; endMs: number } | undefined {
  const startMs = Math.max(leftStartMs, rightStartMs)
  const endMs = Math.min(leftEndMs, rightEndMs)

  return endMs > startMs ? { startMs, endMs } : undefined
}

function compareTimelineItems(
  left: KnowledgeCreatorPreviewTimelineItem,
  right: KnowledgeCreatorPreviewTimelineItem
): number {
  return left.timelineStartMs - right.timelineStartMs || left.id.localeCompare(right.id)
}

function compareById(left: { id: string }, right: { id: string }): number {
  return left.id.localeCompare(right.id)
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values))
}
