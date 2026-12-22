// 2.1.3: the catalogue loads AFTER Home is fresh (App.jsx start), so the screens that read it during render must wait
// for it and re-render when it lands (lib/useCatalog.js useCatalogReady, fed by lib/catalog.js subscribe/notify).
// JSX is read as text (same approach as more.test.js); the catalogue signal itself is exercised in catalog.test.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
const HOOK = read('./useCatalog.js')
const READY = read('../components/ReadyState.jsx')
const CARDTODAY = read('../components/CardToday.jsx')
const BRANDSHEET = read('../components/BrandSheet.jsx')
const CATALOG = read('../screens/Catalog.jsx')
const REDEEM = read('../screens/Redeem.jsx')
const PLAN = read('../screens/Plan.jsx')
const CARDISSUE = read('../components/CardIssue.jsx')

test('useCatalogReady is a useSyncExternalStore hook over the catalogue signal', () => {
  assert.match(HOOK, /useSyncExternalStore/)
  assert.match(HOOK, /subscribeCatalog/)
  assert.match(HOOK, /catalogState/)
  assert.match(HOOK, /export function useCatalogReady/)
})

test('Home ready state waits for the catalogue: no ready/buy state from a missing item', () => {
  // useReady subscribes and returns null until loaded, so a goal keeps its normal saving display meanwhile.
  assert.match(READY, /useCatalogReady/)
  assert.match(READY, /if \(!isReady \|\| !loaded\) return null/)
  // Welcome back (non-hook) is guarded the same way.
  assert.match(READY, /!catalogLoaded\(\)/)
})

test('Home card-today waits for the catalogue', () => {
  assert.match(CARDTODAY, /useCatalogReady/)
  assert.match(CARDTODAY, /if \(!goal \|\| !loaded\) return null/)
})

test('Get it now is hidden until the catalogue is loaded', () => {
  assert.match(BRANDSHEET, /useCatalogReady/)
  assert.match(BRANDSHEET, /const canInstant = loaded &&/)
})

test('Catalog shows a loading state, not the three-value fallback, while loading', () => {
  assert.match(CATALOG, /useCatalogReady/)
  assert.match(CATALOG, /\{!loaded \?/)
  assert.match(CATALOG, /cat_loading/)
  // The brand grid (GiftTile) sits in the loaded branch: it cannot render over the fallback while loading.
  const loadingAt = CATALOG.indexOf('{!loaded ?')
  const elseAt = CATALOG.indexOf(') : (', loadingAt)
  const gridAt = CATALOG.indexOf('gift-grid')
  assert.ok(loadingAt >= 0 && elseAt > loadingAt && gridAt > elseAt, 'the grid renders only once loaded')
})

test('Redeem keeps the request behind a loading gate until the catalogue is loaded', () => {
  assert.match(REDEEM, /useCatalogReady/)
  // The loading return comes before getInvoice / the Continue button, so Pay / Continue are unreachable until loaded.
  const gateAt = REDEEM.indexOf('if (!loaded || (instant && !goal))')
  const getInvoiceAt = REDEEM.indexOf('const getInvoice =')
  const continueAt = REDEEM.indexOf('redeem_continue')
  assert.ok(gateAt >= 0 && gateAt < getInvoiceAt && gateAt < continueAt, 'the loading gate precedes the request and the Continue button')
  // The instant-buy record is created only once the catalogue is loaded.
  assert.match(REDEEM, /if \(!instant \|\| !loaded \|\| instantId\) return undefined/)
})

test('Plan waits for the catalogue before pricing a new goal', () => {
  assert.match(PLAN, /useCatalogReady/)
  assert.match(PLAN, /if \(!loaded\) \{/)
})

test('CardIssue re-checks availability when the catalogue lands', () => {
  assert.match(CARDISSUE, /useCatalogReady/)
})

test('cat_loading exists in en, fr and es, no em dash or "!"', () => {
  for (const l of ['en', 'fr', 'es']) {
    const s = makeT(l)('cat_loading')
    assert.ok(s && s.length > 3, `cat_loading ${l}`)
    assert.ok(!s.includes('—') && !s.replace(/Dibs!/g, '').includes('!'), `cat_loading ${l} clean`)
  }
})
