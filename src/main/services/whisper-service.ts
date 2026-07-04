import { mkdir, readFile, rm, access } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import type { SubtitleCue } from '@shared/types'
import { resolveModelRuntime, type GpuAccelerationMode, type ModelExecutionMode } from '@shared/model-runtime'
import { parseSrt } from '@shared/subtitles/srt'
import { resolveFasterWhisperScript, resolveWhisperExecutable } from './path-utils'
import { runProcess } from './process-runner'
import { ModelManager } from './model-manager'
import { FfmpegService } from './ffmpeg-service'
import { throwIfTaskCanceled } from '@shared/task-cancellation'

export interface TranscribeResult {
  cues: SubtitleCue[]
  quality: 'good' | 'low' | 'poor'
  qualityMessage?: string
  modelWarning?: string
  engine?: string
}

interface Settings {
  modelMode?: ModelExecutionMode
  cloudEndpoint?: string
  cloudApiKey?: string
  gpuAcceleration?: GpuAccelerationMode
  speechEngine?: string
  whisperCppBinaryPath?: string
  whisperCppModelPath?: string
  fasterWhisperModel?: string
  fasterWhisperDevice?: string
  fasterWhisperComputeType?: string
  language?: string
  hotwords?: string[]
}

export interface WhisperServiceOptions {
  settings?: Settings
  fetch?: typeof fetch
}

export class WhisperService {
  private settings: Settings = {}

  constructor(
    private readonly modelManager: ModelManager,
    private readonly ffmpeg: FfmpegService,
    private readonly options: WhisperServiceOptions = {}
  ) {
    if (options.settings) {
      this.settings = { ...options.settings }
    }
  }

  async loadSettings(): Promise<void> {
    if (this.options.settings) {
      this.settings = { ...this.options.settings }
      return
    }

    try {
      // 尝试从项目根目录读取 settings.json
      const settingsPath = join(process.cwd(), 'settings.json')
      const content = await readFile(settingsPath, 'utf8')
      this.settings = JSON.parse(content)
      console.log('[WhisperService] 已加载配置:', settingsPath)
      console.log('[WhisperService] 识别引擎:', this.settings.speechEngine || 'whisper-cpp')
    } catch {
      console.log('[WhisperService] 未找到 settings.json，使用默认配置')
      this.settings = {}
    }
  }

  async getStatus(): Promise<{ ready: boolean; engine: string; executablePath?: string; modelPaths: string[]; message?: string }> {
    await this.loadSettings()

    const engine = this.settings.speechEngine || 'whisper-cpp'
    const runtime = resolveModelRuntime({
      modelMode: this.settings.modelMode,
      gpuAcceleration: this.settings.gpuAcceleration,
      cloudEndpoint: this.settings.cloudEndpoint,
      cloudApiKey: this.settings.cloudApiKey
    })

    if (runtime.mode === 'cloud') {
      return {
        ready: runtime.ready,
        engine: 'cloud',
        executablePath: runtime.endpoint,
        modelPaths: [],
        message: runtime.message
      }
    }

    if (engine === 'faster-whisper') {
      // 检查 Python 和 faster-whisper 是否可用
      try {
        await runProcess('python', ['--version'])
        return {
          ready: true,
          engine: 'faster-whisper',
          executablePath: 'python',
          modelPaths: [this.settings.fasterWhisperModel || 'medium'],
          message: `使用 faster-whisper ${this.settings.fasterWhisperModel || 'medium'} 模型，设备 ${this.resolveFasterWhisperDevice()}`
        }
      } catch {
        // Python 不可用
      }

      return {
        ready: false,
        engine: 'faster-whisper',
        executablePath: undefined,
        modelPaths: [],
        message: 'Python 或 faster-whisper 未安装，请运行: pip install faster-whisper'
      }
    }

    // whisper-cpp 引擎
    const executablePath = resolveWhisperExecutable()
    const modelPaths = await this.modelManager.listModels()

    let message: string | undefined
    if (!executablePath) {
      message = '未找到 whisper.cpp CLI。请设置 WHISPER_CPP_PATH 或放到 resources/whisper。'
    } else if (modelPaths.length === 0) {
      message = '未找到 Whisper 模型。请下载 ggml-base.bin 到用户数据目录的 models 文件夹。'
    }

    return {
      ready: Boolean(executablePath && modelPaths.length > 0),
      engine: 'whisper-cpp',
      executablePath,
      modelPaths,
      message
    }
  }

