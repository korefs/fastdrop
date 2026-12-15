import { useState } from 'react'
import { ArrowLeft, ChevronRight, Info, Power, Radio } from 'lucide-react'
import type { SettingsData } from './preload'
import type { AvailableProviders, S3GenericConfig, S3SupabaseConfig } from './interfaces/types'

export const labels = { googledrive: 'Google Drive', s3_generic: 'S3 compatível', s3_supabase: 'Supabase', '0x0': '0x0.st' }
export const providers = Object.keys(labels) as AvailableProviders[]

export function configured(provider: AvailableProviders, data: SettingsData) {
  if (provider === 'googledrive') return data.drive
  if (provider === 's3_generic') return !!data.s3Generic
  if (provider === 's3_supabase') return !!data.s3Supabase
  return true
}

export function FreeWarning() {
  const [open, setOpen] = useState(false)
  return <span className="warning" onMouseLeave={() => setOpen(false)}>
    <button className="icon" aria-label="Provedor Gratuito" aria-expanded={open} onClick={() => setOpen(true)}
      onMouseEnter={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}><Info size={16} /></button>
    {open && <span role="tooltip"><b>Provedor Gratuito</b>Evite compartilhar arquivos extremamente privados. A retenção e o acesso dependem do provedor.</span>}
  </span>
}

export function Settings({ data, refresh, back, update, install, check }: {
  data: SettingsData, refresh: () => Promise<void>, back: () => void, update: string, install: boolean, check: () => void
}) {
  const [editing, setEditing] = useState<AvailableProviders | null>(null)
  const [feedback, setFeedback] = useState('')
  const [saving, setSaving] = useState(false)
  const api = window.electronAPI
  async function run(action: () => Promise<unknown>, success = '') {
    setSaving(true)
    setFeedback('')
    try { await action(); await refresh(); setFeedback(success) }
    catch { setFeedback(editing === 'googledrive' ? 'Confira o OAuth para computador e o cofre de senhas do sistema.' : 'Não foi possível concluir. Confira as configurações.') }
    finally { setSaving(false) }
  }
  const supabase = editing === 's3_supabase'
  const cfg = supabase ? data.s3Supabase : data.s3Generic
  function saveS3(form: HTMLFormElement, test: boolean) {
    const fields = new FormData(form)
    const get = (key: string) => String(fields.get(key) || '').trim()
    const common = { region: get('region'), bucket: get('bucket'), accessKeyId: get('accessKeyId'), secretAccessKey: get('secretAccessKey'), publicUrlBase: get('publicUrlBase') }
    const config: S3GenericConfig | S3SupabaseConfig = supabase ? { ...common, projectId: get('projectId') } : { ...common, endpoint: get('endpoint'), forcePathStyle: fields.has('forcePathStyle') }
    void run(() => api.s3(config, test), test ? 'Conexão verificada.' : 'Conexão salva.')
  }
  return <>
    <header><button className="icon" aria-label="Voltar" disabled={saving} onClick={() => { setFeedback(''); editing ? setEditing(null) : back() }}><ArrowLeft /></button>
      <h1>{editing ? labels[editing] : 'Configurações'}</h1></header>
    <div className="scroll settings" key={editing}>
      {!editing && <>
        <h2>Conexões</h2>
        <div className="row"><Radio size={18} className="green" />WebTorrent · P2P<small>Principal</small></div>
        <p>Se a conexão direta falhar, o FastDrop pedirá sua confirmação antes de enviar uma cópia à nuvem.</p>
        <div className="row"><label htmlFor="fallback">Alternativa</label>
          <select id="fallback" disabled={saving} value={data.fallback ?? ''} onChange={e => run(() => api.preferences({ fallback: (e.target.value || null) as AvailableProviders | null }))}>
            <option value="">Nenhuma</option>
            {providers.map(p => <option key={p} value={p} disabled={!configured(p, data)}>{labels[p]}</option>)}
          </select>{data.fallback === '0x0' && <FreeWarning />}
        </div>
        {providers.map(p => p === '0x0' ? <div key={p} className="row">0x0.st <FreeWarning /><small>Sem conta</small></div> :
          <button key={p} className="row" disabled={saving} onClick={() => { setEditing(p); setFeedback('') }}>{labels[p]}<small>{configured(p, data) ? 'Configurado' : 'Configurar'}</small><ChevronRight size={16} /></button>)}
        <h2>Geral</h2>
        {(['autoCopy', 'autoStart'] as const).map(key => <label className="row" key={key}>
          {key === 'autoCopy' ? 'Copiar link automaticamente' : 'Iniciar com o sistema'}
          <input type="checkbox" role="switch" disabled={saving} checked={data[key]} onChange={() => run(() => api.preferences({ [key]: !data[key] }))} />
        </label>)}
        <div className="row">Versão {data.version}<button className="secondary" onClick={check}>{install ? 'Reiniciar e atualizar' : 'Verificar'}</button></div>
        {update && <p>{update}</p>}
        <button className="text" onClick={() => { if (confirm('Sair e interromper todos os envios locais?')) api.quit() }}><Power size={15} /> Sair do FastDrop</button>
      </>}
      {editing === 'googledrive' && (data.drive ? <>
        <p>Google Drive conectado. Desconectar remove a autorização salva neste dispositivo.</p>
        <button disabled={saving} className="secondary" onClick={() => run(() => api.drive(null))}>Desconectar</button>
      </> : <form onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        void run(() => api.drive({ clientId: String(form.get('id')).trim(), clientSecret: String(form.get('secret')).trim() }))
      }}>
        <p>Ative a API do Google Drive no Google Cloud e crie um cliente OAuth para computador. O navegador abrirá para autorizar o FastDrop.</p>
        {data.hasCredentials && <p>Deixe os dois campos vazios para usar as credenciais já configuradas.</p>}
        <label>Client ID<input name="id" required={!data.hasCredentials} /></label>
        <label>Client secret<input name="secret" type="password" required={!data.hasCredentials} /></label>
        <button className="primary" disabled={saving}>{saving ? 'Aguardando autorização…' : 'Conectar Google Drive'}</button>
      </form>)}
      {editing && editing.startsWith('s3_') && <form onSubmit={e => {
        e.preventDefault(); saveS3(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter?.id === 'test')
      }}>
        <p>Use um bucket com leitura pública. As chaves S3 são salvas na configuração local deste computador.</p>
        {supabase ? <label>Identificador do projeto<input name="projectId" defaultValue={data.s3Supabase?.projectId} required /></label> :
          <label>Endpoint HTTPS<input name="endpoint" type="url" defaultValue={data.s3Generic?.endpoint} required /></label>}
        <label>Região<input name="region" defaultValue={cfg?.region || 'us-east-1'} required /></label>
        <label>Bucket<input name="bucket" defaultValue={cfg?.bucket} required /></label>
        <label>Chave de acesso<input name="accessKeyId" defaultValue={cfg?.accessKeyId} required /></label>
        <label>Chave secreta<input name="secretAccessKey" type="password" defaultValue={cfg?.secretAccessKey} required /></label>
        <label>URL pública base (opcional)<input name="publicUrlBase" type="url" defaultValue={cfg?.publicUrlBase} /></label>
        {!supabase && <label className="row">Usar caminho do bucket<input type="checkbox" name="forcePathStyle" defaultChecked={data.s3Generic?.forcePathStyle ?? true} /></label>}
        <div className="actions"><button className="secondary" id="test" disabled={saving}>Testar conexão</button><button className="primary" disabled={saving}>Salvar</button></div>
      </form>}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  </>
}
