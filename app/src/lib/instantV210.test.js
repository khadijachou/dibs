// Dibs 2.1 "Get it now" (instant buy): an instant record (kind 'instant') lives in the goal ledger but never counts as
// a saving goal. It shows only in History (as "Bought now"), Done and Collection, and earns its own 50 XP. Plus the two
// pure Card-sheet checks (covers, countedInWallet, needsWarning). Pure: plain goal objects, no storage needed here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSavingGoal, createInstant, dropInstant, tidyInstant, payLockFor, getGoal, updateGoal } from './goals.js'
import { covers, countedInWallet, needsWarning } from './instant.js'
import { rankGoals } from './goalOrder.js'
import { profileStats, boughtGoals } from './profileStats.js'
import { xpEvents, XP } from './xp.js'
import { buildTimeline } from './history.js'
import { buildCollection, setBadgeEarnedBy } from './collection.js'
import { yearRecap } from './yearRecap.js'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }

const instantRec = (patch = {}) => ({
  id: 'i1', kind: 'instant', itemId: 'steam-20', itemName: 'Steam gift card', itemDetail: '20 USD', usd: 22.48,
  brandKey: 'steam', brandName: 'Steam', targetNim: 0, deposits: [], unlockSteps: [], nimAtPurchase: 2000,
  status: 'redeemed', payment: { at: '2026-12-10T00:00:00Z', orderId: 'O1', hash: 'h1' }, createdAt: '2026-12-10T00:00:00Z', ...patch,
})
const savingRedeemed = {
  id: 's1', itemId: 'steam-20', brandKey: 'steam', targetNim: 2000, unlockSteps: [{ step: 'deactivate', at: '2026-11-08T00:00:00Z' }],
  deposits: [{ id: 'd1', nim: 2000, at: '2026-11-01T00:00:00Z', tx: 'tx1' }], status: 'redeemed',
  payment: { at: '2026-11-10T00:00:00Z', orderId: 'O2', hash: 'h2' }, createdAt: '2026-11-01T00:00:00Z',
}
const readyGoal = (id, saved, createdAt) => ({ id, itemId: `apple-${saved}`, brandKey: 'apple', targetNim: saved, status: 'ready', deposits: [{ nim: saved, at: createdAt }], unlockSteps: [], createdAt })

// ---- STEP 1: never a saving goal ----------------------------------------------------------------------------------
test('isSavingGoal: an instant record is not a saving goal, a card goal is', () => {
  assert.equal(isSavingGoal(instantRec()), false)
  assert.equal(isSavingGoal(savingRedeemed), true)
  assert.equal(isSavingGoal({ status: 'saving' }), true)
})

test('rankGoals leaves out an instant record (buying or redeemed)', () => {
  const ready = readyGoal('r1', 5000, '2026-10-01T00:00:00Z')
  assert.deepEqual(rankGoals([instantRec(), ready, instantRec({ id: 'i2', status: 'buying' })]).map((g) => g.id), ['r1'])
})

test('profileStats and boughtGoals never count an instant record', () => {
  const s = profileStats([instantRec(), savingRedeemed, { id: 'o', status: 'saving', deposits: [], targetNim: 100 }])
  assert.equal(s.cardsBought, 1, 'only the saved card counts as bought')
  assert.equal(boughtGoals([instantRec(), savingRedeemed]).length, 1)
  // activeGoals: the saving goal counts, the instant record does not.
  assert.equal(s.activeGoals, 1)
})

test('xp: an instant card is 50 XP (its own event kind); a saved card stays 200', () => {
  const ev = xpEvents({ goals: [instantRec()] })
  const inst = ev.filter((e) => e.kind === 'instantCard')
  assert.equal(inst.length, 1)
  assert.equal(inst[0].xp, XP.instantCard)
  assert.equal(inst[0].xp, 50)
  assert.equal(ev.some((e) => e.kind === 'card'), false, 'no 200 XP card event for an instant buy')
  const saved = xpEvents({ goals: [savingRedeemed] }).filter((e) => e.kind === 'card')
  assert.equal(saved.length, 1)
  assert.equal(saved[0].xp, 200)
})

test('yearRecap never counts an instant record as a card or a made goal', () => {
  const now = Date.parse('2026-12-20T00:00:00Z')
  const withInstant = yearRecap({ goals: [savingRedeemed, instantRec()], now })
  const without = yearRecap({ goals: [savingRedeemed], now })
  assert.deepEqual(withInstant.cards, without.cards)
  assert.equal(withInstant.made, without.made)
})

