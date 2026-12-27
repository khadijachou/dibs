import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPriceBook, FRESH_MS, MAX_AGE_MS, REFRESH_MS, priceOf } from './prices.js'

const STEAM = { slug: 'steam-usa', inStock: true, packages: [{ value: '5', price: 5.66 }, { value: '20', price: 23 }, { value: '50', price: 56.02 }] }
const item = (packageValue, fallbackUsd) => ({ slug: 'steam-usa', packageValue, fallbackUsd })
const clock = (t = Date.UTC(2026, 10, 10)) => { const c = { t, now: () => c.t }; return c }

test('one shop lookup per product, shared by all its items, even when asked at the same time', async () => {
  let calls = 0
  const book = createPriceBook({ getProduct: async () => { calls++; await new Promise((r) => setTimeout(r, 5)); return STEAM } })
  const entries = await Promise.all(['5', '20', '50'].map(() => book.product('steam-usa')))
  assert.equal(calls, 1)
  assert.ok(entries.every((e) => e === entries[0]))
})

test('a burst of products is looked up at most 2 at a time', async () => {
  let running = 0, peak = 0
  const book = createPriceBook({ getProduct: async (slug) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 5)); running--; return { ...STEAM, slug } } })
  await Promise.all(Array.from({ length: 22 }, (_, i) => book.product(`p${i}`)))
  assert.ok(peak <= 2, `peak ${peak}`)
})

test('the 10 Nov case: a failed lookup never makes one value of a product live and the others not', async () => {
  let fail = false
  const c = clock()
  const book = createPriceBook({ getProduct: async () => { if (fail) throw new Error('HTTP 429'); return STEAM }, now: c.now })
  const first = await book.product('steam-usa')
  c.t += FRESH_MS + 1
  fail = true
  const again = await book.product('steam-usa')
  assert.equal(again, first, 'last good answer kept')
  for (const v of ['5', '20', '50']) assert.equal(priceOf(item(v, 1), again).live, true, v)
})

test('the last good answer is used up to 24 h, never after: past 24 h the price becomes an estimate (live:false)', async () => {
  let fail = false
  const c = clock()
  const book = createPriceBook({ getProduct: async () => { if (fail) throw new Error('down'); return STEAM }, now: c.now })
  await book.product('steam-usa')
  fail = true
  c.t += MAX_AGE_MS - 1
  assert.equal(priceOf(item('20', 22.48), await book.product('steam-usa')).live, true)
  c.t += 2
  const p = priceOf(item('20', 22.48), await book.product('steam-usa'))
  // No fresh answer at all: an estimate (live:false), never hidden (sold:null), still buyable (inStock:true).
  assert.deepEqual([p.live, p.usd, p.sold, p.inStock], [false, 22.48, null, true])
})

test('no fresh entry: an estimate, not hidden (sold:null, inStock:true)', () => {
  // No answer at all (never read, or over 24 h old): never hidden (sold:null), still buyable as an estimate (inStock:true).
  assert.deepEqual(priceOf(item('20', 22.48), null), { usd: 22.48, live: false, sold: null, inStock: true, pricedAt: null })
})

test('in stock and listing packages, this value missing: no longer sold (sold:false, hidden)', () => {
  // Riot Access 24.99: the shop sells package "25" (priced 24.99), not "24.99". That exact value is gone, so it hides.
  const riot = { product: { inStock: true, packages: [{ value: '25', price: 24.99 }] }, at: 0 }
  assert.deepEqual([priceOf({ packageValue: '24.99', fallbackUsd: 24.99 }, riot).sold, priceOf({ packageValue: '24.99', fallbackUsd: 24.99 }, riot).inStock], [false, true])
  assert.equal(priceOf({ packageValue: '25', fallbackUsd: 24.99 }, riot).sold, true)
})

test('out of stock with no packages (Steam USA, 27 Dec): every value sold out for now, never hidden', () => {
  // The shop reports in_stock false and lists no packages. Before the fix this hid the whole product (sold:false).
  const steam = { product: { inStock: false, packages: [] }, at: 0 }
  for (const v of ['5', '20', '50']) {
    const p = priceOf(item(v, 22.48), steam)
    assert.deepEqual([p.sold, p.inStock, p.live], [null, false, false], `steam ${v}`)
  }
})

