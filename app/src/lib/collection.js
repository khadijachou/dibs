// The Collection (Dibs 2.0.2): one stamp per brand, worked out on the phone from data the app already has (the goal
// ledger, the recorded badges, the live catalogue). Pure core: buildCollection() takes { goals, catalog, badges } and
// returns the stamps, the per-category sections and the Full Set progress. Nothing here is a money call, reads the
// chain or the server, or leaves the phone. Logos are drawn by BrandLogo from the brand meta, never redrawn here.
import { BRANDS, CHIPS } from './brands.js'
import { BADGES, chipOf } from './badges.js'
import { progress } from './goals.js'

// The page's category order: the live catalog chip order (same as the Catalog chips row).
export const COLLECTION_ORDER = CHIPS
// The five categories that carry a set badge, in the Full Set order (Games, Travel, Streaming, Food, Shopping).
export const SET_CATEGORIES = ['games', 'travel', 'streaming', 'food', 'shopping']
// Gold once a brand has this many cards.
export const GOLD_AT = 3

const isRedeemed = (g) => g.status === 'redeemed'
const isActive = (g) => g.status !== 'redeemed' && g.status !== 'withdrawn'
// The set badge id for a category (player/globe/movie/foodie/unboxed), or null for a category without one.
export const setBadgeFor = (chip) => BADGES.find((b) => b.group === 'set' && b.chip === chip)?.id || null
// Catalogue order index for a brand key (BRANDS order), so stamps of the same state keep a stable, familiar order.
const brandIndex = (key) => { const i = BRANDS.findIndex((b) => b.key === key); return i < 0 ? 999 : i }
// A redemption's date: the saved redemption time, else the payment time, else when the goal was made.
const redeemedAt = (g) => g.payment?.redemption?.at || g.payment?.at || g.createdAt || null

// Brand meta for a key: the live catalogue first (region-aware), then the static BRANDS list (a brand that left the
// catalogue keeps its logo and colour), then a plain fallback from the goal so a stamp always has a name to show.
function brandMeta(key, catalog, goal) {
  return catalog.find((b) => b.key === key)
    || BRANDS.find((b) => b.key === key)
    || { key, name: (goal?.brandName || key || '').replace(/ gift card$/i, ''), chip: 'shopping', logo: null }
}

// One stamp per brand key across the catalogue and every brand ever got. Each: { key, brand, chip, state, count,
// date, pct, gold, inCatalog }. state is 'got' | 'saving' | 'notyet'.
function buildStamps({ goals, catalog }) {
  const catalogKeys = catalog.map((b) => b.key)
  // Group the ledger by brand key.
  const byBrand = new Map()
  for (const g of goals) {
    const key = g.brandKey
    if (!key) continue
    if (!byBrand.has(key)) byBrand.set(key, [])
    byBrand.get(key).push(g)
  }
  // Every key to show: the catalogue, plus any brand with a redeemed card that has since left the catalogue.
  const keys = new Set(catalogKeys)
  for (const [key, list] of byBrand) if (list.some(isRedeemed)) keys.add(key)

  return [...keys].map((key) => {
    const list = byBrand.get(key) || []
    const redeemed = list.filter(isRedeemed)
    const active = list.filter(isActive)
    const brand = brandMeta(key, catalog, list[0])
    const base = { key, brand, chip: brand.chip, inCatalog: catalogKeys.includes(key) }
    if (redeemed.length > 0) {
      const date = redeemed.map(redeemedAt).filter(Boolean).sort()[0] || null
      return { ...base, state: 'got', count: redeemed.length, date, pct: 0, gold: redeemed.length >= GOLD_AT }
    }
    if (active.length > 0) {
      const top = active.slice().sort((x, y) => progress(y) - progress(x))[0]
      const pct = Math.round(progress(top) * 100)
      return { ...base, state: 'saving', count: 0, date: null, pct, gold: false, goalId: top.id }
    }
    return { ...base, state: 'notyet', count: 0, date: null, pct: 0, gold: false }
  })
}

// Sort key within a state: got by card count (most first), saving by percent (highest first), both falling back to
// catalogue order; not yet stays in catalogue order.
const STATE_RANK = { got: 0, saving: 1, notyet: 2 }
function sortStamps(stamps) {
  return stamps.slice().sort((a, b) => {
    if (STATE_RANK[a.state] !== STATE_RANK[b.state]) return STATE_RANK[a.state] - STATE_RANK[b.state]
    if (a.state === 'got' && a.count !== b.count) return b.count - a.count
    if (a.state === 'saving' && a.pct !== b.pct) return b.pct - a.pct
    return brandIndex(a.key) - brandIndex(b.key)
  })
}

