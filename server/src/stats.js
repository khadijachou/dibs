// Anonymous usage stats (Round 2E). Sent only by phones whose user tapped Share stats.
//
// Privacy rules (never break them):
// - No name, email, gift card code, PIN, link, order token or Nimiq address is accepted or stored.
// - The device's random id (anonId) is stored only as HMAC-SHA256(STATS_SALT, anonId).
// - Transaction hashes arrive with deposit and purchase events only so they can be checked once on the chain.
//   They wait in memory (never in storage) for at most 24 h; afterwards only { verified, nim | usd } is stored.
//   No endpoint ever returns a hash.
//
// Storage: Upstash Redis over its REST API when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set
// (list dibs:events, newest first, trimmed to 200,000). Otherwise an in-memory list mirrored to data/events.ndjson
// (reported as durable: false). Every stored event is also kept in memory, so the numbers are computed locally.
import { createHmac } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const MAX_EVENTS = 200_000
const LIST = 'dibs:events'
const FALLBACK_KEY = 'dibs:catalog_fallback' // hash day -> count of /api/catalog answers with live: false items
const ANSWERS_KEY = 'dibs:catalog_answers' // hash day -> count of every /api/catalog answer (the fallback-rate denominator)
const DATA_DIR = new URL('../data/', import.meta.url)
const EVENTS_FILE = new URL('../data/events.ndjson', import.meta.url)
const FALLBACK_FILE = new URL('../data/catalog_fallback.json', import.meta.url)
const ANSWERS_FILE = new URL('../data/catalog_answers.json', import.meta.url)
const RPC_URL = process.env.NIMIQ_RPC_URL || 'https://rpc.nimiqwatch.com'
// Recipient of every add-stake transaction: the staking contract. Taken from the known add-stake tx
// f653ab2a5c8beb7f4a075aa1977729b0db26ff2bf5f70c793295527104772f64 (getTransactionByHash, field "to").
const STAKING_CONTRACT = 'NQ77 0000 0000 0000 0000 0000 0000 0000 0001'
const LUNA = 100_000
const DAY = 864e5
const HOUR = 36e5
// Median days to goal (optedRange): a created->reached gap under this is a same-session / same-upload artifact, not a
// real saving duration, so it is excluded; and the median is shown only once at least this many real-gap goals remain.
const MEANINGFUL_GAP_MS = HOUR
const MIN_MEDIAN_GOALS = 3

const upstashUrl = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '')
const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || ''
export const durable = Boolean(upstashUrl && upstashToken)

// ---- storage ------------------------------------------------------------------------------------------------

const queue = [] // pending chain checks, in memory only (see the chain check section)
let events = [] // oldest first: { h, kind, at, data, backfill?, recv }
const raw = new WeakMap() // event -> the exact JSON string stored (Upstash LREM needs it)
let fallbackDays = {} // 'YYYY-MM-DD' -> count of answers with fallback prices
let answerDays = {} // 'YYYY-MM-DD' -> count of every /api/catalog answer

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

function parse(line) {
  try { const e = JSON.parse(line); if (e && e.h && e.kind) { raw.set(e, line); return e } } catch { /* skip */ }
  return null
}

export const ready = (async () => {
  try {
    if (durable) {
      const [list, days, ans] = await redis([['LRANGE', LIST, 0, -1], ['HGETALL', FALLBACK_KEY], ['HGETALL', ANSWERS_KEY]])
      events = (list || []).map(parse).filter(Boolean).reverse()
      for (let i = 0; i + 1 < (days || []).length; i += 2) fallbackDays[days[i]] = Number(days[i + 1]) || 0
      for (let i = 0; i + 1 < (ans || []).length; i += 2) answerDays[ans[i]] = Number(ans[i + 1]) || 0
    } else {
      const text = await readFile(EVENTS_FILE, 'utf8').catch(() => '')
      events = text.split('\n').filter(Boolean).map(parse).filter(Boolean).slice(-MAX_EVENTS)
      fallbackDays = JSON.parse(await readFile(FALLBACK_FILE, 'utf8').catch(() => '{}')) || {}
      answerDays = JSON.parse(await readFile(ANSWERS_FILE, 'utf8').catch(() => '{}')) || {}
    }
  } catch (e) {
    console.error('stats storage unreadable:', e.message)
  }
  rebuildIndex()
  console.log(`stats: ${events.length} events (${durable ? 'Upstash, durable' : 'local file, durable: false'})`)
})()

