import test from 'node:test'
import { decode } from 'magnet-uri'
import assert from 'node:assert/strict'
import { shareLink, parseShare, trackers } from '../src/lib/share.ts'

const hash = 'a1'.repeat(20)
const base = 'https://fdrop.kore.rest/receiver'

test('link keeps magnet out of HTTP and preserves special characters', () => {
  const link = shareLink(hash, 'a & ç+#.png')
  assert.ok(link.startsWith(base + '#magnet='))
  const parsed = parseShare(link)
  assert.equal(parsed.name, 'a & ç+#.png')
  // WebTorrent's magnet-uri reads xt literally, unlike URLSearchParams.
  assert.equal(decode(parsed.magnet).infoHash, hash)
  assert.equal(new URL(parsed.magnet).searchParams.get('xt'), 'urn:btih:' + hash)
  assert.deepEqual(new URL(parsed.magnet).searchParams.getAll('tr'), trackers)
})

test('legacy query strips external sources, trackers and peers', () => {
  const magnet = `magnet:?xt=urn:btih:${hash}&dn=test&tr=wss://bad.invalid&ws=https://bad.invalid&xs=http://bad.invalid&x.pe=bad.invalid`
  const parsed = parseShare(`${base}?magnet=${encodeURIComponent(magnet)}`)
  assert.equal(parsed.name, 'test')
  assert.ok(!parsed.magnet.includes('bad.invalid'))
})

test('reject malformed or ambiguous magnet before connecting', () => {
  for (const value of ['', 'bad', 'magnet:?xt=urn:btih:dead', `magnet:?xt=urn:btih:${hash}&xt=urn:btih:${hash}`]) {
    assert.equal(parseShare(base + '?magnet=' + encodeURIComponent(value)), null)
  }
})
