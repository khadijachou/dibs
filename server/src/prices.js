// Shop prices for the catalogue: one lookup per product (never one per item), a few at a time, and the last good
// answer kept for up to 24 h when the shop cannot be read.
//
// 10 Nov: /api/catalog looked up every item at once (54 calls, three for steam-usa). When some of them failed, a
// product came back with one value live and the others live: false, and the app hid those as "not sold" (Steam
// showed 5 USD only). Now every item of a product shares one answer, and "the shop does not sell this value"
// (sold: false) is only said when the shop's list was actually read.

// 11 Nov: the catalogue grew to 43 products (versions USA, Europe, UK). /api/catalog no longer asks the shop: a
// background round refreshes every product every 4 minutes (under FRESH_MS) and the catalogue reads the cache only.
// It waits for the shop once, on a cold cache at boot.

// 27 Dec: the background round refreshed every product every 4 minutes (FRESH 5 min, 4 at a time), ~1,600 shop calls an
// hour over ~109 products. Bitrefill answered 429 hundreds of times a day, prices went stale and the catalogue fell back
// to estimates. Now a gift card's USD price is treated as slow-moving (FRESH 30 min; checkout still asks a fresh price
// of its own), a round only touches products that have actually gone stale, two at a time with a small gap, and a 429
// backs the round off instead of hammering. Steady state is about 218 calls an hour.
export const FRESH_MS = 30 * 60_000 // a shop answer younger than this is used without asking again, and a background round never re-fetches a product fresher than this
export const MAX_AGE_MS = 24 * 3600_000 // the last good answer is used up to this age when the shop cannot be read
export const REFRESH_MS = 4 * 60_000 // background round cadence (stays under FRESH_MS): each round only refreshes the products that have gone stale since
const CONCURRENCY = 2 // at most two shop lookups at once, shared by checkout and the background round
const GAP_MS = 250 // a small gap between calls inside a round, so a round trickles instead of bursting
// 429 backoff between rounds: 1, 2, 4, 8, 16 then 30 minutes max. Reset after a round with no 429. A Retry-After on the
// 429 (surfaced by mcp.js as err.retryAfterMs) overrides it.
const BACKOFF_MS = [1, 2, 4, 8, 16, 30].map((m) => m * 60_000)
const is429 = (e) => /\b429\b|rate.?limit/i.test(e?.message || '')

