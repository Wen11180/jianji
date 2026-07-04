import { describe, expect, it } from 'vitest'
import { createTelemetryEvent, drainPersistedTelemetryEvents, type TelemetryPersistenceAdapter } from '@shared/telemetry'

describe('telemetry events', () => {
  it('does not create events when telemetry is disabled', () => {
    expect(createTelemetryEvent('export_completed', { durationMs: 1200 }, { enabled: false })).toBeUndefined()
  })

  it('sanitizes path-like and secret-like properties from user behavior events', () => {
    const event = createTelemetryEvent('media_imported', {
      filePath: 'C:/private/raw.mp4',
      mediaKind: 'video',
      apiKey: 'secret'
    }, {
      enabled: true,
      sessionId: 'session-1',
      now: () => 100
    })

    expect(event).toEqual({
      name: 'media_imported',
      sessionId: 'session-1',
      createdAt: 100,
      properties: {
        mediaKind: 'video'
      }
    })
  })

  it('drains persisted telemetry only after opt-in', () => {
    const persistedEvent = createTelemetryEvent('export_completed', {
      durationMs: 1200
    }, {
      enabled: true,
      sessionId: 'session-1',
      now: () => 100
    })
    let persistedEvents = persistedEvent ? [persistedEvent] : []
    const persistence: TelemetryPersistenceAdapter = {
      loadEvents: () => persistedEvents,
      saveEvents: (events) => {
        persistedEvents = events
      }
    }

    expect(drainPersistedTelemetryEvents(persistence, { enabled: false })).toEqual([])
    expect(persistedEvents).toEqual([persistedEvent])

    expect(drainPersistedTelemetryEvents(persistence, { enabled: true })).toEqual([persistedEvent])
    expect(persistedEvents).toEqual([])
  })
})
