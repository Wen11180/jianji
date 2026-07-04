# Knowledge Creator MVP Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first working slice of Knowledge Creator mode: a source-grounded short/main plan model, project persistence, non-destructive preview, one-transaction timeline apply, and a minimal review UI.

**Architecture:** Add deterministic shared logic first, then persist the optional plan on `ProjectFile`, then wire renderer store actions and a small panel. Preview state stays outside `ProjectFile`; applying a version is the only operation that mutates video, audio, subtitle tracks, and the persisted `knowledgeCreatorVersions`.

**Tech Stack:** Electron, React, TypeScript, Zustand, Vitest, Testing Library, FFmpeg-backed existing export stack

---

This workspace is not a Git repository. Each task ends with focused verification instead of a commit.

## Scope Check

The approved spec covers multiple independent subsystems. This plan intentionally implements only the first releasable engineering slice:

- In scope: data model, validation, source fingerprint, stale detection, preview render state, apply transaction, project round-trip, minimal short/main review UI.
- Out of scope: free-form natural language editing, full publish package export, professional blind-rating workflow, alpha/beta rollout instrumentation, template marketplace, full CapCut/Jianying replacement.
- Follow-up plans should cover publish package export and MVP command-based natural-language edits after this foundation is green.

## File Structure

- `src/shared/types.ts` owns persisted TypeScript shapes.
- `src/shared/knowledge-creator-editing.ts` owns pure deterministic logic.
- `src/shared/project/create-project.ts` owns default project creation.
- `src/shared/project/project-file.ts` owns project deserialize/round-trip normalization.
- `src/renderer/src/store/editor-store.ts` owns preview state, apply transaction, and stale/apply cleanup.
- `src/renderer/src/components/KnowledgeCreatorPanel.tsx` owns the minimal beginner-facing review UI.
- `src/renderer/src/App.tsx` wires the panel and temporary preview program into the existing workspace.
- Tests live beside the existing unit test style under `tests/unit/`.

Tasks 1 and 2 must run first. Tasks 3 and 4 can start after Task 1. Task 5 starts after Tasks 2-4. Task 6 runs last.

### Task 1: Shared Knowledge Creator Model And Validation

**Files:**
- Modify: `src/shared/types.ts`
- Create: `src/shared/knowledge-creator-editing.ts`
- Create: `tests/unit/knowledge-creator-editing.test.ts`

- [ ] **Step 1: Write failing tests for validation, fingerprint, and preview planning**

Create `tests/unit/knowledge-creator-editing.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '@shared/project/create-project'
import {
  KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
  buildKnowledgeCreatorSourceFingerprint,
  buildKnowledgePreviewRenderState,
  clearAppliedKnowledgeCreatorPlan,
  evaluateKnowledgeCreatorPlanStatus,
  validateKnowledgeCreatorVersions
} from '@shared/knowledge-creator-editing'
import type { KnowledgeCreatorVersions, SubtitleCue } from '@shared/types'

function cue(id: string, startMs: number, endMs: number, text: string): SubtitleCue {
  return { id, startMs, endMs, text, speakerId: 'speaker-1', speakerName: '主讲人' }
}

function validVersions(): KnowledgeCreatorVersions {
  return {
    generationId: 'gen-1',
    sourceFingerprint: 'placeholder',
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    factTrunk: [
      {
        id: 'fact-hook',
        cueIds: ['cue-1'],
        sourceRanges: [{ startMs: 0, endMs: 4_000 }],
        sourceText: '先说结论，这个方法适合预算有限的新手。',
        role: 'hook',
        verification: 'transcript-grounded-unverified'
      },
      {
        id: 'fact-claim',
        cueIds: ['cue-2'],
        sourceRanges: [{ startMs: 4_000, endMs: 9_000 }],
        sourceText: '判断课程值不值得买，要先看交付和案例。',
        role: 'claim',
        verification: 'transcript-grounded-unverified'
      },
      {
        id: 'fact-risk',
        cueIds: ['cue-3'],
        sourceRanges: [{ startMs: 9_000, endMs: 12_000 }],
        sourceText: '但不是所有人都适合马上付费。',
        role: 'risk',
        verification: 'transcript-grounded-unverified'
      }
    ],
    mainPlan: {
      id: 'main-plan',
      kind: 'main',
      targetDurationMs: 180_000,
      factIds: ['fact-hook', 'fact-claim', 'fact-risk'],
      estimatedDurationMs: 12_000,
      timelineItems: [
        { id: 'main-1', factId: 'fact-hook', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 4_000, timelineStartMs: 0, timelineEndMs: 4_000, cueIds: ['cue-1'] },
        { id: 'main-2', factId: 'fact-claim', mediaId: 'media-1', sourceStartMs: 4_000, sourceEndMs: 9_000, timelineStartMs: 4_000, timelineEndMs: 9_000, cueIds: ['cue-2'] },
        { id: 'main-3', factId: 'fact-risk', mediaId: 'media-1', sourceStartMs: 9_000, sourceEndMs: 12_000, timelineStartMs: 9_000, timelineEndMs: 12_000, cueIds: ['cue-3'] }
      ]
    },
    shortPlan: {
      id: 'short-plan',
      kind: 'short',
      targetDurationMs: 60_000,
      factIds: ['fact-hook', 'fact-claim'],
      estimatedDurationMs: 9_000,
      timelineItems: [
        { id: 'short-1', factId: 'fact-hook', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 4_000, timelineStartMs: 0, timelineEndMs: 4_000, cueIds: ['cue-1'] },
        { id: 'short-2', factId: 'fact-claim', mediaId: 'media-1', sourceStartMs: 4_000, sourceEndMs: 9_000, timelineStartMs: 4_000, timelineEndMs: 9_000, cueIds: ['cue-2'] }
      ]
    },
    evidence: [
      { factId: 'fact-hook', decision: 'include', reason: '开头直接给结论', cueIds: ['cue-1'] },
      { factId: 'fact-risk', decision: 'include', reason: '保留关键限定', cueIds: ['cue-3'] }
    ],
    warnings: []
  }
}

function projectWithMediaAndSubtitles() {
  const project = createEmptyProject('Knowledge')
  project.media = [{
    id: 'media-1',
    path: 'source.mp4',
    originalPath: 'source.mp4',
    kind: 'video',
    durationMs: 120_000,
    width: 1920,
    height: 1080,
    fps: 30,
    workingFiles: { normalizedPath: 'normalized.mp4', thumbnailPath: 'thumb.jpg' }
  }]
  project.subtitles = [{
    id: 'subtitles-1',
    name: '中文字幕',
    cues: [
      cue('cue-1', 0, 4_000, '先说结论，这个方法适合预算有限的新手。'),
      cue('cue-2', 4_000, 9_000, '判断课程值不值得买，要先看交付和案例。'),
      cue('cue-3', 9_000, 12_000, '但不是所有人都适合马上付费。')
    ],
    style: { fontFamily: 'Microsoft YaHei', fontSize: 32, color: '#ffffff', position: 'bottom' }
  }]
  project.speakers = [{ id: 'speaker-1', name: '主讲人', cueCount: 3 }]
  return project
}

describe('knowledge creator editing', () => {
  it('validates short/main/fact trunk containment and blocking warnings', () => {
    const versions = validVersions()
    expect(validateKnowledgeCreatorVersions(versions)).toEqual([])

    const invalid = structuredClone(versions)
    invalid.shortPlan.factIds.push('missing-fact')

    expect(validateKnowledgeCreatorVersions(invalid)).toContainEqual({
      severity: 'blocking',
      scope: 'short',
      message: '短版引用了不存在或不属于完整版的事实单元',
      cueIds: []
    })
  })

  it('fingerprints semantic source inputs but ignores output settings and thumbnails', () => {
    const project = projectWithMediaAndSubtitles()
    const base = buildKnowledgeCreatorSourceFingerprint(project)

    const thumbnailOnly = structuredClone(project)
    thumbnailOnly.media[0].workingFiles = { normalizedPath: 'normalized.mp4', thumbnailPath: 'different.jpg' }
    thumbnailOnly.outputSettings.aspectRatio = '16:9'
    expect(buildKnowledgeCreatorSourceFingerprint(thumbnailOnly)).toBe(base)

    const changedSubtitle = structuredClone(project)
    changedSubtitle.subtitles[0].cues[1].text = '这句话变了'
    expect(buildKnowledgeCreatorSourceFingerprint(changedSubtitle)).not.toBe(base)

    const changedDuration = structuredClone(project)
    changedDuration.media[0].durationMs = 121_000
    expect(buildKnowledgeCreatorSourceFingerprint(changedDuration)).not.toBe(base)
  })

  it('detects stale algorithm and source fingerprints', () => {
    const project = projectWithMediaAndSubtitles()
    const versions = validVersions()
    versions.sourceFingerprint = buildKnowledgeCreatorSourceFingerprint(project)

    expect(evaluateKnowledgeCreatorPlanStatus(project, versions)).toEqual({ state: 'ready', reasons: [] })

    const algorithmStale = structuredClone(versions)
    algorithmStale.algorithmVersion = KNOWLEDGE_CREATOR_ALGORITHM_VERSION - 1
    expect(evaluateKnowledgeCreatorPlanStatus(project, algorithmStale)).toEqual({
      state: 'stale',
      reasons: ['算法版本已变化']
    })
  })

  it('builds a temporary preview render state without mutating the project', () => {
    const project = projectWithMediaAndSubtitles()
    const before = structuredClone(project)
    const renderState = buildKnowledgePreviewRenderState(project, validVersions().shortPlan)

    expect(project).toEqual(before)
    expect(renderState.durationMs).toBe(9_000)
    expect(renderState.playbackProgram).toHaveLength(2)
    expect(renderState.playbackProgram[0]).toMatchObject({
      mediaPath: 'normalized.mp4',
      sourceStartMs: 0,
      timelineStartMs: 0,
      missingMedia: false
    })
    expect(renderState.subtitleTracks[0].cues.map((item) => item.id)).toEqual(['cue-1', 'cue-2'])
  })

  it('clears only the applied marker when manual timeline edits diverge from the AI plan', () => {
    const versions = validVersions()
    versions.appliedPlan = 'short'

    expect(clearAppliedKnowledgeCreatorPlan(versions)).toMatchObject({ appliedPlan: undefined })
    expect(clearAppliedKnowledgeCreatorPlan(versions).factTrunk).toHaveLength(3)
  })
})
```

