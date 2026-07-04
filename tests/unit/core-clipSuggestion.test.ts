import { describe, it, expect } from 'vitest'
import { generateClipSuggestions } from '../../src/core/analysis/clipSuggestionService'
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

describe('clipSuggestionService', () => {
  describe('generateClipSuggestions', () => {
    it('should generate suggestions for short video (15s)', () => {
      const segments = [
        createSegment(0, 5000, '开场白'),
        createSegment(5000, 10000, '主要内容'),
        createSegment(10000, 15000, '结尾')
      ]

      const suggestions = generateClipSuggestions(segments, 15000)
      expect(suggestions.length).toBeGreaterThanOrEqual(1)
      expect(suggestions.length).toBeLessThanOrEqual(2)
    })

    it('should generate 2-4 suggestions for 42s video', () => {
      const segments = Array.from({ length: 10 }, (_, i) =>
        createSegment(i * 4000, (i + 1) * 4000, `字幕 ${i + 1}`)
      )

      const suggestions = generateClipSuggestions(segments, 42000)
      expect(suggestions.length).toBeGreaterThanOrEqual(2)
      expect(suggestions.length).toBeLessThanOrEqual(4)
    })

    it('should not generate overlapping suggestions', () => {
      const segments = Array.from({ length: 15 }, (_, i) =>
        createSegment(i * 5000, (i + 1) * 5000, `字幕 ${i + 1}`)
      )

      const suggestions = generateClipSuggestions(segments, 75000)

      for (let i = 0; i < suggestions.length - 1; i++) {
        expect(suggestions[i].endMs).toBeLessThanOrEqual(suggestions[i + 1].startMs)
      }
    })

    it('should use first subtitle text as title', () => {
      const segments = [
        createSegment(0, 5000, '这是一个测试标题'),
        createSegment(5000, 10000, '后续内容')
      ]

      const suggestions = generateClipSuggestions(segments, 10000)
      if (suggestions.length > 0) {
        expect(suggestions[0].title).toContain('这是一个测试标题')
      }
    })

    it('should truncate long titles to 20 characters', () => {
      const longText = '这是一段非常非常非常非常非常非常非常非常非常长的字幕内容'
      const segments = [
        createSegment(0, 5000, longText)
      ]

      const suggestions = generateClipSuggestions(segments, 5000)
      if (suggestions.length > 0) {
        expect(suggestions[0].title.length).toBeLessThanOrEqual(23) // 20 + '...'
      }
    })

    it('should return empty array for no segments', () => {
      const suggestions = generateClipSuggestions([], 10000)
      expect(suggestions).toHaveLength(0)
    })

    it('should not exceed video duration', () => {
      const segments = [
        createSegment(0, 5000, '字幕1'),
        createSegment(5000, 10000, '字幕2')
      ]

      const suggestions = generateClipSuggestions(segments, 10000)
      for (const suggestion of suggestions) {
        expect(suggestion.startMs).toBeGreaterThanOrEqual(0)
        expect(suggestion.endMs).toBeLessThanOrEqual(10000)
      }
    })

    it('should include reason for each suggestion', () => {
      const segments = Array.from({ length: 5 }, (_, i) =>
        createSegment(i * 5000, (i + 1) * 5000, `字幕 ${i + 1}`)
      )

      const suggestions = generateClipSuggestions(segments, 25000)
      for (const suggestion of suggestions) {
        expect(suggestion.reason).toBeTruthy()
        expect(suggestion.reason.length).toBeGreaterThan(0)
      }
    })
  })
})
