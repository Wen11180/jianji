import { describe, it, expect } from 'vitest'
import {
  createEditPlan,
  addClipToPlan,
  updateClipStatus,
  removeClipFromPlan,
  getCompletedClips,
  getPendingClips,
  hasRenderingClips
} from '../../src/core/edit-plan/editPlanService'
import type { SubtitleSegment } from '../../src/core/subtitle/srtParser'

function createSegment(): SubtitleSegment {
  return {
    id: 'seg-1',
    index: 1,
    startTime: '00:00:01,000',
    endTime: '00:00:05,000',
    startMs: 1000,
    endMs: 5000,
    text: '测试字幕'
  }
}

describe('editPlanService', () => {
  describe('createEditPlan', () => {
    it('should create a new edit plan', () => {
      const plan = createEditPlan('/path/to/video.mp4', 60000)

      expect(plan.videoPath).toBe('/path/to/video.mp4')
      expect(plan.videoDurationMs).toBe(60000)
      expect(plan.clips).toHaveLength(0)
      expect(plan.id).toBeTruthy()
      expect(plan.createdAt).toBeTruthy()
    })
  })

  describe('addClipToPlan', () => {
    it('should add a clip to the plan', () => {
      const plan = createEditPlan('/path/to/video.mp4', 60000)
      const updatedPlan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试片段',
        reason: '测试理由',
        subtitleSegments: [createSegment()]
      })

      expect(updatedPlan.clips).toHaveLength(1)
      expect(updatedPlan.clips[0].name).toBe('clip_01')
      expect(updatedPlan.clips[0].status).toBe('pending')
      expect(updatedPlan.clips[0].durationMs).toBe(4000)
    })

    it('should add multiple clips', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '片段1',
        reason: '理由1',
        subtitleSegments: [createSegment()]
      })

      plan = addClipToPlan(plan, {
        name: 'clip_02',
        startMs: 6000,
        endMs: 10000,
        title: '片段2',
        reason: '理由2',
        subtitleSegments: [createSegment()]
      })

      expect(plan.clips).toHaveLength(2)
    })
  })

  describe('updateClipStatus', () => {
    it('should update clip status to rendering', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)
      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id
      const updatedPlan = updateClipStatus(plan, clipId, 'rendering')

      expect(updatedPlan.clips[0].status).toBe('rendering')
    })

    it('should update clip status to completed with output path', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)
      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id
      const updatedPlan = updateClipStatus(plan, clipId, 'completed', '/output/clip_01.mp4')

      expect(updatedPlan.clips[0].status).toBe('completed')
      expect(updatedPlan.clips[0].outputPath).toBe('/output/clip_01.mp4')
    })

    it('should update clip status to failed with error', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)
      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id
      const updatedPlan = updateClipStatus(plan, clipId, 'failed', undefined, '渲染失败')

      expect(updatedPlan.clips[0].status).toBe('failed')
      expect(updatedPlan.clips[0].error).toBe('渲染失败')
    })
  })

  describe('removeClipFromPlan', () => {
    it('should remove a clip from the plan', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)
      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id
      const updatedPlan = removeClipFromPlan(plan, clipId)

      expect(updatedPlan.clips).toHaveLength(0)
    })
  })

  describe('getCompletedClips', () => {
    it('should return only completed clips', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试1',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      plan = addClipToPlan(plan, {
        name: 'clip_02',
        startMs: 6000,
        endMs: 10000,
        title: '测试2',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      plan = updateClipStatus(plan, plan.clips[0].id, 'completed', '/output/clip_01.mp4')

      const completed = getCompletedClips(plan)
      expect(completed).toHaveLength(1)
      expect(completed[0].name).toBe('clip_01')
    })
  })

  describe('getPendingClips', () => {
    it('should return only pending clips', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试1',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      plan = addClipToPlan(plan, {
        name: 'clip_02',
        startMs: 6000,
        endMs: 10000,
        title: '测试2',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      plan = updateClipStatus(plan, plan.clips[0].id, 'completed', '/output/clip_01.mp4')

      const pending = getPendingClips(plan)
      expect(pending).toHaveLength(1)
      expect(pending[0].name).toBe('clip_02')
    })
  })

  describe('hasRenderingClips', () => {
    it('should return true when clips are rendering', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      plan = updateClipStatus(plan, plan.clips[0].id, 'rendering')

      expect(hasRenderingClips(plan)).toBe(true)
    })

    it('should return false when no clips are rendering', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      expect(hasRenderingClips(plan)).toBe(false)
    })
  })

  describe('状态流转测试', () => {
    it('should follow pending -> rendering -> completed flow', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id

      // pending
      expect(plan.clips[0].status).toBe('pending')

      // rendering
      plan = updateClipStatus(plan, clipId, 'rendering')
      expect(plan.clips[0].status).toBe('rendering')

      // completed
      plan = updateClipStatus(plan, clipId, 'completed', '/output/clip_01.mp4')
      expect(plan.clips[0].status).toBe('completed')
      expect(plan.clips[0].outputPath).toBe('/output/clip_01.mp4')
    })

    it('should follow pending -> rendering -> failed flow', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id

      // pending
      expect(plan.clips[0].status).toBe('pending')

      // rendering
      plan = updateClipStatus(plan, clipId, 'rendering')
      expect(plan.clips[0].status).toBe('rendering')

      // failed
      plan = updateClipStatus(plan, clipId, 'failed', undefined, '渲染失败')
      expect(plan.clips[0].status).toBe('failed')
      expect(plan.clips[0].error).toBe('渲染失败')
    })

    it('should support retry after failure', () => {
      let plan = createEditPlan('/path/to/video.mp4', 60000)

      plan = addClipToPlan(plan, {
        name: 'clip_01',
        startMs: 1000,
        endMs: 5000,
        title: '测试',
        reason: '测试',
        subtitleSegments: [createSegment()]
      })

      const clipId = plan.clips[0].id

      // failed
      plan = updateClipStatus(plan, clipId, 'failed', undefined, '渲染失败')
      expect(plan.clips[0].status).toBe('failed')

      // retry -> rendering
      plan = updateClipStatus(plan, clipId, 'rendering')
      expect(plan.clips[0].status).toBe('rendering')

      // success
      plan = updateClipStatus(plan, clipId, 'completed', '/output/clip_01.mp4')
      expect(plan.clips[0].status).toBe('completed')
    })
  })
})
