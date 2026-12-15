import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { AppConfig, AvailableProviders, GoogleCredentials, S3GenericConfig, S3SupabaseConfig } from './interfaces/types'
import type { Transfer } from './lib/transfers'

export interface SettingsData {
  fallback: AvailableProviders | null
  autoCopy: boolean
  autoStart: boolean
  version: string
  drive: boolean
  hasCredentials: boolean
  s3Generic?: S3GenericConfig
  s3Supabase?: S3SupabaseConfig
}

const api = {
  hide: () => ipcRenderer.invoke('hide'),
  quit: () => ipcRenderer.invoke('quit'),
  select: (): Promise<string[]> => ipcRenderer.invoke('select'),
  filePath: (file: File) => webUtils.getPathForFile(file),
  onDrop: (callback: (files: string[]) => void) => {
    const handler = (_: unknown, files: string[]) => callback(files)
    ipcRenderer.on('files-dropped', handler)
    return () => { ipcRenderer.off('files-dropped', handler) }
  },
  onUpdate: (callback: (text: string, ready: boolean) => void) => {
    const handler = (_: unknown, text: string, ready: boolean) => callback(text, ready)
    ipcRenderer.on('update', handler)
    return () => { ipcRenderer.off('update', handler) }
  },
  update: (install: boolean): Promise<string | undefined> => ipcRenderer.invoke('update', install),
  copy: (text: string) => ipcRenderer.invoke('copy', text),
  notify: (body: string) => ipcRenderer.invoke('notify', body),
  settings: (): Promise<SettingsData> => ipcRenderer.invoke('settings'),
  preferences: (patch: Pick<AppConfig, 'autoStart' | 'autoCopy' | 'fallback'>) => ipcRenderer.invoke('preferences', patch),
  drive: (credentials: GoogleCredentials | null) => ipcRenderer.invoke('drive', credentials),
  s3: (config: S3GenericConfig | S3SupabaseConfig, test: boolean) => ipcRenderer.invoke('s3', config, test),
  history: (): Promise<Transfer[]> => ipcRenderer.invoke('history'),
  saveHistory: (files: Transfer[]) => ipcRenderer.invoke('save-history', files),
  fileInfo: (path: string): Promise<{ size: number, modified: number }> => ipcRenderer.invoke('file-info', path),
  slice: (path: string, offset: number, length: number, modified: number): Promise<Uint8Array> => ipcRenderer.invoke('slice', path, offset, length, modified),
  upload: (path: string, provider: AvailableProviders): Promise<string> => ipcRenderer.invoke('upload', path, provider)
}

contextBridge.exposeInMainWorld('electronAPI', api)
declare global {
  interface Window { electronAPI: typeof api }
}
