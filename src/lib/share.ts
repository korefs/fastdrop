export const trackers = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev']

function magnetFor(hash: string, name: string) {
  const params = new URLSearchParams({ dn: name })
  for (const tracker of trackers) params.append('tr', tracker)
  return `magnet:?xt=urn:btih:${hash}&${params}`
}

export function shareLink(hash: string, name: string) {
  return `https://fdrop.kore.rest/receiver#magnet=${encodeURIComponent(magnetFor(hash, name))}`
}

export function parseShare(url: string) {
  try {
    const link = new URL(url)
    const value = new URLSearchParams(link.hash.slice(1)).get('magnet') ?? link.searchParams.get('magnet')
    if (!value?.startsWith('magnet:?') || value.length > 8192) return null
    const params = new URL(value).searchParams
    const ids = params.getAll('xt')
    const hash = /^urn:btih:([0-9a-f]{40})$/i.exec(ids[0])?.[1]
    if (!hash || ids.length !== 1) return null
    const name = params.get('dn')?.slice(0, 255) || 'Arquivo compartilhado'
    // Never pass web seeds, peer addresses or arbitrary tracker URLs from a link to WebTorrent.
    return { name, magnet: magnetFor(hash, name) }
  } catch {
    return null
  }
}

export function bytes(value: number) {
  const unit = Math.min(4, Math.floor(Math.log2(Math.max(1, value)) / 10))
  return `${(value / 1024 ** unit).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${['B', 'KB', 'MB', 'GB', 'TB'][unit]}`
}
