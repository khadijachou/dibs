// The live pool list (v1.5; statuses added in 2.1.8). One fetch of Nimiq's validators service per app session at most,
// read from the Add screen of a first deposit and the switch picker (lib/pools.js currentPool names the pool elsewhere
// without a call). A success is cached for the session; a failure is cached for 60 s so a screen cannot hammer the
// service, and resolves to the checked pools all marked 'unknown' so the picker and the Change button still work offline.
// After a success a small copy without logos is saved to dibs.poolsSeen, so Savings can show a fee later without a call.
import { config } from './config.js'
import { poolStatuses, sameAddress } from './pools.js'

const SEEN_KEY = 'dibs.poolsSeen'
const DOWN_KEY = 'dibs.poolDownSeen' // the day and pool of the last "pool not earning" notice shown on Home (once a day)
const TIMEOUT_MS = 6000
const FAIL_TTL_MS = 60_000

let loaded = null // the successful pickable() result, kept for the session
let inflight = null // the shared in-flight promise, so two callers make one request
let failAt = 0 // when the last fetch failed; a failure is cached for FAIL_TTL_MS

const now = () => Date.now()

async function fetchPools() {
  const url = `${config.validatorsUrl}/api/v1/validators?payout-type=restake`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  let res
  try {
    res = await fetch(url, { signal: ctrl.signal, credentials: 'omit' }) // no credentials, no custom headers
  } finally {
    clearTimeout(timer)
  }
  if (!res || !res.ok) throw new Error(`validators service ${res ? res.status : 'no response'}`)
  const body = await res.json()
  const list = Array.isArray(body) ? body : (body && (body.validators || body.data)) || []
  const pools = poolStatuses(list)
  saveSeen(pools)
  return pools
}

// Always resolves to the checked pools with their status; it never rejects, so "Change" is always available. A
// success is cached for the session. A failure (timeout, HTTP error, or a prior failure within 60 s) resolves to the
// checked pools all marked 'unknown' (pickable, with a note) without hitting the service again.
export async function loadPools() {
  if (loaded) return loaded
  if (inflight) return inflight
  if (failAt && now() - failAt < FAIL_TTL_MS) return poolStatuses(null)
  inflight = fetchPools().then(
    (pools) => { loaded = pools; inflight = null; return pools },
    () => { inflight = null; failAt = now(); return poolStatuses(null) },
  )
  return inflight
}

// A small copy without logos, so Savings can show a fee later without a new call. Logos are never stored.
function saveSeen(pools) {
  try {
    const copy = pools.map((p) => ({ address: p.address, fee: p.fee, hours: p.hours }))
    window.localStorage.setItem(SEEN_KEY, JSON.stringify({ at: now(), pools: copy }))
  } catch { /* ignore */ }
}

export function seenPool(address) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SEEN_KEY))
    const pools = raw && Array.isArray(raw.pools) ? raw.pools : []
    return pools.find((p) => sameAddress(p.address, address)) || null
  } catch { return null }
}

// The "your pool is not earning" notice on Home is shown at most once a calendar day per pool (Savings shows it every
// time). A small stamp { day, pool } in dibs.poolDownSeen records the last day and pool it was shown for.
const dayStamp = () => new Date(now()).toISOString().slice(0, 10) // local-independent YYYY-MM-DD, good enough for once a day
export function poolDownSeenToday(pool) {
  try { const r = JSON.parse(window.localStorage.getItem(DOWN_KEY)); return Boolean(r && r.day === dayStamp() && r.pool === pool) } catch { return false }
}
export function markPoolDownSeen(pool) {
  try { window.localStorage.setItem(DOWN_KEY, JSON.stringify({ day: dayStamp(), pool })) } catch { /* ignore */ }
}

// Tests only: clear the session cache so success, timeout and failure can be exercised in turn.
export function _resetPoolsCache() { loaded = null; inflight = null; failAt = 0 }
