import type { TimeRange } from './types'

export interface SceneBoundary {
  timeMs: number
}

export interface VisualQualitySample {
  timeMs: number
  sharpness: number
  brightness: number
  motionJitter: number
  noise?: number
}

export type VisualQualityIssue = 'blur' | 'overexposure' | 'underexposure' | 'noise' | 'shake'

export interface VisualQualityAssessment {
  usable: boolean
  score: number
  issues: VisualQualityIssue[]
}

export interface VisualQualityRangeOptions {
  sampleWindowMs?: number
  mergeGapMs?: number
}

export interface RejectedVisualSegment extends TimeRange {
  id: string
  reason: 'visual-quality'
  participatesInEdit: false
}

export interface FrameChangeSample {
  timeMs: number
  differenceRatio: number
}

export interface StaticVisualRangeOptions {
  maxFrameChange?: number
  minDurationMs?: number
  sampleWindowMs?: number
}

export interface VisualFingerprintSegment extends TimeRange {
  id: string
  fingerprint: string
}

export interface DuplicateVisualSegment extends TimeRange {
  duplicateId: string
  originalId: string
  distance: number
}

export interface DuplicateVisualOptions {
  maxFingerprintDistance?: number
}

export interface CameraMotionSample {
  timeMs: number
  panX: number
  panY: number
  zoomDelta: number
  jitter: number
}

export type CameraMotionKind = 'still' | 'pan-right' | 'pan-left' | 'tilt-down' | 'tilt-up' | 'push-in' | 'pull-out' | 'shake'

export interface CameraMotionSummary {
  kind: CameraMotionKind
  confidence: number
  averagePanX: number
  averagePanY: number
  averageZoomDelta: number
  averageJitter: number
}

export interface StabilityAssessment {
  stable: boolean
  score: number
  severity: 'stable' | 'minor-shake' | 'severe-shake'
  averageJitter: number
  maxJitter: number
}

export interface UnstableVisualRangeOptions {
  minJitter?: number
  sampleWindowMs?: number
  mergeGapMs?: number
}

export interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface FaceDetection extends TimeRange {
  id: string
  confidence: number
  box: BoundingBox
}

export interface SubjectTrackSample {
  timeMs: number
  box: BoundingBox
  confidence: number
}

export interface CropKeyframe {
  timeMs: number
  x: number
  y: number
  width: number
  height: number
}

export interface SubjectCropOptions {
  sourceWidth: number
  sourceHeight: number
  targetAspectRatio: '9:16' | '16:9' | '1:1'
}

export interface DetectedObject extends TimeRange {
  id: string
  label: string
  confidence: number
}

export interface OcrTextDetection extends TimeRange {
  id: string
  text: string
  confidence: number
}

export interface VisualDetectionIndexInput {
  objects: DetectedObject[]
  ocrTexts: OcrTextDetection[]
  minConfidence?: number
}

export interface VisualDetectionEvidence extends TimeRange {
  id: string
  kind: 'object' | 'ocr'
  label: string
  confidence: number
}

const QUALITY_THRESHOLDS = {
  minSharpness: 0.35,
  minBrightness: 0.08,
  maxBrightness: 0.92,
  maxNoise: 0.75,
  maxMotionJitter: 0.75
}

const ISSUE_PENALTIES: Record<VisualQualityIssue, number> = {
  blur: 20,
  overexposure: 15,
  underexposure: 15,
  noise: 15,
  shake: 20
}

export function buildSceneRanges(boundaries: SceneBoundary[], durationMs: number): TimeRange[] {
  const sortedBoundaries = [...new Set(boundaries
    .map((boundary) => boundary.timeMs)
    .filter((timeMs) => timeMs > 0 && timeMs < durationMs))]
    .sort((a, b) => a - b)

  const points = [0, ...sortedBoundaries, durationMs]
  return points.slice(0, -1).map((startMs, index) => ({
    startMs,
    endMs: points[index + 1]
  }))
}

export function assessVisualQuality(samples: VisualQualitySample[]): VisualQualityAssessment {
  const issues = collectQualityIssues(samples)
  const penalty = issues.reduce((sum, issue) => sum + ISSUE_PENALTIES[issue], 0)

  return {
    usable: issues.length === 0,
    score: Math.max(0, 100 - penalty),
    issues
  }
}

export function findVisualQualityIssueRanges(
  samples: VisualQualitySample[],
  durationMs: number,
  options: VisualQualityRangeOptions = {}
): TimeRange[] {
  const sampleWindowMs = options.sampleWindowMs ?? 1000
  const mergeGapMs = options.mergeGapMs ?? 500
  const halfWindowMs = sampleWindowMs / 2
  const poorSampleRanges = samples
    .filter((sample) => !assessVisualQuality([sample]).usable)
    .map((sample) => ({
      startMs: clamp(sample.timeMs - halfWindowMs, 0, durationMs),
      endMs: clamp(sample.timeMs + halfWindowMs, 0, durationMs)
    }))
    .filter((range) => range.endMs > range.startMs)

  return mergeRanges(poorSampleRanges, mergeGapMs)
}

