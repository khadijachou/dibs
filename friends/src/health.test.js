// GET /v1/health (v1.9.5): keeps ok/store/version, adds storeOk (a real store read) and lastSweepAgeSec. A dead store
// answers 503 with ok:false so the uptime monitor notices. No auth, no secret, no user data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryStore } from './store.js'
import { makeApp, VERSION } from './index.js'

const EXPECTED_KEYS = ['lastSweepAgeSec', 'ok', 'store', 'storeOk', 'version']

test('health: ok, store, version, storeOk true, lastSweepAgeSec null before any sweep', async () => {
  const app = makeApp(createMemoryStore(), {})
  const res = await app.request('/v1/health')
  assert.equal(res.status, 200)
  const b = await res.json()
  assert.equal(b.ok, true)
  assert.equal(b.store, 'memory')
  assert.equal(b.version, VERSION)
  assert.equal(b.storeOk, true)
  assert.equal(b.lastSweepAgeSec, null)
  // Exactly these fields: no secret, no user data, no counts of users.
  assert.deepEqual(Object.keys(b).sort(), EXPECTED_KEYS)
})

test('health: after a sweep, lastSweepAgeSec is a number >= 0', async () => {
  const app = makeApp(createMemoryStore(), {})
  await app.runSweep()
  const b = await (await app.request('/v1/health')).json()
  assert.equal(typeof b.lastSweepAgeSec, 'number')
  assert.ok(b.lastSweepAgeSec >= 0)
})

test('health: a dead store answers 503 with ok:false and storeOk:false', async () => {
  const dead = {
    kind: 'memory',
    get: async () => { throw new Error('store down') },
    set: async () => {}, del: async () => {}, setIfAbsent: async () => false, expire: async () => {},
    sadd: async () => {}, srem: async () => {}, smembers: async () => [], sismember: async () => false,
  }
  const app = makeApp(dead, {})
  const res = await app.request('/v1/health')
  assert.equal(res.status, 503)
  const b = await res.json()
  assert.equal(b.ok, false)
  assert.equal(b.storeOk, false)
  assert.deepEqual(Object.keys(b).sort(), EXPECTED_KEYS)
})
