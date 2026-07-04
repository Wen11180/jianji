import { describe, it, expect } from 'vitest'
import { checkSubtitleQuality, getQualityLevel } from '../../src/core/subtitle/subtitleQuality'
import type { SubtitleSegment } from '../../src/core/subtitle/srtParser'

function createSegment(startMs: number, endMs: number, text: string): SubtitleSegment {
  return {
    id: `seg-${startMs}`,
    index: 1,
    startTime: '00:00:00,000',
    endTime: '00:00:00,000',
    startMs,
    endMs,
    text
  }
}

describe('subtitleQuality', () => {
  describe('checkSubtitleQuality', () => {
    it('should return good quality for normal subtitles', () => {
      const segments = [
        createSegment(0, 5000, '这是第一句字幕'),
        createSegment(5000, 10000, '这是第二句字幕'),
        createSegment(10000, 15000, '这是第三句字幕'),
        createSegment(15000, 20000, '这是第四句字幕')
      ]

      const result = checkSubtitleQuality(segments, 20000)
      expect(result.score).toBeGreaterThanOrEqual(80)
      expect(result.isAcceptable).toBe(true)
    })

    it('should warn about too few segments', () => {
      const segments = [
        createSegment(0, 30000, '这是一段很长的字幕')
      ]

      const result = checkSubtitleQuality(segments, 30000)
      expect(result.warnings.length).toBeGreaterThan(0)
      expect(result.warnings.some(w => w.includes('过少'))).toBe(true)
    })

    it('should warn about segments longer than 10 seconds', () => {
      const segments = [
        createSegment(0, 15000, '这是一段超过10秒的字幕')
      ]

      const result = checkSubtitleQuality(segments, 15000)
      expect(result.warnings.some(w => w.includes('10 秒'))).toBe(true)
    })

    it('should warn about empty segments', () => {
      const segments = [
        createSegment(0, 5000, ''),
        createSegment(5000, 10000, '正常字幕')
      ]

      const result = checkSubtitleQuality(segments, 10000)
      expect(result.warnings.some(w => w.includes('空字幕'))).toBe(true)
    })

    it('should warn about too many duplicates', () => {
      const segments = [
        createSegment(0, 5000, '重复内容'),
        createSegment(5000, 10000, '重复内容'),
        createSegment(10000, 15000, '重复内容'),
        createSegment(15000, 20000, '不同内容')
      ]

      const result = checkSubtitleQuality(segments, 20000)
      expect(result.warnings.some(w => w.includes('重复'))).toBe(true)
    })

    it('should return poor quality for empty input', () => {
      const result = checkSubtitleQuality([], 20000)
      expect(result.score).toBeLessThanOrEqual(50)
      expect(result.warnings.length).toBeGreaterThan(0)
    })
  })

  describe('getQualityLevel', () => {
    it('should return good for high scores', () => {
      expect(getQualityLevel(90)).toBe('good')
      expect(getQualityLevel(80)).toBe('good')
    })

    it('should return fair for medium scores', () => {
      expect(getQualityLevel(70)).toBe('fair')
      expect(getQualityLevel(50)).toBe('fair')
    })

    it('should return poor for low scores', () => {
      expect(getQualityLevel(40)).toBe('poor')
      expect(getQualityLevel(0)).toBe('poor')
    })
  })
})