export function buildRejectedVisualSegments(
  samples: VisualQualitySample[],
  durationMs: number,
  options: VisualQualityRangeOptions = {}
): RejectedVisualSegment[] {
  return findVisualQualityIssueRanges(samples, durationMs, options).map((range, index) => ({
    id: `visual-reject-${index + 1}`,
    startMs: range.startMs,
    endMs: range.endMs,
    reason: 'visual-quality',
    participatesInEdit: false
  }))
}

export function findStaticVisualRanges(
  samples: FrameChangeSample[],
  durationMs: number,
  options: StaticVisualRangeOptions = {}
): TimeRange[] {
  const maxFrameChange = options.maxFrameChange ?? 0.02
  const minDurationMs = options.minDurationMs ?? 2000
  const halfWindowMs = (options.sampleWindowMs ?? 1000) / 2
  const sortedSamples = [...samples].sort((left, right) => left.timeMs - right.timeMs)
  const ranges: TimeRange[] = []
  let runStartMs: number | undefined
  let runEndMs: number | undefined

  for (const sample of sortedSamples) {
    if (sample.differenceRatio <= maxFrameChange) {
      runStartMs ??= sample.timeMs
      runEndMs = sample.timeMs
      continue
    }

    pushStaticRange(ranges, runStartMs, runEndMs, halfWindowMs, minDurationMs, durationMs)
    runStartMs = undefined
    runEndMs = undefined
  }

  pushStaticRange(ranges, runStartMs, runEndMs, halfWindowMs, minDurationMs, durationMs)
  return ranges
}

export function findDuplicateVisualSegments(
  segments: VisualFingerprintSegment[],
  options: DuplicateVisualOptions = {}
): DuplicateVisualSegment[] {
  const maxFingerprintDistance = options.maxFingerprintDistance ?? 2
  const sortedSegments = [...segments].sort((left, right) => left.startMs - right.startMs)
  const duplicates: DuplicateVisualSegment[] = []

  for (let index = 0; index < sortedSegments.length; index += 1) {
    const segment = sortedSegments[index]

    for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
      const previous = sortedSegments[previousIndex]
      const distance = fingerprintDistance(previous.fingerprint, segment.fingerprint)

      if (distance <= maxFingerprintDistance) {
        duplicates.push({
          duplicateId: segment.id,
          originalId: previous.id,
          startMs: segment.startMs,
          endMs: segment.endMs,
          distance
        })
        break
      }
    }
  }

  return duplicates
}

export function summarizeCameraMotion(samples: CameraMotionSample[]): CameraMotionSummary {
  const averagePanX = roundedAverage(samples.map((sample) => sample.panX), 0)
  const averagePanY = roundedAverage(samples.map((sample) => sample.panY), 0)
  const averageZoomDelta = roundedAverage(samples.map((sample) => sample.zoomDelta), 0)
  const averageJitter = roundedAverage(samples.map((sample) => sample.jitter), 1)
  const kind = classifyCameraMotion({ averagePanX, averagePanY, averageZoomDelta, averageJitter })

  return {
    kind,
    confidence: kind === 'still' ? 0.6 : 0.8,
    averagePanX,
    averagePanY,
    averageZoomDelta,
    averageJitter
  }
}

export function assessStability(samples: CameraMotionSample[]): StabilityAssessment {
  const averageJitter = roundedAverage(samples.map((sample) => sample.jitter), 1)
  const maxJitter = rounded(Math.max(0, ...samples.map((sample) => sample.jitter)), 2)
  const severity = maxJitter >= 0.75 ? 'severe-shake' : averageJitter >= 0.35 ? 'minor-shake' : 'stable'

  return {
    stable: severity === 'stable',
    score: Math.max(0, Math.round(100 - averageJitter * 100)),
    severity,
    averageJitter,
    maxJitter
  }
}

export function findUnstableVisualRanges(
  samples: CameraMotionSample[],
  durationMs: number,
  options: UnstableVisualRangeOptions = {}
): TimeRange[] {
  const minJitter = options.minJitter ?? 0.75
  const halfWindowMs = (options.sampleWindowMs ?? 1000) / 2
  const mergeGapMs = options.mergeGapMs ?? 500
  const ranges = samples
    .filter((sample) => sample.jitter >= minJitter)
    .map((sample) => ({
      startMs: clamp(sample.timeMs - halfWindowMs, 0, durationMs),
      endMs: clamp(sample.timeMs + halfWindowMs, 0, durationMs)
    }))
    .filter((range) => range.endMs > range.startMs)

  return mergeRanges(ranges, mergeGapMs)
}

export function selectPrimaryFace(faces: FaceDetection[]): FaceDetection | undefined {
  return [...faces]
    .filter((face) => face.confidence > 0)
    .sort((left, right) => faceScore(right) - faceScore(left))[0]
}

