import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '@shared/project/create-project'
import {
  filterTemplatePacks,
  getTemplatePackById,
  listTemplatePacks,
  validateTemplatePackFit
} from '@shared/template-pack'
import type { ProjectFile, TimelineClip } from '@shared/types'

describe('template pack primitives', () => {
  it('lists built-in templates in stable order', () => {
    expect(listTemplatePacks().map((template) => template.id)).toEqual([
      'douyin-talking-head-starter',
      'xiaohongshu-product-demo',
      'bilibili-knowledge-explainer',
      'multi-platform-vlog-recap'
    ])
  })

  it('filters templates by purpose and platform', () => {
    expect(filterTemplatePacks({ purpose: 'talking-head' }).map((template) => template.id)).toEqual([
      'douyin-talking-head-starter'
    ])
    expect(filterTemplatePacks({ platform: 'xiaohongshu' }).map((template) => template.id)).toEqual([
      'douyin-talking-head-starter',
      'xiaohongshu-product-demo'
    ])
    expect(filterTemplatePacks({ purpose: 'vlog', platform: 'douyin' }).map((template) => template.id)).toEqual([
      'multi-platform-vlog-recap'
    ])
  })

  it('returns a template by id', () => {
    expect(getTemplatePackById('bilibili-knowledge-explainer')).toMatchObject({
      id: 'bilibili-knowledge-explainer',
      purpose: 'knowledge-explainer',
      platforms: ['bilibili', 'youtube']
    })
    expect(getTemplatePackById('missing-template')).toBeUndefined()
  })

  it('accepts a suitable project and selected clips', () => {
    const project = projectWithVideoAndSubtitles()
    const clips = [
      clip('clip-1', 0, 40_000),
      clip('clip-2', 40_000, 80_000)
    ]

    expect(validateTemplatePackFit('multi-platform-vlog-recap', {
      project,
      clips,
      platform: 'douyin'
    })).toEqual({
      compatible: true,
      issues: []
    })
  })

  it('reports why a template does not fit the input', () => {
    const project = projectWithVideoAndSubtitles()
    project.outputSettings.platformPresetId = 'douyin'
    project.subtitles[0].cues = []

    expect(validateTemplatePackFit('bilibili-knowledge-explainer', {
      project,
      clips: [clip('clip-1', 0, 20_000)]
    })).toEqual({
      compatible: false,
      issues: [
        { code: 'unsupported-platform', message: '模板不支持当前平台' },
        { code: 'duration-too-short', message: '素材时长短于模板建议下限' },
        { code: 'missing-subtitles', message: '模板需要可用字幕' }
      ]
    })
  })
})

function projectWithVideoAndSubtitles(): ProjectFile {
  const project = createEmptyProject('Template pack fixture')
  project.media = [{
    id: 'media-1',
    path: 'C:/media/source.mp4',
    kind: 'video',
    durationMs: 120_000,
    width: 1920,
    height: 1080
  }]
  project.outputSettings.platformPresetId = 'bilibili'
  project.subtitles = [{
    id: 'subtitle-track-1',
    name: 'Transcript',
    style: {
      fontFamily: 'Inter',
      fontSize: 42,
      color: '#ffffff',
      position: 'bottom'
    },
    cues: [{
      id: 'cue-1',
      startMs: 0,
      endMs: 3000,
      text: 'Opening'
    }]
  }]

  return project
}

function clip(id: string, timelineStartMs: number, timelineEndMs: number): TimelineClip {
  return {
    id,
    mediaId: 'media-1',
    trackId: 'track-1',
    sourceStartMs: timelineStartMs,
    sourceEndMs: timelineEndMs,
    timelineStartMs,
    timelineEndMs
  }
}
