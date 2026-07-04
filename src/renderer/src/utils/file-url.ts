/**
 * 将本地文件路径转换为 file:// URL
 * Electron 中 webSecurity: false 允许渲染进程直接访问 file:// 协议
 *
 * 输入示例: C:\Users\Administrator\Desktop\video.mp4
 * 输出示例: file:///C:/Users/Administrator/Desktop/video.mp4
 */
export function toFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const prefixed = normalized.startsWith('/') ? normalized : `/${normalized}`
  return encodeURI(`file://${prefixed}`)
}
