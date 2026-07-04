import { describe, expect, it } from 'vitest'
import { groupMediaByDayAndLocation } from '@shared/vlog-grouping'
import type { MediaAsset } from '@shared/types'

describe('vlog media grouping', () => {
  it('groups assets by capture day and approximate GPS bucket', () => {
    const groups = groupMediaByDayAndLocation([
      media('later-same-place', 'b.mp4', '2026-06-01T10:05:00.000Z', 31.231, 121.474),
      media('first-same-place', 'a.mp4', '2026-06-01T10:00:00.000Z', 31.2304, 121.4737),
      media('same-day-other-place', 'c.mp4', '2026-06-01T12:00:00.000Z', 39.9042, 116.4074),
      media('next-day', 'd.mp4', '2026-06-02T09:00:00.000Z', 31.2304, 121.4737)
    ])

    expect(groups).toEqual([
      {
        id: '2026-06-01@31.23,121.47',
        date: '2026-06-01',
        location: { latitude: 31.23, longitude: 121.47 },
        mediaIds: ['first-same-place', 'later-same-place']
      },
      {
        id: '2026-06-01@39.9,116.41',
        date: '2026-06-01',
        location: { latitude: 39.9, longitude: 116.41 },
        mediaIds: ['same-day-other-place']
      },
      {
        id: '2026-06-02@31.23,121.47',
        date: '2026-06-02',
        location: { latitude: 31.23, longitude: 121.47 },
        mediaIds: ['next-day']
      }
    ])
  })
})

function media(id: string, path: string, createdAt: string, latitude: number, longitude: number): MediaAsset {
  return {
    id,
    path,
    kind: 'video',
    metadata: {
      createdAt,
      gps: { latitude, longitude }
    }
  }
}
