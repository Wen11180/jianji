export interface AudioExtractOptions {
  sampleRate?: number
  channels?: number
  enableLoudnorm?: boolean
  enableHighpass?: boolean
  enableLowpass?: boolean
}

export interface AudioExtractResult {
  success: boolean
  outputPath: string
  error?: string
}

/**
 * 构建音频提取滤波器
 */
export function buildAudioFilters(options: AudioExtractOptions = {}): string {
  const {
    enableLoudnorm = true,
    enableHighpass = true,
    enableLowpass = true
  } = options

  const filters: string[] = []

  if (enableLoudnorm) {
    filters.push('loudnorm')
  }
  if (enableHighpass) {
    filters.push('highpass=f=80')
  }
  if (enableLowpass) {
    filters.push('lowpass=f=8000')
  }

  return filters.join(',')
}

/**
 * 构建 fallback 音频滤波器（loudnorm 失败时使用）
 */
export function buildFallbackAudioFilters(): string {
  return 'volume=1.5,highpass=f=80,lowpass=f=8000'
}
