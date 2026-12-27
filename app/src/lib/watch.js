// lib/watch.js — the "Notify me when it's back" list for sold-out cards. localStorage only (dibs.watch), this device
// only, NEVER sent anywhere: no stats event, no Friends field, no network call, no log line with the label. A watched
// product the catalogue later reports in stock raises the "Back in stock" banner once, then drops from the list
// (App.jsx drives the diff on every catalogue load / refresh, using the 2.1.3 catalogue-ready signal). A product that
// disappears from the catalogue entirely is removed silently after 90 days.
//
// Stock is per product, not per value (a brand in one region; see SOLD-OUT-INVENTORY.md): every value greys together,
// so a watch entry keys a product, `${brandKey}|${region}`. One entry per product, max 20. Pure core (add / remove /
// has / diff / clean on plain data) so node --test loads it; the storage wrappers below read and write dibs.watch.

export const WATCH_KEY = 'dibs.watch'
export const WATCH_AUTO_KEY = 'dibs.watch.auto' // goalIds already auto-watched once (so a Stop is respected on remount)
export const MAX_WATCH = 20
export const GONE_MS = 90 * 24 * 60 * 60 * 1000 // 90 days: drop an entry whose product left the catalogue entirely
export const WATCH_EVENT = 'dibs:watch'

export const productKey = (brandKey, region) => `${brandKey || ''}|${region || ''}`

// ---- Pure core (plain arrays, no storage) --------------------------------------------------------------------------
export const hasProduct = (list, product) => list.some((w) => w.product === product)

// Add one product. Deduped by product (a re-add refreshes it); the newest 20 are kept, the oldest dropped. `since` is
// when it was added, read by the 90-day cleanup.
export function addEntry(list, { product, label, goalId = null }, now = Date.now()) {
  if (!product) return list
  const rest = list.filter((w) => w.product !== product)
  const next = [...rest, { product, label: label || product, goalId: goalId || null, since: now }]
  return next.length > MAX_WATCH ? next.slice(next.length - MAX_WATCH) : next
}

export const removeEntry = (list, product) => list.filter((w) => w.product !== product)

// The products the catalogue now reports back in stock. `brands` = catalogBrands() output: a brand's region with
// soldOut === false is in stock again. Returns { back, rest }: back fires the banner, rest stays watched. A product no
// longer in the catalogue at all is neither (kept in rest for cleanGone to age out).
export function pickBack(list, brands) {
  const inStock = (product) => {
    const [brandKey, region] = product.split('|')
    const brand = brands.find((b) => b.key === brandKey)
    const reg = brand?.regions?.find((r) => r.key === region)
    return Boolean(reg) && reg.soldOut === false
  }
  const back = []
  const rest = []
  for (const w of list) (inStock(w.product) ? back : rest).push(w)
  return { back, rest }
}

// Drop entries whose product left the catalogue entirely (no region for it at all) once 90 days have passed since it
// was added. A product still in the catalogue (sold out or in stock) is never dropped here.
export function cleanGone(list, brands, now = Date.now()) {
  const present = (product) => {
    const [brandKey, region] = product.split('|')
    const brand = brands.find((b) => b.key === brandKey)
    return Boolean(brand?.regions?.some((r) => r.key === region))
  }
  return list.filter((w) => present(w.product) || now - (w.since || 0) < GONE_MS)
}

// ---- Storage (dibs.watch), this device only ------------------------------------------------------------------------
const store = () => { try { return globalThis.localStorage ?? null } catch { return null } }
const readList = (key) => { try { const v = store()?.getItem(key); const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : [] } catch { return [] } }
const writeList = (key, list) => { try { store()?.setItem(key, JSON.stringify(list)) } catch { /* private mode: drop it */ } }
const ping = () => { try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(WATCH_EVENT)) } catch { /* no window */ } }

export const getWatch = () => readList(WATCH_KEY)
export const isWatched = (product) => hasProduct(readList(WATCH_KEY), product)
export function watchAdd({ product, label, goalId = null }) { writeList(WATCH_KEY, addEntry(readList(WATCH_KEY), { product, label, goalId }, Date.now())); ping() }
export function watchRemove(product) { writeList(WATCH_KEY, removeEntry(readList(WATCH_KEY), product)); ping() }

// Watch a sold-out goal's product once, without asking (spec section 3). The goalId is remembered so a remount never
// re-adds it after the user pressed Stop. Returns nothing; the Notice reads isWatched() for the toggle state.
export function autoWatchGoal({ goalId, product, label }) {
  if (!goalId || !product) return
  const auto = readList(WATCH_AUTO_KEY)
  if (auto.includes(goalId)) return
  writeList(WATCH_AUTO_KEY, [...auto, goalId])
  watchAdd({ product, label, goalId })
}

// Where a Back in stock banner tap goes: the goal when a single watched product has one, else the brand sheet on that
// region; several at once open the catalogue. Pure, so App.jsx and the test agree.
export function bannerTarget(items = []) {
  if (items.length === 1) {
    const w = items[0]
    if (w.goalId) return { route: 'goal', params: { goalId: w.goalId } }
    const [brandKey, region] = w.product.split('|')
    return { route: 'catalog', params: { openBrand: brandKey, openRegion: region } }
  }
  return { route: 'catalog', params: {} }
}

// Called after every catalogue load / refresh (only when the list came from the server, App.jsx). Cleans gone products,
// picks the products now back in stock, writes the remaining list, and returns the back-in-stock entries for the banner
// (so the diff fires once per product). Never touches the network.
export function collectBackInStock(brands, now = Date.now()) {
  const before = readList(WATCH_KEY)
  const cleaned = cleanGone(before, brands, now)
  const { back, rest } = pickBack(cleaned, brands)
  if (back.length || rest.length !== before.length) { writeList(WATCH_KEY, rest); ping() }
  return back
}
