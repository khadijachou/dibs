// The four brands shown on the floating gift cards of the splash (screens/Splash.jsx). The splash paints before the
// catalogue loads, so it must never wait for it: the brands are saved to localStorage whenever the catalogue has
// loaded (dibs.splashBrands, an array of brand keys), and the next launch reads them from there. With nothing saved
// yet, a fixed set of four well-known brands is used. Display only: no chain, no network.
import { BRANDS, catalogBrands } from './brands.js'
import { popularPicks, launchSeed } from './popularPicks.js'

const KEY = 'dibs.splashBrands'
const DEFAULTS = ['steam', 'amazon', 'apple', 'xbox']

// Save the popular picks (one brand per category) as the splash brands, but only a full set of four: a short list
// (the fallback catalogue, or a region with few categories) is left as it is so the splash keeps four cards.
export function saveSplashBrands() {
  let keys = []
  try { keys = popularPicks(catalogBrands(), [], launchSeed()).map((b) => b.key) } catch { keys = [] }
  if (keys.length < 4) return
  try { localStorage.setItem(KEY, JSON.stringify(keys.slice(0, 4))) } catch { /* private mode */ }
}

// Four known brand keys for the splash: the saved list first, padded from the fixed defaults, skipping anything not in
// BRANDS and any repeat. Always returns four keys.
export function splashBrandKeys() {
  let saved = null
  try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(raw)) saved = raw } catch { /* private mode */ }
  const out = []
  for (const k of [...(saved || []), ...DEFAULTS]) {
    if (typeof k === 'string' && BRANDS.some((b) => b.key === k) && !out.includes(k)) out.push(k)
    if (out.length === 4) break
  }
  return out
}

// The four brand objects (from the static BRANDS list, so no catalogue is needed) for the splash cards.
export function splashBrands() {
  return splashBrandKeys().map((k) => BRANDS.find((b) => b.key === k))
}
