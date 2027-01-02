// Goal records. Week 1: kept in device storage, keyed by the user's address.
// Swap this module for server calls later; screens only use the functions below.
//
// A goal is an envelope over the user's single staker: the chain holds one stake,
// this ledger says how much of it belongs to each goal.
import { versionOf } from './version.js'
import { savePref } from './prefs.js'
import { removeTag } from './occasions.js'
import { clearOrder } from './orders.js'

// v1.2.9: one key for every address. Nimiq Pay rotates the funded address, which once left copies of the same
// goal under six keys on one phone. Goals now live under this one key; the address is still passed in (callers do
// not change), it is simply no longer part of the key. The one-time move of the old dibs.goals.<address> keys into
// here is lib/goalsMove.js (run at launch instead of adoptGoals). The old keys are never written again.
const key = () => 'dibs.goals'

function read(address) {
  try { return JSON.parse(localStorage.getItem(key(address))) || [] } catch { return [] }
}
function write(address, goals) {
  try { localStorage.setItem(key(address), JSON.stringify(goals)) } catch { /* storage blocked */ }
  // Tells the app the ledger changed (App.jsx runs the badge check). Display only; no window under node --test.
  try { window.dispatchEvent(new Event('dibs:goals')) } catch { /* no window */ }
}

export function listGoals(address) {
  return read(address)
}

// v2.1 "Get it now": an instant buy is stored in this same ledger as a record with kind: 'instant' (no deposits, no
// unlock steps, no target). isSavingGoal tells the two apart so instant records never count in a saving list or total
// (Home, Savings, progress, Insights, Year recap, rankGoals, Friends/boards totals). They show only in History (as
// "Bought now"), Done and Collection. A record with no kind is a saving goal, exactly as before.
export const isSavingGoal = (g) => g?.kind !== 'instant'

// v2.1 "Get it now": the pay lock (dibs.pending, BUG-03) read, shared by Redeem and dropInstant so both judge
// "a payment for this record may be in flight" by the same rule: an unknown-outcome payment is locked to a record id
// as { kind: 'pay', goalId }. Read only; Redeem still writes and clears the lock (that logic is unchanged).
const PENDING_KEY = 'dibs.pending'
export function payLockFor(id) {
  try { const p = JSON.parse(localStorage.getItem(PENDING_KEY)); return p?.kind === 'pay' && p.goalId === id ? p : null } catch { return null }
}

export function getGoal(address, id) {
  return read(address).find((g) => g.id === id) || null
}

export function createGoal(address, { item, targetNim, deadline, brand = null, nimUsd = null }) {
  const goal = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    itemId: item.id,
    itemName: item.name,
    itemDetail: item.detail,
    usd: item.usd,
    faceValue: item.faceValue || null,
    ...versionOf(item), // region, currency, worksWith: the card version the user picked (lib/version.js)
    targetNim,
    deadline,
    brandKey: brand?.key || null,
    brandName: brand?.name || null,
    logo: brand?.logo || null,
    nimUsdAtCreate: nimUsd,
    deposits: [],
    unlockSteps: [], // { step: 'deactivate'|'retire'|'remove', tx, at }
    status: 'saving', // saving -> unlocking -> ready -> redeemed, or saving -> unlocking -> withdrawn
    payment: null, // { hash, swapId, at, orderId }
    createdAt: new Date().toISOString(),
  }
  goal.updatedAt = goal.createdAt // stamp: adoptGoals keeps the newer copy of a goal saved under two addresses
  write(address, [goal, ...read(address)])
  savePref(brand, goal.region) // Your accounts: the version just used, for brands with 2+ versions (last one wins)
  return goal
}

// v2.1 "Get it now": create the instant-buy record, status 'buying' (Redeem flips it to 'redeemed' on payment, exactly
// as a goal, and saves the order on it the same way). Same card fields as a goal so Redeem, Done, History and Collection
// read it unchanged; no deposits, no unlock steps, targetNim 0 so it never counts as a saving goal. priceUsd / nim keep
// the card's price and NIM at purchase. Never calls savePref: a one-tap buy is not a version choice to remember.
export function createInstant(address, { item, brand = null, nimUsd = null, nim = null }) {
  const rec = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    kind: 'instant',
    itemId: item.id,
    itemName: item.name,
    itemDetail: item.detail,
    usd: item.usd,
    faceValue: item.faceValue || null,
    ...versionOf(item), // region, currency, worksWith
    targetNim: 0,
    brandKey: brand?.key || null,
    brandName: brand?.name || null,
    logo: brand?.logo || null,
    priceUsd: item.usd,
    nimAtPurchase: nim,
    nimUsdAtCreate: nimUsd,
    deposits: [],
    unlockSteps: [],
    status: 'buying', // buying -> redeemed, or dropped if the user leaves before paying
    payment: null,
    createdAt: new Date().toISOString(),
  }
  rec.updatedAt = rec.createdAt
  write(address, [rec, ...read(address)])
  return rec
}

