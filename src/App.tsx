import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Check, CloudUpload, Copy, FileText, FolderOpen, Plus, Radio, Settings as Gear, Square, Trash2, X } from 'lucide-react'
import type { Torrent } from 'webtorrent/dist/webtorrent.min.js'
import type { SettingsData } from './preload'
import type { AvailableProviders } from './interfaces/types'
import { Brand } from './Brand'
import { configured, FreeWarning, labels, providers, Settings } from './Settings'
import { bytes } from './lib/share'
import { replaceShare, restoreTransfer, type Transfer } from './lib/transfers'
import { seed } from './lib/seed'

const api = window.electronAPI
const sessions = new Map<string, { controller: AbortController, progress: number, torrent?: Torrent }>()

function stop(path: string) {
  const session = sessions.get(path)
  sessions.delete(path)
  session?.controller.abort()
}

function LiveStatus({ file }: { file: Transfer }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 500)
    return () => clearInterval(timer)
  }, [])
  const session = sessions.get(file.path)
  const t = session?.torrent
  if (!t) return <small>Preparando · {session?.progress ?? 0}%</small>
  const waiting = !t.numPeers && !t.uploaded && Date.now() - (file.since ?? 0) > 30000
  return <small className="green">{t.numPeers || t.uploaded ? `${t.numPeers} ${t.numPeers === 1 ? 'par' : 'pares'} · ${bytes(t.uploaded)} enviados · ${bytes(t.uploadSpeed)}/s` : waiting ? 'Sem pares. Aguarde ou use a nuvem.' : 'Aguardando destinatário'}</small>
}

