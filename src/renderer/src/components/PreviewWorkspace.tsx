import { Sparkles, UploadCloud } from 'lucide-react'
import type { MediaAsset, ProductClip } from '@shared/types'
import type { TimelinePlaybackItem, TransportCommand } from '@shared/timeline-playback'
import { VideoPlayer } from './VideoPlayer'

interface PreviewWorkspaceProps {
  media?: MediaAsset
  playbackProgram?: TimelinePlaybackItem[]
  durationMs?: number
  frameRate?: number
  currentTimeMs: number
  transportCommand?: TransportCommand
  analysisState: 'idle' | 'analyzing' | 'done'
  recommendationCount: number
  previewClip?: ProductClip | null
  onImport: () => void
  onTimeUpdate: (timeMs: number) => void
  onStatusChange?: (status: string, tone?: 'normal' | 'success' | 'error') => void
  onPreviewEnd?: () => void
}

export function PreviewWorkspace(props: PreviewWorkspaceProps): JSX.Element {
  const hasProgramMonitor = Boolean(props.media) || Boolean(props.playbackProgram?.length)

  return (
    <section className="flex h-full min-h-0 flex-col bg-[var(--ui-canvas)] text-[var(--ui-text-secondary)]">
      <div className="flex h-10 flex-shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">视频预览</h2>
        <span className="ml-auto text-[11px] text-[var(--ui-text-muted)]">{statusText(props.analysisState, Boolean(props.media), props.recommendationCount)}</span>
      </div>
      <div className="video-preview-stage min-h-0 flex-1 overflow-hidden bg-[#111827] p-3">
        {hasProgramMonitor ? (
          <div className="flex h-full w-full items-center justify-center overflow-hidden rounded bg-[#0f172a]">
            <VideoPlayer
              program={props.playbackProgram ?? []}
              durationMs={props.durationMs ?? props.media?.durationMs ?? 0}
              frameRate={props.frameRate ?? props.media?.fps ?? 30}
              currentTimeMs={props.currentTimeMs}
              transportCommand={props.transportCommand}
              previewPath={props.media?.path}
              onTimeUpdate={props.onTimeUpdate}
              onStatusChange={props.onStatusChange}
              previewClip={props.previewClip}
              onPreviewEnd={props.onPreviewEnd}
            />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="w-[75%] max-w-lg rounded border border-[var(--ui-border-strong)] bg-[var(--ui-panel)] p-8">
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">
                  <UploadCloud size={28} />
                </div>
                <h3 className="mt-5 text-[18px] font-semibold text-[var(--ui-text-primary)]">上传视频，开始自动剪辑</h3>
                <p className="mt-3 text-[13px] leading-6 text-[var(--ui-text-muted)]">AI 将自动完成字幕识别、停顿删除、短视频切片、标题包装和竖屏导出。</p>
                <button type="button" onClick={props.onImport} className="mt-6 h-11 rounded bg-[var(--ui-accent)] px-6 text-[14px] font-semibold text-[#06120f] transition-colors hover:bg-[var(--ui-accent-hover)]">
                  导入视频开始
                </button>
                <p className="mt-4 text-[11px] text-[var(--ui-text-disabled)]">支持 MP4 / MOV / WAV / SRT</p>
              </div>
            </div>
          </div>
        )}
      </div>
      {props.analysisState === 'analyzing' ? (
        <div className="border-t border-[var(--ui-border-subtle)] bg-[var(--ui-control)] px-3 py-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--ui-accent)]">
            <Sparkles size={14} />
            正在分析视频...
          </div>
          <div className="mt-1 grid grid-cols-4 gap-2 text-[11px] text-[var(--ui-text-muted)]">
            <span>1. 提取音频</span>
            <span>2. 识别字幕</span>
            <span>3. 生成剪辑建议</span>
            <span>4. 生成 edit_plan.json</span>
          </div>
        </div>
      ) : null}
      {props.analysisState === 'done' ? (
        <div className="border-t border-[var(--ui-border-subtle)] bg-[var(--ui-control)] px-3 py-2 text-[12px] font-medium text-[var(--ui-success)]">
          已生成 {props.recommendationCount} 条短视频方案，请在右侧选择推荐片段应用到成品列表。
        </div>
      ) : null}
    </section>
  )
}

function statusText(state: PreviewWorkspaceProps['analysisState'], hasMedia: boolean, count: number): string {
  if (!hasMedia) return '未导入素材'
  if (state === 'analyzing') return '正在分析'
  if (state === 'done') return `已生成 ${count} 条方案`
  return '已导入视频，等待分析'
}
