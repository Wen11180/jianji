import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('app icon release asset', () => {
  it('configures a real multi-size Windows icon for electron-builder', async () => {
    const workspaceDir = process.cwd()
    const builderConfig = await readFile(join(workspaceDir, 'electron-builder.yml'), 'utf8')
    const icon = await readFile(join(workspaceDir, 'build', 'icon.ico'))

    expect(builderConfig).toMatch(/^\s*icon:\s*build\/icon\.ico\s*$/mu)
    expect(icon.readUInt16LE(0)).toBe(0)
    expect(icon.readUInt16LE(2)).toBe(1)

    const count = icon.readUInt16LE(4)
    const sizes = Array.from({ length: count }, (_value, index) => {
      const entryOffset = 6 + index * 16
      const width = icon.readUInt8(entryOffset)
      return width === 0 ? 256 : width
    })

    expect(sizes).toEqual(expect.arrayContaining([16, 32, 48, 64, 128, 256]))
  })
})