// ---- History: "Bought now" ----------------------------------------------------------------------------------------
test('History lists an instant record as a purchase row flagged instant (titled "Bought now")', () => {
  const row = buildTimeline([instantRec()]).find((e) => e.type === 'purchase')
  assert.ok(row)
  assert.equal(row.instant, true)
  const savedRow = buildTimeline([savingRedeemed]).find((e) => e.type === 'purchase')
  assert.ok(savedRow)
  assert.ok(!savedRow.instant, 'a saved card purchase is not flagged instant')
})

// ---- Collection: counts the brand (stamp + set badge, same redeemed rule) ------------------------------------------
test('Collection counts an instant record: its brand stamp is "got" and the set badge is earned', () => {
  const col = buildCollection({ goals: [instantRec()], catalog: [], badges: {} })
  const steam = col.stamps.find((s) => s.key === 'steam')
  assert.ok(steam)
  assert.equal(steam.state, 'got')
  assert.equal(steam.count, 1)
  // Steam is a Games brand, so the first redeemed Games card earns the 'player' set badge (chipOf, same redeemed rule).
  assert.equal(setBadgeEarnedBy([instantRec()], 'steam'), 'player')
})

// ---- STEP 2: covers / countedInWallet / needsWarning --------------------------------------------------------------
test('covers: true when the balance is at least the card NIM, false below it', () => {
  assert.equal(covers(2000, 1800), true)
  assert.equal(covers(1800, 1800), true)
  assert.equal(covers(1000, 1800), false)
  assert.equal(covers(null, 1800), false)
  assert.equal(covers(2000, 0), false)
})

test('covers follows the value and region (each chip has its own NIM)', () => {
  // A smaller value or a cheaper region is covered where a bigger one is not, at the same balance.
  assert.equal(covers(600, 560), true) // 5 USD USA
  assert.equal(covers(600, 590), true) // 5 USD EU (a touch dearer, still covered)
  assert.equal(covers(600, 2248), false) // 20 USD USA
})

test('countedInWallet names the first ready goal by rankGoals and its waiting NIM', () => {
  const a = readyGoal('r1', 5000, '2026-10-05T00:00:00Z')
  const b = readyGoal('r2', 3000, '2026-10-01T00:00:00Z') // older, same rank: ranks first on the createdAt tie-break
  const { nim, goal } = countedInWallet([a, b], 9000)
  assert.equal(goal.id, 'r2')
  assert.equal(nim, 3000)
  // No ready goal: nothing is counted in the wallet.
  assert.deepEqual(countedInWallet([{ id: 's', status: 'saving', deposits: [{ nim: 100, at: '2026-11-01' }], targetNim: 1000 }], 9000), { nim: 0, goal: null })
})

test('needsWarning fires only when a buy would dip into a ready goal’s waiting NIM', () => {
  const ready = readyGoal('r1', 5000, '2026-10-01T00:00:00Z')
  // balance 6000, card 2000: free after the goal's 5000 is set aside = 1000 < 2000 -> warn.
  assert.equal(needsWarning([ready], 6000, 2000), true)
  // balance 8000, card 2000: free = 3000 >= 2000 -> no warning.
  assert.equal(needsWarning([ready], 8000, 2000), false)
  // Not covered at all: no warning (the button never shows Get it now).
  assert.equal(needsWarning([ready], 1000, 2000), false)
  // No ready goal: no counted NIM, no warning.
  assert.equal(needsWarning([{ id: 's', status: 'saving', deposits: [{ nim: 5000, at: '2026-11-01' }], targetNim: 9000 }], 9000, 2000), false)
})

// ---- strings exist in all three languages -------------------------------------------------------------------------
test('the History label and the instant strings are present in en, fr and es (no em dash, no "!")', () => {
  for (const key of ['hist_bought_now', 'gin_cta', 'gin_cta_sub', 'gin_instant', 'gin_note', 'gin_when', 'gin_today', 'gin_later', 'gin_warn_title', 'gin_warn_body', 'gin_warn_keep', 'gin_warn_use', 'gin_story', 'gin_strip_now', 'gin_send', 'gin_send_sub', 'gin_nudge', 'gin_nudge_cta', 'gin_nudge_x', 'faq_now_q', 'faq_now_a']) {
    for (const lang of ['en', 'fr', 'es']) {
      const v = T[lang](key)
      assert.ok(v && v !== key, `${lang} missing ${key}`)
      assert.ok(!v.includes('—'), `${lang} ${key} em dash`)
      assert.ok(!v.includes('!'), `${lang} ${key} "!"`)
    }
  }
})

