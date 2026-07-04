import { access, readFile, readdir, stat } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

type FileProbe = {
  name: string
  path: string
  exists: boolean
}

type RuntimeStatus = 'present' | 'partial' | 'missing'
type FasterWhisperStatus = 'script-only' | 'missing'
type DecisionStatus = 'blocker' | 'decision'
type ReleaseDecision = 'ready' | 'blocked'

export interface AsrReleaseStrategyOptions {
  workspaceDir?: string
  packagedAppDir?: string
  generatedAt?: string
}

export interface AsrReleaseStrategy {
  strategyVersion: 1
  generatedAt: string
  package: {
    name: string
    version: string
  }
  inspectedPaths: {
    workspaceDir: string
    packagedAppDir: string
    packagedResourcesDir: string
  }
  engines: {
    whisperCpp: {
      capability: string
      runtime: {
        status: RuntimeStatus
        files: FileProbe[]
      }
      models: {
        includedInPackage: boolean
        bundledModels: string[]
        expectedUserModelDir: string
        requiredUserAction?: string
      }
    }
    fasterWhisper: {
      capability: string
      status: FasterWhisperStatus
      script: FileProbe
      bundledPythonRuntime: false
      bundledPythonDependencies: false
      defaultModel: string
      modelDelivery: {
        includedInPackage: false
        downloadsDuringReport: false
      }
      requiredUserAction: string
    }
  }
  userDecisions: Array<{
    id: string
    status: DecisionStatus
    question: string
    recommendation: string
  }>
  blockers: string[]
  releaseDecision: ReleaseDecision
}

const whisperRuntimeFiles = [
  'whisper-cli.exe',
  'whisper.dll',
  'ggml.dll',
  'ggml-base.dll',
  'ggml-cpu.dll',
  'README.md'
]

export async function buildAsrReleaseStrategy(
  options: AsrReleaseStrategyOptions = {}
): Promise<AsrReleaseStrategy> {
  const workspaceDir = options.workspaceDir ?? process.cwd()
  const packagedAppDir = options.packagedAppDir ?? join(workspaceDir, 'release', 'win-unpacked')
  const packagedResourcesDir = join(packagedAppDir, 'resources', 'resources')
  const packageJson = await readPackageJson(workspaceDir)
  const whisperDir = join(packagedResourcesDir, 'whisper')
  const asrScriptPath = join(packagedResourcesDir, 'asr', 'transcribe_faster_whisper.py')

  const whisperFiles = await Promise.all(
    whisperRuntimeFiles.map((name) => probeFile(join(whisperDir, name), name))
  )
  const bundledModels = await listBundledWhisperModels(whisperDir)
  const fasterWhisperScript = await probeFile(asrScriptPath, 'transcribe_faster_whisper.py')
  const blockers = buildBlockers(whisperFiles, bundledModels, fasterWhisperScript)

  return {
    strategyVersion: 1,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    package: packageJson,
    inspectedPaths: {
      workspaceDir,
      packagedAppDir,
      packagedResourcesDir
    },
    engines: {
      whisperCpp: {
        capability: 'Local whisper.cpp transcription is packaged as Windows binaries, but it requires a ggml model file before it can transcribe.',
        runtime: {
          status: getRuntimeStatus(whisperFiles),
          files: whisperFiles
        },
        models: {
          includedInPackage: bundledModels.length > 0,
          bundledModels,
          expectedUserModelDir: '%APPDATA%/auto-video-editor/models',
          ...(bundledModels.length === 0
            ? { requiredUserAction: 'Provide a ggml Whisper model, such as ggml-base.bin or ggml-small.bin, before local ASR is ready.' }
            : {})
        }
      },
      fasterWhisper: {
        capability: 'faster-whisper is available as a packaged Python bridge script for higher-quality ASR when the user supplies the runtime.',
        status: fasterWhisperScript.exists ? 'script-only' : 'missing',
        script: fasterWhisperScript,
        bundledPythonRuntime: false,
        bundledPythonDependencies: false,
        defaultModel: 'medium',
        modelDelivery: {
          includedInPackage: false,
          downloadsDuringReport: false
        },
        requiredUserAction: 'Install Python plus faster-whisper, then provide an accessible model name/path or pre-warmed model cache; this report never downloads models.'
      }
    },
    userDecisions: buildUserDecisions(bundledModels, fasterWhisperScript),
    blockers,
    releaseDecision: blockers.length > 0 ? 'blocked' : 'ready'
  }
}

