import type { AvailableProviders } from '../interfaces/types'

export interface Transfer {
  path: string
  name: string
  state: 'idle' | 'preparing' | 'active' | 'stopped' | 'success' | 'error'
  provider?: AvailableProviders
  url?: string
  error?: string
  busy?: boolean
  since?: number
}

export function restoreTransfer(file: Transfer): Transfer {
  const { path, name, state, provider, url } = file
  if (state === 'success' && url && /^https?:\/\//.test(url)) return { path, name, state, provider, url }
  return { path, name, state: state === 'idle' ? 'idle' : 'stopped' }
}

export async function replaceShare(upload: () => Promise<string>, stop: () => void) {
  const url = new URL((await upload()).trim())
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Link inválido')
  stop()
  return url.href
}