// ---- Safety fix: keep instant records that may hold a payment (goals.js + the ledger) -----------------------------
// A Map-backed localStorage stand-in for the ledger-writing helpers (same shape as goals.test.js).
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
const ADDR = 'NQ00 TEST'
const ITEM = { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', usd: 22.48, faceValue: '20', region: 'USA' }
const setLock = (id) => store.set('dibs.pending', JSON.stringify({ kind: 'pay', goalId: id, orderId: 'O9', outcome: 'unknown', at: '2026-12-10T00:00:00Z' }))
const reset = () => store.clear()

test('leave before the invoice: the buying record is dropped', () => {
  reset()
  const rec = createInstant(ADDR, { item: ITEM })
  dropInstant(ADDR, rec.id)
  assert.equal(getGoal(ADDR, rec.id), null)
})

test('leave after the invoice (no payment): the record is kept', () => {
  reset()
  const rec = createInstant(ADDR, { item: ITEM })
  updateGoal(ADDR, rec.id, { orderRequested: true }) // Redeem marks this once getInvoice succeeds
  dropInstant(ADDR, rec.id)
  const g = getGoal(ADDR, rec.id)
  assert.ok(g, 'kept')
  assert.equal(g.status, 'buying')
})

test('leave with a pay lock (unknown outcome): the record is kept and Redeem reopened reads the lock', () => {
  reset()
  const rec = createInstant(ADDR, { item: ITEM })
  setLock(rec.id) // a TRANSACTION_OUTCOME_UNKNOWN payment is locked to this record
  dropInstant(ADDR, rec.id)
  assert.ok(getGoal(ADDR, rec.id), 'kept')
  // Redeem's unknown = !!readPayLock(id), and readPayLock delegates to payLockFor: reopening reads unknown = true.
  assert.ok(payLockFor(rec.id), 'the lock is still readable for the record')
  assert.equal(payLockFor(rec.id).goalId, rec.id)
  assert.equal(payLockFor('someone-else'), null)
})

test('paid: a redeemed record is kept', () => {
  reset()
  const rec = createInstant(ADDR, { item: ITEM })
  updateGoal(ADDR, rec.id, { status: 'redeemed', payment: { orderId: 'O1', at: '2026-12-10T00:00:00Z' } })
  dropInstant(ADDR, rec.id)
  assert.equal(getGoal(ADDR, rec.id).status, 'redeemed')
})

test('startup tidy removes only stale empty buying records', () => {
  reset()
  const now = Date.parse('2026-12-10T12:00:00Z')
  const old = new Date(now - 2 * 3_600_000).toISOString() // 2 h old
  const fresh = new Date(now - 10 * 60_000).toISOString() // 10 min old
  const mk = (patch) => { const r = createInstant(ADDR, { item: ITEM }); return updateGoal(ADDR, r.id, patch) }
  const staleEmpty = mk({ createdAt: old })
  const youngEmpty = mk({ createdAt: fresh })
  const staleWithOrder = mk({ createdAt: old, orderRequested: true })
  const stalePaid = mk({ createdAt: old, status: 'redeemed', payment: { at: old, orderId: 'O1' } })
  const staleWithLock = mk({ createdAt: old }); setLock(staleWithLock.id)
  tidyInstant(ADDR, now)
  assert.equal(getGoal(ADDR, staleEmpty.id), null, 'stale empty buying removed')
  assert.ok(getGoal(ADDR, youngEmpty.id), 'young empty kept (crash window)')
  assert.ok(getGoal(ADDR, staleWithOrder.id), 'stale with an order kept')
  assert.ok(getGoal(ADDR, stalePaid.id), 'paid kept')
  assert.ok(getGoal(ADDR, staleWithLock.id), 'stale with a pay lock kept')
})

test('History lists a kept pending instant record as a pending "Bought now" row, never an empty one', () => {
  const base = { kind: 'instant', brandKey: 'steam', itemName: 'Steam gift card', itemDetail: '20 USD', status: 'buying', deposits: [], unlockSteps: [], payment: null, createdAt: '2026-12-10T00:00:00Z' }
  const pending = { ...base, id: 'p1', orderRequested: true }
  const empty = { ...base, id: 'e1', orderRequested: false }
  const rows = buildTimeline([pending, empty]).filter((r) => r.type === 'purchase')
  assert.equal(rows.length, 1, 'only the record with an order is listed')
  assert.equal(rows[0].goalId, 'p1')
  assert.equal(rows[0].pending, true)
  assert.equal(rows[0].instant, true)
})
