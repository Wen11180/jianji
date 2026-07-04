import { describe, expect, it } from 'vitest'
import { createAnalysisRegistry, builtInAnalysisModules } from '@shared/analysis-plugins'

describe('analysis plugin registry', () => {
  it('exposes built-in analysis modules in pipeline order', () => {
    const registry = createAnalysisRegistry(builtInAnalysisModules)

    expect(registry.listForMedia('video').map((module) => module.id)).toEqual([
      'silence',
      'scene-boundaries',
      'visual-quality',
      'vlog-grouping',
      'subtitle-cleanup'
    ])
  })

  it('allows a module to be disabled without removing the plugin definition', () => {
    const registry = createAnalysisRegistry(builtInAnalysisModules)

    expect(registry.listForMedia('video', { 'scene-boundaries': false }).map((module) => module.id)).not.toContain('scene-boundaries')
    expect(registry.get('scene-boundaries')?.displayName).toBe('场景边界检测')
  })

  it('accepts external analysis modules after built-ins', () => {
    const registry = createAnalysisRegistry([
      ...builtInAnalysisModules,
      {
        id: 'brand-safety',
        displayName: '品牌安全检查',
        stage: 'analysis',
        inputKinds: ['video'],
        outputKeys: ['brandSafety'],
        enabledByDefault: true
      }
    ])

    expect(registry.listForMedia('video').at(-1)?.id).toBe('brand-safety')
  })
})
