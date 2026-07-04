import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createDefaultAudioAnalysisResult } from '@shared/project/create-project'
import { AudioAnalysisPanel } from '@renderer/components/AudioAnalysisPanel'
import type { ProjectAudioAnalysis } from '@shared/types'

describe('AudioAnalysisPanel P1 display', () => {
  it('shows an empty state before audio analysis exists', () => {
    render(<AudioAnalysisPanel analysis={createDefaultAudioAnalysisResult()} />)

    expect(screen.getByRole('heading', { name: '音频分析' })).toBeVisible()
    expect(screen.getByText('等待分析')).toBeVisible()
    expect(screen.getByText('暂无音频分析结果')).toBeVisible()
    expect(screen.getByText('完成分析后显示响度、降噪、事件、节拍和波形。')).toBeVisible()
  })

  it('renders enhancement, events, cold ranges, beats, climax, ducking, and waveform results', () => {
    render(<AudioAnalysisPanel analysis={analysis} />)

    expect(screen.getByText('128 BPM')).toBeVisible()
    expect(screen.getByText('已做响度标准化')).toBeVisible()
    expect(screen.getByText('已降低风噪')).toBeVisible()
    expect(screen.getByText('已增强人声')).toBeVisible()
    expect(screen.getByText('2 个')).toBeVisible()
    expect(screen.getAllByText('1 段')[0]).toBeVisible()

    const events = screen.getByRole('region', { name: '音频事件识别' })
    expect(within(events).getByText('笑声')).toBeVisible()
    expect(within(events).getByText('掌声')).toBeVisible()
    expect(within(events).getByText('欢呼')).toBeVisible()
    expect(within(events).getByText('爆炸')).toBeVisible()
    expect(within(events).getByText('枪声')).toBeVisible()

    const coldRanges = screen.getByRole('region', { name: '静音低能量检测' })
    expect(within(coldRanges).getByText('00:03 - 00:04')).toBeVisible()

    const chorus = screen.getByRole('region', { name: '副歌高潮检测' })
    expect(within(chorus).getByText('高潮')).toBeVisible()
    expect(within(chorus).getByText('00:06 - 00:10')).toBeVisible()

    const ducking = screen.getByRole('region', { name: '自动音频闪避 UI' })
    expect(within(ducking).getByText('已开启')).toBeVisible()
    expect(within(ducking).getByText('-12 dB · 200 ms · 2 点')).toBeVisible()

    expect(screen.getByRole('region', { name: '音频波形显示' })).toBeVisible()
    expect(screen.getByTestId('audio-waveform').children).toHaveLength(3)
  })
})

const analysis: ProjectAudioAnalysis = {
  bpm: 128,
  beatMarkersMs: [0, 469],
  lowEnergyRanges: [{ startMs: 3000, endMs: 4300 }],
  events: [
    { kind: 'laughter', startMs: 1000, endMs: 1400, confidence: 0.82 },
    { kind: 'applause', startMs: 2000, endMs: 2600, confidence: 0.91 },
    { kind: 'cheer', startMs: 3000, endMs: 3600, confidence: 0.88 },
    { kind: 'explosion', startMs: 4000, endMs: 4500, confidence: 0.96 },
    { kind: 'gunshot', startMs: 5000, endMs: 5120, confidence: 0.93 }
  ],
  chorusOrClimaxRanges: [{ kind: 'climax', startMs: 6000, endMs: 10_000, score: 87 }],
  waveformPeaks: [
    { timeMs: 0, min: -0.4, max: 0.5, rms: 0.3 },
    { timeMs: 200, min: -0.8, max: 0.9, rms: 0.72 },
    { timeMs: 400, min: -0.2, max: 0.3, rms: 0.18 }
  ],
  duckingAutomation: {
    enabled: true,
    reductionDb: -12,
    fadeMs: 200,
    keyframes: [
      { timeMs: 800, gainDb: 0 },
      { timeMs: 1000, gainDb: -12 }
    ]
  },
  enhancementSummary: ['已做响度标准化', '已降低风噪', '已增强人声']
}