- [ ] **Step 2: Run the new tests and verify RED**

Run:

```powershell
npm test -- tests/unit/knowledge-creator-editing.test.ts
```

Expected: FAIL because `@shared/knowledge-creator-editing` and the new types do not exist.

- [ ] **Step 3: Add persisted types**

In `src/shared/types.ts`, add these exports near the existing smart edit types:

```ts
export type KnowledgeCreatorVersionKind = 'short' | 'main'
export type KnowledgeCreatorFactRole = 'hook' | 'context' | 'claim' | 'evidence' | 'example' | 'risk' | 'conclusion'
export type KnowledgeCreatorVerification = 'transcript-grounded-unverified'
export type KnowledgeCreatorDecision = 'include' | 'exclude' | 'order' | 'compress'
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
  evidence: KnowledgeCreatorDecisionEvidence[]
  warnings: KnowledgeCreatorRiskWarning[]
  appliedPlan?: KnowledgeCreatorVersionKind
}
```

Add this optional field to `ProjectFile`:

```ts
  knowledgeCreatorVersions?: KnowledgeCreatorVersions
```

- [ ] **Step 4: Implement the shared logic**

Create `src/shared/knowledge-creator-editing.ts`:

```ts
import type {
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
import type { TimelinePlaybackItem } from './timeline-playback'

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

export function validateKnowledgeCreatorVersions(versions: KnowledgeCreatorVersions): KnowledgeCreatorRiskWarning[] {
  const warnings: KnowledgeCreatorRiskWarning[] = []
  const factIds = new Set(versions.factTrunk.map((fact) => fact.id))
  const mainFactIds = new Set(versions.mainPlan.factIds)

  if (factIds.size !== versions.factTrunk.length) {
    warnings.push({ severity: 'blocking', scope: 'trunk', message: '事实主干存在重复事实 ID', cueIds: [] })
  }

  if (versions.mainPlan.factIds.some((id) => !factIds.has(id))) {
    warnings.push({ severity: 'blocking', scope: 'main', message: '完整版引用了不存在的事实单元', cueIds: [] })
  }

  if (versions.shortPlan.factIds.some((id) => !factIds.has(id) || !mainFactIds.has(id))) {
    warnings.push({ severity: 'blocking', scope: 'short', message: '短版引用了不存在或不属于完整版的事实单元', cueIds: [] })
  }

  for (const plan of [versions.mainPlan, versions.shortPlan]) {
    for (const item of plan.timelineItems) {
      if (item.sourceEndMs <= item.sourceStartMs || item.timelineEndMs <= item.timelineStartMs) {
        warnings.push({ severity: 'blocking', scope: plan.kind, message: '版本计划包含非法时间范围', cueIds: item.cueIds })
      }
    }
  }

  return warnings
}

export function buildKnowledgeCreatorSourceFingerprint(project: ProjectFile): string {
  return stableStringify({
    media: project.media.map((media) => ({
      id: media.id,
      path: media.path,
      originalPath: media.originalPath,
      kind: media.kind,
      durationMs: media.durationMs,
      width: media.width,
      height: media.height,
      fps: media.fps
    })),
    subtitles: project.subtitles.map((track) => ({
      id: track.id,
      cues: track.cues.map((cue) => ({
        id: cue.id,
        startMs: cue.startMs,
        endMs: cue.endMs,
        text: cue.text,
        speakerId: cue.speakerId,
        speakerName: cue.speakerName
      }))
    })),
    speakers: project.speakers.map((speaker) => ({
      id: speaker.id,
      name: speaker.name,
      cueCount: speaker.cueCount
    })),
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION
  })
}

export function evaluateKnowledgeCreatorPlanStatus(
  project: ProjectFile,
  versions: KnowledgeCreatorVersions | undefined = project.knowledgeCreatorVersions
): KnowledgeCreatorPlanStatus {
  if (!versions) {
    return { state: 'missing', reasons: ['尚未生成知识博主精剪计划'] }
  }

  const validationWarnings = validateKnowledgeCreatorVersions(versions)
    .filter((warning) => warning.severity === 'blocking')
  if (validationWarnings.length > 0) {
    return { state: 'invalid', reasons: validationWarnings.map((warning) => warning.message) }
  }

  if (versions.algorithmVersion !== KNOWLEDGE_CREATOR_ALGORITHM_VERSION) {
    return { state: 'stale', reasons: ['算法版本已变化'] }
  }

  const currentFingerprint = buildKnowledgeCreatorSourceFingerprint(project)
  if (versions.sourceFingerprint !== currentFingerprint) {
    return { state: 'stale', reasons: ['素材或字幕来源已变化'] }
  }

  return { state: 'ready', reasons: [] }
}

export function clearAppliedKnowledgeCreatorPlan(versions: KnowledgeCreatorVersions): KnowledgeCreatorVersions {
  const next = structuredClone(versions)
  delete next.appliedPlan
  return next
}

export function getKnowledgeCreatorPlan(
  versions: KnowledgeCreatorVersions,
  kind: KnowledgeCreatorVersionKind
): KnowledgeCreatorVersionPlan {
  return kind === 'short' ? versions.shortPlan : versions.mainPlan
}

export function buildKnowledgePreviewRenderState(
  project: ProjectFile,
  plan: KnowledgeCreatorVersionPlan,
  warnings: KnowledgeCreatorRiskWarning[] = []
): KnowledgeCreatorPreviewRenderState {
  const mediaById = new Map(project.media.map((media) => [media.id, media]))
  const cueById = new Map(project.subtitles.flatMap((track) => track.cues.map((cue) => [cue.id, cue] as const)))
  const videoTrackId = `knowledge-preview-${plan.kind}-video`
  const subtitleTrackId = `knowledge-preview-${plan.kind}-subtitles`

  const playbackProgram: TimelinePlaybackItem[] = plan.timelineItems.map((item) => {
    const media = mediaById.get(item.mediaId)
    return {
      clipId: item.id,
      trackId: videoTrackId,
      mediaId: item.mediaId,
      ...(media ? { mediaPath: media.workingFiles?.normalizedPath ?? media.path } : {}),
      missingMedia: !media,
      sourceStartMs: item.sourceStartMs,
      sourceEndMs: item.sourceEndMs,
      timelineStartMs: item.timelineStartMs,
      timelineEndMs: item.timelineEndMs
    }
  })

  const subtitleCues = plan.timelineItems.flatMap((item) => (
    item.cueIds.flatMap((cueId) => {
      const sourceCue = cueById.get(cueId)
      if (!sourceCue) {
        return []
      }
      const mapped = mapCueToTimeline(sourceCue, item)
      return mapped ? [mapped] : []
    })
  ))

  return {
    kind: plan.kind,
    durationMs: Math.max(0, ...plan.timelineItems.map((item) => item.timelineEndMs)),
    tracks: [{
      id: videoTrackId,
      kind: 'video',
      name: plan.kind === 'short' ? '知识短版预览' : '知识完整版预览',
      clips: plan.timelineItems.map((item) => ({
        id: item.id,
        mediaId: item.mediaId,
        trackId: videoTrackId,
        sourceStartMs: item.sourceStartMs,
        sourceEndMs: item.sourceEndMs,
        timelineStartMs: item.timelineStartMs,
        timelineEndMs: item.timelineEndMs
      }))
    }],
    subtitleTracks: [{
      id: subtitleTrackId,
      name: plan.kind === 'short' ? '知识短版字幕' : '知识完整版字幕',
      cues: subtitleCues,
      style: project.subtitles[0]?.style ?? { fontFamily: 'Microsoft YaHei', fontSize: 32, color: '#ffffff', position: 'bottom' }
    }],
    playbackProgram,
    warnings: [
      ...warnings,
      ...playbackProgram
        .filter((item) => item.missingMedia)
        .map<KnowledgeCreatorRiskWarning>((item) => ({
          severity: 'blocking',
          scope: plan.kind,
          message: '版本计划引用了缺失素材',
          cueIds: []
        }))
    ]
  }
}

function mapCueToTimeline(cue: SubtitleCue, item: KnowledgeCreatorPreviewTimelineItem): SubtitleCue | undefined {
  const overlapStartMs = Math.max(cue.startMs, item.sourceStartMs)
  const overlapEndMs = Math.min(cue.endMs, item.sourceEndMs)
  if (overlapEndMs <= overlapStartMs) {
    return undefined
  }

  const offsetMs = item.timelineStartMs - item.sourceStartMs
  return {
    ...cue,
    id: `${item.id}-${cue.id}`,
    startMs: overlapStartMs + offsetMs,
    endMs: overlapEndMs + offsetMs,
    words: cue.words
      ?.filter((word) => word.endMs > overlapStartMs && word.startMs < overlapEndMs)
      .map((word) => ({
        ...word,
        id: `${item.id}-${word.id}`,
        startMs: Math.max(word.startMs, overlapStartMs) + offsetMs,
        endMs: Math.min(word.endMs, overlapEndMs) + offsetMs
      }))
  }
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortForStableStringify(value))
}

function sortForStableStringify(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortForStableStringify)
  }
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = sortForStableStringify((value as Record<string, unknown>)[key])
        return result
      }, {})
  }
  return value
}
```

