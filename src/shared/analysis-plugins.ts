import type { MediaKind } from './types'

export type AnalysisStage = 'ingest' | 'analysis' | 'recommendation' | 'render'

export interface AnalysisModule {
  id: string
  displayName: string
  stage: AnalysisStage
  inputKinds: MediaKind[]
  outputKeys: string[]
  enabledByDefault: boolean
}

export type AnalysisModuleToggles = Record<string, boolean>

const STAGE_ORDER: Record<AnalysisStage, number> = {
  ingest: 0,
  analysis: 1,
  recommendation: 2,
  render: 3
}

export const builtInAnalysisModules: AnalysisModule[] = [
  {
    id: 'silence',
    displayName: '静音检测',
    stage: 'analysis',
    inputKinds: ['video', 'audio'],
    outputKeys: ['silenceRanges'],
    enabledByDefault: true
  },
  {
    id: 'scene-boundaries',
    displayName: '场景边界检测',
    stage: 'analysis',
    inputKinds: ['video'],
    outputKeys: ['sceneBoundaries'],
    enabledByDefault: true
  },
  {
    id: 'visual-quality',
    displayName: '画质评分',
    stage: 'analysis',
    inputKinds: ['video'],
    outputKeys: ['visualQuality'],
    enabledByDefault: true
  },
  {
    id: 'vlog-grouping',
    displayName: 'Vlog 素材分组',
    stage: 'analysis',
    inputKinds: ['video', 'image'],
    outputKeys: ['vlogGroups'],
    enabledByDefault: true
  },
  {
    id: 'subtitle-cleanup',
    displayName: '字幕清理',
    stage: 'analysis',
    inputKinds: ['video'],
    outputKeys: ['subtitleCleanup'],
    enabledByDefault: true
  }
]

export function createAnalysisRegistry(modules: AnalysisModule[]) {
  const modulesById = new Map(modules.map((module) => [module.id, module]))

  return {
    get(id: string): AnalysisModule | undefined {
      return modulesById.get(id)
    },
    listForMedia(kind: MediaKind, toggles: AnalysisModuleToggles = {}): AnalysisModule[] {
      return modules
        .filter((module) => module.inputKinds.includes(kind))
        .filter((module) => toggles[module.id] ?? module.enabledByDefault)
        .sort((left, right) => STAGE_ORDER[left.stage] - STAGE_ORDER[right.stage])
    }
  }
}
