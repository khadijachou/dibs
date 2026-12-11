import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// Map-backed localStorage stand-in (defaultRegion and goals read it).
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { catalogBrands, defaultRegion, worksLine, worksText } = await import('./brands.js')
const { setPref } = await import('./prefs.js')
const { goalVersion, startVersion } = await import('./version.js')
const { cardChangePatch } = await import('./availability.js')
const { detailText, itemLabel } = await import('./itemName.js')
const { makeT } = await import('./i18n.js')

const NBSP = String.fromCharCode(0xa0)
const plain = (s) => s.replace(/[  ]/g, ' ')
const W = (en) => ({ en, fr: `fr ${en}`, es: `es ${en}` })
const item = (slug, value, region, currency, worksWith, usd = Number(value)) => ({
  id: `${slug}-${value}`, name: 'Netflix', detail: `${value} ${currency}`, faceValue: value, usd, live: true, sold: true, inStock: true,
  region, currency, worksWith, shopUrl: `https://www.bitrefill.com/${slug}/`,
})
const CATALOG = [
  item('netflix-eu', '50', 'Europe', 'EUR', W('For Netflix accounts in Europe'), 55.58),
  item('netflix-usa', '60', 'USA', 'USD', W('For Netflix accounts in the USA')),
  item('netflix-eu', '25', 'Europe', 'EUR', W('For Netflix accounts in Europe'), 27.79),
  item('netflix-usa', '30', 'USA', 'USD', W('For Netflix accounts in the USA')),
  item('netflix-united-kingdom', '50', 'UK', 'GBP', W('For Netflix accounts in the UK'), 66.49),
  { ...item('steam-usa', '20', 'USA', 'USD', W('For Steam accounts with a USD wallet'), 22.46), name: 'Steam gift card' },
  { ...item('fortnite-uk-united-kingdom', '10', 'UK', 'GBP', W('For Epic Games accounts in the UK'), 13.67), name: 'Fortnite gift card' },
]
const brand = (key) => catalogBrands(CATALOG).find((b) => b.key === key)

beforeEach(() => store.clear())

test('catalogBrands: Netflix has its versions apart, in order USA, Europe, UK; one-version brands have one', () => {
  const nf = brand('netflix')
  assert.deepEqual(nf.regions.map((r) => r.key), ['USA', 'Europe', 'UK'])
  assert.deepEqual(nf.regions[0].items.map((i) => i.id), ['netflix-usa-30', 'netflix-usa-60'])
  assert.deepEqual(nf.regions[1].items.map((i) => i.id), ['netflix-eu-25', 'netflix-eu-50'])
  assert.equal(nf.regions[1].currency, 'EUR')
  assert.equal(brand('steam').regions.length, 1)
  for (const b of catalogBrands(CATALOG)) {
    for (const r of b.regions) for (const l of ['en', 'fr', 'es']) assert.ok(r.worksWith?.[l], `${b.key} ${r.key} ${l}`)
  }
})

test('catalogBrands: brand.items is the default version, never USA and Europe mixed', () => {
  const nf = brand('netflix')
  assert.deepEqual(nf.items, nf.regions.find((r) => r.key === nf.defaultRegion).items)
  assert.ok(nf.items.every((i) => i.region === 'USA'))
  setPref('netflix', 'Europe')
  const again = brand('netflix')
  assert.equal(again.defaultRegion, 'Europe')
  assert.ok(again.items.every((i) => i.region === 'Europe'))
})

test('default version: the saved version wins, else USA, else the first; a EUR host fiat or language changes nothing', () => {
  // Anything the app might know about the user's money or language: none of it is read.
  store.set('dibs.fiat', 'EUR')
  store.set('dibs.lang', 'fr')
  assert.equal(defaultRegion(brand('netflix')).key, 'USA')
  store.set('dibs.prefs', JSON.stringify({ netflix: 'UK' }))
  assert.equal(defaultRegion(brand('netflix')).key, 'UK')
  store.set('dibs.prefs', JSON.stringify({ netflix: 'Nigeria' })) // not sold for this brand: ignored
  assert.equal(defaultRegion(brand('netflix')).key, 'USA')
  assert.equal(defaultRegion(brand('fortnite')).key, 'UK', 'no USA version: the brand\'s first')
})