async function store(list) {
  if (!list.length) return
  const lines = list.map((e) => { const s = JSON.stringify(e); raw.set(e, s); return s })
  events.push(...list)
  if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS)
  for (const e of list) indexEvent(e)
  try {
    if (durable) await redis([['LPUSH', LIST, ...lines], ['LTRIM', LIST, 0, MAX_EVENTS - 1]])
    else {
      await mkdir(DATA_DIR, { recursive: true })
      await appendFile(EVENTS_FILE, lines.map((l) => l + '\n').join(''))
    }
  } catch (e) {
    console.error('stats write failed:', e.message)
  }
}

async function removeDevice(h) {
  const gone = events.filter((e) => e.h === h)
  if (!gone.length) return 0
  events = events.filter((e) => e.h !== h)
  rebuildIndex()
  invalidate()
  if (durable) {
    const cmds = gone.map((e) => ['LREM', LIST, 0, raw.get(e) || JSON.stringify(e)])
    for (let i = 0; i < cmds.length; i += 500) await redis(cmds.slice(i, i + 500))
  } else {
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(EVENTS_FILE, events.map((e) => (raw.get(e) || JSON.stringify(e)) + '\n').join(''))
  }
  return gone.length
}

// ---- dedupe index -----------------------------------------------------------------------------------------

let seen = new Set()
function dedupeKey(e) {
  const d = e.data || {}
  switch (e.kind) {
    case 'app_open': return `${e.h}|open|${String(e.at).slice(0, 10)}`
    case 'snapshot': return `${e.h}|snap|${String(e.at).slice(0, 10)}`
    case 'goal_created': return `${e.h}|goal|${d.goalId}`
    case 'goal_deleted': return `${e.h}|del|${d.goalId}`
    case 'deposit': return `${e.h}|dep|${d.depositId}` // by the app's deposit id, never by hash
    case 'purchase': return `${e.h}|buy|${d.goalId}` // by goal, never by hash
    case 'unlock_step': return `${e.h}|unl|${d.goalId}|${d.step}`
    default: return null
  }
}
function indexEvent(e) { const k = dedupeKey(e); if (k) seen.add(k) }
function rebuildIndex() { seen = new Set(); for (const e of events) indexEvent(e); for (const p of queue) seen.add(p.key) }

// ---- validation -------------------------------------------------------------------------------------------

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, lo, hi) * 1e5) / 1e5 : null)
const id = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null)
const slug = (v) => (typeof v === 'string' && /^[a-z0-9_.-]{1,48}$/i.test(v) ? v : null)
const oneOf = (list) => (v) => (list.includes(v) ? v : null)
const hex64 = (v) => (typeof v === 'string' && /^[0-9a-f]{64}$/i.test(v) ? v.toLowerCase() : null)
const nim = (v) => num(v, 0, 10_000_000)
const usd = (v) => num(v, 0, 2_000)

// Earned from staking: only snapshots made with the app's honest rule (earnedRule 2: rewards on the principal Dibs
// tracks, inGoalsNim) count. Earlier phones sent "total staked minus goal deposits", which called stake from outside
// Dibs "earned" (24,263 NIM for 47,797 saved): every earnedNim without the rule is ignored.
// Sanity check, the app's own bound (app/src/lib/profileStats.js MAX_APR): earned <= inGoalsNim x 25 % x
// earnedDays / 365 + 1 NIM (the same 1 NIM allowance the app gives stake noise). Above it, the report is dropped.
export const EARNED_RULE = 2
const MAX_APR = 0.25
const EARNED_FLOOR = 1
export const maxEarned = (inGoalsNim, days) => inGoalsNim * MAX_APR * (days / 365) + EARNED_FLOOR
export function reliableEarned(d) {
  if (!d || d.earnedRule !== EARNED_RULE) return null
  if (![d.earnedNim, d.inGoalsNim, d.earnedDays].every((v) => typeof v === 'number')) return null
  if (d.earnedNim > 0 && !(d.inGoalsNim > 0)) return null
  if (d.earnedNim > maxEarned(d.inGoalsNim, d.earnedDays)) return null
  return d.earnedNim
}

