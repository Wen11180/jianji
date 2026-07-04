import { describe, it, expect } from 'vitest'
import { parseSrt, exportSrt, srtTimeToMs, msToSrtTime, formatTime } from '../../src/core/subtitle/srtParser'

describe('srtParser', () => {
  describe('parseSrt', () => {
    it('should parse valid SRT content', () => {
      const srt = `1
00:00:01,000 --> 00:00:05,000
这是第一句字幕

2
00:00:06,000 --> 00:00:10,000
这是第二句字幕`

      const segments = parseSrt(srt)
      expect(segments).toHaveLength(2)
      expect(segments[0].text).toBe('这是第一句字幕')
      expect(segments[0].startMs).toBe(1000)
      expect(segments[0].endMs).toBe(5000)
      expect(segments[1].text).toBe('这是第二句字幕')
    })

    it('should return empty array for invalid input', () => {
      expect(parseSrt('')).toHaveLength(0)
      expect(parseSrt('invalid')).toHaveLength(0)
    })

    it('should handle multiline subtitles', () => {
      const srt = `1
00:00:01,000 --> 00:00:05,000
第一行
第二行`

      const segments = parseSrt(srt)
      expect(segments).toHaveLength(1)
      expect(segments[0].text).toBe('第一行\n第二行')
    })
  })

  describe('srtTimeToMs', () => {
    it('should convert SRT time to milliseconds', () => {
      expect(srtTimeToMs('00:00:01,000')).toBe(1000)
      expect(srtTimeToMs('00:01:00,000')).toBe(60000)
      expect(srtTimeToMs('01:00:00,000')).toBe(3600000)
      expect(srtTimeToMs('00:00:01,500')).toBe(1500)
    })
  })

  describe('msToSrtTime', () => {
    it('should convert milliseconds to SRT time', () => {
      expect(msToSrtTime(1000)).toBe('00:00:01,000')
      expect(msToSrtTime(60000)).toBe('00:01:00,000')
      expect(msToSrtTime(3600000)).toBe('01:00:00,000')
      expect(msToSrtTime(1500)).toBe('00:00:01,500')
    })
  })

  describe('formatTime', () => {
    it('should format time as mm:ss', () => {
      expect(formatTime(0)).toBe('00:00')
      expect(formatTime(1000)).toBe('00:01')
      expect(formatTime(60000)).toBe('01:00')
      expect(formatTime(90000)).toBe('01:30')
    })
  })

  describe('exportSrt', () => {
    it('should export segments to SRT format', () => {
      const segments = [
        { id: '1', index: 1, startTime: '00:00:01,000', endTime: '00:00:05,000', startMs: 1000, endMs: 5000, text: '第一句' },
        { id: '2', index: 2, startTime: '00:00:06,000', endTime: '00:00:10,000', startMs: 6000, endMs: 10000, text: '第二句' }
      ]

      const srt = exportSrt(segments)
      expect(srt).toContain('1\n00:00:01,000 --> 00:00:05,000\n第一句')
      expect(srt).toContain('2\n00:00:06,000 --> 00:00:10,000\n第二句')
    })
  })
})
