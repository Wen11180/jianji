import type { SubtitleStyle } from '@shared/types'

export function buildSubtitleForceStyle(style?: SubtitleStyle): string {
  const fontName = style?.fontFamily ?? 'Microsoft YaHei'
  const fontSize = style?.fontSize ?? 32
  const color = toAssPrimaryColour(style?.color ?? '#ffffff')
  const alignment = style?.position === 'top' ? 8 : style?.position === 'center' ? 5 : 2

  return `FontName=${fontName},FontSize=${fontSize},PrimaryColour=${color},Alignment=${alignment}`
}

export function toAssPrimaryColour(cssColor: string): string {
  const normalized = cssColor.trim().replace('#', '')
  if (!/^[\da-fA-F]{6}$/.test(normalized)) {
    return '&HFFFFFF'
  }

  const red = normalized.slice(0, 2)
  const green = normalized.slice(2, 4)
  const blue = normalized.slice(4, 6)

  return `&H${blue}${green}${red}`.toUpperCase()
}