// Allowed kinds and their fields. Anything else is dropped. A null for a required field drops the event.
const KINDS = {
  app_open: { lang: oneOf(['en', 'fr', 'es']) },
  snapshot: { stakedNim: nim, earnedNim: nim, inGoalsNim: nim, earnedDays: (v) => num(v, 0, 3650), earnedRule: oneOf([EARNED_RULE]), goalsActive: (v) => num(v, 0, 1000) },
  consent: { value: oneOf(['yes']) },
  goal_created: { goalId: id, brand: slug, itemId: id, usd, weeks: (v) => num(v, 0, 60) },
  deposit: { goalId: id, depositId: id, nim, tx: hex64 },
  move: { nim },
  goal_deleted: { goalId: id },
  unlock_step: { goalId: id, step: oneOf(['deactivate', 'retire', 'remove']), mode: oneOf(['card', 'withdraw']) },
  // instant (v2.1): true on an instant buy, absent on a saved one. Optional, so older purchase events stay valid.
  purchase: { goalId: id, itemId: id, usd, tx: hex64, instant: oneOf([true]) },
  error: { key: (v) => (typeof v === 'string' && /^[A-Z][A-Z0-9_]{1,39}$/.test(v) ? v : null) },
  // pool_switch is sent by the app but intentionally NOT accepted here: it is not a stat we keep, and clean() drops any
  // kind without a spec silently (no error log). The app stops sending it in the next release.
}
// Fields that may be missing (the event is kept without them).
const OPTIONAL = { snapshot: ['earnedNim', 'inGoalsNim', 'earnedDays', 'earnedRule'], goal_created: ['brand', 'itemId', 'usd', 'weeks'], deposit: ['tx'], purchase: ['itemId', 'usd', 'tx', 'instant'], app_open: ['lang'] }

export function clean(ev, now) {
  if (!ev || typeof ev !== 'object') return null
  const spec = KINDS[ev.kind]
  if (!spec) return null
  const at = Date.parse(ev.at)
  const backfill = ev.backfill === true
  if (!Number.isFinite(at) || at > now + 5 * 60_000 || at < now - (backfill ? 60 : 30) * DAY) return null
  const src = ev.data && typeof ev.data === 'object' ? ev.data : {}
  const data = {}
  for (const [k, check] of Object.entries(spec)) {
    const v = check(src[k])
    if (v === null) { if ((OPTIONAL[ev.kind] || []).includes(k)) continue; return null }
    data[k] = v
  }
  return { kind: ev.kind, at: new Date(at).toISOString(), data, ...(backfill ? { backfill: true } : {}) }
}

// ---- intake -----------------------------------------------------------------------------------------------

const salt = () => process.env.STATS_SALT || ''
let saltWarned = false
export function statsEnabled() {
  if (salt()) return true
  if (!saltWarned) { saltWarned = true; console.error('STATS_SALT is not set: /api/events answers 503') }
  return false
}
const deviceHash = (anonId) => createHmac('sha256', salt()).update(anonId).digest('hex')
const validAnon = (v) => typeof v === 'string' && /^[0-9a-f-]{16,64}$/i.test(v)

const perDevice = new Map() // hash -> [times]
function deviceAllowance(h, n) {
  const now = Date.now()
  const recent = (perDevice.get(h) || []).filter((t) => now - t < HOUR)
  const room = Math.max(0, 60 - recent.length)
  const take = Math.min(room, n)
  for (let i = 0; i < take; i++) recent.push(now)
  perDevice.set(h, recent)
  return take
}

// Returns 'ok' | 'bad' | 'limited'.
export async function intake(body) {
  await ready
  const { anonId, events: list } = body || {}
  if (!validAnon(anonId) || !Array.isArray(list) || list.length > 20) return 'bad'
  const h = deviceHash(anonId)
  const now = Date.now()
  const valid = list.map((e) => clean(e, now)).filter(Boolean)
  if (!valid.length) return 'ok'
  const take = deviceAllowance(h, valid.length)
  if (take === 0) return 'limited'
  const toStore = []
  for (const e of valid.slice(0, take)) {
    const ev = { h, ...e, recv: new Date(now).toISOString() }
    const key = dedupeKey(ev)
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    if (ev.kind === 'deposit' || ev.kind === 'purchase') { enqueue(ev, key); continue }
    toStore.push(ev)
  }
  await store(toStore)
  return take < valid.length ? 'limited' : 'ok'
}

export async function forget(body) {
  await ready
  const { anonId } = body || {}
  if (!validAnon(anonId)) return false
  const h = deviceHash(anonId)
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].ev.h === h) queue.splice(i, 1)
  perDevice.delete(h)
  await removeDevice(h)
  return true
}

