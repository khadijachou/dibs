import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// Map-backed localStorage stand-in (the cache lives under dibs.payouts).
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}

const {
  normalizeTx, isPayout, poolOf, buildList, ledgerHashesOf, foldByDay, rollingSum, last7, last30,
  total, count, biggest, sinceLastVisit, runningTotal, formatAmount, demoRawTransactions,
  cachedPayouts, refreshPayouts, primeOnce, _resetPayoutsForTest, CAP,
} = await import('./payouts.js')
const { CHECKED } = await import('./pools.js')

const GARUDA = CHECKED[0].address // Garuda Pool
const MINT = CHECKED[1].address // Mint Pool
const STAKER = 'NQ20 TEST STAK ER00 0000 0000 0000 0000 0001'
const FUNDED = 'NQ80 TEST FUND ED00 0000 0000 0000 0000 0002' // the user's other shared address
const OTHER = 'NQ33 SOME ONEE LSE0 0000 0000 0000 0000 0003'

const raw = (over = {}) => ({ hash: 'h1', from: GARUDA, value: 12_30000, timestamp: 1_700_000_000_000, blockNumber: 4_200_000, ...over })
const ctx = (over = {}) => ({ own: [FUNDED, STAKER], stakers: [STAKER], ledger: [], ...over })

beforeEach(() => { store.clear(); _resetPayoutsForTest() })

test('normalizeTx maps the node shape, luna -> NIM', () => {
  const p = normalizeTx(raw(), STAKER)
  assert.equal(p.tx, 'h1')
  assert.equal(p.from, GARUDA)
  assert.equal(p.nim, 12.3)
  assert.equal(p.at, 1_700_000_000_000)
  assert.equal(p.staker, STAKER)
})

test('normalizeTx scales a seconds timestamp to ms and reads alternate field names', () => {
  const p = normalizeTx({ transactionHash: 'h9', sender: OTHER, amount: 5_00000, time: 1_700_000_000, block: 7 }, STAKER)
  assert.equal(p.tx, 'h9')
  assert.equal(p.from, OTHER)
  assert.equal(p.nim, 5)
  assert.equal(p.at, 1_700_000_000_000)
  assert.equal(p.block, 7)
})

test('isPayout: a pool add-stake for the user is a payout', () => {
  assert.equal(isPayout(normalizeTx(raw(), STAKER), ctx()), true)
})

test('isPayout rejects the user\'s own stake-adds (sender is a shared address)', () => {
  assert.equal(isPayout(normalizeTx(raw({ from: FUNDED }), STAKER), ctx()), false)
  assert.equal(isPayout(normalizeTx(raw({ from: STAKER }), STAKER), ctx()), false)
})

test('isPayout rejects a hash already in the Dibs ledger', () => {
  assert.equal(isPayout(normalizeTx(raw({ hash: 'dep1' }), STAKER), ctx({ ledger: ['dep1'] })), false)
  assert.equal(isPayout(normalizeTx(raw({ hash: 'dep1' }), STAKER), ctx({ ledger: new Set(['dep1']) })), false)
})

test('isPayout rejects a stake-add for an address that is not the user\'s staker, and zero value', () => {
  assert.equal(isPayout(normalizeTx(raw(), OTHER), ctx()), false)
  assert.equal(isPayout(normalizeTx(raw({ value: 0 }), STAKER), ctx()), false)
})

test('isPayout address matching ignores spacing and case', () => {
  const spaced = { own: [FUNDED.toLowerCase().replace(/\s+/g, '')], stakers: [STAKER.toLowerCase()], ledger: [] }
  assert.equal(isPayout(normalizeTx(raw(), STAKER), spaced), true)
  assert.equal(isPayout(normalizeTx(raw({ from: FUNDED }), STAKER), spaced), false)
})

test('poolOf names a checked pool from its sender, null otherwise', () => {
  assert.equal(poolOf(GARUDA), 'Garuda Pool')
  assert.equal(poolOf(MINT), 'Mint Pool')
  assert.equal(poolOf(OTHER), null)
  assert.equal(poolOf(''), null)
})

test('buildList keeps payouts, names the pool, newest first, deduped by hash', () => {
  const byStaker = [
    { staker: STAKER, txs: [
      raw({ hash: 'a', timestamp: 2000 }),
      raw({ hash: 'b', timestamp: 3000, from: MINT }),
      raw({ hash: 'self', from: FUNDED, timestamp: 2500 }), // own: dropped
      raw({ hash: 'a', timestamp: 2000 }), // duplicate hash
    ] },
    { staker: STAKER, txs: [raw({ hash: 'b', timestamp: 3000 })] }, // same hash from another address: once
  ]
  const list = buildList(byStaker, ctx())
  assert.deepEqual(list.map((p) => p.tx), ['b', 'a'])
  assert.deepEqual(list.map((p) => p.pool), ['Mint Pool', 'Garuda Pool'])
})

