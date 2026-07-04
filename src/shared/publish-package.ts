import type { ExportHistoryItem, OutputSettings, PlatformPresetId, ProjectFile } from './types'

export type PublishPackageEntryKind =
  | 'mp4'
  | 'srt'
  | 'cover'
  | 'title-candidates'
  | 'platform-copy-placeholder'
  | 'quality-report'
  | 'decision-evidence-summary'

export type PublishPackageMissingSeverity = 'blocking' | 'warning'

export interface PublishPackageMissingItem {
  kind: PublishPackageEntryKind
  severity: PublishPackageMissingSeverity
  message: string
}

export type PublishPackageEntry =
  | PublishPackageMp4Entry
  | PublishPackageSrtEntry
  | PublishPackageCoverEntry
  | PublishPackageTitleEntry
  | PublishPackageCopyPlaceholderEntry
  | PublishPackageQualityEntry
  | PublishPackageEvidenceEntry

export interface PublishPackageMp4Entry {
  kind: 'mp4'
  id: string
  sourcePath: string
  aspectRatio: OutputSettings['aspectRatio']
  platformPresetId?: PlatformPresetId
  durationMs?: number
  createdAt: string
}

export interface PublishPackageSrtEntry {
  kind: 'srt'
  id: string
  trackIds: string[]
  cueCount: number
  plannedFilename: string
}

export interface PublishPackageCoverEntry {
  kind: 'cover'
  id: string
  frameMs: number
  plannedFilename: string
}

export interface PublishPackageTitleEntry {
  kind: 'title-candidates'
  id: string
  titles: string[]
}

export interface PublishPackageCopyPlaceholderEntry {
  kind: 'platform-copy-placeholder'
  id: string
  platformPresetId?: PlatformPresetId
  copyPlaceholder: true
  hashtagPlaceholder: true
}

export interface PublishPackageQualityEntry {
  kind: 'quality-report'
  id: string
  score: number
  grade: NonNullable<ProjectFile['smartEdit']['qualityScore']>['grade']
  issues: string[]
}

export interface PublishPackageEvidenceEntry {
  kind: 'decision-evidence-summary'
  id: string
  evidenceCount: number
  blockingWarningCount: number
  warningCount: number
  cueIds: string[]
}

export interface PublishPackageManifest {
  packageName: string
  ready: boolean
  entries: PublishPackageEntry[]
  missing: PublishPackageMissingItem[]
}

export interface BuildPublishPackageManifestOptions {
  packageName?: string
}

export function buildPublishPackageManifest(
  project: ProjectFile,
  options: BuildPublishPackageManifestOptions = {}
): PublishPackageManifest {
  const entries: PublishPackageEntry[] = []
  const missing: PublishPackageMissingItem[] = []

  addMp4Entries(entries, missing, project.exportHistory)
  addSrtEntry(entries, missing, project)
  addCoverEntry(entries, missing, project)
  addTitleEntry(entries, missing, project)
  entries.push({
    kind: 'platform-copy-placeholder',
    id: 'platform-copy-placeholder',
    platformPresetId: project.outputSettings.platformPresetId,
    copyPlaceholder: true,
    hashtagPlaceholder: true
  })
  addQualityEntry(entries, missing, project)
  addEvidenceEntry(entries, missing, project)

  return {
    packageName: options.packageName ?? project.name,
    ready: !missing.some((item) => item.severity === 'blocking'),
    entries,
    missing
  }
}

function addMp4Entries(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  exportHistory: ExportHistoryItem[]
): void {
  if (exportHistory.length === 0) {
    missing.push({
      kind: 'mp4',
      severity: 'blocking',
      message: '缺少 MP4 导出历史'
    })
    return
  }

  for (const item of exportHistory) {
    entries.push({
      kind: 'mp4',
      id: item.id,
      sourcePath: item.outputPath,
      aspectRatio: item.aspectRatio,
      platformPresetId: item.platformPresetId,
      durationMs: item.durationMs,
      createdAt: item.createdAt
    })
  }
}

function addSrtEntry(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  project: ProjectFile
): void {
  const tracks = project.subtitles.filter((track) => track.cues.length > 0)
  const cueCount = tracks.reduce((total, track) => total + track.cues.length, 0)

  if (cueCount === 0) {
    missing.push({
      kind: 'srt',
      severity: 'warning',
      message: '缺少可导出的字幕'
    })
    return
  }

  entries.push({
    kind: 'srt',
    id: 'subtitles',
    trackIds: tracks.map((track) => track.id),
    cueCount,
    plannedFilename: 'subtitles.srt'
  })
}

function addCoverEntry(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  project: ProjectFile
): void {
  if (project.smartEdit.selectedCoverFrameMs === undefined) {
    missing.push({
      kind: 'cover',
      severity: 'blocking',
      message: '缺少封面候选'
    })
    return
  }

  entries.push({
    kind: 'cover',
    id: 'cover',
    frameMs: project.smartEdit.selectedCoverFrameMs,
    plannedFilename: 'cover.jpg'
  })
}

function addTitleEntry(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  project: ProjectFile
): void {
  if (project.smartEdit.titleSuggestions.length === 0) {
    missing.push({
      kind: 'title-candidates',
      severity: 'blocking',
      message: '缺少标题候选'
    })
    return
  }

  entries.push({
    kind: 'title-candidates',
    id: 'title-candidates',
    titles: [...project.smartEdit.titleSuggestions]
  })
}

function addQualityEntry(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  project: ProjectFile
): void {
  const qualityScore = project.smartEdit.qualityScore

  if (!qualityScore) {
    missing.push({
      kind: 'quality-report',
      severity: 'warning',
      message: '缺少成片质量报告'
    })
    return
  }

  entries.push({
    kind: 'quality-report',
    id: 'quality-report',
    score: qualityScore.score,
    grade: qualityScore.grade,
    issues: [...qualityScore.issues]
  })
}

function addEvidenceEntry(
  entries: PublishPackageEntry[],
  missing: PublishPackageMissingItem[],
  project: ProjectFile
): void {
  const versions = project.knowledgeCreatorVersions

  if (!versions || versions.evidence.length === 0) {
    missing.push({
      kind: 'decision-evidence-summary',
      severity: 'warning',
      message: '缺少决策证据摘要'
    })
    return
  }

  entries.push({
    kind: 'decision-evidence-summary',
    id: 'decision-evidence-summary',
    evidenceCount: versions.evidence.length,
    blockingWarningCount: versions.warnings.filter((warning) => warning.severity === 'blocking').length,
    warningCount: versions.warnings.length,
    cueIds: uniqueCueIds(versions.evidence.flatMap((item) => item.cueIds))
  })
}

function uniqueCueIds(cueIds: string[]): string[] {
  return Array.from(new Set(cueIds))
}
