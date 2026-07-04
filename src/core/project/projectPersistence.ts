import type { EditPlan } from '../edit-plan/editPlanService'
import type { SubtitleSegment } from '../subtitle/srtParser'

export interface ProjectFile {
  version: string
  name: string
  videoPath: string
  videoDurationMs: number
  subtitles: SubtitleSegment[]
  editPlan: EditPlan
  createdAt: string
  updatedAt: string
}

export interface SaveResult {
  success: boolean
  filePath?: string
  error?: string
}

export interface LoadResult {
  success: boolean
  project?: ProjectFile
  error?: string
}

/**
 * 创建项目文件对象
 */
export function createProjectFile(
  name: string,
  videoPath: string,
  videoDurationMs: number,
  subtitles: SubtitleSegment[],
  editPlan: EditPlan
): ProjectFile {
  const now = new Date().toISOString()

  return {
    version: '1.0.0',
    name,
    videoPath,
    videoDurationMs,
    subtitles,
    editPlan,
    createdAt: now,
    updatedAt: now
  }
}

/**
 * 验证项目文件格式
 */
export function validateProjectFile(data: any): string[] {
  const errors: string[] = []

  if (!data.version) errors.push('缺少版本号')
  if (!data.name) errors.push('缺少项目名称')
  if (!data.videoPath) errors.push('缺少视频路径')
  if (!data.editPlan) errors.push('缺少编辑计划')

  return errors
}

/**
 * 生成项目文件名
 */
export function generateProjectFileName(projectName: string): string {
  const safeName = projectName.replace(/[^a-zA-Z0-9一-龥_-]/g, '_')
  return `${safeName}.autoprocess`
}
