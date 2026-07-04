import { describe, expect, it, vi } from 'vitest'
import { createCrashReportConfig } from '@shared/crash-reporting'
import { startCrashReporting } from '@main/services/crash-reporting'

vi.mock('electron', () => ({
  app: {
    on: vi.fn()
  },
  crashReporter: {
    start: vi.fn()
  }
}))

describe('crash report config', () => {
  it('keeps crash reporting disabled until an endpoint is configured', () => {
    expect(createCrashReportConfig({ enabled: true, appVersion: '0.1.0' })).toMatchObject({
      enabled: false,
      uploadToServer: false
    })
  })

  it('builds an upload config with app metadata when enabled', () => {
    expect(createCrashReportConfig({
      enabled: true,
      submitURL: 'https://example.invalid/crash',
      appVersion: '0.1.0'
    })).toEqual({
      enabled: true,
      submitURL: 'https://example.invalid/crash',
      uploadToServer: true,
      extra: {
        appVersion: '0.1.0'
      }
    })
  })

  it('registers app-level handlers that shape local reports without a native endpoint', () => {
    const processHandlers = new Map<string, (...args: unknown[]) => void>()
    const appHandlers = new Map<string, (...args: unknown[]) => void>()
    const reports: unknown[] = []

    const nativeStarted = startCrashReporting({
      enabled: false,
      appVersion: '0.1.0'
    }, {
      now: () => 100,
      record: (report) => reports.push(report),
      nodeProcess: {
        on: (eventName, listener) => {
          processHandlers.set(eventName, listener)
        }
      },
      app: {
        on: (eventName, listener) => {
          appHandlers.set(eventName, listener)
        }
      }
    })

    expect(nativeStarted).toBe(false)

    processHandlers.get('uncaughtExceptionMonitor')?.(new Error('main failed'))
    processHandlers.get('unhandledRejection')?.('promise failed')
    appHandlers.get('render-process-gone')?.(undefined, undefined, {
      reason: 'crashed',
      exitCode: 137
    })

    expect(reports).toEqual([
      {
        kind: 'uncaught-exception',
        message: 'main failed',
        createdAt: 100,
        appVersion: '0.1.0',
        properties: {}
      },
      {
        kind: 'unhandled-rejection',
        message: 'promise failed',
        createdAt: 100,
        appVersion: '0.1.0',
        properties: {}
      },
      {
        kind: 'render-process-gone',
        message: 'Renderer process gone: crashed',
        createdAt: 100,
        appVersion: '0.1.0',
        properties: {
          reason: 'crashed',
          exitCode: 137
        }
      }
    ])
  })
})