// ---- chain check ------------------------------------------------------------------------------------------
// In memory only: { ev, tx, key, first, next, tries }. Two RPC calls per second at most.

const MAX_QUEUE = 5000

function enqueue(ev, key) {
  const { tx, ...data } = ev.data
  const item = { ev: { ...ev, data }, tx: tx || null, key, first: Date.now(), next: Date.now(), tries: 0 }
  if (!item.tx) { finish(item, false); return }
  if (queue.length >= MAX_QUEUE) { finish(item, false); return }
  queue.push(item)
}

// After the check the hash is gone: only { verified, nim | usd } and the event's ids stay.
function finish(item, verified) {
  item.tx = null
  const i = queue.indexOf(item)
  if (i >= 0) queue.splice(i, 1)
  store([{ ...item.ev, data: { ...item.ev.data, verified } }])
}

async function rpc(method, params) {
  const r = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  })
  return r.json()
}

async function checkOne(item) {
  item.tries += 1
  let res
  try { res = await rpc('getTransactionByHash', [item.tx]) } catch { res = null }
  const tx = res?.result?.data
  if (tx) {
    let ok = tx.executionResult === true
    if (ok && item.ev.kind === 'deposit') {
      ok = Math.abs(Number(tx.value) / LUNA - item.ev.data.nim) <= 1 && tx.to === STAKING_CONTRACT
    }
    finish(item, ok)
    return
  }
  // Not found yet, or the RPC could not be read: try again later, give up (unverified) after 24 h.
  if (Date.now() - item.first > DAY) { finish(item, false); return }
  item.next = Date.now() + Math.min(60 * 60_000, 60_000 * 2 ** Math.min(item.tries - 1, 6))
}

let busy = false
setInterval(async () => {
  if (busy) return
  const item = queue.find((q) => q.next <= Date.now())
  if (!item) return
  busy = true
  item.next = Infinity // not picked twice
  try { await checkOne(item) } finally { busy = false }
}, 500).unref()

// ---- catalogue fallback counter ---------------------------------------------------------------------------

const FALLBACK_TTL_SECONDS = 400 * 24 * 60 * 60 // every counter key is kept 400 days, no longer
export function countCatalogFallback() {
  const day = new Date().toISOString().slice(0, 10)
  fallbackDays[day] = (fallbackDays[day] || 0) + 1
  const write = durable
    ? redis([['HINCRBY', FALLBACK_KEY, day, 1], ['EXPIRE', FALLBACK_KEY, String(FALLBACK_TTL_SECONDS)]])
    : mkdir(DATA_DIR, { recursive: true }).then(() => writeFile(FALLBACK_FILE, JSON.stringify(fallbackDays)))
  write.catch((e) => console.error('catalog counter write failed:', e.message))
}

// Count every /api/catalog answer (numbers only), the denominator for the fallback rate (fallback / answers). Mirrors
// countCatalogFallback: one HINCRBY per UTC day on dibs:catalog_answers, 400-day TTL; an in-memory map in both modes.
export function countCatalogAnswer() {
  const day = new Date().toISOString().slice(0, 10)
  answerDays[day] = (answerDays[day] || 0) + 1
  const write = durable
    ? redis([['HINCRBY', ANSWERS_KEY, day, 1], ['EXPIRE', ANSWERS_KEY, String(FALLBACK_TTL_SECONDS)]])
    : mkdir(DATA_DIR, { recursive: true }).then(() => writeFile(ANSWERS_FILE, JSON.stringify(answerDays)))
  write.catch((e) => console.error('catalog answer counter write failed:', e.message))
}

// The catalogue-fallback and catalogue-answer counts by UTC day ({ 'YYYY-MM-DD': count }), kept in memory in both
// storage modes. Read-only copies for the admin stats routes, so the exact counters are reported together per day.
export function catalogFallbackByDay() { return { ...fallbackDays } }
export function catalogAnswersByDay() { return { ...answerDays } }

// ---- numbers ----------------------------------------------------------------------------------------------

// Public numbers are cached 60 s; a deletion clears the cache so the totals go down at once.
let cache = null
function invalidate() { cache = null }

const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d

