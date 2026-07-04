export type TelemetryEventName =
  | 'app_started'
  | 'project_opened'
  | 'media_imported'
  | 'analysis_started'
  | 'export_completed'
  | 'task_failed'

export interface TelemetryEvent {
  name: TelemetryEventName
  sessionId?: string
  createdAt: number
  properties: Record<string, string | number | boolean>
}

export interface TelemetrySettings {
  enabled?: boolean
  sessionId?: string
  now?: () => number
}

export interface TelemetryPersistenceAdapter {
  loadEvents: () => TelemetryEvent[]
  saveEvents: (events: TelemetryEvent[]) => void
}

export interface TelemetryDrainSettings {
  enabled?: boolean
}

export function createTelemetryEvent(
  name: TelemetryEventName,
  properties: Record<string, unknown> = {},
  settings: TelemetrySettings = {}
): TelemetryEvent | undefined {
  if (!settings.enabled) {
    return undefined
  }

  return {
    name,
    sessionId: settings.sessionId,
    createdAt: settings.now?.() ?? Date.now(),
    properties: sanitizeTelemetryProperties(properties)
  }
}

export function drainPersistedTelemetryEvents(
  persistence: TelemetryPersistenceAdapter,
  settings: TelemetryDrainSettings = {}
): TelemetryEvent[] {
  if (!settings.enabled) {
    return []
  }

  const events = persistence.loadEvents()
  persistence.saveEvents([])
  return events
}

function sanitizeTelemetryProperties(properties: Record<string, unknown>): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {}

  for (const [key, value] of Object.entries(properties)) {
    if (isSensitiveProperty(key)) {
      continue
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      result[key] = value
    }
  }

  return result
}

function isSensitiveProperty(key: string): boolean {
  return /path|file|token|secret|key|password/i.test(key)
}
