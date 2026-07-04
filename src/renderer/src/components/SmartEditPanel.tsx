import type { SmartEditMode } from '@shared/smart-editing'
import type { FinishedEditReview, FinishedEditReviewIssue } from '@shared/finished-edit-review'

export type SmartEditPanelMode = SmartEditMode

export interface SmartEditPanelHighlight {
  segmentId: string
  label: string
  score: number
  reasons: string[]
}

export interface SmartEditPanelNarrativeItem {
  role: 'hook' | 'setup' | 'build' | 'climax' | 'resolution' | string
  segmentId: string
}

export interface SmartEditPanelCover {
  timeMs: number
  score: number
  reason?: string
}

export interface SmartEditPanelBrollMatch {
  segmentId: string
  brollId: string
  score: number
  reasons: string[]
}

export interface SmartEditPanelRoughCutPlan {
  id: string
  title: string
  mode: SmartEditPanelMode
  segmentIds: string[]
  segmentCount: number
  durationMs: number
  score: number
}

export interface SmartEditPanelPacingItem {
  segmentId: string
  targetDurationMs: number
  speed: number
}

export interface SmartEditPanelQuality {
  grade: string
  score: number
  issues: string[]
}

export interface SmartEditPanelResult {
  highlights: SmartEditPanelHighlight[]
  narrativeArc: SmartEditPanelNarrativeItem[]
  titleSuggestions: string[]
  selectedCover?: SmartEditPanelCover
  brollMatches: SmartEditPanelBrollMatch[]
  roughCutPlans: SmartEditPanelRoughCutPlan[]
  pacing: SmartEditPanelPacingItem[]
  quality?: SmartEditPanelQuality
  finishedReview?: FinishedEditReview
}

interface SmartEditPanelProps {
  currentMode: SmartEditPanelMode
  result?: SmartEditPanelResult
  onSelectMode?: (mode: SmartEditPanelMode) => void
  onApplyPlan?: (planId: string) => void
  onOpenKnowledgeCreator?: () => void
  onFixReviewIssue?: (issue: FinishedEditReviewIssue) => void
}

