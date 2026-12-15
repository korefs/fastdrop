import { DeleteObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, Notification, screen, Tray } from 'electron'
import { autoUpdater } from 'electron-updater'
import { createReadStream, openAsBlob } from 'node:fs'
import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { AppConfig, AvailableProviders, GoogleCredentials, S3GenericConfig, S3SupabaseConfig } from './interfaces/types'
import { connectDrive, uploadDrive } from './drive'

const isDev = !app.isPackaged && process.env.NODE_ENV === 'development'
const directory = join(homedir(), '.fastdrop')
const configPath = join(directory, 'config.json')
let tray: Tray
let panel: BrowserWindow
let config: AppConfig = {}
let saving = Promise.resolve()

// Serialize preference and history writes, including while a transfer finishes.
function save(patch: Partial<AppConfig>) {
  const operation = saving.then(async () => {
    const next = { ...config, ...patch }
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const temp = join(directory, randomUUID())
    await writeFile(temp, JSON.stringify(next, null, 2), { mode: 0o600 })
    await rename(temp, configPath)
    config = next
  })
  saving = operation.catch(() => {})
  return operation
}

function showWindow() {
  const bounds = tray.getBounds()
  const area = screen.getDisplayNearestPoint(bounds).workArea
  const { width, height } = panel.getBounds()
  const x = Math.round(bounds.x + (bounds.width - width) / 2)
  const y = bounds.y > area.y + area.height / 2 ? bounds.y - height - 4 : bounds.y + bounds.height + 4
  panel.setPosition(Math.max(area.x, Math.min(x, area.x + area.width - width)), Math.max(area.y, Math.min(y, area.y + area.height - height)))
  panel.show()
  panel.focus()
}

function createTray() {
  const icon = process.platform === 'darwin' ? nativeImage.createFromNamedImage('NSImageNameShareTemplate') : nativeImage.createEmpty()
  const bitmap = Buffer.alloc(16 * 16 * 4)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if ((x >= 2 && x < 5) || (y < 4 && x < 15) || (y >= 7 && y < 10 && x < 12)) bitmap.writeUInt32LE(0xff84e8c1, (y * 16 + x) * 4)
    }
  }
  const image = icon.isEmpty() ? nativeImage.createFromBitmap(bitmap, { width: 16, height: 16 }) : icon.resize({ width: 16, height: 16 })
  if (process.platform === 'darwin') image.setTemplateImage(true)
  tray = new Tray(image)
  tray.setToolTip('FastDrop · Arraste arquivos para compartilhar')
  tray.on('click', () => panel.isVisible() ? panel.hide() : showWindow())
  tray.on('drag-enter', showWindow)
  tray.on('drop-files', (_, files) => {
    showWindow()
    panel.webContents.send('files-dropped', files)
  })
}

app.whenReady().then(async () => {
  try { config = JSON.parse(await readFile(configPath, 'utf8')) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      dialog.showErrorBox('FastDrop', 'Não foi possível ler ~/.fastdrop/config.json. Confira o arquivo antes de abrir o app novamente.')
      return app.quit()
    }
  }
  app.dock?.hide()
  panel = new BrowserWindow({
    width: 408, height: 542, show: false, frame: false, resizable: false, transparent: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, preload: join(__dirname, 'preload.js') }
  })
  panel.webContents.on('will-navigate', event => event.preventDefault())
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (isDev) await panel.loadURL('http://localhost:5173')
  else await panel.loadFile(join(__dirname, '../renderer/index.html'))
  panel.on('blur', () => panel.hide())
  createTray()
  app.on('activate', showWindow)
  if (app.isPackaged) {
    autoUpdater.setFeedURL({ provider: 'github', owner: 'korefs', repo: 'fastdrop', releaseType: 'release' })
    autoUpdater.on('update-available', info => panel.webContents.send('update', `Nova versão: ${info.version}`))
    autoUpdater.on('update-not-available', () => panel.webContents.send('update', 'Você está na versão mais recente.'))
    autoUpdater.on('download-progress', info => panel.webContents.send('update', `Baixando atualização: ${Math.round(info.percent)}%`))
    autoUpdater.on('update-downloaded', () => panel.webContents.send('update', 'Pronta para instalar', true))
    autoUpdater.on('error', () => panel.webContents.send('update', 'Não foi possível verificar atualizações.'))
    void autoUpdater.checkForUpdatesAndNotify().catch(() => {})
  }
})

ipcMain.handle('hide', () => panel.hide())
ipcMain.handle('quit', () => app.quit())
ipcMain.handle('select', async () => {
  const result = await dialog.showOpenDialog(panel, { properties: ['openFile', 'multiSelections'] })
  showWindow()
  return result.filePaths
})
ipcMain.handle('copy', (_, text: string) => clipboard.writeText(text))
ipcMain.handle('notify', (_, body: string) => {
  if (!Notification.isSupported()) return
  const notice = new Notification({ title: 'FastDrop', body })
  notice.on('click', showWindow)
  notice.show()
})
ipcMain.handle('update', async (_, install: boolean) => {
  if (!app.isPackaged) return 'Atualizações disponíveis no app instalado.'
  if (install) autoUpdater.quitAndInstall()
  else await autoUpdater.checkForUpdates()
})

