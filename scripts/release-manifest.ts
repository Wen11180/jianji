import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface ReleaseManifestOptions {
  workspaceDir?: string
  generatedAt?: Date
}

export interface WriteReleaseManifestOptions extends ReleaseManifestOptions {
  outPath: string
}

export interface ReleaseManifestArtifact {
  name: string
  path: string
  sha256: string
  size: number
  mtime: string
}

export interface ReleaseManifest {
  generatedAt: string
  package: {
    name: string
    version: string
  }
  artifacts: {
    installer: ReleaseManifestArtifact
    blockmap: ReleaseManifestArtifact
    winUnpackedExe: ReleaseManifestArtifact
  }
}

export async function buildReleaseManifest(options: ReleaseManifestOptions = {}): Promise<ReleaseManifest> {
  const workspaceDir = options.workspaceDir ?? process.cwd()
  const releaseDir = join(workspaceDir, 'release')
  const packageJson = JSON.parse(await readFile(join(workspaceDir, 'package.json'), 'utf8')) as {
    name?: string
    version?: string
  }
  const installerName = await findInstallerName(releaseDir)
  const blockmapName = `${installerName}.blockmap`

  return {
    generatedAt: (options.generatedAt ?? new Date()).toISOString(),
    package: {
      name: packageJson.name ?? 'unknown',
      version: packageJson.version ?? 'unknown'
    },
    artifacts: {
      installer: await artifactManifest(releaseDir, installerName),
      blockmap: await artifactManifest(releaseDir, blockmapName),
      winUnpackedExe: await artifactManifest(join(releaseDir, 'win-unpacked'), '自动剪辑工具.exe')
    }
  }
}

export async function writeReleaseManifest(options: WriteReleaseManifestOptions): Promise<ReleaseManifest> {
  const manifest = await buildReleaseManifest(options)
  await mkdir(dirname(options.outPath), { recursive: true })
  await writeFile(options.outPath, formatReleaseManifestJson(manifest))

  return manifest
}

export function formatReleaseManifestJson(manifest: ReleaseManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`
}

async function findInstallerName(releaseDir: string): Promise<string> {
  const entries = await readdir(releaseDir)
  const installerName = entries
    .filter((name) => name.endsWith('.exe') && name.includes('Setup'))
    .sort()
    .at(-1)

  if (!installerName) {
    throw new Error(`No NSIS installer was found in ${releaseDir}`)
  }

  return installerName
}

async function artifactManifest(parentDir: string, name: string): Promise<ReleaseManifestArtifact> {
  const path = join(parentDir, name)
  const info = await stat(path)

  if (!info.isFile()) {
    throw new Error(`Release manifest artifact is not a file: ${path}`)
  }

  return {
    name,
    path,
    sha256: await sha256File(path),
    size: info.size,
    mtime: info.mtime.toISOString()
  }
}

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256')

  await new Promise<void>((resolvePromise, reject) => {
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolvePromise)
  })

  return hash.digest('hex')
}

async function main(): Promise<void> {
  const options = readCliOptions(process.argv.slice(2))
  const outPath = options.outPath
  const manifest = outPath
    ? await writeReleaseManifest({ ...options, outPath })
    : await buildReleaseManifest(options)

  if (!outPath) {
    console.log(formatReleaseManifestJson(manifest).trimEnd())
  }
}

function readCliOptions(args: string[]): ReleaseManifestOptions & { outPath?: string } {
  const options: ReleaseManifestOptions & { outPath?: string } = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--workspace-dir') {
      options.workspaceDir = resolve(args[++index] ?? '')
    } else if (arg === '--out') {
      options.outPath = resolve(args[++index] ?? '')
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