export function SmartEditPanel(props: SmartEditPanelProps): JSX.Element {
  const currentModeLabel = modeLabel(props.currentMode)

  return (
    <section className="custom-scrollbar flex max-h-96 min-h-0 flex-col overflow-auto border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <section className="p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">智能成片</h2>
          <span className="text-[11px] font-medium text-[var(--ui-accent)]">当前模式：{currentModeLabel}</span>
        </div>
        <button
          type="button"
          onClick={props.onOpenKnowledgeCreator}
          className="mt-2 h-8 w-full rounded-[4px] bg-[var(--ui-accent)] px-2 text-[12px] font-medium text-[var(--ui-on-accent)] hover:brightness-110"
        >
          知识博主精剪
        </button>
        <div className="mt-2 grid grid-cols-3 gap-1">
          {MODE_OPTIONS.map((option) => {
            const selected = props.currentMode === option.id
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => props.onSelectMode?.(option.id)}
                className={[
                  'h-7 rounded-[4px] border px-1 text-[11px] font-medium',
                  selected
                    ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
                    : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]'
                ].join(' ')}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </section>

      {props.result ? (
        <>
          <PanelSection title="高光评分">
            {props.result.highlights.length === 0 ? (
              <EmptyLine text="暂无高光评分" />
            ) : (
              <div className="space-y-1">
                {props.result.highlights.map((item) => (
                  <div key={item.segmentId} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--ui-text-primary)]">{item.segmentId}</span>
                      <span className="text-[11px] font-medium text-[var(--ui-accent)]">{item.label} · {item.score}</span>
                    </div>
                    <TagList items={item.reasons} />
                  </div>
                ))}
              </div>
            )}
          </PanelSection>

          <PanelSection title="叙事弧线">
            {props.result.narrativeArc.length === 0 ? (
              <EmptyLine text="暂无叙事弧线" />
            ) : (
              <div className="grid grid-cols-2 gap-1">
                {props.result.narrativeArc.map((item) => (
                  <div key={`${item.role}-${item.segmentId}`} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{narrativeRoleLabel(item.role)}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--ui-text-muted)]">{item.segmentId}</div>
                  </div>
                ))}
              </div>
            )}
          </PanelSection>

          <PanelSection title="自动标题建议">
            {props.result.titleSuggestions.length === 0 ? (
              <EmptyLine text="暂无标题建议" />
            ) : (
              <ol className="space-y-1">
                {props.result.titleSuggestions.map((title, index) => (
                  <li key={title} className="flex gap-1 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1 text-[12px] font-medium text-[var(--ui-text-primary)]">
                    <span className="text-[var(--ui-text-muted)]">{index + 1}.</span>
                    <span>{title}</span>
                  </li>
                ))}
              </ol>
            )}
          </PanelSection>

          <PanelSection title="自动封面选择">
            {props.result.selectedCover ? (
              <div className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-[var(--ui-text-primary)]">{formatTimestamp(props.result.selectedCover.timeMs)}</span>
                  <span className="rounded-[4px] bg-[var(--ui-accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ui-on-accent)]">{props.result.selectedCover.score}</span>
                </div>
                {props.result.selectedCover.reason ? (
                  <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">{props.result.selectedCover.reason}</p>
                ) : null}
              </div>
            ) : (
              <EmptyLine text="暂无封面候选" />
            )}
          </PanelSection>

          <PanelSection title="B-roll 匹配">
            {props.result.brollMatches.length === 0 ? (
              <EmptyLine text="暂无 B-roll 匹配" />
            ) : (
              <div className="space-y-1">
                {props.result.brollMatches.map((item) => (
                  <div key={`${item.segmentId}-${item.brollId}`} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--ui-text-primary)]">{item.segmentId} -&gt; {item.brollId}</span>
                      <span className="text-[11px] font-medium text-[var(--ui-accent)]">{item.score}</span>
                    </div>
                    <TagList items={item.reasons} />
                  </div>
                ))}
              </div>
            )}
          </PanelSection>

          <PanelSection title="AI 粗剪方案对比">
            {props.result.roughCutPlans.length === 0 ? (
              <EmptyLine text="暂无粗剪方案" />
            ) : (
              <div className="space-y-1">
                {props.result.roughCutPlans.map((item) => (
                  <div key={item.id} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{item.title}</span>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">{modeLabel(item.mode)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--ui-accent)]">
                        {item.segmentCount} 段 · {formatCompactDuration(item.durationMs)} · {item.score}
                      </span>
                      <button
                        type="button"
                        aria-label={`应用粗剪方案 ${item.title}`}
                        onClick={() => props.onApplyPlan?.(item.id)}
                        className="h-6 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[11px] font-medium text-[var(--ui-on-accent)] hover:brightness-110"
                      >
                        应用
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PanelSection>

          <PanelSection title="自动节奏控制">
            {props.result.pacing.length === 0 ? (
              <EmptyLine text="暂无节奏控制" />
            ) : (
              <div className="space-y-1">
                {props.result.pacing.map((item) => (
                  <div key={item.segmentId} className="flex items-center justify-between rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-[var(--ui-text-primary)]">{item.segmentId}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--ui-text-muted)]">目标 {formatCompactDuration(item.targetDurationMs)}</div>
                    </div>
                    <span className="text-[12px] font-semibold text-[var(--ui-accent)]">{formatSpeed(item.speed)}</span>
                  </div>
                ))}
              </div>
            )}
          </PanelSection>

          <PanelSection title="成片质量评分">
            {props.result.quality ? (
              <div className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[var(--ui-accent-soft)] text-[13px] font-semibold text-[var(--ui-accent)]">{props.result.quality.grade}</span>
                  <span className="text-[18px] font-semibold text-[var(--ui-text-primary)]">{props.result.quality.score}</span>
                  <span className="text-[11px] text-[var(--ui-text-muted)]">/ 100</span>
                </div>
                {props.result.quality.issues.length > 0 ? (
                  <TagList items={props.result.quality.issues} />
                ) : (
                  <p className="mt-2 text-[11px] text-[var(--ui-text-muted)]">无明显问题</p>
                )}
              </div>
            ) : (
              <EmptyLine text="暂无质量评分" />
            )}
          </PanelSection>

          <PanelSection title="成片终审">
            {props.result.finishedReview ? (
              <div className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-[4px] bg-[var(--ui-accent-soft)] px-2 py-0.5 text-[12px] font-semibold text-[var(--ui-accent)]">
                    {finishedReviewStatusLabel(props.result.finishedReview.status)}
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--ui-text-primary)]">{props.result.finishedReview.score}</span>
                  <span className="text-[11px] text-[var(--ui-text-muted)]">/ 100</span>
                </div>
                {props.result.finishedReview.issues.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    {props.result.finishedReview.issues.map((issue) => (
                      <div key={`${issue.category}-${issue.message}`} className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-panel)] px-2 py-1">
                        <span className="min-w-0 text-[11px] font-medium leading-4 text-[var(--ui-text-secondary)]">{issue.message}</span>
                        {props.onFixReviewIssue ? (
                          <button
                            type="button"
                            aria-label={`处理${finishedReviewCategoryLabel(issue.category)}：${issue.message}`}
                            onClick={() => props.onFixReviewIssue?.(issue)}
                            className="h-6 shrink-0 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[11px] font-medium text-[var(--ui-on-accent)] hover:brightness-110"
                          >
                            处理
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-[var(--ui-text-muted)]">导出前未发现阻断项</p>
                )}
              </div>
            ) : (
              <EmptyLine text="暂无终审结果" />
            )}
          </PanelSection>
        </>
      ) : (
        <section className="border-t border-[var(--ui-border-subtle)] p-3 text-center">
          <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">暂无智能成片结果</p>
          <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">分析完成后展示高光、标题、封面、B-roll 和粗剪方案。</p>
        </section>
      )}
    </section>
  )
}