test('buildList caps at the last 400 payouts, newest first', () => {
  const txs = Array.from({ length: CAP + 5 }, (_, i) => raw({ hash: `h${i}`, timestamp: 1000 + i }))
  const list = buildList([{ staker: STAKER, txs }], ctx())
  assert.equal(list.length, CAP)
  assert.equal(list[0].tx, `h${CAP + 4}`) // newest kept
  assert.ok(list.every((p, i) => i === 0 || list[i - 1].at >= p.at))
})

test('ledgerHashesOf gathers deposit, unlock and purchase hashes (string or object)', () => {
  const goals = [
    { deposits: [{ tx: 'dep1' }, { tx: { hash: 'dep2' } }, { kind: 'move' }], unlockSteps: [{ tx: 'unl1' }] },
    { deposits: [], payment: { hash: 'pay1' } },
  ]
  const set = ledgerHashesOf(goals)
  assert.deepEqual([...set].sort(), ['dep1', 'dep2', 'pay1', 'unl1'])
})

test('foldByDay groups into local days, newest first', () => {
  const d = (y, m, day, h) => new Date(y, m, day, h, 16).getTime()
  const list = [
    { at: d(2026, 0, 2, 12), nim: 10 }, { at: d(2026, 0, 2, 0), nim: 5 },
    { at: d(2026, 0, 1, 12), nim: 7 },
  ]
  const days = foldByDay(list)
  assert.equal(days.length, 2)
  assert.deepEqual(days.map((e) => e.day), ['2026-01-02', '2026-01-01'])
  assert.deepEqual(days.map((e) => [e.nim, e.count]), [[15, 2], [7, 1]])
})

test('rolling sums over 7 and 30 days', () => {
  const now = 1_700_000_000_000
  const DAY = 864e5
  const list = [
    { at: now - 1 * DAY, nim: 3 }, { at: now - 8 * DAY, nim: 4 },
    { at: now - 20 * DAY, nim: 5 }, { at: now - 40 * DAY, nim: 6 },
  ]
  assert.equal(last7(list, now), 3)
  assert.equal(last30(list, now), 12)
  assert.equal(rollingSum(list, 7, now), 3)
})

test('total, count, biggest', () => {
  const list = [{ nim: 3, tx: 'a' }, { nim: 9, tx: 'b' }, { nim: 1, tx: 'c' }]
  assert.equal(total(list), 13)
  assert.equal(count(list), 3)
  assert.equal(biggest(list).tx, 'b')
  assert.equal(biggest([]), null)
})

test('sinceLastVisit returns payouts strictly after a time (empty when unknown)', () => {
  const list = [{ at: 300, nim: 1 }, { at: 200, nim: 1 }, { at: 100, nim: 1 }]
  assert.deepEqual(sinceLastVisit(list, 200).map((p) => p.at), [300])
  assert.deepEqual(sinceLastVisit(list, null), [])
})

test('runningTotal: last point equals the authoritative total', () => {
  const range = [{ at: 3, nim: 30 }, { at: 1, nim: 10 }, { at: 2, nim: 20 }]
  const pts = runningTotal(range, 100)
  assert.deepEqual(pts, [{ at: 1, total: 50 }, { at: 2, total: 70 }, { at: 3, total: 100 }])
  assert.equal(pts.at(-1).total, 100)
  assert.deepEqual(runningTotal([], 42), [])
})

test('formatAmount: one decimal under 100, none from 100 up, always signed', () => {
  assert.equal(formatAmount(12.34), '+12.3')
  assert.equal(formatAmount(5), '+5.0')
  assert.equal(formatAmount(99.4), '+99.4')
  assert.equal(formatAmount(100), '+100')
  assert.equal(formatAmount(1234.6), '+1235')
  assert.equal(formatAmount(0), '+0.0')
  assert.equal(formatAmount(NaN), '+0.0')
})

test('demoRawTransactions: ~40 payouts over 20 days from one pool, none in the future', () => {
  const now = new Date(2026, 5, 15, 18, 0).getTime() // mid-afternoon: both of today's slots are in the past
  const txs = demoRawTransactions('NQ12 ABCD EFGH JKLM NOPQ RSTU VWXY Z123 4567', now)
  assert.equal(txs.length, 40)
  assert.ok(txs.every((t) => t.from === GARUDA))
  assert.ok(txs.every((t) => t.timestamp <= now))
  const list = buildList([{ staker: 'NQ12 ABCD EFGH JKLM NOPQ RSTU VWXY Z123 4567', txs }],
    { own: ['NQ12 ABCD EFGH JKLM NOPQ RSTU VWXY Z123 4567'], stakers: ['NQ12 ABCD EFGH JKLM NOPQ RSTU VWXY Z123 4567'], ledger: [] })
  assert.equal(list.length, 40)
  assert.ok(list.every((p) => p.pool === 'Garuda Pool'))
  assert.equal(foldByDay(list).length, 20)
})

test('demoRawTransactions is deterministic for the same address and now', () => {
  const now = 1_765_000_000_000
  assert.deepEqual(demoRawTransactions(STAKER, now), demoRawTransactions(STAKER, now))
})

