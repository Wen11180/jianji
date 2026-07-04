import { describe, expect, it } from 'vitest'
import { buildSubtitleForceStyle, toAssPrimaryColour } from '@main/services/subtitle-style'

describe('subtitle style helpers', () => {
  it('converts CSS colors to ASS BGR color order', () => {
    expect(toAssPrimaryColour('#ffffff')).toBe('&HFFFFFF')
    expect(toAssPrimaryColour('#112233')).toBe('&H332211')
  })

  it('builds FFmpeg force_style values from subtitle style', () => {
    expect(buildSubtitleForceStyle({
      fontFamily: 'Microsoft YaHei',
      fontSize: 28,
      color: '#112233',
      position: 'top'
    })).toBe('FontName=Microsoft YaHei,FontSize=28,PrimaryColour=&H332211,Alignment=8')
  })
})
