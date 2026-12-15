import test from 'node:test'
import assert from 'node:assert/strict'
import { withUploadStream } from '../src/lib/upload.ts'

test('failed file reads reject the upload and abort the pending Drive request', async () => {
  let signal
  await assert.rejects(withUploadStream(new URL('./not-present', import.meta.url), (body, abort) => {
    signal = abort
    body.resume()
    return new Promise(() => {})
  }), {code: 'ENOENT'})
  assert.equal(signal.aborted, true)
})
