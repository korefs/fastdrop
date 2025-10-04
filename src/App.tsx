import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { AlertCircle, Check, Cloud, Copy, FileUp, Plus, ServerCog, Settings, Upload, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AvailableProviders } from './interfaces/types'

declare global {
  interface Window {
    electronAPI: {
      uploadFile: (filePath: string, service: AvailableProviders) => Promise<string>
      hideWindow: () => void
      showFileDialog: () => void
      onFileSelected: (callback: (filePath: string) => void) => void
      onFilesDropped: (callback: (files: string[]) => void) => void
      onFilesSelected: (callback: (files: string[]) => void) => void
      saveGoogleCredentials: (clientId: string, clientSecret: string) => Promise<void>
      getGoogleCredentials: () => Promise<{clientId: string, clientSecret: string} | null>
      saveS3GenericConfig: (cfg: any) => Promise<boolean>
      getS3GenericConfig: () => Promise<any>
      saveS3SupabaseConfig: (cfg: any) => Promise<boolean>
      getS3SupabaseConfig: () => Promise<any>
      testS3GenericConnection: () => Promise<{ ok: boolean, error?: string }>
      testS3SupabaseConnection: () => Promise<{ ok: boolean, error?: string }>
      setSelectedProvider: (provider: AvailableProviders) => Promise<boolean>
      getSelectedProvider: () => Promise<AvailableProviders>
      setAutoStart: (enabled: boolean) => Promise<boolean>
      getAutoStart: () => Promise<boolean>
      checkForUpdates: () => Promise<any>
      installUpdate: () => void
      getVersion: () => Promise<string>
      onUpdateAvailable: (callback: (info: any) => void) => void
      onDownloadProgress: (callback: (progress: any) => void) => void
      onUpdateDownloaded: (callback: (info: any) => void) => void
      onUpdateError: (callback: (error: string) => void) => void
      setAutoCopy: (enabled: boolean) => Promise<boolean>
      getAutoCopy: () => Promise<boolean>
      showNotification: (title: string, body: string, url?: string) => Promise<boolean>
      saveUploadHistory: (files: FileUpload[]) => Promise<void>
      getUploadHistory: () => Promise<FileUpload[]>
    }
  }
}

type UploadState = 'idle' | 'uploading' | 'success' | 'error'

interface FileUpload {
  path: string
  name: string
  state: UploadState
  progress: number
  url?: string
  error?: string
}