export default function App() {
  const [files, setFiles] = useState<Transfer[]>([])
  const [data, setData] = useState<SettingsData>({ fallback: null, autoCopy: false, autoStart: false, version: '', drive: false, hasCredentials: false })
  const [loaded, setLoaded] = useState(false)
  const [settings, setSettings] = useState(false)
  const [drag, setDrag] = useState(false)
  const [copied, setCopied] = useState('')
  const [message, setMessage] = useState('')
  const [update, setUpdate] = useState('')
  const [install, setInstall] = useState(false)
  const [modal, setModal] = useState<{ file: Transfer, action: 'upload' | 'remove' } | null>(null)
  const [provider, setProvider] = useState<AvailableProviders | ''>('')
  const dialog = useRef<HTMLDialogElement>(null)
  const refresh = async () => setData(await api.settings())

  function add(paths: string[]) {
    if (!paths.length) return
    setSettings(false)
    setFiles(prev => {
      const next = [...prev]
      for (const path of new Set(paths.filter(Boolean))) {
        const index = next.findIndex(f => f.path === path)
        const [existing] = index < 0 ? [] : next.splice(index, 1)
        next.unshift(existing ?? { path, name: path.split(/[\\/]/).pop() || 'Arquivo', state: 'idle' })
      }
      return next
    })
  }
  useEffect(() => {
    if (!api) return
    let cancelled = false
    const off = api.onDrop(add)
    const offUpdate = api.onUpdate((text, ready) => { setUpdate(text); if (ready) setInstall(true) })
    Promise.all([api.history(), api.settings()]).then(([history, prefs]) => {
      if (cancelled) return
      setData(prefs)
      setFiles(prev => [...prev, ...history.filter(f => !prev.some(current => current.path === f.path)).map(restoreTransfer)])
      setLoaded(true)
    }).catch(() => setMessage('Falha ao carregar o histórico.'))
    return () => { cancelled = true; off(); offUpdate() }
  }, [])
  useEffect(() => {
    if (loaded) void api.saveHistory(files.map(restoreTransfer)).catch(() => setMessage('Não foi possível salvar o histórico.'))
  }, [files, loaded])
  useEffect(() => { if (modal) dialog.current?.showModal() }, [modal])

  function patch(path: string, change: Partial<Transfer>) {
    setFiles(prev => prev.map(file => file.path === path ? { ...file, ...change } : file))
  }
  async function copy(url: string) {
    try {
      await api.copy(url)
      setCopied(url)
      setTimeout(() => setCopied(prev => prev === url ? '' : prev), 2000)
    } catch { setMessage('Não foi possível copiar o link.') }
  }
  function linkReady(url: string, file: Transfer) {
    if (data.autoCopy) void copy(url)
    void api.notify(`Link pronto: ${file.name}`)
  }
  function start(file: Transfer) {
    const { path, name } = file
    if (sessions.has(path)) return
    const controller = new AbortController()
    const session: { controller: AbortController, progress: number, torrent?: Torrent } = { controller, progress: 0 }
    sessions.set(path, session)
    patch(path, { state: 'preparing', url: undefined, error: undefined })
    const fail = () => {
      if (controller.signal.aborted) return
      stop(path)
      patch(path, { state: 'error', url: undefined, error: 'P2P indisponível. Confira o arquivo, tente de novo ou use a nuvem.' })
    }
    void seed(path, name, controller.signal, percent => { session.progress = percent }, (url, torrent) => {
      session.torrent = torrent
      patch(path, { state: 'active', url, since: Date.now() })
      linkReady(url, file)
    }, fail).catch(fail)
  }
  function cloud(file: Transfer) {
    setProvider(data.fallback && configured(data.fallback, data) ? data.fallback : '')
    setModal({ file, action: 'upload' })
  }
  async function confirmAction() {
    if (!modal) return
    const { file, action } = modal
    const { path } = file
    setModal(null)
    if (action === 'remove') {
      stop(path)
      setFiles(prev => prev.filter(f => f.path !== path))
    } else if (provider) {
      patch(path, { busy: true, error: undefined })
      try {
        const url = await replaceShare(() => api.upload(path, provider), () => stop(path))
        patch(path, { busy: false, state: 'success', url, provider, error: undefined })
        linkReady(url, file)
      } catch { patch(path, { busy: false, error: 'Falha ao enviar. Confira sua conexão e as permissões do provedor.' }) }
    }
  }
  const active = files.filter(f => f.state === 'active' || f.state === 'preparing').length
  const select = async () => { if (api) add(await api.select()); else setMessage('Abra o FastDrop no computador para selecionar arquivos.') }
  return <main onDragOver={e => { e.preventDefault(); if (!modal) setDrag(true) }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false) }}
    onDrop={e => { e.preventDefault(); setDrag(false); if (api && !modal) add(Array.from(e.dataTransfer.files, f => api.filePath(f))) }}>
    {settings ? <Settings data={data} refresh={refresh} back={() => setSettings(false)} update={update} install={install} check={async () => {
      setUpdate('Verificando…')
      try { const text = await api.update(install); if (text) setUpdate(text) } catch { setUpdate('Não foi possível verificar atualizações.') }
    }} /> : <>
      <header><Brand /><button aria-label="Configurações" className="icon" onClick={() => setSettings(true)}><Gear /></button>
        <button aria-label="Ocultar janela" className="icon" onClick={() => api?.hide()}><X /></button></header>
      <div className="mode"><Radio size={18} /><b>Conexão direta</b><span>P2P</span></div>
      <button className={`drop ${files.length ? 'compact' : ''}`} onClick={select}>
        {files.length ? <><Plus size={19} /> Adicionar arquivos</> : <>
          <span className="paper"><FileText size={59} strokeWidth={1.4} /><ArrowUp size={28} /></span>
          <strong>Arraste arquivos aqui</strong><span>ou escolha no computador</span>
          <span className="primary"><FolderOpen size={18} />Selecionar arquivos</span>
        </>}
      </button>
      {files.length > 0 && <><h2 className="list-title">Transferências <span>{files.length}</span></h2>
        <div className="scroll transfers">{files.map(file => {
          const live = file.state === 'active' || file.state === 'preparing'
          const isCopied = copied === file.url
          return <article key={file.path}>
            <div className="file"><FileText size={21} /><div><b title={file.name} dir="auto">{file.name}</b>
              {file.busy ? <small>Enviando para a nuvem…</small> : live ? <LiveStatus file={file} /> :
                <small>{file.state === 'success' ? file.provider ? labels[file.provider] : 'Link salvo' : file.state === 'stopped' ? 'Compartilhamento encerrado' : file.state === 'error' ? 'Falha na conexão' : 'Pronto para compartilhar'}</small>}
            </div>
            <button disabled={file.busy} className="icon" aria-label="Remover da lista" title="Remover da lista" onClick={() => setModal({ file, action: 'remove' })}><Trash2 size={16} /></button></div>
            {file.error && <p role="alert">{file.error}</p>}
            {!file.busy && <div className="actions">
              {file.url ? <button className="secondary" onClick={() => copy(file.url!)}>{isCopied ? <Check /> : <Copy />}{isCopied ? 'Copiado' : 'Copiar link'}</button> : !live &&
                <button className="primary" onClick={() => start(file)}><Radio />{file.state === 'error' ? 'Tentar P2P' : 'Compartilhar'}</button>}
              {live && <button className="secondary" onClick={() => { stop(file.path); patch(file.path, { state: 'stopped', url: undefined }) }}><Square />Parar</button>}
              {file.state !== 'preparing' && file.state !== 'success' && <button className="text" onClick={() => cloud(file)}><CloudUpload />Nuvem</button>}
              {file.state === 'success' && <button className="text" onClick={() => start(file)}><Radio />Usar P2P</button>}
            </div>}
          </article>
        })}</div></>}
      <footer><span className="dot" />{active ? `${active} em P2P · Mantenha o FastDrop aberto.` : 'Qualquer pessoa com o link pode baixar.'}</footer>
    </>}
    {message && <button className="notice" onClick={() => setMessage('')}>{message} <X size={15} /></button>}
    {drag && <div className="drag">Solte para adicionar</div>}
    {modal && <dialog ref={dialog} onCancel={() => setModal(null)}>
      <h1>{modal.action === 'remove' ? 'Remover da lista?' : 'Enviar uma cópia à nuvem?'}</h1>
      <b dir="auto">{modal.file.name}</b>
      {modal.action === 'remove' ? <p>Isso encerra o envio local, sem apagar o arquivo original ou cópias na nuvem.</p> : <>
        <div className="row"><select aria-label="Provedor" value={provider} onChange={e => setProvider(e.target.value as AvailableProviders | '')}>
          <option value="">Escolher provedor</option>
          {providers.map(p => <option key={p} value={p} disabled={!configured(p, data)}>{labels[p]}</option>)}</select>{provider === '0x0' && <FreeWarning />}</div>
        <p>Qualquer pessoa com o novo link poderá baixar o arquivo. Envie esse link ao destinatário.</p>
        {modal.file.state === 'active' && <p>Após o upload, o envio P2P local vai parar, mesmo se houver downloads em andamento.</p>}
        <button className="text" onClick={() => { setModal(null); setSettings(true) }}>Configurar conexões</button>
      </>}
      <div className="actions"><button className="secondary" onClick={() => setModal(null)}>Cancelar</button>
        <button className="primary" disabled={modal.action === 'upload' && !provider} onClick={confirmAction}>{modal.action === 'remove' ? 'Remover' : 'Enviar cópia'}</button></div>
    </dialog>}
  </main>
}
