import { describe, expect, it } from 'vitest'
import { parseSrt, serializeSrt } from '@shared/subtitles/srt'

describe('SRT parsing and serialization', () => {
  it('parses cue text and timing', () => {
    const cues = parseSrt([
      '1',
      '00:00:01,000 --> 00:00:02,500',
      'Hello',
      'world',
      '',
      '2',
      '00:00:03,000 --> 00:00:04,000',
      'Second cue'
    ].join('\n'))

    expect(cues).toEqual([
      { id: 'cue-1', startMs: 1000, endMs: 2500, text: 'Hello\nworld' },
      { id: 'cue-2', startMs: 3000, endMs: 4000, text: 'Second cue' }
    ])
  })

  it('serializes cues with stable numbering', () => {
    const srt = serializeSrt([
      { id: 'a', startMs: 1000, endMs: 2500, text: 'Hello' },
      { id: 'b', startMs: 3000, endMs: 4000, text: 'Second cue' }
    ])

    expect(srt).toBe([
      '1',
      '00:00:01,000 --> 00:00:02,500',
      'Hello',
      '',
      '2',
      '00:00:03,000 --> 00:00:04,000',
      'Second cue',
      ''
    ].join('\n'))
  })
})