- [ ] **Step 5: Run the focused tests and verify GREEN**

Run:

```powershell
npm test -- tests/unit/knowledge-creator-editing.test.ts
```

Expected: PASS.

### Task 2: Project Persistence And Compatibility

**Files:**
- Modify: `src/shared/project/create-project.ts`
- Modify: `src/shared/project/project-file.ts`
- Modify: `tests/unit/project-file.test.ts`

- [ ] **Step 1: Write failing persistence tests**

Append these tests to `tests/unit/project-file.test.ts`:

```ts
import { KNOWLEDGE_CREATOR_ALGORITHM_VERSION } from '@shared/knowledge-creator-editing'

it('keeps old projects compatible when knowledge creator data is absent', () => {
  const raw = JSON.stringify({
    version: 2,
    name: 'Old project',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z'
  })

  const project = deserializeProject(raw)

  expect(project.knowledgeCreatorVersions).toBeUndefined()
})

it('round-trips knowledge creator versions without inventing preview state', () => {
  const project = createEmptyProject('Knowledge round trip')
  project.knowledgeCreatorVersions = {
    generationId: 'gen-1',
    sourceFingerprint: 'fingerprint-1',
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    factTrunk: [{
      id: 'fact-1',
      cueIds: ['cue-1'],
      sourceRanges: [{ startMs: 0, endMs: 1000 }],
      sourceText: '先说结论。',
      role: 'hook',
      verification: 'transcript-grounded-unverified'
    }],
    mainPlan: {
      id: 'main',
      kind: 'main',
      targetDurationMs: 180_000,
      factIds: ['fact-1'],
      estimatedDurationMs: 1000,
      timelineItems: [{ id: 'item-1', factId: 'fact-1', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 0, timelineEndMs: 1000, cueIds: ['cue-1'] }]
    },
    shortPlan: {
      id: 'short',
      kind: 'short',
      targetDurationMs: 60_000,
      factIds: ['fact-1'],
      estimatedDurationMs: 1000,
      timelineItems: [{ id: 'item-2', factId: 'fact-1', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 0, timelineEndMs: 1000, cueIds: ['cue-1'] }]
    },
    evidence: [{ factId: 'fact-1', decision: 'include', reason: '开头事实', cueIds: ['cue-1'] }],
    warnings: [{ severity: 'info', scope: 'short', message: '短版素材偏短', cueIds: ['cue-1'] }],
    appliedPlan: 'short'
  }

  const restored = deserializeProject(serializeProject(project))

  expect(restored.knowledgeCreatorVersions).toEqual(project.knowledgeCreatorVersions)
  expect(Object.keys(restored)).not.toContain('knowledgeCreatorPreview')
})
```