export function buildSubjectCropKeyframes(
  samples: SubjectTrackSample[],
  options: SubjectCropOptions
): CropKeyframe[] {
  const ratio = aspectRatioValue(options.targetAspectRatio)
  const sourceRatio = options.sourceWidth / options.sourceHeight
  const width = sourceRatio > ratio ? Math.round(options.sourceHeight * ratio) : options.sourceWidth
  const height = sourceRatio > ratio ? options.sourceHeight : Math.round(options.sourceWidth / ratio)

  return samples
    .filter((sample) => sample.confidence > 0)
    .sort((left, right) => left.timeMs - right.timeMs)
    .map((sample) => {
      const centerX = sample.box.x + sample.box.width / 2
      const centerY = sample.box.y + sample.box.height / 2

      return {
        timeMs: sample.timeMs,
        x: clamp(centerX - width / 2, 0, options.sourceWidth - width),
        y: clamp(centerY - height / 2, 0, options.sourceHeight - height),
        width,
        height
      }
    })
}

export function buildVisualDetectionIndex(input: VisualDetectionIndexInput): VisualDetectionEvidence[] {
  const minConfidence = input.minConfidence ?? 0
  const objectEvidence: VisualDetectionEvidence[] = input.objects
    .filter((item) => item.confidence >= minConfidence)
    .map((item) => ({
      id: item.id,
      kind: 'object',
      label: item.label,
      startMs: item.startMs,
      endMs: item.endMs,
      confidence: item.confidence
    }))

  const ocrEvidence: VisualDetectionEvidence[] = input.ocrTexts
    .filter((item) => item.confidence >= minConfidence)
    .map((item) => ({
      id: item.id,
      kind: 'ocr',
      label: item.text,
      startMs: item.startMs,
      endMs: item.endMs,
      confidence: item.confidence
    }))

  return [...objectEvidence, ...ocrEvidence].sort((left, right) => left.startMs - right.startMs)
}

function collectQualityIssues(samples: VisualQualitySample[]): VisualQualityIssue[] {
  const issues = new Set<VisualQualityIssue>()

  for (const sample of samples) {
    if (sample.sharpness < QUALITY_THRESHOLDS.minSharpness) {
      issues.add('blur')
    }

    if (sample.brightness > QUALITY_THRESHOLDS.maxBrightness) {
      issues.add('overexposure')
    }

    if (sample.brightness < QUALITY_THRESHOLDS.minBrightness) {
      issues.add('underexposure')
    }

    if (sample.noise !== undefined && sample.noise > QUALITY_THRESHOLDS.maxNoise) {
      issues.add('noise')
    }

    if (sample.motionJitter > QUALITY_THRESHOLDS.maxMotionJitter) {
      issues.add('shake')
    }
  }

  return Array.from(issues)
}

function mergeRanges(ranges: TimeRange[], mergeGapMs: number): TimeRange[] {
  const sorted = [...ranges].sort((a, b) => a.startMs - b.startMs)
  const merged: TimeRange[] = []

  for (const range of sorted) {
    const previous = merged.at(-1)
    if (!previous || range.startMs - previous.endMs > mergeGapMs) {
      merged.push({ ...range })
      continue
    }

    previous.endMs = Math.max(previous.endMs, range.endMs)
  }

  return merged
}

function pushStaticRange(
  ranges: TimeRange[],
  runStartMs: number | undefined,
  runEndMs: number | undefined,
  halfWindowMs: number,
  minDurationMs: number,
  durationMs: number
): void {
  if (runStartMs === undefined || runEndMs === undefined) {
    return
  }

  const range = {
    startMs: clamp(runStartMs - halfWindowMs, 0, durationMs),
    endMs: clamp(runEndMs + halfWindowMs, 0, durationMs)
  }
  if (range.endMs - range.startMs >= minDurationMs) {
    ranges.push(range)
  }
}

function fingerprintDistance(left: string, right: string): number {
  const length = Math.max(left.length, right.length)
  let distance = 0

  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) {
      distance += 1
    }
  }

  return distance
}

function classifyCameraMotion(summary: Omit<CameraMotionSummary, 'kind' | 'confidence'>): CameraMotionKind {
  if (summary.averagePanX >= 1) {
    return 'pan-right'
  }
  if (summary.averagePanX <= -1) {
    return 'pan-left'
  }
  if (summary.averagePanY >= 1) {
    return 'tilt-down'
  }
  if (summary.averagePanY <= -1) {
    return 'tilt-up'
  }
  if (summary.averageZoomDelta >= 1) {
    return 'push-in'
  }
  if (summary.averageZoomDelta <= -1) {
    return 'pull-out'
  }
  if (summary.averageJitter >= 0.75) {
    return 'shake'
  }

  return 'still'
}

function roundedAverage(values: number[], digits: number): number {
  if (values.length === 0) {
    return 0
  }

  return rounded(values.reduce((sum, value) => sum + value, 0) / values.length, digits)
}

function rounded(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function faceScore(face: FaceDetection): number {
  return face.confidence * face.box.width * face.box.height * Math.max(1, face.endMs - face.startMs)
}

function aspectRatioValue(value: SubjectCropOptions['targetAspectRatio']): number {
  if (value === '9:16') {
    return 9 / 16
  }
  if (value === '16:9') {
    return 16 / 9
  }

  return 1
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}
