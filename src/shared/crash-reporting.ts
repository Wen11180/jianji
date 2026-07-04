export interface CrashReportSettings {
  enabled?: boolean
  submitURL?: string
  appVersion?: string
}

export interface CrashReportConfig {
  enabled: boolean
  submitURL?: string
  uploadToServer: boolean
  extra: Record<string, string>
}

export type AppCrashReportKind = 'uncaught-exception' | 'unhandled-rejection' | 'render-process-gone'

export interface AppCrashReportInput {
  kind: AppCrashReportKind
  message?: string
  error?: unknown
  properties?: Record<string, string | number | boolean>
}

export interface AppCrashReportOptions {
  appVersion?: string
  now?: () => number
}

export interface AppCrashReport {
  kind: AppCrashReportKind
  message: string
  createdAt: number
  appVersion?: string
  properties: Record<string, string | number | boolean>
}

export function createCrashReportConfig(settings: CrashReportSettings): CrashReportConfig {
  const submitURL = settings.submitURL?.trim()
  const enabled = Boolean(settings.enabled && submitURL)
  const extra: Record<string, string> = {}

  if (settings.appVersion?.trim()) {
    extra.appVersion = settings.appVersion
  }

  return {
    enabled,
    submitURL: enabled ? submitURL : undefined,
    uploadToServer: enabled,
    extra
  }
}

export function createAppCrashReport(input: AppCrashReportInput, options: AppCrashReportOptions = {}): AppCrashReport {
  const appVersion = options.appVersion?.trim()
  const report: AppCrashReport = {
    kind: input.kind,
    message: formatCrashMessage(input),
    createdAt: options.now?.() ?? Date.now(),
    properties: input.properties ?? {}
  }

  if (appVersion) {
    report.appVersion = appVersion
  }

  return report
}

function formatCrashMessage(input: AppCrashReportInput): string {
  const message = input.message?.trim()
  if (message) {
    return message
  }

  if (input.error instanceof Error && input.error.message.trim()) {
    return input.error.message
  }

  if (typeof input.error === 'string' && input.error.trim()) {
    return input.error
  }

  return 'Unknown crash'
}