function compute() {
  const devices = new Set()
  const savers = new Set()
  const goals = new Map() // `${h}|${goalId}` -> { brand, weeks, at }
  const ended = new Set() // deleted, bought or withdrawn
  const reached = new Set()
  const firstDeposit = new Map() // goal key -> earliest verified deposit time
  const bought = new Set()
  const snapshots = new Map() // h -> latest snapshot
  const earnedBy = new Map() // h -> latest snapshot with a reliable earned figure (see reliableEarned)
  let nimAdded = 0, cardsBought = 0, cardsUsd = 0
  const verifiedDeposits = []
  let unverified = 0
  const unlock = { card: { deactivate: 0, retire: 0, remove: 0 }, withdraw: { deactivate: 0, retire: 0, remove: 0 } }
  let withdrawals = 0, moves = 0, movedNim = 0, deletions = 0
  const errors = {}
  const perDay = {}
  let since = null

  for (const e of events) {
    devices.add(e.h)
    if (!since || e.at < since) since = e.at
    const d = e.data || {}
    const gk = d.goalId ? `${e.h}|${d.goalId}` : null
    const day = e.at.slice(0, 10)
    perDay[day] = (perDay[day] || 0) + 1
    switch (e.kind) {
      case 'goal_created': goals.set(gk, { brand: d.brand || 'other', weeks: d.weeks ?? null, at: e.at }); break
      case 'deposit':
        if (d.verified) {
          savers.add(e.h); nimAdded += d.nim; verifiedDeposits.push(d.nim)
          if (!firstDeposit.has(gk) || e.at < firstDeposit.get(gk)) firstDeposit.set(gk, e.at)
        } else unverified += 1
        break
      case 'purchase':
        reached.add(gk); ended.add(gk)
        if (d.verified) { cardsBought += 1; cardsUsd += d.usd || 0; bought.add(gk) }
        break
      case 'unlock_step':
        unlock[d.mode][d.step] += 1
        if (d.mode === 'card') reached.add(gk)
        if (d.mode === 'withdraw' && d.step === 'remove') { withdrawals += 1; ended.add(gk) }
        break
      case 'goal_deleted': deletions += 1; ended.add(gk); break
      case 'move': moves += 1; movedNim += d.nim; break
      case 'error': errors[d.key] = (errors[d.key] || 0) + 1; break
      case 'snapshot': {
        const s = snapshots.get(e.h); if (!s || e.at >= s.at) snapshots.set(e.h, { at: e.at, ...d })
        const n = reliableEarned(d)
        const r = earnedBy.get(e.h); if (n != null && (!r || e.at >= r.at)) earnedBy.set(e.h, { at: e.at, n })
        break
      }
      default: break
    }
  }
  unverified += queue.length ? queue.filter((q) => q.ev.kind === 'deposit').length : 0

  let staked = 0, earned = 0
  for (const s of snapshots.values()) staked += s.stakedNim || 0
  for (const r of earnedBy.values()) earned += r.n
  const created = [...goals.keys()]
  const pub = {
    since,
    updatedAt: new Date().toISOString(),
    durable,
    people: devices.size,
    savers: savers.size,
    goalsCreated: goals.size,
    goalsActive: created.filter((k) => !ended.has(k)).length,
    goalsReached: created.filter((k) => reached.has(k)).length,
    cardsBought,
    cardsUsd: round(cardsUsd, 2),
    nimAddedVerified: round(nimAdded, 2),
    nimStakedNow: round(staked, 2),
    nimEarned: earnedBy.size ? round(earned, 5) : null, // null: no reliable report yet, the page says so
    earnedReports: earnedBy.size,
  }

  const brands = {}
  const weeks = {}
  const daysToFirst = []
  for (const [k, g] of goals) {
    const b = (brands[g.brand] ||= { created: 0, firstDeposit: 0, reached: 0, bought: 0 })
    b.created += 1
    if (firstDeposit.has(k)) { b.firstDeposit += 1; daysToFirst.push((Date.parse(firstDeposit.get(k)) - Date.parse(g.at)) / DAY) }
    if (reached.has(k)) b.reached += 1
    if (bought.has(k)) b.bought += 1
    const w = g.weeks == null ? 'unknown' : String(g.weeks)
    weeks[w] = (weeks[w] || 0) + 1
  }
  const last14 = []
  for (let i = 13; i >= 0; i--) { const day = new Date(Date.now() - i * DAY).toISOString().slice(0, 10); last14.push({ day, events: perDay[day] || 0, catalogFallback: fallbackDays[day] || 0 }) }
  const admin = {
    ...pub,
    brands,
    weeksPresets: weeks,
    medianDepositNim: median(verifiedDeposits),
    medianDaysToFirstDeposit: daysToFirst.length ? round(median(daysToFirst), 1) : null,
    unverifiedDeposits: unverified,
    pendingChecks: queue.length,
    unlockSteps: unlock,
    withdrawals,
    moves: { count: moves, nim: round(movedNim, 2) },
    deletions,
    errors,
    days: last14,
    storedEvents: events.length,
  }
  return { pub, admin }
}

