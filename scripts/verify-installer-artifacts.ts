import { readdir, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface InstallerArtifactInfo {
  name: string
  path: string
  size: number
  modifiedAt: string
}

export interface InstallerVerificationOptions {
  releaseDir?: string
  minInstallerBytes?: number
  minModifiedAt?: Date
}

export interface InstallerVerificationResult {
  ok: boolean
  installer: InstallerArtifactInfo
  blockmap?: InstallerArtifactInfo
  issues: string[]
}

export async function verifyInstallerArtifacts(
  options: InstallerVerificationOptions = {}
): Promise<InstallerVerificationResult> {
  const releaseDir = options.releaseDir ?? join(process.cwd(), 'release')
  const minInstallerBytes = options.minInstallerBytes ?? 1_000_000
  const minModifiedAt = options.minModifiedAt ?? await packagedAppModifiedAt(releaseDir)
  const entries = await readdir(releaseDir)
  const installerName = entries
    .filter((name) => name.endsWith('.exe') && name.includes('Setup'))
    .sort()
    .at(-1)

  if (!installerName) {
    throw new Error(`No NSIS installer was found in ${releaseDir}`)
  }

  const installer = await artifactInfo(releaseDir, installerName)
  const blockmapName = entries.find((name) => name === `${installerName}.blockmap`)
  const blockmap = blockmapName ? await artifactInfo(releaseDir, blockmapName) : undefined
  const issues: string[] = []

  if (installer.size < minInstallerBytes) {
    issues.push('installer is smaller than the minimum expected size')
  }
  if (installer.modifiedAt && new Date(installer.modifiedAt) < minModifiedAt) {
    issues.push('installer is older than the required build time')
  }
  if (!blockmap) {
    issues.push('installer blockmap is missing')
  }

  return {
    ok: issues.length === 0,
    installer,
    ...(blockmap ? { blockmap } : {}),
    issues
  }
}

async function artifactInfo(releaseDir: string, name: string): Promise<InstallerArtifactInfo> {
  const path = join(releaseDir, name)
  const info = await stat(path)

  if (!info.isFile()) {
    throw new Error(`Installer artifact is not a file: ${path}`)
  }

  return {
    name,
    path,
    size: info.size,
    modifiedAt: info.mtime.toISOString()
  }
}

async function packagedAppModifiedAt(releaseDir: string): Promise<Date> {
  const appPath = join(releaseDir, 'win-unpacked', '自动剪辑工具.exe')

  try {
    return (await stat(appPath)).mtime
  } catch {
    return new Date(0)
  }
}

async function main(): Promise<void> {
  const result = await verifyInstallerArtifacts(readCliOptions(process.argv.slice(2)))
  console.log(JSON.stringify(result, null, 2))

  if (!result.ok) {
    process.exitCode = 1
  }
}

function readCliOptions(args: string[]): InstallerVerificationOptions {
  const options: InstallerVerificationOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--release-dir') {
      options.releaseDir = resolve(args[++index] ?? '')
    } else if (arg === '--min-installer-bytes') {
      options.minInstallerBytes = Number(args[++index])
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
