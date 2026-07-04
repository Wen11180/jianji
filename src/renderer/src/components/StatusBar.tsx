import type { StatusTone } from '@renderer/store/editor-store'

interface StatusBarProps {
  status: string
  tone: StatusTone
  rightText?: string
}

export function StatusBar(props: StatusBarProps): JSX.Element {
  const color = props.tone === 'error'
    ? 'text-[var(--ui-danger)]'
    : props.tone === 'success'
      ? 'text-[var(--ui-success)]'
      : props.tone === 'processing'
        ? 'text-[var(--ui-accent)]'
        : 'text-[var(--ui-text-muted)]'
  const isError = props.tone === 'error'

  return (
    <footer
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className="flex h-6 min-w-0 shrink-0 items-center overflow-hidden border-t border-[var(--ui-border-subtle)] bg-[var(--ui-rail)] px-3 text-[11px]"
    >
      <span className={`min-w-0 flex-1 truncate ${color}`} title={props.status}>{props.status}</span>
      {props.rightText ? (
        <span className="ml-3 min-w-0 max-w-[45%] shrink-0 truncate text-right text-[var(--ui-text-muted)]" title={props.rightText}>{props.rightText}</span>
      ) : null}
    </footer>
  )
}
