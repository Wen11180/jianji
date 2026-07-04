import type {
  KnowledgeCreatorCommand,
  KnowledgeCreatorFactCommandKind,
  KnowledgeCreatorFact,
  KnowledgeCreatorVersionKind,
  KnowledgeCreatorVersions
} from '@shared/types'

interface KnowledgeCreatorPanelProps {
  versions?: KnowledgeCreatorVersions
  activeVersion: KnowledgeCreatorVersionKind
  status: 'ready' | 'missing' | 'stale' | 'invalid'
  statusReasons: string[]
  onPreview: (kind: KnowledgeCreatorVersionKind) => void
  onApply: (kind: KnowledgeCreatorVersionKind) => void
  onGenerate: () => void
  onCommand: (command: KnowledgeCreatorCommand) => void
  onSwitchVersion: (kind: KnowledgeCreatorVersionKind) => void
  onExitToEditor: () => void
}

export function KnowledgeCreatorPanel(props: KnowledgeCreatorPanelProps): JSX.Element {
  const activePlan = props.versions
    ? props.activeVersion === 'short' ? props.versions.shortPlan : props.versions.mainPlan
    : undefined
  const activeFactIds = new Set(activePlan?.factIds ?? [])
  const activeFacts = props.versions?.factTrunk.filter((fact) => activeFactIds.has(fact.id)) ?? []
  const removedFacts = props.versions?.factTrunk.filter((fact) => !activeFactIds.has(fact.id)) ?? []
  const canPreviewPlan = Boolean(activePlan)
  const canApplyPlan = props.status === 'ready' && Boolean(activePlan)
  const canEditShortPlan = props.activeVersion === 'short' && props.status === 'ready'

  return (
    <section className="custom-scrollbar flex max-h-96 min-h-0 flex-col overflow-auto border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <header className="border-b border-[var(--ui-border-subtle)] p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">知识博主精剪</h2>
          <button
            type="button"
            onClick={props.onExitToEditor}
            className="h-7 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[11px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]"
          >
            进入传统编辑器
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1">
          <VersionButton
            kind="short"
            label="短版"
            active={props.activeVersion === 'short'}
            durationMs={props.versions?.shortPlan.estimatedDurationMs ?? 0}
            onClick={props.onSwitchVersion}
          />
          <VersionButton
            kind="main"
            label="完整版"
            active={props.activeVersion === 'main'}
            durationMs={props.versions?.mainPlan.estimatedDurationMs ?? 0}
            onClick={props.onSwitchVersion}
          />
        </div>
      </header>

      {props.statusReasons.length > 0 ? (
        <section className="border-b border-[var(--ui-border-subtle)] p-3">
          {props.statusReasons.map((reason) => (
            <p key={reason} className="text-[12px] font-medium text-[var(--ui-danger,#ef4444)]">{reason}</p>
          ))}
        </section>
      ) : null}

      {!props.versions || !activePlan ? (
        <section className="p-3 text-center">
          <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">暂无知识博主精剪计划</p>
          <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">导入素材并生成字幕后，再生成短版和完整版。</p>
          <button
            type="button"
            onClick={props.onGenerate}
            className="mt-3 h-8 rounded-[4px] bg-[var(--ui-accent)] px-3 text-[12px] font-medium text-[var(--ui-on-accent)] hover:brightness-110"
          >
            生成第一版草稿
          </button>
        </section>
      ) : (
        <>
          {canEditShortPlan ? (
            <section className="grid grid-cols-2 gap-2 border-t border-[var(--ui-border-subtle)] p-3">
              <button
                type="button"
                onClick={() => props.onCommand({ kind: 'restore-explanation' })}
                className="h-8 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] font-medium text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)]"
              >
                少删一些解释
              </button>
              <button
                type="button"
                onClick={() => props.onCommand({ kind: 'tighten-short' })}
                className="h-8 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] font-medium text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)]"
              >
                再紧凑一点
              </button>
            </section>
          ) : null}

          <PanelSection title="保留了什么">
            <FactList
              facts={activeFacts}
              versions={props.versions}
              commandKind={canEditShortPlan ? 'remove-fact' : undefined}
              commandLabel="删掉这一段"
              onCommand={props.onCommand}
            />
          </PanelSection>

          <PanelSection title="缩短了什么">
            <FactList
              facts={removedFacts}
              versions={props.versions}
              emptyText="当前版本没有额外删除的事实单元"
              commandKind={canEditShortPlan ? 'keep-fact' : undefined}
              commandLabel="这句话别删"
              onCommand={props.onCommand}
            />
          </PanelSection>

          <PanelSection title="建议你看一下">
            {props.versions.warnings.length === 0 ? (
              <p className="text-[12px] text-[var(--ui-text-muted)]">暂无风险提示</p>
            ) : (
              <div className="space-y-1">
                {props.versions.warnings.map((warning, index) => (
                  <div key={`${warning.scope}-${warning.message}-${index}`} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{warning.message}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--ui-text-muted)]">
                      {warning.scope} / {warning.severity}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PanelSection>
        </>
      )}

      <section className="flex gap-2 border-t border-[var(--ui-border-subtle)] p-3">
        <button
          type="button"
          onClick={() => props.onPreview(props.activeVersion)}
          disabled={!canPreviewPlan}
          className="h-8 flex-1 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] font-medium text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          预览{versionLabel(props.activeVersion)}
        </button>
        <button
          type="button"
          onClick={() => props.onApply(props.activeVersion)}
          disabled={!canApplyPlan}
          className="h-8 flex-1 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[12px] font-medium text-[var(--ui-on-accent)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          应用{versionLabel(props.activeVersion)}到时间线
        </button>
      </section>
    </section>
  )
}

function VersionButton(props: {
  kind: KnowledgeCreatorVersionKind
  label: string
  active: boolean
  durationMs: number
  onClick: (kind: KnowledgeCreatorVersionKind) => void
}): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={() => props.onClick(props.kind)}
      className={[
        'h-8 rounded-[4px] border px-2 text-[12px] font-medium',
        props.active
          ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
          : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]'
      ].join(' ')}
    >
      {props.label} {formatCompactDuration(props.durationMs)}
    </button>
  )
}

