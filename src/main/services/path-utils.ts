import type { App } from 'electron'
import * as electron from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const app = (electron as unknown as { app: App }).app

export function resolveFfmpegPath(): string {
  return resolveBinaryPath('FFMPEG_PATH', ['resources', 'ffmpeg', 'ffmpeg.exe'], () => {
    const staticPath = require('ffmpeg-static') as string | null
    if (!staticPath) {
      throw new Error('ffmpeg-static did not provide an executable path')
    }
    return staticPath
  })
}

export function resolveFfprobePath(): string {
  return resolveBinaryPath('FFPROBE_PATH', ['resources', 'ffmpeg', 'ffprobe.exe'], () => {
    return (require('ffprobe-static') as { path: string }).path
  })
}

export function resolveWhisperExecutable(): string | undefined {
  const candidates = [
    process.env.WHISPER_CPP_PATH,
    app.isPackaged ? join(process.resourcesPath, 'resources', 'whisper', 'whisper-cli.exe') : undefined,
    app.isPackaged ? join(process.resourcesPath, 'resources', 'whisper', 'main.exe') : undefined,
    join(process.cwd(), 'resources', 'whisper', 'whisper-cli.exe'),
    join(process.cwd(), 'resources', 'whisper', 'main.exe')
  ].filter(Boolean) as string[]

  return candidates.find((candidate) => existsSync(candidate))
}

export function resolveFasterWhisperScript(): string | undefined {
  const candidates = [
    process.env.FASTER_WHISPER_SCRIPT_PATH,
    app.isPackaged ? join(process.resourcesPath, 'resources', 'asr', 'transcribe_faster_whisper.py') : undefined,
    join(process.cwd(), 'backend', 'asr', 'transcribe_faster_whisper.py')
  ].filter(Boolean) as string[]

  return candidates.find((candidate) => existsSync(candidate))
}

export function getModelsDir(): string {
  return join(app.getPath('userData'), 'models')
}

function resolveBinaryPath(envName: string, packagedParts: string[], fallback: () => string): string {
  const envPath = process.env[envName]
  if (envPath && existsSync(envPath)) {
    return envPath
  }

  if (app.isPackaged) {
    const packagedPath = join(process.resourcesPath, ...packagedParts)
    if (existsSync(packagedPath)) {
      return packagedPath
    }

    throw new Error(`Packaged ${envName} executable not found at ${packagedPath}`)
  }

  return fallback()
}
