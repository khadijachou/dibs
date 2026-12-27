// Sold out for now + Notify me (Dibs 2.1.13). catalogBrands keeps out-of-stock values and marks them (per region and
// per brand) instead of hiding them; a value the shop no longer sells (sold:false) still drops. itemSoldOut is the
// pure flag the Plan and Redeem screens gate on. The last block checks, by reading the screen sources, that a sold-out
// card can reach none of the four buy / goal paths: Call dibs, Get it now, Plan create, Pay.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// catalogBrands -> defaultRegion reads dibs.prefs / dibs.currency (both guarded, so node is fine): a Map stand-in keeps
// it deterministic (no saved account, no currency -> opens on USA).
const store = new Map()
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() }

const { catalogBrands, itemSoldOut } = await import('./brands.js')

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')

// A catalogue item for a real brand slug (brandOf reads the slug from shopUrl). inStock / sold / region overridable.
const item = (id, slug, region, extra = {}) => ({
  id, name: 'X gift card', detail: '5 USD', faceValue: '5', usd: 5, region, currency: 'USD', live: true, inStock: true, sold: true,
  shopUrl: `https://www.bitrefill.com/${slug}/`, ...extra,
})

test('catalogBrands keeps a fully sold-out product, gives it a tile, and marks the region and brand', () => {
  const brands = catalogBrands([
    item('steam-5', 'steam-usa', 'USA', { inStock: false }),
    item('steam-20', 'steam-usa', 'USA', { inStock: false }),
  ])
  const steam = brands.find((b) => b.key === 'steam')
  assert.ok(steam, 'a fully sold-out brand still gets a tile')
  assert.equal(steam.soldOut, true, 'the brand opens on a sold-out region')
  const usa = steam.regions.find((r) => r.key === 'USA')
  assert.equal(usa.soldOut, true, 'the region is marked sold out')
  assert.equal(usa.items.length, 2, 'out-of-stock values are kept, not dropped')
  assert.ok(usa.items.every((i) => i._out), 'each kept value is marked _out')
})

test('a Steam-USA-like out-of-stock product (server: sold:null, inStock:false, live:false) is kept and greyed, not dropped', () => {
  // What the server now emits for an out-of-stock product with no packages (prices.js priceOf). The old data was
  // sold:false, which notSold dropped: the whole brand vanished. sold:null keeps it; inStock:false greys it.
  const brands = catalogBrands([
    item('steam-5', 'steam-usa', 'USA', { sold: null, inStock: false, live: false }),
    item('steam-usa-30', 'steam-usa', 'USA', { sold: null, inStock: false, live: false }),
  ])
  const steam = brands.find((b) => b.key === 'steam')
  assert.ok(steam, 'the sold-out Steam USA brand still has a tile')
  assert.equal(steam.soldOut, true)
  const usa = steam.regions.find((r) => r.key === 'USA')
  assert.equal(usa.items.length, 2, 'both out-of-stock values are kept')
  assert.ok(usa.items.every((i) => i._out), 'each value is marked sold out for now')
})

test('a value the shop no longer sells (sold:false) still drops, and does not make the brand sold out', () => {
  const steam = catalogBrands([
    item('steam-5', 'steam-usa', 'USA', { inStock: true }),
    item('steam-20', 'steam-usa', 'USA', { sold: false }),
  ]).find((b) => b.key === 'steam')
  assert.equal(steam.regions[0].items.length, 1, 'the notSold value is hidden')
  assert.equal(steam.soldOut, false)
  assert.equal(steam.regions[0].soldOut, false)
})

test('a region with at least one in-stock value is not sold out (soldOut = every value out)', () => {
  const steam = catalogBrands([
    item('steam-5', 'steam-usa', 'USA', { inStock: true }),
    item('steam-20', 'steam-usa', 'USA', { inStock: false }),
  ]).find((b) => b.key === 'steam')
  assert.equal(steam.regions[0].soldOut, false)
})

test('brand.soldOut follows the region the app opens on; another region stays buyable', () => {
  const amazon = catalogBrands([
    item('amazon-5', 'amazon_com-usa', 'USA', { inStock: false }),
    item('amazon-10', 'amazon-uk', 'UK', { inStock: true, currency: 'GBP' }),
  ]).find((b) => b.key === 'amazon')
  assert.equal(amazon.defaultRegion, 'USA', 'opens on USA with no saved account or currency')
  assert.equal(amazon.soldOut, true, 'the opening region is sold out')
  assert.equal(amazon.regions.find((r) => r.key === 'UK').soldOut, false, 'the UK region is still buyable')
})

test('itemSoldOut is the pure out-of-stock flag', () => {
  assert.equal(itemSoldOut({ inStock: false }), true)
  assert.equal(itemSoldOut({ inStock: true }), false)
  assert.equal(itemSoldOut({}), false)
  assert.equal(itemSoldOut(null), false)
})

// A sold-out card is never buyable or savable: each buy / goal path reads the sold-out state and blocks. Verified by
// the source, since these are JSX gates (the test runner loads lib only).
test('Call dibs is disabled for a sold-out region (BrandSheet)', () => {
  const s = read('components/BrandSheet.jsx')
  assert.ok(s.includes('const so = Boolean(version?.soldOut)'), 'the sheet reads the region sold-out flag')
  assert.ok(/disabled=\{so\}/.test(s), 'Call dibs is disabled when sold out')
})

test('Get it now is hidden for a sold-out region (BrandSheet canInstant)', () => {
  const s = read('components/BrandSheet.jsx')
  assert.ok(s.includes('!so && covers(balance, pickedNim)'), 'the instant buy requires the region not be sold out')
})

test('Plan create / Change-card switch are disabled for a sold-out card', () => {
  const s = read('screens/Plan.jsx')
  assert.ok(s.includes('const soldOut = itemSoldOut(item)'), 'Plan reads the sold-out flag')
  assert.ok(s.includes('if (soldOut) return'), 'create / switch bail out when sold out')
  assert.ok(s.includes('|| needDate || soldOut'), 'the Create button is disabled when sold out')
  assert.ok(s.includes('Boolean(taken) || soldOut'), 'the Switch button is disabled when sold out')
})

test('Pay is out of reach for a sold-out card, instant buys included (Redeem)', () => {
  const s = read('screens/Redeem.jsx')
  assert.ok(s.includes('const soldOut = catalogFromServer() && itemSoldOut(item)'), 'Redeem reads the sold-out flag')
  assert.ok(s.includes('refused || !item || soldOut || Boolean(goalCardIssue(goal))'), 'sold out folds into unavailable, so the Pay bar is hidden')
})