// Every change to a goal goes through here (addDeposit and settleGoal too) and stamps updatedAt.
export function updateGoal(address, id, patch) {
  const updatedAt = new Date().toISOString()
  const goals = read(address)
  // resume checkout (2.2.1): any change that swaps the card (itemId) drops the goal's stored locked price, so Redeem
  // and the Home row never restore an order for a card the goal no longer holds. itemId encodes the value and region
  // (steam-5 vs steam-20, amazon_com-usa-10 vs -uk-10), so this one check covers Change card and every value/region
  // swap. cardChangePatch (the changeFor flow) is the only path that changes it today; any future one is covered too.
  const before = goals.find((g) => g.id === id)
  if (before && patch && 'itemId' in patch && patch.itemId !== before.itemId) clearOrder(id)
  const next = goals.map((g) => (g.id === id ? { ...g, ...patch, updatedAt } : g))
  write(address, next)
  return next.find((g) => g.id === id)
}

export function addDeposit(address, id, { nim, tx, id: depositId = null, from = null, chipHash = null }) {
  const g = getGoal(address, id)
  if (!g) return null
  // v2.2 "chip in": a deposit that adds a friend's chip-in carries `from` (the friend id, display only) and, since
  // v2.2.2, `chipHash` (the chip-in's transaction hash) so the owner's thanks belongs to the right chip-in. Both are
  // omitted when absent so an ordinary deposit keeps the exact shape it always had.
  const dep = { id: depositId, nim, tx, at: new Date().toISOString() }
  if (from) dep.from = from
  if (chipHash) dep.chipHash = chipHash
  return updateGoal(address, id, { deposits: [...g.deposits, dep] })
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))

// Moves NIM between two goals in the ledger only. One staker holds both, so nothing moves on chain:
// a negative entry on the source and the same positive entry on the target keep savedNim a plain sum.
// `name` keeps the other goal's label so the row still reads well after that goal is deleted.
export function moveNim(address, fromId, toId, nim) {
  const goals = read(address)
  const from = goals.find((g) => g.id === fromId)
  const to = goals.find((g) => g.id === toId)
  if (!from || !to || fromId === toId) throw new Error('Goal not found')
  if (from.status !== 'saving' || to.status !== 'saving') throw new Error('Both goals must be saving')
  if (!(nim > 0) || nim > savedNim(from)) throw new Error('Amount out of range')
  const at = new Date().toISOString()
  const label = (g) => `${g.itemName} · ${g.itemDetail}`
  const next = goals.map((g) => {
    if (g.id === fromId) return { ...g, deposits: [...g.deposits, { id: newId(), nim: -nim, kind: 'move', to: toId, name: label(to), at }], updatedAt: at }
    if (g.id === toId) return { ...g, deposits: [...g.deposits, { id: newId(), nim, kind: 'move', from: fromId, name: label(from), at }], updatedAt: at }
    return g
  })
  write(address, next)
  return { from: next.find((g) => g.id === fromId), to: next.find((g) => g.id === toId) }
}

// Keep NIM in the wallet (v1.2.11). picks = [{ goalId, nim }]: each picked goal stops counting that much NIM, so the
// goals no longer count more than the staker holds (the Savings gap, lib/stakeGap.js). Ledger only, no chain write:
// a negative 'kept' entry on each picked goal lowers savedNim. Validates everything first, then writes once (or throws
// and writes nothing). Modelled on moveNim. Never touches a goal the user did not pick.
export function keepInWallet(address, picks = []) {
  const goals = read(address)
  if (!Array.isArray(picks) || !picks.length) throw new Error('Nothing to keep')
  const seen = new Set()
  for (const p of picks) {
    const g = goals.find((x) => x.id === p?.goalId)
    if (!g) throw new Error('Goal not found')
    if (g.status !== 'saving') throw new Error('Goal is not saving')
    if (!Number.isInteger(p.nim) || p.nim <= 0 || p.nim > savedNim(g)) throw new Error('Amount out of range')
    if (seen.has(p.goalId)) throw new Error('Goal listed twice')
    seen.add(p.goalId)
  }
  const at = new Date().toISOString()
  const byId = new Map(picks.map((p) => [p.goalId, p.nim]))
  const next = goals.map((g) => (
    byId.has(g.id)
      ? { ...g, deposits: [...g.deposits, { id: newId(), nim: -byId.get(g.id), kind: 'kept', at }], updatedAt: at }
      : g
  ))
  write(address, next)
  return next
}