test('listing no packages counts as sold out even if the shop still says in stock', () => {
  const empty = { product: { inStock: true, packages: [] }, at: 0 }
  const p = priceOf(item('20', 22.48), empty)
  assert.deepEqual([p.sold, p.inStock], [null, false])
})

test('fresh (checkout) asks the shop again even with a recent answer', async () => {
  let calls = 0
  const book = createPriceBook({ getProduct: async () => { calls++; return STEAM } })
  await book.product('steam-usa')
  await book.product('steam-usa')
  assert.equal(calls, 1)
  await book.product('steam-usa', { fresh: true })
  assert.equal(calls, 2)
})

test('shop not configured: the cache only, then estimates', async () => {
  const book = createPriceBook({ getProduct: async () => { throw new Error('never called') }, enabled: () => false })
  assert.equal(await book.product('steam-usa'), null)
})

// ---- Background refresh: the catalogue reads the cache; a self-scheduling round fills only the stale products. ----
// One-shot setTimeout handles: firing one removes it (the round then schedules a fresh handle), so handles stays small.
const fakeTimers = () => {
  const t = {
    handles: [],
    setTimeout: (fn, ms) => { const h = { ms, unref() { h.unrefd = true } }; h.fn = () => { t.handles = t.handles.filter((x) => x !== h); return fn() }; t.handles.push(h); return h },
    clearTimeout: (h) => { t.handles = t.handles.filter((x) => x !== h) },
  }
  return t
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms)) // let a fired round finish and schedule the next
const shop = (overrides = {}) => {
  const s = { calls: [], fail: null, delay: 0, getProduct: async (slug) => {
    s.calls.push(slug)
    if (s.delay) await new Promise((r) => setTimeout(r, s.delay))
    if (s.fail) throw new Error(s.fail)
    return { ...STEAM, slug }
  }, ...overrides }
  return s
}

test('a refresh round fills the cache, one lookup per product', async () => {
  const s = shop()
  const book = createPriceBook({ getProduct: s.getProduct, now: clock().now })
  await book.refresh(['steam-usa', 'netflix-eu', 'steam-usa'])
  assert.deepEqual(s.calls.sort(), ['netflix-eu', 'steam-usa'])
  assert.equal(book.cached('netflix-eu').product.slug, 'netflix-eu')
})

test('catalogue reads within 24 h never call the shop', async () => {
  const s = shop()
  const c = clock()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now })
  await book.refresh(['steam-usa'])
  const n = s.calls.length
  for (const dt of [1, FRESH_MS + 1, 12 * 3600_000, MAX_AGE_MS - 2]) {
    c.t = Date.UTC(2026, 10, 10) + dt
    assert.equal(priceOf(item('20', 1), book.cached('steam-usa')).live, true, `after ${dt} ms`)
  }
  assert.equal(s.calls.length, n)
  c.t = Date.UTC(2026, 10, 10) + MAX_AGE_MS + 1
  assert.equal(book.cached('steam-usa'), null, 'over 24 h: an estimate')
  assert.equal(s.calls.length, n)
})

test('a round refreshes only stale products (older than FRESH), never a fresh one', async () => {
  const s = shop()
  const c = clock()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, pace: () => Promise.resolve() })
  await book.refresh(['a', 'b', 'c']) // never fetched: all refreshed
  assert.deepEqual(s.calls.sort(), ['a', 'b', 'c'])
  s.calls = []
  c.t += FRESH_MS - 1 // still fresh
  await book.refresh(['a', 'b', 'c'])
  assert.deepEqual(s.calls, [], 'a product fresher than FRESH is never re-fetched')
  c.t += 1 // now exactly FRESH old: due again
  await book.refresh(['a', 'b', 'c'])
  assert.deepEqual(s.calls.sort(), ['a', 'b', 'c'])
})