function App() {
  const [isDragOver, setIsDragOver] = useState(false)
  const [files, setFiles] = useState<FileUpload[]>([])
  const [selectedService, setSelectedService] = useState<AvailableProviders>('0x0')
  const [showSettings, setShowSettings] = useState(false)
  const [googleCredentials, setGoogleCredentials] = useState<{clientId: string, clientSecret: string} | null>(null)
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')

  // S3 Genérico
  const [s3Endpoint, setS3Endpoint] = useState('')
  const [s3Region, setS3Region] = useState('us-east-1')
  const [s3AccessKeyId, setS3AccessKeyId] = useState('')
  const [s3SecretAccessKey, setS3SecretAccessKey] = useState('')
  const [s3Bucket, setS3Bucket] = useState('')
  const [s3PublicUrlBase, setS3PublicUrlBase] = useState('')
  const [s3ForcePathStyle, setS3ForcePathStyle] = useState(true)

  // Supabase
  const [sbProjectId, setSbProjectId] = useState('')
  const [sbRegion, setSbRegion] = useState('us-east-1')
  const [sbAccessKeyId, setSbAccessKeyId] = useState('')
  const [sbSecretAccessKey, setSbSecretAccessKey] = useState('')
  const [sbBucket, setSbBucket] = useState('')
  const [sbPublicUrlBase, setSbPublicUrlBase] = useState('')

  const [autoStart, setAutoStartState] = useState(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updateDownloaded, setUpdateDownloaded] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [currentVersion, setCurrentVersion] = useState('')
  const [newVersion, setNewVersion] = useState('')
  const [autoCopy, setAutoCopyState] = useState(false)
  const [updateError, setUpdateError] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [fileToDelete, setFileToDelete] = useState<number | null>(null)
  const [copiedFiles, setCopiedFiles] = useState<Set<number>>(new Set())

  const saveFilesToHistory = async (filesToSave: FileUpload[]) => {
    if (window.electronAPI) {
      await window.electronAPI.saveUploadHistory(filesToSave)
    }
  }

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.onFileSelected((filePath) => {
        addFile(filePath)
      })

      window.electronAPI.onFilesDropped((filePaths) => {
        filePaths.forEach(addFile)
      })
      
      window.electronAPI.onFilesSelected((filePaths) => {
        filePaths.forEach(addFile)
      })

      window.electronAPI.getSelectedProvider().then((p) => {
        if (p) setSelectedService(p)
      })

      // Load existing Google credentials
      window.electronAPI.getGoogleCredentials().then((credentials) => {
        if (credentials) {
          setGoogleCredentials(credentials)
          setClientId(credentials.clientId)
          setClientSecret(credentials.clientSecret)
        }
      })

      // Load S3 configs
      window.electronAPI.getS3GenericConfig().then((cfg) => {
        if (cfg) {
          setS3Endpoint(cfg.endpoint || '')
          setS3Region(cfg.region || 'us-east-1')
          setS3AccessKeyId(cfg.accessKeyId || '')
          setS3SecretAccessKey(cfg.secretAccessKey || '')
          setS3Bucket(cfg.bucket || '')
          setS3PublicUrlBase(cfg.publicUrlBase || '')
          setS3ForcePathStyle(Boolean(cfg.forcePathStyle ?? true))
        }
      })
      window.electronAPI.getS3SupabaseConfig().then((cfg) => {
        if (cfg) {
          setSbProjectId(cfg.projectId || '')
          setSbRegion(cfg.region || 'us-east-1')
          setSbAccessKeyId(cfg.accessKeyId || '')
          setSbSecretAccessKey(cfg.secretAccessKey || '')
          setSbBucket(cfg.bucket || '')
          setSbPublicUrlBase(cfg.publicUrlBase || '')
        }
      })

      // Load auto-start setting
      window.electronAPI.getAutoStart().then((enabled) => {
        setAutoStartState(enabled)
      })

      // Load current version
      window.electronAPI.getVersion().then((version) => {
        setCurrentVersion(version)
      })

      // Setup update listeners
      window.electronAPI.onUpdateAvailable((info) => {
        setUpdateAvailable(true)
        setNewVersion(info.version)
      })

      window.electronAPI.onDownloadProgress((progress) => {
        setDownloadProgress(Math.round(progress.percent))
      })

      window.electronAPI.onUpdateDownloaded(() => {
        setUpdateDownloaded(true)
      })

      window.electronAPI.onUpdateError((error) => {
        console.error('Update error:', error)
        setUpdateError(error)
        setUpdateAvailable(false)
        setUpdateDownloaded(false)
      })

      // Load auto-copy setting
      window.electronAPI.getAutoCopy().then((enabled) => {
        setAutoCopyState(enabled)
      })

      // Load upload history
      window.electronAPI.getUploadHistory().then((history) => {
        setFiles(history)
      })
    }
  }, [])

  useEffect(() => {
    // Persistir provider selecionado
    window.electronAPI?.setSelectedProvider(selectedService)
  }, [selectedService])

  const addFile = (filePath: string) => {
    const fileName = filePath.split('/').pop() || filePath
    const newFile: FileUpload = {
      path: filePath,
      name: fileName,
      state: 'idle',
      progress: 0,
    }

    setFiles(prev => {
      // Check if file already exists to prevent duplicates
      const existingFile = prev.find(f => f.path === filePath)
      if (existingFile) {
        return prev
      }
      const updatedFiles = [newFile, ...prev]
      saveFilesToHistory(updatedFiles)
      return updatedFiles
    })
  }

  const uploadFile = async (fileIndex: number) => {
    const file = files[fileIndex]
    if (!file || !window.electronAPI) return

    setFiles(prev => prev.map((f, i) => 
      i === fileIndex ? { ...f, state: 'uploading', progress: 0 } : f
    ))

    const progressInterval = setInterval(() => {
      setFiles(prev => prev.map((f, i) => {
        if (i === fileIndex && f.state === 'uploading' && f.progress < 90) {
          return { ...f, progress: f.progress + 10 }
        }
        return f
      }))
    }, 200)

    try {
      const url = await window.electronAPI.uploadFile(file.path, selectedService)
      clearInterval(progressInterval)
      
      const successFiles = files.map((f, i) => 
        i === fileIndex ? { 
          ...f, 
          state: 'success' as UploadState, 
          progress: 100, 
          url: url.trim() 
        } : f
      )
      setFiles(successFiles)
      saveFilesToHistory(successFiles)

      // Auto-copy URL if enabled
      if (autoCopy && url) {
        copyToClipboard(url.trim(), fileIndex)
      }

      // Show notification for successful upload
      if (window.electronAPI && url) {
        const fileName = file.name
        const notificationBody = autoCopy 
          ? `${fileName} uploaded successfully! Link copied to clipboard.`
          : `${fileName} uploaded successfully! Click to view in app.`
        
        window.electronAPI.showNotification(
          'FastDrop - Upload Complete',
          notificationBody,
          url.trim()
        )
      }
    } catch (error) {
      clearInterval(progressInterval)
      const errorFiles = files.map((f, i) => 
        i === fileIndex ? { 
          ...f, 
          state: 'error' as UploadState, 
          progress: 0, 
          error: error instanceof Error ? error.message : 'Upload failed' 
        } : f
      )
      setFiles(errorFiles)
      saveFilesToHistory(errorFiles)
    }
  }

  const removeFile = (index: number) => {
    const newFiles = files.filter((_, i) => i !== index)
    setFiles(newFiles)
    saveFilesToHistory(newFiles)
    setShowDeleteConfirm(false)
    setFileToDelete(null)
  }

  const confirmDeleteFile = (index: number) => {
    setFileToDelete(index)
    setShowDeleteConfirm(true)
  }

  const copyToClipboard = (url: string, fileIndex: number) => {
    navigator.clipboard.writeText(url)
    setCopiedFiles(prev => new Set([...prev, fileIndex]))
    setTimeout(() => {
      setCopiedFiles(prev => {
        const newSet = new Set(prev)
        newSet.delete(fileIndex)
        return newSet
      })
    }, 2000)
  }

  const closeApp = () => {
    if (window.electronAPI) {
      window.electronAPI.hideWindow()
    }
  }

  const saveCredentials = async () => {
    if (window.electronAPI && clientId.trim() && clientSecret.trim()) {
      try {
        await window.electronAPI.saveGoogleCredentials(clientId.trim(), clientSecret.trim())
        setGoogleCredentials({ clientId: clientId.trim(), clientSecret: clientSecret.trim() })
        setShowSettings(false)
      } catch (error) {
        console.error('Failed to save credentials:', error)
      }
    }
  }

  const toggleAutoStart = async () => {
    if (window.electronAPI) {
      try {
        const newAutoStart = !autoStart
        const success = await window.electronAPI.setAutoStart(newAutoStart)
        if (success) {
          setAutoStartState(newAutoStart)
        } else {
          console.error('Failed to set auto-start')
        }
      } catch (error) {
        console.error('Failed to toggle auto-start:', error)
      }
    }
  }

  const checkForUpdates = async () => {
    if (window.electronAPI) {
      try {
        await window.electronAPI.checkForUpdates()
      } catch (error) {
        console.error('Failed to check for updates:', error)
      }
    }
  }

  const installUpdate = () => {
    if (window.electronAPI) {
      window.electronAPI.installUpdate()
    }
  }

  const toggleAutoCopy = async () => {
    if (window.electronAPI) {
      try {
        const newAutoCopy = !autoCopy
        const success = await window.electronAPI.setAutoCopy(newAutoCopy)
        if (success) {
          setAutoCopyState(newAutoCopy)
        } else {
          console.error('Failed to set auto-copy')
        }
      } catch (error) {
        console.error('Failed to toggle auto-copy:', error)
      }
    }
  }

  const saveS3Generic = async () => {
    await window.electronAPI?.saveS3GenericConfig({
      endpoint: s3Endpoint,
      region: s3Region,
      accessKeyId: s3AccessKeyId,
      secretAccessKey: s3SecretAccessKey,
      bucket: s3Bucket,
      publicUrlBase: s3PublicUrlBase,
      forcePathStyle: s3ForcePathStyle,
    })
  }
  const saveS3Supabase = async () => {
    await window.electronAPI?.saveS3SupabaseConfig({
      projectId: sbProjectId,
      region: sbRegion,
      accessKeyId: sbAccessKeyId,
      secretAccessKey: sbSecretAccessKey,
      bucket: sbBucket,
      publicUrlBase: sbPublicUrlBase,
    })
  }

  const providerLabel = (p: AvailableProviders) => {
    switch (p) {
      case '0x0': return '0x0.st'
      case 'googledrive': return 'Google Drive'
      case 's3_generic': return 'S3 (Genérico)'
      case 's3_supabase': return 'S3 (Supabase)'
    }
  }

  const cycleProvider = () => {
    const order: AvailableProviders[] = ['0x0', 'googledrive', 's3_generic', 's3_supabase']
    const idx = order.indexOf(selectedService)
    const next = order[(idx + 1) % order.length]
    setSelectedService(next)
  }

  return (
    <div className="w-full h-full bg-background backdrop-blur-md rounded-lg shadow-2xl border border-border">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <FileUp className="w-5 h-5 text-foreground" />
          <h1 className="font-semibold text-foreground">FastDrop</h1>
        </div>
        <div className="flex items-center gap-2">
          {files.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (window.electronAPI) {
                  window.electronAPI.showFileDialog()
                }
              }}
              className="w-6 h-6 hover:bg-accent hover:text-accent-foreground"
            >
              <Plus className="w-4 h-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowSettings(true)}
            className="w-6 h-6 hover:bg-accent hover:text-accent-foreground"
          >
            <Settings className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={closeApp}
            className="w-6 h-6 hover:bg-destructive/20 hover:text-destructive"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Service Selection simplificado */}
      <div className="p-4 border-b border-border flex gap-2">
        <Button
          variant="default"
          size="sm"
          className="flex-1"
          onClick={() => {
            if (files.length === 0) {
              window.electronAPI?.showFileDialog()
            } else {
              // faz upload do primeiro pendente
              const idx = files.findIndex(f => f.state === 'idle')
              if (idx >= 0) uploadFile(idx)
            }
          }}
        >
          <Upload className="w-4 h-4 mr-2" />
          Upload ({providerLabel(selectedService)})
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="px-3" title="Selecionar provider">
              {providerLabel(selectedService)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel>Enviar com</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setSelectedService('0x0')}>0x0.st</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setSelectedService('googledrive')} disabled={!googleCredentials}>Google Drive</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setSelectedService('s3_generic')}>S3 (Genérico)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setSelectedService('s3_supabase')}>S3 (Supabase)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Drop Zone */}
      {files.length === 0 && (
        <div
          className={cn(
            "m-4 border-2 border-dashed rounded-lg p-8 text-center transition-all cursor-pointer",
            isDragOver
              ? "border-foreground bg-muted/50"
              : "border-muted-foreground hover:border-foreground"
          )}
          onDragOver={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setIsDragOver(true)
          }}
          onDragLeave={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setIsDragOver(false)
          }}
          onDragEnter={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setIsDragOver(true)
          }}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setIsDragOver(false)
            
            const droppedFiles = Array.from(e.dataTransfer.files)
            droppedFiles.forEach(file => {
              // Use the path property if available (Electron), otherwise use name
              const filePath = (file as any).path || file.name
              addFile(filePath)
            })
          }}
          onClick={() => {
            // Also allow clicking to select files
            if (window.electronAPI) {
              window.electronAPI.showFileDialog()
            }
          }}
        >
          <Upload className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">
            Drop files here
          </h3>
          <p className="text-muted-foreground text-sm">
            Drag and drop your files to upload them to {providerLabel(selectedService)}
          </p>
          <p className="text-muted-foreground text-xs mt-2">
            or click to select files
          </p>
        </div>
      )}

      {/* File List */}
      {files.length > 0 && (
        <div className="p-4 space-y-3 overflow-y-auto" style={{ maxHeight: 'calc(100% - 160px)' }}>
          {files.map((file, index) => (
            <div
              key={index}
              className="bg-card rounded-lg p-3 border border-border"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div className="flex-shrink-0">
                    {file.state === 'success' && (
                      <Check className="w-4 h-4 text-green-500" />
                    )}
                    {file.state === 'error' && (
                      <AlertCircle className="w-4 h-4 text-destructive" />
                    )}
                    {file.state === 'uploading' && (
                      <Upload className="w-4 h-4 text-foreground animate-pulse" />
                    )}
                    {file.state === 'idle' && (
                      <Upload className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                  <span className="text-sm font-medium text-foreground truncate">
                    {file.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {file.state === 'idle' && (
                    <Button
                      size="sm"
                      onClick={() => uploadFile(index)}
                      className="text-xs px-3 py-1"
                    >
                      Upload
                    </Button>
                  )}
                  {file.state === 'success' && file.url && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyToClipboard(file.url!, index)}
                      className="text-xs px-3 py-1"
                    >
                      {copiedFiles.has(index) ? (
                        <>
                          <Check className="w-3 h-3 mr-1" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" />
                          Copy URL
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => confirmDeleteFile(index)}
                    className="w-6 h-6 hover:bg-destructive/20 hover:text-destructive"
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              
              {file.state === 'uploading' && (
                <Progress value={file.progress} className="h-2" />
              )}
              
              {file.state === 'success' && file.url && (
                <div className="mt-2 p-2 bg-green-500/10 border border-green-500/20 rounded text-xs text-green-400 font-mono break-all">
                  {file.url}
                </div>
              )}
              
              {file.state === 'error' && file.error && (
                <div className="mt-2 p-2 bg-destructive/10 border border-destructive/20 rounded text-xs text-destructive">
                  {file.error}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-lg border border-border p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">Configurações</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowSettings(false)}
                className="w-6 h-6 hover:bg-destructive/20 hover:text-destructive"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            
            <div className="space-y-6">
              {/* Sistema & Atualizações & AutoCopy - permanece */}
              <div>
                <h3 className="text-md font-medium text-foreground mb-3">Sistema</h3>
                <div className="flex items-center justify-between">
                  <div>
                    <label htmlFor="autoStart" className="text-sm font-medium text-foreground">
                      Iniciar junto com o sistema
                    </label>
                    <p className="text-xs text-muted-foreground mt-1">
                      FastDrop será iniciado automaticamente quando você fizer login
                    </p>
                  </div>
                  <button
                    id="autoStart"
                    onClick={toggleAutoStart}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      autoStart ? "bg-primary" : "bg-input"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-background transition-transform",
                        autoStart ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
                
                <div className="flex items-center justify-between">
                  <div>
                    <label htmlFor="autoCopy" className="text-sm font-medium text-foreground">
                      Copiar link automaticamente
                    </label>
                    <p className="text-xs text-muted-foreground mt-1">
                      O link será copiado automaticamente após o upload
                    </p>
                  </div>
                  <button
                    id="autoCopy"
                    onClick={toggleAutoCopy}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      autoCopy ? "bg-primary" : "bg-input"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-background transition-transform",
                        autoCopy ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Updates Section */}
              <div>
                <h3 className="text-md font-medium text-foreground mb-3">Atualizações</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Versão Atual: {currentVersion}
                      </p>
                      {updateAvailable && (
                        <p className="text-sm text-green-500">
                          Nova versão disponível: {newVersion}
                        </p>
                      )}
                    </div>
                    <Button
                      onClick={checkForUpdates}
                      size="sm"
                      variant="outline"
                      className="text-xs px-3 py-1"
                    >
                      Verificar
                    </Button>
                  </div>
                  
                  {updateAvailable && !updateDownloaded && (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        Fazendo download da atualização...
                      </p>
                      <Progress value={downloadProgress} className="h-2" />
                      <p className="text-xs text-muted-foreground">
                        {downloadProgress}% concluído
                      </p>
                    </div>
                  )}
                  
                  {updateDownloaded && (
                    <div className="space-y-2">
                      <p className="text-sm text-green-500">
                        Atualização baixada! Reinicie para aplicar.
                      </p>
                      <Button
                        onClick={installUpdate}
                        size="sm"
                        className="text-xs px-3 py-1"
                      >
                        Reiniciar e Atualizar
                      </Button>
                    </div>
                  )}
                  
                  {updateError && (
                    <div className="space-y-2">
                      <p className="text-sm text-destructive">
                        Erro ao verificar updates: {updateError}
                      </p>
                      <Button
                        onClick={() => {
                          setUpdateError('')
                          checkForUpdates()
                        }}
                        size="sm"
                        variant="outline"
                        className="text-xs px-3 py-1"
                      >
                        Tentar Novamente
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* S3 Genérico */}
              <div>
                <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2"><ServerCog className="w-4 h-4" /> S3 Genérico</h3>
                <div className="grid grid-cols-1 gap-3">
                  <input placeholder="Endpoint (https://...)" value={s3Endpoint} onChange={e=>setS3Endpoint(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Region (ex: us-east-1)" value={s3Region} onChange={e=>setS3Region(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Access Key ID" value={s3AccessKeyId} onChange={e=>setS3AccessKeyId(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Secret Access Key" type="password" value={s3SecretAccessKey} onChange={e=>setS3SecretAccessKey(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Bucket" value={s3Bucket} onChange={e=>setS3Bucket(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Public URL Base (opcional)" value={s3PublicUrlBase} onChange={e=>setS3PublicUrlBase(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <div className="flex items-center justify-between">
                    <span className="text-sm">forcePathStyle</span>
                    <button onClick={()=>setS3ForcePathStyle(v=>!v)} className={cn("relative inline-flex h-6 w-11 items-center rounded-full", s3ForcePathStyle?"bg-primary":"bg-input")}>
                      <span className={cn("inline-block h-4 w-4 transform rounded-full bg-background transition-transform", s3ForcePathStyle?"translate-x-6":"translate-x-1")} />
                    </button>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={async()=>{
                      const res = await window.electronAPI?.testS3GenericConnection()
                      if (res?.ok) alert('Conexão OK!')
                      else alert(`Falha: ${res?.error || 'erro desconhecido'}`)
                    }}>Testar conexão</Button>
                    <Button size="sm" onClick={saveS3Generic}>Salvar S3 Genérico</Button>
                  </div>
                </div>
              </div>

              {/* Supabase S3 */}
              <div>
                <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2"><Cloud className="w-4 h-4" /> Supabase S3</h3>
                <div className="grid grid-cols-1 gap-3">
                  <input placeholder="Project Ref (ex: abcdefgh)" value={sbProjectId} onChange={e=>setSbProjectId(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Region" value={sbRegion} onChange={e=>setSbRegion(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Access Key ID" value={sbAccessKeyId} onChange={e=>setSbAccessKeyId(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Secret Access Key" type="password" value={sbSecretAccessKey} onChange={e=>setSbSecretAccessKey(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Bucket" value={sbBucket} onChange={e=>setSbBucket(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <input placeholder="Public URL Base (opcional)" value={sbPublicUrlBase} onChange={e=>setSbPublicUrlBase(e.target.value)} className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground" />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={async()=>{
                      const res = await window.electronAPI?.testS3SupabaseConnection()
                      if (res?.ok) alert('Conexão OK!')
                      else alert(`Falha: ${res?.error || 'erro desconhecido'}`)
                    }}>Testar conexão</Button>
                    <Button size="sm" onClick={saveS3Supabase}>Salvar Supabase</Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">Dica: torne o bucket público ou forneça uma Public URL Base para links acessíveis.</p>
              </div>

              {/* Google Drive Section permanece, mas movida abaixo */}
              <div>
                <h3 className="text-md font-medium text-foreground mb-3">Google Drive</h3>
                <div>
                <label htmlFor="clientId" className="block text-sm font-medium text-foreground mb-2">
                  Client ID
                </label>
                <input
                  id="clientId"
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Enter your Google Client ID"
                  className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
              </div>
              
              <div>
                <label htmlFor="clientSecret" className="block text-sm font-medium text-foreground mb-2">
                  Client Secret
                </label>
                <input
                  id="clientSecret"
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder="Enter your Google Client Secret"
                  className="w-full px-3 py-2 bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focusVisible:ring-offset-2"
                />
              </div>
              <div className="flex justify-end mt-2">
                <Button size="sm" onClick={saveCredentials} disabled={!clientId.trim() || !clientSecret.trim()}>Salvar Google</Button>
              </div>
              
                <div className="text-xs text-muted-foreground">
                  <p>Para configurar o Google Drive:</p>
                  <ol className="list-decimal list-inside mt-1 space-y-1">
                    <li>Acesse o Google Cloud Console</li>
                    <li>Crie um novo projeto ou selecione um existente</li>
                    <li>Habilite a API do Google Drive</li>
                    <li>Crie credenciais OAuth 2.0</li>
                    <li>Copie o Client ID e Client Secret aqui</li>
                  </ol>
                </div>
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShowSettings(false)}
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && fileToDelete !== null && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-2">
          <div className="bg-card rounded-lg border border-border p-4 w-full max-w-[350px] mx-2">
            <div className="flex items-center justify-center mb-3">
              <AlertCircle className="w-10 h-10 text-destructive" />
            </div>
            <h3 className="text-base font-semibold text-foreground text-center mb-3">
              Confirmar exclusão
            </h3>
            <p className="text-sm text-muted-foreground text-center mb-4 leading-relaxed">
              Tem certeza que deseja remover{" "}
              <span className="font-medium text-foreground break-all">
                {files[fileToDelete]?.name}
              </span>{" "}
              da lista?
            </p>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowDeleteConfirm(false)
                  setFileToDelete(null)
                }}
                className="text-xs px-3 py-1.5"
              >
                Cancelar
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (fileToDelete !== null) {
                    removeFile(fileToDelete)
                  }
                }}
                className="text-xs px-3 py-1.5"
              >
                Excluir
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App