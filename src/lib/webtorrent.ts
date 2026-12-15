// Chromium in Electron 37 predates the Uint8Array codecs used by WebTorrent 3.
import 'core-js/modules/es.uint8-array.to-base64.js'
import 'core-js/modules/es.uint8-array.to-hex.js'
import 'core-js/modules/es.uint8-array.from-hex.js'
export { default } from 'webtorrent/dist/webtorrent.min.js'