async function readPackageJson(workspaceDir: string): Promise<AsrReleaseStrategy['package']> {
  try {
    const value = JSON.parse(await readFile(join(workspaceDir, 'package.json'), 'utf8')) as {
      name?: unknown
      version?: unknown
    }

    return {
      name: typeof value.name === 'string' ? value.name : 'unknown',
      version: typeof value.version === 'string' ? value.version : 'unknown'
    }
  } catch {
    return { name: 'unknown', version: 'unknown' }
  }
}

async function probeFile(path: string, name = basename(path)): Promise<FileProbe> {
  try {
    await access(path)
    const info = await stat(path)
    return { name, path, exists: info.isFile() && info.size > 0 }
  } catch {
    return { name, path, exists: false }
  }
}

async function listBundledWhisperModels(whisperDir: string): Promise<string[]> {
  try {
    const entries = await readdir(whisperDir)
    const models: string[] = []

    for (const entry of entries) {
      if (!isWhisperModelName(entry)) {
        continue
      }

      const info = await stat(join(whisperDir, entry))
      if (info.isFile() && info.size > 0) {
        models.push(entry)
      }
    }

    return models.sort()
  } catch {
    return []
  }
}

function isWhisperModelName(name: string): boolean {
  return /^ggml-.+\.bin$/iu.test(name) || /\.gguf$/iu.test(name)
}

function getRuntimeStatus(files: FileProbe[]): RuntimeStatus {
  const existing = files.filter((file) => file.exists).length
  if (existing === files.length) {
    return 'present'
  }
  if (existing === 0) {
    return 'missing'
  }
  return 'partial'
}

function buildBlockers(
  whisperFiles: FileProbe[],
  bundledModels: string[],
  fasterWhisperScript: FileProbe
): string[] {
  const blockers: string[] = []

  if (getRuntimeStatus(whisperFiles) !== 'present') {
    blockers.push('asr-whisper-cpp-runtime-incomplete')
  }
  if (bundledModels.length === 0) {
    blockers.push('asr-whisper-model-not-bundled')
  }
  if (!fasterWhisperScript.exists) {
    blockers.push('asr-faster-whisper-script-not-bundled')
  }
  blockers.push('asr-faster-whisper-runtime-not-bundled')

  return blockers
}

function buildUserDecisions(
  bundledModels: string[],
  fasterWhisperScript: FileProbe
): AsrReleaseStrategy['userDecisions'] {
  return [
    {
      id: 'asr-model-delivery',
      status: bundledModels.length === 0 ? 'blocker' : 'decision',
      question: 'Will release ship a Whisper model, or require users to place/download one separately?',
      recommendation: bundledModels.length === 0
        ? 'Choose and document model delivery before calling ASR release-ready.'
        : `Packaged model detected: ${bundledModels.join(', ')}. Confirm size, license, and quality target.`
    },
    {
      id: 'faster-whisper-delivery',
      status: 'decision',
      question: 'Is faster-whisper an advanced external runtime or a fully bundled offline runtime?',
      recommendation: fasterWhisperScript.exists
        ? 'Current package ships only the bridge script; keep it documented as user-supplied Python/faster-whisper unless a dedicated bundling task is added.'
        : 'Package the bridge script before advertising faster-whisper support.'
    }
  ]
}

function readCliOptions(args: string[]): AsrReleaseStrategyOptions {
  const options: AsrReleaseStrategyOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--workspace-dir') {
      options.workspaceDir = resolve(args[++index] ?? '')
    } else if (arg === '--packaged-app-dir') {
      options.packagedAppDir = resolve(args[++index] ?? '')
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

async function main(): Promise<void> {
  const report = await buildAsrReleaseStrategy(readCliOptions(process.argv.slice(2)))
  console.log(JSON.stringify(report, null, 2))
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && currentFile === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