export async function publicStats() {
  await ready
  if (cache && Date.now() - cache.at < 60_000) return cache.pub
  cache = { at: Date.now(), pub: compute().pub }
  return cache.pub
}

export async function adminStats() {
  await ready
  return compute().admin
}

// ---- bucketed numbers for the admin dashboard (stats dashboard, part A) ------------------------------------
// Opted-in only (events). The exact daily counters and the Friends numbers are merged in by adminStats.js.
// Everything here is a count: no address, name, email, code, hash or id ever leaves these functions.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10)
// Monday 00:00 UTC of the ISO week that holds ms.
function mondayUTC(ms) {
  const d = new Date(ms)
  const dow = (d.getUTCDay() + 6) % 7 // Mon = 0 ... Sun = 6
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)
}

// The buckets that cover [from, to]: ISO weeks (Monday start, UTC) or calendar months (UTC). Each is a half-open
// window [startMs, endMs). The first week may start a few days before `from` (its Monday); the page sends Monday- and
// month-aligned ranges, so in practice the edges line up. Each has { start (ISO), end (ISO, exclusive), startMs, endMs,
// label }. `from`/`to` are trusted here (adminStats.js validates them before calling).
export function makeBuckets(from, to, bucket) {
  const fromMs = Date.parse(`${from}T00:00:00Z`)
  const toMs = Date.parse(`${to}T00:00:00Z`)
  const out = []
  if (bucket === 'month') {
    let cur = Date.UTC(new Date(fromMs).getUTCFullYear(), new Date(fromMs).getUTCMonth(), 1)
    while (cur <= toMs) {
      const d = new Date(cur); const y = d.getUTCFullYear(); const m = d.getUTCMonth()
      const end = Date.UTC(y, m + 1, 1)
      out.push({ startMs: cur, endMs: end, start: isoDay(cur), end: isoDay(end), label: `${MON[m]} ${y}` })
      cur = end
    }
  } else {
    let cur = mondayUTC(fromMs)
    while (cur <= toMs) {
      const end = cur + 7 * DAY
      const d = new Date(cur)
      out.push({ startMs: cur, endMs: end, start: isoDay(cur), end: isoDay(end), label: `${d.getUTCDate()} ${MON[d.getUTCMonth()]}` })
      cur = end
    }
  }
  return out
}

