import { app, crashReporter } from 'electron'
import {
  createAppCrashReport,
  createCrashReportConfig,
  type AppCrashReport,
  type AppCrashReportInput,
  type AppCrashReportOptions,
  type CrashReportSettings
} from '@shared/crash-reporting'

interface CrashReportEventSource {
  on(eventName: string, listener: (...args: unknown[]) => void): void
}

interface CrashReportingRuntime {
  app?: CrashReportEventSource
  nodeProcess?: CrashReportEventSource
  now?: () => number
  record?: (report: AppCrashReport) => void
}

const appCrashReports: AppCrashReport[] = []

export function startCrashReporting(settings: CrashReportSettings, runtime: CrashReportingRuntime = {}): boolean {
  installAppCrashReportHandlers(settings, runtime)

  const config = createCrashReportConfig(settings)
  if (!config.enabled || !config.submitURL) {
    return false
  }

  crashReporter.start({
    submitURL: config.submitURL,
    uploadToServer: config.uploadToServer,
    extra: config.extra
  })
  return true
}

export function recordAppCrashReport(report: AppCrashReport): void {
  appCrashReports.push(report)
}

export function getAppCrashReports(): AppCrashReport[] {
  return [...appCrashReports]
}

function installAppCrashReportHandlers(settings: CrashReportSettings, runtime: CrashReportingRuntime): void {
  const reportOptions: AppCrashReportOptions = {
    appVersion: settings.appVersion,
    now: runtime.now
  }
  const record = runtime.record ?? recordAppCrashReport
  const report = (input: AppCrashReportInput): void => {
    record(createAppCrashReport(input, reportOptions))
  }
  const nodeProcess = runtime.nodeProcess ?? process
  const electronApp: CrashReportEventSource = runtime.app ?? (app as unknown as CrashReportEventSource)

  nodeProcess.on('uncaughtExceptionMonitor', (error) => {
    report({
      kind: 'uncaught-exception',
      error
    })
  })

  nodeProcess.on('unhandledRejection', (reason) => {
    report({
      kind: 'unhandled-rejection',
      error: reason
    })
  })

  electronApp.on('render-process-gone', (_event: unknown, _webContents: unknown, details: unknown) => {
    const goneDetails = details as { reason: string; exitCode: number }
    report({
      kind: 'render-process-gone',
      message: `Renderer process gone: ${goneDetails.reason}`,
      properties: {
        reason: goneDetails.reason,
        exitCode: goneDetails.exitCode
      }
    })
  })
}
