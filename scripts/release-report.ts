import { access, readdir, readFile, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildAsrReleaseStrategy, type AsrReleaseStrategy } from './asr-release-strategy'
import { detectReleaseBlockers, type ReleaseBlockerResult } from './release-blockers'

export type SigningStatus = 'signed' | 'not-signed' | 'unknown'

export interface ReleaseReportOptions {
  workspaceDir?: string
}

export interface ReleaseReport {
  generatedAt: string
  package: {
    name: string
    version: string
  }
  packagedApp: {
    path: string
    exists: boolean
    size?: number
    modifiedAt?: string
  }
  installer: {
    exists: boolean
    name?: string
    path?: string
    size?: number
    modifiedAt?: string
  }
  signing: {
    status: SigningStatus
    checkedPath?: string
  }
  releaseBlockers: ReleaseBlockerResult
  asrReleaseStrategy: AsrReleaseStrategy
  knownBlockers: string[]
}

export async function buildReleaseReport(options: ReleaseReportOptions = {}): Promise<ReleaseReport> {
  const workspaceDir = options.workspaceDir ?? process.cwd()
  const packageJson = JSON.parse(await readFile(join(workspaceDir, 'package.json'), 'utf8')) as { name?: string; version?: string }
  const appPath = join(workspaceDir, 'release', 'win-unpacked', '自动剪辑工具.exe')
  const packagedApp = await optionalFileInfo(appPath)
  const installer = await findInstaller(join(workspaceDir, 'release'))
  const signingPath = installer.path ?? appPath
  const releaseBlockers = await detectReleaseBlockers({ projectRoot: workspaceDir })
  const asrReleaseStrategy = await buildAsrReleaseStrategy({ workspaceDir })

  return {
    generatedAt: new Date().toISOString(),
    package: {
      name: packageJson.name ?? 'unknown',
      version: packageJson.version ?? 'unknown'
    },
    packagedApp: {
      path: appPath,
      exists: packagedApp.exists,
      ...(packagedApp.size !== undefined ? { size: packagedApp.size } : {}),
      ...(packagedApp.modifiedAt ? { modifiedAt: packagedApp.modifiedAt } : {})
    },
    installer,
    signing: {
      status: getSigningStatus(signingPath),
      checkedPath: signingPath
    },
    releaseBlockers,
    asrReleaseStrategy,
    knownBlockers: buildKnownBlockers(releaseBlockers, asrReleaseStrategy)
  }
}

function buildKnownBlockers(
  releaseBlockers: ReleaseBlockerResult,
  asrReleaseStrategy: AsrReleaseStrategy
): string[] {
  const blockers: string[] = []

  if (releaseBlockers.blockers.some((blocker) => blocker.id.endsWith('-signing'))) {
    blockers.push('windows-code-signing')
  }

  if (releaseBlockers.blockers.some((blocker) => blocker.id === 'electron-builder-icon-config' || blocker.id === 'icon-file-exists')) {
    blockers.push('final-app-icon')
  }

  if (asrReleaseStrategy.releaseDecision === 'blocked') {
    blockers.push('asr-model-delivery-strategy')
  }

  return blockers
}

async function optionalFileInfo(path: string): Promise<{ exists: boolean; size?: number; modifiedAt?: string }> {
  try {
    await access(path)
    const info = await stat(path)
    if (!info.isFile()) {
      return { exists: false }
    }

    return {
      exists: true,
      size: info.size,
      modifiedAt: info.mtime.toISOString()
    }
  } catch {
    return { exists: false }
  }
}

async function findInstaller(releaseDir: string): Promise<ReleaseReport['installer']> {
  try {
    const entries = await readdir(releaseDir)
    const name = entries
      .filter((entry) => entry.endsWith('.exe') && entry.includes('Setup'))
      .sort()
      .at(-1)

    if (!name) {
      return { exists: false }
    }

    const path = join(releaseDir, name)
    const info = await stat(path)
    return {
      exists: true,
      name,
      path,
      size: info.size,
      modifiedAt: info.mtime.toISOString()
    }
  } catch {
    return { exists: false }
  }
}

function getSigningStatus(path: string): SigningStatus {
  if (process.platform !== 'win32') {
    return 'unknown'
  }

  const result = spawnSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `(Get-AuthenticodeSignature -LiteralPath '${path.replace(/'/g, "''")}').Status`
  ], { encoding: 'utf8' })

  if (result.status !== 0) {
    return 'unknown'
  }

  const status = result.stdout.trim()
  if (status === 'Valid') {
    return 'signed'
  }
  if (status === 'NotSigned') {
    return 'not-signed'
  }

  return 'unknown'
}

async function main(): Promise<void> {
  const report = await buildReleaseReport(readCliOptions(process.argv.slice(2)))
  console.log(JSON.stringify(report, null, 2))
}

function readCliOptions(args: string[]): ReleaseReportOptions {
  const options: ReleaseReportOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--workspace-dir') {
      options.workspaceDir = resolve(args[++index] ?? '')
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && currentFile === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
