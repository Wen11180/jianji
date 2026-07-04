import type { SubtitleCue, TimeRange } from './types'

export type InterviewParagraphKind = 'question' | 'answer' | 'follow-up'

export interface InterviewParagraph extends TimeRange {
  kind: InterviewParagraphKind
  speakerId?: string
  cueIds: string[]
}

export interface CameraAngle {
  id: string
  kind: 'speaker' | 'wide' | 'reaction' | 'broll'
  speakerId?: string
}

export type MulticamSwitchReason = 'speaker' | 'pause' | 'rhythm'

export interface MulticamSwitch extends TimeRange {
  cameraId: string
  reason: MulticamSwitchReason
}

export interface MulticamSwitchOptions {
  pauseSwitchMs?: number
  rhythmSwitchMs?: number
}

export interface BrollRange extends TimeRange {
  mediaId: string
}

export type JumpCutSmoothingPlanItem =
  | (TimeRange & { type: 'zoom'; scale: number; reason: 'hide-jump-cut' })
  | (TimeRange & { type: 'broll'; mediaId: string; reason: 'cover-jump-cut' })

export interface JumpCutSmoothingOptions {
  paddingMs?: number
  zoomScale?: number
}

const QUESTION_PATTERN = /[?？]|(什么|为什么|怎么|怎样|如何|哪|吗|呢|能不能|是不是|有没有)/

export function segmentInterviewTranscript(cues: SubtitleCue[]): InterviewParagraph[] {
  const paragraphs: InterviewParagraph[] = []
  let answeredQuestion = false
  let seenQuestion = false

  for (const cue of [...cues].sort((left, right) => left.startMs - right.startMs)) {
    const isQuestion = QUESTION_PATTERN.test(cue.text)
    const kind: InterviewParagraphKind = isQuestion
      ? seenQuestion && answeredQuestion ? 'follow-up' : 'question'
      : 'answer'

    if (isQuestion) {
      seenQuestion = true
      answeredQuestion = false
    } else if (seenQuestion) {
      answeredQuestion = true
    }

    const previous = paragraphs.at(-1)
    if (previous && previous.kind === kind && previous.speakerId === cue.speakerId) {
      previous.endMs = Math.max(previous.endMs, cue.endMs)
      previous.cueIds.push(cue.id)
      continue
    }

    paragraphs.push({
      kind,
      startMs: cue.startMs,
      endMs: cue.endMs,
      speakerId: cue.speakerId,
      cueIds: [cue.id]
    })
  }

  return paragraphs
}

export function planMulticamSwitches(
  cues: SubtitleCue[],
  cameras: CameraAngle[],
  options: MulticamSwitchOptions = {}
): MulticamSwitch[] {
  const pauseSwitchMs = options.pauseSwitchMs ?? 800
  const rhythmSwitchMs = options.rhythmSwitchMs ?? 4000
  const fallbackCamera = cameras.find((camera) => camera.kind === 'wide')
    ?? cameras.find((camera) => camera.kind === 'reaction')
    ?? cameras[0]
  const switches: MulticamSwitch[] = []
  let previousEndMs: number | undefined

  for (const cue of [...cues].sort((left, right) => left.startMs - right.startMs)) {
    if (!fallbackCamera) {
      break
    }

    if (previousEndMs !== undefined && cue.startMs - previousEndMs >= pauseSwitchMs) {
      switches.push({
        startMs: previousEndMs,
        endMs: cue.startMs,
        cameraId: fallbackCamera.id,
        reason: 'pause'
      })
    }

    const speakerCamera = findSpeakerCamera(cameras, cue.speakerId) ?? fallbackCamera
    const cueDurationMs = cue.endMs - cue.startMs
    if (cueDurationMs > rhythmSwitchMs && speakerCamera.id !== fallbackCamera.id) {
      const rhythmStartMs = cue.startMs + rhythmSwitchMs
      switches.push({
        startMs: cue.startMs,
        endMs: rhythmStartMs,
        cameraId: speakerCamera.id,
        reason: 'speaker'
      })
      switches.push({
        startMs: rhythmStartMs,
        endMs: cue.endMs,
        cameraId: fallbackCamera.id,
        reason: 'rhythm'
      })
    } else {
      switches.push({
        startMs: cue.startMs,
        endMs: cue.endMs,
        cameraId: speakerCamera.id,
        reason: 'speaker'
      })
    }

    previousEndMs = cue.endMs
  }

  return switches
}

export function buildJumpCutSmoothingPlan(
  cutRanges: TimeRange[],
  brollRanges: BrollRange[] = [],
  options: JumpCutSmoothingOptions = {}
): JumpCutSmoothingPlanItem[] {
  const paddingMs = options.paddingMs ?? 160
  const zoomScale = options.zoomScale ?? 1.03

  return [...cutRanges]
    .sort((left, right) => left.startMs - right.startMs)
    .map((cutRange) => {
      const broll = brollRanges.find((range) => range.startMs <= cutRange.startMs && range.endMs >= cutRange.endMs)
      if (broll) {
        return {
          type: 'broll',
          startMs: broll.startMs,
          endMs: broll.endMs,
          mediaId: broll.mediaId,
          reason: 'cover-jump-cut'
        }
      }

      return {
        type: 'zoom',
        startMs: Math.max(0, cutRange.startMs - paddingMs),
        endMs: cutRange.endMs + paddingMs,
        scale: zoomScale,
        reason: 'hide-jump-cut'
      }
    })
}

function findSpeakerCamera(cameras: CameraAngle[], speakerId: string | undefined): CameraAngle | undefined {
  return cameras.find((camera) => camera.kind === 'speaker' && camera.speakerId === speakerId)
}
