import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '@shared/project/create-project'
import { getTemplateRecommendations, getTemplateSummary, productClipFromRecommendation } from '@shared/workbench'

describe('AI workbench helpers', () => {
  it('creates projects with the default talking-head template and output settings', () => {
    const project = createEmptyProject('Demo')

    expect(project.selectedTemplateId).toBe('talking-head')
    expect(project.outputSettings).toEqual({
      aspectRatio: '9:16',
      aspectRatios: ['9:16'],
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: true,
      platformPresetId: 'douyin',
      safeFrameEnabled: true,
      performanceMode: 'balanced'
    })
    expect(project.productClips).toEqual([])
  })

  it('returns template-specific mock recommendations clamped to media duration', () => {
    const talkingHead = getTemplateRecommendations('talking-head', 40_000)
    const ecommerce = getTemplateRecommendations('ecommerce-mix', 40_000)

    expect(talkingHead[0].title).not.toBe(ecommerce[0].title)
    expect(talkingHead).toHaveLength(3)
    expect(talkingHead.every((item) => item.endMs <= 40_000)).toBe(true)
  })

  it('creates a product clip from a recommendation', () => {
    const recommendation = getTemplateRecommendations('graphic-story', 120_000)[0]
    const clip = productClipFromRecommendation(recommendation, 0)

    expect(clip.name).toBe('clip_01')
    expect(clip.title).toBe(recommendation.title)
    expect(clip.status).toBe('pending')
    expect(clip.sourceRecommendationId).toBe(recommendation.id)
  })

  it('summarizes templates for the left panel', () => {
    expect(getTemplateSummary('talking-head')).toContain('知识口播')
  })
})
