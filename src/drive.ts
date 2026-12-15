import { safeStorage, shell } from 'electron'
import { google } from 'googleapis'
import { CodeChallengeMethod } from 'google-auth-library'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { withUploadStream } from './lib/upload'
import { basename } from 'node:path'
import type { GoogleCredentials } from './interfaces/types'

function checkKeyring() {
  if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
    throw new Error('Ative o armazenamento seguro do sistema para conectar o Drive.')
  }
}

export async function connectDrive({ clientId, clientSecret }: GoogleCredentials) {
  checkKeyring()
  const state = randomBytes(32).toString('hex')
  const auth = new google.auth.OAuth2(clientId, clientSecret)
  const { codeVerifier, codeChallenge } = await auth.generateCodeVerifierAsync()
  const server = createServer()
  let timer: NodeJS.Timeout | undefined
  try {
    const { code, redirect_uri } = await new Promise<{ code: string, redirect_uri: string }>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Autorização expirada.')), 180000)
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        if (!address || typeof address === 'string') return reject(new Error('Porta indisponível.'))
        const redirect_uri = `http://127.0.0.1:${address.port}/`
        server.on('request', (req, res) => {
          const url = new URL(req.url ?? '/', redirect_uri)
          if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
            res.writeHead(400).end()
            return
          }
          const code = url.searchParams.get('code')
          res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end('Volte ao FastDrop para conferir a conexão. Você pode fechar esta aba.')
          if (code) resolve({ code, redirect_uri })
          else reject(new Error('Autorização cancelada.'))
        })
        const url = auth.generateAuthUrl({
          scope: ['https://www.googleapis.com/auth/drive.file'], access_type: 'offline', prompt: 'consent',
          state, redirect_uri, code_challenge: codeChallenge, code_challenge_method: CodeChallengeMethod.S256
        })
        shell.openExternal(url).catch(reject)
      })
    })
    const { tokens } = await auth.getToken({ code, redirect_uri, codeVerifier })
    if (!tokens.refresh_token) throw new Error('Sem autorização para acesso offline.')
    return safeStorage.encryptString(JSON.stringify({ clientId, clientSecret, refreshToken: tokens.refresh_token })).toString('base64')
  } finally {
    clearTimeout(timer)
    server.close()
  }
}

export async function uploadDrive(path: string, encrypted?: string | null) {
  checkKeyring()
  if (!encrypted) throw new Error('Conecte o Google Drive.')
  const account = JSON.parse(safeStorage.decryptString(Buffer.from(encrypted, 'base64')))
  const auth = new google.auth.OAuth2(account.clientId, account.clientSecret)
  auth.setCredentials({ refresh_token: account.refreshToken })
  const drive = google.drive({ version: 'v3', auth })
  const { data } = await withUploadStream(path, (body, signal) => drive.files.create({
    requestBody: { name: basename(path) }, media: { body }, fields: 'id,webViewLink'
  }, { signal }))
  if (!data.id || !data.webViewLink) throw new Error('O Drive não retornou o link.')
  await drive.permissions.create({ fileId: data.id, requestBody: { role: 'reader', type: 'anyone', allowFileDiscovery: false } })
  return data.webViewLink
}
