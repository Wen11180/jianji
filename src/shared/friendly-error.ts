export function toFriendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (/Cannot read properties of undefined/i.test(message) || /Cannot read property/i.test(message)) {
    return '操作失败：项目未初始化'
  }

  if (/window\.videoEditor|videoEditor/i.test(message)) {
    return '操作失败：应用通信未初始化'
  }

  if (/No video segments|Missing file path|Unable to determine/i.test(message)) {
    return '操作失败：请先导入素材或创建项目'
  }

  if (/[\u4e00-\u9fa5]/.test(message)) {
    return message
  }

  return '操作失败：请重试'
}
