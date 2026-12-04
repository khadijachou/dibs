// What the pool paid, payout by payout (v1.10 "Your rewards"). One module gives every screen the same answer:
// { available, list, readAt }. list: payouts newest first, each { at (ms), nim, tx, pool (name or null) }.
//
// A payout is a transaction that adds stake for one of this wallet's staker addresses, sent by an address that is not
// one of the user's own addresses, and whose hash is not in Dibs's own ledger (deposits, restakes, moves). The list is
// read once per launch, after the staker read, through the SAME endpoint that reads the staker (config.rpcUrl via
// provider.request: lib/nimiq.js listStakerTransactions -> getTransactionsByAddress). No explorer, no pool API, no Dibs
// server. Total earned is NEVER taken from this list: it stays stakeSummary() of lib/earned.js.
//
// Cache on the phone under dibs.payouts, keyed by wallet address (the list and readAt, capped at the last 400 payouts).
// Screens open from the cache while a new read runs. A failed read keeps the old cache; with no cache
// and a failed read, available is false. The cache lives under a dibs.* key, so it is wiped with the rest on Reset demo
// data (Lab) and, being keyed by address, a different wallet reads a different entry.
import { useEffect, useState } from 'react'
import { toNim } from './config.js'
import { checkedPool } from './pools.js'
import { txHash } from './history.js'
import { getStaker, isDemo, listStakerTransactions, sharedAccounts } from './nimiq.js'
import { listGoals } from './goals.js'
import { demoRawTransactions } from './demoPayouts.js'

export { demoRawTransactions }

export const CAP = 400 // the most payouts ever kept, newest first
const PAGE = 500 // transactions asked of the node per staker address (it returns the most recent `max`)
const CACHE_KEY = 'dibs.payouts'
const DAY = 864e5

const norm = (a) => String(a == null ? '' : a).replace(/\s+/g, '').toUpperCase()

// --- Pure helpers (no storage, no network, no React). ---

// One raw transaction from getTransactionsByAddress, read defensively, tagged with the staker address it was read for
// (the batch was requested for that address, so we do not have to parse the staker out of the transaction data).
// -> { tx, from, nim, at (ms), block, staker }. Albatross returns timestamps in ms; a seconds value is scaled up.
export function normalizeTx(raw, stakerAddress) {
  const r = raw || {}
  const ts = Number(r.timestamp ?? r.time ?? 0)
  const at = ts > 0 && ts < 1e12 ? ts * 1000 : ts
  return {
    tx: String(r.hash || r.transactionHash || ''),
    from: String(r.from || r.sender || r.fromAddress || ''),
    nim: toNim(Number(r.value ?? r.amount ?? 0)),
    at,
    block: Number(r.blockNumber ?? r.block ?? 0) || null,
    staker: stakerAddress,
  }
}

// Is this normalized transaction a pool payout for the user? It adds NIM for one of the user's staker addresses, its
// sender is not one of the user's own addresses (so the user's own deposits, from any shared address, never count), and
// its hash is not in Dibs's own ledger (deposits, restakes, moves).
//
// This runs only over the demo sample today (a real wallet's payouts are not listable here, see primeOnce / part 1b).
// If a future node ever exposes them, this must also require the AddStake shape (recipient = staking contract,
// recipientType = staking), otherwise a plain incoming transfer to the staker address would be mistaken for a payout.
export function isPayout(p, { own = [], stakers = [], ledger = [] } = {}) {
  if (!p || !(p.nim > 0) || !p.tx || !p.from) return false
  const ownSet = new Set(own.map(norm))
  const stakerSet = new Set(stakers.map(norm))
  const ledgerSet = ledger instanceof Set ? ledger : new Set(ledger)
  if (!stakerSet.has(norm(p.staker))) return false
  if (ownSet.has(norm(p.from))) return false
  if (ledgerSet.has(p.tx)) return false
  return true
}

// The pool name when the sender is one of the five checked pools (lib/pools.js), otherwise null. Never guesses a name.
export const poolOf = (from) => checkedPool(from)?.name ?? null

