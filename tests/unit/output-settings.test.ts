import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '@shared/project/create-project'
import {
  applyPlatformPreset,
  buildBatchTransitions,
  buildExportPreflight,
  buildExportJobs,
  getPerformanceEncodingPreset,
  resolveOutputSize,
  toggleExportAspectRatio
} from '@shared/output-settings'

describe('output settings', () => {
  it('maps aspect ratio presets to export dimensions', () => {
    expect(resolveOutputSize('9:16')).toEqual({ width: 1080, height: 1920 })
    expect(resolveOutputSize('16:9')).toEqual({ width: 1920, height: 1080 })
    expect(resolveOutputSize('1:1')).toEqual({ width: 1080, height: 1080 })
  })

  it('builds one transition per timeline boundary', () => {
    expect(buildBatchTransitions('fade', 3)).toEqual([
      { kind: 'fade', durationMs: 500 },
      { kind: 'fade', durationMs: 500 }
    ])
    expect(buildBatchTransitions('cut', 3)).toBeUndefined()
    expect(buildBatchTransitions('zoom', 1)).toBeUndefined()
  })

  it('applies platform presets to output settings', () => {
    const settings = applyPlatformPreset({
      aspectRatio: '16:9',
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: false,
      watermarkEnabled: true
    }, 'xiaohongshu')

    expect(settings).toMatchObject({
      platformPresetId: 'xiaohongshu',
      aspectRatio: '9:16',
      aspectRatios: ['9:16', '1:1'],
      durationLabel: '15-90 秒',
      subtitlesEnabled: true,
      safeFrameEnabled: true
    })
  })

  it('keeps at least one selected aspect ratio for multi-output exports', () => {
    const settings = {
      aspectRatio: '9:16' as const,
      aspectRatios: ['9:16'] as const,
      durationLabel: '30-60 秒',
      transitionKind: 'cut' as const,
      subtitlesEnabled: true,
      watermarkEnabled: true
    }

    expect(toggleExportAspectRatio(settings, '16:9').aspectRatios).toEqual(['9:16', '16:9'])
    expect(toggleExportAspectRatio(settings, '9:16').aspectRatios).toEqual(['9:16'])
  })

  it('builds one export job per selected aspect ratio', () => {
    const jobs = buildExportJobs('C:/exports/final.mp4', {
      aspectRatio: '9:16',
      aspectRatios: ['9:16', '16:9', '1:1'],
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: true
    })

    expect(jobs).toEqual([
      { aspectRatio: '9:16', outputPath: 'C:/exports/final-9x16.mp4', outputSize: { width: 1080, height: 1920 } },
      { aspectRatio: '16:9', outputPath: 'C:/exports/final-16x9.mp4', outputSize: { width: 1920, height: 1080 } },
      { aspectRatio: '1:1', outputPath: 'C:/exports/final-1x1.mp4', outputSize: { width: 1080, height: 1080 } }
    ])
  })

  it('returns the base export path when only one aspect ratio is selected', () => {
    const jobs = buildExportJobs('final.mp4', {
      aspectRatio: '16:9',
      aspectRatios: ['16:9'],
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: true
    })

    expect(jobs).toEqual([
      { aspectRatio: '16:9', outputPath: 'final.mp4', outputSize: { width: 1920, height: 1080 } }
    ])
  })

  it('checks export readiness before opening the save dialog', () => {
    const emptyProject = createEmptyProject('Empty')
    expect(buildExportPreflight(emptyProject).items).toContainEqual({
      level: 'error',
      message: '请先导入视频'
    })

    const project = createEmptyProject('Ready')
    project.media = [{ id: 'video-1', path: 'video.mp4', kind: 'video', durationMs: 10_000, width: 1920, height: 1080 }]
    project.tracks = [{
      id: 'track-1',
      kind: 'video',
      name: '视频轨',
      clips: [{
        id: 'clip-1',
        mediaId: 'video-1',
        trackId: 'track-1',
        sourceStartMs: 0,
        sourceEndMs: 10_000,
        timelineStartMs: 0,
        timelineEndMs: 10_000
      }]
    }]

    expect(buildExportPreflight(project, 'video-1').items).toContainEqual({
      level: 'warning',
      message: '已开启字幕烧录，但当前项目没有字幕'
    })
  })

  it('blocks export when the finished edit review has blocking issues', () => {
    const project = createEmptyProject('Blocked Review')
    project.media = [{ id: 'video-1', path: 'video.mp4', kind: 'video', durationMs: 10_000 }]

    const preflight = buildExportPreflight(project, 'video-1', {
      status: 'blocking',
      score: 50,
      issues: [
        { severity: 'blocking', category: 'packaging', message: '缺少标题建议' },
        { severity: 'warning', category: 'audio', message: '检测到疑似爆音峰值' }
      ]
    })

    expect(preflight.canExport).toBe(false)
    expect(preflight.items).toContainEqual({
      level: 'error',
      message: '成片终审阻断：缺少标题建议'
    })
    expect(preflight.items).toContainEqual({
      level: 'warning',
      message: '成片终审提醒：检测到疑似爆音峰值'
    })
  })

  it('maps performance modes to real x264 presets', () => {
    expect(getPerformanceEncodingPreset('speed')).toBe('veryfast')
    expect(getPerformanceEncodingPreset('balanced')).toBe('fast')
    expect(getPerformanceEncodingPreset('quality')).toBe('slow')
  })
})
