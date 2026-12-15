import { createReadStream, type ReadStream } from 'node:fs'

// The Drive multipart encoder pipes the source without forwarding read errors.
export async function withUploadStream<T>(path: string | URL, upload: (body: ReadStream, signal: AbortSignal) => Promise<T>) {
  const body = createReadStream(path)
  const controller = new AbortController()
  const failed = new Promise<never>((_, reject) => {
    body.once('error', error => {
      reject(error)
      controller.abort()
    })
  })
  try { return await Promise.race([failed, upload(body, controller.signal)]) }
  finally { body.destroy() }
}
