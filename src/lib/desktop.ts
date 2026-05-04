import {
  DeleteObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification'
import type {
  AvailableProviders,
  S3GenericConfig,
  S3SupabaseConfig,
} from '@/interfaces/types'

type UploadState = 'idle' | 'uploading' | 'success' | 'error'

export interface FileUpload {
  path: string
  name: string
  state: UploadState
  progress: number
  url?: string
  error?: string
}

export interface DesktopApi {
  uploadFile: (filePath: string, service: AvailableProviders) => Promise<string>
  hideWindow: () => Promise<void>
  showFileDialog: () => Promise<string[]>
  onFileSelected: (callback: (filePath: string) => void) => () => void
  onFilesDropped: (callback: (files: string[]) => void) => () => void
  onFilesSelected: (callback: (files: string[]) => void) => () => void
  saveGoogleCredentials: (clientId: string, clientSecret: string) => Promise<void>
  getGoogleCredentials: () => Promise<{ clientId: string; clientSecret: string } | null>
  connectGoogleDrive: () => Promise<boolean>
  getGoogleAuthStatus: () => Promise<{ connected: boolean }>
  saveS3GenericConfig: (cfg: S3GenericConfig) => Promise<boolean>
  getS3GenericConfig: () => Promise<S3GenericConfig | null>
  saveS3SupabaseConfig: (cfg: S3SupabaseConfig) => Promise<boolean>
  getS3SupabaseConfig: () => Promise<S3SupabaseConfig | null>
  testS3GenericConnection: () => Promise<{ ok: boolean; error?: string }>
  testS3SupabaseConnection: () => Promise<{ ok: boolean; error?: string }>
  setSelectedProvider: (provider: AvailableProviders) => Promise<boolean>
  getSelectedProvider: () => Promise<AvailableProviders>
  setAutoStart: (enabled: boolean) => Promise<boolean>
  getAutoStart: () => Promise<boolean>
  checkForUpdates: () => Promise<null>
  installUpdate: () => void
  getVersion: () => Promise<string>
  onUpdateAvailable: (callback: (info: unknown) => void) => () => void
  onDownloadProgress: (callback: (progress: unknown) => void) => () => void
  onUpdateDownloaded: (callback: (info: unknown) => void) => () => void
  onUpdateError: (callback: (error: string) => void) => () => void
  setAutoCopy: (enabled: boolean) => Promise<boolean>
  getAutoCopy: () => Promise<boolean>
  showNotification: (title: string, body: string, url?: string) => Promise<boolean>
  saveUploadHistory: (files: FileUpload[]) => Promise<void>
  getUploadHistory: () => Promise<FileUpload[]>
}

const fileSelectedCallbacks = new Set<(filePath: string) => void>()
const filesDroppedCallbacks = new Set<(files: string[]) => void>()
const filesSelectedCallbacks = new Set<(files: string[]) => void>()
let dragDropInitialized = false

const noopUnsubscribe = () => undefined

const emitFileSelected = (files: string[]) => {
  if (files.length === 1) {
    for (const callback of fileSelectedCallbacks) {
      callback(files[0])
    }
  }

  for (const callback of filesSelectedCallbacks) {
    callback(files)
  }
}

const emitFilesDropped = (files: string[]) => {
  for (const callback of filesDroppedCallbacks) {
    callback(files)
  }
}

const readFileBytes = async (filePath: string) => {
  const bytes = await invoke<number[]>('read_file_bytes', { filePath })
  return Uint8Array.from(bytes)
}

const buildGenericS3Client = (cfg: S3GenericConfig) =>
  new S3Client({
    region: cfg.region || 'us-east-1',
    endpoint: cfg.endpoint,
    forcePathStyle: cfg.forcePathStyle ?? true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  })

const buildSupabaseS3Client = (cfg: S3SupabaseConfig) =>
  new S3Client({
    region: cfg.region || 'us-east-1',
    endpoint: `https://${cfg.projectId}.supabase.co/storage/v1/s3`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  })

const uploadToS3Generic = async (filePath: string, cfg: S3GenericConfig) => {
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.endpoint) {
    throw new Error('Configuração S3 genérica incompleta')
  }

  const client = buildGenericS3Client(cfg)
  const bytes = await readFileBytes(filePath)
  const fileName = filePath.split('/').pop() || 'file'
  const key = `${Date.now()}-${fileName}`

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: bytes,
      ACL: 'public-read',
    }),
  )

  if (cfg.publicUrlBase) {
    return `${cfg.publicUrlBase.replace(/\/$/, '')}/${key}`
  }

  return `${cfg.endpoint.replace(/\/$/, '')}/${cfg.bucket}/${key}`
}

const uploadToS3Supabase = async (filePath: string, cfg: S3SupabaseConfig) => {
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.projectId) {
    throw new Error('Configuração Supabase S3 incompleta')
  }

  const client = buildSupabaseS3Client(cfg)
  const bytes = await readFileBytes(filePath)
  const fileName = filePath.split('/').pop() || 'file'
  const key = `${Date.now()}-${fileName}`

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: bytes,
      ACL: 'public-read',
    }),
  )

  if (cfg.publicUrlBase) {
    return `${cfg.publicUrlBase.replace(/\/$/, '')}/${key}`
  }

  return `https://${cfg.projectId}.supabase.co/storage/v1/object/public/${cfg.bucket}/${key}`
}