const googleCredentials = () => config.googleCredentials ?? {
  clientId: process.env.GOOGLE_CLIENT_ID || '', clientSecret: process.env.GOOGLE_CLIENT_SECRET || ''
}
const providers = ['googledrive', '0x0', 's3_generic', 's3_supabase']
ipcMain.handle('settings', () => ({
  fallback: config.fallback ?? null, autoCopy: !!config.autoCopy, autoStart: app.getLoginItemSettings().openAtLogin,
  version: app.getVersion(), drive: !!config.driveAccount, hasCredentials: !!(googleCredentials().clientId && googleCredentials().clientSecret),
  s3Generic: config.s3Generic, s3Supabase: config.s3Supabase
}))
ipcMain.handle('preferences', (_, patch: Pick<AppConfig, 'autoStart' | 'autoCopy' | 'fallback'>) => {
  if (typeof patch.autoStart === 'boolean') {
    app.setLoginItemSettings({ openAtLogin: patch.autoStart, name: 'FastDrop' })
    return save({ autoStart: patch.autoStart })
  }
  if (typeof patch.autoCopy === 'boolean') return save({ autoCopy: patch.autoCopy })
  if (patch.fallback === null || (patch.fallback && providers.includes(patch.fallback))) return save({ fallback: patch.fallback })
  throw new Error('Preferência inválida')
})
ipcMain.handle('history', () => config.uploadHistory ?? [])
ipcMain.handle('save-history', (_, uploadHistory) => save({ uploadHistory }))
ipcMain.handle('drive', async (_, credentials: GoogleCredentials | null) => {
  if (!credentials) return save({ driveAccount: null })
  const account = credentials.clientId ? credentials : googleCredentials()
  if (!account.clientId || !account.clientSecret) throw new Error('Credenciais incompletas.')
  try {
    const driveAccount = await connectDrive(account)
    await save({ driveAccount, googleCredentials: undefined })
  } catch { throw new Error('Confira o OAuth para computador e o cofre de senhas do sistema.') }
  finally { showWindow() }
})

function s3Connection(cfg: S3GenericConfig | S3SupabaseConfig) {
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) throw new Error('Configuração incompleta.')
  const supabase = 'projectId' in cfg
  const endpoint = supabase ? `https://${cfg.projectId}.supabase.co/storage/v1/s3` : cfg.endpoint.replace(/\/$/, '')
  if (new URL(endpoint).protocol !== 'https:' || (supabase && !/^[a-z0-9-]+$/.test(cfg.projectId))) throw new Error('Endereço inválido.')
  const client = new S3Client({ endpoint, region: cfg.region || 'us-east-1', forcePathStyle: supabase || cfg.forcePathStyle,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } })
  const base = cfg.publicUrlBase || (supabase ? `https://${cfg.projectId}.supabase.co/storage/v1/object/public/${cfg.bucket}` : `${endpoint}/${cfg.bucket}`)
  if (new URL(base).protocol !== 'https:') throw new Error('URL pública inválida.')
  return { client, base: base.replace(/\/$/, '') }
}

ipcMain.handle('s3', async (_, cfg: S3GenericConfig | S3SupabaseConfig, test: boolean) => {
  const { client } = s3Connection(cfg)
  if (!test) return save('projectId' in cfg ? { s3Supabase: cfg } : { s3Generic: cfg })
  const Bucket = cfg.bucket
  try { await client.send(new HeadBucketCommand({ Bucket })) } catch {
    const Key = `fastdrop-test-${randomUUID()}.txt`
    await client.send(new PutObjectCommand({ Bucket, Key, Body: 'ok' }))
    await client.send(new DeleteObjectCommand({ Bucket, Key }))
  }
})

ipcMain.handle('file-info', async (_, path: string) => {
  const info = await stat(path)
  if (!info.isFile() || !info.size) throw new Error('Selecione um arquivo não vazio.')
  return { size: info.size, modified: info.mtimeMs }
})
// Transfer one bounded slice at a time; the renderer never gets Node access.
ipcMain.handle('slice', async (_, path: string, offset: number, length: number, modified: number) => {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 1 || length > 4 * 1024 ** 2) throw new Error('Intervalo inválido')
  const handle = await open(path, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.mtimeMs !== modified || offset + length > info.size) throw new Error('Arquivo alterado.')
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(length), 0, length, offset)
    if (bytesRead !== length) throw new Error('Leitura incompleta.')
    return buffer
  } finally { await handle.close() }
})

ipcMain.handle('upload', async (_, path: string, provider: AvailableProviders) => {
  if (!providers.includes(provider)) throw new Error('Provedor inválido')
  try {
    if (provider === 'googledrive') return await uploadDrive(path, config.driveAccount)
    if (provider === '0x0') {
      const form = new FormData()
      form.append('file', await openAsBlob(path), basename(path))
      const response = await fetch('https://0x0.st', { method: 'POST', body: form, redirect: 'error', headers: { 'User-Agent': 'FastDrop (github.com/korefs/fastdrop)' } })
      const url = new URL((await response.text()).trim())
      if (!response.ok || url.origin !== 'https://0x0.st') throw new Error('Upload recusado')
      return url.href
    }
    const cfg = provider === 's3_generic' ? config.s3Generic : config.s3Supabase
    if (!cfg) throw new Error('Configure o serviço.')
    const { client, base } = s3Connection(cfg)
    const Key = `${randomUUID()}-${basename(path)}`
    await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key, Body: createReadStream(path),
      ACL: provider === 's3_generic' ? 'public-read' : undefined }))
    return `${base}/${encodeURIComponent(Key)}`
  } catch { throw new Error('Falha ao enviar. Confira sua conexão, o provedor e as permissões.') }
})
