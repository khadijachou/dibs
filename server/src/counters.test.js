// Exact daily order counters (stats foundation). Memory mode (no Upstash) is used, so nothing touches disk or a server.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bump, read, enumerateDays, dayUTC, durable, ORDER_FIELDS } from './counters.js'

test('tests run in memory mode (no Upstash), never on Render disk', () => {
  assert.equal(durable, false)
})

test('enumerateDays: inclusive range, rejects bad dates, order and ranges over 400 days', () => {
  assert.deepEqual(enumerateDays('2026-12-18', '2026-12-20'), ['2026-12-18', '2026-12-19', '2026-12-20'])
  assert.equal(enumerateDays('2026-12-20', '2026-12-20').length, 1)
  assert.equal(enumerateDays('2026-13-01', '2026-12-20'), null) // not a real month
  assert.equal(enumerateDays('bad', '2026-12-20'), null)
  assert.equal(enumerateDays('2026-12-20', '2026-12-18'), null) // from after to
  assert.equal(enumerateDays('2025-01-01', '2026-12-31'), null) // > 400 days
})

test('bump adds integers, ignores unknown fields, non-integers and zero', async () => {
  const day = dayUTC()
  bump({ created: 2, delivered: 1 }, day)
  bump({ created: 3 }, day)
  bump({ nope: 5, usd_cents_delivered: 2.5, delivered: 0 }, day) // unknown, float, zero: all ignored
  bump({ usd_cents_delivered: 4999 }, day)
  const out = await read(day, day)
  assert.equal(out[day].created, 5)
  assert.equal(out[day].delivered, 1)
  assert.equal(out[day].usd_cents_delivered, 4999)
  assert.equal('nope' in out[day], false)
})

test('read fills every field with 0 and merges catalog_fallback from stats.js', async () => {
  const day = '2026-06-01'
  const out = await read(day, day, { [day]: 7 })
  assert.deepEqual(Object.keys(out[day]).sort(), [...ORDER_FIELDS].sort())
  for (const f of ORDER_FIELDS) if (f !== 'catalog_fallback') assert.equal(out[day][f], 0)
  assert.equal(out[day].catalog_fallback, 7) // merged in from the fallback map
})

test('read rejects a bad or too-wide range with null', async () => {
  assert.equal(await read('bad', '2026-12-20'), null)
  assert.equal(await read('2025-01-01', '2026-12-31'), null)
})

test('bump never throws, even when a durable write fails (fire and forget)', async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'x'
  const origFetch = global.fetch
  global.fetch = () => Promise.reject(new Error('network down'))
  try {
    const mod = await import('./counters.js?durablefail') // a fresh instance that sees the env as durable
    assert.equal(mod.durable, true)
    assert.doesNotThrow(() => mod.bump({ created: 1 })) // the rejection is swallowed, the caller is never affected
    await new Promise((r) => setTimeout(r, 20)) // let the swallowed rejection settle
  } finally {
    global.fetch = origFetch
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
  }
})

test('admin counters route: 401 without key, 400 on bad range, 200 shape with the key', async () => {
  process.env.ADMIN_KEY = 'test-admin-key'
  const { app } = await import('./index.js')
  const day = '2026-03-15' // a day no other test touches (the in-memory map is shared across this file)
  bump({ created: 4, delivered: 2 }, day)

  const noKey = await app.request(`/api/admin/counters?from=${day}&to=${day}`)
  assert.equal(noKey.status, 401)
  assert.equal((await noKey.text()).length, 0) // no detail in the body

  const wrong = await app.request(`/api/admin/counters?from=${day}&to=${day}`, { headers: { 'x-admin-key': 'nope' } })
  assert.equal(wrong.status, 401)

  const badRange = await app.request('/api/admin/counters?from=2025-01-01&to=2026-12-31', { headers: { 'x-admin-key': 'test-admin-key' } })
  assert.equal(badRange.status, 400)

  const ok = await app.request(`/api/admin/counters?from=${day}&to=${day}`, { headers: { 'x-admin-key': 'test-admin-key' } })
  assert.equal(ok.status, 200)
  const body = await ok.json()
  assert.equal(body.days[day].created, 4)
  assert.equal(body.days[day].delivered, 2)
  assert.deepEqual(Object.keys(body.days[day]).sort(), [...ORDER_FIELDS].sort())
  delete process.env.ADMIN_KEY
})
