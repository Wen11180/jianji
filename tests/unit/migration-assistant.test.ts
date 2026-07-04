import { describe, expect, it } from 'vitest'
import { buildMigrationPlan } from '@shared/migration-assistant'

describe('migration assistant', () => {
  it('returns a low-risk import plan when the project version is current and every resource is present', () => {
    const plan = buildMigrationPlan({
      projectVersion: 2,
      currentVersion: 2,
      resourcePaths: ['C:/shoot/a.mp4', 'C:/shoot/b.wav'],
      missingPaths: []
    })

    expect(plan.riskLevel).toBe('low')
    expect(plan.canAutoImport).toBe(true)
    expect(plan.resources).toEqual([
      { path: 'C:/shoot/a.mp4', status: 'present' },
      { path: 'C:/shoot/b.wav', status: 'present' }
    ])
    expect(plan.actions).toEqual([
      { kind: 'import-project', label: '导入项目', priority: 1 }
    ])
  })

  it('raises version-only migrations to medium risk and asks the user to back up and review', () => {
    const plan = buildMigrationPlan({
      projectVersion: 1,
      currentVersion: 2,
      resourcePaths: ['C:/legacy/clip.mp4'],
      missingPaths: []
    })

    expect(plan.riskLevel).toBe('medium')
    expect(plan.canAutoImport).toBe(true)
    expect(plan.reasons).toEqual(['项目版本 1 低于当前版本 2，需要兼容迁移'])
    expect(plan.actions).toEqual([
      { kind: 'backup-project', label: '先备份旧项目文件', priority: 1 },
      { kind: 'import-project', label: '导入并迁移项目', priority: 2 },
      { kind: 'review-project', label: '迁移后检查时间线和素材链接', priority: 3 }
    ])
  })

  it('blocks auto import and returns locate actions when required resources are missing', () => {
    const plan = buildMigrationPlan({
      projectVersion: 1,
      currentVersion: 2,
      resourcePaths: ['C:/legacy/a.mp4', 'C:/legacy/b.mp4'],
      missingPaths: ['C:/legacy/b.mp4']
    })

    expect(plan.riskLevel).toBe('high')
    expect(plan.canAutoImport).toBe(false)
    expect(plan.resources).toEqual([
      { path: 'C:/legacy/a.mp4', status: 'present' },
      { path: 'C:/legacy/b.mp4', status: 'missing' }
    ])
    expect(plan.reasons).toEqual([
      '缺失 1 个素材文件，迁移前需要重新定位',
      '项目版本 1 低于当前版本 2，需要兼容迁移'
    ])
    expect(plan.actions).toEqual([
      { kind: 'locate-missing-resource', label: '重新定位素材：b.mp4', path: 'C:/legacy/b.mp4', priority: 1 },
      { kind: 'backup-project', label: '先备份旧项目文件', priority: 2 },
      { kind: 'review-project', label: '补齐素材后再导入并检查时间线', priority: 3 }
    ])
  })

  it('deduplicates resources and matches missing paths after slash normalization', () => {
    const plan = buildMigrationPlan({
      projectVersion: 2,
      currentVersion: 2,
      resourcePaths: ['C:/clips/take.mov', 'C:\\clips\\take.mov', 'C:/clips/cover.png'],
      missingPaths: ['C:\\clips\\take.mov']
    })

    expect(plan.resources).toEqual([
      { path: 'C:/clips/take.mov', status: 'missing' },
      { path: 'C:/clips/cover.png', status: 'present' }
    ])
    expect(plan.reasons).toEqual(['缺失 1 个素材文件，迁移前需要重新定位'])
  })
})