// getProduct(slug) -> { inStock, packages: [{ value, price }] }; log(slug, err) on a failed lookup.
// timers: injected in tests (fake clock); the scheduling timer's handle is unref'd so it never keeps the process alive.
// pace: the small gap between calls inside a round (injected as a no-op in tests).
export function createPriceBook({ getProduct, enabled = () => true, now = () => Date.now(), log = () => {}, timers = globalThis, pace = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const cache = new Map() // slug -> { product, at }
  const inflight = new Map() // slug -> Promise<{ product, at }>
  let running = 0
  const queue = []
  const slot = () => (running < CONCURRENCY ? Promise.resolve(running++) : new Promise((r) => queue.push(r)).then(() => running++))
  const release = () => { running--; queue.shift()?.() }

  const lookup = (slug) => {
    if (!inflight.has(slug)) {
      const p = slot()
        .then(() => getProduct(slug))
        .then((product) => { const entry = { product, at: now() }; cache.set(slug, entry); return entry })
        .finally(() => { release(); inflight.delete(slug) })
      inflight.set(slug, p)
    }
    return inflight.get(slug)
  }

  // The shop's answer for this product: { product, at } or null (never read, or the last answer is over 24 h old).
  // fresh: ask the shop even when the cache is recent (checkout); still falls back to a recent answer on failure.
  async function product(slug, { fresh = false } = {}) {
    const hit = cache.get(slug)
    if (!fresh && hit && now() - hit.at < FRESH_MS) return hit
    if (enabled()) {
      try { return await lookup(slug) } catch (e) { log(slug, e) }
    }
    return hit && now() - hit.at < MAX_AGE_MS ? hit : null
  }

  // The cache only, never the shop: the last good answer up to 24 h old, else null (an estimate).
  const cached = (slug) => {
    const hit = cache.get(slug)
    return hit && now() - hit.at < MAX_AGE_MS ? hit : null
  }

  // When a product price was last fetched successfully (the newest cache entry's `at`, ms), or null if none yet.
  // Health reports the age of this so the uptime monitor can see prices going stale.
  const lastRefreshAt = () => { let m = null; for (const { at } of cache.values()) if (m === null || at > m) m = at; return m }

  // One background round: the stale products only, through the same lookup (two at a time with a small gap, shared with
  // checkout). Never two rounds at once: a call during a round gets that round. A failure keeps the last good answer; a
  // 429 stops the round (no more calls until the next one) and is reported so the caller can back off. One log line per
  // round. Returns { rateLimited, retryAfterMs, refreshed, failed }.
  let round = null
  function refresh(slugs) {
    if (!enabled()) return Promise.resolve({ rateLimited: false, retryAfterMs: null, refreshed: 0, failed: 0 })
    if (round) return round
    // Only the products that have gone stale: never fetched, or older than FRESH. Stalest first: never fetched, then the
    // oldest answer (12 Nov: a 429 stopped every round at the same place, so the products at the end of the catalogue
    // were rarely refreshed). A stopped round resumes there next time, with no cursor to store. Ties keep the catalogue
    // order (stable sort). A product fresher than FRESH is never re-fetched.
    const age = (slug) => cache.get(slug)?.at ?? -Infinity
    const due = (slug) => { const hit = cache.get(slug); return !hit || now() - hit.at >= FRESH_MS }
    const list = [...new Set(slugs)].filter(due).sort((a, b) => age(a) - age(b))
    let next = 0
    let failed = 0
    let refreshed = 0
    let first = null
    let stopped = false
    let retryAfterMs = null
    const worker = async () => {
      while (!stopped && next < list.length) {
        const slug = list[next++]
        try { await lookup(slug); refreshed++ } catch (e) {
          failed++
          first ??= e
          if (is429(e)) { stopped = true; if (e.retryAfterMs) retryAfterMs = Math.max(retryAfterMs ?? 0, e.retryAfterMs) }
        }
        if (!stopped && next < list.length) await pace(GAP_MS) // trickle: a small gap before the next call
      }
    }
    round = Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker))
      .then(() => {
        if (failed) log('refresh', new Error(`${failed} of ${list.length} product(s) not refreshed${stopped ? ' (rate limited, round stopped)' : ''}: ${first?.message || first}`))
        return { rateLimited: stopped, retryAfterMs, refreshed, failed }
      })
      .finally(() => { round = null })
    return round
  }

  // A round at boot, then a self-scheduling timer: a clean round schedules the next at REFRESH_MS and clears the
  // backoff; a round stopped by a 429 schedules it after Retry-After (if the shop gave one) or the growing backoff.
  // Nothing when the shop is not configured.
  let boot = null
  let timer = null
  let active = false
  let backoffStep = 0
  async function cycle(slugs) {
    if (!active) return
    const res = await refresh(slugs())
    if (!active) return
    let delay
    if (res.rateLimited) {
      delay = res.retryAfterMs ?? BACKOFF_MS[Math.min(backoffStep, BACKOFF_MS.length - 1)]
      backoffStep++
    } else {
      delay = REFRESH_MS
      backoffStep = 0
    }
    timer = timers.setTimeout(() => cycle(slugs), delay)
    timer?.unref?.()
  }
  function start(slugs) {
    if (!enabled() || active) return
    active = true
    boot = cycle(slugs) // the boot round, which then schedules the next
  }
  const stop = () => { active = false; if (timer) timers.clearTimeout(timer); timer = null }
  // Resolves at once, except while the first round runs on a cold cache (the catalogue waits for it, once).
  const warm = () => boot || Promise.resolve()

  return { product, cached, refresh, start, stop, warm, lastRefreshAt }
}

// One catalogue item's price from its product's answer.
//   live: true    the shop's price, read within the last 24 h
//   live: false   no usable price: the fallback price shows, the value is not buyable
//   sold: false   the shop was read, the product is in stock and lists packages, and this value is not one of them:
//                 the shop no longer sells this exact value (the app hides it). Riot Access 24.99 (package "25").
//   sold: null    not "no longer sold": no answer, or the product is out of stock, or it lists no packages.
//   inStock: false  sold out for now: the app keeps the value, greys it and offers Notify me (never hidden, never bought).
//
// 27 Dec: a product out of stock reports in_stock false with no packages, so every value fell into the no-package
// branch and was marked sold: false (hidden) instead of out of stock (greyed). Steam USA and others vanished. A value
// is "no longer sold" only when the product is in stock AND lists packages AND this value is not among them. Out of
// stock or no packages means "sold out for now": sold stays null and inStock is false. No fresh answer at all keeps the
// older behaviour: an estimate (sold: null, inStock: true), shown with ≈ and "Price confirmed at checkout".
export function priceOf(item, entry) {
  if (!entry) return { usd: item.fallbackUsd, live: false, sold: null, inStock: true, pricedAt: null }
  const { product, at } = entry
  const pkg = product.packages.find((p) => p.value === item.packageValue)
  if (!pkg) {
    const listed = product.inStock && product.packages.length > 0
    return listed
      ? { usd: item.fallbackUsd, live: false, sold: false, inStock: true, pricedAt: null }
      : { usd: item.fallbackUsd, live: false, sold: null, inStock: false, pricedAt: null }
  }
  return { usd: pkg.price, live: true, sold: true, inStock: product.inStock, pricedAt: new Date(at).toISOString() }
}
