export type MigrationRiskLevel = 'low' | 'medium' | 'high'
export type MigrationResourceStatus = 'present' | 'missing'

export interface MigrationPlanInput {
  projectVersion: number
  currentVersion?: number
  resourcePaths: string[]
  missingPaths: string[]
}

export interface MigrationResource {
  path: string
  status: MigrationResourceStatus
}

export type MigrationAction =
  | { kind: 'backup-project'; label: string; priority: number }
  | { kind: 'import-project'; label: string; priority: number }
  | { kind: 'locate-missing-resource'; label: string; path: string; priority: number }
  | { kind: 'review-project'; label: string; priority: number }

export interface MigrationPlan {
  projectVersion: number
  currentVersion: number
  riskLevel: MigrationRiskLevel
  canAutoImport: boolean
  resources: MigrationResource[]
  reasons: string[]
  actions: MigrationAction[]
}

const DEFAULT_CURRENT_VERSION = 2

export function buildMigrationPlan(input: MigrationPlanInput): MigrationPlan {
  const currentVersion = input.currentVersion ?? DEFAULT_CURRENT_VERSION
  const missingKeys = new Set(input.missingPaths.map(pathKey))
  const resources = uniquePaths(input.resourcePaths).map((path) => ({
    path,
    status: missingKeys.has(pathKey(path)) ? 'missing' as const : 'present' as const
  }))
  const missingResources = resources.filter((resource) => resource.status === 'missing')
  const isOlderVersion = input.projectVersion < currentVersion
  const isFutureVersion = input.projectVersion > currentVersion
  const reasons = buildReasons(input.projectVersion, currentVersion, missingResources.length, isOlderVersion, isFutureVersion)
  const riskLevel = resolveRiskLevel(missingResources.length, isOlderVersion, isFutureVersion)
  const canAutoImport = missingResources.length === 0 && !isFutureVersion

  return {
    projectVersion: input.projectVersion,
    currentVersion,
    riskLevel,
    canAutoImport,
    resources,
    reasons,
    actions: buildActions(missingResources, isOlderVersion, isFutureVersion)
  }
}

function buildReasons(
  projectVersion: number,
  currentVersion: number,
  missingCount: number,
  isOlderVersion: boolean,
  isFutureVersion: boolean
): string[] {
  const reasons: string[] = []

  if (missingCount > 0) {
    reasons.push(`缺失 ${missingCount} 个素材文件，迁移前需要重新定位`)
  }
  if (isOlderVersion) {
    reasons.push(`项目版本 ${projectVersion} 低于当前版本 ${currentVersion}，需要兼容迁移`)
  }
  if (isFutureVersion) {
    reasons.push(`项目版本 ${projectVersion} 高于当前版本 ${currentVersion}，需要升级应用后再导入`)
  }

  return reasons
}

function resolveRiskLevel(
  missingCount: number,
  isOlderVersion: boolean,
  isFutureVersion: boolean
): MigrationRiskLevel {
  if (missingCount > 0 || isFutureVersion) {
    return 'high'
  }

  return isOlderVersion ? 'medium' : 'low'
}

function buildActions(
  missingResources: MigrationResource[],
  isOlderVersion: boolean,
  isFutureVersion: boolean
): MigrationAction[] {
  const actions: MigrationAction[] = []

  for (const resource of missingResources) {
    actions.push({
      kind: 'locate-missing-resource',
      label: `重新定位素材：${fileName(resource.path)}`,
      path: resource.path,
      priority: actions.length + 1
    })
  }

  if (missingResources.length > 0) {
    if (isOlderVersion) {
      actions.push({ kind: 'backup-project', label: '先备份旧项目文件', priority: actions.length + 1 })
    }
    actions.push({
      kind: 'review-project',
      label: '补齐素材后再导入并检查时间线',
      priority: actions.length + 1
    })
    return actions
  }

  if (isFutureVersion) {
    return [{ kind: 'review-project', label: '升级应用后再导入项目', priority: 1 }]
  }

  if (isOlderVersion) {
    return [
      { kind: 'backup-project', label: '先备份旧项目文件', priority: 1 },
      { kind: 'import-project', label: '导入并迁移项目', priority: 2 },
      { kind: 'review-project', label: '迁移后检查时间线和素材链接', priority: 3 }
    ]
  }

  return [{ kind: 'import-project', label: '导入项目', priority: 1 }]
}

function uniquePaths(paths: string[]): string[] {
  const seen = new Set<string>()
  const unique: string[] = []

  for (const path of paths) {
    const key = pathKey(path)
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    unique.push(path)
  }

  return unique
}

function pathKey(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase()
}

function fileName(path: string): string {
  return path.replace(/\\/g, '/').split('/').at(-1) ?? path
}
