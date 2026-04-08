import { app, BrowserWindow, shell, nativeImage } from 'electron'
import { join } from 'path'
import log from 'electron-log'
import { registerIpcHandlers } from './ipc-handlers.js'
import { cancelMessage } from './claude-service.js'
import { getSkillManager } from './skills/index.js'
import { getSkillSettings } from './settings-store.js'

// Initialize logger
log.initialize()
log.transports.file.level = 'info'
log.transports.console.level = 'debug'
log.info('[App] Starting Maoqiu Claude...')

let mainWindow: BrowserWindow | null = null

function getIconPath(): string {
  // In packaged app, icon is next to the executable
  if (app.isPackaged) {
    return join(process.resourcesPath, 'AppIcon.icns')
  }
  return join(__dirname, '../../resources/AppIcon.icns')
}

function createWindow(): void {
  const iconPath = getIconPath()
  log.info('[App] Icon path:', iconPath)

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#1b1b1f',
    show: false,
    titleBarStyle: 'hiddenInset',
    icon: iconPath,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
    log.info('[App] Window ready')
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../../dist/renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  // Initialize Skills system
  const skillManager = getSkillManager()
  // Apply persisted skill settings (disabled skills)
  const skillSettings = getSkillSettings()
  skillManager.setSkillSettings(skillSettings)
  log.info('[App] Skills loaded:', skillManager.getAllSkills().map(s => s.name).join(', '))

  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  cancelMessage()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

process.on('uncaughtException', (err) => {
  log.error('[App] Uncaught exception:', err)
  app.exit(1)
})
