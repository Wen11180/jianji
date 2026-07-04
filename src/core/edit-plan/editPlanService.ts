import type { SubtitleSegment } from '../subtitle/srtParser'

export type ClipStatus = 'pending' | 'rendering' | 'completed' | 'failed'

export interface EditPlanClip {
  id: string
  name: string
  startMs: number
  endMs: number
  durationMs: number
  title: string
  reason: string
  status: ClipStatus
  outputPath?: string
  error?: string
  subtitleSegments: SubtitleSegment[]
}

export interface EditPlan {
  id: string
  videoPath: string
  videoDurationMs: number
  clips: EditPlanClip[]
  createdAt: string
  updatedAt: string
}

/**
 * 创建新的编辑计划
 */
export function createEditPlan(videoPath: string, videoDurationMs: number): EditPlan {
  return {
    id: generateId(),
    videoPath,
    videoDurationMs,
    clips: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
}

/**
 * 添加片段到编辑计划
 */
export function addClipToPlan(
  plan: EditPlan,
  clip: Omit<EditPlanClip, 'id' | 'status' | 'durationMs'>
): EditPlan {
  const newClip: EditPlanClip = {
    ...clip,
    id: generateId(),
    status: 'pending',
    durationMs: clip.endMs - clip.startMs
  }

  return {
    ...plan,
    clips: [...plan.clips, newClip],
    updatedAt: new Date().toISOString()
  }
}

/**
 * 更新片段状态
 */
export function updateClipStatus(
  plan: EditPlan,
  clipId: string,
  status: ClipStatus,
  outputPath?: string,
  error?: string
): EditPlan {
  return {
    ...plan,
    clips: plan.clips.map(clip =>
      clip.id === clipId
        ? { ...clip, status, outputPath, error }
        : clip
    ),
    updatedAt: new Date().toISOString()
  }
}

/**
 * 移除片段
 */
export function removeClipFromPlan(plan: EditPlan, clipId: string): EditPlan {
  return {
    ...plan,
    clips: plan.clips.filter(clip => clip.id !== clipId),
    updatedAt: new Date().toISOString()
  }
}

/**
 * 获取已完成的片段
 */
export function getCompletedClips(plan: EditPlan): EditPlanClip[] {
  return plan.clips.filter(clip => clip.status === 'completed')
}

/**
 * 获取待渲染的片段
 */
export function getPendingClips(plan: EditPlan): EditPlanClip[] {
  return plan.clips.filter(clip => clip.status === 'pending')
}

/**
 * 检查是否有片段正在渲染
 */
export function hasRenderingClips(plan: EditPlan): boolean {
  return plan.clips.some(clip => clip.status === 'rendering')
}

/**
 * 生成唯一 ID
 */
function generateId(): string {
  return `clip-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}
