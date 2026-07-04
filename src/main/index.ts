import { join } from 'node:path'
import { BrowserWindow, Menu, app, shell } from 'electron'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { registerIpcHandlers } from './ipc/register'
import { startCrashReporting } from './services/crash-reporting'
import { shouldOpenExternalUrl } from './services/security'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f141d',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f141d',
      symbolColor: '#d7e2f0',
      height: 42
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      // 允许渲染进程通过 file:// 协议加载本地视频文件
      webSecurity: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (shouldOpenExternalUrl(details.url)) {
      shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  createApplicationMenu(mainWindow)

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function createApplicationMenu(mainWindow: BrowserWindow): void {
  const send = (action: string): void => {
    mainWindow.webContents.send(IPC_CHANNELS.MENU_ACTION, action)
  }

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '文件',
      submenu: [
        { label: '新建项目', accelerator: 'CmdOrCtrl+N', click: () => send('project:new') },
        { label: '打开项目', accelerator: 'CmdOrCtrl+O', click: () => send('project:open') },
        { label: '保存项目', accelerator: 'CmdOrCtrl+S', click: () => send('project:save') },
        { label: '另存为', click: () => send('project:save-as') },
        { type: 'separator' },
        { label: '导入素材', accelerator: 'CmdOrCtrl+I', click: () => send('media:import') },
        { label: '导出视频', accelerator: 'CmdOrCtrl+E', click: () => send('video:export') },
        { type: 'separator' },
        { label: '退出', role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => send('edit:undo') },
        { label: '重做', accelerator: 'CmdOrCtrl+Y', click: () => send('edit:redo') },
        { type: 'separator' },
        { label: '剪切', accelerator: 'CmdOrCtrl+X', click: () => send('not-open') },
        { label: '复制', accelerator: 'CmdOrCtrl+C', click: () => send('not-open') },
        { label: '粘贴', accelerator: 'CmdOrCtrl+V', click: () => send('not-open') },
        { label: '删除', accelerator: 'Delete', click: () => send('edit:delete') },
        { label: '全选', accelerator: 'CmdOrCtrl+A', click: () => send('not-open') }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '放大预览', click: () => send('not-open') },
        { label: '缩小预览', click: () => send('not-open') },
        { label: '适应窗口', click: () => send('not-open') },
        { type: 'separator' },
        { label: '显示素材区', click: () => send('not-open') },
        { label: '显示时间轴', click: () => send('not-open') },
        { label: '显示 AI 建议区', click: () => send('not-open') }
      ]
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', role: 'minimize' },
        { label: '最大化', click: () => mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize() },
        { label: '关闭窗口', role: 'close' },
        { type: 'separator' },
        { label: '重置布局', click: () => send('not-open') }
      ]
    },
    {
      label: '帮助',
      submenu: [
        { label: '使用说明', click: () => send('not-open') },
        { label: '快捷键', click: () => send('help:shortcuts') },
        { label: '关于自动剪辑工具', click: () => send('help:about') }
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.local.auto-video-editor')
  startCrashReporting({
    enabled: Boolean(process.env.CRASH_REPORT_URL),
    submitURL: process.env.CRASH_REPORT_URL,
    appVersion: app.getVersion()
  })
  registerIpcHandlers()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
