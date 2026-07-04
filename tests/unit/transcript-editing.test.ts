import { describe, expect, it } from 'vitest'
import { buildKeepRangesFromDeletedTranscriptRanges, buildPauseCompressionRanges, cleanFillerWords, detectSpeechMistakes, diarizeTranscriptSpeakers, removeRangesFromKeepRanges } from '@shared/transcript-editing'
import type { SubtitleCue } from '@shared/types'

describe('transcript editing primitives', () => {
  it('removes filler-only cues and cleans filler words inside kept cues', () => {
    const result = cleanFillerWords([
      cue('cue-1', 0, 500, '嗯'),
      cue('cue-2', 500, 2000, '然后 我们开始'),
      cue('cue-3', 2000, 2600, '啊'),
      cue('cue-4', 2600, 4000, '正式讲重点')
    ])

    expect(result.cues).toEqual([
      cue('cue-2', 500, 2000, '我们开始'),
      cue('cue-4', 2600, 4000, '正式讲重点')
    ])
    expect(result.cutRanges).toEqual([
      { startMs: 0, endMs: 500 },
      { startMs: 2000, endMs: 2600 }
    ])
  })

  it('removes filler words by word timestamp without cutting the whole cue', () => {
    const result = cleanFillerWords([{
      id: 'cue-1',
      startMs: 0,
      endMs: 3000,
      text: '嗯 正式 开始',
      words: [
        { id: 'word-1', text: '嗯', startMs: 0, endMs: 500 },
        { id: 'word-2', text: '正式', startMs: 500, endMs: 1800 },
        { id: 'word-3', text: '开始', startMs: 1800, endMs: 3000 }
      ]
    }])

    expect(result.cues).toEqual([{
      id: 'cue-1',
      startMs: 500,
      endMs: 3000,
      text: '正式 开始',
      words: [
        { id: 'word-2', text: '正式', startMs: 500, endMs: 1800 },
        { id: 'word-3', text: '开始', startMs: 1800, endMs: 3000 }
      ]
    }])
    expect(result.cutRanges).toEqual([{ startMs: 0, endMs: 500 }])
    expect(result.removedWordCount).toBe(1)
  })

  it('converts deleted transcript ranges into merged keep ranges', () => {
    expect(buildKeepRangesFromDeletedTranscriptRanges(5000, [
      { startMs: 1000, endMs: 1500 },
      { startMs: 1400, endMs: 2000 },
      { startMs: 3000, endMs: 3500 }
    ])).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 2000, endMs: 3000 },
      { startMs: 3500, endMs: 5000 }
    ])
  })

  it('removes transcript ranges from existing keep ranges without restoring earlier cuts', () => {
    expect(removeRangesFromKeepRanges([
      { startMs: 0, endMs: 1000 },
      { startMs: 2000, endMs: 5000 }
    ], [
      { startMs: 3000, endMs: 3500 }
    ])).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 2000, endMs: 3000 },
      { startMs: 3500, endMs: 5000 }
    ])
  })

  it('builds cut ranges that compress long pauses to a natural pause', () => {
    const result = buildPauseCompressionRanges([{
      id: 'cue-1',
      startMs: 0,
      endMs: 4000,
      text: '第一句 第二句',
      words: [
        { id: 'word-1', text: '第一句', startMs: 0, endMs: 1000 },
        { id: 'word-2', text: '第二句', startMs: 3000, endMs: 4000 }
      ]
    }], { minPauseMs: 800, targetPauseMs: 500 })

    expect(result).toEqual({
      cutRanges: [{ startMs: 1500, endMs: 3000 }],
      compressedCount: 1,
      totalRemovedMs: 1500
    })
  })

  it('detects repeated sentences, restarts, and short fragments as speech mistakes', () => {
    const issues = detectSpeechMistakes([
      cue('cue-1', 0, 1000, '大家好'),
      cue('cue-2', 1100, 2000, '大家好'),
      cue('cue-3', 2200, 3000, '我们今天讲'),
      cue('cue-4', 3100, 5000, '我们今天讲剪辑工具'),
      cue('cue-5', 5200, 5800, '但是')
    ])

    expect(issues).toEqual([
      {
        cueId: 'cue-2',
        kind: 'repeated-sentence',
        label: '重复句',
        startMs: 1100,
        endMs: 2000,
        reason: '与上一句内容重复',
        confidence: 0.95
      },
      {
        cueId: 'cue-3',
        kind: 'restart',
        label: '重说句',
        startMs: 2200,
        endMs: 3000,
        reason: '下一句像是对这一句的完整重说',
        confidence: 0.8
      },
      {
        cueId: 'cue-5',
        kind: 'fragment',
        label: '半句话',
        startMs: 5200,
        endMs: 5800,
        reason: '短句缺少完整语义，可能是半句话',
        confidence: 0.65
      }
    ])
  })

  it('assigns speaker ids from transcript speaker prefixes', () => {
    const result = diarizeTranscriptSpeakers([
      cue('cue-1', 0, 1000, '主持人：你好'),
      cue('cue-2', 1200, 2500, '嘉宾: 大家好'),
      cue('cue-3', 2600, 4000, '主持人：欢迎来到节目')
    ])

    expect(result.speakers).toEqual([
      { id: 'speaker-1', name: '主持人', cueCount: 2 },
      { id: 'speaker-2', name: '嘉宾', cueCount: 1 }
    ])
    expect(result.cues.map((cue) => ({
      id: cue.id,
      text: cue.text,
      speakerId: cue.speakerId,
      speakerName: cue.speakerName
    }))).toEqual([
      { id: 'cue-1', text: '你好', speakerId: 'speaker-1', speakerName: '主持人' },
      { id: 'cue-2', text: '大家好', speakerId: 'speaker-2', speakerName: '嘉宾' },
      { id: 'cue-3', text: '欢迎来到节目', speakerId: 'speaker-1', speakerName: '主持人' }
    ])
  })
})

function cue(id: string, startMs: number, endMs: number, text: string): SubtitleCue {
  return { id, startMs, endMs, text }
}
