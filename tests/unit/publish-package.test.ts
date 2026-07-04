import { describe, expect, it } from 'vitest'
import { buildPublishPackageManifest } from '@shared/publish-package'
import { createEmptyProject } from '@shared/project/create-project'
import type { ProjectFile } from '@shared/types'

describe('publish package manifest', () => {
  it('includes mp4, srt, cover, title, quality, and evidence entries for a complete project', () => {
    const project = readyProject()

    const manifest = buildPublishPackageManifest(project, { packageName: 'launch-pack' })

    expect(manifest.packageName).toBe('launch-pack')
    expect(manifest.entries.map((entry) => entry.kind)).toEqual([
      'mp4',
      'srt',
      'cover',
      'title-candidates',
      'platform-copy-placeholder',
      'quality-report',
      'decision-evidence-summary'
    ])
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'mp4',
      sourcePath: 'C:/exports/final-9x16.mp4',
      aspectRatio: '9:16'
    }))
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'srt',
      cueCount: 2
    }))
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'cover',
      frameMs: 2400
    }))
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'title-candidates',
      titles: ['三秒看懂这个收纳包', '这个收纳包太适合露营了']
    }))
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'quality-report',
      score: 91,
      grade: 'A'
    }))
    expect(manifest.entries).toContainEqual(expect.objectContaining({
      kind: 'decision-evidence-summary',
      evidenceCount: 1,
      blockingWarningCount: 0
    }))
    expect(manifest.missing).toEqual([])
    expect(manifest.ready).toBe(true)
  })

  it('marks missing cover and title as blocking packaging gaps', () => {
    const project = readyProject()
    project.smartEdit.titleSuggestions = []
    delete project.smartEdit.selectedCoverFrameMs

    const manifest = buildPublishPackageManifest(project)

    expect(manifest.ready).toBe(false)
    expect(manifest.missing).toHaveLength(2)
    expect(manifest.missing).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: 'title-candidates',
        severity: 'blocking',
        message: '缺少标题候选'
      }),
      expect.objectContaining({
        kind: 'cover',
        severity: 'blocking',
        message: '缺少封面候选'
      })
    ]))
  })

  it('creates one mp4 entry for each exported aspect ratio', () => {
    const project = readyProject()
    project.exportHistory = [
      history('history-1', 'C:/exports/final-9x16.mp4', '9:16'),
      history('history-2', 'C:/exports/final-16x9.mp4', '16:9'),
      history('history-3', 'C:/exports/final-1x1.mp4', '1:1')
    ]

    const manifest = buildPublishPackageManifest(project)

    expect(manifest.entries.filter((entry) => entry.kind === 'mp4')).toEqual([
      expect.objectContaining({ kind: 'mp4', sourcePath: 'C:/exports/final-9x16.mp4', aspectRatio: '9:16' }),
      expect.objectContaining({ kind: 'mp4', sourcePath: 'C:/exports/final-16x9.mp4', aspectRatio: '16:9' }),
      expect.objectContaining({ kind: 'mp4', sourcePath: 'C:/exports/final-1x1.mp4', aspectRatio: '1:1' })
    ])
  })
})

function readyProject(): ProjectFile {
  const project = createEmptyProject('Publish Ready')

  project.exportHistory = [history('history-1', 'C:/exports/final-9x16.mp4', '9:16')]
  project.subtitles = [{
    id: 'subtitle-track',
    name: '中文字幕',
    language: 'zh-CN',
    cues: [
      { id: 'cue-1', startMs: 0, endMs: 1600, text: '先看这个收纳包。' },
      { id: 'cue-2', startMs: 1800, endMs: 3200, text: '露营和后备箱都能用。' }
    ],
    style: {
      fontFamily: 'Microsoft YaHei',
      fontSize: 42,
      color: '#ffffff',
      position: 'bottom'
    }
  }]
  project.smartEdit.titleSuggestions = ['三秒看懂这个收纳包', '这个收纳包太适合露营了']
  project.smartEdit.selectedCoverFrameMs = 2400
  project.smartEdit.qualityScore = {
    score: 91,
    grade: 'A',
    issues: []
  }
  project.knowledgeCreatorVersions = {
    generationId: 'gen-1',
    sourceFingerprint: 'source-1',
    algorithmVersion: 1,
    factTrunk: [],
    mainPlan: {
      id: 'main-plan',
      kind: 'main',
      targetDurationMs: 30_000,
      factIds: ['fact-1'],
      estimatedDurationMs: 28_000,
      timelineItems: []
    },
    shortPlan: {
      id: 'short-plan',
      kind: 'short',
      targetDurationMs: 15_000,
      factIds: ['fact-1'],
      estimatedDurationMs: 14_000,
      timelineItems: []
    },
    evidence: [{
      factId: 'fact-1',
      decision: 'include',
      reason: '字幕中明确提到使用场景',
      cueIds: ['cue-2']
    }],
    warnings: []
  }

  return project
}

function history(
  id: string,
  outputPath: string,
  aspectRatio: ProjectFile['outputSettings']['aspectRatio']
): ProjectFile['exportHistory'][number] {
  return {
    id,
    outputPath,
    aspectRatio,
    platformPresetId: 'douyin',
    durationMs: 12_000,
    createdAt: '2026-07-02T00:00:00.000Z'
  }
}
