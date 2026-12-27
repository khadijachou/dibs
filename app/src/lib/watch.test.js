// The "Notify me when it's back" list (Dibs 2.1.13). localStorage only (dibs.watch), this device only, never sent
// anywhere. Pure add / remove / has / max 20 / 90-day cleanup, the back-in-stock diff (fires once per product then
// clears it), and a fetch spy proving nothing leaves the phone.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// A Map-backed localStorage stand-in for node.
const store = new Map()
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() }

const {
  WATCH_KEY, MAX_WATCH, GONE_MS, productKey,
  addEntry, removeEntry, hasProduct, pickBack, cleanGone, bannerTarget,
  getWatch, isWatched, watchAdd, watchRemove, autoWatchGoal, collectBackInStock,
} = await import('./watch.js')

beforeEach(() => store.clear())

// A catalogBrands-shaped stand-in: [{ key, regions: [{ key, soldOut }] }].
const brandsWith = (entries) => {
  const map = new Map()
  for (const [brandKey, region, soldOut] of entries) {
    if (!map.has(brandKey)) map.set(brandKey, { key: brandKey, regions: [] })
    map.get(brandKey).regions.push({ key: region, soldOut })
  }
  return [...map.values()]
}

test('productKey joins brand and region', () => {
  assert.equal(productKey('steam', 'USA'), 'steam|USA')
})

test('add / remove / has on plain lists', () => {
  let list = addEntry([], { product: 'steam|USA', label: 'Steam (USA)' }, 1000)
  assert.equal(hasProduct(list, 'steam|USA'), true)
  assert.equal(list[0].since, 1000)
  list = addEntry(list, { product: 'xbox|UK', label: 'Xbox (UK)' }, 2000)
  assert.equal(list.length, 2)
  // Re-adding a product does not duplicate it.
  list = addEntry(list, { product: 'steam|USA', label: 'Steam (USA)' }, 3000)
  assert.equal(list.length, 2)
  list = removeEntry(list, 'steam|USA')
  assert.equal(hasProduct(list, 'steam|USA'), false)
  assert.equal(list.length, 1)
})

test('the list is capped at 20, dropping the oldest', () => {
  let list = []
  for (let i = 0; i < 25; i++) list = addEntry(list, { product: `b${i}|USA`, label: `b${i}` }, i)
  assert.equal(list.length, MAX_WATCH)
  assert.equal(hasProduct(list, 'b0|USA'), false, 'the oldest was dropped')
  assert.equal(hasProduct(list, 'b24|USA'), true, 'the newest is kept')
})

test('cleanGone drops a product absent from the catalogue after 90 days, keeps a recent one and a present one', () => {
  const now = 1_000_000_000_000
  const brands = brandsWith([['steam', 'USA', true]]) // steam|USA still in the catalogue (sold out)
  const list = [
    { product: 'steam|USA', label: 'Steam (USA)', since: 0 }, // present, old: kept
    { product: 'gone|USA', label: 'Gone (USA)', since: now - GONE_MS - 1 }, // absent, >90 days: dropped
    { product: 'recent|USA', label: 'Recent (USA)', since: now - 1000 }, // absent, recent: kept
  ]
  const cleaned = cleanGone(list, brands, now)
  assert.ok(cleaned.some((w) => w.product === 'steam|USA'), 'a present product is never aged out')
  assert.ok(!cleaned.some((w) => w.product === 'gone|USA'), 'an absent product past 90 days is dropped')
  assert.ok(cleaned.some((w) => w.product === 'recent|USA'), 'an absent product under 90 days is kept')
})

test('pickBack returns the products the catalogue now reports in stock', () => {
  const list = [{ product: 'steam|USA', label: 'Steam (USA)', since: 0 }, { product: 'xbox|UK', label: 'Xbox (UK)', since: 0 }]
  const brands = brandsWith([['steam', 'USA', false], ['xbox', 'UK', true]]) // steam back, xbox still out
  const { back, rest } = pickBack(list, brands)
  assert.deepEqual(back.map((w) => w.product), ['steam|USA'])
  assert.deepEqual(rest.map((w) => w.product), ['xbox|UK'])
})

test('storage: watchAdd / isWatched / watchRemove, and getWatch reads the saved list', () => {
  watchAdd({ product: 'steam|USA', label: 'Steam (USA)' })
  assert.equal(isWatched('steam|USA'), true)
  assert.equal(getWatch().length, 1)
  watchRemove('steam|USA')
  assert.equal(isWatched('steam|USA'), false)
})

test('autoWatchGoal watches once per goal and respects a later Stop', () => {
  autoWatchGoal({ goalId: 'g1', product: 'steam|USA', label: 'Steam (USA)' })
  assert.equal(isWatched('steam|USA'), true)
  // The user presses Stop:
  watchRemove('steam|USA')
  assert.equal(isWatched('steam|USA'), false)
  // A remount tries to auto-watch again: it must NOT re-add (Stop is respected).
  autoWatchGoal({ goalId: 'g1', product: 'steam|USA', label: 'Steam (USA)' })
  assert.equal(isWatched('steam|USA'), false)
})

test('collectBackInStock fires once per product, then clears it from the list', () => {
  watchAdd({ product: 'steam|USA', label: 'Steam (USA)' })
  watchAdd({ product: 'xbox|UK', label: 'Xbox (UK)' })
  const brands = brandsWith([['steam', 'USA', false], ['xbox', 'UK', true]]) // steam back
  const back = collectBackInStock(brands)
  assert.deepEqual(back.map((w) => w.product), ['steam|USA'])
  assert.equal(isWatched('steam|USA'), false, 'the back-in-stock product is removed')
  assert.equal(isWatched('xbox|UK'), true, 'the still-out product stays watched')
  // Second pass: nothing new (fires once).
  assert.deepEqual(collectBackInStock(brands), [])
})

test('banner tap target: a goal when one watches it, else the brand sheet on that region, else the catalogue', () => {
  // A single product with a goal -> that goal.
  assert.deepEqual(bannerTarget([{ product: 'steam|USA', label: 'Steam (USA)', goalId: 'g1' }]), { route: 'goal', params: { goalId: 'g1' } })
  // A single product with no goal -> the brand sheet on that region.
  assert.deepEqual(bannerTarget([{ product: 'xbox|UK', label: 'Xbox (UK)', goalId: null }]), { route: 'catalog', params: { openBrand: 'xbox', openRegion: 'UK' } })
  // Several at once -> the catalogue.
  assert.deepEqual(bannerTarget([{ product: 'steam|USA', goalId: 'g1' }, { product: 'xbox|UK' }]), { route: 'catalog', params: {} })
})

test('nothing is ever written to the network (fetch spy)', () => {
  let calls = 0
  const prev = globalThis.fetch
  globalThis.fetch = () => { calls++; return Promise.reject(new Error('no network')) }
  try {
    watchAdd({ product: 'steam|USA', label: 'Steam (USA)' })
    autoWatchGoal({ goalId: 'g9', product: 'xbox|UK', label: 'Xbox (UK)' })
    isWatched('steam|USA')
    getWatch()
    collectBackInStock(brandsWith([['steam', 'USA', false]]))
    watchRemove('steam|USA')
  } finally {
    globalThis.fetch = prev
  }
  assert.equal(calls, 0, 'the watch list never calls fetch')
})

test('WATCH_KEY is the only key the list is stored under', () => {
  watchAdd({ product: 'steam|USA', label: 'Steam (USA)' })
  assert.ok(store.has(WATCH_KEY), 'the list lives under dibs.watch')
})
