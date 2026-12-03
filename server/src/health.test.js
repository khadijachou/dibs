// GET /api/health (v1.9.5): for the uptime monitor. Keeps ok and bitrefill, adds catalog (number of listed items),
// pricesAgeSec (seconds since the last successful price refresh, or null) and version. No secret, no user data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { app, VERSION } from './index.js'

const EXPECTED_KEYS = ['bitrefill', 'catalog', 'ok', 'pricesAgeSec', 'version']

test('health: ok, bitrefill, catalog count, pricesAgeSec and version; exactly those fields', async () => {
  const res = await app.request('/api/health')
  assert.equal(res.status, 200)
  const b = await res.json()
  assert.equal(b.ok, true)
  assert.equal(typeof b.bitrefill, 'boolean')
  assert.equal(typeof b.catalog, 'number')
  assert.ok(b.catalog >= 0)
  assert.ok(b.pricesAgeSec === null || (typeof b.pricesAgeSec === 'number' && b.pricesAgeSec >= 0))
  assert.equal(b.version, VERSION)
  // Exactly these keys: no secret, no user data, no counts of users.
  assert.deepEqual(Object.keys(b).sort(), EXPECTED_KEYS)
})
