import { describe, expect, it } from 'vitest'
import {
  KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
  applyKnowledgeCreatorCommand,
  buildKnowledgeCreatorPreview,
  buildKnowledgeCreatorSourceFingerprint,
  clearKnowledgeCreatorAppliedPlan,
  getKnowledgeCreatorPlanStatus,
  validateKnowledgeCreatorVersions
} from '@shared/knowledge-creator-editing'
import { createEmptyProject } from '@shared/project/create-project'
import type {
  KnowledgeCreatorEvidence,
  KnowledgeCreatorFact,
  KnowledgeCreatorPlan,
  KnowledgeCreatorTimelineItem,
  KnowledgeCreatorVersionEntry,
  KnowledgeCreatorVersions,
  ProjectFile,
  SubtitleCue,
  SubtitleStyle
} from '@shared/types'

describe('knowledge creator editing primitives', () => {
  it('returns no warnings for a valid plan', () => {
    expect(validateKnowledgeCreatorVersions(validVersions())).toEqual([])
  })

  it('accepts the task-required model alias names', () => {
    const versions = validVersions()
    const fact: KnowledgeCreatorFact = versions.factTrunk[0]
    const evidence: KnowledgeCreatorEvidence = versions.evidence[0]
    const timelineItem: KnowledgeCreatorTimelineItem = versions.mainPlan.timelineItems[0]
    const plan: KnowledgeCreatorPlan = versions.mainPlan
    const entry: KnowledgeCreatorVersionEntry = { key: 'main', plan }

    expect(fact.id).toBe(evidence.factId)
    expect(plan.timelineItems[0]).toBe(timelineItem)
    expect(entry).toEqual({ key: 'main', plan })
  })

  it('returns the exact short-plan warning when the short plan references a missing fact', () => {
    const versions = validVersions()
    versions.shortPlan = {
      ...versions.shortPlan,
      factIds: ['fact-missing']
    }

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'short',
      message: '短版引用了不存在或不属于完整版的事实单元',
      cueIds: []
    })
  })

  it('reports duplicate fact ids even when duplicate facts have no cue ids', () => {
    const versions = validVersions()
    versions.factTrunk = [
      ...versions.factTrunk,
      {
        id: 'fact-1',
        cueIds: [],
        sourceRanges: [{ startMs: 10_000, endMs: 11_000 }],
        sourceText: 'Duplicate fact',
        role: 'claim',
        verification: 'transcript-grounded-unverified'
      }
    ]
    versions.factTrunk[0] = {
      ...versions.factTrunk[0],
      cueIds: []
    }

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'trunk',
      message: 'Duplicate fact ids',
      cueIds: []
    })
  })

  it('reports an unknown optional plan entry key as a non-blocking warning', () => {
    const versions = validVersions()
    versions.versionEntries = [{
      key: 'outline',
      plan: versions.mainPlan
    }]

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'warning',
      scope: 'trunk',
      message: '未知知识创作者版本计划',
      cueIds: []
    })
  })

  it('reports a canonical version entry key that does not match the plan kind', () => {
    const versions = validVersions()
    versions.versionEntries = [{
      key: 'short',
      plan: versions.mainPlan
    }]

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'short',
      message: '版本计划 key 与 kind 不一致',
      cueIds: []
    })
  })

  it('reports an empty fact trunk as a blocking warning', () => {
    const versions = validVersions()
    versions.factTrunk = []

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'trunk',
      message: '事实主干为空',
      cueIds: []
    })
  })

  it('reports illegal fact source and timeline item ranges as blocking warnings', () => {
    const versions = validVersions()
    versions.factTrunk[0].sourceRanges = [{ startMs: 4000, endMs: 1000 }]
    versions.mainPlan.timelineItems[0] = {
      ...versions.mainPlan.timelineItems[0],
      timelineEndMs: versions.mainPlan.timelineItems[0].timelineStartMs
    }

    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'trunk',
      message: 'Fact trunk contains illegal source range',
      cueIds: ['cue-1', 'cue-2']
    })
    expect(validateKnowledgeCreatorVersions(versions)).toContainEqual({
      severity: 'blocking',
      scope: 'main',
      message: 'Main plan contains illegal source or timeline range',
      cueIds: ['cue-1', 'cue-2']
    })
  })

  it('fingerprints source inputs while ignoring thumbnails and output aspect ratio', () => {
    const project = projectWithMediaAndSubtitles()
    const fingerprint = buildKnowledgeCreatorSourceFingerprint(project)

    const ignoredChanges = clone(project)
    ignoredChanges.outputSettings.aspectRatio = '1:1'
    ignoredChanges.media[0].workingFiles = {
      ...ignoredChanges.media[0].workingFiles,
      thumbnailPath: 'C:/thumbs/different.jpg'
    }

    const subtitleTextChange = clone(project)
    subtitleTextChange.subtitles[0].cues[0].text = 'Changed source text'

    const durationChange = clone(project)
    durationChange.media[0].durationMs = 13_000

    expect(buildKnowledgeCreatorSourceFingerprint(ignoredChanges)).toBe(fingerprint)
    expect(buildKnowledgeCreatorSourceFingerprint(subtitleTextChange)).not.toBe(fingerprint)
    expect(buildKnowledgeCreatorSourceFingerprint(durationChange)).not.toBe(fingerprint)
  })

  it('changes the source fingerprint when subtitle track or cue style changes', () => {
    const project = projectWithMediaAndSubtitles()
    const trackStyleChange = clone(project)
    trackStyleChange.subtitles[0].style = {
      ...trackStyleChange.subtitles[0].style,
      color: '#00ff00'
    }
    const cueStyleChange = clone(project)
    cueStyleChange.subtitles[0].cues[0].style = {
      color: '#ff00ff'
    }

    const fingerprint = buildKnowledgeCreatorSourceFingerprint(project)
    expect(buildKnowledgeCreatorSourceFingerprint(trackStyleChange)).not.toBe(fingerprint)
    expect(buildKnowledgeCreatorSourceFingerprint(cueStyleChange)).not.toBe(fingerprint)
  })

  it('changes the source fingerprint when subtitle cue order changes', () => {
    const project = projectWithMediaAndSubtitles()
    const reordered = clone(project)
    reordered.subtitles[0].cues = [
      reordered.subtitles[0].cues[1],
      reordered.subtitles[0].cues[0]
    ]

    expect(buildKnowledgeCreatorSourceFingerprint(reordered)).not.toBe(
      buildKnowledgeCreatorSourceFingerprint(project)
    )
  })

  it('changes the source fingerprint when subtitle words change', () => {
    const project = projectWithMediaAndSubtitles()
    const wordTextChange = clone(project)
    wordTextChange.subtitles[0].cues[0].words![0].text = 'Different'
    const wordTimingChange = clone(project)
    wordTimingChange.subtitles[0].cues[0].words![0].startMs = 1200

    const fingerprint = buildKnowledgeCreatorSourceFingerprint(project)
    expect(buildKnowledgeCreatorSourceFingerprint(wordTextChange)).not.toBe(fingerprint)
    expect(buildKnowledgeCreatorSourceFingerprint(wordTimingChange)).not.toBe(fingerprint)
  })

  it('reports missing status when knowledge creator versions are absent', () => {
    const project = projectWithMediaAndSubtitles()

    expect(getKnowledgeCreatorPlanStatus(project)).toEqual({
      state: 'missing',
      reasons: ['Missing knowledge creator versions']
    })
    expect(getKnowledgeCreatorPlanStatus(project, undefined)).toEqual({
      state: 'missing',
      reasons: ['Missing knowledge creator versions']
    })
  })

  it('reports ready status when algorithm and source fingerprints match without blocking warnings', () => {
    const project = projectWithMediaAndSubtitles()
    const versions = {
      ...validVersions(),
      sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project)
    }

    expect(getKnowledgeCreatorPlanStatus(project, versions)).toEqual({
      state: 'ready',
      reasons: []
    })
  })

  it('reports invalid status when validation has blocking warnings', () => {
    const project = projectWithMediaAndSubtitles()
    const versions = {
      ...validVersions(),
      sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project),
      shortPlan: {
        ...validVersions().shortPlan,
        factIds: ['fact-missing']
      }
    }

    expect(getKnowledgeCreatorPlanStatus(project, versions)).toEqual({
      state: 'invalid',
      reasons: ['短版引用了不存在或不属于完整版的事实单元']
    })
  })

  it('reports stale status when the source fingerprint changes', () => {
    const project = projectWithMediaAndSubtitles()
    const versions = {
      ...validVersions(),
      sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project)
    }
    const changedProject = clone(project)
    changedProject.subtitles[0].cues[0].text = 'Changed after generation'

    expect(getKnowledgeCreatorPlanStatus(changedProject, versions)).toEqual({
      state: 'stale',
      reasons: ['素材或字幕来源已变化']
    })
  })

  it('reports stale status when the algorithm version changes', () => {
    const project = projectWithMediaAndSubtitles()
    const versions = {
      ...validVersions(),
      sourceFingerprint: buildKnowledgeCreatorSourceFingerprint(project),
      algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION - 1
    }

    expect(getKnowledgeCreatorPlanStatus(project, versions)).toEqual({
      state: 'stale',
      reasons: ['算法版本已变化']
    })
  })

  it('builds a temporary preview render state without mutating the project', () => {
    const project = projectWithMediaAndSubtitles()
    const before = JSON.stringify(project)

    const result = buildKnowledgeCreatorPreview(project, validVersions().mainPlan)

    expect(JSON.stringify(project)).toBe(before)
    expect(result.durationMs).toBe(9000)
    expect(result.tracks).toHaveLength(1)
    expect(result.tracks[0].clips).toHaveLength(2)
    expect(result.playbackProgram[0]).toMatchObject({
      clipId: 'preview-item-1',
      mediaPath: 'C:/work/source-normalized.mp4',
      missingMedia: false
    })
    expect(result.subtitleTracks[0].cues.map((mappedCue) => mappedCue.id)).toEqual([
      'preview-item-1:cue-1',
      'preview-item-2:cue-2'
    ])
    expect(result.subtitleTracks[0].cues).toMatchObject([
      { id: 'preview-item-1:cue-1', startMs: 0, endMs: 3000 },
      { id: 'preview-item-2:cue-2', startMs: 4000, endMs: 8000 }
    ])
    expect(result.subtitleTracks[0].cues[1].words).toEqual([
      { id: 'preview-item-2:cue-2:word-3', text: 'lead', startMs: 4000, endMs: 4200 },
      { id: 'preview-item-2:cue-2:word-4', text: 'evidence', startMs: 4200, endMs: 6000 },
      { id: 'preview-item-2:cue-2:word-5', text: 'body', startMs: 6000, endMs: 8000 }
    ])
  })

  it('generates unique subtitle ids when preview items reuse the same source cue', () => {
    const project = projectWithMediaAndSubtitles()
    const plan = clone(validVersions().mainPlan)
    plan.timelineItems = [
      {
        ...plan.timelineItems[0],
        id: 'preview-item-a',
        sourceStartMs: 1000,
        sourceEndMs: 3000,
        timelineStartMs: 0,
        timelineEndMs: 2000
      },
      {
        ...plan.timelineItems[0],
        id: 'preview-item-b',
        sourceStartMs: 2000,
        sourceEndMs: 4000,
        timelineStartMs: 2000,
        timelineEndMs: 4000
      }
    ]

    const result = buildKnowledgeCreatorPreview(project, plan)
    const cueIds = result.subtitleTracks[0].cues.map((mappedCue) => mappedCue.id)
    const wordIds = result.subtitleTracks[0].cues.flatMap((mappedCue) => (
      mappedCue.words?.map((word) => word.id) ?? []
    ))

    expect(cueIds).toEqual(['preview-item-a:cue-1', 'preview-item-b:cue-1'])
    expect(new Set(cueIds).size).toBe(cueIds.length)
    expect(new Set(wordIds).size).toBe(wordIds.length)
  })

  it('marks missing media in preview output without mutating the project', () => {
    const project = projectWithMediaAndSubtitles()
    const plan = clone(validVersions().mainPlan)
    plan.timelineItems[1].mediaId = 'missing-media'
    const before = clone(project)

    const result = buildKnowledgeCreatorPreview(project, plan)

    expect(project).toEqual(before)
    expect(result.playbackProgram[1]).toMatchObject({
      clipId: 'preview-item-2',
      mediaId: 'missing-media',
      missingMedia: true
    })
    expect(result.playbackProgram[1]).not.toHaveProperty('mediaPath')
    expect(result.warnings).toContainEqual({
      severity: 'blocking',
      scope: plan.kind,
      message: '版本计划引用了缺失素材',
      cueIds: ['cue-2']
    })
  })

  it('clears the applied marker while preserving the fact trunk', () => {
    const versions = {
      ...validVersions(),
      appliedPlan: 'short' as const
    }

    const cleared = clearKnowledgeCreatorAppliedPlan(versions)

    expect(cleared).not.toBe(versions)
    expect(cleared.appliedPlan).toBeUndefined()
    expect(cleared.factTrunk).toEqual(versions.factTrunk)
  })

  it('keeps a removed short-plan fact by restoring the matching main-plan timeline item', () => {
    const versions = {
      ...validVersions(),
      appliedPlan: 'short' as const
    }

    const updated = applyKnowledgeCreatorCommand(versions, { kind: 'keep-fact', factId: 'fact-2' })

    expect(updated).not.toBe(versions)
    expect(updated.appliedPlan).toBeUndefined()
    expect(updated.shortPlan.factIds).toEqual(['fact-1', 'fact-2'])
    expect(updated.shortPlan.estimatedDurationMs).toBe(9000)
    expect(updated.shortPlan.timelineItems.map((item) => ({
      id: item.id,
      factId: item.factId,
      sourceStartMs: item.sourceStartMs,
      sourceEndMs: item.sourceEndMs,
      timelineStartMs: item.timelineStartMs,
      timelineEndMs: item.timelineEndMs
    }))).toEqual([
      {
        id: 'short-preview-item-1',
        factId: 'fact-1',
        sourceStartMs: 1000,
        sourceEndMs: 5000,
        timelineStartMs: 0,
        timelineEndMs: 4000
      },
      {
        id: 'short-preview-item-2',
        factId: 'fact-2',
        sourceStartMs: 5000,
        sourceEndMs: 10_000,
        timelineStartMs: 4000,
        timelineEndMs: 9000
      }
    ])
    expect(versions.shortPlan.factIds).toEqual(['fact-1'])
  })

  it('removes a short-plan fact and ripples later timeline items left', () => {
    const versions = validVersions()
    versions.shortPlan = {
      ...versions.shortPlan,
      factIds: ['fact-1', 'fact-2'],
      estimatedDurationMs: 9000,
      timelineItems: [
        ...versions.shortPlan.timelineItems,
        {
          ...versions.mainPlan.timelineItems[1],
          id: 'short-preview-item-2',
          timelineStartMs: 4000,
          timelineEndMs: 9000
        }
      ]
    }

    const updated = applyKnowledgeCreatorCommand(versions, { kind: 'remove-fact', factId: 'fact-1' })

    expect(updated.shortPlan.factIds).toEqual(['fact-2'])
    expect(updated.shortPlan.estimatedDurationMs).toBe(5000)
    expect(updated.shortPlan.timelineItems).toMatchObject([
      {
        id: 'short-preview-item-2',
        factId: 'fact-2',
        timelineStartMs: 0,
        timelineEndMs: 5000
      }
    ])
  })

  it('restores the most explanatory removed fact when asked to keep more explanation', () => {
    const updated = applyKnowledgeCreatorCommand(validVersions(), { kind: 'restore-explanation' })

    expect(updated.shortPlan.factIds).toEqual(['fact-1', 'fact-2'])
    expect(updated.shortPlan.estimatedDurationMs).toBe(9000)
    expect(updated.evidence).toContainEqual({
      factId: 'fact-2',
      decision: 'include',
      reason: '用户要求少删一些解释',
      cueIds: ['cue-2']
    })
  })

  it('removes the lowest-priority short-plan fact when asked to tighten the edit', () => {
    const versions = validVersions()
    versions.shortPlan = {
      ...versions.shortPlan,
      factIds: ['fact-1', 'fact-2'],
      estimatedDurationMs: 9000,
      timelineItems: [
        ...versions.shortPlan.timelineItems,
        {
          ...versions.mainPlan.timelineItems[1],
          id: 'short-preview-item-2',
          timelineStartMs: 4000,
          timelineEndMs: 9000
        }
      ]
    }

    const updated = applyKnowledgeCreatorCommand(versions, { kind: 'tighten-short' })

    expect(updated.shortPlan.factIds).toEqual(['fact-1'])
    expect(updated.shortPlan.estimatedDurationMs).toBe(4000)
    expect(updated.evidence).toContainEqual({
      factId: 'fact-2',
      decision: 'exclude',
      reason: '用户要求再紧凑一点',
      cueIds: ['cue-2']
    })
  })
})

