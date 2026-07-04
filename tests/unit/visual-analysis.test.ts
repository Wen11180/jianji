import { describe, expect, it } from 'vitest'
import {
  assessStability,
  assessVisualQuality,
  buildRejectedVisualSegments,
  buildSceneRanges,
  buildSubjectCropKeyframes,
  buildVisualDetectionIndex,
  findDuplicateVisualSegments,
  findStaticVisualRanges,
  findUnstableVisualRanges,
  findVisualQualityIssueRanges,
  selectPrimaryFace,
  summarizeCameraMotion
} from '@shared/visual-analysis'

describe('visual analysis primitives', () => {
  it('builds scene ranges from detected boundaries', () => {
    expect(buildSceneRanges([{ timeMs: 1200 }, { timeMs: 3000 }], 5000)).toEqual([
      { startMs: 0, endMs: 1200 },
      { startMs: 1200, endMs: 3000 },
      { startMs: 3000, endMs: 5000 }
    ])
  })

  it('marks visually poor frame samples as not usable', () => {
    const assessment = assessVisualQuality([
      { timeMs: 0, sharpness: 0.2, brightness: 0.5, motionJitter: 0.2 },
      { timeMs: 1000, sharpness: 0.8, brightness: 0.96, motionJitter: 0.1 },
      { timeMs: 2000, sharpness: 0.7, brightness: 0.45, motionJitter: 0.82 }
    ])

    expect(assessment).toEqual({
      usable: false,
      score: 45,
      issues: ['blur', 'overexposure', 'shake']
    })
  })

  it('builds cut ranges from consecutive poor visual quality samples', () => {
    const ranges = findVisualQualityIssueRanges([
      { timeMs: 1000, sharpness: 0.2, brightness: 0.5, motionJitter: 0.1 },
      { timeMs: 2000, sharpness: 0.25, brightness: 0.5, motionJitter: 0.1 },
      { timeMs: 4000, sharpness: 0.8, brightness: 0.5, motionJitter: 0.1 },
      { timeMs: 7000, sharpness: 0.8, brightness: 0.96, motionJitter: 0.1 }
    ], 9000, { sampleWindowMs: 1000, mergeGapMs: 500 })

    expect(ranges).toEqual([
      { startMs: 500, endMs: 2500 },
      { startMs: 6500, endMs: 7500 }
    ])
  })

  it('scores noisy samples and marks rejected visual segments out of the edit by default', () => {
    const samples = [
      { timeMs: 1000, sharpness: 0.82, brightness: 0.5, motionJitter: 0.2, noise: 0.91 },
      { timeMs: 2000, sharpness: 0.8, brightness: 0.5, motionJitter: 0.12, noise: 0.88 }
    ]

    expect(assessVisualQuality(samples)).toEqual({
      usable: false,
      score: 85,
      issues: ['noise']
    })

    expect(buildRejectedVisualSegments(samples, 5000, { sampleWindowMs: 1000 })).toEqual([
      {
        id: 'visual-reject-1',
        startMs: 500,
        endMs: 2500,
        reason: 'visual-quality',
        participatesInEdit: false
      }
    ])
  })

  it('detects static visual ranges from low frame-change samples', () => {
    expect(findStaticVisualRanges([
      { timeMs: 1000, differenceRatio: 0.01 },
      { timeMs: 2000, differenceRatio: 0.005 },
      { timeMs: 3000, differenceRatio: 0.015 },
      { timeMs: 5000, differenceRatio: 0.2 }
    ], 7000, { maxFrameChange: 0.02, minDurationMs: 2500, sampleWindowMs: 1000 })).toEqual([
      { startMs: 500, endMs: 3500 }
    ])
  })

  it('marks later near-identical visual fingerprints as duplicate segments', () => {
    expect(findDuplicateVisualSegments([
      { id: 'shot-a', startMs: 0, endMs: 4000, fingerprint: '11110000' },
      { id: 'shot-b', startMs: 5000, endMs: 9000, fingerprint: '11110001' },
      { id: 'shot-c', startMs: 10_000, endMs: 13_000, fingerprint: '00001111' }
    ], { maxFingerprintDistance: 1 })).toEqual([
      {
        duplicateId: 'shot-b',
        originalId: 'shot-a',
        startMs: 5000,
        endMs: 9000,
        distance: 1
      }
    ])
  })

  it('summarizes camera movement and flags unstable ranges', () => {
    const motion = [
      { timeMs: 1000, panX: 3, panY: 0.1, zoomDelta: 0.01, jitter: 0.12 },
      { timeMs: 2000, panX: 4, panY: 0.2, zoomDelta: 0.02, jitter: 0.86 },
      { timeMs: 3000, panX: 2, panY: 0.1, zoomDelta: 0.01, jitter: 0.82 }
    ]

    expect(summarizeCameraMotion(motion)).toEqual({
      kind: 'pan-right',
      confidence: 0.8,
      averagePanX: 3,
      averagePanY: 0,
      averageZoomDelta: 0,
      averageJitter: 0.6
    })
    expect(assessStability(motion)).toEqual({
      stable: false,
      score: 40,
      severity: 'severe-shake',
      averageJitter: 0.6,
      maxJitter: 0.86
    })
    expect(findUnstableVisualRanges(motion, 5000, { minJitter: 0.75, sampleWindowMs: 1000 })).toEqual([
      { startMs: 1500, endMs: 3500 }
    ])
  })

  it('selects the primary face and builds vertical crop keyframes around the subject', () => {
    expect(selectPrimaryFace([
      { id: 'small-face', startMs: 0, endMs: 5000, confidence: 0.98, box: { x: 100, y: 100, width: 100, height: 100 } },
      { id: 'main-face', startMs: 0, endMs: 4000, confidence: 0.94, box: { x: 1200, y: 120, width: 360, height: 420 } }
    ])?.id).toBe('main-face')

    expect(buildSubjectCropKeyframes([
      { timeMs: 1000, box: { x: 1320, y: 180, width: 360, height: 520 }, confidence: 0.92 }
    ], { sourceWidth: 1920, sourceHeight: 1080, targetAspectRatio: '9:16' })).toEqual([
      { timeMs: 1000, x: 1196, y: 0, width: 608, height: 1080 }
    ])
  })

  it('indexes object and OCR detections as time-ranged visual evidence', () => {
    expect(buildVisualDetectionIndex({
      objects: [
        { id: 'object-1', label: '商品', startMs: 1000, endMs: 3000, confidence: 0.91 },
        { id: 'object-2', label: '宠物', startMs: 4200, endMs: 5000, confidence: 0.6 }
      ],
      ocrTexts: [
        { id: 'ocr-1', text: '新品 9.9', startMs: 1200, endMs: 2200, confidence: 0.88 }
      ],
      minConfidence: 0.75
    })).toEqual([
      { id: 'object-1', kind: 'object', label: '商品', startMs: 1000, endMs: 3000, confidence: 0.91 },
      { id: 'ocr-1', kind: 'ocr', label: '新品 9.9', startMs: 1200, endMs: 2200, confidence: 0.88 }
    ])
  })
})
