import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SubtitleEditor } from '@renderer/components/SubtitleEditor'

describe('SubtitleEditor transcript actions', () => {
  it('routes the delete button to cue deletion', () => {
    const onDeleteCue = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 1000, endMs: 2000, text: '删掉这一句' }]}
        onChangeCue={vi.fn()}
        onDeleteCue={onDeleteCue}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onExportSrt={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '删除字幕' }))

    expect(onDeleteCue).toHaveBeenCalledWith('cue-1')
  })

  it('routes timestamped word clicks to word deletion', () => {
    const onDeleteWord = vi.fn()

    render(
      <SubtitleEditor
        cues={[{
          id: 'cue-1',
          startMs: 0,
          endMs: 2000,
          text: '保留 删除',
          words: [
            { id: 'word-1', text: '保留', startMs: 0, endMs: 1000 },
            { id: 'word-2', text: '删除', startMs: 1000, endMs: 2000 }
          ]
        }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={onDeleteWord}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onExportSrt={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '删除词：删除' }))

    expect(onDeleteWord).toHaveBeenCalledWith('cue-1', 'word-2')
  })

  it('routes the pause compression button', () => {
    const onCompressPauses = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '一句话' }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={onCompressPauses}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onExportSrt={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '压缩长停顿' }))

    expect(onCompressPauses).toHaveBeenCalledTimes(1)
  })

  it('routes the speech issue detection button', () => {
    const onDetectSpeechIssues = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '一句话' }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={onDetectSpeechIssues}
        onDetectSpeakers={vi.fn()}
        onExportSrt={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '标记口误' }))

    expect(onDetectSpeechIssues).toHaveBeenCalledTimes(1)
  })

  it('routes the speaker detection button and shows speaker labels', () => {
    const onDetectSpeakers = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerName: '主持人' }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={onDetectSpeakers}
        onExportSrt={vi.fn()}
      />
    )

    expect(screen.getByText('主持人')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '识别说话人' }))

    expect(onDetectSpeakers).toHaveBeenCalledTimes(1)
  })

  it('commits speaker name edits when the speaker field loses focus', () => {
    const onRenameSpeaker = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' }]}
        speakers={[{ id: 'speaker-1', name: '说话人 1', cueCount: 1 }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onRenameSpeaker={onRenameSpeaker}
        onExportSrt={vi.fn()}
      />
    )

    const input = screen.getByLabelText('重命名说话人 1')
    fireEvent.change(input, { target: { value: '主持人' } })

    expect(onRenameSpeaker).not.toHaveBeenCalled()
    fireEvent.blur(input)
    expect(onRenameSpeaker).toHaveBeenCalledWith('speaker-1', '主持人')
  })

  it('commits speaker name edits with Enter', () => {
    const onRenameSpeaker = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' }]}
        speakers={[{ id: 'speaker-1', name: '说话人 1', cueCount: 1 }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onRenameSpeaker={onRenameSpeaker}
        onExportSrt={vi.fn()}
      />
    )

    const input = screen.getByLabelText('重命名说话人 1')
    fireEvent.change(input, { target: { value: '主持人' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onRenameSpeaker).toHaveBeenCalledWith('speaker-1', '主持人')
  })

  it('cancels speaker name edits with Escape', () => {
    const onRenameSpeaker = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' }]}
        speakers={[{ id: 'speaker-1', name: '说话人 1', cueCount: 1 }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onRenameSpeaker={onRenameSpeaker}
        onExportSrt={vi.fn()}
      />
    )

    const input = screen.getByLabelText('重命名说话人 1')
    fireEvent.change(input, { target: { value: '主持人' } })
    fireEvent.keyDown(input, { key: 'Escape' })

    expect(input).toHaveValue('说话人 1')
    fireEvent.blur(input)
    expect(onRenameSpeaker).not.toHaveBeenCalled()
  })

  it('shows updated speaker names after an external speaker state change', () => {
    const onRenameSpeaker = vi.fn()
    const view = render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' }]}
        speakers={[{ id: 'speaker-1', name: '说话人 1', cueCount: 1 }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onRenameSpeaker={onRenameSpeaker}
        onExportSrt={vi.fn()}
      />
    )

    const input = screen.getByLabelText('重命名说话人 1')
    fireEvent.change(input, { target: { value: '主持人' } })
    fireEvent.blur(input)
    view.rerender(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1', speakerName: '说话人 1' }]}
        speakers={[{ id: 'speaker-1', name: '说话人 1', cueCount: 1 }]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onRenameSpeaker={onRenameSpeaker}
        onExportSrt={vi.fn()}
      />
    )

    expect(screen.getByLabelText('重命名说话人 1')).toHaveValue('说话人 1')
  })

  it('routes the multicam button', () => {
    const onApplyMulticam = vi.fn()

    render(
      <SubtitleEditor
        cues={[{ id: 'cue-1', startMs: 0, endMs: 2000, text: '你好', speakerId: 'speaker-1' }]}
        canApplyMulticam={true}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onApplyMulticam={onApplyMulticam}
        onExportSrt={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '自动多机位' }))

    expect(onApplyMulticam).toHaveBeenCalledTimes(1)
  })

  it('shows detected interview questions, answers, and follow-ups', () => {
    render(
      <SubtitleEditor
        cues={[
          { id: 'cue-1', startMs: 0, endMs: 1800, text: '你为什么开始做这个产品？', speakerId: 'host', speakerName: '主持人' },
          { id: 'cue-2', startMs: 2000, endMs: 5200, text: '因为我们一直遇到同一个收纳问题。', speakerId: 'guest', speakerName: '嘉宾' },
          { id: 'cue-3', startMs: 5600, endMs: 7000, text: '那最难的地方是什么？', speakerId: 'host', speakerName: '主持人' }
        ]}
        onChangeCue={vi.fn()}
        onDeleteCue={vi.fn()}
        onDeleteWord={vi.fn()}
        onCleanFillers={vi.fn()}
        onCompressPauses={vi.fn()}
        onDetectSpeechIssues={vi.fn()}
        onDetectSpeakers={vi.fn()}
        onExportSrt={vi.fn()}
      />
    )

    const structure = screen.getByRole('region', { name: '采访结构' })
    expect(structure).toHaveTextContent('问题')
    expect(structure).toHaveTextContent('回答')
    expect(structure).toHaveTextContent('追问')
    expect(structure).toHaveTextContent('3 个段落')
  })
})
