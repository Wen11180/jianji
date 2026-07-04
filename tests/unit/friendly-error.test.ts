import { describe, expect, it } from 'vitest'
import { toFriendlyError } from '@shared/friendly-error'

describe('friendly error messages', () => {
  it('does not expose JavaScript runtime errors', () => {
    expect(toFriendlyError(new TypeError("Cannot read properties of undefined (reading 'saveProject')"))).toBe('操作失败：项目未初始化')
  })

  it('keeps useful Chinese application errors', () => {
    expect(toFriendlyError(new Error('请先导入素材或创建项目'))).toBe('请先导入素材或创建项目')
  })
})
