import { describe, expect, it } from 'vitest'
import { formatSrtTime, parseSrtTime } from '@shared/subtitles/srt'

describe('SRT time conversion', () => {
  it('formats milliseconds as SRT timestamps', () => {
    expect(formatSrtTime(0)).toBe('00:00:00,000')
    expect(formatSrtTime(3_723_456)).toBe('01:02:03,456')
  })

  it('parses SRT timestamps to milliseconds', () => {
    expect(parseSrtTime('00:00:00,000')).toBe(0)
    expect(parseSrtTime('01:02:03,456')).toBe(3_723_456)
  })

  it('rejects invalid timestamps', () => {
    expect(() => parseSrtTime('1:02:03.456')).toThrow(/Invalid SRT timestamp/)
  })
})