// A goal can be deleted when it holds 0 NIM and no unlock of it is in progress (mainnet 10 Nov: a 0 % duplicate
// of a goal in its unlock could not be removed).
export const deletable = (g) => Boolean(g) && savedNim(g) === 0 && ['saving', 'redeemed', 'withdrawn'].includes(g.status)

// The other goal whose unlock is running (chain state waiting, ready or remove), if any. One staker holds every
// goal, so only one unlock can run at a time: a second one would read the first one's inactive NIM as its own.
export const unlockRunning = (address, exceptId = null) =>
  read(address).find((g) => g.id !== exceptId && g.status === 'unlocking') || null

// The open goal (not bought, not withdrawn) for this card, if any. Recovery links to it, never adds a second one.
export const openGoalFor = (goals, itemId) =>
  goals.filter((g) => isSavingGoal(g) && g.itemId === itemId && g.status !== 'redeemed' && g.status !== 'withdrawn')
    .sort((a, b) => savedNim(b) - savedNim(a) || String(a.createdAt).localeCompare(String(b.createdAt)))[0] || null

// The open goal for this card other than `exceptId` (Change card: the goal being changed does not count).
export const cardTakenBy = (goals, itemId, exceptId = null) => openGoalFor(goals.filter((g) => g.id !== exceptId), itemId)

// Deleted goals never come back. Every copy is removed from every address it was saved under (Nimiq Pay rotates
// the funded address), and the id is kept in a device-wide list that adoptGoals and later merges respect.
const DELETED = 'dibs.deleted'
export const deletedIds = () => { try { return new Set(JSON.parse(localStorage.getItem(DELETED)) || []) } catch { return new Set() } }
function forget(ids) {
  if (!ids.length) return
  const gone = deletedIds()
  for (const id of ids) gone.add(id)
  try { localStorage.setItem(DELETED, JSON.stringify([...gone])) } catch { /* storage blocked */ }
  // Strip the deleted ids from the one main list only. The old dibs.goals.<address> keys are left untouched by this
  // release (the id is remembered in dibs.deleted, so a stray copy never comes back through the move).
  let list
  try { list = JSON.parse(localStorage.getItem(key())) || [] } catch { return }
  const kept = list.filter((x) => !gone.has(x?.id))
  if (kept.length !== list.length) try { localStorage.setItem(key(), JSON.stringify(kept)) } catch { /* storage blocked */ }
}

// Deletes an empty goal everywhere on this device.
export function removeGoal(address, id) {
  const g = getGoal(address, id)
  if (!g) throw new Error('Goal not found')
  if (!deletable(g)) throw new Error('Goal still holds NIM')
  forget([id])
  clearOrder(id) // resume checkout (2.2.1): a deleted goal keeps no stored locked price
  removeTag(id) // v1.11.1 part 2: drop the goal's occasion tag (lib/occasions.js) when the goal is gone
}

// v2.1 "Get it now": drop an instant-buy record the user left BEFORE anything could hold money, so History never shows
// an empty "Bought now" row. Removes a 'buying' instant record ONLY when nothing may hold a payment: no payment saved,
// no invoice/order ever requested (orderRequested, set by Redeem once getInvoice succeeds), and no pay lock for its id
// (an unknown outcome, TRANSACTION_OUTCOME_UNKNOWN). If any of those hold, the record stays so the order and code can
// still be recovered. A paid (redeemed) record always stays.
export function dropInstant(address, id) {
  const g = getGoal(address, id)
  if (!g || g.kind !== 'instant' || g.status !== 'buying' || g.payment) return
  if (g.orderRequested || payLockFor(id)) return
  forget([id])
  clearOrder(id) // resume checkout (2.2.1): the record is gone, so its stored locked price goes too
}

// v2.1 "Get it now": at launch, remove instant records left 'buying' by a crashed session: no payment, no order ever
// requested, no pay lock, and older than an hour. Never touches a record that may hold money (payment, order or lock),
// nor a saving goal. Mirrors dropInstant's safety rule, with the age gate for the crash case.
const STALE_INSTANT_MS = 3_600_000
export function tidyInstant(address, now = Date.now()) {
  const stale = read(address).filter((g) => g && g.kind === 'instant' && g.status === 'buying' && !g.payment
    && !g.orderRequested && !payLockFor(g.id) && Date.parse(g.createdAt) < now - STALE_INSTANT_MS)
  if (stale.length) forget(stale.map((g) => g.id))
}

