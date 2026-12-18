// lib/collection.js: the Collection data (one stamp per brand), pure. Classification, counts, gold, totals including a
// brand that left the catalogue, sort order, Full Set progress, and the first-card-from-a-brand detection.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCollection, previewStamps, isFirstBrandCard, setBadgeEarnedBy, GOLD_AT,
  shouldFireStampMoment, migrateStampedOnce, brandStamped, markBrandStamped } from './collection.js'

// A tiny in-memory store standing in for localStorage (the stamp/migration helpers take a store).
function makeStore(init = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

// Minimal goal shapes: the fields collection.js reads (brandKey, status, deposits, targetNim, payment).
const redeemed = (key, at = '2026-05-01T00:00:00.000Z') =>
  ({ brandKey: key, status: 'redeemed', targetNim: 100, deposits: [{ nim: 100 }], payment: { redemption: { at } }, createdAt: at })
const saving = (key, pct) =>
  ({ brandKey: key, status: 'saving', targetNim: 100, deposits: [{ nim: pct }], createdAt: '2026-05-01T00:00:00.000Z' })

// A catalogue of real brand keys so the category (chip) resolves the same way the app does.
const CATALOG = [
  { key: 'steam', chip: 'games', name: 'Steam' },
  { key: 'xbox', chip: 'games', name: 'Xbox' },
  { key: 'amazon', chip: 'shopping', name: 'Amazon' },
  { key: 'netflix', chip: 'streaming', name: 'Netflix' },
  { key: 'airbnb', chip: 'travel', name: 'Airbnb' },
  { key: 'ubereats', chip: 'food', name: 'Uber Eats' },
]
const stampOf = (data, key) => data.stamps.find((s) => s.key === key)

test('got / saving / not yet classification', () => {
  const goals = [redeemed('steam'), saving('amazon', 24)]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  assert.equal(stampOf(data, 'steam').state, 'got')
  assert.equal(stampOf(data, 'amazon').state, 'saving')
  assert.equal(stampOf(data, 'amazon').pct, 24)
  assert.equal(stampOf(data, 'netflix').state, 'notyet')
})

test('counts and the "{got} of {total}" numbers', () => {
  const goals = [redeemed('steam'), redeemed('steam'), redeemed('xbox'), saving('amazon', 24)]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  assert.equal(stampOf(data, 'steam').count, 2)
  assert.equal(stampOf(data, 'xbox').count, 1)
  assert.equal(data.got, 2) // steam + xbox
  assert.equal(data.total, CATALOG.length) // every catalogue brand has a stamp
})

test('gold at three cards, not before', () => {
  const two = buildCollection({ goals: [redeemed('steam'), redeemed('steam')], catalog: CATALOG, badges: {} })
  assert.equal(stampOf(two, 'steam').gold, false)
  const three = buildCollection({ goals: [redeemed('steam'), redeemed('steam'), redeemed('steam')], catalog: CATALOG, badges: {} })
  assert.equal(stampOf(three, 'steam').gold, true)
  assert.equal(GOLD_AT, 3)
})

test('first redemption date is the earliest of the brand', () => {
  const goals = [redeemed('steam', '2026-03-01T00:00:00.000Z'), redeemed('steam', '2026-01-02T00:00:00.000Z')]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  assert.equal(stampOf(data, 'steam').date, '2026-01-02T00:00:00.000Z')
})

test('a got brand that left the catalogue keeps its stamp and counts in the total', () => {
  // 'disney' is a real brand (streaming) but not in this catalogue.
  const goals = [redeemed('disney')]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  const disney = stampOf(data, 'disney')
  assert.ok(disney, 'the left-catalogue brand still has a stamp')
  assert.equal(disney.state, 'got')
  assert.equal(disney.inCatalog, false)
  assert.equal(disney.chip, 'streaming') // resolved from the static brand list
  assert.equal(data.total, CATALOG.length + 1)
  assert.equal(data.got, 1)
})

test('sort order: got (by count) then saving then not yet', () => {
  const goals = [redeemed('xbox'), redeemed('steam'), redeemed('steam'), saving('amazon', 40)]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  const states = data.stamps.map((s) => s.state)
  // got come first, then saving, then not yet (no state appears after a later-ranked one).
  assert.deepEqual(states, [...states].sort((a, b) => ({ got: 0, saving: 1, notyet: 2 })[a] - ({ got: 0, saving: 1, notyet: 2 })[b]))
  const got = data.stamps.filter((s) => s.state === 'got')
  assert.equal(got[0].key, 'steam') // two cards sorts above one
  assert.equal(got[1].key, 'xbox')
  assert.equal(data.stamps.find((s) => s.state === 'saving').key, 'amazon')
})

test('Full Set progress: one got stamp in each set category, n / 5', () => {
  const none = buildCollection({ goals: [], catalog: CATALOG, badges: {} })
  assert.deepEqual([none.fullSet.n, none.fullSet.of], [0, 5])
  // got in games (steam) and streaming (disney) → 2 of the 5 set categories.
  const data = buildCollection({ goals: [redeemed('steam'), redeemed('disney'), saving('amazon', 10)], catalog: CATALOG, badges: {} })
  assert.equal(data.fullSet.n, 2)
  assert.equal(data.fullSet.earned, false)
  const earned = buildCollection({ goals: [redeemed('steam')], catalog: CATALOG, badges: { fullset: { at: 1 } } })
  assert.equal(earned.fullSet.earned, true)
})

test('category sections carry got/total and the set badge earned flag', () => {
  const data = buildCollection({ goals: [redeemed('steam'), saving('xbox', 50)], catalog: CATALOG, badges: { player: { at: 1 } } })
  const games = data.categories.find((c) => c.chip === 'games')
  assert.equal(games.got, 1)
  assert.equal(games.total, 2) // steam + xbox
  assert.deepEqual(games.setBadge, { id: 'player', earned: true })
  const shopping = data.categories.find((c) => c.chip === 'shopping')
  assert.equal(shopping.setBadge.id, 'unboxed')
  assert.equal(shopping.setBadge.earned, false)
})

test('first-card-from-this-brand detection', () => {
  assert.equal(isFirstBrandCard([redeemed('xbox')], 'xbox'), true)
  assert.equal(isFirstBrandCard([redeemed('steam'), redeemed('steam')], 'steam'), false)
  assert.equal(isFirstBrandCard([saving('xbox', 20)], 'xbox'), false)
})

test('set badge earned by a card: only the first card in its category', () => {
  // disney is the only streaming card → it earns Movie Night.
  assert.equal(setBadgeEarnedBy([redeemed('disney')], 'disney'), 'movie')
  // steam is a game card but xbox was already redeemed in games → no new set badge.
  assert.equal(setBadgeEarnedBy([redeemed('xbox'), redeemed('steam')], 'steam'), null)
})

test('stamp moment fires only on a brand-new card, received for the first time', () => {
  // Details mode (opened from History) never fires.
  assert.equal(shouldFireStampMoment({ goals: [redeemed('xbox')], brandKey: 'xbox', mode: 'details', firstShow: true }, makeStore()), false)
  // A reopen (the first-show entrance did not run) never fires.
  assert.equal(shouldFireStampMoment({ goals: [redeemed('xbox')], brandKey: 'xbox', mode: undefined, firstShow: false }, makeStore()), false)
  // A first card received now fires, then never again once the brand is stamped.
  const store = makeStore()
  assert.equal(shouldFireStampMoment({ goals: [redeemed('xbox')], brandKey: 'xbox', mode: undefined, firstShow: true }, store), true)
  markBrandStamped('xbox', store)
  assert.equal(shouldFireStampMoment({ goals: [redeemed('xbox')], brandKey: 'xbox', mode: undefined, firstShow: true }, store), false)
  // A 2nd card from the same brand never fires (not the first card from its brand).
  assert.equal(shouldFireStampMoment({ goals: [redeemed('steam'), redeemed('steam')], brandKey: 'steam', mode: undefined, firstShow: true }, makeStore()), false)
})

test('migration: brands redeemed before the update are pre-stamped and never fire; runs once', () => {
  const store = makeStore()
  const goals = [redeemed('steam'), redeemed('xbox')]
  migrateStampedOnce(goals, store)
  assert.equal(brandStamped('steam', store), true)
  assert.equal(brandStamped('xbox', store), true)
  // An old (pre-update) card never pops.
  assert.equal(shouldFireStampMoment({ goals, brandKey: 'steam', mode: undefined, firstShow: true }, store), false)
  // A genuinely new card received after the migration still fires.
  const after = [...goals, redeemed('netflix')]
  assert.equal(shouldFireStampMoment({ goals: after, brandKey: 'netflix', mode: undefined, firstShow: true }, store), true)
  // Runs once: a second call does not retro-stamp a brand got after the flag was set.
  migrateStampedOnce(after, store)
  assert.equal(brandStamped('netflix', store), false)
})

test('previewStamps: got first, then saving, then not yet, capped', () => {
  const goals = [redeemed('steam'), saving('amazon', 24)]
  const data = buildCollection({ goals, catalog: CATALOG, badges: {} })
  const row = previewStamps(data.stamps, 5)
  assert.equal(row.length, 5)
  assert.equal(row[0].key, 'steam')
  assert.equal(row[1].key, 'amazon')
})