function PanelSection(props: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section aria-label={props.title} className="border-t border-[var(--ui-border-subtle)] p-3">
      <h3 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">{props.title}</h3>
      {props.children}
    </section>
  )
}

function FactList(props: {
  facts: KnowledgeCreatorFact[]
  versions: KnowledgeCreatorVersions
  emptyText?: string
  commandKind?: KnowledgeCreatorFactCommandKind
  commandLabel?: string
  onCommand: (command: KnowledgeCreatorCommand) => void
}): JSX.Element {
  if (props.facts.length === 0) {
    return <p className="text-[12px] text-[var(--ui-text-muted)]">{props.emptyText ?? '暂无内容'}</p>
  }

  return (
    <div className="space-y-1">
      {props.facts.map((fact) => {
        const evidence = props.versions.evidence.filter((item) => item.factId === fact.id)
        return (
          <div key={fact.id} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 flex-1 text-[12px] leading-5 text-[var(--ui-text-primary)]">{fact.sourceText}</p>
              {props.commandKind && props.commandLabel ? (
                <button
                  type="button"
                  aria-label={`${props.commandLabel}：${fact.sourceText}`}
                  onClick={() => props.onCommand({ kind: props.commandKind!, factId: fact.id })}
                  className="h-6 shrink-0 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-panel)] px-2 text-[11px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]"
                >
                  {props.commandLabel}
                </button>
              ) : null}
            </div>
            {evidence.map((item) => (
              <p key={`${item.decision}-${item.reason}`} className="mt-1 text-[11px] text-[var(--ui-text-muted)]">
                {item.reason}
              </p>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function versionLabel(kind: KnowledgeCreatorVersionKind): string {
  return kind === 'short' ? '短版' : '完整版'
}

function formatCompactDuration(durationMs: number): string {
  const seconds = Math.max(0, Math.round(durationMs / 1000))
  if (seconds < 60) {
    return `${seconds} 秒`
  }

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return remainingSeconds === 0 ? `${minutes} 分钟` : `${minutes} 分 ${remainingSeconds} 秒`
}
