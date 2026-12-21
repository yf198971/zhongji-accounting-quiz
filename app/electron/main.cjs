const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs/promises')

let win

function createWindow() {
  win = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    title: '中级会计刷题助手',
    backgroundColor: '#f5f6fa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.setMenuBarVisibility(false)
  const dev = process.env.VITE_DEV === '1'
  if (dev) {
    win.loadURL('http://127.0.0.1:5173')
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

ipcMain.handle('app:version', () => app.getVersion())

ipcMain.handle('dialog:save-json', async (_e, suggestedName, content) => {
  try {
    const res = await dialog.showSaveDialog(win, {
      title: '选择备份文件保存位置',
      defaultPath: suggestedName,
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
    })
    if (res.canceled) return { ok: false, canceled: true }
    await fs.writeFile(res.filePath, content, 'utf-8')
    return { ok: true, path: res.filePath }
  } catch (err) { return { ok: false, error: String(err) } }
})

ipcMain.handle('dialog:open-json', async () => {
  try {
    const res = await dialog.showOpenDialog(win, {
      title: '选择备份文件',
      properties: ['openFile'],
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
    })
    if (res.canceled) return { ok: false, canceled: true }
    const content = await fs.readFile(res.filePaths[0], 'utf-8')
    return { ok: true, content, path: res.filePaths[0] }
  } catch (err) { return { ok: false, error: String(err) } }
})

ipcMain.handle('dialog:pick-paths', async (_e, mode) => {
  try {
    const props = mode === 'folder'
      ? ['openDirectory', 'multiSelections']
      : ['openFile', 'multiSelections']
    const res = await dialog.showOpenDialog(win, {
      title: mode === 'folder' ? '选择题库文件夹' : '选择题库文件',
      properties: props,
      filters: mode === 'folder' ? [] : [
        { name: '题库文件', extensions: ['pdf', 'txt', 'md', 'docx'] },
      ],
    })
    if (res.canceled) return { ok: false, canceled: true }
    const files = []
    for (const p of res.filePaths) {
      const stat = await fs.stat(p)
      if (stat.isDirectory()) {
        const entries = await fs.readdir(p, { withFileTypes: true })
        for (const en of entries) {
          if (en.isFile() && /\.(pdf|txt|md|docx)$/i.test(en.name)) files.push(path.join(p, en.name))
        }
      } else {
        files.push(p)
      }
    }
    return { ok: true, files: [...new Set(files)] }
  } catch (err) { return { ok: false, error: String(err) } }
})

ipcMain.handle('file:read-b64', async (_e, filePath) => {
  try {
    const buf = await fs.readFile(filePath)
    return { ok: true, name: path.basename(filePath), data: buf.toString('base64') }
  } catch (err) { return { ok: false, error: String(err) } }
})