// Build the display list from raw transactions grouped by staker address: normalize, keep the payouts, drop duplicate
// hashes, name the pool, newest first, capped at the last 400.
// byStaker: Array<{ staker, txs: raw[] }>.  ctx: { own, stakers, ledger }.
export function buildList(byStaker, ctx = {}) {
  const seen = new Set()
  const out = []
  for (const group of byStaker || []) {
    for (const raw of group?.txs || []) {
      const p = normalizeTx(raw, group.staker)
      if (!isPayout(p, ctx) || seen.has(p.tx)) continue
      seen.add(p.tx)
      out.push({ at: p.at, nim: p.nim, tx: p.tx, pool: poolOf(p.from) })
    }
  }
  out.sort((a, b) => b.at - a.at)
  return out.slice(0, CAP)
}

// The tx hashes Dibs itself wrote to the goal ledger (deposits, unlock steps, a purchase): a payout hash is never one of
// these. Mirrors lib/history.js (the ledger stays the only writer).
export function ledgerHashesOf(goals = []) {
  const out = new Set()
  const add = (tx) => { const h = txHash(tx); if (h) out.add(h) }
  for (const g of goals || []) {
    for (const d of g.deposits || []) add(d.tx)
    for (const s of g.unlockSteps || []) add(s.tx)
    if (g.payment) add(g.payment.hash)
  }
  return out
}

// Group payouts into local calendar days. -> newest-first [{ day:'YYYY-MM-DD', at: local-midnight ms, nim, count }].
export function foldByDay(list = []) {
  const by = new Map()
  for (const p of list) {
    const d = new Date(p.at)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const e = by.get(key) || { day: key, at: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), nim: 0, count: 0 }
    e.nim += p.nim
    e.count += 1
    by.set(key, e)
  }
  return [...by.values()].sort((a, b) => b.at - a.at)
}

// NIM over a rolling window of `days` ending at `now` (strictly after now - days).
export const rollingSum = (list = [], days = 7, now = Date.now()) => list.reduce((s, p) => (p.at > now - days * DAY ? s + p.nim : s), 0)
export const last7 = (list, now = Date.now()) => rollingSum(list, 7, now)
export const last30 = (list, now = Date.now()) => rollingSum(list, 30, now)

export const total = (list = []) => list.reduce((s, p) => s + p.nim, 0)
export const count = (list = []) => list.length
export const biggest = (list = []) => list.reduce((m, p) => (!m || p.nim > m.nim ? p : m), null)

// Payouts strictly after `sinceMs` (for "earned since your last visit"); newest-first order is kept.
export const sinceLastVisit = (list = [], sinceMs) => (sinceMs == null ? [] : list.filter((p) => p.at > sinceMs))

// Cumulative points for a chart whose LAST point equals `grandTotal` (the authoritative total from lib/earned.js, not a
// sum of this list, which may be capped or start mid-history). Points ascending by time; each earlier point is the total
// minus the payouts that came after it. -> [{ at, total }] with the final total === grandTotal.
export function runningTotal(range = [], grandTotal = 0) {
  const asc = [...range].sort((a, b) => a.at - b.at)
  const out = []
  let acc = Number(grandTotal) || 0
  for (let i = asc.length - 1; i >= 0; i--) {
    out.push({ at: asc[i].at, total: acc })
    acc -= asc[i].nim
  }
  return out.reverse()
}

// A payout amount for display: one decimal under 100 NIM, none from 100 up, always with its plus sign. "+12.3", "+1234".
export function formatAmount(nim) {
  const n = Number(nim)
  if (!Number.isFinite(n)) return '+0.0'
  return `+${n < 100 ? n.toFixed(1) : String(Math.round(n))}`
}

// --- Cache (dibs.payouts: { [address]: { list, readAt } }), guarded like the rest of the app. ---
const readAll = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') || {} } catch { return {} } }

function readCache(address) {
  const e = readAll()[norm(address)]
  return e && Array.isArray(e.list) ? { list: e.list, readAt: Number(e.readAt) || null } : null
}
function writeCache(address, { list, readAt }) {
  try {
    const all = readAll()
    all[norm(address)] = { list: list.slice(0, CAP), readAt }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all))
  } catch { /* private mode: screens just read live each launch */ }
}

