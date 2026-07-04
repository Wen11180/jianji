import { spawn } from 'node:child_process'
import { access, readdir, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

type CheckStatus = 'passed' | 'blocked' | 'skipped'

export type ReleaseBlockerId =
  | 'installer-signing'
  | 'packaged-exe-signing'
  | 'electron-builder-icon-config'
  | 'icon-file-exists'

export interface SignatureStatus {
  status: string
  signer: string | null
  statusMessage?: string
}

export interface ReleaseBlockerCheck {
  id: ReleaseBlockerId
  label: string
  status: CheckStatus
  message: string
  artifactPath?: string
  iconPath?: string
  signatureStatus?: string
  signer?: string | null
}

export interface ReleaseBlocker extends ReleaseBlockerCheck {
  status: 'blocked'
}

export interface ReleaseBlockerResult {
  ok: boolean
  blockers: ReleaseBlocker[]
  checks: ReleaseBlockerCheck[]
}

export interface ReleaseBlockerOptions {
  projectRoot?: string
  releaseDir?: string
  platform?: NodeJS.Platform
  getSignatureStatus?: (filePath: string) => Promise<SignatureStatus>
}

interface IconConfig {
  builderConfigPath: string
  iconPath: string | null
}

export async function detectReleaseBlockers(
  options: ReleaseBlockerOptions = {}
): Promise<ReleaseBlockerResult> {
  const projectRoot = options.projectRoot ?? process.cwd()
  const releaseDir = options.releaseDir ?? join(projectRoot, 'release')
  const platform = options.platform ?? process.platform
  const getSignatureStatus = options.getSignatureStatus ?? getAuthenticodeSignatureStatus
  const iconConfig = await readIconConfig(projectRoot)
  const checks: ReleaseBlockerCheck[] = []

  checks.push(await checkSigningStatus({
    id: 'installer-signing',
    label: 'installer signing status',
    artifactPath: await findInstallerPath(releaseDir),
    platform,
    getSignatureStatus
  }))
  checks.push(await checkSigningStatus({
    id: 'packaged-exe-signing',
    label: 'packaged exe signing status',
    artifactPath: join(releaseDir, 'win-unpacked', '自动剪辑工具.exe'),
    platform,
    getSignatureStatus
  }))
  checks.push(checkIconConfiguration(iconConfig))
  checks.push(await checkIconFile(iconConfig.iconPath))

  const blockers = checks.filter((check): check is ReleaseBlocker => check.status === 'blocked')

  return {
    ok: blockers.length === 0,
    blockers,
    checks
  }
}

async function checkSigningStatus(options: {
  id: Extract<ReleaseBlockerId, 'installer-signing' | 'packaged-exe-signing'>
  label: string
  artifactPath: string | null
  platform: NodeJS.Platform
  getSignatureStatus: (filePath: string) => Promise<SignatureStatus>
}): Promise<ReleaseBlockerCheck> {
  if (!options.artifactPath || !await isFile(options.artifactPath)) {
    return {
      id: options.id,
      label: options.label,
      status: 'blocked',
      message: 'artifact is missing, so signing status cannot be verified',
      ...(options.artifactPath ? { artifactPath: options.artifactPath } : {})
    }
  }

  if (options.platform !== 'win32') {
    return {
      id: options.id,
      label: options.label,
      status: 'skipped',
      message: 'signing status check is only available on Windows',
      artifactPath: options.artifactPath
    }
  }

  const signature = await options.getSignatureStatus(options.artifactPath)
  if (signature.status === 'Valid') {
    return {
      id: options.id,
      label: options.label,
      status: 'passed',
      message: 'artifact has a valid Authenticode signature',
      artifactPath: options.artifactPath,
      signatureStatus: signature.status,
      signer: signature.signer
    }
  }

  return {
    id: options.id,
    label: options.label,
    status: 'blocked',
    message: getSignatureBlockerMessage(signature),
    artifactPath: options.artifactPath,
    signatureStatus: signature.status,
    signer: signature.signer
  }
}

function getSignatureBlockerMessage(signature: SignatureStatus): string {
  if (signature.status === 'NotSigned') {
    return 'artifact is not digitally signed'
  }

  return signature.statusMessage ?? 'artifact does not have a valid Authenticode signature'
}

function checkIconConfiguration(config: IconConfig): ReleaseBlockerCheck {
  if (!config.iconPath) {
    return {
      id: 'electron-builder-icon-config',
      label: 'electron-builder.yml icon configuration',
      status: 'blocked',
      message: 'electron-builder.yml does not configure an icon'
    }
  }

  return {
    id: 'electron-builder-icon-config',
    label: 'electron-builder.yml icon configuration',
    status: 'passed',
    message: 'electron-builder.yml configures an icon',
    iconPath: config.iconPath
  }
}

async function checkIconFile(iconPath: string | null): Promise<ReleaseBlockerCheck> {
  if (!iconPath) {
    return {
      id: 'icon-file-exists',
      label: 'configured icon file exists',
      status: 'skipped',
      message: 'icon file existence was skipped because no icon is configured'
    }
  }

  if (await isFile(iconPath)) {
    return {
      id: 'icon-file-exists',
      label: 'configured icon file exists',
      status: 'passed',
      message: 'configured icon file exists',
      iconPath
    }
  }

  return {
    id: 'icon-file-exists',
    label: 'configured icon file exists',
    status: 'blocked',
    message: 'configured icon file is missing',
    iconPath
  }
}

async function findInstallerPath(releaseDir: string): Promise<string | null> {
  try {
    const entries = await readdir(releaseDir)
    const installerName = entries
      .filter((name) => name.endsWith('.exe') && name.includes('Setup'))
      .sort()
      .at(-1)

    return installerName ? join(releaseDir, installerName) : null
  } catch {
    return null
  }
}

async function readIconConfig(projectRoot: string): Promise<IconConfig> {
  const builderConfigPath = join(projectRoot, 'electron-builder.yml')

  try {
    const content = await readFile(builderConfigPath, 'utf8')
    const iconPath = readIconPathFromYaml(content)

    return {
      builderConfigPath,
      iconPath: iconPath ? resolveIconPath(projectRoot, iconPath) : null
    }
  } catch {
    return {
      builderConfigPath,
      iconPath: null
    }
  }
}

function readIconPathFromYaml(content: string): string | null {
  for (const line of content.split(/\r?\n/u)) {
    const match = line.match(/^\s*icon\s*:\s*(.+?)\s*$/u)
    const value = match?.[1]?.trim()

    if (value) {
      return value.replace(/^['"]|['"]$/gu, '')
    }
  }

  return null
}

function resolveIconPath(projectRoot: string, iconPath: string): string {
  return isAbsolute(iconPath) ? iconPath : resolve(projectRoot, iconPath)
}

async function isFile(path: string): Promise<boolean> {
  try {
    await access(path)
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

async function getAuthenticodeSignatureStatus(filePath: string): Promise<SignatureStatus> {
  try {
    const targetPath = toPowerShellSingleQuoted(filePath)
    const output = await runPowerShell([
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `$targetPath = ${targetPath}; Get-AuthenticodeSignature -LiteralPath $targetPath | Select-Object @{Name="Status";Expression={$_.Status.ToString()}},StatusMessage,@{Name="Signer";Expression={$_.SignerCertificate.Subject}} | ConvertTo-Json -Compress`
    ])
    const parsed = JSON.parse(output) as { Status?: string, StatusMessage?: string, Signer?: string | null }

    return {
      status: parsed.Status ?? 'Unknown',
      signer: parsed.Signer ?? null,
      ...(parsed.StatusMessage ? { statusMessage: parsed.StatusMessage } : {})
    }
  } catch (error) {
    return {
      status: 'Unknown',
      signer: null,
      statusMessage: error instanceof Error ? error.message : String(error)
    }
  }
}

function toPowerShellSingleQuoted(value: string): string {
  return `'${value.replace(/'/gu, "''")}'`
}

async function runPowerShell(args: string[]): Promise<string> {
  return await new Promise((resolvePromise, reject) => {
    const child = spawn('powershell.exe', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolvePromise(stdout.trim())
        return
      }

      reject(new Error(stderr.trim() || `powershell.exe exited with code ${code}`))
    })
  })
}

async function main(): Promise<void> {
  const result = await detectReleaseBlockers(readCliOptions(process.argv.slice(2)))
  console.log(JSON.stringify(result, null, 2))

  if (!result.ok) {
    process.exitCode = 1
  }
}

function readCliOptions(args: string[]): ReleaseBlockerOptions {
  const options: ReleaseBlockerOptions = {}

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--project-root') {
      options.projectRoot = resolve(args[++index] ?? '')
    } else if (arg === '--release-dir') {
      options.releaseDir = resolve(args[++index] ?? '')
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
