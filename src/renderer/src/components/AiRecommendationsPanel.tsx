import type { AiRecommendation } from '@shared/types'
import { formatDuration } from './Timeline'

interface AiRecommendationsPanelProps {
  recommendations: AiRecommendation[]
  hasMedia: boolean
  hasSubtitles: boolean
  analysisState: 'idle' | 'analyzing' | 'done'
  errorMessage?: string
  appliedRecommendationIds: string[]
  rejectedRecommendationIds?: string[]
  onApply: (recommendation: AiRecommendation) => void
  onReject?: (recommendationId: string) => void
  onApplyAll?: (recommendations: AiRecommendation[]) => void
  onRejectAll?: (recommendations: AiRecommendation[]) => void
  onShowMessage: (message: string) => void
}

function emptyState(props: AiRecommendationsPanelProps): { title: string; detail: string; alert?: boolean } {
  if (props.errorMessage) {
    return { title: props.errorMessage, detail: '请查看任务详情后重试。', alert: true }
  }
  if (!props.hasMedia) {
    return { title: '请先导入素材', detail: '导入视频或音频后可开始分析。' }
  }
  if (!props.hasSubtitles) {
    return { title: '请先生成或导入字幕', detail: '字幕可帮助 AI 定位可传播片段。' }
  }
  if (props.analysisState === 'analyzing') {
    return { title: '正在分析', detail: '推荐将在分析完成后显示。' }
  }
  if (props.analysisState === 'idle') {
    return { title: '尚未分析', detail: '点击顶部“分析”开始生成建议。' }
  }
  return { title: '分析完成，但没有生成推荐', detail: '可调整字幕后重新分析。' }
}

export function AiRecommendationsPanel(props: AiRecommendationsPanelProps): JSX.Element {
  const availableRecommendations = props.recommendations.filter((item) => (
    !props.appliedRecommendationIds.includes(item.id) && !(props.rejectedRecommendationIds ?? []).includes(item.id)
  ))
  const resolvedEmptyState = props.recommendations.length === 0 ? emptyState(props) : undefined

  return (
    <section className="flex min-h-0 flex-col border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <div className="flex h-10 shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">成品片段推荐</h2>
        {props.recommendations.length > 0 ? (
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => props.onApplyAll?.(availableRecommendations)}
              disabled={!props.hasMedia || availableRecommendations.length === 0}
              className="h-7 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[11px] font-medium text-[var(--ui-on-accent)] disabled:cursor-not-allowed disabled:bg-[var(--ui-control)] disabled:text-[var(--ui-text-disabled)]"
            >
              全部加入
            </button>
            <button
              type="button"
              onClick={() => props.onRejectAll?.(availableRecommendations)}
              disabled={availableRecommendations.length === 0}
              className="h-7 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[11px] font-medium text-[var(--ui-text-secondary)] disabled:cursor-not-allowed disabled:text-[var(--ui-text-disabled)]"
            >
              全部拒绝
            </button>
          </div>
        ) : null}
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {resolvedEmptyState ? (
          <div
            role={resolvedEmptyState.alert ? 'alert' : undefined}
            className="border border-dashed border-[var(--ui-border-subtle)] p-3 text-center"
          >
            <p className={['text-[12px] font-medium', resolvedEmptyState.alert ? 'text-[var(--ui-danger)]' : 'text-[var(--ui-text-primary)]'].join(' ')}>
              {resolvedEmptyState.title}
            </p>
            <p className="mt-1 text-[12px] leading-5 text-[var(--ui-text-muted)]">{resolvedEmptyState.detail}</p>
          </div>
        ) : (
          <div>
            {props.recommendations.map((item, index) => {
              const isApplied = props.appliedRecommendationIds.includes(item.id)
              const isRejected = (props.rejectedRecommendationIds ?? []).includes(item.id)
              const itemLabel = props.hasMedia ? `推荐片段 ${index + 1}` : '示例片段'
              return (
                <article key={item.id} className="border-b border-[var(--ui-border-subtle)] py-2 first:pt-0 last:border-b-0 last:pb-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--ui-accent)]">{formatDuration(item.startMs)} - {formatDuration(item.endMs)}</span>
                    <span className="ml-auto text-[11px] text-[var(--ui-text-muted)]">{itemLabel}</span>
                  </div>
                  <h3 className="mt-1 text-[13px] font-semibold leading-4 text-[var(--ui-text-primary)]">{item.title}</h3>
                  <p className="mt-1 text-[12px] leading-4 text-[var(--ui-text-muted)]">理由：{item.reason}</p>
                  <div className="mt-2 flex gap-1">
                    <button
                      type="button"
                      aria-label={`加入成品片段 ${itemLabel}`}
                      onClick={() => {
                        if (!props.hasMedia) {
                          props.onShowMessage('请先导入视频并点击分析')
                        } else if (isApplied) {
                          props.onShowMessage('该片段已添加')
                        } else if (isRejected) {
                          props.onShowMessage('该片段已拒绝')
                        } else {
                          props.onApply(item)
                        }
                      }}
                      disabled={isApplied || isRejected}
                      className={[
                        'h-7 rounded-[4px] px-3 text-[12px] font-medium',
                        isApplied || isRejected
                          ? 'cursor-default border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-disabled)]'
                          : props.hasMedia
                            ? 'bg-[var(--ui-accent)] text-[var(--ui-on-accent)]'
                            : 'cursor-not-allowed border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-disabled)]'
                      ].join(' ')}
                    >
                      {isApplied ? '已加入' : isRejected ? '已拒绝' : props.hasMedia ? '加入成品片段' : '导入后可加入'}
                    </button>
                    <button
                      type="button"
                      aria-label={`拒绝 ${itemLabel}`}
                      onClick={() => props.onReject?.(item.id)}
                      disabled={isApplied || isRejected}
                      className="h-7 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-3 text-[12px] font-medium text-[var(--ui-text-secondary)] disabled:cursor-not-allowed disabled:text-[var(--ui-text-disabled)]"
                    >
                      拒绝
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
