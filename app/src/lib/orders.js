// lib/orders.js — a locked price that survives leaving Redeem (resume checkout, 2.2.1). When the shop locks a price
// (Bitrefill holds it 30 minutes), the order is kept on this device under dibs.orders so the user can leave Redeem and
// come back to the SAME price from Home, without asking the shop again. This device only, NEVER sent anywhere: no stats
// event, no log line, no Friends field, no diagnostics (diagnostics and stats read only named keys, never dibs.orders).
//
// Kept per goal id. The stored record holds ONLY what is needed to show and pay the same invoice: orderId, orderToken,
// invoice, sats, usd, expiresAt, at, plus itemId (the goal's card at the time of the order, so a record for an old card
// is never restored after Change card, 2.2.1). NEVER the email, the gift card code, PIN or link. An expired record is
// dropped on read; a record whose goal is gone is pruned at app open; the pay lock (dibs.pending) still owns a goal
// while a payment outcome is unknown, so soonestOrder skips any goal that has one.
//
// Pure-ish: every function takes `now` so node --test can drive the clock; the storage wrappers read and write
// dibs.orders the same way lib/watch.js does (globalThis.localStorage, guarded for node and private mode).

export const ORDERS_KEY = 'dibs.orders'

// The only fields a stored order may carry. Anything else on the order object (an email, a code) is never written.
const FIELDS = ['orderId', 'orderToken', 'invoice', 'sats', 'usd', 'expiresAt', 'at']

const isFuture = (expiresAt, now) => { const t = Date.parse(expiresAt); return Number.isFinite(t) && t > now }

const store = () => { try { return globalThis.localStorage ?? null } catch { return null } }
const readAll = () => {
  try { const v = store()?.getItem(ORDERS_KEY); const o = v ? JSON.parse(v) : {}; return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}
const writeAll = (map) => {
  try { Object.keys(map).length ? store()?.setItem(ORDERS_KEY, JSON.stringify(map)) : store()?.removeItem(ORDERS_KEY) } catch { /* private mode: drop it */ }
}

// Copy only the allowed fields off an order, with an `at` stamp. Returns null when there is nothing worth keeping (no
// orderId or no expiry to restore to).
function shape(order, now) {
  if (!order || !order.orderId || !order.expiresAt) return null
  const rec = {}
  for (const k of FIELDS) if (order[k] != null) rec[k] = order[k]
  rec.at = order.at ?? now
  return rec
}

// Store the order the shop just locked, for this goal id. No-op without a goal id or a restorable order. itemId is the
// goal's card at the time of the order: storedOrder and soonestOrder use it to refuse a record for a card the goal no
// longer holds (Change card, 2.2.1).
export function saveOrder(goalId, order, now = Date.now(), itemId = null) {
  if (!goalId) return
  const rec = shape(order, now)
  if (!rec) return
  if (itemId != null) rec.itemId = itemId
  const all = readAll()
  all[goalId] = rec
  writeAll(all)
}

// The stored order for this goal, ONLY while its price lock is still in the future AND it was saved for the goal's
// current card. An expired record, a record with no itemId, or one whose itemId no longer matches is removed here (the
// current flow then asks the shop for a new price on Continue). itemId is optional: omit it to skip the card check.
export function storedOrder(goalId, now = Date.now(), itemId = undefined) {
  if (!goalId) return null
  const all = readAll()
  const rec = all[goalId]
  if (!rec) return null
  const stale = !isFuture(rec.expiresAt, now) || (itemId !== undefined && rec.itemId !== itemId)
  if (stale) { delete all[goalId]; writeAll(all); return null }
  return rec
}

// Drop the stored order for a goal (paid, redeemed, deleted or dropped).
export function clearOrder(goalId) {
  if (!goalId) return
  const all = readAll()
  if (goalId in all) { delete all[goalId]; writeAll(all) }
}

// Home's row: the valid stored order that expires first, skipping any goal that has a pay lock (that goal is owned by
// the unknown-outcome flow) and any record whose card no longer matches the goal (Change card, 2.2.1). hasPayLock is a
// predicate (goalId -> boolean); itemIdOf reads the goal's current itemId (goalId -> itemId). Read only, never writes.
export function soonestOrder(now = Date.now(), { hasPayLock, itemIdOf } = {}) {
  const all = readAll()
  let best = null
  for (const [goalId, rec] of Object.entries(all)) {
    if (!rec?.expiresAt || !isFuture(rec.expiresAt, now)) continue
    if (typeof hasPayLock === 'function' && hasPayLock(goalId)) continue
    if (typeof itemIdOf === 'function' && itemIdOf(goalId) !== rec.itemId) continue
    const exp = Date.parse(rec.expiresAt)
    if (!best || exp < best.exp) best = { goalId, order: rec, exp }
  }
  return best ? { goalId: best.goalId, order: best.order } : null
}

// App open: forget any stored order whose goal no longer exists on this device.
export function pruneOrders(liveIds = []) {
  const live = new Set(liveIds)
  const all = readAll()
  let changed = false
  for (const goalId of Object.keys(all)) if (!live.has(goalId)) { delete all[goalId]; changed = true }
  if (changed) writeAll(all)
}
