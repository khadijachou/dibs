// "Your year with Dibs" data (v1.11.1 part 4a). Pinned to Europe/Paris so the local-date window (26 Dec to 15 Jan) and
// the "31 Dec 23:30 counts in that year" case run under a real timezone. Goals and deposits are built through the real
// ledger (createGoal / addDeposit / moveNim) and gift tags through lib/gifts.js, never hand-made object literals; only
// the date fields are stamped afterwards (createGoal / addDeposit always stamp "now", which a recap test must control).
process.env.TZ = 'Europe/Paris'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// A Map-backed localStorage, as goals.js / gifts.js expect in a browser (Object.keys lists the saved keys).
function fakeStorage() {
  const store = new Map()
  const api = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
  return new Proxy(api, {
    ownKeys: () => [...store.keys()],
    getOwnPropertyDescriptor: (t, k) => (store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : Reflect.getOwnPropertyDescriptor(t, k)),
  })
}
beforeEach(() => { globalThis.localStorage = fakeStorage() })

const { createGoal, addDeposit, updateGoal, getGoal, moveNim } = await import('./goals.js')
const { setGift, markSent, giftOf, giftGoalIds } = await import('./gifts.js')
const { yearRecap, recapWindow, getYearSeen, setYearSeen } = await import('./yearRecap.js')

