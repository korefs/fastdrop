declare module 'webtorrent/dist/webtorrent.min.js' {
  interface Torrent {
    infoHash: string
    progress: number
    numPeers: number
    length: number
    uploaded: number
    uploadSpeed: number
    downloadSpeed: number
    done: boolean
    files: { name: string; blob(): Promise<Blob> }[]
    once(event: 'error' | 'done' | 'metadata', cb: () => void): void
  }
  export default class WebTorrent {
    constructor(options: { webSeeds: boolean; dht: boolean })
    destroyed: boolean
    once(event: 'error', cb: () => void): void
    destroy(): void
    seed(file: File, options: { announce: string[]; preloadedStore: object; pieceLength: number; onProgress(bytes: number): void; info: { nonce: string } }, ready: (torrent: Torrent) => void): Torrent
    add(magnet: string, options: { destroyStoreOnDestroy: boolean; store?: new (length: number, options: { length: number }) => object }, ready: (torrent: Torrent) => void): Torrent
  }
}
