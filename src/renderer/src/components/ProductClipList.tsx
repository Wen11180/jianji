import type { ProductClip } from '@shared/types'
import { formatDuration } from './Timeline'

interface ProductClipListProps {
  clips: ProductClip[]
  compact?: boolean
  previewClipId?: string | null
  onPreview: (clip: ProductClip) => void
  onDelete: (clipId: string) => void
  onRender: (clip: ProductClip) => void
  onDownload: (clip: ProductClip) => void
}

export function ProductClipList(props: ProductClipListProps): JSX.Element {
  if (props.compact) {
    return (
      <section className="flex h-full min-w-0 w-full flex-col bg-[var(--ui-panel)]">
        <div className="flex h-8 shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">成品片段</h2>
          <span className="ml-auto text-[11px] text-[var(--ui-text-muted)]">{props.clips.length} 条</span>
        </div>
        <div className="custom-scrollbar min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          {props.clips.length === 0 ? (
            <div className="flex h-full min-h-28 items-center justify-center px-6">
              <div className="text-center">
                <p className="text-[12px] font-medium text-[var(--ui-text-muted)]">暂无成品片段</p>
                <p className="mt-1 text-[11px] text-[var(--ui-text-disabled)]">应用 AI 推荐片段后会显示在这里</p>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-w-max items-stretch gap-2 p-2">
              {props.clips.map((clip) => {
                const isPreviewing = props.previewClipId === clip.id
                return (
                  <div
                    key={clip.id}
                    className={[
                      'flex min-w-[220px] max-w-[260px] flex-col justify-between rounded border px-3 py-2 text-[12px] text-[var(--ui-text-primary)]',
                      isPreviewing ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border-subtle)] bg-[var(--ui-control)]'
                    ].join(' ')}
                  >
                    <div className="min-w-0">
                      <div className="flex items-start gap-2">
                        <span className="min-w-0 flex-1 truncate font-medium">{clip.name}</span>
                        <StatusTag status={clip.status} compact />
                      </div>
                      <div className="mt-2 font-mono text-[11px] text-[var(--ui-text-muted)]">{formatDuration(clip.startMs)} - {formatDuration(clip.endMs)}</div>
                      <div className="mt-1 text-[11px] text-[var(--ui-text-muted)]">{Math.round((clip.endMs - clip.startMs) / 1000)} 秒</div>
                    </div>
                    <ClipActions clip={clip} compact props={props} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="flex h-48 flex-col rounded border border-[var(--ui-border-subtle)] bg-[var(--ui-panel)]">
      <div className="flex h-10 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">成品片段</h2>
        <span className="ml-auto text-[11px] text-[var(--ui-text-muted)]">{props.clips.length} 条</span>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto">
        <div className="grid grid-cols-[100px_140px_70px_80px_1fr] border-b border-[var(--ui-border-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--ui-text-muted)]">
          <span>名称</span>
          <span>时间范围</span>
          <span>时长</span>
          <span>状态</span>
          <span className="text-right">操作</span>
        </div>
        {props.clips.length === 0 ? (
          <div className="flex h-28 items-center justify-center">
            <div className="text-center">
              <p className="text-[12px] font-medium text-[var(--ui-text-muted)]">暂无成品片段</p>
              <p className="mt-1 text-[11px] text-[var(--ui-text-disabled)]">应用 AI 推荐片段后会显示在这里</p>
            </div>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {props.clips.map((clip) => {
              const isPreviewing = props.previewClipId === clip.id
              return (
                <div
                  key={clip.id}
                  data-testid="product-clip-row"
                  className={[
                    'grid grid-cols-[100px_140px_70px_80px_1fr] items-center rounded border px-2 py-1 text-[12px] text-[var(--ui-text-primary)] transition-colors',
                    isPreviewing ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]' : 'border-[var(--ui-border-subtle)] bg-[var(--ui-control)]'
                  ].join(' ')}
                >
                  <span className="font-medium truncate">{clip.name}</span>
                  <span className="font-mono text-[11px] text-[var(--ui-text-muted)]">{formatDuration(clip.startMs)} - {formatDuration(clip.endMs)}</span>
                  <span>{Math.round((clip.endMs - clip.startMs) / 1000)} 秒</span>
                  <StatusTag status={clip.status} />
                  <ClipActions clip={clip} props={props} />
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function ClipActions({ clip, compact, props }: { clip: ProductClip; compact?: boolean; props: ProductClipListProps }): JSX.Element {
  const className = compact ? 'mt-3 flex flex-wrap justify-end gap-1' : 'flex justify-end gap-1'

  return (
    <div className={className}>
      {clip.status === 'done' ? (
        <>
          <RowButton label="预览" ariaLabel={`预览 ${clip.name}`} onClick={() => props.onPreview(clip)} compact={compact} />
          <RowButton label="下载" ariaLabel={`下载 ${clip.name}`} onClick={() => props.onDownload(clip)} compact={compact} />
          <RowButton label="删除" ariaLabel={`删除 ${clip.name}`} onClick={() => props.onDelete(clip.id)} muted compact={compact} />
        </>
      ) : clip.status === 'rendering' ? (
        <>
          <RowButton label="删除" ariaLabel={`删除 ${clip.name}`} onClick={() => props.onDelete(clip.id)} muted compact={compact} />
        </>
      ) : clip.status === 'failed' ? (
        <>
          <RowButton label="重试" ariaLabel={`重试 ${clip.name}`} onClick={() => props.onRender(clip)} compact={compact} />
          <RowButton label="删除" ariaLabel={`删除 ${clip.name}`} onClick={() => props.onDelete(clip.id)} muted compact={compact} />
        </>
      ) : (
        <>
          <RowButton label="预览" ariaLabel={`预览 ${clip.name}`} onClick={() => props.onPreview(clip)} compact={compact} />
          <RowButton label="删除" ariaLabel={`删除 ${clip.name}`} onClick={() => props.onDelete(clip.id)} muted compact={compact} />
          <RowButton label="渲染" ariaLabel={`渲染 ${clip.name}`} onClick={() => props.onRender(clip)} compact={compact} />
        </>
      )}
    </div>
  )
}

function StatusTag(props: { status: ProductClip['status']; compact?: boolean }): JSX.Element {
  const label = props.status === 'rendering' ? '渲染中' : props.status === 'done' ? '已完成' : props.status === 'failed' ? '失败' : '待渲染'
  const classes = props.compact
    ? props.status === 'failed'
      ? 'bg-red-950/50 text-[var(--ui-danger)]'
      : props.status === 'done'
        ? 'bg-emerald-950/50 text-[var(--ui-success)]'
        : props.status === 'rendering'
          ? 'bg-cyan-950/50 text-[var(--ui-accent)]'
          : 'bg-[var(--ui-hover)] text-[var(--ui-text-muted)]'
    : props.status === 'failed'
      ? 'bg-red-950/50 text-[var(--ui-danger)]'
      : props.status === 'done'
        ? 'bg-emerald-950/50 text-[var(--ui-success)]'
        : props.status === 'rendering'
          ? 'bg-cyan-950/50 text-[var(--ui-accent)]'
          : 'bg-[var(--ui-hover)] text-[var(--ui-text-muted)]'
  return <span className={`w-fit rounded-full px-2 py-1 text-[12px] font-medium ${classes}`}>{label}</span>
}

function RowButton(props: { label: string; ariaLabel: string; onClick: () => void; muted?: boolean; compact?: boolean }): JSX.Element {
  const className = props.compact
    ? [
        'h-7 rounded border border-[var(--ui-border-control)] px-2 text-[12px] font-medium',
        props.muted ? 'text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)]' : 'bg-[var(--ui-control)] text-[var(--ui-accent)] hover:bg-[var(--ui-hover)]'
      ].join(' ')
    : [
        'h-7 rounded border border-[var(--ui-border-control)] px-2 text-[12px] font-medium',
        props.muted ? 'text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)]' : 'bg-[var(--ui-control)] text-[var(--ui-accent)] hover:bg-[var(--ui-hover)]'
      ].join(' ')

  return (
    <button
      type="button"
      aria-label={props.ariaLabel}
      onClick={props.onClick}
      className={className}
    >
      {props.label}
    </button>
  )
}
