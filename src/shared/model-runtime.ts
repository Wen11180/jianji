export type ModelExecutionMode = 'local' | 'cloud'
export type GpuAccelerationMode = 'off' | 'auto' | 'on'
export type LocalModelDevice = 'cpu' | 'cuda' | 'auto'

export interface ModelRuntimeSettings {
  modelMode?: ModelExecutionMode
  gpuAcceleration?: GpuAccelerationMode
  localDevice?: LocalModelDevice
  computeType?: string
  cloudEndpoint?: string
  cloudApiKey?: string
}

export interface ResolvedModelRuntime {
  mode: ModelExecutionMode
  ready: boolean
  device?: LocalModelDevice
  computeType?: string
  endpoint?: string
  message?: string
}

export const defaultRuntimeSettings = {
  modelMode: 'local',
  gpuAcceleration: 'off',
  telemetryEnabled: false
} as const

export function resolveModelRuntime(settings: ModelRuntimeSettings = {}): ResolvedModelRuntime {
  const mode = settings.modelMode ?? 'local'

  if (mode === 'cloud') {
    const endpoint = settings.cloudEndpoint?.trim()
    const hasApiKey = Boolean(settings.cloudApiKey?.trim())
    return {
      mode,
      ready: Boolean(endpoint && hasApiKey),
      endpoint,
      message: endpoint && hasApiKey ? undefined : '云模型未配置 endpoint 或 apiKey'
    }
  }

  const gpuAcceleration = settings.gpuAcceleration ?? 'off'
  const device = settings.localDevice ?? resolveDevice(gpuAcceleration)
  const computeType = settings.computeType ?? (device === 'cuda' ? 'float16' : 'int8')

  return {
    mode,
    ready: true,
    device,
    computeType
  }
}

function resolveDevice(gpuAcceleration: GpuAccelerationMode): LocalModelDevice {
  if (gpuAcceleration === 'on') {
    return 'cuda'
  }

  if (gpuAcceleration === 'auto') {
    return 'auto'
  }

  return 'cpu'
}
