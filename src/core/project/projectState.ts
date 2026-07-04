import type { EditPlan, EditPlanClip } from '../edit-plan/editPlanService'
import type { SubtitleSegment } from '../subtitle/srtParser'
import type { ClipSuggestion } from '../analysis/clipSuggestionService'

export interface ProjectState {
  // 媒体信息
  videoPath: string | null
  videoFileName: string | null
  videoDurationMs: number
  videoWidth: number
  videoHeight: number

  // 字幕
  subtitles: SubtitleSegment[]
  subtitleQuality: number
  isSubtitleLoading: boolean

  // 剪辑建议
  suggestions: ClipSuggestion[]
  isAnalyzing: boolean

  // 编辑计划
  editPlan: EditPlan | null

  // UI 状态
  statusMessage: string
  statusType: 'info' | 'success' | 'warning' | 'error'
  isLoading: boolean
}

/**
 * 创建初始项目状态
 */
export function createInitialState(): ProjectState {
  return {
    videoPath: null,
    videoFileName: null,
    videoDurationMs: 0,
    videoWidth: 0,
    videoHeight: 0,
    subtitles: [],
    subtitleQuality: 0,
    isSubtitleLoading: false,
    suggestions: [],
    isAnalyzing: false,
    editPlan: null,
    statusMessage: '请导入视频文件开始编辑',
    statusType: 'info',
    isLoading: false
  }
}

/**
 * 更新媒体信息
 */
export function updateMediaInfo(
  state: ProjectState,
  path: string,
  fileName: string,
  durationMs: number,
  width: number,
  height: number
): ProjectState {
  return {
    ...state,
    videoPath: path,
    videoFileName: fileName,
    videoDurationMs: durationMs,
    videoWidth: width,
    videoHeight: height,
    statusMessage: `已导入: ${fileName}`,
    statusType: 'success'
  }
}

/**
 * 更新字幕状态
 */
export function updateSubtitles(
  state: ProjectState,
  subtitles: SubtitleSegment[],
  quality: number
): ProjectState {
  return {
    ...state,
    subtitles,
    subtitleQuality: quality,
    isSubtitleLoading: false,
    statusMessage: `已识别 ${subtitles.length} 条字幕`,
    statusType: 'success'
  }
}

/**
 * 更新建议状态
 */
export function updateSuggestions(
  state: ProjectState,
  suggestions: ClipSuggestion[]
): ProjectState {
  return {
    ...state,
    suggestions,
    isAnalyzing: false,
    statusMessage: `已生成 ${suggestions.length} 条剪辑建议`,
    statusType: 'success'
  }
}
