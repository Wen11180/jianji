import type { ProjectAudioAnalysis, ProjectAudioEventKind } from '@shared/types'
import { formatDuration } from './Timeline'

interface AudioAnalysisPanelProps {
  analysis: ProjectAudioAnalysis
}

export function AudioAnalysisPanel(props: AudioAnalysisPanelProps): JSX.Element {
  const hasResult = hasAudioAnalysisResult(props.analysis)

  return (
    <section className="flex max-h-80 min-h-0 flex-col border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]" aria-label="音频分析">
      <div className="flex h-10 shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">音频分析</h2>
        <span className="ml-auto text-[11px] text-[var(--ui-text-muted)]">
          {props.analysis.bpm > 0 ? `${props.analysis.bpm} BPM` : '等待分析'}
        </span>
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {!hasResult ? (
          <div className="rounded-[4px] border border-dashed border-[var(--ui-border-control)] bg-[var(--ui-control)] p-3 text-center">
            <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">暂无音频分析结果</p>
            <p className="mt-1 text-[11px] text-[var(--ui-text-muted)]">完成分析后显示响度、降噪、事件、节拍和波形。</p>
          </div>
        ) : (
          <div className="space-y-3">
            <section aria-label="音频增强">
              <SectionTitle title="音频增强" />
              {props.analysis.enhancementSummary.length > 0 ? (
                <TagList items={props.analysis.enhancementSummary} />
              ) : (
                <EmptyLine text="暂无增强设置" />
              )}
            </section>

            <div className="grid grid-cols-4 gap-1">
              <Metric label="BPM 检测" value={props.analysis.bpm > 0 ? String(props.analysis.bpm) : '-'} />
              <Metric label="重拍检测" value={`${props.analysis.beatMarkersMs.length} 个`} />
              <Metric label="冷场" value={`${props.analysis.lowEnergyRanges.length} 段`} />
              <Metric label="高潮" value={`${props.analysis.chorusOrClimaxRanges.length} 段`} />
            </div>

            <section aria-label="音频事件识别" className="border-t border-[var(--ui-border-subtle)] pt-3">
              <SectionTitle title="音频事件识别" />
              {props.analysis.events.length > 0 ? (
                <div className="space-y-1">
                  {props.analysis.events.map((event, index) => (
                    <div key={`${event.kind}-${event.startMs}-${index}`} className="flex items-center gap-2 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                      <span className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{eventKindLabel(event.kind)}</span>
                      <span className="font-mono text-[11px] text-[var(--ui-text-muted)]">{formatDuration(event.startMs)} - {formatDuration(event.endMs)}</span>
                      <span className="ml-auto text-[11px] font-medium text-[var(--ui-success)]">{Math.round(event.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyLine text="暂无音频事件" />
              )}
            </section>

            <section aria-label="静音低能量检测" className="border-t border-[var(--ui-border-subtle)] pt-3">
              <SectionTitle title="静音/低能量检测" />
              <RangeList ranges={props.analysis.lowEnergyRanges} emptyText="暂无冷场" />
            </section>

            <section aria-label="副歌高潮检测" className="border-t border-[var(--ui-border-subtle)] pt-3">
              <SectionTitle title="副歌/高潮检测" />
              {props.analysis.chorusOrClimaxRanges.length > 0 ? (
                <div className="space-y-1">
                  {props.analysis.chorusOrClimaxRanges.map((range, index) => (
                    <div key={`${range.kind}-${range.startMs}-${index}`} className="flex items-center gap-2 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
                      <span className="text-[12px] font-semibold text-[var(--ui-text-primary)]">{range.kind === 'climax' ? '高潮' : '副歌'}</span>
                      <span className="font-mono text-[11px] text-[var(--ui-text-muted)]">{formatDuration(range.startMs)} - {formatDuration(range.endMs)}</span>
                      <span className="ml-auto text-[11px] font-medium text-[var(--ui-success)]">{range.score}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyLine text="暂无副歌或高潮" />
              )}
            </section>

            <section aria-label="自动音频闪避 UI" className="border-t border-[var(--ui-border-subtle)] pt-3">
              <SectionTitle title="自动音频闪避 UI" />
              <div className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1 text-[12px] text-[var(--ui-text-secondary)]">
                {props.analysis.duckingAutomation.enabled ? (
                  <div className="flex items-center justify-between gap-2">
                    <span>已开启</span>
                    <span className="font-medium text-[var(--ui-success)]">
                      {props.analysis.duckingAutomation.reductionDb} dB · {props.analysis.duckingAutomation.fadeMs} ms · {props.analysis.duckingAutomation.keyframes.length} 点
                    </span>
                  </div>
                ) : (
                  <span className="text-[var(--ui-text-muted)]">自动闪避未开启</span>
                )}
              </div>
            </section>

            <section aria-label="音频波形显示" className="border-t border-[var(--ui-border-subtle)] pt-3">
              <SectionTitle title="音频波形显示" />
              {props.analysis.waveformPeaks.length > 0 ? (
                <div className="flex h-14 items-center gap-0.5 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2" data-testid="audio-waveform">
                  {props.analysis.waveformPeaks.slice(0, 48).map((peak) => (
                    <div
                      key={peak.timeMs}
                      title={`${formatDuration(peak.timeMs)} rms ${peak.rms}`}
                      className="w-1 rounded-[2px] bg-[var(--ui-accent)]"
                      style={{ height: `${Math.max(6, Math.round(Math.min(1, peak.rms) * 48))}px` }}
                    />
                  ))}
                </div>
              ) : (
                <EmptyLine text="暂无波形" />
              )}
            </section>
          </div>
        )}
      </div>
    </section>
  )
}

function hasAudioAnalysisResult(analysis: ProjectAudioAnalysis): boolean {
  return analysis.bpm > 0
    || analysis.beatMarkersMs.length > 0
    || analysis.lowEnergyRanges.length > 0
    || analysis.events.length > 0
    || analysis.chorusOrClimaxRanges.length > 0
    || analysis.waveformPeaks.length > 0
    || analysis.duckingAutomation.enabled
    || analysis.enhancementSummary.length > 0
}

function SectionTitle(props: { title: string }): JSX.Element {
  return <h3 className="mb-1 text-[12px] font-semibold text-[var(--ui-text-primary)]">{props.title}</h3>
}

function EmptyLine(props: { text: string }): JSX.Element {
  return <p className="text-[12px] text-[var(--ui-text-muted)]">{props.text}</p>
}

function Metric(props: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1">
      <div className="text-[11px] text-[var(--ui-text-muted)]">{props.label}</div>
      <div className="mt-0.5 truncate text-[12px] font-semibold text-[var(--ui-text-primary)]">{props.value}</div>
    </div>
  )
}

function RangeList(props: { ranges: Array<{ startMs: number; endMs: number }>; emptyText: string }): JSX.Element {
  if (props.ranges.length === 0) {
    return <EmptyLine text={props.emptyText} />
  }

  return (
    <div className="space-y-1">
      {props.ranges.map((range, index) => (
        <div key={`${range.startMs}-${range.endMs}-${index}`} className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1 font-mono text-[11px] text-[var(--ui-text-muted)]">
          {formatDuration(range.startMs)} - {formatDuration(range.endMs)}
        </div>
      ))}
    </div>
  )
}

function TagList(props: { items: string[] }): JSX.Element {
  return (
    <div className="flex flex-wrap gap-1">
      {props.items.map((item) => (
        <span key={item} className="rounded-[4px] bg-[var(--ui-control)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ui-text-secondary)] ring-1 ring-[var(--ui-border-control)]">
          {item}
        </span>
      ))}
    </div>
  )
}

function eventKindLabel(kind: ProjectAudioEventKind): string {
  if (kind === 'laughter') return '笑声'
  if (kind === 'applause') return '掌声'
  if (kind === 'cheer') return '欢呼'
  if (kind === 'explosion') return '爆炸'
  return '枪声'
}
