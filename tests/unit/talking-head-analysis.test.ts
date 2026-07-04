import { describe, expect, it } from 'vitest'
import { buildJumpCutSmoothingPlan, planMulticamSwitches, segmentInterviewTranscript } from '@shared/talking-head-analysis'
import type { SubtitleCue } from '@shared/types'

describe('talking-head and interview analysis primitives', () => {
  it('segments interview transcript cues into question, answer, and follow-up paragraphs', () => {
    const paragraphs = segmentInterviewTranscript([
      cue('q1', 0, 1200, '你是怎么开始做短视频的？', 'host'),
      cue('a1', 1500, 3000, '一开始就是记录日常。', 'guest'),
      cue('a2', 3100, 5000, '后来发现大家更喜欢实操经验。', 'guest'),
      cue('q2', 5400, 6600, '那第一个爆款是什么？', 'host')
    ])

    expect(paragraphs).toEqual([
      { kind: 'question', startMs: 0, endMs: 1200, speakerId: 'host', cueIds: ['q1'] },
      { kind: 'answer', startMs: 1500, endMs: 5000, speakerId: 'guest', cueIds: ['a1', 'a2'] },
      { kind: 'follow-up', startMs: 5400, endMs: 6600, speakerId: 'host', cueIds: ['q2'] }
    ])
  })

  it('plans multicam switches by active speaker, pause, and rhythm breaks', () => {
    const switches = planMulticamSwitches([
      cue('cue-1', 0, 1000, '开场问题？', 'host'),
      cue('cue-2', 2200, 6800, '这里是一段较长回答，需要中途切一下节奏。', 'guest'),
      cue('cue-3', 8200, 9200, '追问一句。', 'host')
    ], [
      { id: 'cam-host', kind: 'speaker', speakerId: 'host' },
      { id: 'cam-guest', kind: 'speaker', speakerId: 'guest' },
      { id: 'cam-wide', kind: 'wide' }
    ], { pauseSwitchMs: 800, rhythmSwitchMs: 3000 })

    expect(switches).toEqual([
      { startMs: 0, endMs: 1000, cameraId: 'cam-host', reason: 'speaker' },
      { startMs: 1000, endMs: 2200, cameraId: 'cam-wide', reason: 'pause' },
      { startMs: 2200, endMs: 5200, cameraId: 'cam-guest', reason: 'speaker' },
      { startMs: 5200, endMs: 6800, cameraId: 'cam-wide', reason: 'rhythm' },
      { startMs: 6800, endMs: 8200, cameraId: 'cam-wide', reason: 'pause' },
      { startMs: 8200, endMs: 9200, cameraId: 'cam-host', reason: 'speaker' }
    ])
  })

  it('hides jump cuts with available b-roll before falling back to a slight zoom', () => {
    const plan = buildJumpCutSmoothingPlan([
      { startMs: 4000, endMs: 4350 },
      { startMs: 9000, endMs: 9600 }
    ], [
      { mediaId: 'broll-1', startMs: 8800, endMs: 9800 }
    ], { paddingMs: 200, zoomScale: 1.03 })

    expect(plan).toEqual([
      { type: 'zoom', startMs: 3800, endMs: 4550, scale: 1.03, reason: 'hide-jump-cut' },
      { type: 'broll', startMs: 8800, endMs: 9800, mediaId: 'broll-1', reason: 'cover-jump-cut' }
    ])
  })
})

function cue(id: string, startMs: number, endMs: number, text: string, speakerId: string): SubtitleCue {
  return { id, startMs, endMs, text, speakerId }
}