// The whole collection for the page and the Profile card. catalog = catalogBrands() output; badges = getBadges() map.
export function buildCollection({ goals = [], catalog = [], badges = {} } = {}) {
  const stamps = sortStamps(buildStamps({ goals, catalog }))
  const got = stamps.filter((s) => s.state === 'got').length
  const total = stamps.length
  // One section per category in the page order, holding the brands of that category (already got/saving/not-yet sorted).
  const categories = COLLECTION_ORDER
    .map((chip) => {
      const brands = stamps.filter((s) => s.chip === chip)
      const badgeId = setBadgeFor(chip)
      return {
        chip,
        brands,
        got: brands.filter((s) => s.state === 'got').length,
        total: brands.length,
        setBadge: badgeId ? { id: badgeId, earned: Boolean(badges[badgeId]) } : null,
      }
    })
    .filter((c) => c.total > 0)
  // Full Set: one got stamp in each of the five set-badge categories. The badge itself is earned from badges.fullset.
  const setN = SET_CATEGORIES.filter((chip) => stamps.some((s) => s.chip === chip && s.state === 'got')).length
  return { stamps, got, total, categories, fullSet: { n: setN, of: SET_CATEGORIES.length, earned: Boolean(badges.fullset) } }
}

// The small preview row for the Profile card: got first (by count), then saving, then not yet. The not-yet fillers
// follow the Popular order when a key list is given (Profile passes popularPicks()), else catalogue order.
export function previewStamps(stamps, n = 5, popularKeys = []) {
  const got = stamps.filter((s) => s.state === 'got')
  const saving = stamps.filter((s) => s.state === 'saving')
  let notyet = stamps.filter((s) => s.state === 'notyet')
  if (popularKeys.length) {
    const rank = (s) => { const i = popularKeys.indexOf(s.key); return i < 0 ? 1000 + brandIndex(s.key) : i }
    notyet = notyet.slice().sort((a, b) => rank(a) - rank(b))
  }
  return [...got, ...saving, ...notyet].slice(0, n)
}

// ---- The stamp moment, shown once per brand (this device only) ------------------------------------------------------
// Like the other once-only moments, kept in its own key: { [brandKey]: 1 }. Display only; never throws.
export const STAMPED_KEY = 'dibs.collection.stamped'
const local = () => { try { return globalThis.localStorage ?? null } catch { return null } }
const readStamped = (store) => { try { const v = store.getItem(STAMPED_KEY); return v == null ? {} : (JSON.parse(v) || {}) } catch { return {} } }

export function brandStamped(key, store = local()) {
  if (!store || !key) return false
  return Boolean(readStamped(store)[key])
}
export function markBrandStamped(key, store = local()) {
  if (!store || !key) return
  try { const m = readStamped(store); m[key] = 1; store.setItem(STAMPED_KEY, JSON.stringify(m)) } catch { /* private mode */ }
}

// One-time migration on the first run of 2.0.2: every brand that already has a redeemed card is marked stamped, so an
// existing user never gets a pop-up for a card they got before the update. Guarded by a stored flag, so it runs once;
// their stamps still show as got on the page. Call it at launch, before any new card can be received.
export const MIGRATED_KEY = 'dibs.collection.migrated'
export function migrateStampedOnce(goals = [], store = local()) {
  if (!store) return
  try {
    if (store.getItem(MIGRATED_KEY)) return
    const m = readStamped(store)
    for (const g of goals) if (isRedeemed(g) && g.brandKey) m[g.brandKey] = 1
    store.setItem(STAMPED_KEY, JSON.stringify(m))
    store.setItem(MIGRATED_KEY, '1')
  } catch { /* private mode: nothing to migrate */ }
}

// At the moment a card is received: is this the first redeemed card from its brand? (The goal is already 'redeemed'.)
export function isFirstBrandCard(goals, brandKey) {
  if (!brandKey) return false
  return goals.filter((g) => g.brandKey === brandKey && isRedeemed(g)).length === 1
}

// The one decision for the Done stamp moment: fire only when the card is received for the first time. Not in details
// mode (opened from History), only when the first-show entrance actually ran for this goal (firstShow, the wasShown
// gate, false on a reopen), only on the first card from its brand, and only if that brand was never stamped (a 2nd
// card, an old card migrated at launch, or one already shown never fires).
export function shouldFireStampMoment({ goals = [], brandKey, mode, firstShow } = {}, store = local()) {
  if (mode === 'details' || !firstShow) return false
  if (!brandKey || !isFirstBrandCard(goals, brandKey) || brandStamped(brandKey, store)) return false
  return true
}

// The set badge this card earned, or null: the per-category badge, when this is the first redeemed card in its chip.
export function setBadgeEarnedBy(goals, brandKey) {
  if (!brandKey) return null
  const chip = chipOf({ brandKey }) // unknown brands count as shopping, exactly as badges.js awards the set badge
  const badgeId = setBadgeFor(chip)
  if (!badgeId) return null
  const inChip = goals.filter((g) => isRedeemed(g) && chipOf(g) === chip)
  return inChip.length === 1 ? badgeId : null
}