test('refreshPayouts writes the cache; cachedPayouts then returns it', async () => {
  const fetchTxs = async () => [raw({ hash: 'p1', timestamp: 2000 }), raw({ hash: 'p2', timestamp: 3000 })]
  assert.deepEqual(cachedPayouts(STAKER), { available: false, list: [], readAt: null })
  const r = await refreshPayouts(STAKER, { fetchTxs, stakers: [STAKER], own: [FUNDED, STAKER], ledger: [], now: 999 })
  assert.equal(r.available, true)
  assert.deepEqual(r.list.map((p) => p.tx), ['p2', 'p1'])
  assert.equal(r.readAt, 999)
  const cached = cachedPayouts(STAKER)
  assert.equal(cached.available, true)
  assert.deepEqual(cached.list.map((p) => p.tx), ['p2', 'p1'])
})

test('a failed read keeps the old cache; with no cache it is unavailable', async () => {
  const good = async () => [raw({ hash: 'p1', timestamp: 2000 })]
  const bad = async () => { throw new Error('rpc down') }
  // No cache yet + failure -> unavailable.
  assert.deepEqual(await refreshPayouts(STAKER, { fetchTxs: bad, stakers: [STAKER], own: [STAKER] }),
    { available: false, list: [], readAt: null })
  // Seed a cache, then fail: the old list stays.
  await refreshPayouts(STAKER, { fetchTxs: good, stakers: [STAKER], own: [STAKER], now: 111 })
  const r = await refreshPayouts(STAKER, { fetchTxs: bad, stakers: [STAKER], own: [STAKER] })
  assert.equal(r.available, true)
  assert.deepEqual(r.list.map((p) => p.tx), ['p1'])
  assert.equal(r.readAt, 111)
})

test('the cache is keyed by wallet address', async () => {
  await refreshPayouts(STAKER, { fetchTxs: async () => [raw({ hash: 'a' })], stakers: [STAKER], own: [STAKER], now: 1 })
  await refreshPayouts(OTHER, { fetchTxs: async () => [raw({ hash: 'b' })], stakers: [OTHER], own: [OTHER], now: 2 })
  assert.deepEqual(cachedPayouts(STAKER).list.map((p) => p.tx), ['a'])
  assert.deepEqual(cachedPayouts(OTHER).list.map((p) => p.tx), ['b'])
})

test('refreshPayouts reads every staker address and merges them', async () => {
  const S2 = 'NQ21 SECO NDST AKER 0000 0000 0000 0000 0004'
  const byAddr = { [STAKER.replace(/\s/g, '')]: [raw({ hash: 'x', timestamp: 1 })], [S2.replace(/\s/g, '')]: [raw({ hash: 'y', timestamp: 2 })] }
  const fetchTxs = async (a) => byAddr[a.replace(/\s/g, '')] || []
  const r = await refreshPayouts(STAKER, { fetchTxs, stakers: [STAKER, S2], own: [STAKER, S2], now: 5 })
  assert.deepEqual(r.list.map((p) => p.tx), ['y', 'x'])
})

test('cached list is capped at 400', async () => {
  const txs = Array.from({ length: CAP + 10 }, (_, i) => raw({ hash: `h${i}`, timestamp: 1000 + i }))
  const r = await refreshPayouts(STAKER, { fetchTxs: async () => txs, stakers: [STAKER], own: [STAKER], now: 1 })
  assert.equal(r.list.length, CAP)
  assert.equal(cachedPayouts(STAKER).list.length, CAP)
})

// v1.10 part 1b: on chain, getTransactionsByAddress(staker) never returns the pool's AddStake payouts, so a real
// wallet must answer available:false WITHOUT sending a request that cannot work.
test('primeOnce on a real wallet sends no request and stays unavailable', async () => {
  let reads = 0
  const r = await primeOnce(STAKER, {
    demo: false,
    getStaker: async () => { reads += 1; return null },
    listTxs: async () => { reads += 1; return [] },
    ownAccounts: () => { reads += 1; return [] },
    goalsOf: () => { reads += 1; return [] },
  })
  assert.deepEqual(r, { available: false, list: [], readAt: null })
  assert.equal(reads, 0) // nothing was read at all
  assert.deepEqual(cachedPayouts(STAKER), { available: false, list: [], readAt: null })
})

test('primeOnce in demo reads the sample list through the injected provider', async () => {
  const now = new Date(2026, 5, 15, 18, 0).getTime()
  const DEMO = 'NQ11 DEMO ADDR 0000 0000 0000 0000 0000 0009'
  let asked = null
  const r = await primeOnce(DEMO, {
    demo: true,
    getStaker: async () => null, // demo: no staker object -> read the wallet address alone
    listTxs: async (a) => { asked = a; return demoRawTransactions(a, now) },
    ownAccounts: () => [DEMO],
    goalsOf: () => [],
  })
  assert.equal(asked, DEMO)
  assert.equal(r.available, true)
  assert.equal(r.list.length, 40)
  assert.ok(r.list.every((p) => p.pool === 'Garuda Pool'))
  assert.equal(cachedPayouts(DEMO).list.length, 40)
})