- [ ] **Step 2: Run project-file tests and verify RED**

Run:

```powershell
npm test -- tests/unit/project-file.test.ts
```

Expected: FAIL because `ProjectFile` does not yet round-trip `knowledgeCreatorVersions`.

- [ ] **Step 3: Keep default projects clean**

In `src/shared/project/create-project.ts`, do not add an empty `knowledgeCreatorVersions` object to `createEmptyProject`. The default should stay absent:

```ts
export function createEmptyProject(name: string): ProjectFile {
  const now = new Date().toISOString()

  return {
    version: 2,
    name,
    createdAt: now,
    updatedAt: now,
    selectedTemplateId: 'talking-head',
    outputSettings: {
      aspectRatio: '9:16',
      aspectRatios: ['9:16'],
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: true,
      platformPresetId: 'douyin',
      safeFrameEnabled: true,
      performanceMode: 'balanced'
    },
    runtimeSettings: {
      modelMode: 'local',
      gpuAcceleration: 'off',
      telemetryEnabled: false
    },
    media: [],
    tracks: [],
    markers: [],
    subtitles: [],
    speakers: [],
    multicam: {
      speakerCameraMediaIds: {}
    },
    productClips: [],
    exportHistory: [],
    audioAnalysis: createDefaultAudioAnalysisResult(),
    smartEdit: createDefaultSmartEditState(),
    settings: {
      width: 1920,
      height: 1080,
      frameRate: 30
    }
  }
}
```

- [ ] **Step 4: Round-trip optional plan data**

In `src/shared/project/project-file.ts`, include `knowledgeCreatorVersions` only when the parsed file has it:

```ts
    ...(parsed.knowledgeCreatorVersions
      ? { knowledgeCreatorVersions: structuredClone(parsed.knowledgeCreatorVersions) }
      : {}),
```

Place this property in the returned project object near `smartEdit`.

- [ ] **Step 5: Run persistence tests and typecheck**

Run:

```powershell
npm test -- tests/unit/project-file.test.ts tests/unit/knowledge-creator-editing.test.ts
npm run typecheck
```

Expected: PASS.

### Task 3: Store Preview State, Stale Cleanup, And Apply Transaction

**Files:**
- Modify: `src/renderer/src/store/editor-store.ts`
- Modify: `tests/unit/editor-store.test.ts`

- [ ] **Step 1: Write failing store tests**

Append tests to `tests/unit/editor-store.test.ts` using the existing store reset style in that file. Add local helpers if the file already has a factory; otherwise add these helpers inside the test file:

