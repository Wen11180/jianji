import { describe, expect, it } from 'vitest'
import { shouldOpenExternalUrl } from '../../src/main/services/security'

describe('Electron security helpers', () => {
  it('allows only https external URLs', () => {
    expect(shouldOpenExternalUrl('https://example.com/help')).toBe(true)
    expect(shouldOpenExternalUrl('http://example.com/help')).toBe(false)
    expect(shouldOpenExternalUrl('file:///C:/Windows/win.ini')).toBe(false)
    expect(shouldOpenExternalUrl('javascript:alert(1)')).toBe(false)
    expect(shouldOpenExternalUrl('custom-protocol://open')).toBe(false)
    expect(shouldOpenExternalUrl('not a url')).toBe(false)
  })
})
