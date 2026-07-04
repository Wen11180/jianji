import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { KnowledgeCreatorPanel } from '@renderer/components/KnowledgeCreatorPanel'
import type { KnowledgeCreatorCommand, KnowledgeCreatorVersions } from '@shared/types'

describe('KnowledgeCreatorPanel', () => {
  it('shows short and main plans with evidence and warnings', () => {
    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="ready"
        statusReasons={[]}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onGenerate={vi.fn()}
        onCommand={vi.fn()}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '知识博主精剪' })).toBeVisible()
    expect(screen.getByRole('button', { name: '短版 8 秒' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '完整版 12 秒' })).toBeVisible()

    const kept = screen.getByRole('region', { name: '保留了什么' })
    expect(within(kept).getByText('先说结论。')).toBeVisible()
    expect(within(kept).getByText('开头直接给结论')).toBeVisible()

    const shortened = screen.getByRole('region', { name: '缩短了什么' })
    expect(within(shortened).getByText('但不是所有人都适合。')).toBeVisible()
    expect(within(shortened).getByText('短版压缩时先隐藏限定条件，需要人工确认')).toBeVisible()

    expect(screen.getByText('短版缺少风险限定')).toBeVisible()
  })

  it('dispatches preview, apply, version switch, and editor exit actions', () => {
    const onPreview = vi.fn()
    const onApply = vi.fn()
    const onSwitchVersion = vi.fn()
    const onExitToEditor = vi.fn()

    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="main"
        status="ready"
        statusReasons={[]}
        onPreview={onPreview}
        onApply={onApply}
        onGenerate={vi.fn()}
        onCommand={vi.fn()}
        onSwitchVersion={onSwitchVersion}
        onExitToEditor={onExitToEditor}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '短版 8 秒' }))
    fireEvent.click(screen.getByRole('button', { name: '预览完整版' }))
    fireEvent.click(screen.getByRole('button', { name: '应用完整版到时间线' }))
    fireEvent.click(screen.getByRole('button', { name: '进入传统编辑器' }))

    expect(onSwitchVersion).toHaveBeenCalledWith('short')
    expect(onPreview).toHaveBeenCalledWith('main')
    expect(onApply).toHaveBeenCalledWith('main')
    expect(onExitToEditor).toHaveBeenCalledTimes(1)
  })

  it('blocks apply when plan status is not ready', () => {
    const onApply = vi.fn()
    const onPreview = vi.fn()

    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="stale"
        statusReasons={['素材或字幕来源已变化']}
        onPreview={onPreview}
        onApply={onApply}
        onGenerate={vi.fn()}
        onCommand={vi.fn()}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    expect(screen.getByText('素材或字幕来源已变化')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '预览短版' }))
    expect(onPreview).toHaveBeenCalledWith('short')
    expect(screen.getByRole('button', { name: '应用短版到时间线' })).toBeDisabled()
  })

  it('shows an empty state when no versions exist', () => {
    render(
      <KnowledgeCreatorPanel
        activeVersion="short"
        status="missing"
        statusReasons={['尚未生成知识博主精剪计划']}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onGenerate={vi.fn()}
        onCommand={vi.fn()}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    expect(screen.getByText('暂无知识博主精剪计划')).toBeVisible()
    expect(screen.getByRole('button', { name: '应用短版到时间线' })).toBeDisabled()
  })

  it('offers a first-draft action when no versions exist', () => {
    const onGenerate = vi.fn()

    render(
      <KnowledgeCreatorPanel
        activeVersion="short"
        status="missing"
        statusReasons={['尚未生成知识博主精剪计划']}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onGenerate={onGenerate}
        onCommand={vi.fn()}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '生成第一版草稿' }))

    expect(onGenerate).toHaveBeenCalledTimes(1)
  })

  it('dispatches fixed short-plan edit commands from fact rows', () => {
    const onCommand = vi.fn<(command: KnowledgeCreatorCommand) => void>()

    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="ready"
        statusReasons={[]}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onGenerate={vi.fn()}
        onCommand={onCommand}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '删掉这一段：先说结论。' }))
    fireEvent.click(screen.getByRole('button', { name: '这句话别删：但不是所有人都适合。' }))

    expect(onCommand).toHaveBeenCalledWith({ kind: 'remove-fact', factId: 'fact-1' })
    expect(onCommand).toHaveBeenCalledWith({ kind: 'keep-fact', factId: 'fact-3' })
  })

  it('dispatches global short-plan edit commands', () => {
    const onCommand = vi.fn<(command: KnowledgeCreatorCommand) => void>()

    render(
      <KnowledgeCreatorPanel
        versions={versions()}
        activeVersion="short"
        status="ready"
        statusReasons={[]}
        onPreview={vi.fn()}
        onApply={vi.fn()}
        onGenerate={vi.fn()}
        onCommand={onCommand}
        onSwitchVersion={vi.fn()}
        onExitToEditor={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '少删一些解释' }))
    fireEvent.click(screen.getByRole('button', { name: '再紧凑一点' }))

    expect(onCommand).toHaveBeenCalledWith({ kind: 'restore-explanation' })
    expect(onCommand).toHaveBeenCalledWith({ kind: 'tighten-short' })
  })
})

function versions(): KnowledgeCreatorVersions {
  return {
    generationId: 'gen-1',
    sourceFingerprint: 'fingerprint-1',
    algorithmVersion: 1,
    factTrunk: [
      {
        id: 'fact-1',
        cueIds: ['cue-1'],
        sourceRanges: [{ startMs: 0, endMs: 3000 }],
        sourceText: '先说结论。',
        role: 'hook',
        verification: 'transcript-grounded-unverified'
      },
      {
        id: 'fact-2',
        cueIds: ['cue-2'],
        sourceRanges: [{ startMs: 3000, endMs: 8000 }],
        sourceText: '核心方法是先看交付。',
        role: 'claim',
        verification: 'transcript-grounded-unverified'
      },
      {
        id: 'fact-3',
        cueIds: ['cue-3'],
        sourceRanges: [{ startMs: 8000, endMs: 12_000 }],
        sourceText: '但不是所有人都适合。',
        role: 'risk',
        verification: 'transcript-grounded-unverified'
      }
    ],
    mainPlan: {
      id: 'main',
      kind: 'main',
      targetDurationMs: 180_000,
      factIds: ['fact-1', 'fact-2', 'fact-3'],
      estimatedDurationMs: 12_000,
      timelineItems: []
    },
    shortPlan: {
      id: 'short',
      kind: 'short',
      targetDurationMs: 60_000,
      factIds: ['fact-1', 'fact-2'],
      estimatedDurationMs: 8000,
      timelineItems: []
    },
    evidence: [
      { factId: 'fact-1', decision: 'include', reason: '开头直接给结论', cueIds: ['cue-1'] },
      { factId: 'fact-3', decision: 'exclude', reason: '短版压缩时先隐藏限定条件，需要人工确认', cueIds: ['cue-3'] }
    ],
    warnings: [
      { severity: 'warning', scope: 'short', message: '短版缺少风险限定', cueIds: ['cue-3'] }
    ]
  }
}
