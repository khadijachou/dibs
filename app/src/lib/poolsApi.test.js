// The live pool list (lib/poolsApi.js): one fetch per session, a 6 s timeout, a 60 s failure cache, and the small copy
// saved without logos. From 2.1.8 it never rejects: a failure resolves to the checked pools all marked 'unknown', so the
// picker and the Change button still work offline. Driven by a fake global.fetch and a fake window.localStorage.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { loadPools, seenPool, poolDownSeenToday, markPoolDownSeen, _resetPoolsCache } from './poolsApi.js'
import { CHECKED, sameAddress } from './pools.js'

const GARUDA = 'NQ15 HNAH YRVH DFVM YHAG BSXG 0QHK KA0Q XDR7'
const SIAM = 'NQ38 VK34 DRBL S3CN M9KM 8UJN 9JY2 2KFN VQQH'

const entry = (address, over = {}) => ({
  address, name: '', fee: 0.05, payoutType: 'restake', payoutSchedule: 'Every 12 hours',
  isListed: true, score: { dataStatus: 'current' }, logo: 'data:image/png;base64,AAAA', ...over,
})

function fakeWindow() {
  const m = new Map()
  global.window = { localStorage: {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  } }
  return m
}

// A fetch that counts calls and returns a JSON body.
function okFetch(body, counter) {
  return async () => { counter.n++; return { ok: true, status: 200, json: async () => body } }
}

const statusOf = (pools, addr) => pools.find((p) => sameAddress(p.address, addr))?.status

beforeEach(() => { _resetPoolsCache(); fakeWindow() })

test('success: returns all checked pools in the fixed order, the listed ones active', async () => {
  const counter = { n: 0 }
  global.fetch = okFetch([entry(SIAM, { payoutSchedule: 'Every 3 hours', fee: 0.03 }), entry(GARUDA)], counter)
  const pools = await loadPools()
  assert.deepEqual(pools.map((p) => p.address), CHECKED.map((p) => p.address))
  assert.equal(statusOf(pools, GARUDA), 'active')
  assert.equal(statusOf(pools, SIAM), 'active')
  assert.equal(statusOf(pools, CHECKED[4].address), 'unknown') // not in the reply
  assert.equal(statusOf(pools, CHECKED[5].address), 'unknown') // NimiqCafe, also not in the reply
  assert.equal(counter.n, 1)
})

test('only one call for two callers (shared promise and session cache)', async () => {
  const counter = { n: 0 }
  global.fetch = okFetch([entry(GARUDA)], counter)
  const [a, b] = await Promise.all([loadPools(), loadPools()])
  assert.equal(a, b)
  const c = await loadPools() // after settle: still cached
  assert.equal(c, a)
  assert.equal(counter.n, 1)
})

test('the saved copy has fee and hours but no logo', async () => {
  const counter = { n: 0 }
  global.fetch = okFetch([entry(GARUDA), entry(SIAM, { payoutSchedule: 'Every 3 hours', fee: 0.03 })], counter)
  await loadPools()
  const seen = seenPool(SIAM)
  assert.deepEqual(seen, { address: SIAM, fee: 0.03, hours: 3 })
  assert.ok(!('logo' in seen))
  const raw = JSON.parse(global.window.localStorage.getItem('dibs.poolsSeen'))
  assert.ok(raw.pools.every((p) => !('logo' in p)))
})

test('a malformed body yields the checked pools, all unknown (pickable never throws on junk)', async () => {
  const counter = { n: 0 }
  global.fetch = okFetch({ nope: true }, counter)
  const pools = await loadPools()
  assert.equal(pools.length, CHECKED.length)
  assert.ok(pools.every((p) => p.status === 'unknown' && p.pickable === true))
})

test('a body with only two of the checked pools lists those two as active and the rest unknown', async () => {
  const counter = { n: 0 }
  const MINT = 'NQ53 M1NT S3JD TAGM CBTK 01PX YD3U B1DE GYHB'
  global.fetch = okFetch([entry(MINT, { payoutSchedule: 'Every 3 hours' }), entry(SIAM, { payoutSchedule: 'Every 3 hours', fee: 0.03 })], counter)
  const pools = await loadPools()
  assert.equal(pools.length, CHECKED.length)
  assert.equal(statusOf(pools, MINT), 'active')
  assert.equal(statusOf(pools, SIAM), 'active')
  assert.equal(statusOf(pools, GARUDA), 'unknown')
})

test('a timeout (abort) resolves to all-unknown pools, and the failure is cached for 60 s (no second call)', async () => {
  const counter = { n: 0 }
  global.fetch = async (_url, { signal }) => {
    counter.n++
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e) })
    })
  }
  const first = await loadPools()
  assert.ok(first.every((p) => p.status === 'unknown' && p.pickable === true))
  const second = await loadPools() // within 60 s: served from the failure cache, not a new request
  assert.ok(second.every((p) => p.status === 'unknown'))
  assert.equal(counter.n, 1)
})

test('an HTTP error resolves to all-unknown pools (never rejects)', async () => {
  global.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) })
  const pools = await loadPools()
  assert.equal(pools.length, CHECKED.length)
  assert.ok(pools.every((p) => p.status === 'unknown'))
})

test('the pool-down notice is remembered once per day per pool', () => {
  assert.equal(poolDownSeenToday(GARUDA), false)
  markPoolDownSeen(GARUDA)
  assert.equal(poolDownSeenToday(GARUDA), true)
  assert.equal(poolDownSeenToday(SIAM), false) // a different pool is not covered by Garuda's stamp
})
