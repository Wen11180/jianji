import type { MediaAsset } from '@shared/types'

export interface ImportResult {
  canceled: boolean
  paths: string[]
}

export interface MediaImportService {
  openMedia(): Promise<ImportResult>
  getPlayableUrl(filePath: string): string
}

/**
 * 将本地文件路径转换为可播放的 file:// URL
 * Electron 中需要 webSecurity: false 才能播放
 */
export function getPlayableUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const prefixed = normalized.startsWith('/') ? normalized : `/${normalized}`
  return encodeURI(`file://${prefixed}`)
}

/**
 * 从文件路径提取文件名
 */
export function extractFileName(filePath: string): string {
  return filePath.split(/[\\/]/).at(-1) ?? filePath
}
