// Exact daily order counters (stats foundation). Numbers only: never a wallet address, name, email, gift code,
// transaction hash, order id, item name, brand or IP. One Redis hash per UTC day, dibs:orders:YYYY-MM-DD, each field a
// running total kept with HINCRBY. Every key gets a 400-day TTL.
//
// A counter write must never break or slow an order: bump() is fire and forget, swallows its own errors (one short log
// line, no data), and is never awaited on a request's response path. Storage is Upstash only (never Render disk); with
// no Upstash configured (local runs and tests) an in-memory mirror is used so the admin read route still answers.
const upstashUrl = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '')
const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || ''
export const durable = Boolean(upstashUrl && upstashToken)

const PREFIX = 'dibs:orders:'
const TTL_SECONDS = 400 * 24 * 60 * 60
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 400

// Fields this module keeps. usd_cents_delivered holds the sum of card face value in cents (integer, so HINCRBY stays
// exact with no float drift). instant_delivered is intentionally absent: the order request never says it is an instant
// buy, so splitting instant from saved would need an app change and will come from the opt-in stats events instead.
export const ORDER_FIELDS = ['created', 'delivered', 'failed', 'usd_cents_delivered', 'slow', 'bitrefill_429', 'catalog_fallback']

export const dayUTC = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10)

const mem = new Map() // day -> Map(field -> number); used only when there is no Upstash (tests, local)

async function redis(commands) {
  const r = await fetch(`${upstashUrl}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${upstashToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
  })
  if (!r.ok) throw new Error(`Upstash HTTP ${r.status}`)
  const out = await r.json()
  const bad = out.find((x) => x.error)
  if (bad) throw new Error(`Upstash: ${bad.error}`)
  return out.map((x) => x.result)
}

function bumpMemory(day, entries) {
  const h = mem.get(day) || new Map()
  for (const [f, v] of entries) h.set(f, (h.get(f) || 0) + v)
  mem.set(day, h)
}

// Add to one or more fields of today's hash (or `day`'s). Integers only. Fire and forget, never throws to the caller.
export function bump(fields, day = dayUTC()) {
  try {
    const entries = Object.entries(fields || {}).filter(([f, v]) => ORDER_FIELDS.includes(f) && Number.isInteger(v) && v !== 0)
    if (!entries.length) return
    if (!durable) { bumpMemory(day, entries); return }
    const key = PREFIX + day
    const cmds = entries.map(([f, v]) => ['HINCRBY', key, f, String(v)])
    cmds.push(['EXPIRE', key, String(TTL_SECONDS)])
    redis(cmds).catch((e) => console.error('order counter write failed:', e.message))
  } catch (e) {
    console.error('order counter error:', e.message)
  }
}

// Every day string from..to inclusive, or null when the range is malformed or longer than MAX_DAYS days.
export function enumerateDays(from, to) {
  if (!DAY_RE.test(from || '') || !DAY_RE.test(to || '')) return null
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) return null
  const days = []
  for (let t = a; t <= b; t += 864e5) {
    days.push(new Date(t).toISOString().slice(0, 10))
    if (days.length > MAX_DAYS) return null
  }
  return days
}

const numify = (hash) => {
  const out = {}
  if (Array.isArray(hash)) { for (let i = 0; i + 1 < hash.length; i += 2) out[hash[i]] = Number(hash[i + 1]) || 0 }
  else if (hash && typeof hash === 'object') { for (const [k, v] of Object.entries(hash)) out[k] = Number(v) || 0 }
  return out
}

// Read every day in the range as { 'YYYY-MM-DD': { field: number } }. Missing fields are filled with 0 so the shape is
// stable. `extraByDay` (the catalogue-fallback map kept in stats.js) is merged in under catalog_fallback.
export async function read(from, to, extraByDay = {}) {
  const days = enumerateDays(from, to)
  if (!days) return null
  const raw = {}
  if (!durable) {
    for (const d of days) { const h = mem.get(d); raw[d] = h ? Object.fromEntries(h) : {} }
  } else {
    const res = await redis(days.map((d) => ['HGETALL', PREFIX + d]))
    days.forEach((d, i) => { raw[d] = numify(res[i]) })
  }
  const out = {}
  for (const d of days) {
    const row = {}
    for (const f of ORDER_FIELDS) row[f] = f === 'catalog_fallback' ? (extraByDay[d] || 0) : (raw[d][f] || 0)
    out[d] = row
  }
  return out
}
