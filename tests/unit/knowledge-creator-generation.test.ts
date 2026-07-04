import { describe, expect, it } from 'vitest'
import { buildKnowledgeCreatorSnapshot, generateKnowledgeCreatorVersions } from '@shared/knowledge-creator-generation'
import { validateKnowledgeCreatorVersions } from '@shared/knowledge-creator-editing'
import { createEmptyProject } from '@shared/project/create-project'
import type { ProjectFile, SubtitleCue, SubtitleStyle } from '@shared/types'

describe('knowledge creator automatic generation', () => {
  it('builds a generation snapshot from the first video and subtitle track', () => {
    const snapshot = buildKnowledgeCreatorSnapshot(projectWithMediaAndSubtitles())

    expect(snapshot).toMatchObject({
      primaryMediaId: 'media-1',
      cues: [
        { id: 'cue-1', startMs: 0, endMs: 3000, text: '先说结论，这个方法适合新手。' },
        { id: 'cue-2', startMs: 3500, endMs: 7000, text: '第一步先整理素材。' },
        { id: 'cue-3', startMs: 7300, endMs: 11_000, text: '最后导出前一定要检查字幕和声音。' }
      ]
    })
  })

  it('generates valid short and main plans from subtitles without mutating the project', () => {
    const project = projectWithMediaAndSubtitles()
    const before = JSON.stringify(project)

    const versions = generateKnowledgeCreatorVersions(buildKnowledgeCreatorSnapshot(project))

    expect(JSON.stringify(project)).toBe(before)
    expect(validateKnowledgeCreatorVersions(versions)).toEqual([])
    expect(versions.factTrunk.map((fact) => fact.sourceText)).toEqual([
      '先说结论，这个方法适合新手。',
      '第一步先整理素材。',
      '最后导出前一定要检查字幕和声音。'
    ])
    expect(versions.mainPlan.factIds).toEqual(['fact-cue-1', 'fact-cue-2', 'fact-cue-3'])
    expect(versions.shortPlan.factIds).toEqual(['fact-cue-1', 'fact-cue-2'])
    expect(versions.evidence).toContainEqual({
      factId: 'fact-cue-3',
      decision: 'exclude',
      reason: '短版优先保留开头结论和核心步骤，较靠后的补充说明先隐藏',
      cueIds: ['cue-3']
    })
  })

  it('prioritizes conclusion and evidence over a generic opener in the short plan', () => {
    const project = projectWithMediaAndSubtitles([
      cue('cue-1', 0, 2000, '大家好，欢迎来到这一期。'),
      cue('cue-2', 2200, 5000, '先简单介绍一下背景。'),
      cue('cue-3', 5200, 8200, '所以结论是，新手应该先整理素材。'),
      cue('cue-4', 8500, 12_000, '例如先把口播和 B-roll 分开。')
    ])

    const versions = generateKnowledgeCreatorVersions(buildKnowledgeCreatorSnapshot(project))

    expect(versions.shortPlan.factIds).toEqual(['fact-cue-3', 'fact-cue-4'])
    expect(versions.evidence).toContainEqual({
      factId: 'fact-cue-1',
      decision: 'exclude',
      reason: '短版优先保留结论、证据和案例，泛化开场先隐藏',
      cueIds: ['cue-1']
    })
  })

  it('downgrades low-energy cues and warns before excluding them from the short plan', () => {
    const project = projectWithMediaAndSubtitles([
      cue('cue-1', 0, 3000, '先说结论，这个方法适合新手。'),
      cue('cue-2', 3500, 7000, '因为这里有关键数据证明有效。'),
      cue('cue-3', 7300, 11_000, '最后总结，导出前检查字幕和声音。')
    ])
    project.audioAnalysis.lowEnergyRanges = [{ startMs: 3000, endMs: 7600 }]

    const snapshot = buildKnowledgeCreatorSnapshot(project)
    const versions = generateKnowledgeCreatorVersions(snapshot)

    expect(snapshot.cues.find((item) => item.id === 'cue-2')).toMatchObject({
      qualitySignals: ['low-energy']
    })
    expect(versions.shortPlan.factIds).toEqual(['fact-cue-1', 'fact-cue-3'])
    expect(versions.warnings).toContainEqual({
      severity: 'warning',
      scope: 'short',
      message: '短版已避开低能量片段',
      cueIds: ['cue-2']
    })
  })
})

function cue(id: string, startMs: number, endMs: number, text: string): SubtitleCue {
  return { id, startMs, endMs, text }
}

function projectWithMediaAndSubtitles(cues = [
  cue('cue-1', 0, 3000, '先说结论，这个方法适合新手。'),
  cue('cue-2', 3500, 7000, '第一步先整理素材。'),
  cue('cue-3', 7300, 11_000, '最后导出前一定要检查字幕和声音。')
]): ProjectFile {
  const project = createEmptyProject('Knowledge Creator Generation Test')
  const style: SubtitleStyle = {
    fontFamily: 'Microsoft YaHei',
    fontSize: 32,
    color: '#ffffff',
    position: 'bottom'
  }

  return {
    ...project,
    media: [
      {
        id: 'media-1',
        path: 'C:/media/source.mp4',
        kind: 'video',
        durationMs: 12_000
      }
    ],
    subtitles: [
      {
        id: 'subtitle-track-1',
        name: 'Transcript',
        style,
        cues
      }
    ]
  }
}
