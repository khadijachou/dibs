// Exact daily Friends counters (stats foundation). Memory mode (no Upstash) is used, so nothing touches disk or a server.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryStore } from './store.js'
import { makeApp } from './index.js'
import { bump, read, enumerateDays, dayUTC, durable, STAT_FIELDS } from './counters.js'

test('tests run in memory mode (no Upstash), never on Render disk', () => {
  assert.equal(durable, false)
})

test('enumerateDays: inclusive range, rejects bad dates, order and ranges over 400 days', () => {
  assert.deepEqual(enumerateDays('2026-12-18', '2026-12-19'), ['2026-12-18', '2026-12-19'])
  assert.equal(enumerateDays('bad', '2026-12-19'), null)
  assert.equal(enumerateDays('2026-12-20', '2026-12-18'), null)
  assert.equal(enumerateDays('2025-01-01', '2026-12-31'), null)
})

test('bump adds integers, ignores unknown fields, non-integers and zero; read fills every field with 0', async () => {
  const day = dayUTC()
  bump({ registered: 1, gifts_sent: 2 }, day)
  bump({ gifts_sent: 1, nope: 9, wishlist_adds: 1.5, board_joins: 0 }, day)
  const out = await read(day, day)
  assert.equal(out[day].registered, 1)
  assert.equal(out[day].gifts_sent, 3)
  assert.deepEqual(Object.keys(out[day]).sort(), [...STAT_FIELDS].sort())
  assert.equal(out[day].board_joins, 0)
  assert.equal('nope' in out[day], false)
})

test('bump never throws, even when a durable write fails (fire and forget)', async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'x'
  const origFetch = global.fetch
  global.fetch = () => Promise.reject(new Error('network down'))
  try {
    const mod = await import('./counters.js?durablefail')
    assert.equal(mod.durable, true)
    assert.doesNotThrow(() => mod.bump({ registered: 1 }))
    await new Promise((r) => setTimeout(r, 20))
  } finally {
    global.fetch = origFetch
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
  }
})

test('admin counters route: 404 without FRIENDS_ADMIN_KEY set', async () => {
  const app = makeApp(createMemoryStore(), {}) // no FRIENDS_ADMIN_KEY in env: the route does not exist
  const res = await app.request('/v1/admin/counters?from=2026-12-20&to=2026-12-20')
  assert.equal(res.status, 404)
})

test('admin counters route: 401 wrong key, 400 bad range, 200 shape with the key', async () => {
  const app = makeApp(createMemoryStore(), { FRIENDS_ADMIN_KEY: 'test-friends-key' })
  const day = '2026-03-15' // a day no other test touches (the in-memory map is shared across this file)
  bump({ registered: 2, gifts_opened: 1 }, day)

  const noKey = await app.request(`/v1/admin/counters?from=${day}&to=${day}`)
  assert.equal(noKey.status, 401)
  assert.equal((await noKey.text()).length, 0) // no detail in the body

  const wrong = await app.request(`/v1/admin/counters?from=${day}&to=${day}`, { headers: { 'x-admin-key': 'nope' } })
  assert.equal(wrong.status, 401)

  const badRange = await app.request('/v1/admin/counters?from=2025-01-01&to=2026-12-31', { headers: { 'x-admin-key': 'test-friends-key' } })
  assert.equal(badRange.status, 400)

  const ok = await app.request(`/v1/admin/counters?from=${day}&to=${day}`, { headers: { 'x-admin-key': 'test-friends-key' } })
  assert.equal(ok.status, 200)
  const body = await ok.json()
  assert.equal(body.days[day].registered, 2)
  assert.equal(body.days[day].gifts_opened, 1)
  assert.deepEqual(Object.keys(body.days[day]).sort(), [...STAT_FIELDS].sort())
})
