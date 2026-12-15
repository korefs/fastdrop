import { shareLink, trackers } from './share'
import type { Torrent } from 'webtorrent/dist/webtorrent.min.js'

const pieceLength = 256 * 1024

// WebTorrent hashes the stream once. Its read-only store then serves requested
// pieces directly from the original file, not a second in-memory copy.
export async function seed(path: string, name: string, signal: AbortSignal,
  progress: (percent: number) => void, ready: (url: string, torrent: Torrent) => void, fail: () => void) {
  const [{ default: WebTorrent }, { size, modified }] = await Promise.all([
    import('./webtorrent'), window.electronAPI.fileInfo(path)
  ])
  if (signal.aborted) return
  const client = new WebTorrent({ dht: false, webSeeds: false })
  signal.addEventListener('abort', () => { if (!client.destroyed) client.destroy() }, { once: true })
  client.once('error', fail)
  function read(offset: number, length: number) {
    signal.throwIfAborted()
    return window.electronAPI.slice(path, offset, Math.min(length, size - offset), modified)
  }
  class LocalFile extends File {
    get size() { return size }
    stream(): ReadableStream<Uint8Array<ArrayBuffer>> {
      let offset = 0
      return new ReadableStream({
        async pull(controller) {
          if (offset >= size) return controller.close()
          const bytes = await read(offset, 1024 * 1024)
          offset += bytes.length
          controller.enqueue(bytes as Uint8Array<ArrayBuffer>)
        }
      }, { highWaterMark: 0 })
    }
  }
  type Done = (error?: Error | null, data?: Uint8Array) => void
  const store = {
    chunkLength: pieceLength,
    get(index: number, opts: Done | { offset?: number; length?: number } | null, callback?: Done) {
      const done = typeof opts === 'function' ? opts : callback!
      const range = typeof opts === 'function' ? null : opts
      const offset = range?.offset ?? 0
      read(index * pieceLength + offset, range?.length ?? pieceLength - offset).then(
        bytes => done(null, bytes), err => { done(err); fail() })
    },
    put(_: number, __: Uint8Array, done: Done) { done(new Error('Somente leitura')) },
    close(done: Done) { done() },
    destroy(done: Done) { done() }
  }
  let last = -1
  const torrent = client.seed(new LocalFile([], name), {
    announce: trackers, pieceLength, preloadedStore: store, info: { nonce: crypto.randomUUID() },
    onProgress(count) {
      const percent = Math.floor(count * 100 / size)
      if (!signal.aborted && percent !== last) progress(last = percent)
    }
  }, t => { if (!signal.aborted) ready(shareLink(t.infoHash, name), t) })
  torrent.once('error', fail)
}