const ADDR = 'NQ00 TEST'
const STEAM = { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', usd: 22.48, faceValue: '20' }
const NETFLIX = { id: 'netflix-1m', name: 'Netflix', detail: '1 Month', usd: 15, faceValue: null }
const STEAM_BRAND = { key: 'steam', name: 'Steam', logo: null }

// Local wall-clock time as the ISO instant the code parses back (mo is 0-based).
const iso = (y, mo, d, h = 12, mi = 0) => new Date(y, mo, d, h, mi, 0).toISOString()

// A real goal: created through createGoal, deposits added through addDeposit, then the chosen dates / kinds / status /
// payment stamped on (the ledger always stamps "now", which these tests need to pin). deposits = [{ nim, at, kind? }].
function mkGoal({ item = STEAM, brand = null, targetNim = 10000, createdAt, status, payment, deposits = [] } = {}) {
  const g = createGoal(ADDR, { item, targetNim, deadline: '2027-06-01', brand })
  for (const d of deposits) addDeposit(ADDR, g.id, { nim: d.nim, tx: 't' })
  const built = getGoal(ADDR, g.id).deposits.map((dep, i) => ({
    ...dep, at: deposits[i].at, ...(deposits[i].kind ? { kind: deposits[i].kind } : {}),
  }))
  const patch = { deposits: built }
  if (createdAt) patch.createdAt = createdAt
  if (status) patch.status = status
  if (payment) patch.payment = payment
  return updateGoal(ADDR, g.id, patch)
}

// ---------------------------------------------------------------------------
test('recapWindow: 25 Dec off, 26 Dec on (this year), 15 Jan on (previous year), 16 Jan off', () => {
  assert.deepEqual(recapWindow(iso(2026, 11, 25)), { on: false, year: 2026 })
  assert.deepEqual(recapWindow(iso(2026, 11, 26)), { on: true, year: 2026 })
  assert.deepEqual(recapWindow(iso(2027, 0, 15)), { on: true, year: 2026 })
  assert.deepEqual(recapWindow(iso(2027, 0, 16)), { on: false, year: 2026 })
})

test('a goal with only kind rows counts as saved 0 (move rows are not counted)', () => {
  const a = mkGoal({ targetNim: 1000, createdAt: iso(2026, 10, 1), deposits: [{ nim: 500, at: iso(2026, 10, 2) }] })
  const b = mkGoal({ targetNim: 1000, createdAt: iso(2026, 10, 3), deposits: [] })
  moveNim(ADDR, a.id, b.id, 500) // b now holds a single { nim: 500, kind: 'move' } row and nothing else
  const bNow = getGoal(ADDR, b.id)
  assert.equal(bNow.deposits.length, 1)
  assert.equal(bNow.deposits[0].kind, 'move')

  const r = yearRecap({ goals: [bNow], now: iso(2026, 11, 28) })
  assert.equal(r.saved, 0)
  assert.equal(r.best, null)
  assert.deepEqual(r.months, new Array(12).fill(0))
  assert.equal(r.made, 1) // the goal was still made this year
})

test('earned null makes the pool null', () => {
  const g = mkGoal({ createdAt: iso(2026, 10, 1), deposits: [{ nim: 300, at: iso(2026, 10, 2) }] })
  const r = yearRecap({ goals: [g], earned: null, now: iso(2026, 11, 28) })
  assert.equal(r.pool, null)
})

test('no badges and a null pool skips the pool card; share still closes the deck', () => {
  const g = mkGoal({ createdAt: iso(2026, 10, 1), deposits: [{ nim: 300, at: iso(2026, 10, 2) }] })
  const r = yearRecap({ goals: [g], earned: null, badges: [], now: iso(2026, 11, 28) })
  assert.equal(r.pool, null)
  assert.deepEqual(r.badges, [])
  assert.ok(!r.cardsShown.includes('pool'))
  assert.ok(r.cardsShown.includes('saved')) // it has a counted deposit
  assert.equal(r.cardsShown[r.cardsShown.length - 1], 'share')
})

test('a pool total above 0 and an earned badge show the pool card', () => {
  const g = mkGoal({ createdAt: iso(2026, 10, 1), deposits: [{ nim: 300, at: iso(2026, 10, 2) }] })
  const r = yearRecap({ goals: [g], earned: 38.4, badges: { growing: { at: iso(2026, 10, 5), goalId: null }, sprout: { at: iso(2026, 10, 6), goalId: null } }, now: iso(2026, 11, 28) })
  assert.equal(r.pool, 38.4)
  assert.deepEqual(r.badges, ['growing', 'sprout'])
  assert.ok(r.cardsShown.includes('pool'))
})

test('a sent gift goal that became a card lands in giftsSent with the name', () => {
  const g = mkGoal({
    item: STEAM, brand: STEAM_BRAND, targetNim: 1000, createdAt: iso(2026, 10, 1),
    status: 'redeemed', payment: { hash: 'h', orderId: 'O1', at: iso(2026, 11, 5, 15) },
    deposits: [{ nim: 1000, at: iso(2026, 10, 2) }],
  })
  setGift(g.id, { friendId: 'f1', name: 'Sami', brandKey: 'steam', state: 'claimed', direct: true })
  markSent(g.id)
  assert.equal(giftOf(g.id).state, 'sent')

  const r = yearRecap({ goals: [g], gifts: { [g.id]: giftOf(g.id) }, now: iso(2026, 11, 28) })
  assert.equal(r.cards.length, 1)
  assert.deepEqual(r.cards[0], { brandKey: 'steam', name: 'Steam gift card', value: '20 USD', at: iso(2026, 11, 5, 15) })
  assert.deepEqual(r.giftsSent, [{ name: 'Sami' }])
})

test('a thin year with no card still has a live goal (three weeks old, one deposit)', () => {
  const now = iso(2026, 11, 28)
  const created = iso(2026, 11, 7) // about three weeks before now, same year
  const g = mkGoal({ item: STEAM, brand: STEAM_BRAND, targetNim: 10000, createdAt: created, deposits: [{ nim: 1200, at: iso(2026, 11, 8) }] })
  const r = yearRecap({ goals: [g], earned: null, badges: [], now })
  assert.equal(r.cards.length, 0)
  assert.deepEqual(r.liveGoal, {
    brandKey: 'steam', name: 'Steam gift card', value: '20 USD', saved: 1200, target: 10000, firstDepositAt: iso(2026, 11, 8),
  })
  assert.ok(r.cardsShown.includes('cards')) // the live goal fills the cards slot
})

test('a deposit on 31 Dec 23:30 local is counted in that year', () => {
  const now = iso(2026, 11, 31, 23, 59)
  const g = mkGoal({ targetNim: 10000, createdAt: iso(2026, 11, 1), deposits: [{ nim: 700, at: iso(2026, 11, 31, 23, 30) }] })
  const r = yearRecap({ goals: [g], now })
  assert.equal(r.saved, 700)
  assert.equal(r.months[11], 700) // December
  assert.equal(r.best, 11)
})

test('in January the recap shows the previous year, not the empty new one', () => {
  const now = iso(2027, 0, 10) // 10 Jan 2027: window year is 2026
  const g = mkGoal({
    item: STEAM, brand: STEAM_BRAND, targetNim: 2000, createdAt: iso(2026, 9, 1),
    status: 'redeemed', payment: { hash: 'h', orderId: 'O1', at: iso(2026, 11, 20) },
    deposits: [{ nim: 1000, at: iso(2026, 9, 2) }, { nim: 1000, at: iso(2026, 10, 3) }],
  })
  // A January deposit on a 2027 goal must NOT leak into the 2026 recap.
  const g2027 = mkGoal({ targetNim: 5000, createdAt: iso(2027, 0, 5), deposits: [{ nim: 400, at: iso(2027, 0, 6) }] })

  const r = yearRecap({ goals: [g, g2027], earned: 12, now })
  assert.equal(recapWindow(now).year, 2026)
  assert.equal(r.saved, 2000) // only the two 2026 deposits
  assert.equal(r.months[9], 1000)
  assert.equal(r.months[10], 1000)
  assert.equal(r.made, 1) // only the 2026 goal was made in 2026
  assert.equal(r.reached, 1) // the redeemed goal with 2026 deposits
  assert.equal(r.firstGoalAt, iso(2026, 9, 1))
  assert.equal(r.cards.length, 1)
  assert.equal(r.cards[0].at, iso(2026, 11, 20))
})

test('getYearSeen / setYearSeen round-trip', () => {
  assert.equal(getYearSeen(), null)
  setYearSeen(2026)
  assert.equal(getYearSeen(), 2026)
})

test('giftGoalIds reflects the real gift map used to build giftsSent', () => {
  const g = mkGoal({ brand: STEAM_BRAND, status: 'redeemed', payment: { hash: 'h', orderId: 'O', at: iso(2026, 11, 9) }, createdAt: iso(2026, 10, 1), deposits: [{ nim: 100, at: iso(2026, 10, 2) }] })
  setGift(g.id, { friendId: 'f', name: 'Lee', brandKey: 'steam', state: 'claimed', direct: true })
  markSent(g.id)
  assert.deepEqual(giftGoalIds(), [g.id])
})
