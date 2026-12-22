// The Catalog screen shows a quiet "couldn't load all the brands" notice with a retry when the server could not be
// reached, so the user is not left with the three-value Steam fallback and no explanation. The notice's condition is
// catalogLoaded() && !catalogFromServer(); a successful retry brings the server list and clears it.
// Driven by a fake global.fetch (the catalogue goes through lib/api.js -> fetch).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalog, refreshCatalog, catalogLoaded, catalogFromServer, getCatalog, subscribeCatalog, catalogState, _resetCatalog } from './catalog.js'

const SERVER_LIST = [
  { id: 'netflix-25', name: 'Netflix gift card', detail: '25 USD', faceValue: '25', usd: 25, icon: 'play', shopUrl: 'https://www.bitrefill.com/netflix-usa/', live: true, inStock: true, region: 'USA', currency: 'USD' },
]

const downFetch = () => { const e = new Error('offline'); return Promise.reject(e) }
const okFetch = () => Promise.resolve({ ok: true, status: 200, json: async () => SERVER_LIST })

beforeEach(() => { _resetCatalog() })

test('server unreachable: loaded but not from the server, so the notice shows', async () => {
  global.fetch = downFetch
  assert.equal(catalogLoaded(), false) // before any load, no notice (nothing on screen yet)
  await loadCatalog()
  assert.equal(catalogLoaded(), true)
  assert.equal(catalogFromServer(), false)
  assert.ok(catalogLoaded() && !catalogFromServer(), 'notice shows: loaded and not from the server')
  // The fallback is the three Steam values, nothing else.
  assert.deepEqual([...new Set(getCatalog().map((i) => i.name))], ['Steam gift card'])
})

test('a successful retry brings the server list and clears the notice', async () => {
  global.fetch = downFetch
  await loadCatalog()
  assert.ok(catalogLoaded() && !catalogFromServer(), 'notice showing before the retry')
  global.fetch = okFetch
  await refreshCatalog()
  assert.equal(catalogFromServer(), true)
  assert.ok(!(catalogLoaded() && !catalogFromServer()), 'notice cleared after the retry')
  assert.ok(getCatalog().some((i) => i.name === 'Netflix gift card'), 'the server list is now in use')
})

test('server reachable on first load: no notice', async () => {
  global.fetch = okFetch
  await loadCatalog()
  assert.equal(catalogLoaded(), true)
  assert.equal(catalogFromServer(), true)
  assert.ok(!(catalogLoaded() && !catalogFromServer()), 'no notice when the catalogue came from the server')
})

// 2.1.3: the catalogue loads after Home is fresh, so screens subscribe (useCatalogReady) to re-render when it lands.
test('the signal fires once when the catalogue loads from the server', async () => {
  global.fetch = okFetch
  let calls = 0
  const off = subscribeCatalog(() => { calls++ })
  assert.deepEqual(catalogState(), { loaded: false, fromServer: false })
  await loadCatalog()
  assert.equal(calls, 1, 'subscribers are notified on success')
  assert.deepEqual(catalogState(), { loaded: true, fromServer: true })
  off()
})

test('the signal fires on failure too (loaded, not from the server)', async () => {
  global.fetch = downFetch
  let calls = 0
  const off = subscribeCatalog(() => { calls++ })
  await loadCatalog()
  assert.equal(calls, 1, 'subscribers are notified even when the server is down')
  assert.deepEqual(catalogState(), { loaded: true, fromServer: false })
  off()
})

test('catalogState keeps a stable reference until loaded or fromServer changes', async () => {
  global.fetch = okFetch
  const before = catalogState()
  await loadCatalog()
  const after = catalogState()
  assert.notEqual(before, after, 'a new object once it changes')
  await loadCatalog() // already loaded: no change
  assert.equal(catalogState(), after, 'same reference when nothing changed (useSyncExternalStore safe)')
})

test('refreshCatalog notifies and never drops loaded back to false mid-view', async () => {
  global.fetch = downFetch
  await loadCatalog() // loaded, fallback only
  let calls = 0
  const off = subscribeCatalog(() => { calls++ })
  global.fetch = okFetch
  await refreshCatalog()
  assert.equal(calls, 1, 'the retry notifies when it resolves')
  assert.equal(catalogState().loaded, true, 'loaded stays true throughout the refresh')
  assert.equal(catalogState().fromServer, true)
  off()
})

test('unsubscribe stops notifications', async () => {
  global.fetch = okFetch
  let calls = 0
  const off = subscribeCatalog(() => { calls++ })
  off()
  await loadCatalog()
  assert.equal(calls, 0, 'a removed subscriber is never called')
})
