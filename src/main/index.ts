import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import { join } from 'node:path'
import { closeStorage, createBackup, initStorage, listBackups } from './storage'
import { registerIpc, setTrustedOrigin } from './ipc'

// Portable-сборка хранит данные рядом с exe, установленная — в %APPDATA%.
if (process.env.PORTABLE_EXECUTABLE_DIR) app.setPath('userData', join(process.env.PORTABLE_EXECUTABLE_DIR, 'MyTerminalData'))

if (!app.requestSingleInstanceLock()) app.quit()

const DEV_URL = process.env.ELECTRON_RENDERER_URL
let win: BrowserWindow | null = null
let flushed = false

function createWindow(): void {
  win = new BrowserWindow({
    width: 1600, height: 950, minWidth: 1000, minHeight: 640,
    backgroundColor: '#0d0f12', title: 'MY TERMINAL', show: false, autoHideMenuBar: true,
    icon: join(__dirname, '../../build/icon.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webSecurity: true, allowRunningInsecureContent: false, spellcheck: false
    }
  })
  win.once('ready-to-show', () => win?.show())

  // Навигация и новые окна запрещены; внешние https-ссылки — только в системном браузере.
  win.webContents.on('will-navigate', (e, url) => {
    if (!(DEV_URL && url.startsWith(DEV_URL)) && !url.startsWith('file://')) e.preventDefault()
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // Корректное закрытие: даём рендереру сохранить рабочее пространство.
  win.on('close', (e) => {
    if (flushed || !win) return
    e.preventDefault()
    win.webContents.send('app:flush')
    setTimeout(() => { flushed = true; win?.close() }, 2500)
  })
  ipcMain.once('app:flushDone', () => { flushed = true; win?.close() })

  if (DEV_URL) { void win.loadURL(DEV_URL); setTrustedOrigin(DEV_URL) }
  else { void win.loadFile(join(__dirname, '../renderer/index.html')); setTrustedOrigin('file://') }
}

app.whenReady().then(async () => {
  initStorage()
  registerIpc()
  ipcMain.handle('app:version', () => app.getVersion())

  if (app.isPackaged) {
    session.defaultSession.webRequest.onHeadersReceived((d, cb) => cb({
      responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'"] }
    }))
  }
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))

  // Автоматические резервные копии: при старте (если последней >1 ч) и каждые 30 минут.
  const last = listBackups()[0]
  if (!last || Date.now() - last.mtime > 3600_000) await createBackup('auto').catch(() => null)
  setInterval(() => void createBackup('auto').catch(() => null), 30 * 60_000)

  createWindow()
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
})

app.on('window-all-closed', () => { closeStorage(); app.quit() })
