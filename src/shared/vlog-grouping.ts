import type { MediaAsset } from './types'

export interface VlogMediaGroup {
  id: string
  date: string
  location?: {
    latitude: number
    longitude: number
  }
  mediaIds: string[]
}

export function groupMediaByDayAndLocation(media: MediaAsset[]): VlogMediaGroup[] {
  const groups = new Map<string, VlogMediaGroup>()

  for (const asset of [...media].sort(compareCaptureTime)) {
    const date = captureDate(asset)
    const location = locationBucket(asset)
    const locationKey = location ? `${location.latitude},${location.longitude}` : 'unknown-location'
    const id = `${date}@${locationKey}`
    const existing = groups.get(id)

    if (existing) {
      existing.mediaIds.push(asset.id)
      continue
    }

    groups.set(id, {
      id,
      date,
      ...(location ? { location } : {}),
      mediaIds: [asset.id]
    })
  }

  return Array.from(groups.values())
}

function compareCaptureTime(a: MediaAsset, b: MediaAsset): number {
  return captureTimeMs(a) - captureTimeMs(b)
}

function captureTimeMs(asset: MediaAsset): number {
  const value = asset.metadata?.createdAt ? Date.parse(asset.metadata.createdAt) : Number.NaN
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value
}

function captureDate(asset: MediaAsset): string {
  const value = asset.metadata?.createdAt ? Date.parse(asset.metadata.createdAt) : Number.NaN
  if (Number.isNaN(value)) {
    return 'unknown-date'
  }

  return new Date(value).toISOString().slice(0, 10)
}

function locationBucket(asset: MediaAsset): VlogMediaGroup['location'] {
  const gps = asset.metadata?.gps
  if (!gps) {
    return undefined
  }

  return {
    latitude: roundCoordinate(gps.latitude),
    longitude: roundCoordinate(gps.longitude)
  }
}

function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100
}