const testGenericS3Connection = async (cfg: S3GenericConfig) => {
  const client = buildGenericS3Client(cfg)

  try {
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucket }))
    return { ok: true }
  } catch {
    const key = `fastdrop-connection-test-${Date.now()}.txt`
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: 'ok',
        ACL: 'private',
      }),
    )
    await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }))
    return { ok: true }
  }
}

const testSupabaseS3Connection = async (cfg: S3SupabaseConfig) => {
  const client = buildSupabaseS3Client(cfg)

  try {
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucket }))
    return { ok: true }
  } catch {
    const key = `fastdrop-connection-test-${Date.now()}.txt`
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: 'ok',
        ACL: 'private',
      }),
    )
    await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }))
    return { ok: true }
  }
}

const ensureDragDropListener = async () => {
  if (dragDropInitialized) {
    return
  }

  dragDropInitialized = true

  const webview = getCurrentWebview()
  await webview.onDragDropEvent((event) => {
    if (event.payload.type === 'drop') {
      emitFilesDropped(event.payload.paths)
    }
  })
}

const desktopApi: DesktopApi = {
  uploadFile: async (filePath, service) => {
    if (service === 'googledrive' || service === '0x0') {
      return invoke<string>('upload_file', { filePath, service })
    }

    if (service === 's3_generic') {
      const cfg = await desktopApi.getS3GenericConfig()
      if (!cfg) {
        throw new Error('Configuração S3 genérica não encontrada')
      }
      return uploadToS3Generic(filePath, cfg)
    }

    const cfg = await desktopApi.getS3SupabaseConfig()
    if (!cfg) {
      throw new Error('Configuração Supabase S3 não encontrada')
    }
    return uploadToS3Supabase(filePath, cfg)
  },

  hideWindow: async () => {
    await getCurrentWindow().hide()
  },

  showFileDialog: async () => {
    const files = await invoke<string[]>('show_file_dialog')
    emitFileSelected(files)
    return files
  },

  onFileSelected: (callback) => {
    fileSelectedCallbacks.add(callback)
    return () => fileSelectedCallbacks.delete(callback)
  },

  onFilesDropped: (callback) => {
    filesDroppedCallbacks.add(callback)
    void ensureDragDropListener()
    return () => filesDroppedCallbacks.delete(callback)
  },

  onFilesSelected: (callback) => {
    filesSelectedCallbacks.add(callback)
    return () => filesSelectedCallbacks.delete(callback)
  },

  saveGoogleCredentials: (clientId, clientSecret) =>
    invoke('save_google_credentials', { clientId, clientSecret }),

  getGoogleCredentials: () =>
    invoke<{ clientId: string; clientSecret: string } | null>('get_google_credentials'),

  connectGoogleDrive: () =>
    invoke<boolean>('connect_google_drive'),

  getGoogleAuthStatus: () =>
    invoke<{ connected: boolean }>('get_google_auth_status'),

  saveS3GenericConfig: (cfg) =>
    invoke<boolean>('save_s3_generic_config', { cfg }),

  getS3GenericConfig: () =>
    invoke<S3GenericConfig | null>('get_s3_generic_config'),

  saveS3SupabaseConfig: (cfg) =>
    invoke<boolean>('save_s3_supabase_config', { cfg }),

  getS3SupabaseConfig: () =>
    invoke<S3SupabaseConfig | null>('get_s3_supabase_config'),

  testS3GenericConnection: async () => {
    try {
      const cfg = await desktopApi.getS3GenericConfig()
      if (!cfg) {
        throw new Error('Configuração S3 genérica não encontrada')
      }
      return await testGenericS3Connection(cfg)
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Erro ao testar S3 genérico',
      }
    }
  },

  testS3SupabaseConnection: async () => {
    try {
      const cfg = await desktopApi.getS3SupabaseConfig()
      if (!cfg) {
        throw new Error('Configuração Supabase S3 não encontrada')
      }
      return await testSupabaseS3Connection(cfg)
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Erro ao testar Supabase S3',
      }
    }
  },

  setSelectedProvider: (provider) =>
    invoke<boolean>('set_selected_provider', { provider }),

  getSelectedProvider: () =>
    invoke<AvailableProviders>('get_selected_provider'),

  setAutoStart: async (enabledState) => {
    if (enabledState) {
      await enable()
    } else {
      await disable()
    }
    return true
  },

  getAutoStart: () =>
    isEnabled(),

  checkForUpdates: async () => null,

  installUpdate: () => undefined,

  getVersion: () => getVersion(),

  onUpdateAvailable: () => noopUnsubscribe,

  onDownloadProgress: () => noopUnsubscribe,

  onUpdateDownloaded: () => noopUnsubscribe,

  onUpdateError: () => noopUnsubscribe,

  setAutoCopy: (enabledState) =>
    invoke<boolean>('set_auto_copy', { enabled: enabledState }),

  getAutoCopy: () =>
    invoke<boolean>('get_auto_copy'),

  showNotification: async (title, body) => {
    let permissionGranted = await isPermissionGranted()

    if (!permissionGranted) {
      permissionGranted = (await requestPermission()) === 'granted'
    }

    if (!permissionGranted) {
      return false
    }

    sendNotification({ title, body })
    return true
  },

  saveUploadHistory: (files) =>
    invoke('save_upload_history', { files }),

  getUploadHistory: () =>
    invoke<FileUpload[]>('get_upload_history'),
}

if (typeof window !== 'undefined') {
  ;(window as typeof window & { electronAPI: DesktopApi }).electronAPI = desktopApi
}

export default desktopApi