function cue(id: string, startMs: number, endMs: number, text: string): SubtitleCue {
  return { id, startMs, endMs, text }
}

function validVersions(): KnowledgeCreatorVersions {
  return {
    generationId: 'generation-1',
    sourceFingerprint: 'source-fingerprint',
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
        sourceRanges: [{ startMs: 5000, endMs: 9000 }],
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
}

function projectWithMediaAndSubtitles(): ProjectFile {
  const project = createEmptyProject('Knowledge creator preview')
  const style: SubtitleStyle = {
    fontFamily: 'Inter',
    fontSize: 42,
    color: '#ffffff',
    position: 'bottom'
  }

  return {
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
      }
    ],
    subtitles: [
      {
        id: 'subtitle-track-1',
        name: 'Transcript',
        language: 'zh-CN',
        style,
        cues: [
          {
            ...cue('cue-1', 1000, 4000, 'Opening claim'),
            speakerId: 'speaker-1',
            speakerName: 'Speaker One',
            words: [
              { id: 'word-1', text: 'Opening', startMs: 1000, endMs: 2000 },
              { id: 'word-2', text: 'claim', startMs: 2000, endMs: 4000 }
            ]
          },
          {
            ...cue('cue-2', 4500, 9000, 'Evidence body'),
            speakerId: 'speaker-1',
            speakerName: 'Speaker One',
            words: [
              { id: 'word-3', text: 'lead', startMs: 4500, endMs: 5200 },
              { id: 'word-4', text: 'evidence', startMs: 5200, endMs: 7000 },
              { id: 'word-5', text: 'body', startMs: 7000, endMs: 9000 }
            ]
          }
        ]
      }
    ],
    speakers: [
      { id: 'speaker-1', name: 'Speaker One', cueCount: 2 }
    ]
  }
}

function clone<T>(value: T): T {
  return structuredClone(value)
}