```ts
import {
  KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
  buildKnowledgeCreatorSourceFingerprint,
  buildKnowledgePreviewRenderState
} from '@shared/knowledge-creator-editing'
import type { KnowledgeCreatorVersions, ProjectFile } from '@shared/types'

function seedKnowledgeProject(project: ProjectFile): KnowledgeCreatorVersions {
  project.media = [{
    id: 'media-1',
    path: 'source.mp4',
    originalPath: 'source.mp4',
    kind: 'video',
    durationMs: 12_000,
    workingFiles: { normalizedPath: 'normalized.mp4' }
  }]
  project.tracks = [{
    id: 'video-track',
    kind: 'video',
    name: '视频轨',
    clips: [{ id: 'original-clip', mediaId: 'media-1', trackId: 'video-track', sourceStartMs: 0, sourceEndMs: 12_000, timelineStartMs: 0, timelineEndMs: 12_000 }]
  }]
  project.subtitles = [{
    id: 'subtitles-1',
    name: '字幕',
    style: { fontFamily: 'Microsoft YaHei', fontSize: 32, color: '#ffffff', position: 'bottom' },
    cues: [
      { id: 'cue-1', startMs: 0, endMs: 4_000, text: '先说结论。' },
      { id: 'cue-2', startMs: 4_000, endMs: 8_000, text: '核心方法是先看交付。' },
      { id: 'cue-3', startMs: 8_000, endMs: 12_000, text: '但不是所有人都适合。' }
    ]
  }]
  const versions: KnowledgeCreatorVersions = {
    generationId: 'gen-1',
    sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project),
    algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
    factTrunk: [
      { id: 'fact-1', cueIds: ['cue-1'], sourceRanges: [{ startMs: 0, endMs: 4_000 }], sourceText: '先说结论。', role: 'hook', verification: 'transcript-grounded-unverified' },
      { id: 'fact-2', cueIds: ['cue-2'], sourceRanges: [{ startMs: 4_000, endMs: 8_000 }], sourceText: '核心方法是先看交付。', role: 'claim', verification: 'transcript-grounded-unverified' },
      { id: 'fact-3', cueIds: ['cue-3'], sourceRanges: [{ startMs: 8_000, endMs: 12_000 }], sourceText: '但不是所有人都适合。', role: 'risk', verification: 'transcript-grounded-unverified' }
    ],
    mainPlan: {
      id: 'main',
      kind: 'main',
      targetDurationMs: 180_000,
      factIds: ['fact-1', 'fact-2', 'fact-3'],
      estimatedDurationMs: 12_000,
      timelineItems: [
        { id: 'main-1', factId: 'fact-1', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 4_000, timelineStartMs: 0, timelineEndMs: 4_000, cueIds: ['cue-1'] },
        { id: 'main-2', factId: 'fact-2', mediaId: 'media-1', sourceStartMs: 4_000, sourceEndMs: 8_000, timelineStartMs: 4_000, timelineEndMs: 8_000, cueIds: ['cue-2'] },
        { id: 'main-3', factId: 'fact-3', mediaId: 'media-1', sourceStartMs: 8_000, sourceEndMs: 12_000, timelineStartMs: 8_000, timelineEndMs: 12_000, cueIds: ['cue-3'] }
      ]
    },
    shortPlan: {
      id: 'short',
      kind: 'short',
      targetDurationMs: 60_000,
      factIds: ['fact-1', 'fact-2'],
      estimatedDurationMs: 8_000,
      timelineItems: [
        { id: 'short-1', factId: 'fact-1', mediaId: 'media-1', sourceStartMs: 0, sourceEndMs: 4_000, timelineStartMs: 0, timelineEndMs: 4_000, cueIds: ['cue-1'] },
        { id: 'short-2', factId: 'fact-2', mediaId: 'media-1', sourceStartMs: 4_000, sourceEndMs: 8_000, timelineStartMs: 4_000, timelineEndMs: 8_000, cueIds: ['cue-2'] }
      ]
    },
    evidence: [],
    warnings: []
  }
  project.knowledgeCreatorVersions = versions
  return versions
}

it('sets knowledge preview without mutating project or undo stack', () => {
  const store = useEditorStore.getState()
  const project = structuredClone(store.project)
  const versions = seedKnowledgeProject(project)
  useEditorStore.getState().setProject(project)

  const before = structuredClone(useEditorStore.getState().project)
  useEditorStore.getState().setKnowledgeCreatorPreview('short')

  expect(useEditorStore.getState().project).toEqual(before)
  expect(useEditorStore.getState().undoStack).toHaveLength(0)
  expect(useEditorStore.getState().knowledgeCreatorPreview?.kind).toBe('short')
  expect(useEditorStore.getState().knowledgeCreatorPreview).toEqual(
    buildKnowledgePreviewRenderState(before, versions.shortPlan, versions.warnings)
  )
})

it('applies a knowledge plan as one undoable transaction across video and subtitles', () => {
  const store = useEditorStore.getState()
  const project = structuredClone(store.project)
  seedKnowledgeProject(project)
  useEditorStore.getState().setProject(project)

  useEditorStore.getState().applyKnowledgeCreatorPlan('short')

  const state = useEditorStore.getState()
  expect(state.project.tracks.find((track) => track.kind === 'video')?.clips).toHaveLength(2)
  expect(state.project.subtitles[0].cues.map((cue) => cue.text)).toEqual(['先说结论。', '核心方法是先看交付。'])
  expect(state.project.knowledgeCreatorVersions?.appliedPlan).toBe('short')
  expect(state.undoStack).toHaveLength(1)
  expect(state.undoNames.at(-1)).toBe('应用知识博主短版')

  useEditorStore.getState().undo()
  expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')?.clips).toHaveLength(1)
  expect(useEditorStore.getState().project.knowledgeCreatorVersions?.appliedPlan).toBeUndefined()
})

it('does not mutate project or undo stack when applying a stale plan', () => {
  const store = useEditorStore.getState()
  const project = structuredClone(store.project)
  seedKnowledgeProject(project)
  project.subtitles[0].cues[0].text = '字幕后来变了'
  useEditorStore.getState().setProject(project)

  const before = structuredClone(useEditorStore.getState().project)
  useEditorStore.getState().applyKnowledgeCreatorPlan('short')

  expect(useEditorStore.getState().project).toEqual(before)
  expect(useEditorStore.getState().undoStack).toHaveLength(0)
  expect(useEditorStore.getState().statusTone).toBe('error')
})
```

- [ ] **Step 2: Run store tests and verify RED**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts
```

Expected: FAIL because `knowledgeCreatorPreview`, `setKnowledgeCreatorPreview`, and `applyKnowledgeCreatorPlan` do not exist.

- [ ] **Step 3: Add store state and actions**

In `src/renderer/src/store/editor-store.ts`, import:

```ts
import {
  buildKnowledgePreviewRenderState,
  clearAppliedKnowledgeCreatorPlan,
  evaluateKnowledgeCreatorPlanStatus,
  getKnowledgeCreatorPlan,
  validateKnowledgeCreatorVersions,
  type KnowledgeCreatorPreviewRenderState
} from '@shared/knowledge-creator-editing'
```

Add to `EditorStore`:

```ts
  knowledgeCreatorPreview?: KnowledgeCreatorPreviewRenderState
  setKnowledgeCreatorPreview: (kind: 'short' | 'main') => void
  clearKnowledgeCreatorPreview: () => void
  applyKnowledgeCreatorPlan: (kind: 'short' | 'main') => void
```

Add default state:

```ts
  knowledgeCreatorPreview: undefined,
```

Clear preview in `setProject` by returning:

```ts
      knowledgeCreatorPreview: undefined,
```

- [ ] **Step 4: Implement preview action**

Add this action before `applySmartEditPlan`:

```ts
  setKnowledgeCreatorPreview: (kind) => set((state) => {
    const versions = state.project.knowledgeCreatorVersions
    if (!versions) {
      return { status: '尚未生成知识博主精剪计划', statusTone: 'error', error: '尚未生成知识博主精剪计划' }
    }

    const status = evaluateKnowledgeCreatorPlanStatus(state.project, versions)
    if (status.state !== 'ready') {
      return { status: status.reasons[0] ?? '知识博主计划不可用', statusTone: 'error', error: status.reasons[0] }
    }

    const plan = getKnowledgeCreatorPlan(versions, kind)
    return {
      knowledgeCreatorPreview: buildKnowledgePreviewRenderState(state.project, plan, versions.warnings),
      currentTimeMs: 0,
      status: kind === 'short' ? '正在预览知识短版' : '正在预览知识完整版',
      statusTone: 'normal',
      error: undefined
    }
  }),

  clearKnowledgeCreatorPreview: () => set({
    knowledgeCreatorPreview: undefined,
    status: '已退出知识博主预览',
    statusTone: 'normal',
    error: undefined
  }),
