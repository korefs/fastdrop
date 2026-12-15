import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDownToLine, File, Link2Off, Radio, Check, RotateCw, ShieldAlert } from 'lucide-react'
import { Brand } from '../src/Brand'
import { bytes, parseShare } from '../src/lib/share'
import FSAChunkStore from 'fsa-chunk-store'
import './style.css'

// Give each tab its own scratch directory, even for simultaneous downloads of the same link.
class SessionStore extends FSAChunkStore {
  constructor(pieceLength: number, options: { length: number }) {
    super(pieceLength, { length: options.length, name: crypto.randomUUID() })
  }
}

const share = parseShare(location.href)
if (location.search) history.replaceState(null, '', location.pathname + location.hash)
let dispose = () => {}
window.addEventListener('pagehide', () => dispose())

function Receiver() {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'receiving' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [progress, setProgress] = useState(0)
  const [name, setName] = useState(share?.name)
  const [fileUrl, setFileUrl] = useState('')
  const busy = status === 'connecting' || status === 'receiving'

  async function receive() {
    if (!share) return
    dispose()
    setStatus('connecting')
    setMessage('Procurando o remetente…')
    setProgress(0)
    let cancelled = false
    let client: import('webtorrent/dist/webtorrent.min.js').default | undefined
    let interval: number | undefined
    let lastProgress = Date.now()
    let previous = 0
    dispose = () => {
      cancelled = true
      clearInterval(interval)
      if (client && !client.destroyed) client.destroy()
    }
    function fail() {
      if (cancelled) return
      dispose()
      setStatus('error')
      setMessage('Não foi possível receber o arquivo. Verifique se o remetente ainda está online e tente novamente.')
    }
    try {
      const { default: WebTorrent } = await import('../src/lib/webtorrent')
      if (cancelled) return
      client = new WebTorrent({ webSeeds: false, dht: false })
      client.once('error', fail)
      const store = typeof navigator.storage?.getDirectory === 'function' ? SessionStore : undefined
      const torrent = client.add(share.magnet, { destroyStoreOnDestroy: true, store }, t => {
        if (cancelled) return
        if (t.files.length !== 1 || !t.length) return fail()
        const file = t.files[0]
        setName(file.name)
        setStatus('receiving')
        async function finish() {
          clearInterval(interval)
          try {
            const blob = await file.blob()
            if (cancelled) return
            dispose()
            const url = URL.createObjectURL(blob)
            dispose = () => URL.revokeObjectURL(url)
            setFileUrl(url)
            setStatus('done')
            setMessage(`${bytes(blob.size)} recebidos. Salve o arquivo antes de fechar esta página.`)
          } catch { fail() }
        }
        if (t.done) void finish()
        else t.once('done', finish)
      })
      torrent.once('error', fail)
      interval = window.setInterval(() => {
        if (torrent.progress > previous) lastProgress = Date.now()
        previous = torrent.progress
        setProgress(Math.floor(previous * 100))
        if (Date.now() - lastProgress > 60000) return fail()
        if (torrent.length) setMessage(`${Math.floor(previous * 100)}% de ${bytes(torrent.length)} · ${bytes(torrent.downloadSpeed)}/s`)
      }, 400)
    } catch { fail() }
  }

  return <main>
    <Brand />
    <section>
      <div className={'signal ' + (busy ? 'active' : '')} aria-hidden="true">
        {!share ? <Link2Off /> : status === 'done' ? <Check /> : busy ? <Radio /> : <File />}
      </div>
      <h1>{!share ? 'Você precisa de um link' : status === 'done' ? 'Arquivo recebido' : busy ? 'Recebendo arquivo' : status === 'error' ? 'Conexão interrompida' : 'Receber arquivo'}</h1>
      {name && <strong dir="auto">{name}</strong>}
      {status === 'receiving' && <progress aria-label="Progresso" value={progress} max={100} />}
      <p role="status">{!share ? 'Peça ao remetente o link completo gerado pelo FastDrop e abra-o neste navegador.' : message || 'A conexão é direta. O remetente precisa manter o FastDrop aberto até o fim da transferência.'}</p>
      {share && (status === 'done' ? <a href={fileUrl} download={name}><ArrowDownToLine />Salvar arquivo</a> : busy ?
        <button className="cancel" onClick={() => { dispose(); setMessage(''); setStatus('idle') }}>Cancelar</button> :
        <button onClick={receive}>{status === 'error' ? <><RotateCw />Tentar novamente</> : <><ArrowDownToLine />Receber via P2P</>}</button>)}
    </section>
    <footer><ShieldAlert size={18} /> Só aceite arquivos de quem você conhece. A conexão P2P pode expor seu IP aos participantes.</footer>
  </main>
}

createRoot(document.getElementById('root')!).render(<Receiver />)