// Which copy of the same goal to keep: true when copy a should replace copy b (on a tie, b stays).
// Both stamped (updatedAt): the newer one. Only one stamped: that one (written by v1.1.9 or later, so the live copy).
// Neither stamped: the one furthest along (redeemed or withdrawn > ready > unlocking > saving), then the one with more
// unlock steps, then the one with more deposits.
const STATUS_RANK = { saving: 0, unlocking: 1, ready: 2, redeemed: 3, withdrawn: 3 }
const stampOf = (g) => { const t = Date.parse(g?.updatedAt); return t > 0 ? t : null }
export function newerCopy(a, b) {
  const ta = stampOf(a)
  const tb = stampOf(b)
  if (ta != null && tb != null) return ta > tb
  if (ta != null || tb != null) return ta != null
  const rank = (STATUS_RANK[a.status] ?? 0) - (STATUS_RANK[b.status] ?? 0)
  if (rank) return rank > 0
  const steps = (a.unlockSteps?.length || 0) - (b.unlockSteps?.length || 0)
  if (steps) return steps > 0
  return (a.deposits?.length || 0) > (b.deposits?.length || 0)
}

export const savedNim = (goal) => goal.deposits.reduce((s, d) => s + d.nim, 0)
export const progress = (goal) => Math.min(1, savedNim(goal) / goal.targetNim)

// Sum of NIM all goals still keep in the staker (used to compute the new active balance on unlock).
export function stakedInGoals(address) {
  return read(address)
    .filter((g) => g.status === 'saving' || g.status === 'unlocking')
    .reduce((s, g) => s + savedNim(g), 0)
}

// Does this device remember creating a staker? Used when no RPC read is available.
export const stakerFlag = {
  get: (address) => { try { return localStorage.getItem(`dibs.hasStaker.${address}`) === '1' } catch { return false } },
  set: (address) => { try { localStorage.setItem(`dibs.hasStaker.${address}`, '1') } catch { /* ignore */ } },
}

// The merge rules that used to run at every launch. v1.2.9 moved the launch path to lib/goalsMove.js (one-time move
// into the single key); adoptGoals is kept here as the reference those rules are ported from (and the move reuses
// newerCopy, openGoalFor, deletable from this file). It is no longer called at launch.
// Goals used to be stored under the funded address, and that address can change: on 7 Nov, after a Remove, Nimiq Pay
// stopped listing NQ80... and listed a new funded NQ64... instead. So this merged goals saved under ANY address on
// this device into the current one, and never lost a goal to a rotation. When the same goal is saved under two
// addresses, the right copy wins (newerCopy), not simply the one under the current address (13 Nov: an old
// 'unlocking' copy beat the 'ready' one and offered Stop staking again). Copies are never merged with each other.
// Recovery (10 Nov, after a reinstall): never a second open goal for the same card. An empty copy is dropped
// when a goal for that card is already open; an empty open goal here gives way to a funded one found elsewhere.
export function adoptGoals(address) {
  const gone = deletedIds()
  let keys = []
  try { keys = Object.keys(localStorage).filter((k) => k.startsWith('dibs.goals.') && k !== key()) } catch { return }
  const mine = read(address)
  const ids = new Set(mine.map((g) => g.id))
  const best = new Map() // id -> the best copy saved under another address
  for (const k of keys) {
    let goals = []
    try { goals = JSON.parse(localStorage.getItem(k)) || [] } catch { /* skip */ }
    for (const g of goals) {
      if (!g || !g.id) continue
      const cur = best.get(g.id)
      if (!cur || newerCopy(g, cur)) best.set(g.id, g)
    }
  }
  const extra = [...best.values()].filter((g) => !ids.has(g.id))
  for (const g of extra) ids.add(g.id)
  const dropped = [...ids].filter((id) => gone.has(id)) // deleted earlier: copies still lying around go too
  // A goal saved here too: another address's copy replaces it only when that copy is the right one.
  let replaced = 0
  let all = mine.filter((g) => !gone.has(g.id)).map((g) => {
    const other = best.get(g.id)
    if (other && newerCopy(other, g)) { replaced++; return other }
    return g
  })
  for (const g of extra) {
    if (gone.has(g.id)) continue
    const open = g.status !== 'redeemed' && g.status !== 'withdrawn'
    const twin = open ? openGoalFor(all, g.itemId) : null
    if (twin && savedNim(g) === 0 && deletable(g)) { dropped.push(g.id); continue } // empty copy: link to the open goal
    if (twin && savedNim(twin) === 0 && deletable(twin)) { dropped.push(twin.id); all = all.filter((x) => x.id !== twin.id) } // funded one wins
    all.push(g)
  }
  if (!extra.length && !dropped.length && !replaced) return
  write(address, all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))))
  forget(dropped)
}