```

- [ ] **Step 5: Implement apply transaction**

Add this action after `setKnowledgeCreatorPreview`:

```ts
  applyKnowledgeCreatorPlan: (kind) => set((state) => {
    const versions = state.project.knowledgeCreatorVersions
    if (!versions) {
      return { status: '尚未生成知识博主精剪计划', statusTone: 'error', error: '尚未生成知识博主精剪计划' }
    }

    const status = evaluateKnowledgeCreatorPlanStatus(state.project, versions)
    if (status.state !== 'ready') {
      return { status: status.reasons[0] ?? '知识博主计划不可用', statusTone: 'error', error: status.reasons[0] }
    }

    const blockingWarnings = validateKnowledgeCreatorVersions(versions).filter((warning) => warning.severity === 'blocking')
    if (blockingWarnings.length > 0) {
      return { status: blockingWarnings[0].message, statusTone: 'error', error: blockingWarnings[0].message }
    }

    const plan = getKnowledgeCreatorPlan(versions, kind)
    const preview = buildKnowledgePreviewRenderState(state.project, plan, versions.warnings)
    if (preview.warnings.some((warning) => warning.severity === 'blocking')) {
      const message = preview.warnings.find((warning) => warning.severity === 'blocking')?.message ?? '知识博主计划包含阻断问题'
      return { status: message, statusTone: 'error', error: message }
    }

    const nextProject = pushUndo(state, kind === 'short' ? '应用知识博主短版' : '应用知识博主完整版')
    nextProject.tracks = [
      ...preview.tracks,
      ...nextProject.tracks.filter((track) => track.kind !== 'video')
    ]
    nextProject.subtitles = preview.subtitleTracks
    nextProject.knowledgeCreatorVersions = {
      ...structuredClone(versions),
      appliedPlan: kind
    }

    return {
      project: nextProject,
      knowledgeCreatorPreview: preview,
      keepSegments: plan.timelineItems.map((item) => ({ startMs: item.sourceStartMs, endMs: item.sourceEndMs })),
      selectedClipId: undefined,
      currentTimeMs: 0,
      status: kind === 'short' ? '已应用知识博主短版' : '已应用知识博主完整版',
      statusTone: 'success',
      error: undefined
    }
  }),
```

- [ ] **Step 6: Clear applied marker after manual timeline divergence**

Add a helper near `pushUndo`:

```ts
function clearKnowledgeAppliedPlanIfPresent(project: ProjectFile): void {
  if (project.knowledgeCreatorVersions?.appliedPlan) {
    project.knowledgeCreatorVersions = clearAppliedKnowledgeCreatorPlan(project.knowledgeCreatorVersions)
  }
}
```

Call this helper in actions that rewrite timeline content after `const nextProject = pushUndo(state, '<operation name>')` and before returning:

```ts
clearKnowledgeAppliedPlanIfPresent(nextProject)
```

Apply it to `applySuggestions`, `applySmartEditPlan`, `applyMulticamSwitches`, `splitSelectedClip`, and `deleteSelectedClip`.

- [ ] **Step 7: Run focused store tests**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts tests/unit/knowledge-creator-editing.test.ts
```

Expected: PASS.

### Task 4: Minimal Knowledge Creator Review Panel

**Files:**
- Create: `src/renderer/src/components/KnowledgeCreatorPanel.tsx`
- Create: `tests/unit/knowledge-creator-panel.test.tsx`
- Modify: `tests/unit/smart-edit-panel.test.tsx`
- Modify: `src/renderer/src/components/SmartEditPanel.tsx`

- [ ] **Step 1: Write failing panel tests**

Create `tests/unit/knowledge-creator-panel.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { KnowledgeCreatorPanel } from '../../src/renderer/src/components/KnowledgeCreatorPanel'
import type { KnowledgeCreatorVersions } from '@shared/types'

function versions(): KnowledgeCreatorVersions {
  return {
    generationId: 'gen-1',
    sourceFingerprint: 'fingerprint-1',
    algorithmVersion: 1,
    factTrunk: [
      { id: 'fact-1', cueIds: ['cue-1'], sourceRanges: [{ startMs: 0, endMs: 3000 }], sourceText: '先说结论。', role: 'hook', verification: 'transcript-grounded-unverified' },
      { id: 'fact-2', cueIds: ['cue-2'], sourceRanges: [{ startMs: 3000, endMs: 8000 }], sourceText: '核心方法是先看交付。', role: 'claim', verification: 'transcript-grounded-unverified' },
      { id: 'fact-3', cueIds: ['cue-3'], sourceRanges: [{ startMs: 8000, endMs: 12_000 }], sourceText: '但不是所有人都适合。', role: 'risk', verification: 'transcript-grounded-unverified' }
    ],
    mainPlan: { id: 'main', kind: 'main', targetDurationMs: 180_000, factIds: ['fact-1', 'fact-2', 'fact-3'], estimatedDurationMs: 12_000, timelineItems: [] },
    shortPlan: { id: 'short', kind: 'short', targetDurationMs: 60_000, factIds: ['fact-1', 'fact-2'], estimatedDurationMs: 8_000, timelineItems: [] },
    evidence: [
      { factId: 'fact-1', decision: 'include', reason: '开头直接给结论', cueIds: ['cue-1'] },
      { factId: 'fact-3', decision: 'exclude', reason: '短版压缩时先隐藏限定条件，需要人工确认', cueIds: ['cue-3'] }
    ],
    warnings: [{ severity: 'warning', scope: 'short', message: '短版缺少风险限定', cueIds: ['cue-3'] }]
  }
}

describe('KnowledgeCreatorPanel', () => {
  it('shows short and main plans with evidence and warnings', () => {
    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="ready"
        statusReasons={[]}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '知识博主精剪' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '短版 8 秒' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '完整版 12 秒' })).toBeInTheDocument()
    expect(screen.getByText('先说结论。')).toBeInTheDocument()
    expect(screen.getByText('开头直接给结论')).toBeInTheDocument()
    expect(screen.getByText('短版缺少风险限定')).toBeInTheDocument()
  })

  it('dispatches preview, apply, and editor exit actions', () => {
    const onPreview = vi.fn()
    const onApply = vi.fn()
    const onExitToEditor = vi.fn()
    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="main"
        status="ready"
        statusReasons={[]}
        onPreview={onPreview}
        onApply={onApply}
        onSwitchVersion={vi.fn()}
        onExitToEditor={onExitToEditor}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览完整版' }))
    fireEvent.click(screen.getByRole('button', { name: '应用完整版到时间线' }))
    fireEvent.click(screen.getByRole('button', { name: '进入传统编辑器' }))

    expect(onPreview).toHaveBeenCalledWith('main')
    expect(onApply).toHaveBeenCalledWith('main')
    expect(onExitToEditor).toHaveBeenCalled()
  })

  it('blocks apply when plan status is not ready', () => {
    const onApply = vi.fn()
    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="stale"
        statusReasons={['素材或字幕来源已变化']}
        onPreview={vi.fn()}
        onApply={onApply}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    expect(screen.getByText('素材或字幕来源已变化')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '应用短版到时间线' })).toBeDisabled()
  })
})
```

- [ ] **Step 2: Run panel tests and verify RED**

Run:

```powershell
npm test -- tests/unit/knowledge-creator-panel.test.tsx
```

Expected: FAIL because `KnowledgeCreatorPanel` does not exist.

- [ ] **Step 3: Implement the review panel**

Create `src/renderer/src/components/KnowledgeCreatorPanel.tsx`:

