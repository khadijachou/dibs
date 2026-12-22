// Items users can call dibs on. The server is the source of truth (live Bitrefill prices);
// this static list is the fallback when the server is unreachable, and it must stay in sync
// with server/src/index.js. `usd` is what the user pays (Bitrefill payment price), not the face value.
import { api } from './api.js'

// Steam USA's works-with line, as in server/catalog.json (built from the shop's note "Make sure your Steam account is
// set to USD currency").
const STEAM_USA = {
  region: 'USA',
  currency: 'USD',
  worksWith: { en: 'For Steam accounts with a USD wallet', fr: 'Pour les comptes Steam avec un portefeuille en USD', es: 'Para cuentas de Steam con billetera en USD' },
}

export const FALLBACK_CATALOG = [
  { id: 'steam-50', name: 'Steam gift card', detail: '50 USD', faceValue: '50', usd: 56.23, icon: 'game', shopUrl: 'https://www.bitrefill.com/steam-usa/', live: false, inStock: true, ...STEAM_USA },
  { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', faceValue: '20', usd: 22.48, icon: 'game', shopUrl: 'https://www.bitrefill.com/steam-usa/', live: false, inStock: true, ...STEAM_USA },
  { id: 'steam-5', name: 'Steam gift card', detail: '5 USD', faceValue: '5', usd: 5.62, icon: 'game', shopUrl: 'https://www.bitrefill.com/steam-usa/', live: false, inStock: true, ...STEAM_USA },
]

// Lab > 6. Pending catalog: with dibs.catalogPreview = '1' the catalogue also asks for the items marked pending on
// the server (?preview=1). Without it the request is exactly /api/catalog.
export function catalogPreview() {
  try { return localStorage.getItem('dibs.catalogPreview') === '1' } catch { return false }
}

let catalog = FALLBACK_CATALOG
let loaded = false
let fromServer = false

// 2.1.3: the catalogue now loads AFTER Home is fresh (App.jsx), so screens that read findItem / getCatalog /
// catalogBrands during render must be told when it lands and re-render. Subscribers (components/useCatalog.js
// useCatalogReady) are notified whenever loadCatalog / refreshCatalog resolve, success OR failure. `state` is a cached
// object so useSyncExternalStore sees a stable reference until loaded / fromServer actually change.
const listeners = new Set()
let state = { loaded, fromServer }
function notify() {
  if (loaded === state.loaded && fromServer === state.fromServer) return
  state = { loaded, fromServer }
  for (const cb of listeners) cb()
}
export function subscribeCatalog(cb) { listeners.add(cb); return () => { listeners.delete(cb) } }
export function catalogState() { return state }

export async function loadCatalog() {
  if (loaded) return catalog
  try {
    const items = await api.catalog(catalogPreview())
    if (Array.isArray(items) && items.length) { catalog = items; fromServer = true }
  } catch { /* server down: keep the fallback (or the last good list) */ }
  loaded = true
  notify()
  return catalog
}

// Reads the catalogue again (checkout: was the card withdrawn or sold out since launch?). It does not flip `loaded`
// back to false, so a screen already showing the catalogue never drops to a loading state mid-view; it re-fetches and
// notifies on resolve, success or failure.
export async function refreshCatalog() {
  try {
    const items = await api.catalog(catalogPreview())
    if (Array.isArray(items) && items.length) { catalog = items; fromServer = true }
  } catch { /* still down: keep the current list */ }
  loaded = true
  notify()
  return catalog
}

// True once the list comes from the server. The fallback list holds three Steam values only, so card availability
// is never judged from it (lib/availability.js).
export const catalogFromServer = () => fromServer

// True once loadCatalog() has run (the catalogue is on screen). loaded but not fromServer means the server could not
// be reached and only the three-value fallback is showing: the Catalog screen then offers a quiet retry.
export const catalogLoaded = () => loaded

export const getCatalog = () => catalog
export const findItem = (id) => catalog.find((i) => i.id === id) || FALLBACK_CATALOG.find((i) => i.id === id)

// Tests only: back to the state before any load.
export function _resetCatalog() { catalog = FALLBACK_CATALOG; loaded = false; fromServer = false; state = { loaded, fromServer } }
