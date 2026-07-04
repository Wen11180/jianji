import { access, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = process.env.RELEASE_APP_DIR ?? join(process.cwd(), 'release', 'win-unpacked')

export interface ReleaseArtifactPaths {
  app: string
  ffmpeg: string
  ffprobe: string
  fasterWhisperScript: string
  whisperCli: string
  whisperDll: string
  ggmlDll: string
  ggmlBaseDll: string
  ggmlCpuDll: string
  whisperReadme: string
}

export interface ReleaseFileVerificationResult {
  checked: string[]
}

export function buildReleaseArtifactPaths(targetAppDir = appDir): ReleaseArtifactPaths {
  return {
    app: join(targetAppDir, '自动剪辑工具.exe'),
    ffmpeg: join(targetAppDir, 'resources', 'resources', 'ffmpeg', 'ffmpeg.exe'),
    ffprobe: join(targetAppDir, 'resources', 'resources', 'ffmpeg', 'ffprobe.exe'),
    fasterWhisperScript: join(targetAppDir, 'resources', 'resources', 'asr', 'transcribe_faster_whisper.py'),
    whisperCli: join(targetAppDir, 'resources', 'resources', 'whisper', 'whisper-cli.exe'),
    whisperDll: join(targetAppDir, 'resources', 'resources', 'whisper', 'whisper.dll'),
    ggmlDll: join(targetAppDir, 'resources', 'resources', 'whisper', 'ggml.dll'),
    ggmlBaseDll: join(targetAppDir, 'resources', 'resources', 'whisper', 'ggml-base.dll'),
    ggmlCpuDll: join(targetAppDir, 'resources', 'resources', 'whisper', 'ggml-cpu.dll'),
    whisperReadme: join(targetAppDir, 'resources', 'resources', 'whisper', 'README.md')
  }
}

const artifactPaths = buildReleaseArtifactPaths()

export async function verifyRequiredReleaseFiles(paths: ReleaseArtifactPaths): Promise<ReleaseFileVerificationResult> {
  const checked = Object.values(paths)
  await Promise.all(checked.map((path) => assertFile(path)))

  return { checked }
}

async function verifyReleaseArtifacts(paths: ReleaseArtifactPaths = artifactPaths): Promise<void> {
  await verifyRequiredReleaseFiles(paths)
  await assertExecutableVersion(paths.ffmpeg)
  await assertExecutableVersion(paths.ffprobe)
}

async function main(): Promise<void> {
  await verifyReleaseArtifacts()

  console.log('Release artifacts verified')
}

async function assertFile(path: string): Promise<void> {
  await access(path)
  const info = await stat(path)
  if (!info.isFile() || info.size <= 0) {
    throw new Error(`Release artifact is empty or not a file: ${path}`)
  }
}

async function assertExecutableVersion(path: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(path, ['-version'], { stdio: 'ignore' })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`Executable version check failed for ${path} with exit code ${code}`))
    })
  })
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && currentFile === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