  async transcribe(mediaPath: string, modelPath?: string, options: { signal?: AbortSignal } = {}): Promise<TranscribeResult> {
    await this.loadSettings()

    const engine = this.settings.speechEngine || 'whisper-cpp'
    const runtime = resolveModelRuntime({
      modelMode: this.settings.modelMode,
      gpuAcceleration: this.settings.gpuAcceleration,
      cloudEndpoint: this.settings.cloudEndpoint,
      cloudApiKey: this.settings.cloudApiKey
    })

    if (runtime.mode === 'cloud') {
      if (!runtime.ready || !runtime.endpoint || !this.settings.cloudApiKey) {
        throw new Error(runtime.message ?? '云模型配置不完整')
      }
      return this.transcribeWithCloud(mediaPath, runtime.endpoint, this.settings.cloudApiKey, options)
    }

    if (engine === 'faster-whisper') {
      return this.transcribeWithFasterWhisper(mediaPath, options)
    }

    return this.transcribeWithWhisperCpp(mediaPath, modelPath, options)
  }

  private async transcribeWithCloud(
    mediaPath: string,
    endpoint: string,
    apiKey: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<TranscribeResult> {
    const media = await readFile(mediaPath)
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(media)]), basename(mediaPath))
    form.append('language', this.settings.language || 'zh')

    const response = await (this.options.fetch ?? fetch)(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        accept: 'application/json, application/x-subrip, text/plain'
      },
      body: form,
      signal: options.signal
    })

    if (!response.ok) {
      const detail = (await response.text()).trim()
      throw new Error(`云模型转录失败 (${response.status})${detail ? `: ${detail.slice(0, 500)}` : ''}`)
    }

    const contentType = response.headers.get('content-type') ?? ''
    let cues: SubtitleCue[]
    if (contentType.includes('json')) {
      const payload = await response.json() as { cues?: unknown; srt?: unknown }
      if (typeof payload.srt === 'string') {
        cues = parseSrt(payload.srt)
      } else {
        cues = parseCloudCues(payload.cues)
      }
    } else {
      cues = parseSrt(await response.text())
    }

    const quality = this.checkQuality(cues)
    return {
      cues,
      ...quality,
      engine: 'cloud'
    }
  }

  private async transcribeWithFasterWhisper(mediaPath: string, options: { signal?: AbortSignal } = {}): Promise<TranscribeResult> {
    const workDir = join(tmpdir(), `asr-${randomUUID()}`)
    await mkdir(workDir, { recursive: true })
    const wavPath = join(workDir, 'audio.wav')
    const srtPath = join(workDir, 'output.srt')
    const jsonPath = join(workDir, 'output_segments.json')

    try {
      // 步骤 1: 提取音频
      console.log('[WhisperService] 步骤 1: 提取音频')
      await this.ffmpeg.extractAudio(mediaPath, wavPath, options)
      console.log('[WhisperService] 音频提取完成')
      throwIfTaskCanceled(options.signal)

      // 步骤 2: 调用 faster-whisper
      const model = this.settings.fasterWhisperModel || 'medium'
      const device = this.resolveFasterWhisperDevice()
      const computeType = this.resolveFasterWhisperComputeType(device)
      const language = this.settings.language || 'zh'
      const hotwords = this.settings.hotwords?.join(',') || ''

      const scriptPath = resolveFasterWhisperScript()
      if (!scriptPath) {
        throw new Error('faster-whisper script not found')
      }

      const args = [
        scriptPath,
        '--audio', wavPath,
        '--model', model,
        '--language', language,
        '--device', device,
        '--compute_type', computeType,
        '--output_srt', srtPath,
        '--output_json', jsonPath
      ]

      if (hotwords) {
        args.push('--hotwords', hotwords)
      }

      console.log('[WhisperService] 步骤 2: 调用 faster-whisper')
      console.log('[WhisperService] 完整命令: python', args.join(' '))
      console.log('[WhisperService] 模型:', model)
      console.log('[WhisperService] 设备:', device)
      console.log('[WhisperService] 计算类型:', computeType)

      try {
        const result = await runProcess('python', args, { signal: options.signal })
        console.log('[WhisperService] faster-whisper 执行完成')
        console.log('[WhisperService] stdout:', result.stdout)
      } catch (error: any) {
        console.error('[WhisperService] faster-whisper 错误:', error.stderr || error.message)
        throw new Error(`faster-whisper 执行失败: ${error.stderr || error.message}`)
      }

      // 步骤 3: 读取生成的 SRT 文件
      try {
        await access(srtPath)
      } catch {
        throw new Error('识别完成但未生成 SRT 文件，请检查 faster-whisper 配置')
      }

      const srt = await readFile(srtPath, 'utf8')
      console.log('[WhisperService] SRT 文件大小:', srt.length, '字节')

      // 步骤 4: 解析 SRT
      const rawCues = parseSrt(srt)
      console.log('[WhisperService] 原始字幕数量:', rawCues.length)

      // 步骤 5: 优化字幕分段
      const cues = this.splitLongCues(rawCues)
      console.log('[WhisperService] 分段后字幕数量:', cues.length)

      // 步骤 6: 质量检查
      const quality = this.checkQuality(cues)
      console.log('[WhisperService] 质量检查结果:', quality.quality)

      const engineInfo = `faster-whisper / ${model} / ${language} / ${computeType}`

      return {
        cues,
        ...quality,
        engine: engineInfo
      }
    } catch (error) {
      console.error('[WhisperService] faster-whisper 识别失败:', error)
      throw error
    } finally {
      // 清理临时文件
      try {
        await rm(workDir, { recursive: true, force: true })
      } catch (e) {
        console.warn('[WhisperService] 清理临时文件失败:', e)
      }
    }
  }

  private async transcribeWithWhisperCpp(mediaPath: string, modelPath?: string, options: { signal?: AbortSignal } = {}): Promise<TranscribeResult> {
    const executablePath = resolveWhisperExecutable()
    if (!executablePath) {
      throw new Error('未找到 whisper.cpp CLI。请设置 WHISPER_CPP_PATH 或放到 resources/whisper。')
    }

    const resolvedModel = modelPath ?? await this.modelManager.getDefaultModelPath()
    if (!resolvedModel) {
      throw new Error('未找到 Whisper 模型。请下载 ggml-base.bin 后重试。')
    }

    // 检查模型大小并给出警告
    const modelWarning = this.checkModelSize(resolvedModel)

    const workDir = join(tmpdir(), `whisper-${randomUUID()}`)
    await mkdir(workDir, { recursive: true })
    const wavPath = join(workDir, 'audio.wav')
    const outputBase = join(workDir, 'transcript')
    const srtPath = `${outputBase}.srt`

    try {
      // 步骤 1: 提取音频
      console.log('[WhisperService] 步骤 1: 提取音频')
      await this.ffmpeg.extractAudio(mediaPath, wavPath, options)
      console.log('[WhisperService] 音频提取完成')
      throwIfTaskCanceled(options.signal)

      // 步骤 2: 调用 whisper.cpp 识别
      const args = [
        '-m', resolvedModel,
        '-f', wavPath,
        '-l', 'zh',
        '-osrt',
        '-of', outputBase,
        '-bo', '5',
        '-bs', '5',
        '--no-speech-thold', '0.4',
        '--entropy-thold', '2.4',
        '--logprob-thold', '-0.5'
      ]

      console.log('[WhisperService] 步骤 2: 调用 whisper.cpp')
      console.log('[WhisperService] 完整命令:', executablePath, args.join(' '))

      await runProcess(executablePath, args, { signal: options.signal })
      console.log('[WhisperService] whisper.cpp 执行完成')

      // 步骤 3: 读取生成的 SRT 文件
      try {
        await access(srtPath)
      } catch {
        throw new Error('识别完成但未生成 SRT 文件，请检查 whisper 输出参数')
      }

      const srt = await readFile(srtPath, 'utf8')
      console.log('[WhisperService] SRT 文件大小:', srt.length, '字节')

      // 步骤 4: 解析 SRT
      const rawCues = parseSrt(srt)
      console.log('[WhisperService] 原始字幕数量:', rawCues.length)

      // 步骤 5: 优化字幕分段
      const cues = this.splitLongCues(rawCues)
      console.log('[WhisperService] 分段后字幕数量:', cues.length)

      // 步骤 6: 质量检查
      const quality = this.checkQuality(cues)
      console.log('[WhisperService] 质量检查结果:', quality.quality)

      return { cues, ...quality, modelWarning, engine: `whisper-cpp / ${basename(resolvedModel)}` }
    } catch (error) {
      console.error('[WhisperService] 识别失败:', error)
      throw error
    } finally {
      // 清理临时文件
      try {
        await rm(workDir, { recursive: true, force: true })
      } catch (e) {
        console.warn('[WhisperService] 清理临时文件失败:', e)
      }
    }
  }

  private checkModelSize(modelPath: string): string | undefined {
    const modelName = basename(modelPath).toLowerCase()

    if (modelName.includes('tiny') || modelName.includes('base')) {
      return '当前模型较小，中文识别质量可能较低，建议使用 small 或 medium 模型'
    }

    return undefined
  }

  private resolveFasterWhisperDevice(): string {
    if (this.settings.gpuAcceleration) {
      return resolveModelRuntime({
        gpuAcceleration: this.settings.gpuAcceleration
      }).device ?? 'cpu'
    }

    return this.settings.fasterWhisperDevice?.trim() || 'cpu'
  }

  private resolveFasterWhisperComputeType(device: string): string {
    if (this.settings.fasterWhisperComputeType?.trim()) {
      return this.settings.fasterWhisperComputeType
    }

    return device === 'cuda' ? 'float16' : 'int8'
  }

  private splitLongCues(cues: SubtitleCue[]): SubtitleCue[] {
    const result: SubtitleCue[] = []

    for (const cue of cues) {
      const duration = cue.endMs - cue.startMs
      const textLength = cue.text.length

      if (duration <= 8000 && textLength <= 22) {
        result.push(cue)
        continue
      }

      const splitCues = this.splitCue(cue)
      result.push(...splitCues)
    }

    return result
  }

  private splitCue(cue: SubtitleCue): SubtitleCue[] {
    const text = cue.text
    const duration = cue.endMs - cue.startMs

    const punctuation = ['，', '。', '！', '？', '；', '、', ',', '.', '!', '?', ';']

    const parts: string[] = []
    let currentPart = ''

    for (let i = 0; i < text.length; i++) {
      currentPart += text[i]

      if (punctuation.includes(text[i]) && currentPart.length >= 4) {
        parts.push(currentPart.trim())
        currentPart = ''
      }
    }

    if (currentPart.trim()) {
      parts.push(currentPart.trim())
    }

    if (parts.length <= 1) {
      return this.splitByLength(cue)
    }

    const totalLength = parts.reduce((sum, p) => sum + p.length, 0)
    const result: SubtitleCue[] = []
    let currentTime = cue.startMs

    for (let i = 0; i < parts.length; i++) {
      const partDuration = Math.round((parts[i].length / totalLength) * duration)
      const endMs = i === parts.length - 1 ? cue.endMs : currentTime + partDuration

      result.push({
        id: `${cue.id}-${i + 1}`,
        startMs: currentTime,
        endMs: endMs,
        text: parts[i]
      })

      currentTime = endMs
    }

    return result
  }

  private splitByLength(cue: SubtitleCue): SubtitleCue[] {
    const text = cue.text
    const duration = cue.endMs - cue.startMs
    const maxLength = 20

    const result: SubtitleCue[] = []
    let currentTime = cue.startMs
    let remaining = text

    while (remaining.length > 0) {
      let splitPoint = Math.min(maxLength, remaining.length)

      if (splitPoint < remaining.length) {
        const breakPoints = ['，', '。', '、', ' ', '，', '；']
        for (const bp of breakPoints) {
          const idx = remaining.lastIndexOf(bp, splitPoint)
          if (idx > splitPoint / 2) {
            splitPoint = idx + 1
            break
          }
        }
      }

      const partText = remaining.substring(0, splitPoint).trim()
      remaining = remaining.substring(splitPoint).trim()

      if (partText) {
        const partDuration = Math.round((partText.length / text.length) * duration)
        const endMs = remaining ? currentTime + partDuration : cue.endMs

        result.push({
          id: `${cue.id}-${result.length + 1}`,
          startMs: currentTime,
          endMs: endMs,
          text: partText
        })

        currentTime = endMs
      }
    }

    return result
  }

  private checkQuality(cues: SubtitleCue[]): { quality: 'good' | 'low' | 'poor'; qualityMessage?: string } {
    if (cues.length === 0) {
      return { quality: 'poor', qualityMessage: '未识别到任何字幕' }
    }

    const lastCue = cues[cues.length - 1]
    const totalDuration = lastCue.endMs / 1000

    const minCues = Math.max(1, Math.floor(totalDuration / 8))
    if (cues.length < minCues && totalDuration > 10) {
      return {
        quality: 'low',
        qualityMessage: `字幕条数过少（${cues.length} 条 / ${totalDuration} 秒），建议使用 medium 或 large-v3 模型重新识别`
      }
    }

    const hasVeryLongCue = cues.some(c => (c.endMs - c.startMs) > 10000)
    if (hasVeryLongCue) {
      return {
        quality: 'low',
        qualityMessage: '存在超过 10 秒的字幕段，建议重新识别'
      }
    }

    const totalChars = cues.reduce((sum, c) => sum + c.text.length, 0)
    const charsPerSecond = totalChars / totalDuration
    if (charsPerSecond > 8) {
      return {
        quality: 'low',
        qualityMessage: `字幕密度异常高（${charsPerSecond.toFixed(1)} 字/秒），可能存在重复或识别错误`
      }
    }

    const hasEmptyCue = cues.some(c => !c.text.trim())
    if (hasEmptyCue) {
      return { quality: 'low', qualityMessage: '存在空字幕段' }
    }

    const words = cues.map(c => c.text).join('').split(/[，。！？；、,.\s]+/)
    const wordCounts = new Map<string, number>()
    for (const word of words) {
      if (word.length >= 2) {
        wordCounts.set(word, (wordCounts.get(word) || 0) + 1)
      }
    }
    const maxRepeat = Math.max(...wordCounts.values(), 0)
    if (cues.length >= 3 && maxRepeat > cues.length * 0.5) {
      return {
        quality: 'low',
        qualityMessage: '字幕中存在大量重复内容，可能存在识别错误'
      }
    }

    if (totalChars < 10 && totalDuration > 10) {
      return {
        quality: 'low',
        qualityMessage: '字幕内容过少，可能识别不完整'
      }
    }

    return { quality: 'good' }
  }
}

function parseCloudCues(value: unknown): SubtitleCue[] {
  if (!Array.isArray(value)) {
    throw new Error('云模型响应缺少 cues 或 srt')
  }

  return value.map((cue, index) => {
    if (!cue || typeof cue !== 'object') {
      throw new Error(`云模型返回了无效字幕段: ${index + 1}`)
    }

    const candidate = cue as Record<string, unknown>
    if (
      typeof candidate.startMs !== 'number'
      || typeof candidate.endMs !== 'number'
      || typeof candidate.text !== 'string'
    ) {
      throw new Error(`云模型返回了无效字幕段: ${index + 1}`)
    }

    return {
      id: typeof candidate.id === 'string' ? candidate.id : `cloud-${index + 1}`,
      startMs: candidate.startMs,
      endMs: candidate.endMs,
      text: candidate.text
    }
  })
}
