import type { OutputSettings, PerformanceMode, PlatformPresetId, ProjectFile } from './types'
import type { TimelineTransition } from './timeline-composition'
import type { FinishedEditReview } from './finished-edit-review'

export interface OutputSize {
  width: number
  height: number
}

export interface ExportJob {
  aspectRatio: OutputSettings['aspectRatio']
  outputPath: string
  outputSize: OutputSize
}

export type ExportPreflightLevel = 'error' | 'warning'

export interface ExportPreflightItem {
  level: ExportPreflightLevel
  message: string
}

export interface ExportPreflight {
  canExport: boolean
  ready: boolean
  items: ExportPreflightItem[]
}

interface PlatformPreset {
  id: PlatformPresetId
  aspectRatio: OutputSettings['aspectRatio']
  aspectRatios: Array<OutputSettings['aspectRatio']>
  durationLabel: string
  subtitlesEnabled: boolean
  safeFrameEnabled: boolean
}

export const PLATFORM_PRESETS: Record<PlatformPresetId, PlatformPreset> = {
  douyin: {
    id: 'douyin',
    aspectRatio: '9:16',
    aspectRatios: ['9:16'],
    durationLabel: '15-60 秒',
    subtitlesEnabled: true,
    safeFrameEnabled: true
  },
  xiaohongshu: {
    id: 'xiaohongshu',
    aspectRatio: '9:16',
    aspectRatios: ['9:16', '1:1'],
    durationLabel: '15-90 秒',
    subtitlesEnabled: true,
    safeFrameEnabled: true
  },
  bilibili: {
    id: 'bilibili',
    aspectRatio: '16:9',
    aspectRatios: ['16:9'],
    durationLabel: '1-5 分钟',
    subtitlesEnabled: true,
    safeFrameEnabled: false
  },
  youtube: {
    id: 'youtube',
    aspectRatio: '16:9',
    aspectRatios: ['16:9'],
    durationLabel: '1-10 分钟',
    subtitlesEnabled: true,
    safeFrameEnabled: false
  }
}

export function resolveOutputSize(aspectRatio: OutputSettings['aspectRatio']): OutputSize {
  if (aspectRatio === '16:9') {
    return { width: 1920, height: 1080 }
  }

  if (aspectRatio === '1:1') {
    return { width: 1080, height: 1080 }
  }

  return { width: 1080, height: 1920 }
}

export function buildBatchTransitions(
  transitionKind: OutputSettings['transitionKind'] | undefined,
  segmentCount: number
): TimelineTransition[] | undefined {
  if (!transitionKind || transitionKind === 'cut' || segmentCount < 2) {
    return undefined
  }

  return Array.from({ length: segmentCount - 1 }, () => ({
    kind: transitionKind,
    durationMs: 500
  }))
}

export function applyPlatformPreset(settings: OutputSettings, presetId: PlatformPresetId): OutputSettings {
  const preset = PLATFORM_PRESETS[presetId]

  return {
    ...settings,
    platformPresetId: preset.id,
    aspectRatio: preset.aspectRatio,
    aspectRatios: [...preset.aspectRatios],
    durationLabel: preset.durationLabel,
    subtitlesEnabled: preset.subtitlesEnabled,
    safeFrameEnabled: preset.safeFrameEnabled
  }
}

export function toggleExportAspectRatio(
  settings: OutputSettings,
  aspectRatio: OutputSettings['aspectRatio']
): OutputSettings {
  const selected = settings.aspectRatios?.length ? [...settings.aspectRatios] : [settings.aspectRatio]
  const existingIndex = selected.indexOf(aspectRatio)

  if (existingIndex === -1) {
    return {
      ...settings,
      aspectRatios: [...selected, aspectRatio]
    }
  }

  if (selected.length === 1) {
    return {
      ...settings,
      aspectRatios: selected
    }
  }

  const next = selected.filter((item) => item !== aspectRatio)
  return {
    ...settings,
    aspectRatio: next[0],
    aspectRatios: next
  }
}

export function buildExportJobs(baseOutputPath: string, settings: OutputSettings): ExportJob[] {
  const aspectRatios = settings.aspectRatios?.length ? settings.aspectRatios : [settings.aspectRatio]

  return aspectRatios.map((aspectRatio) => ({
    aspectRatio,
    outputPath: aspectRatios.length === 1 ? baseOutputPath : withAspectSuffix(baseOutputPath, aspectRatio),
    outputSize: resolveOutputSize(aspectRatio)
  }))
}

export function buildExportPreflight(
  project: ProjectFile,
  activeMediaId?: string,
  finishedReview?: FinishedEditReview
): ExportPreflight {
  const items: ExportPreflightItem[] = []
  const videoMedia = activeMediaId
    ? project.media.find((media) => media.id === activeMediaId && media.kind === 'video')
    : project.media.find((media) => media.kind === 'video')

  if (!videoMedia) {
    items.push({ level: 'error', message: '请先导入视频' })
  } else if (!videoMedia.durationMs || videoMedia.durationMs <= 0) {
    items.push({ level: 'error', message: '当前视频缺少有效时长' })
  }

  if (project.outputSettings.subtitlesEnabled && !project.subtitles.some((track) => track.cues.length > 0)) {
    items.push({ level: 'warning', message: '已开启字幕烧录，但当前项目没有字幕' })
  }

  if (finishedReview) {
    for (const issue of finishedReview.issues) {
      items.push({
        level: issue.severity === 'blocking' ? 'error' : 'warning',
        message: issue.severity === 'blocking'
          ? `成片终审阻断：${issue.message}`
          : `成片终审提醒：${issue.message}`
      })
    }
  }

  return {
    canExport: !items.some((item) => item.level === 'error'),
    ready: !items.some((item) => item.level === 'error'),
    items
  }
}

export function getPerformanceEncodingPreset(mode: PerformanceMode | undefined): 'veryfast' | 'fast' | 'slow' {
  if (mode === 'speed') {
    return 'veryfast'
  }

  if (mode === 'quality') {
    return 'slow'
  }

  return 'fast'
}

function withAspectSuffix(outputPath: string, aspectRatio: OutputSettings['aspectRatio']): string {
  const suffix = aspectRatio.replace(':', 'x')
  const extensionIndex = outputPath.lastIndexOf('.')

  if (extensionIndex <= 0) {
    return `${outputPath}-${suffix}`
  }

  return `${outputPath.slice(0, extensionIndex)}-${suffix}${outputPath.slice(extensionIndex)}`
}