test('an old goal (steam-20, no region) still resolves its item, USA and the Steam USA line', () => {
  const goal = { id: 'g', itemId: 'steam-20', itemName: 'Steam gift card', itemDetail: '20 USD', usd: 22.48, status: 'saving', deposits: [] }
  const v = goalVersion(goal) // the catalogue is not loaded here: the fallback list (lib/catalog.js) answers
  assert.equal(v.region, 'USA')
  assert.equal(v.currency, 'USD')
  assert.equal(v.worksWith.en, 'For Steam accounts with a USD wallet')
  assert.ok(v.worksWith.fr && v.worksWith.es)
  assert.equal(plain(itemLabel(makeT('en'), goal)), 'Steam gift card · 20 USD')
  assert.equal(worksLine(makeT('en'), v.worksWith), 'For Steam accounts with a USD wallet. Check your account before you call dibs.')
  // An old Netflix Europe goal that the catalogue no longer lists still reads Europe from its EUR value.
  assert.equal(goalVersion({ itemId: 'gone', itemDetail: '25 EUR' }).region, 'Europe')
})

// v1.7.4 fix: the gift picker's version box renders the works-with line through worksText, so the {en,fr,es} object the
// catalogue carries (e.g. Valorant Europe) is turned into a plain string. Rendering the object itself crashed the screen.
test('the gift picker renders works-with as a string, never the {en,fr,es} object', () => {
  const goal = { worksWith: { en: 'For Riot accounts in Europe', fr: 'Pour les comptes Riot en Europe', es: 'Para cuentas Riot en Europa' }, itemDetail: '20 EUR', region: 'Europe', currency: 'EUR' }
  const w = goalVersion(goal).worksWith
  assert.equal(typeof w, 'object') // the catalogue value is a localized object, not a string
  assert.equal(typeof worksText(makeT('en'), w), 'string') // what the picker now passes to React
  assert.equal(worksText(makeT('en'), w), 'For Riot accounts in Europe')
  assert.equal(worksText(makeT('fr'), w), 'Pour les comptes Riot en Europe')
  assert.equal(worksText(makeT('en'), null), '') // no line: renders nothing
})

test('cardChangePatch on a ready goal: deposits and status kept, new item and version set, old card kept', () => {
  const goal = { id: 'g', itemId: 'valorant-usa-24-99', itemName: 'Valorant gift card', itemDetail: '24.99 USD', usd: 24.99, targetNim: 90000,
    status: 'ready', region: 'USA', currency: 'USD', worksWith: W('For Riot accounts in the USA'), deposits: [{ nim: 90000 }], unlockSteps: [{ step: 'remove' }] }
  const eu = { id: 'valorant-eu-20', name: 'Valorant gift card', detail: '20 EUR', usd: 22.23, faceValue: '20', region: 'Europe', currency: 'EUR', worksWith: W('For Riot accounts in Europe') }
  const patch = cardChangePatch(goal, { item: eu, targetNim: 80000, brand: { key: 'valorant', name: 'Valorant' }, nimUsd: 0.00025 })
  const next = { ...goal, ...patch }
  assert.deepEqual(next.deposits, goal.deposits)
  assert.equal(next.status, 'ready')
  assert.deepEqual(next.unlockSteps, goal.unlockSteps)
  assert.equal(next.itemId, 'valorant-eu-20')
  assert.equal(next.region, 'Europe')
  assert.equal(next.currency, 'EUR')
  assert.deepEqual(next.worksWith, eu.worksWith)
  assert.equal(next.targetNim, 80000)
  assert.equal(next.cardChanges.at(-1).itemId, 'valorant-usa-24-99')
  assert.equal(next.cardChanges.at(-1).region, 'USA')
  for (const k of ['deposits', 'status', 'unlockSteps', 'id']) assert.ok(!(k in patch), k)
})

test('detailText: "<value> <currency>" in the user\'s language, thousands separated', () => {
  assert.equal(plain(detailText(makeT('en'), { detail: '20 EUR' })), '20 EUR')
  assert.equal(plain(detailText(makeT('fr'), { detail: '9.99 USD' })), '9,99 USD')
  assert.equal(plain(detailText(makeT('es'), { detail: '9.99 USD' })), '9,99 USD')
  assert.equal(plain(detailText(makeT('en'), { detail: '5000 NGN' })), '5,000 NGN')
  assert.equal(plain(detailText(makeT('fr'), { detail: '5000 NGN' })), '5 000 NGN')
  assert.ok(detailText(makeT('en'), { detail: '20 EUR' }).includes(`20${NBSP}EUR`), 'number and currency never split')
})

// v1.0.7: More > Preferences > Currency (dibs.currency). The saved account first, then the currency's version, then USA.
const CUR = [
  ...CATALOG,
  item('netflix-usa', '5000', 'Nigeria', 'NGN', W('For Netflix accounts in Nigeria'), 3.4),
  { ...item('steam-eur-international', '20', 'Europe', 'EUR', W('For Steam accounts with a EUR wallet'), 22.2), name: 'Steam gift card' },
  { ...item('valorant-usa', '10', 'USA', 'USD', W('For Riot accounts in the USA')), name: 'Valorant gift card' },
]
const curBrand = (key) => catalogBrands(CUR).find((b) => b.key === key)

