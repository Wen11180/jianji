import { describe, expect, it } from 'vitest'
import { formatFrameTimecode } from '@shared/timecode'

describe('formatFrameTimecode', () => {
  it.each([
    [24, '00:00:01:12'],
    [25, '00:00:01:12'],
    [30, '00:00:01:15'],
    [60, '00:00:01:30']
  ])('formats 1500ms at %s fps', (frameRate, expected) => {
    expect(formatFrameTimecode(1500, frameRate)).toBe(expected)
  })

  it('uses actual 29.97 fps for frame count and nominal 30 fps for fields', () => {
    expect(formatFrameTimecode(1000, 29.97)).toBe('00:00:00:29')
    expect(formatFrameTimecode(1002, 29.97)).toBe('00:00:01:00')
  })

  it('formats hours as non-drop timecode', () => {
    expect(formatFrameTimecode(3_661_000, 30)).toBe('01:01:01:00')
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('formats non-finite time %s as zero', (timeMs) => {
    expect(formatFrameTimecode(timeMs, 30)).toBe('00:00:00:00')
  })

  it.each([0, -24, Number.NaN, Number.POSITIVE_INFINITY])(
    'falls back to 30 fps for invalid frame rate %s',
    (frameRate) => {
      expect(formatFrameTimecode(1500, frameRate)).toBe('00:00:01:15')
    }
  )
})
