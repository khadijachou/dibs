// Popular picks for the empty Home (Dibs 2.0 part 5): one brand per category, in the CHIPS order, from the live
// region-aware catalogue (catalogBrands), WITHOUT the promo photo requirement. Prefers brands that are not already in
// the promo carousel, so the two rows do not repeat; a category whose brands are all in the promo still contributes
// one, so the row stays full. Pure and display only: no chain, no storage, no network. Picked once per launch with a
// stable seed, so the tiles never move while the screen is open.
import { CHIPS } from './brands.js'

// A small deterministic hash -> [0, 1). Stable for a given number, so a launch's picks never change on re-render and
// the test can pin them.
function rand01(n) {
  let s = (n >>> 0) ^ 0x9e3779b9
  s = Math.imul(s ^ (s >>> 15), 0x85ebca6b) >>> 0
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0
  s = (s ^ (s >>> 16)) >>> 0
  return s / 4294967296
}

// Up to four tiles. brands = catalogBrands() output (already region-filtered); promoKeys = the brand keys currently in
// the promo carousel; seed = the per-launch seed (launchSeed). One brand per category in CHIPS order, preferring a
// brand not in the promo; fewer than four only when fewer categories have a brand; zero means hide the row.
export function popularPicks(brands = [], promoKeys = [], seed = 0) {
  const shown = new Set(promoKeys)
  const picks = []
  CHIPS.forEach((chip, i) => {
    const inChip = brands.filter((b) => b.chip === chip)
    if (!inChip.length) return
    const fresh = inChip.filter((b) => !shown.has(b.key))
    const pool = fresh.length ? fresh : inChip // all promo in this category: still show one
    picks.push(pool[Math.floor(rand01(seed + i * 0x9e3779b1) * pool.length)])
  })
  return picks.slice(0, 4)
}

// One stable seed for the whole app launch, so the picks hold across re-renders and a Welcome remount. Math.random is
// read once, lazily; the pure helper's tests pass their own seed and never call this.
let LAUNCH = null
export function launchSeed() {
  if (LAUNCH == null) LAUNCH = Math.floor(Math.random() * 0x7fffffff)
  return LAUNCH
}