test('a failing round (error or 429) keeps the last good answer and logs once', async () => {
  const s = shop()
  const logs = []
  const c = clock()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, log: (k, e) => logs.push(e.message), pace: () => Promise.resolve() })
  await book.refresh(['a', 'b', 'c', 'd', 'e', 'f'])
  const good = book.cached('a')
  c.t += FRESH_MS // make them stale so the next round actually runs
  s.fail = 'Bitrefill MCP HTTP 429: rate_limit_reached'
  s.calls = []
  await book.refresh(['a', 'b', 'c', 'd', 'e', 'f'])
  assert.equal(book.cached('a'), good)
  assert.equal(logs.length, 1)
  assert.ok(s.calls.length <= 2, `a 429 stops the round (${s.calls.length} calls)`)
  s.fail = 'socket hang up'
  await book.refresh(['a']) // 'a' was not refreshed in the stopped round, so it is still due
  assert.equal(book.cached('a'), good)
  assert.equal(logs.length, 2)
})

// 12 Nov: every round walked the catalogue in the same order and a 429 stopped it at the same place, so the last
// products were rarely refreshed. Rounds now go stalest first.
const stagedShop = () => {
  const s = { calls: [], fail429: null }
  s.getProduct = async (slug) => {
    s.calls.push(slug)
    if (slug === s.fail429) throw new Error('Bitrefill MCP HTTP 429: rate_limit_reached') // fails at once
    await new Promise((r) => setTimeout(r, 5)) // the others answer after it
    return { slug, inStock: true, packages: [] }
  }
  return s
}

test('a round stopped by a 429 refreshes the products it missed first next time (stalest first)', async () => {
  const s = stagedShop()
  const c = clock()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, pace: () => Promise.resolve() })
  const six = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']
  await book.refresh(six) // all six cached at t0
  c.t += FRESH_MS // all six now stale
  s.calls = []; s.fail429 = 'p3'
  await book.refresh(six)
  // p3's 429 stops the round early: not every product is refreshed.
  assert.ok(s.calls.includes('p3'), 'p3 was attempted')
  assert.ok(s.calls.length < six.length, `the round stopped early (${s.calls.join(',')})`)
  // The ones still at t0 after the stopped round (p3 failed, plus any never reached): still stale.
  const refreshedOk = s.calls.filter((p) => p !== 'p3')
  const missed = six.filter((p) => !refreshedOk.includes(p))
  c.t += FRESH_MS // everything is due again
  s.calls = []; s.fail429 = null
  await book.refresh(six)
  // Stalest first: the missed products (still from t0) come before the ones refreshed in the stopped round.
  assert.deepEqual(s.calls.slice(0, missed.length).sort(), missed.sort())
  assert.equal(s.calls.length, six.length)
})

test('a product never fetched goes before every cached one, whatever its place in the catalogue', async () => {
  const s = stagedShop()
  const c = clock()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, pace: () => Promise.resolve() })
  await book.refresh(['p1'])
  c.t += 1000
  await book.refresh(['p2'])
  c.t += FRESH_MS // p1 and p2 both stale now; p3, p4 never fetched
  s.calls = []
  await book.refresh(['p2', 'p1', 'p3', 'p4'])
  assert.deepEqual(s.calls, ['p3', 'p4', 'p1', 'p2'])
})

test('two rounds never overlap', async () => {
  const s = shop({ delay: 5 })
  const book = createPriceBook({ getProduct: s.getProduct, pace: () => Promise.resolve() })
  const r1 = book.refresh(['a', 'b'])
  const r2 = book.refresh(['a', 'b'])
  assert.equal(r1, r2)
  await r1
  assert.equal(s.calls.length, 2)
})

test('a round never runs more than two lookups at once', async () => {
  let running = 0, peak = 0
  const getProduct = async (slug) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 5)); running--; return { ...STEAM, slug } }
  const book = createPriceBook({ getProduct, pace: () => Promise.resolve() })
  await book.refresh(Array.from({ length: 10 }, (_, i) => `p${i}`))
  assert.ok(peak <= 2, `peak ${peak}`)
})

