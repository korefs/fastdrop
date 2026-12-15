import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restoreTransfer, replaceShare } from '../src/lib/transfers.ts'

const active = { path: '/test', name: 'test', state: 'active', url: 'https://fdrop.kore.rest/receiver#magnet=secret' }
test('restart clears P2P links and restores previous cloud history', () => {
  assert.equal(restoreTransfer(active).url, undefined)
  assert.equal(restoreTransfer(active).state, 'stopped')
  const old = { ...active, state: 'success', url: 'https://0x0.st/example' }
  assert.equal(restoreTransfer(old).url, old.url)
  assert.equal(restoreTransfer({ ...active, state: 'uploading' }).url, undefined)
})
test('failed fallback leaves local sharing online', async () => {
  let stopped = false
  await assert.rejects(replaceShare(async () => { throw Error('offline') }, () => { stopped = true }), /offline/)
  assert.equal(stopped, false)
})
test('stop only after cloud provided a working link', async () => {
  const events = []
  const url = await replaceShare(async () => { events.push('upload'); return 'https://example.com/file' }, () => events.push('stop'))
  assert.equal(url, 'https://example.com/file')
  assert.deepEqual(events, ['upload', 'stop'])
  await assert.rejects(replaceShare(async () => 'error', () => events.push('stop')))
  assert.equal(events.length, 2)
})
