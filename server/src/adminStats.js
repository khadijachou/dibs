// Bucketed admin stats for the /admin dashboard (stats dashboard, part A). Admin-only, numbers only. It combines three
// sources into week or month buckets:
//   - opted-in events (stats.js optedRange): the OPTED numbers, plus the all-time now/funnel/cohorts
//   - the exact daily order counters (counters.js) and the catalogue fallback/answer counts (stats.js)
//   - the Friends server's own daily counters (/v1/admin/counters), fetched with FRIENDS_ADMIN_KEY
// The answer is cached in memory per (from, to, bucket) for 10 minutes. No address, name, email, code, hash or id is
// ever returned: every value is a count. The Friends admin key never leaves this file.
import { read as readCounters } from './counters.js'
import { catalogAnswersByDay, catalogFallbackByDay, makeBuckets, optedRange, ready } from './stats.js'

const CACHE_MS = 10 * 60 * 1000
const MAX_DAYS = 400
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const DAY = 864e5
const cache = new Map() // `${from}|${to}|${bucket}` -> { at, answer }

export function clearRangeCache() { cache.clear() } // tests only

// True when from/to are real YYYY-MM-DD dates, from <= to, and the range is at most MAX_DAYS days.
function validRange(from, to) {
  if (!DAY_RE.test(from || '') || !DAY_RE.test(to || '')) return false
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) return false
  return (b - a) / DAY + 1 <= MAX_DAYS
}

// The Friends server's daily counters for the range, or null on ANY failure (missing env, timeout, non-200, bad body).
// Numbers only come back. The key is read from env and sent as x-admin-key; it never reaches the page.
async function fetchFriends(from, to) {
  const base = (process.env.FRIENDS_ADMIN_URL || '').replace(/\/$/, '')
  const key = process.env.FRIENDS_ADMIN_KEY || ''
  if (!base || !key) return null
  try {
    const r = await fetch(`${base}/v1/admin/counters?from=${from}&to=${to}`, {
      headers: { 'x-admin-key': key },
      signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) return null
    const j = await r.json()
    return j && j.days && typeof j.days === 'object' ? j.days : null
  } catch {
    return null
  }
}

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

// The full dashboard answer for one range, or null when the range/bucket is bad (the route turns null into 400).
// `now` is injected in tests; it defaults to the clock.
export async function rangeStats({ from, to, bucket }, now = Date.now()) {
  if (bucket !== 'week' && bucket !== 'month') return null
  if (!validRange(from, to)) return null

  const ck = `${from}|${to}|${bucket}`
  const hit = cache.get(ck)
  if (hit && now - hit.at < CACHE_MS) return hit.answer

  await ready // the opted-in events are read from storage once at boot; make sure that has happened
  const edges = makeBuckets(from, to, bucket)
  const base = optedRange(from, to, bucket, now)
  const exact = (await readCounters(from, to, catalogFallbackByDay())) || {}
  const answers = catalogAnswersByDay()
  const friends = await fetchFriends(from, to)
  const friendsOk = friends != null

  // A day belongs to the bucket whose half-open window holds it, but only when it is inside the requested range
  // (the first/last bucket can overhang the range; those overhang days must not pull in out-of-range counts).
  const bucketOf = (day) => {
    if (day < from || day > to) return -1
    for (let i = 0; i < edges.length; i++) if (day >= edges[i].start && day < edges[i].end) return i
    return -1
  }

  const exactAcc = edges.map(() => ({
    ordersCreated: 0, ordersDelivered: 0, ordersFailed: 0, usdCentsDelivered: 0, slow: 0, bitrefill429: 0,
    catalogFallback: 0, catalogAnswers: 0,
    // Friends fields are null for every bucket when the Friends server did not answer.
    friendsRegistered: friendsOk ? 0 : null, giftsSent: friendsOk ? 0 : null, giftsOpened: friendsOk ? 0 : null,
    giftsExpired: friendsOk ? 0 : null, wishlistAdds: friendsOk ? 0 : null, boardJoins: friendsOk ? 0 : null,
  }))

  for (const [day, c] of Object.entries(exact)) {
    const i = bucketOf(day); if (i < 0) continue
    const e = exactAcc[i]
    e.ordersCreated += n(c.created); e.ordersDelivered += n(c.delivered); e.ordersFailed += n(c.failed)
    e.usdCentsDelivered += n(c.usd_cents_delivered); e.slow += n(c.slow); e.bitrefill429 += n(c.bitrefill_429)
    e.catalogFallback += n(c.catalog_fallback)
  }
  for (const [day, v] of Object.entries(answers)) { const i = bucketOf(day); if (i >= 0) exactAcc[i].catalogAnswers += n(v) }
  if (friendsOk) for (const [day, f] of Object.entries(friends)) {
    const i = bucketOf(day); if (i < 0 || !f) continue
    const e = exactAcc[i]
    e.friendsRegistered += n(f.registered); e.giftsSent += n(f.gifts_sent); e.giftsOpened += n(f.gifts_opened)
    e.giftsExpired += n(f.gifts_expired); e.wishlistAdds += n(f.wishlist_adds); e.boardJoins += n(f.board_joins)
  }

  const buckets = base.buckets.map((b, i) => ({ start: b.start, label: b.label, opted: b.opted, exact: exactAcc[i] }))
  const answer = {
    buckets,
    now: base.now,
    funnel: base.funnel,
    cohorts: base.cohorts,
    friendsOk,
    updatedAt: new Date(now).toISOString(),
    cachedFor: CACHE_MS / 1000,
  }
  cache.set(ck, { at: now, answer })
  return answer
}
