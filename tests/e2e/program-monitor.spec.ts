import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test, expect, _electron as electron, type Page } from '@playwright/test'
import { formatMissingFixtureMessage } from '../../src/shared/fixture-catalog'
import { createEmptyProject } from '../../src/shared/project/create-project'
import { serializeProject } from '../../src/shared/project/project-file'

test('drives the real program monitor from timeline transport controls', async () => {
  const fixtureRelativePath = 'fixtures/sample-10s.mp4'
  const fixturePath = join(process.cwd(), fixtureRelativePath)
  expect(existsSync(fixturePath), formatMissingFixtureMessage(fixtureRelativePath)).toBe(true)

  const outputDir = join(process.cwd(), 'test-results', 'program-monitor')
  await mkdir(outputDir, { recursive: true })
  const projectPath = join(outputDir, 'program-monitor.veproj')
  await writeFile(projectPath, serializeProject(createProgramMonitorProject(fixturePath)), 'utf8')

  const app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
    }
  })

  try {
    const page = await app.firstWindow()
    await app.evaluate(({ dialog }, targetProjectPath) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [targetProjectPath]
      })
    }, projectPath)

    await page.getByRole('button', { name: '打开', exact: true }).click()
    await page.getByTestId('program-monitor-video').waitFor()
    await waitForVideoMetadata(page)
    await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(0.9)

    const beforeStep = await videoCurrentTime(page)
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(beforeStep)

    await clickSeekLaneAt(page, 0.625)
    await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(5.4)
    await expect.poll(() => videoCurrentTime(page)).toBeLessThan(5.7)

    const beforeForward = await videoCurrentTime(page)
    await page.keyboard.press('l')
    await expect.poll(() => videoCurrentTime(page)).toBeGreaterThan(beforeForward + 0.05)

    const beforeReverse = await videoCurrentTime(page)
    await page.keyboard.press('j')
    await expect.poll(() => videoCurrentTime(page)).toBeLessThan(beforeReverse - 0.05)

    await expectTimelineLanesAligned(page)
    for (let index = 0; index < 4; index += 1) {
      await page.getByRole('button', { name: '放大时间线' }).click()
    }
    await expectTimelineLanesAligned(page)
    for (let index = 0; index < 8; index += 1) {
      await page.getByRole('button', { name: '放大时间线' }).click()
    }
    await page.getByTestId('timeline-scroll-container').evaluate((element) => {
      const scrollContainer = element as unknown as {
        scrollLeft: number
        scrollWidth: number
        clientWidth: number
      }
      scrollContainer.scrollLeft = (scrollContainer.scrollWidth - scrollContainer.clientWidth) / 2
    })
    await expectTimelineLanesAligned(page)
  } finally {
    await app.close()
  }
})

function createProgramMonitorProject(fixturePath: string) {
  const project = createEmptyProject('Program Monitor E2E')
  project.media = [
    {
      id: 'camera-a',
      path: fixturePath,
      kind: 'video',
      durationMs: 10_000,
      width: 320,
      height: 180,
      fps: 30
    },
    {
      id: 'camera-b',
      path: fixturePath,
      kind: 'video',
      durationMs: 10_000,
      width: 320,
      height: 180,
      fps: 30
    }
  ]
  project.tracks = [{
    id: 'video-track',
    kind: 'video',
    name: '视频轨',
    clips: [
      {
        id: 'clip-a',
        mediaId: 'camera-a',
        trackId: 'video-track',
        sourceStartMs: 1000,
        sourceEndMs: 3000,
        timelineStartMs: 0,
        timelineEndMs: 2000
      },
      {
        id: 'clip-b',
        mediaId: 'camera-b',
        trackId: 'video-track',
        sourceStartMs: 5000,
        sourceEndMs: 7000,
        timelineStartMs: 2000,
        timelineEndMs: 4000
      }
    ]
  }]
  project.settings.frameRate = 30
  return project
}

async function waitForVideoMetadata(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const video = (globalThis as unknown as {
      document: {
        querySelector: (selector: string) => { readyState?: number } | null
      }
    }).document.querySelector('[data-testid="program-monitor-video"]')
    return Boolean(video && (video.readyState ?? 0) >= 1)
  })
}

async function videoCurrentTime(page: Page): Promise<number> {
  return page.getByTestId('program-monitor-video').evaluate((element) => (
    element as unknown as { currentTime: number }
  ).currentTime)
}

async function clickSeekLaneAt(page: Page, ratio: number): Promise<void> {
  const lane = page.getByTestId('timeline-lane-markers')
  const laneBox = await lane.boundingBox()
  if (!laneBox) {
    throw new Error('Timeline lane has no bounding box')
  }

  await page.mouse.click(laneBox.x + laneBox.width * ratio, laneBox.y + laneBox.height / 2)
}

async function expectTimelineLanesAligned(page: Page): Promise<void> {
  const playheadBox = await page.getByTestId('timeline-playhead-lane').boundingBox()
  const videoLaneBox = await page.getByTestId('timeline-lane-video-track').boundingBox()
  if (!playheadBox || !videoLaneBox) {
    throw new Error('Timeline lanes are not measurable')
  }

  expect(Math.abs(playheadBox.x - videoLaneBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs((playheadBox.x + playheadBox.width) - (videoLaneBox.x + videoLaneBox.width))).toBeLessThanOrEqual(1)
}
