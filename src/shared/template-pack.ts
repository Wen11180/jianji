import type { OutputSettings, PlatformPresetId, ProjectFile, TimelineClip } from './types'

export type TemplatePackPurpose = 'talking-head' | 'product-demo' | 'knowledge-explainer' | 'vlog'
export type TemplatePackPlatform = PlatformPresetId
export type TemplatePackAspectRatio = OutputSettings['aspectRatio']

export interface TemplatePack {
  id: string
  name: string
  purpose: TemplatePackPurpose
  platforms: TemplatePackPlatform[]
  aspectRatios: TemplatePackAspectRatio[]
  minDurationMs: number
  maxDurationMs: number
  minVideoClips: number
  requiresSubtitles: boolean
}

export interface TemplatePackFilters {
  purpose?: TemplatePackPurpose
  platform?: TemplatePackPlatform
}

export interface TemplatePackFitInput {
  project?: ProjectFile
  clips?: TimelineClip[]
  platform?: TemplatePackPlatform
  durationMs?: number
  hasSubtitles?: boolean
}

export type TemplatePackFitIssueCode =
  | 'unknown-template'
  | 'unsupported-platform'
  | 'duration-too-short'
  | 'duration-too-long'
  | 'missing-video'
  | 'missing-subtitles'

export interface TemplatePackFitIssue {
  code: TemplatePackFitIssueCode
  message: string
}

export interface TemplatePackFitResult {
  compatible: boolean
  issues: TemplatePackFitIssue[]
}

export const BUILT_IN_TEMPLATE_PACKS: readonly TemplatePack[] = [
  {
    id: 'douyin-talking-head-starter',
    name: 'Douyin Talking Head Starter',
    purpose: 'talking-head',
    platforms: ['douyin', 'xiaohongshu'],
    aspectRatios: ['9:16'],
    minDurationMs: 15_000,
    maxDurationMs: 90_000,
    minVideoClips: 1,
    requiresSubtitles: true
  },
  {
    id: 'xiaohongshu-product-demo',
    name: 'Xiaohongshu Product Demo',
    purpose: 'product-demo',
    platforms: ['xiaohongshu', 'douyin'],
    aspectRatios: ['9:16', '1:1'],
    minDurationMs: 10_000,
    maxDurationMs: 60_000,
    minVideoClips: 1,
    requiresSubtitles: false
  },
  {
    id: 'bilibili-knowledge-explainer',
    name: 'Bilibili Knowledge Explainer',
    purpose: 'knowledge-explainer',
    platforms: ['bilibili', 'youtube'],
    aspectRatios: ['16:9'],
    minDurationMs: 60_000,
    maxDurationMs: 600_000,
    minVideoClips: 1,
    requiresSubtitles: true
  },
  {
    id: 'multi-platform-vlog-recap',
    name: 'Multi-platform Vlog Recap',
    purpose: 'vlog',
    platforms: ['douyin', 'bilibili', 'youtube'],
    aspectRatios: ['9:16', '16:9'],
    minDurationMs: 30_000,
    maxDurationMs: 300_000,
    minVideoClips: 2,
    requiresSubtitles: false
  }
]

export function listTemplatePacks(): TemplatePack[] {
  return BUILT_IN_TEMPLATE_PACKS.map(cloneTemplatePack)
}

export function filterTemplatePacks(filters: TemplatePackFilters = {}): TemplatePack[] {
  return BUILT_IN_TEMPLATE_PACKS
    .filter((template) => !filters.purpose || template.purpose === filters.purpose)
    .filter((template) => !filters.platform || template.platforms.includes(filters.platform))
    .map(cloneTemplatePack)
}

export function getTemplatePackById(id: string): TemplatePack | undefined {
  const template = BUILT_IN_TEMPLATE_PACKS.find((item) => item.id === id)
  return template ? cloneTemplatePack(template) : undefined
}

export function validateTemplatePackFit(templateId: string, input: TemplatePackFitInput): TemplatePackFitResult {
  const template = BUILT_IN_TEMPLATE_PACKS.find((item) => item.id === templateId)
  if (!template) {
    return {
      compatible: false,
      issues: [{ code: 'unknown-template', message: '模板不存在' }]
    }
  }

  const issues: TemplatePackFitIssue[] = []
  const platform = input.platform ?? input.project?.outputSettings.platformPresetId
  const durationMs = resolveInputDurationMs(input)

  if (platform && !template.platforms.includes(platform)) {
    issues.push({ code: 'unsupported-platform', message: '模板不支持当前平台' })
  }

  if (durationMs !== undefined && durationMs < template.minDurationMs) {
    issues.push({ code: 'duration-too-short', message: '素材时长短于模板建议下限' })
  }

  if (durationMs !== undefined && durationMs > template.maxDurationMs) {
    issues.push({ code: 'duration-too-long', message: '素材时长超出模板建议上限' })
  }

  if (countVideoClips(input) < template.minVideoClips) {
    issues.push({ code: 'missing-video', message: '模板需要更多视频片段' })
  }

  if (template.requiresSubtitles && !resolveHasSubtitles(input)) {
    issues.push({ code: 'missing-subtitles', message: '模板需要可用字幕' })
  }

  return {
    compatible: issues.length === 0,
    issues
  }
}

function cloneTemplatePack(template: TemplatePack): TemplatePack {
  return {
    ...template,
    platforms: [...template.platforms],
    aspectRatios: [...template.aspectRatios]
  }
}

function resolveInputDurationMs(input: TemplatePackFitInput): number | undefined {
  if (Number.isFinite(input.durationMs)) {
    return Math.max(0, Math.round(input.durationMs!))
  }

  const clips = input.clips ?? input.project?.tracks.flatMap((track) => track.clips) ?? []
  if (clips.length > 0) {
    const startMs = Math.min(...clips.map((clip) => clip.timelineStartMs))
    const endMs = Math.max(...clips.map((clip) => clip.timelineEndMs))
    return Math.max(0, Math.round(endMs - startMs))
  }

  const mediaDurations = input.project?.media
    .filter((media) => media.kind === 'video' && Number.isFinite(media.durationMs))
    .map((media) => media.durationMs!) ?? []

  if (mediaDurations.length === 0) {
    return undefined
  }

  return Math.max(...mediaDurations)
}

function countVideoClips(input: TemplatePackFitInput): number {
  const mediaById = new Map(input.project?.media.map((media) => [media.id, media]) ?? [])

  if (input.clips) {
    return input.clips.filter((clip) => mediaById.get(clip.mediaId)?.kind !== 'audio').length
  }

  const timelineVideoClips = input.project?.tracks
    .filter((track) => track.kind === 'video')
    .flatMap((track) => track.clips) ?? []

  if (timelineVideoClips.length > 0) {
    return timelineVideoClips.length
  }

  return input.project?.media.filter((media) => media.kind === 'video').length ?? 0
}

function resolveHasSubtitles(input: TemplatePackFitInput): boolean {
  if (input.hasSubtitles !== undefined) {
    return input.hasSubtitles
  }

  return input.project?.subtitles.some((track) => track.cues.length > 0) ?? false
}
