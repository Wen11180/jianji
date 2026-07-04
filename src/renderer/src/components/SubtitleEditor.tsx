import { useState } from 'react'
import { AlertTriangle, Clapperboard, Eraser, TimerReset, Trash2, Users } from 'lucide-react'
import { segmentInterviewTranscript, type InterviewParagraphKind } from '@shared/talking-head-analysis'
import type { SpeakerProfile, SubtitleCue } from '@shared/types'
import { formatDuration } from './Timeline'

interface SubtitleEditorProps {
  cues: SubtitleCue[]
  speakers?: SpeakerProfile[]
  onChangeCue: (cueId: string, patch: Partial<SubtitleCue>) => void
  onDeleteCue: (cueId: string) => void
  onDeleteWord: (cueId: string, wordId: string) => void
  onCleanFillers: () => void
  onCompressPauses: () => void
  onDetectSpeechIssues: () => void
  onDetectSpeakers: () => void
  onRenameSpeaker?: (speakerId: string, name: string) => void
  canApplyMulticam?: boolean
  onApplyMulticam?: () => void
  onExportSrt: () => void
}

export function SubtitleEditor(props: SubtitleEditorProps): JSX.Element {
  const [editingCueId, setEditingCueId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<{ startMs: number; endMs: number; text: string }>({ startMs: 0, endMs: 0, text: '' })
  const [speakerDrafts, setSpeakerDrafts] = useState<Record<string, string>>({})
  const interviewParagraphs = segmentInterviewTranscript(props.cues)
  const hasInterviewStructure = interviewParagraphs.some((paragraph) => paragraph.kind !== 'answer')
  const speakers = props.speakers ?? []

  function startEditing(cue: SubtitleCue): void {
    setEditingCueId(cue.id)
    setEditForm({ startMs: cue.startMs, endMs: cue.endMs, text: cue.text })
  }

  function cancelEditing(): void {
    setEditingCueId(null)
  }

  function saveEditing(): void {
    if (editingCueId) {
      props.onChangeCue(editingCueId, editForm)
      setEditingCueId(null)
    }
  }

  function updateSpeakerDraft(speakerId: string, name: string): void {
    setSpeakerDrafts((drafts) => ({ ...drafts, [speakerId]: name }))
  }

  function clearSpeakerDraft(speakerId: string): void {
    setSpeakerDrafts((drafts) => {
      const nextDrafts = { ...drafts }
      delete nextDrafts[speakerId]
      return nextDrafts
    })
  }

  function commitSpeakerName(speaker: SpeakerProfile): void {
    const nextName = (speakerDrafts[speaker.id] ?? speaker.name).trim()
    if (!nextName) {
      setSpeakerDrafts((drafts) => ({ ...drafts, [speaker.id]: speaker.name }))
      return
    }
    if (nextName !== speaker.name) {
      props.onRenameSpeaker?.(speaker.id, nextName)
    }
    clearSpeakerDraft(speaker.id)
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      <div className="flex h-10 flex-shrink-0 items-center border-b border-[var(--ui-border-subtle)] px-3">
        <div>
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">字幕</h2>
          <p className="text-[11px] text-[var(--ui-text-muted)]">{props.cues.length > 0 ? `已识别 ${props.cues.length} 条字幕` : '暂无字幕'}</p>
        </div>
        <button
          type="button"
          aria-label="清理语气词"
          title={props.cues.length === 0 ? '暂无字幕可清理' : '清理语气词'}
          onClick={props.onCleanFillers}
          disabled={props.cues.length === 0}
          className="ml-auto flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          <Eraser size={14} />
        </button>
        <button
          type="button"
          aria-label="压缩长停顿"
          title={props.cues.length === 0 ? '暂无字幕可压缩停顿' : '压缩长停顿'}
          onClick={props.onCompressPauses}
          disabled={props.cues.length === 0}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          <TimerReset size={14} />
        </button>
        <button
          type="button"
          aria-label="标记口误"
          title={props.cues.length === 0 ? '暂无字幕可标记口误' : '标记口误'}
          onClick={props.onDetectSpeechIssues}
          disabled={props.cues.length === 0}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          <AlertTriangle size={14} />
        </button>
        <button
          type="button"
          aria-label="识别说话人"
          title={props.cues.length === 0 ? '暂无字幕可识别说话人' : '识别说话人'}
          onClick={props.onDetectSpeakers}
          disabled={props.cues.length === 0}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          <Users size={14} />
        </button>
        <button
          type="button"
          aria-label="自动多机位"
          title={props.cues.length === 0 ? '暂无字幕可生成多机位' : props.canApplyMulticam ? '自动多机位' : '请先识别说话人并导入机位'}
          onClick={props.onApplyMulticam}
          disabled={props.cues.length === 0 || !props.canApplyMulticam}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          <Clapperboard size={14} />
        </button>
        <button
          type="button"
          title={props.cues.length === 0 ? '暂无字幕可导出' : '导出 SRT'}
          onClick={props.onExportSrt}
          disabled={props.cues.length === 0}
          className="ml-1 h-7 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] disabled:cursor-not-allowed disabled:border-[var(--ui-border-subtle)] disabled:text-[var(--ui-text-disabled)] disabled:hover:bg-[var(--ui-control)]"
        >
          导出 SRT
        </button>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {speakers.length > 0 ? (
          <section aria-label="说话人" className="mb-3 border-b border-[var(--ui-border-subtle)] pb-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[var(--ui-text-primary)]">说话人</h3>
              <span className="text-[11px] text-[var(--ui-text-muted)]">{speakers.length} 位</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {speakers.map((speaker) => (
                <label key={speaker.id} className="block text-[11px] font-medium text-[var(--ui-text-muted)]">
                  {speaker.cueCount} 条
                  <input
                    aria-label={`重命名${speaker.name}`}
                    value={speakerDrafts[speaker.id] ?? speaker.name}
                    onChange={(event) => updateSpeakerDraft(speaker.id, event.target.value)}
                    onBlur={() => commitSpeakerName(speaker)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitSpeakerName(speaker)
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        clearSpeakerDraft(speaker.id)
                      }
                    }}
                    className="mt-1 h-7 w-full rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] text-[var(--ui-text-primary)]"
                  />
                </label>
              ))}
            </div>
          </section>
        ) : null}
        {hasInterviewStructure ? (
          <section aria-label="采访结构" className="mb-3 border-b border-[var(--ui-border-subtle)] pb-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[var(--ui-text-primary)]">采访结构</h3>
              <span className="text-[11px] text-[var(--ui-text-muted)]">{interviewParagraphs.length} 个段落</span>
            </div>
            <div className="space-y-1">
              {interviewParagraphs.map((paragraph, index) => (
                <div key={`${paragraph.kind}-${paragraph.startMs}-${index}`} className="flex items-center gap-2 text-[11px]">
                  <span className="w-8 flex-shrink-0 font-medium text-[var(--ui-text-primary)]">{interviewKindLabel(paragraph.kind)}</span>
                  <span className="font-mono text-[var(--ui-text-muted)]">
                    {formatDuration(paragraph.startMs)} - {formatDuration(paragraph.endMs)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        {props.cues.length === 0 ? (
          <div className="rounded-[4px] border border-dashed border-[var(--ui-border-control)] bg-[var(--ui-control)] p-3 text-center">
            <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">暂无字幕</p>
            <p className="mt-1 text-[11px] text-[var(--ui-text-muted)]">点击字幕或导入 SRT 后显示字幕内容</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--ui-border-subtle)]">
            {props.cues.map((cue) => {
              const isEditing = editingCueId === cue.id
              return (
                <div key={cue.id} className="py-2 first:pt-0 last:pb-0">
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--ui-text-muted)]">
                        <label>
                          起始 (ms)
                          <input
                            type="number"
                            value={editForm.startMs}
                            min={0}
                            step={100}
                            onChange={(event) => setEditForm({ ...editForm, startMs: Number(event.target.value) })}
                            className="mt-1 h-7 w-full rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] text-[var(--ui-text-primary)]"
                          />
                        </label>
                        <label>
                          结束 (ms)
                          <input
                            type="number"
                            value={editForm.endMs}
                            min={editForm.startMs}
                            step={100}
                            onChange={(event) => setEditForm({ ...editForm, endMs: Number(event.target.value) })}
                            className="mt-1 h-7 w-full rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 text-[12px] text-[var(--ui-text-primary)]"
                          />
                        </label>
                      </div>
                      <textarea
                        value={editForm.text}
                        rows={2}
                        onChange={(event) => setEditForm({ ...editForm, text: event.target.value })}
                        className="w-full resize-none rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-2 py-1 text-[12px] text-[var(--ui-text-primary)]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="h-7 rounded-[4px] px-2 text-[12px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={saveEditing}
                          className="h-7 rounded-[4px] bg-[var(--ui-accent)] px-2 text-[12px] font-medium text-[var(--ui-on-accent)]"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="font-mono text-[11px] text-[var(--ui-text-muted)]">{formatDuration(cue.startMs)} - {formatDuration(cue.endMs)}</div>
                          {cue.speakerName ? (
                            <span className="rounded-[4px] border border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ui-accent)]">{cue.speakerName}</span>
                          ) : null}
                        </div>
                        {cue.words?.length ? (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {cue.words.map((word) => (
                              <button
                                key={word.id}
                                type="button"
                                aria-label={`删除词：${word.text}`}
                                title={`${formatDuration(word.startMs)} - ${formatDuration(word.endMs)}`}
                                onClick={() => props.onDeleteWord(cue.id, word.id)}
                                className="rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] px-1.5 py-0.5 text-[12px] text-[var(--ui-text-primary)] hover:border-[var(--ui-danger)] hover:text-[var(--ui-danger)]"
                              >
                                {word.text}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1 break-words text-[12px] text-[var(--ui-text-primary)]">{cue.text}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditing(cue)}
                        className="h-7 flex-shrink-0 rounded-[4px] px-2 text-[11px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        aria-label="删除字幕"
                        title="删除字幕并剪除对应视频段"
                        onClick={() => props.onDeleteCue(cue.id)}
                        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[4px] text-[var(--ui-text-muted)] hover:bg-[var(--ui-control)] hover:text-[var(--ui-danger)]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function interviewKindLabel(kind: InterviewParagraphKind): string {
  if (kind === 'question') return '问题'
  if (kind === 'follow-up') return '追问'
  return '回答'
}
