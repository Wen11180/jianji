import { test, expect, _electron as electron } from '@playwright/test'

test('opens the editor workspace', async () => {
  const app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
    }
  })

  try {
    const page = await app.firstWindow()
    const chromeState = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      const bounds = window.getBounds()
      const contentBounds = window.getContentBounds()
      return {
        autoHideMenuBar: window.autoHideMenuBar,
        menuBarVisible: window.isMenuBarVisible(),
        contentTopInset: contentBounds.y - bounds.y
      }
    })

    expect(chromeState.autoHideMenuBar).toBe(true)
    expect(chromeState.menuBarVisible).toBe(false)
    expect(chromeState.contentTopInset).toBeLessThanOrEqual(2)
    await expect(page.getByRole('group', { name: '窗口标题' })).toContainText('自动剪辑工具')
    await expect(page.getByRole('main', { name: '审片指挥台工作区' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '视频预览' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '时间轴' })).toBeVisible()
    await expect(page.getByRole('tab', { name: /^AI/ })).toHaveAttribute('aria-selected', 'true')

    await page.getByRole('tab', { name: /^字幕/ }).click()
    await expect(page.getByRole('tabpanel', { name: '字幕' })).toBeVisible()

    await page.getByRole('button', { name: '素材' }).click()
    await expect(page.getByRole('complementary', { name: '工作区抽屉' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '素材' })).toBeVisible()

    await page.getByRole('button', { name: '展开成品片段' }).click()
    await expect(page.getByRole('button', { name: '收起成品片段' })).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('heading', { name: '成品片段' })).toBeVisible()

    const timelineBox = await page.getByTestId('review-command-timeline').boundingBox()
    const inspectorTablistBox = await page.getByRole('tablist', { name: '检查器' }).boundingBox()
    expect(timelineBox).not.toBeNull()
    expect(inspectorTablistBox).not.toBeNull()
    expect(timelineBox!.y).toBeGreaterThan(inspectorTablistBox!.y)
    expect(timelineBox!.height).toBeGreaterThan(120)

    await expect(page.getByRole('button', { name: '导入', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByText('请先导入素材或创建项目')).toBeVisible()
  } finally {
    await app.close()
  }
})