// The answer a screen shows at once, from the cache. available is false until a read has ever landed for this wallet.
export function cachedPayouts(address) {
  const c = address ? readCache(address) : null
  return c ? { available: true, list: c.list, readAt: c.readAt } : { available: false, list: [], readAt: null }
}

// --- The once-per-launch read and the screen hook. ---
const subs = new Set()
const notify = (address) => { for (const fn of subs) { try { fn(address) } catch { /* a bad listener never breaks a read */ } } }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn) }

// Read the list and update the cache. fetchTxs(stakerAddress) -> Promise<raw[]> (injected so this is testable and the
// only network path is the caller's). Reads every staker address and merges. A failure keeps the old cache; with no
// cache, available is false. Never throws.
export async function refreshPayouts(address, { fetchTxs, stakers, own, ledger, now = Date.now() } = {}) {
  try {
    if (typeof fetchTxs !== 'function') throw new Error('no fetchTxs')
    const sts = stakers && stakers.length ? stakers : [address]
    const byStaker = []
    for (const s of sts) byStaker.push({ staker: s, txs: await fetchTxs(s) })
    const list = buildList(byStaker, { own: own && own.length ? own : [address], stakers: sts, ledger: ledger || [] })
    writeCache(address, { list, readAt: now })
    notify(address)
    return { available: true, list, readAt: now }
  } catch {
    const c = readCache(address)
    return c ? { available: true, list: c.list, readAt: c.readAt } : { available: false, list: [], readAt: null }
  }
}

const primed = new Set()

// The once-per-launch read, with its dependencies injected so it is testable.
//
// On a REAL wallet there is nothing to read: verified on chain (v1.10 part 1b) that this endpoint's
// getTransactionsByAddress indexes only an address's own sends and receives, never the AddStake transactions that a
// pool sends to the staking contract to credit a staker (the staker lives in the transaction's recipientData, not as
// its sender or recipient). So a real wallet's payouts cannot be listed here, and there is no cheap alternative on the
// same endpoint (getStakersByValidatorAddress is not allowed; scanning the pool's own transactions is out). We never
// send a request that cannot work: a real wallet stays available:false until a node exposes the payouts.
//
// In DEMO the sample list is served through lib/mockProvider.js, so the demo path runs the full pipeline.
export async function primeOnce(address, { demo, getStaker: readStaker, listTxs, ownAccounts, goalsOf }) {
  if (!demo) return { available: false, list: [], readAt: null }
  let st = null
  try { st = await readStaker(address) } catch { /* unreadable: read the wallet address alone */ }
  const stakers = st?.stakers?.length ? st.stakers : [address]
  const own = [address, ...ownAccounts(), ...stakers]
  let ledger = []
  try { ledger = ledgerHashesOf(goalsOf(address)) } catch { /* no goals yet */ }
  return refreshPayouts(address, { fetchTxs: (a) => listTxs(a, PAGE), stakers, own, ledger })
}

// Start the once-per-launch read for this wallet, after the staker read. Non-blocking: screens open from the cache.
export function primePayouts(address) {
  if (!address) return
  const key = norm(address)
  if (primed.has(key)) return
  primed.add(key)
  primeOnce(address, { demo: isDemo(), getStaker, listTxs: listStakerTransactions, ownAccounts: sharedAccounts, goalsOf: listGoals })
    .catch(() => { /* a failed read keeps the cache */ })
}

// Screens: the cached answer at once, updated when the read lands. Kicks off the once-per-launch read on first use.
export function usePayouts(address) {
  const [state, setState] = useState(() => cachedPayouts(address))
  useEffect(() => {
    let live = true
    setState(cachedPayouts(address))
    const off = subscribe((a) => { if (live && norm(a) === norm(address)) setState(cachedPayouts(address)) })
    primePayouts(address)
    return () => { live = false; off() }
  }, [address])
  return state
}

// Test helper: forget this launch's reads and listeners.
export function _resetPayoutsForTest() { primed.clear(); subs.clear() }