```tsx
import type { KnowledgeCreatorVersionKind, KnowledgeCreatorVersions } from '@shared/types'

interface KnowledgeCreatorPanelProps {
  versions?: KnowledgeCreatorVersions
  activeVersion: KnowledgeCreatorVersionKind
  status: 'ready' | 'missing' | 'stale' | 'invalid'
  statusReasons: string[]
  onPreview: (kind: KnowledgeCreatorVersionKind) => void
  onApply: (kind: KnowledgeCreatorVersionKind) => void
  onSwitchVersion: (kind: KnowledgeCreatorVersionKind) => void
  onExitToEditor: () => void
}

export function KnowledgeCreatorPanel(props: KnowledgeCreatorPanelProps): JSX.Element {
  const activePlan = props.versions
    ? props.activeVersion === 'short' ? props.versions.shortPlan : props.versions.mainPlan
    : undefined
  const activeFactIds = new Set(activePlan?.factIds ?? [])
  const activeFacts = props.versions?.factTrunk.filter((fact) => activeFactIds.has(fact.id)) ?? []
  const deletedFacts = props.versions?.factTrunk.filter((fact) => !activeFactIds.has(fact.id)) ?? []
  const canUsePlan = props.status === 'ready' && Boolean(activePlan)

  return (
    <section className="custom-scrollbar flex max-h-96 min-h-0 flex-col overflow-auto border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <header className="border-b border-[var(--ui-border-subtle)] p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">知识博主精剪</h2>
          <button
            type="button"
            onClick={props.onExitToEditor}
            className="h-7 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[11px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]"
          >
            进入传统编辑器
          </button>
        </div>
        <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">先检查表达是否正确，再应用到时间线。</p>
        <div className="mt-3 grid grid-cols-2 gap-1">
          <VersionButton kind="short" label="短版" active={props.activeVersion === 'short'} durationMs={props.versions?.shortPlan.estimatedDurationMs ?? 0} onClick={props.onSwitchVersion} />
          <VersionButton kind="main" label="完整版" active={props.activeVersion === 'main'} durationMs={props.versions?.mainPlan.estimatedDurationMs ?? 0} onClick={props.onSwitchVersion} />
        </div>
      </header>

      {props.statusReasons.length > 0 ? (
        <section className="border-b border-[var(--ui-border-subtle)] p-3">
          {props.statusReasons.map((reason) => (
            <p key={reason} className="text-[12px] font-medium text-[var(--ui-danger,#ef4444)]">{reason}</p>
          ))}
        </section>
      ) : null}

      {!props.versions || !activePlan ? (
        <section className="p-3 text-center">
          <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">暂无知识博主精剪计划</p>
          <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">导入素材并生成字幕后，再生成短版和完整版。</p>
        </section>
      ) : (
        <>
          <PanelSection title="保留了什么">
            <FactList facts={activeFacts} evidence={props.versions.evidence} />
          </PanelSection>
          <PanelSection title="缩短了什么">
            <FactList facts={deletedFacts} evidence={props.versions.evidence} emptyText="当前版本没有额外删除的事实单元" />
          </PanelSection>
          <PanelSection title="建议你看一下">
            {props.versions.warnings.length === 0 ? (
              <p className="text-[12px] text-[var(--ui-text-muted)]">暂无风险提示</p>
            ) : (
              <div className="space-y-1">
                {props.versions.warnings.map((warning, index) => (
                  <div key={`${warning.scope}-${warning.message}-${index}`} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{warning.message}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--ui-text-muted)]">{warning.scope} · {warning.severity}</div>
                  </div>
                ))}
              </div>
            )}
          </PanelSection>
          <section className="flex gap-2 border-t border-[var(--ui-border-subtle)] p-3">
            <button
              type="button"
              onClick={() => props.onPreview(props.activeVersion)}
              disabled={!canUsePlan}
              className="h-8 flex-1 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] font-medium text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              预览{props.activeVersion === 'short' ? '短版' : '完整版'}
            </button>
            <button
              type="button"
              onClick={() => props.onApply(props.activeVersion)}
              disabled={!canUsePlan}
              className="h-8 flex-1 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[12px] font-medium text-[var(--ui-on-accent)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              应用{props.activeVersion === 'short' ? '短版' : '完整版'}到时间线
            </button>
          </section>
        </>
      )}
    </section>
  )
}

function VersionButton(props: {
  kind: KnowledgeCreatorVersionKind
  label: string
  active: boolean
  durationMs: number
  onClick: (kind: KnowledgeCreatorVersionKind) => void
}): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={() => props.onClick(props.kind)}
      className={[
        'h-8 rounded-[4px] border px-2 text-[12px] font-medium',
        props.active
          ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
          : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]'
      ].join(' ')}
    >
      {props.label} {formatCompactDuration(props.durationMs)}
    </button>
  )
}

function PanelSection(props: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section aria-label={props.title} className="border-t border-[var(--ui-border-subtle)] p-3">
      <h3 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">{props.title}</h3>
      {props.children}
    </section>
  )
}

function FactList(props: {
  facts: KnowledgeCreatorVersions['factTrunk']
  evidence: KnowledgeCreatorVersions['evidence']
  emptyText?: string
}): JSX.Element {
  if (props.facts.length === 0) {
    return <p className="text-[12px] text-[var(--ui-text-muted)]">{props.emptyText ?? '暂无内容'}</p>
  }

  return (
    <div className="space-y-1">
      {props.facts.map((fact) => {
        const evidence = props.evidence.filter((item) => item.factId === fact.id)
        return (
          <div key={fact.id} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
            <p className="text-[12px] leading-5 text-[var(--ui-text-primary)]">{fact.sourceText}</p>
            {evidence.map((item) => (
              <p key={`${item.decision}-${item.reason}`} className="mt-1 text-[11px] text-[var(--ui-text-muted)]">{item.reason}</p>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function formatCompactDuration(durationMs: number): string {
  const seconds = Math.max(0, Math.round(durationMs / 1000))
  if (seconds < 60) {
    return `${seconds} 秒`
  }
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return remainingSeconds === 0 ? `${minutes} 分钟` : `${minutes} 分 ${remainingSeconds} 秒`
}
```

- [ ] **Step 4: Add a Knowledge Creator entry to SmartEditPanel**

Modify `src/renderer/src/components/SmartEditPanel.tsx` props:

```ts
  onOpenKnowledgeCreator?: () => void
```

Add this button below the title row and above mode buttons:

```tsx
        <button
          type="button"
          onClick={props.onOpenKnowledgeCreator}
          className="mt-2 h-8 w-full rounded-[4px] bg-[var(--ui-accent)] px-2 text-[12px] font-medium text-[var(--ui-on-accent)] hover:brightness-110"
        >
          知识博主精剪
        </button>
```

Extend `tests/unit/smart-edit-panel.test.tsx` with:

```tsx
it('opens knowledge creator mode from the smart edit panel', () => {
  const onOpenKnowledgeCreator = vi.fn()
  render(<SmartEditPanel currentMode="course-slice" onOpenKnowledgeCreator={onOpenKnowledgeCreator} />)

  fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))

  expect(onOpenKnowledgeCreator).toHaveBeenCalledTimes(1)
})
```

- [ ] **Step 5: Run component tests**

Run:

```powershell
npm test -- tests/unit/knowledge-creator-panel.test.tsx tests/unit/smart-edit-panel.test.tsx
```

Expected: PASS.

### Task 5: App Wiring And Temporary Preview Program

**Files:**
- Modify: `src/renderer/src/App.tsx`
- Modify: `tests/unit/app-layout.test.tsx`
- Modify: `tests/unit/app-autosave.test.tsx`

- [ ] **Step 1: Write failing App wiring tests**

Extend `tests/unit/app-layout.test.tsx` with a test that follows existing mock setup patterns:

```tsx
it('opens knowledge creator mode and can return to the standard editor', async () => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))

  expect(screen.getByRole('heading', { name: '知识博主精剪' })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: '进入传统编辑器' }))

  expect(screen.queryByRole('heading', { name: '知识博主精剪' })).not.toBeInTheDocument()
  expect(screen.getByText('智能成片')).toBeInTheDocument()
})
```

Extend `tests/unit/app-autosave.test.tsx` with a test that uses the file's existing fake `window.api` save mock:

```tsx
it('does not autosave when switching knowledge preview tabs', async () => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '知识博主精剪' }))
  const shortTab = screen.queryByRole('button', { name: /短版/ })
  if (shortTab) {
    fireEvent.click(shortTab)
  }

  await vi.advanceTimersByTimeAsync(1500)

  expect(window.api.saveProject).not.toHaveBeenCalled()
})
```

- [ ] **Step 2: Run App tests and verify RED**

Run:

```powershell
npm test -- tests/unit/app-layout.test.tsx tests/unit/app-autosave.test.tsx
```

Expected: FAIL because App does not render `KnowledgeCreatorPanel`.

- [ ] **Step 3: Wire the panel into App**

In `src/renderer/src/App.tsx`, import:

```ts
import { KnowledgeCreatorPanel } from './components/KnowledgeCreatorPanel'
import { evaluateKnowledgeCreatorPlanStatus } from '@shared/knowledge-creator-editing'
import type { KnowledgeCreatorVersionKind } from '@shared/types'
```

Add local state near other UI state:

```ts
  const [workspaceMode, setWorkspaceMode] = useState<'standard' | 'knowledge'>('standard')
  const [activeKnowledgeVersion, setActiveKnowledgeVersion] = useState<KnowledgeCreatorVersionKind>('short')
```

Read store actions:

```ts
    knowledgeCreatorPreview,
    setKnowledgeCreatorPreview,
    clearKnowledgeCreatorPreview,
    applyKnowledgeCreatorPlan,
```

Compute status:

```ts
  const knowledgePlanStatus = evaluateKnowledgeCreatorPlanStatus(project)
```

Pass `onOpenKnowledgeCreator` to `SmartEditPanel`:

```tsx
onOpenKnowledgeCreator={() => {
  setWorkspaceMode('knowledge')
  setActiveInspectorTab('ai')
}}
```

In the AI inspector slot, render:

```tsx
{workspaceMode === 'knowledge' ? (
  <KnowledgeCreatorPanel
    versions={project.knowledgeCreatorVersions}
    activeVersion={activeKnowledgeVersion}
    status={knowledgePlanStatus.state}
    statusReasons={knowledgePlanStatus.reasons}
    onSwitchVersion={(kind) => {
      setActiveKnowledgeVersion(kind)
      setKnowledgeCreatorPreview(kind)
    }}
    onPreview={setKnowledgeCreatorPreview}
    onApply={applyKnowledgeCreatorPlan}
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
    onOpenKnowledgeCreator={() => {
      setWorkspaceMode('knowledge')
      setActiveInspectorTab('ai')
    }}
  />
)}
```

Keep the existing `SmartEditPanel` props exactly as they are, only adding `onOpenKnowledgeCreator`.

- [ ] **Step 4: Switch PreviewWorkspace and Timeline to temporary preview state**

Where App derives `playbackProgram`, `timelineDurationMs`, tracks, and subtitle tracks for `PreviewWorkspace` and `Timeline`, add render variables:

```ts
  const renderedPlaybackProgram = knowledgeCreatorPreview?.playbackProgram ?? playbackProgram
  const renderedTimelineDurationMs = knowledgeCreatorPreview?.durationMs ?? timelineDurationMs
  const renderedTracks = knowledgeCreatorPreview?.tracks ?? project.tracks
  const renderedSubtitleTracks = knowledgeCreatorPreview?.subtitleTracks ?? project.subtitles
```

Pass these variables to `PreviewWorkspace` and `Timeline` instead of the raw project-derived values.

- [ ] **Step 5: Run App tests**

Run:

```powershell
npm test -- tests/unit/app-layout.test.tsx tests/unit/app-autosave.test.tsx tests/unit/knowledge-creator-panel.test.tsx tests/unit/smart-edit-panel.test.tsx
```

Expected: PASS.

### Task 6: Focused Regression And Full Verification

**Files:**
- Modify only tests required by compile failures from Tasks 1-5.

- [ ] **Step 1: Run focused unit tests**

Run:

```powershell
npm test -- tests/unit/knowledge-creator-editing.test.ts tests/unit/project-file.test.ts tests/unit/editor-store.test.ts tests/unit/knowledge-creator-panel.test.tsx tests/unit/smart-edit-panel.test.tsx tests/unit/app-layout.test.tsx tests/unit/app-autosave.test.tsx
```

Expected: PASS.

- [ ] **Step 2: Run timeline and export-adjacent regression tests**

Run:

```powershell
npm test -- tests/unit/timeline-playback.test.ts tests/unit/timeline-composition.test.ts tests/unit/app-export.test.tsx tests/unit/output-settings.test.ts
```

Expected: PASS. These tests verify the new preview/apply path did not break existing playback/export assumptions.

- [ ] **Step 3: Run the full unit suite**

Run:

```powershell
npm test
```

Expected: PASS.

- [ ] **Step 4: Run TypeScript checks**

Run:

```powershell
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Run production build**

Run:

```powershell
npm run build
```

Expected: PASS.

## Follow-Up Plans

After this foundation is complete and verified, create separate plans for:

1. Knowledge Creator command edits: fixed command chips for “这句话别删”, “删掉这一段”, “字幕写错了”, “开头更快进入主题”, “少删一些解释”, “再紧凑一点”, “这里的画面不合适”.
2. Publish package export: with-subtitles MP4, clean MP4, remapped SRT, cover, title suggestions, materials list, deletion list, and export regression.
3. Content evaluation harness: fixed sample corpus, abnormal fixtures, professional review rubric, and release gates.