const MODE_OPTIONS: Array<{ id: SmartEditPanelMode; label: string }> = [
  { id: 'vlog', label: 'Vlog' },
  { id: 'travel', label: '旅行' },
  { id: 'product-demo', label: '商品讲解' },
  { id: 'live-slice', label: '直播切片' },
  { id: 'game-highlight', label: '游戏集锦' },
  { id: 'course-slice', label: '课程切片' },
  { id: 'podcast', label: '播客' },
  { id: 'local-shop', label: '探店' },
  { id: 'sports', label: '体育' }
]

function PanelSection(props: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section aria-label={props.title} className="border-t border-[var(--ui-border-subtle)] p-3">
      <h3 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">{props.title}</h3>
      {props.children}
    </section>
  )
}

function EmptyLine(props: { text: string }): JSX.Element {
  return <p className="text-[12px] text-[var(--ui-text-muted)]">{props.text}</p>
}

function TagList(props: { items: string[] }): JSX.Element | null {
  if (props.items.length === 0) {
    return null
  }

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {props.items.map((item) => (
        <span key={item} className="rounded-[4px] bg-[var(--ui-control)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ui-text-secondary)] ring-1 ring-[var(--ui-border-control)]">
          {item}
        </span>
      ))}
    </div>
  )
}

function modeLabel(mode: SmartEditPanelMode): string {
  return MODE_OPTIONS.find((option) => option.id === mode)?.label ?? mode
}

function narrativeRoleLabel(role: SmartEditPanelNarrativeItem['role']): string {
  if (role === 'hook') return '开场'
  if (role === 'setup') return '铺垫'
  if (role === 'build') return '推进'
  if (role === 'climax') return '高潮'
  if (role === 'resolution') return '收束'
  return role
}

function formatTimestamp(timeMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(timeMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function formatCompactDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  if (totalSeconds < 60) {
    return `${totalSeconds} 秒`
  }

  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return seconds === 0 ? `${minutes} 分钟` : `${minutes} 分 ${seconds} 秒`
}

function formatSpeed(speed: number): string {
  return `${Number(speed.toFixed(2))}x`
}

function finishedReviewStatusLabel(status: FinishedEditReview['status']): string {
  if (status === 'ready') return '可以发布'
  if (status === 'blocking') return '阻断发布'
  return '需要复查'
}

function finishedReviewCategoryLabel(category: FinishedEditReviewIssue['category']): string {
  if (category === 'subtitles') return '字幕'
  if (category === 'audio') return '音频'
  if (category === 'packaging') return '包装'
  if (category === 'broll') return 'B-roll'
  if (category === 'pacing') return '节奏'
  return category
}
