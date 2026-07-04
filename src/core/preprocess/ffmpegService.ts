export interface FFmpegResult {
  success: boolean
  stdout: string
  stderr: string
  exitCode: number
}

export interface FFmpegService {
  isAvailable(): Promise<boolean>
  execute(args: string[]): Promise<FFmpegResult>
  getVersion(): Promise<string>
}

/**
 * 检查 FFmpeg 是否可用
 */
export async function checkFFmpegAvailable(ffmpegPath: string): Promise<boolean> {
  try {
    const { runProcess } = await import('./processRunner')
    await runProcess(ffmpegPath, ['-version'])
    return true
  } catch {
    return false
  }
}

/**
 * 构建音频提取参数
 */
export function buildExtractAudioArgs(
  inputPath: string,
  outputPath: string,
  options: {
    sampleRate?: number
    channels?: number
    filters?: string[]
  } = {}
): string[] {
  const {
    sampleRate = 16000,
    channels = 1,
    filters = ['loudnorm', 'highpass=f=80', 'lowpass=f=8000']
  } = options

  const args = [
    '-y',
    '-i', inputPath,
    '-vn',
    '-ac', String(channels),
    '-ar', String(sampleRate),
    '-sample_fmt', 's16'
  ]

  if (filters.length > 0) {
    args.push('-af', filters.join(','))
  }

  args.push('-f', 'wav', outputPath)
  return args
}

/**
 * 构建视频切片参数
 */
export function buildCutSegmentArgs(
  inputPath: string,
  outputPath: string,
  startMs: number,
  endMs: number,
  options: {
    codec?: string
    preset?: string
  } = {}
): string[] {
  const { codec = 'libx264', preset = 'fast' } = options

  return [
    '-y',
    '-ss', String(startMs / 1000),
    '-to', String(endMs / 1000),
    '-i', inputPath,
    '-c:v', codec,
    '-c:a', 'aac',
    '-preset', preset,
    '-movflags', '+faststart',
    outputPath
  ]
}
