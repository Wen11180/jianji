import type { CutSuggestion } from '@shared/types'
import { formatDuration } from './Timeline'

interface ClipAdvisorPanelProps {
  suggestions: CutSuggestion[]
  exceedsMaxCutRatio: boolean
  onApply: () => void
}

export function ClipAdvisorPanel(props: ClipAdvisorPanelProps): JSX.Element {
  return (
    <section className="flex min-h-0 flex-col border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <div className="flex h-10 shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">剪辑建议</h2>
        <button
          type="button"
          onClick={props.onApply}
          disabled={props.suggestions.length === 0}
          className="ml-auto h-7 rounded-[4px] bg-[var(--ui-accent)] px-3 text-[12px] font-medium text-[var(--ui-on-accent)] disabled:cursor-not-allowed disabled:bg-[var(--ui-control)] disabled:text-[var(--ui-text-disabled)]"
        >
          应用
        </button>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {props.exceedsMaxCutRatio ? (
          <div className="mb-3 rounded-[4px] border border-[var(--ui-warning)] bg-[var(--ui-control)] px-3 py-2 text-[12px] text-[var(--ui-warning)]">
            剪除比例较高，应用前请确认结果。
          </div>
        ) : null}
        {props.suggestions.length === 0 ? (
          <p className="text-[12px] text-[var(--ui-text-muted)]">暂无建议</p>
        ) : (
          <div className="divide-y divide-[var(--ui-border-subtle)]">
            {props.suggestions.map((item) => (
              <div key={item.id} className="py-2 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--ui-text-primary)]">
                  <span>{formatDuration(item.startMs)} - {formatDuration(item.endMs)}</span>
                  <span className="ml-auto rounded-[4px] bg-[var(--ui-control)] px-2 py-0.5 text-[11px] text-[var(--ui-text-secondary)]">{suggestionReasonLabel(item.reason)}</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--ui-text-muted)]">预计剪除 {formatDuration(item.endMs - item.startMs)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function suggestionReasonLabel(reason: CutSuggestion['reason']): string {
  return reason === 'visual' ? '画质' : '静音'
}
