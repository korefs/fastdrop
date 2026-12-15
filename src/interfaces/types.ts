export type AvailableProviders = 'googledrive' | '0x0' | 's3_supabase' | 's3_generic'

export interface GoogleCredentials {
  clientId: string
  clientSecret: string
}

export interface S3GenericConfig {
  endpoint: string // ex: https://s3.us-east-1.amazonaws.com ou https://<id>.r2.cloudflarestorage.com
  region: string // ex: us-east-1 (pode ser vazio quando endpoint-style)
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  publicUrlBase?: string // opcional para construir URLs públicas (ex: https://cdn.meuapp.com)
  forcePathStyle?: boolean // para compatibilidade com minio/ceph
}

export interface S3SupabaseConfig {
  projectId: string // ref do projeto
  region: string // ex: us-east-1
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  publicUrlBase?: string // ex: https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>
}

export interface AppConfig {
  googleCredentials?: GoogleCredentials
  autoStart?: boolean
  autoCopy?: boolean
  uploadHistory?: any[]
  s3Generic?: S3GenericConfig
  s3Supabase?: S3SupabaseConfig
  driveAccount?: string | null
  fallback?: AvailableProviders | null
}