test('currency: a saved account wins over the currency', () => {
  store.set('dibs.currency', 'EUR')
  setPref('steam', 'USA')
  assert.equal(defaultRegion(curBrand('steam')).key, 'USA')
  setPref('netflix', 'UK')
  store.set('dibs.currency', 'NGN')
  assert.equal(defaultRegion(curBrand('netflix')).key, 'UK')
})

test('currency: EUR, GBP and NGN open their version when the brand has it, else USA, else the first', () => {
  store.set('dibs.currency', 'EUR')
  assert.equal(defaultRegion(curBrand('steam')).key, 'Europe')
  assert.equal(defaultRegion(curBrand('netflix')).key, 'Europe')
  assert.equal(defaultRegion(curBrand('valorant')).key, 'USA', 'no Europe version: USA')
  store.set('dibs.currency', 'GBP')
  assert.equal(defaultRegion(curBrand('netflix')).key, 'UK')
  assert.equal(defaultRegion(curBrand('steam')).key, 'USA', 'no UK version: USA')
  assert.equal(defaultRegion(curBrand('fortnite')).key, 'UK')
  store.set('dibs.currency', 'NGN')
  assert.equal(defaultRegion(curBrand('netflix')).key, 'Nigeria')
  assert.equal(defaultRegion(curBrand('steam')).key, 'USA', 'no Nigeria version: USA')
  assert.equal(defaultRegion(curBrand('fortnite')).key, 'UK', 'no Nigeria and no USA version: the first')
  store.set('dibs.currency', 'USD')
  assert.equal(defaultRegion(curBrand('netflix')).key, 'USA')
  assert.equal(defaultRegion(curBrand('fortnite')).key, 'UK')
})

test('currency: the tiles follow (brand.items is the currency\'s version); choosing a currency saves nothing', () => {
  store.set('dibs.currency', 'EUR')
  const steam = curBrand('steam')
  assert.equal(steam.defaultRegion, 'Europe')
  assert.ok(steam.items.every((i) => i.region === 'Europe'))
  assert.equal(store.get('dibs.prefs'), undefined)
})

test('currency: Auto (or nothing stored) behaves exactly as before, whatever the Nimiq Pay currency', () => {
  store.set('dibs.fiat', 'EUR')
  for (const v of [null, 'auto', 'JPY']) {
    if (v) store.set('dibs.currency', v); else store.delete('dibs.currency')
    assert.equal(defaultRegion(curBrand('steam')).key, 'USA')
    assert.equal(defaultRegion(curBrand('netflix')).key, 'USA')
    assert.equal(defaultRegion(curBrand('fortnite')).key, 'UK')
  }
})

test('worksLine: a line ending in "EE. UU." gets one period, not two', () => {
  const w = { en: 'For H&M in the USA', fr: 'Pour H&M aux États-Unis', es: 'Para H&M en EE. UU.' }
  assert.equal(worksLine(makeT('es'), w), 'Para H&M en EE. UU. Revisa tu cuenta antes de apartarla.')
  assert.equal(worksLine(makeT('en'), w), 'For H&M in the USA. Check your account before you call dibs.')
})

// v1.1.0 brands with several versions: Twitch (USA, Europe, UK), H&M and Nike (USA, UK), Bolt (UK, Nigeria: no USA).
const NEW = [
  ...['twitch-usa:20:USA:USD', 'twitch-eu:20:Europe:EUR', 'twitch-uk:20:UK:GBP', 'handm-usa:20:USA:USD', 'handm-uk:20:UK:GBP',
    'nike-usa:20:USA:USD', 'nike-uk:20:UK:GBP', 'bolt-uk:10:UK:GBP', 'bolt-nigeria:1000:Nigeria:NGN']
    .map((s) => { const [slug, v, r, c] = s.split(':'); return item(slug, v, r, c, W(`For ${slug}`)) }),
]
const newBrand = (key) => catalogBrands(NEW).find((b) => b.key === key)
const opens = () => Object.fromEntries(['twitch', 'handm', 'nike', 'bolt'].map((k) => [k, defaultRegion(newBrand(k)).key]))

test('v1.1.0 brands: their versions, in order', () => {
  assert.deepEqual(newBrand('twitch').regions.map((r) => r.key), ['USA', 'Europe', 'UK'])
  assert.deepEqual(newBrand('handm').regions.map((r) => r.key), ['USA', 'UK'])
  assert.deepEqual(newBrand('nike').regions.map((r) => r.key), ['USA', 'UK'])
  assert.deepEqual(newBrand('bolt').regions.map((r) => r.key), ['UK', 'Nigeria'])
})

