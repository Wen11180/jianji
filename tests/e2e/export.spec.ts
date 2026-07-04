import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test, expect, _electron as electron } from '@playwright/test'
import { formatMissingFixtureMessage } from '../../src/shared/fixture-catalog'

interface VideoEditorApiForTest {
  exportVideo(params: {
    inputPath: string
    outputPath: string
    keepSegments: Array<{ startMs: number; endMs: number }>
    taskId?: string
  }): Promise<{ outputPath: string }>
  probeMedia(path: string): Promise<{ durationMs?: number }>
}

test('exports a fixture clip through Electron IPC', async () => {
  const fixtureRelativePath = 'fixtures/sample-10s.mp4'
  const fixturePath = join(process.cwd(), fixtureRelativePath)
  expect(existsSync(fixturePath), formatMissingFixtureMessage(fixtureRelativePath)).toBe(true)

  const outputDir = join(process.cwd(), 'test-results', 'e2e-export')
  const outputPath = join(outputDir, 'sample-2s-export.mp4')
  await mkdir(outputDir, { recursive: true })

  const app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
    }
  })

  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => typeof (globalThis as unknown as { videoEditor?: unknown }).videoEditor === 'object')
    const exported = await page.evaluate(async ({ inputPath, outputPath }) => {
      const api = (globalThis as unknown as { videoEditor: VideoEditorApiForTest }).videoEditor
      await api.exportVideo({
        inputPath,
        outputPath,
        keepSegments: [{ startMs: 0, endMs: 2_000 }],
        taskId: 'e2e-export-regression'
      })
      return api.probeMedia(outputPath)
    }, { inputPath: fixturePath, outputPath })

    expect(exported.durationMs ?? 0).toBeGreaterThanOrEqual(1_800)
    expect(exported.durationMs ?? 0).toBeLessThanOrEqual(2_500)
  } finally {
    await app.close()
  }
})