// Opted-in dashboard numbers for a range: per-bucket counts, the all-time `now` state, the all-time funnel, and the
// weekly retention cohorts. `now`, `funnel` and `cohorts` do not depend on from/to except that cohort rows are the
// weeks inside the range. Returns plain counts only.
export function optedRange(from, to, bucket, now = Date.now(), evs = events) {
  const buckets = makeBuckets(from, to, bucket)
  const nb = buckets.length
  const findBucket = (ms) => { for (let i = 0; i < nb; i++) if (ms >= buckets[i].startMs && ms < buckets[i].endMs) return i; return -1 }

  const op = buckets.map(() => ({ newUsers: 0, active: 0, goalsCreated: 0, deposits: 0, nimDeposited: 0, goalsReached: 0, unlocks: 0, boughtSaved: 0, boughtInstant: 0 }))
  const activeSets = buckets.map(() => new Set())

  const deviceFirst = new Map() // h -> earliest event time (any kind): drives "new user" and goalWithin7
  const deviceFirstGoal = new Map() // h -> earliest goal_created time: drives goalWithin7
  const deviceFirstOpen = new Map() // h -> earliest app_open time: drives cohorts
  const openWeeks = new Map() // h -> Set(Monday ms) of weeks with an app_open
  const devices = new Set()
  const sharers = new Set()
  // One record per goal seen in the opted events. ended = deleted, bought or withdrawn (matches compute()'s "ended").
  // reachMs feeds the per-bucket goalsReached (any purchase or card unlock, instant included). savedReachMs is the
  // honest "reached 100% by saving" moment (a card-mode unlock or a non-instant purchase; never an instant buy) and
  // drives the funnel and medianDaysToGoal. cardRemoved = finished the release in card mode; savedBought = a card
  // bought after saving. removeMs (set once, either mode) feeds the per-bucket unlocks.
  const goals = new Map()
  const goal = (gk) => { let g = goals.get(gk); if (!g) { g = { createdMs: null, usd: null, reachMs: null, savedReachMs: null, removeMs: null, firstDep: false, cardRemoved: false, savedBought: false, ended: false }; goals.set(gk, g) } return g }

  for (const e of evs) {
    const atMs = Date.parse(e.at)
    const h = e.h
    devices.add(h)
    if (!deviceFirst.has(h) || atMs < deviceFirst.get(h)) deviceFirst.set(h, atMs)
    const d = e.data || {}
    const gk = d.goalId ? `${h}|${d.goalId}` : null
    const bi = findBucket(atMs)
    switch (e.kind) {
      case 'app_open': {
        if (!deviceFirstOpen.has(h) || atMs < deviceFirstOpen.get(h)) deviceFirstOpen.set(h, atMs)
        let s = openWeeks.get(h); if (!s) { s = new Set(); openWeeks.set(h, s) }
        s.add(mondayUTC(atMs))
        if (bi >= 0) activeSets[bi].add(h)
        break
      }
      case 'consent': sharers.add(h); break
      case 'goal_created': { const g = goal(gk); g.createdMs = atMs; if (d.usd != null) g.usd = d.usd; if (!deviceFirstGoal.has(h) || atMs < deviceFirstGoal.get(h)) deviceFirstGoal.set(h, atMs); if (bi >= 0) op[bi].goalsCreated += 1; break }
      case 'deposit':
        if (d.verified) { goal(gk).firstDep = true; if (bi >= 0) { op[bi].deposits += 1; op[bi].nimDeposited += d.nim } }
        break
      case 'purchase': {
        const g = goal(gk); g.ended = true
        if (g.reachMs == null || atMs < g.reachMs) g.reachMs = atMs
        // A saved (non-instant) purchase marks reaching 100% the honest way; instant buys skip saving and never set it.
        if (!d.instant && (g.savedReachMs == null || atMs < g.savedReachMs)) g.savedReachMs = atMs
        if (d.verified) { if (!d.instant) g.savedBought = true; if (bi >= 0) { if (d.instant) op[bi].boughtInstant += 1; else op[bi].boughtSaved += 1 } }
        break
      }
      case 'unlock_step': {
        const g = goal(gk)
        if (d.mode === 'card') {
          // A card-mode unlock means the goal reached 100% and the user started the release; the earliest step = reach.
          if (g.reachMs == null || atMs < g.reachMs) g.reachMs = atMs
          if (g.savedReachMs == null || atMs < g.savedReachMs) g.savedReachMs = atMs
          if (d.step === 'remove') g.cardRemoved = true // finished the release toward a card
        }
        if (d.step === 'remove' && (g.removeMs == null || atMs < g.removeMs)) g.removeMs = atMs // per-bucket unlocks, any mode
        if (d.mode === 'withdraw' && d.step === 'remove') g.ended = true
        break
      }
      case 'goal_deleted': goal(gk).ended = true; break
      default: break
    }
  }

  for (const ms of deviceFirst.values()) { const bi = findBucket(ms); if (bi >= 0) op[bi].newUsers += 1 }
  for (let i = 0; i < nb; i++) op[i].active = activeSets[i].size
  for (const g of goals.values()) { if (g.reachMs != null) { const bi = findBucket(g.reachMs); if (bi >= 0) op[bi].goalsReached += 1 } }
  // unlocks = distinct goals whose final unlock step ('remove') landed in the bucket (removeMs is set once per goal).
  for (const g of goals.values()) { if (g.removeMs != null) { const bi = findBucket(g.removeMs); if (bi >= 0) op[bi].unlocks += 1 } }

  // now (all time, current state) + funnel (all time). Funnel counts only goals we saw created.
  // A nested funnel: each goal is scored at the highest stage it reached, then counted in that stage and every stage
  // below it, so a later bar can never be larger than the one before (reaching 100% implies a first deposit, buying
  // implies unlocking, and so on). Stages: 1 first deposit, 2 reached 100% (savedReachMs), 3 finished the release in
  // card mode (cardRemoved), 4 bought a card after saving (savedBought). Instant buys skip saving and stop at stage 0
  // (goal created only); withdraw-mode unlocks are a way out, not a step toward a card, so they never raise the stage.
  let activeGoals = 0, usdSum = 0, usdN = 0, reachedCount = 0
  const daysToGoal = []
  const funnel = { goalCreated: 0, firstDeposit: 0, reached: 0, unlocked: 0, bought: 0 }
  for (const g of goals.values()) {
    if (g.createdMs == null) continue
    const reached = g.savedReachMs != null
    let stage = 0
    if (g.firstDep) stage = 1
    if (reached) stage = Math.max(stage, 2)
    if (g.cardRemoved) stage = Math.max(stage, 3)
    if (g.savedBought) stage = Math.max(stage, 4)
    funnel.goalCreated += 1
    if (stage >= 1) funnel.firstDeposit += 1
    if (stage >= 2) funnel.reached += 1
    if (stage >= 3) funnel.unlocked += 1
    if (stage >= 4) funnel.bought += 1
    // Days to goal only means something when a goal was created and reached at genuinely different times. A gap under
    // an hour is a same-session or same-backfill-upload artifact (created and reached carry the same original moment, so
    // they say nothing about how long someone saved): it is left out of both the median and the "From N reached goals"
    // count. The median needs at least 3 such goals to be shown at all (below that it is too thin to mean anything).
    if (reached && g.savedReachMs - g.createdMs >= MEANINGFUL_GAP_MS) { reachedCount += 1; daysToGoal.push((g.savedReachMs - g.createdMs) / DAY) }
    if (!g.ended) { activeGoals += 1; if (g.usd != null) { usdSum += g.usd; usdN += 1 } }
  }
  // goalWithin7: of the people whose first event is inside the range and is old enough to have had a full 7-day window,
  // how many created a goal within 7 days of that first event. base is the denominator (people with the window),
  // count the numerator. Recent first-timers (first event less than 7 days before `now`) are left out of both.
  const g7FromMs = Date.parse(`${from}T00:00:00Z`)
  const g7ToMs = Date.parse(`${to}T00:00:00Z`) + DAY // end of the `to` day, exclusive
  let g7base = 0, g7count = 0
  for (const [h, fe] of deviceFirst) {
    if (fe < g7FromMs || fe >= g7ToMs) continue // first event not in the range
    if (fe > now - 7 * DAY) continue // the 7-day window is not over yet
    g7base += 1
    const fg = deviceFirstGoal.get(h)
    if (fg != null && fg - fe <= 7 * DAY) g7count += 1
  }

  const nowObj = {
    activeGoals,
    avgGoalUsd: usdN ? round(usdSum / usdN, 2) : null,
    medianDaysToGoal: daysToGoal.length >= MIN_MEDIAN_GOALS ? round(median(daysToGoal), 1) : null,
    reachedCount,
    sharers: sharers.size,
    people: devices.size,
    goalWithin7: { base: g7base, count: g7count },
  }

  // Weekly retention cohorts: one row per ISO week in the range. wN = members (first app_open in the cohort week) who
  // also sent an app_open in the week N weeks later; null while that later week is not over yet (now before its end).
  const cohortWeeks = makeBuckets(from, to, 'week')
  const Ns = [1, 2, 4, 8]
  const byWeek = new Map()
  for (const [h, ms] of deviceFirstOpen) { const wk = mondayUTC(ms); const a = byWeek.get(wk) || []; a.push(h); byWeek.set(wk, a) }
  const cohorts = cohortWeeks.map((w) => {
    const members = byWeek.get(w.startMs) || []
    const row = { start: w.start, people: members.length }
    for (const N of Ns) {
      const weekN = w.startMs + N * 7 * DAY
      if (now < weekN + 7 * DAY) { row[`w${N}`] = null; continue } // that week is not over yet
      let c = 0
      for (const h of members) { const s = openWeeks.get(h); if (s && s.has(weekN)) c += 1 }
      row[`w${N}`] = c
    }
    return row
  })

  const outBuckets = buckets.map((b, i) => ({ start: b.start, label: b.label, opted: { ...op[i], nimDeposited: round(op[i].nimDeposited, 2) } }))
  return { buckets: outBuckets, now: nowObj, funnel, cohorts }
}