test('v1.1.0 brands: Auto and USD open USA; Bolt (no USA version) opens its first, UK', () => {
  for (const v of [null, 'auto', 'USD']) {
    if (v) store.set('dibs.currency', v); else store.delete('dibs.currency')
    assert.deepEqual(opens(), { twitch: 'USA', handm: 'USA', nike: 'USA', bolt: 'UK' }, `currency ${v}`)
  }
})

test('v1.1.0 brands: EUR, GBP and NGN open their version when the brand has it, else USA, else the first', () => {
  store.set('dibs.currency', 'EUR')
  assert.deepEqual(opens(), { twitch: 'Europe', handm: 'USA', nike: 'USA', bolt: 'UK' })
  store.set('dibs.currency', 'GBP')
  assert.deepEqual(opens(), { twitch: 'UK', handm: 'UK', nike: 'UK', bolt: 'UK' })
  store.set('dibs.currency', 'NGN')
  assert.deepEqual(opens(), { twitch: 'USA', handm: 'USA', nike: 'USA', bolt: 'Nigeria' })
})

test('v1.1.0 brands: a saved account wins over the currency', () => {
  store.set('dibs.currency', 'EUR')
  setPref('twitch', 'UK')
  setPref('nike', 'UK')
  setPref('bolt', 'Nigeria')
  assert.deepEqual(opens(), { twitch: 'UK', handm: 'USA', nike: 'UK', bolt: 'Nigeria' })
})

test('currency: an existing goal keeps its own version', () => {
  store.set('dibs.currency', 'EUR')
  const goal = { id: 'g', itemId: 'netflix-usa-30', itemName: 'Netflix', itemDetail: '30 USD', region: 'USA', currency: 'USD', status: 'saving', deposits: [] }
  assert.equal(goalVersion(goal).region, 'USA')
})

// v1.11.6: startVersion, the version the brand sheet opens on. In a Change card flow it opens on the goal's own card
// version, so a goal on, say, Amazon UK never opens on Amazon USA. The helper is pure (accounts and currency passed in).
const sv = (b, goal, { accounts = {}, currency = 'auto' } = {}) => startVersion({ brand: b, versions: b.regions, goal, accounts, currency })

test('startVersion: outside Change card (no goal) is today\'s logic: account, then currency, then USA, then first', () => {
  assert.equal(sv(brand('netflix'), null), 'USA')
  assert.equal(sv(brand('netflix'), null, { currency: 'GBP' }), 'UK')
  assert.equal(sv(brand('netflix'), null, { accounts: { netflix: 'Europe' }, currency: 'GBP' }), 'Europe', 'a saved account wins over the currency')
  assert.equal(sv(newBrand('bolt'), null), 'UK', 'no USA version: the brand\'s first')
  // It lands where defaultRegion does for the same stored currency.
  store.set('dibs.currency', 'GBP')
  assert.equal(sv(brand('netflix'), null, { currency: 'GBP' }), defaultRegion(brand('netflix')).key)
})

test('startVersion: same brand opens on the goal\'s version, even with no account saved', () => {
  const g = (region, currency) => ({ brandKey: 'netflix', region, currency })
  assert.equal(sv(brand('netflix'), g('UK', 'GBP')), 'UK', 'a UK goal opens UK though the default is USA')
  assert.equal(sv(brand('netflix'), g('USA', 'USD')), 'USA')
  assert.equal(sv(brand('netflix'), g('Europe', 'EUR'), { currency: 'GBP' }), 'Europe', 'the goal wins over the currency')
})

test('startVersion: same brand that no longer sells the goal\'s version falls back', () => {
  // Netflix sells USA, Europe, UK, not Nigeria: that version is gone, so today's logic answers.
  assert.equal(sv(brand('netflix'), { brandKey: 'netflix', region: 'Nigeria', currency: 'NGN' }), 'USA')
  // A dropped region whose currency is still sold opens on that currency's version (Germany EUR -> Europe EUR).
  assert.equal(sv(brand('netflix'), { brandKey: 'netflix', region: 'Germany', currency: 'EUR' }), 'Europe')
})

test('startVersion: another brand opens on the goal\'s region when it sells it, else today\'s logic', () => {
  assert.equal(sv(newBrand('handm'), { brandKey: 'netflix', region: 'UK', currency: 'GBP' }), 'UK', 'H&M sells UK')
  assert.equal(sv(newBrand('handm'), { brandKey: 'netflix', region: 'Europe', currency: 'EUR' }), 'USA', 'H&M has no Europe version')
})

test('startVersion: a goal from before card versions (no region) uses today\'s logic', () => {
  assert.equal(sv(brand('netflix'), { itemId: 'netflix-usa-30' }), 'USA')
  assert.equal(sv(brand('netflix'), { itemId: 'x' }, { currency: 'GBP' }), 'UK')
})
