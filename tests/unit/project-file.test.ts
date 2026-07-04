import { describe, expect, it } from 'vitest'
import { KNOWLEDGE_CREATOR_ALGORITHM_VERSION } from '@shared/knowledge-creator-editing'
import { deserializeProject, readProjectFileVersion, serializeProject } from '@shared/project/project-file'
import { createEmptyProject } from '@shared/project/create-project'

describe('project file serialization', () => {
  it('round-trips a project as formatted JSON', () => {
    const project = createEmptyProject('Demo')
    const json = serializeProject(project)

    expect(json).toContain('"version": 2')
    expect(deserializeProject(json)).toEqual(project)
  })

  it('creates projects with empty analysis result state', () => {
    const project = createEmptyProject('Analysis Defaults')

    expect(project.audioAnalysis).toEqual({
      bpm: 0,
      beatMarkersMs: [],
      lowEnergyRanges: [],
      events: [],
      chorusOrClimaxRanges: [],
      waveformPeaks: [],
      duckingAutomation: {
        enabled: false,
        reductionDb: 0,
        fadeMs: 0,
        keyframes: []
      },
      enhancementSummary: []
    })
    expect(project.smartEdit).toEqual({
      mode: 'vlog',
      highlightScores: [],
      narrativeArc: [],
      titleSuggestions: [],
      roughCutPlans: []
    })
  })

  it('does not create knowledge creator versions by default', () => {
    const project = createEmptyProject('Knowledge Creator Defaults')

    expect(project.knowledgeCreatorVersions).toBeUndefined()
  })

  it('rejects unsupported project versions', () => {
    expect(() => deserializeProject('{"version":99}')).toThrow(/Unsupported project version/)
  })

  it('reads the original project version before migration', () => {
    expect(readProjectFileVersion(JSON.stringify({
      version: 1,
      name: 'Legacy V1',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z'
    }))).toBe(1)
  })

  it('migrates version 1 project files to the current project version', () => {
    const project = deserializeProject(JSON.stringify({
      version: 1,
      name: 'Legacy V1',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z',
      media: []
    }))

    expect(project.version).toBe(2)
    expect(project.runtimeSettings).toEqual({
      modelMode: 'local',
      gpuAcceleration: 'off',
      telemetryEnabled: false
    })
    expect(project.outputSettings).toMatchObject({
      platformPresetId: 'douyin',
      aspectRatios: ['9:16'],
      performanceMode: 'balanced',
      safeFrameEnabled: true
    })
    expect(project.exportHistory).toEqual([])
    expect(project.audioAnalysis).toEqual({
      bpm: 0,
      beatMarkersMs: [],
      lowEnergyRanges: [],
      events: [],
      chorusOrClimaxRanges: [],
      waveformPeaks: [],
      duckingAutomation: {
        enabled: false,
        reductionDb: 0,
        fadeMs: 0,
        keyframes: []
      },
      enhancementSummary: []
    })
    expect(project.smartEdit).toEqual({
      mode: 'vlog',
      highlightScores: [],
      narrativeArc: [],
      titleSuggestions: [],
      roughCutPlans: []
    })
  })

  it('preserves export history in version 2 project files', () => {
    const project = createEmptyProject('Export History')
    project.exportHistory = [
      {
        id: 'history-1',
        outputPath: 'C:/exports/final-9x16.mp4',
        aspectRatio: '9:16',
        platformPresetId: 'douyin',
        durationMs: 12_000,
        createdAt: '2026-06-15T00:00:00.000Z'
      },
      {
        id: 'history-2',
        outputPath: 'C:/exports/final-16x9.mp4',
        aspectRatio: '16:9',
        platformPresetId: 'bilibili',
        durationMs: 12_000,
        createdAt: '2026-06-15T00:01:00.000Z'
      }
    ]

    const parsed = deserializeProject(serializeProject(project))

    expect(parsed.exportHistory).toEqual(project.exportHistory)
  })

  it('loads version 2 project files without knowledge creator versions as undefined', () => {
    const project = deserializeProject(JSON.stringify({
      version: 2,
      name: 'Legacy Knowledge Creator',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z',
      media: []
    }))

    expect(project.knowledgeCreatorVersions).toBeUndefined()
  })

  it('round-trips knowledge creator versions in version 2 project files', () => {
    const project = createEmptyProject('Knowledge Creator Versions')
    project.knowledgeCreatorVersions = {
      generationId: 'gen-1',
      sourceFingerprint: 'fingerprint-1',
      algorithmVersion: KNOWLEDGE_CREATOR_ALGORITHM_VERSION,
      factTrunk: [{
        id: 'fact-1',
        cueIds: ['cue-1'],
        sourceRanges: [{ startMs: 0, endMs: 1000 }],
        sourceText: 'Fact text',
        role: 'context',
        verification: 'transcript-grounded-unverified'
      }],
      mainPlan: {
        id: 'main-plan',
        kind: 'main',
        targetDurationMs: 10000,
        factIds: ['fact-1'],
        estimatedDurationMs: 9000,
        timelineItems: [{
          id: 'main-item-1',
          factId: 'fact-1',
          mediaId: 'media-1',
          sourceStartMs: 0,
          sourceEndMs: 1000,
          timelineStartMs: 0,
          timelineEndMs: 1000,
          cueIds: ['cue-1']
        }]
      },
      shortPlan: {
        id: 'short-plan',
        kind: 'short',
        targetDurationMs: 5000,
        factIds: ['fact-1'],
        estimatedDurationMs: 4500,
        timelineItems: [{
          id: 'short-item-1',
          factId: 'fact-1',
          mediaId: 'media-1',
          sourceStartMs: 0,
          sourceEndMs: 1000,
          timelineStartMs: 0,
          timelineEndMs: 1000,
          cueIds: ['cue-1']
        }]
      },
      versionEntries: [{
        key: 'main',
        plan: {
          id: 'main-plan',
          kind: 'main',
          targetDurationMs: 10000,
          factIds: ['fact-1'],
          estimatedDurationMs: 9000,
          timelineItems: [{
            id: 'main-item-1',
            factId: 'fact-1',
            mediaId: 'media-1',
            sourceStartMs: 0,
            sourceEndMs: 1000,
            timelineStartMs: 0,
            timelineEndMs: 1000,
            cueIds: ['cue-1']
          }]
        }
      }],
      evidence: [{
        factId: 'fact-1',
        decision: 'include',
        reason: 'Relevant evidence',
        cueIds: ['cue-1']
      }],
      warnings: [{
        severity: 'info',
        scope: 'trunk',
        message: 'Note',
        cueIds: ['cue-1']
      }],
      appliedPlan: 'main'
    }

    const parsed = deserializeProject(serializeProject(project))

    expect(parsed.knowledgeCreatorVersions).toEqual(project.knowledgeCreatorVersions)
  })

  it('preserves multicam camera mappings in version 2 project files', () => {
    const project = createEmptyProject('Multicam')
    project.multicam.speakerCameraMediaIds = { 'speaker-1': 'cam-host' }
    project.multicam.wideCameraMediaId = 'cam-wide'

    expect(deserializeProject(serializeProject(project)).multicam).toEqual(project.multicam)
  })

  it('preserves analysis results in version 2 project files', () => {
    const project = deserializeProject(JSON.stringify({
      version: 2,
      name: 'Analysis Results',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z',
      media: [],
      audioAnalysis: {
        bpm: 128,
        beatMarkersMs: [0, 469],
        lowEnergyRanges: [{ startMs: 1000, endMs: 1800 }],
        events: [{ kind: 'applause', startMs: 2000, endMs: 2600, confidence: 0.91 }],
        chorusOrClimaxRanges: [{ kind: 'climax', startMs: 3000, endMs: 7000, score: 86 }],
        waveformPeaks: [{ timeMs: 0, min: -0.4, max: 0.7, rms: 0.3 }],
        duckingAutomation: {
          enabled: true,
          reductionDb: -8,
          fadeMs: 160,
          keyframes: [{ timeMs: 1000, gainDb: -8 }]
        },
        enhancementSummary: ['已做响度标准化']
      },
      smartEdit: {
        mode: 'product-demo',
        highlightScores: [{ segmentId: 'seg-1', score: 86, label: '高光', reasons: ['商品信息清晰'] }],
        narrativeArc: [{ role: 'hook', segmentId: 'seg-1' }],
        titleSuggestions: ['三秒看懂这个收纳包'],
        selectedCoverFrameMs: 2200,
        roughCutPlans: [{
          mode: 'product-demo',
          title: '商品讲解模式',
          segmentIds: ['seg-1'],
          score: 88,
          pacing: [{ segmentId: 'seg-1', targetDurationMs: 4500, speed: 1 }]
        }],
        qualityScore: {
          score: 89,
          grade: 'A',
          issues: []
        }
      }
    }))

    expect(project.audioAnalysis.bpm).toBe(128)
    expect(project.audioAnalysis.duckingAutomation.keyframes).toEqual([{ timeMs: 1000, gainDb: -8 }])
    expect(project.smartEdit.mode).toBe('product-demo')
    expect(project.smartEdit.selectedCoverFrameMs).toBe(2200)
    expect(project.smartEdit.qualityScore).toEqual({
      score: 89,
      grade: 'A',
      issues: []
    })
  })

  it('loads legacy media assets with ingest defaults', () => {
    const project = deserializeProject(JSON.stringify({
      version: 1,
      name: 'Legacy',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z',
      media: [
        {
          id: 'media-1',
          path: 'C:/clips/legacy.mp4',
          kind: 'video'
        }
      ]
    }))

    expect(project.media[0]).toMatchObject({
      id: 'media-1',
      path: 'C:/clips/legacy.mp4',
      originalPath: 'C:/clips/legacy.mp4',
      kind: 'video',
      ingestStatus: 'original',
      metadata: {},
      workingFiles: {}
    })
  })
})