test('start: a boot round, then a self-scheduling timer at REFRESH_MS; warm waits for the boot round only', async () => {
  const s = shop({ delay: 5 })
  const c = clock()
  const timers = fakeTimers()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, timers, pace: () => Promise.resolve() })
  book.start(() => ['steam-usa'])
  // The boot round runs before any timer is scheduled.
  assert.equal(book.cached('steam-usa'), null)
  assert.equal(timers.handles.length, 0)
  await book.warm()
  assert.ok(book.cached('steam-usa')) // boot round filled the cache
  assert.equal(timers.handles.length, 1) // the next round is scheduled
  assert.equal(timers.handles[0].ms, REFRESH_MS) // base cadence after a clean round
  assert.ok(REFRESH_MS < FRESH_MS)
  assert.equal(timers.handles[0].unrefd, true)
  // Still fresh: the next round does not call the shop.
  const n = s.calls.length
  timers.handles.at(-1).fn()
  await tick()
  assert.equal(s.calls.length, n, 'nothing stale: no shop call')
  // Once stale, the next round refreshes it.
  c.t += FRESH_MS
  timers.handles.at(-1).fn()
  await tick()
  assert.equal(s.calls.length, n + 1)
  book.stop()
  assert.equal(timers.handles.length, 0)
})

test('a 429 schedules the next round after a growing backoff, reset after a clean round', async () => {
  const s = shop()
  const c = clock()
  const timers = fakeTimers()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, timers, pace: () => Promise.resolve() })
  book.start(() => ['a', 'b'])
  await book.warm() // clean boot round
  assert.equal(timers.handles.at(-1).ms, REFRESH_MS)
  const fire = async () => { c.t += FRESH_MS; timers.handles.at(-1).fn(); await tick() }
  s.fail = 'Bitrefill MCP HTTP 429: rate_limit_reached'
  await fire(); assert.equal(timers.handles.at(-1).ms, 1 * 60_000) // first 429: 1 min
  await fire(); assert.equal(timers.handles.at(-1).ms, 2 * 60_000)
  await fire(); assert.equal(timers.handles.at(-1).ms, 4 * 60_000)
  s.fail = null
  await fire(); assert.equal(timers.handles.at(-1).ms, REFRESH_MS) // a clean round resets the backoff
  s.fail = 'rate limit reached'
  await fire(); assert.equal(timers.handles.at(-1).ms, 1 * 60_000) // 429 again starts from 1 min
  book.stop()
})

test('a 429 backoff is capped at 30 minutes', async () => {
  const s = shop({ fail: 'HTTP 429' })
  const c = clock()
  const timers = fakeTimers()
  const book = createPriceBook({ getProduct: s.getProduct, now: c.now, timers, pace: () => Promise.resolve() })
  book.start(() => ['a'])
  await book.warm() // boot round already 429s
  const ms = []
  for (let i = 0; i < 8; i++) { ms.push(timers.handles.at(-1).ms); c.t += FRESH_MS; timers.handles.at(-1).fn(); await tick() }
  assert.deepEqual(ms.map((m) => m / 60_000), [1, 2, 4, 8, 16, 30, 30, 30])
  book.stop()
})

test('a 429 with Retry-After schedules the next round after exactly that delay', async () => {
  const c = clock()
  const timers = fakeTimers()
  const getProduct = async () => { const e = new Error('Bitrefill MCP HTTP 429'); e.retryAfterMs = 90_000; throw e }
  const book = createPriceBook({ getProduct, now: c.now, timers, pace: () => Promise.resolve() })
  book.start(() => ['a'])
  await book.warm() // boot round 429s with Retry-After 90 s
  assert.equal(timers.handles.at(-1).ms, 90_000)
  book.stop()
})

test('nothing runs when the shop is not configured', async () => {
  const s = shop()
  const timers = fakeTimers()
  const book = createPriceBook({ getProduct: s.getProduct, enabled: () => false, timers, pace: () => Promise.resolve() })
  book.start(() => ['steam-usa'])
  await book.refresh(['steam-usa'])
  await book.warm()
  assert.equal(timers.handles.length, 0)
  assert.equal(s.calls.length, 0)
})

test('lastRefreshAt: null before any lookup, the newest answer time after', async () => {
  const c = clock()
  const book = createPriceBook({ getProduct: async () => STEAM, now: c.now })
  assert.equal(book.lastRefreshAt(), null)
  await book.product('steam-usa')
  assert.equal(book.lastRefreshAt(), c.t)
  c.t += 1000
  await book.product('other-usa') // a second product, fetched later
  assert.equal(book.lastRefreshAt(), c.t, 'the newest successful fetch wins')
})
