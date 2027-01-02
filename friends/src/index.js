// Dibs Friends: identity linked to the wallet, friend codes, invites, and who sees what.
// It never stores or returns a wallet address, a wallet public key, a gift card code, a PIN, an email,
// a NIM amount, a transaction hash or an IP address. Log lines hold a route, a status and a duration only.
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serve } from '@hono/node-server'
import { pathToFileURL } from 'node:url'
import { timingSafeEqual } from 'node:crypto'
import { createStore } from './store.js'
import {
  verifyWalletSignature, verifyDeviceSignature, addressOf, walletKey, randomId, friendCode, sha256hex, isHex64, CODE_RE,
} from './crypto.js'
import {
  cleanName, cleanVisibility, cleanLook, cleanAvatarId, fullVisibility, applyShared, pruneShared, visibleProfile, sharesNothing, sharedHasError, wishesFor,
  cleanGiftMessage, cleanGiftBanner, cleanGiftValue, cleanEncPub, validBox,
} from './rules.js'
import {
  MAX_OPEN_CLAIMS, claim, release, markSent, thank, ownerClaims, receivedGifts, dropClaimedBetween, dropAllFor, openClaimCount, stripGiftExtra,
  deliverBoxes, openGift,
} from './gifts.js'
import {
  GIFT_ID_RE, getDirectGift, createDirectGift, deliverDirectBoxes, openDirectGift, thankDirect,
  directGiftsReceived, directSentTo, dropDirectGiftsFor, stripDirectBoxesBetween,
} from './directGifts.js'
import {
  BOARDS, boardsChoice, boardMembers, setBoards, dropBoardsFor, countDeposit, makeFetchTx, walletKeys,
} from './boards.js'
import {
  REF_RE, HASH_RE, THX_ID_RE, validNim, cleanChipFields, getChip, putChip, deleteChip,
  annotateGoals, addSentNotice, listNotices, seenNotice, dropChipFor,
  getHashMarker, addThanks, listThanks, seenThanks,
} from './chipIn.js'
import { sweepExpiredBoxes } from './giftBoxIndex.js'
import { bump as bumpStats, read as readCounters } from './counters.js'

// Bumped per app release that changes this service (chip in to a friend's goal, v2.2 Together). Independent of app/package.json.
export const VERSION = '1.9.7'
export const SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000 // every 6 h while the process is up (the free instance also sweeps at start)
const STORE_PROBE_MS = 1500 // health: a real store read must answer within this, else storeOk:false
const AVATAR_ROW_CAP = 50 // avatars travel on at most the first 50 friend rows (size guard)

const MINUTE = 60_000
const REGISTER_MESSAGE_WINDOW = 10 * MINUTE
const DEVICE_TS_WINDOW = 5 * MINUTE
const NONCE_TTL = 10 * 60 // seconds
const DECLINE_TTL = 7 * 24 * 60 * 60 // seconds a declined invite stays visible to its sender
const MAX_DEVICES = 5
const MAX_WALLETS = 5
const MAX_FRIENDS = 200
const MAX_INVITES = 50

const json = (v) => JSON.stringify(v)
const parseJson = (text) => { if (!text) return null; try { return JSON.parse(text) } catch { return null } }

// Simple sliding-window counter, kept in memory only (never stored). Returns true while within the limit.
function limiter() {
  const hits = new Map()
  return (key, windowMs, max) => {
    const now = Date.now()
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs)
    arr.push(now)
    hits.set(key, arr)
    return arr.length <= max
  }
}

const ipOf = (c) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.env?.incoming?.socket?.remoteAddress || 'unknown'

// Order board rows by checked XP, high to low, breaking ties by level (higher first, when the row carries it), then name
// (locale compare), then id, so the order is stable. Then standard competition ranking: equal XP shares a place and the
// next place skips the tie (1, 1, 3). The pinned "my row" on the Global board reads its place from here too, so a tie
// always shows the same number. Returns a new array; never mutates the input.
export const rankRows = (rows) => {
  const sorted = [...rows].sort((a, b) =>
    b.xp - a.xp ||
    (b.level || 0) - (a.level || 0) ||
    String(a.name || '').localeCompare(String(b.name || '')) ||
    (a.id < b.id ? -1 : 1))
  let place = 0
  return sorted.map((r, i) => {
    if (i === 0 || sorted[i - 1].xp !== r.xp) place = i + 1
    return { place, ...r }
  })
}

// Order Global-board rows by level, high to low, ties sharing a place (1, 1, 3), then by name (locale compare), then id
// (v1.7.9 rule). A member with no stored level goes at the end, in name order, with no place (shown as "Level hidden").
// Returns a new array; never mutates the input.
export const rankByLevel = (rows) => {
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || '')) || (a.id < b.id ? -1 : 1)
  const withLevel = rows.filter((r) => typeof r.level === 'number').sort((a, b) => (b.level - a.level) || byName(a, b))
  const noLevel = rows.filter((r) => typeof r.level !== 'number').sort(byName)
  let place = 0
  const placed = withLevel.map((r, i) => {
    if (i === 0 || withLevel[i - 1].level !== r.level) place = i + 1
    return { place, ...r }
  })
  return [...placed, ...noLevel.map((r) => ({ ...r }))] // no-level rows carry no place
}

export function makeApp(store, env = process.env, opts = {}) {
  const app = new Hono()

  // Keys (all prefixed fr:).
  const uKey = (id) => `fr:u:${id}`
  const sharedKey = (id) => `fr:shared:${id}`
  const codeKey = (code) => `fr:code:${code}`
  const wkKey = (wk) => `fr:wk:${wk}`
  const friendsKey = (id) => `fr:friends:${id}`
  const sinceKey = (a, b) => `fr:since:${a}:${b}`
  const invKey = (id) => `fr:inv:${id}`
  const inboxKey = (id) => `fr:in:${id}`
  const sentKey = (id) => `fr:out:${id}`
  const pairKey = (from, to) => `fr:pair:${from}:${to}`

  const loadUser = (id) => store.get(uKey(id))
  const saveUser = (u) => store.set(uKey(u.id), u)
  // Board deposit XP is checked during the request (POST /v1/me/xp/deposit): read the tx from the chain, count it, and
  // answer with the result. No in-memory queue, so a server restart never loses a report. Tests inject their own fetchTx.
  const fetchTx = opts.fetchTx || makeFetchTx(env.NIMIQ_RPC_URL)
  const loadShared = async (id) => (await store.get(sharedKey(id))) || {}
  // Public identity only: never the walletKey, never the stored user object as-is.
  const meObject = (u) => ({ id: u.id, code: u.code, name: u.name, visibility: fullVisibility(u.visibility), look: cleanLook(u.look) })

  async function uniqueCode(id) {
    for (const len of [4, 5]) {
      for (let i = 0; i < 20; i++) { const code = friendCode(len); if (await store.setIfAbsent(codeKey(code), id)) return code }
    }
    throw new Error('could not allocate a friend code')
  }

  async function makeFriends(a, b) {
    const since = new Date().toISOString()
    await store.sadd(friendsKey(a), b)
    await store.sadd(friendsKey(b), a)
    await store.set(sinceKey(a, b), since)
    await store.set(sinceKey(b, a), since)
  }

  async function removeInvite(iid) {
    const inv = await store.get(invKey(iid))
    if (!inv) return
    await store.srem(sentKey(inv.from), iid)
    await store.srem(inboxKey(inv.to), iid)
    await store.del(pairKey(inv.from, inv.to), invKey(iid))
  }

  const limitReq = limiter()
  const limitIp = limiter()
  const limitLookupMin = limiter()
  const limitLookupDay = limiter()
  const limitXp = limiter() // reporting a deposit hash: a write, rate-limited per id

  // ---- middleware ---------------------------------------------------------------------------------------------

  // Logging: route pattern, status and duration only. Never a path with an id, a query, a name, a code or a body.
  app.use('/v1/*', async (c, next) => {
    const t0 = Date.now()
    await next()
    console.log(`${c.req.method} ${c.req.routePath || '/v1/*'} ${c.res.status} ${Date.now() - t0}ms`)
  })

  // CORS: the configured origins, or closed in production and open in development when none are set.
  const origins = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
  const corsOrigin = origins.length ? origins : (env.NODE_ENV === 'production' ? [] : '*')
  app.use('/v1/*', cors({
    origin: corsOrigin,
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'X-Dibs-Id', 'X-Dibs-Ts', 'X-Dibs-Nonce', 'X-Dibs-Sig'],
  }))

  // Read the raw body once (device signatures hash the exact bytes) and cap it: 32 KB for the shared upload (an avatar
  // plus the rest no longer fits in 16), 16 KB for every other route.
  app.use('/v1/*', async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') { c.set('rawBody', ''); return next() }
    const text = await c.req.text().catch(() => '')
    const pathname = new URL(c.req.url).pathname
    let limit = 16 * 1024
    if (c.req.method === 'PUT' && pathname === '/v1/me/shared') limit = 32 * 1024 // an avatar plus the rest
    else if (c.req.method === 'POST' && pathname.endsWith('/deliver')) limit = 4 * 1024 // gift boxes: a small, bounded set
    if (text.length > limit) return c.json({ error: 'TOO_LARGE' }, 413)
    c.set('rawBody', text)
    await next()
  })

  // Device signature on every route but health and register.
  app.use('/v1/*', async (c, next) => {
    const path = new URL(c.req.url).pathname
    // /v1/admin/* has its own FRIENDS_ADMIN_KEY gate (no wallet, no device signature), so it skips this check.
    if (path === '/v1/health' || path === '/v1/register' || path.startsWith('/v1/admin/')) return next()

    const id = c.req.header('X-Dibs-Id') || ''
    if (!limitReq(id || 'anon', MINUTE, 120)) return c.json({ error: 'LIMIT' }, 429)

    const fail = () => c.json({ error: 'UNAUTHORIZED' }, 401)
    const ts = Number(c.req.header('X-Dibs-Ts'))
    const nonce = c.req.header('X-Dibs-Nonce') || ''
    const sig = c.req.header('X-Dibs-Sig') || ''
    if (!id || !Number.isFinite(ts) || !/^[0-9a-f]{16,}$/i.test(nonce) || !/^[0-9a-f]{128}$/i.test(sig)) return fail()
    if (Math.abs(Date.now() - ts) > DEVICE_TS_WINDOW) return fail()
    const user = await loadUser(id)
    if (!user) return fail()
    const u = new URL(c.req.url)
    const canonical = `${c.req.method}\n${u.pathname}${u.search}\n${ts}\n${nonce}\n${sha256hex(c.get('rawBody') || '')}`
    const devicePub = (user.devices || []).find((pub) => verifyDeviceSignature(pub, canonical, sig))
    if (!devicePub) return fail()
    // Replay guard: the nonce must be fresh for this id. Checked after the signature so nonces cannot be burned.
    if (!(await store.setIfAbsent(`fr:nonce:${id}:${nonce}`, 1, NONCE_TTL))) return fail()

    c.set('user', user)
    c.set('me', id)
    c.set('devicePub', devicePub) // which device signed: used to hand back only this device's gift box
    await next()
  })

  // ---- gift box sweep (v1.9.5): enforce the 30-day TTL for real, not only when a record is next read ----------
  // Run at start (after the store is ready) and every 6 h from the bottom of this file; also exposed so tests can drive
  // it. lastSweepAt feeds health's lastSweepAgeSec. Never throws; logs one line per run, no key or id.
  let lastSweepAt = null
  app.runSweep = async () => {
    const { checked, dropped } = await sweepExpiredBoxes(store)
    lastSweepAt = Date.now()
    if (dropped) bumpStats({ gifts_expired: dropped }) // boxes dropped by the 30-day TTL sweep; a count, never which
    console.log(`gift box sweep: checked ${checked}, dropped ${dropped}`)
    return { checked, dropped }
  }

  // ---- health -------------------------------------------------------------------------------------------------

  // A real read against the store with a short timeout, so the monitor sees a dead store. Returns true/false, never throws.
  async function storeOk() {
    let timer
    try {
      const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), STORE_PROBE_MS) })
      await Promise.race([store.get('fr:health:probe'), timeout]) // the key need not exist; the point is the read answers
      return true
    } catch { return false } finally { clearTimeout(timer) }
  }
  const ageSec = (ms) => (ms == null ? null : Math.max(0, Math.round((Date.now() - ms) / 1000)))

  app.get('/v1/health', async (c) => {
    const ok = await storeOk()
    const body = { ok, store: store.kind, version: VERSION, storeOk: ok, lastSweepAgeSec: ageSec(lastSweepAt) }
    return c.json(body, ok ? 200 : 503) // a dead store answers 503 so the uptime monitor notices
  })

  // ---- register / identity ------------------------------------------------------------------------------------

  app.post('/v1/register', async (c) => {
    if (!limitIp(ipOf(c), MINUTE, 10)) return c.json({ error: 'LIMIT' }, 429)
    const body = parseJson(c.get('rawBody'))
    if (!body) return c.json({ error: 'BAD_REQUEST' }, 400)
    const { name, devicePub, wallet } = body
    if (!isHex64(devicePub)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const cleanedName = cleanName(name)
    if (cleanedName === null) return c.json({ error: 'BAD_NAME' }, 400)
    if (!wallet || typeof wallet !== 'object') return c.json({ error: 'BAD_WALLET' }, 400)

    const { message, publicKey, signature } = wallet
    if (typeof message !== 'string') return c.json({ error: 'BAD_WALLET' }, 400)
    const lines = message.split('\n')
    if (lines.length !== 3
      || lines[0] !== 'Dibs Friends: link this wallet'
      || lines[1] !== `Device: ${devicePub}`
      || !lines[2].startsWith('Time: ')) return c.json({ error: 'BAD_WALLET' }, 400)
    const t = Date.parse(lines[2].slice('Time: '.length))
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > REGISTER_MESSAGE_WINDOW) return c.json({ error: 'BAD_WALLET' }, 400)
    if (!verifyWalletSignature({ message, publicKey, signature })) return c.json({ error: 'BAD_WALLET' }, 400)

    const wk = walletKey(addressOf(publicKey))

    // New phone for an existing wallet: add the device key (max 5, oldest dropped) and keep everything else.
    const restore = async (user) => {
      const devices = (user.devices || []).filter((d) => d !== devicePub)
      devices.push(devicePub)
      user.devices = devices.slice(-MAX_DEVICES)
      // Drop the encryption key of any device that just fell off the list (its gift boxes can no longer be opened).
      if (user.encKeys) { for (const k of Object.keys(user.encKeys)) if (!user.devices.includes(k)) delete user.encKeys[k] }
      await saveUser(user)
      return c.json({ restored: true, ...meObject(user) })
    }

    const existingId = await store.get(wkKey(wk))
    if (existingId) { const user = await loadUser(existingId); if (user) return restore(user) }

    const id = randomId()
    // Claim the wallet link atomically; if another device just created it, restore onto that account.
    if (!(await store.setIfAbsent(wkKey(wk), id))) {
      const otherId = await store.get(wkKey(wk))
      const other = otherId && await loadUser(otherId)
      if (other) return restore(other)
    }
    const code = await uniqueCode(id)
    const user = { id, wk, wks: [wk], code, name: cleanedName, devices: [devicePub], createdAt: new Date().toISOString(), visibility: fullVisibility({}), look: {} }
    await saveUser(user)
    bumpStats({ registered: 1 }) // Friends turned on (a genuinely new account, never a restore); fire and forget
    return c.json({ restored: false, ...meObject(user) })
  })

  // ---- me -----------------------------------------------------------------------------------------------------

  // The gifts the owner has received: state 'sent' only (never a claim in state 'claimed', so the surprise holds), each
  // with the giver's identity and, when the giver added them, the message, banner and card value (v1.7.6). This is the
  // ONLY route that carries the message, banner and value. v1.7.3: for a gift delivered in Dibs, `delivered: true` and the
  // ONE sealed box addressed to the calling device's encryption key (`encPub`) - never another device's box, never after
  // the owner opens it. v1.7.4: direct gifts (a friend gifting from their own goal, directGifts.js) join the same list with
  // kind 'direct' and a giftId; wishlist gifts carry kind 'wish'. Sorted by sentAt (wishlist claims have none: they sort
  // first, oldest). [{ kind, brandKey, from: { id, name, seed }, thanked, message?, banner?, value?, delivered?, box?, giftId? }].
  async function giftsReceived(ownerId, encPub) {
    const out = []
    for (const g of await receivedGifts(store, ownerId, encPub)) {
      const from = await loadUser(g.by)
      if (from) out.push({
        kind: 'wish', brandKey: g.brandKey, from: { id: from.id, name: from.name, seed: from.id }, thanked: g.thanked,
        ...(g.message ? { message: g.message } : {}),
        ...(g.banner ? { banner: g.banner } : {}),
        ...(g.value ? { value: g.value } : {}),
        ...(g.delivered ? { delivered: true } : {}),
        ...(g.box ? { box: g.box } : {}),
        __sort: '',
      })
    }
    for (const g of await directGiftsReceived(store, ownerId, encPub)) {
      const from = await loadUser(g.by)
      if (from) out.push({
        kind: 'direct', giftId: g.giftId, brandKey: g.brandKey, from: { id: from.id, name: from.name, seed: from.id }, thanked: g.thanked,
        ...(g.message ? { message: g.message } : {}),
        ...(g.banner ? { banner: g.banner } : {}),
        ...(g.value ? { value: g.value } : {}),
        ...(g.delivered ? { delivered: true } : {}),
        ...(g.box ? { box: g.box } : {}),
        __sort: g.sentAt,
      })
    }
    out.sort((a, b) => (a.__sort < b.__sort ? -1 : a.__sort > b.__sort ? 1 : 0))
    for (const g of out) delete g.__sort
    return out
  }

  app.get('/v1/me', async (c) => {
    const u = c.get('user')
    const encPub = (u.encKeys || {})[c.get('devicePub')] || null
    const shared = await loadShared(u.id)
    const prof = visibleProfile({ id: u.id, name: u.name, visibility: u.visibility, shared, look: u.look }, 'self')
    // Pending chip-in notices a friend sent to this owner (v2.2): each { ref, friendId, hash, nim, banner, message, sentAt },
    // newest first, carried on the owner's own /v1/me exactly as gifts are. Cleared one at a time by .../chip-ins/:hash/seen.
    // v2.2.2: chipThanks are the thanks THIS user received (as a friend who chipped in): { id, ownerId, brandKey, message, at },
    // newest first, no amount/address/hash. Cleared one at a time by .../chip-thanks/:id/seen.
    return c.json({ ...prof, code: u.code, gifts: await giftsReceived(u.id, encPub), chipIns: await listNotices(store, u.id), chipThanks: await listThanks(store, u.id), boards: boardsChoice(u), wallets: walletKeys(u).length })
  })

  // Link another of the wallet's addresses (v1.7.11): on Nimiq Pay the address Friends was registered with and the one
  // deposits are paid from can differ, so the Global board answered wrong_from. This adds the signing address's walletKey
  // to the user's keys (up to 5), with the same wallet-signature check as registration ("add this wallet"). Refuses
  // WALLET_TAKEN when the key already belongs to another user; idempotent for an already linked key. Never stores an
  // address, only its key. countDeposit then accepts a deposit from any linked key.
  app.post('/v1/me/wallets', async (c) => {
    const u = c.get('user')
    const devicePub = c.get('devicePub')
    const body = parseJson(c.get('rawBody'))
    const wallet = body?.wallet
    if (!wallet || typeof wallet !== 'object') return c.json({ error: 'BAD_WALLET' }, 400)
    const { message, publicKey, signature } = wallet
    if (typeof message !== 'string') return c.json({ error: 'BAD_WALLET' }, 400)
    const lines = message.split('\n')
    if (lines.length !== 3
      || lines[0] !== 'Dibs Friends: add this wallet'
      || lines[1] !== `Device: ${devicePub}`
      || !lines[2].startsWith('Time: ')) return c.json({ error: 'BAD_WALLET' }, 400)
    const t = Date.parse(lines[2].slice('Time: '.length))
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > REGISTER_MESSAGE_WINDOW) return c.json({ error: 'BAD_WALLET' }, 400)
    if (!verifyWalletSignature({ message, publicKey, signature })) return c.json({ error: 'BAD_WALLET' }, 400)

    const wk = walletKey(addressOf(publicKey))
    const keys = walletKeys(u)
    if (keys.includes(wk)) return c.json({ wallets: keys.length }) // already linked: idempotent
    if (keys.length >= MAX_WALLETS) return c.json({ error: 'TOO_MANY_WALLETS' }, 409)
    // Claim the key for this user; refuse if it already belongs to someone else.
    if (!(await store.setIfAbsent(wkKey(wk), u.id)) && (await store.get(wkKey(wk))) !== u.id) {
      return c.json({ error: 'WALLET_TAKEN' }, 409)
    }
    u.wks = [...keys, wk]
    await saveUser(u)
    return c.json({ wallets: u.wks.length })
  })

  app.get('/v1/me/as-friend', async (c) => {
    const u = c.get('user')
    const shared = await loadShared(u.id)
    const prof = visibleProfile({ id: u.id, name: u.name, visibility: u.visibility, shared, look: u.look }, 'friend')
    // A goal with a chip-in record gains chipIn: true + ref (never the address), so the owner previews what a friend sees.
    if (Array.isArray(prof.goals)) prof.goals = await annotateGoals(store, u.id, prof.goals)
    return c.json(prof)
  })

  app.patch('/v1/me', async (c) => {
    const u = c.get('user')
    const body = parseJson(c.get('rawBody'))
    if (!body) return c.json({ error: 'BAD_REQUEST' }, 400)
    if ('name' in body) { const n = cleanName(body.name); if (n === null) return c.json({ error: 'BAD_NAME' }, 400); u.name = n }
    if ('visibility' in body) { u.visibility = fullVisibility({ ...u.visibility, ...cleanVisibility(body.visibility) }); invalidateGlobal() } // a level or avatar visibility change must take effect on the boards at once
    if ('look' in body) u.look = cleanLook(body.look)
    // The avatar id for the board rows (v2.1.8): a plain animal slug, kept only to echo on a board row (never on a
    // profile). It is cleared when the phone sends a Nimiq Pay face / null, or when "Your avatar" is turned off.
    if ('avatar' in body) { const id = cleanAvatarId(body.avatar); if (id) u.avatarId = id; else delete u.avatarId }
    if (fullVisibility(u.visibility).avatar === 'off') delete u.avatarId
    await saveUser(u)
    // Turning an item off deletes its stored data at once.
    const shared = await loadShared(u.id)
    const pruned = pruneShared(shared, u.visibility)
    if (json(pruned) !== json(shared)) await store.set(sharedKey(u.id), pruned)
    return c.json(meObject(u))
  })

  // Register this device's gift-encryption public key (v1.7.3). Device-signed, so it is stored against the signing
  // device (always one of `devices`); encKeys is pruned to the current devices. Never anything but the public key.
  app.put('/v1/me/enc-key', async (c) => {
    const u = c.get('user')
    const devicePub = c.get('devicePub')
    const body = parseJson(c.get('rawBody'))
    const encPub = cleanEncPub(body?.encPub)
    if (!encPub) return c.json({ error: 'BAD_REQUEST' }, 400)
    const keys = {}
    for (const [dev, k] of Object.entries(u.encKeys || {})) if ((u.devices || []).includes(dev)) keys[dev] = k
    keys[devicePub] = encPub
    u.encKeys = keys
    await saveUser(u)
    return c.json({ ok: true })
  })

  app.put('/v1/me/shared', async (c) => {
    const u = c.get('user')
    const body = parseJson(c.get('rawBody'))
    if (!body) return c.json({ error: 'BAD_REQUEST' }, 400)
    // A present-but-malformed strict field (totals, avatar, or a value) is rejected and nothing is stored.
    if (sharedHasError(body, u.visibility)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const current = await loadShared(u.id)
    const next = applyShared(current, body, u.visibility)
    await store.set(sharedKey(u.id), next)
    // A wish that just left the shared wishlist: drop any gift message and banner from its sent claim (the claim stays).
    if (Array.isArray(next.wishlist)) {
      const before = Array.isArray(current.wishlist) ? current.wishlist : []
      for (const brand of before) if (!next.wishlist.includes(brand)) await stripGiftExtra(store, u.id, brand)
      const added = next.wishlist.filter((brand) => !before.includes(brand)).length // new wishlist entries only
      if (added) bumpStats({ wishlist_adds: added }) // a count, never which brand
    }
    return c.json(next)
  })

  app.delete('/v1/me', async (c) => {
    const u = c.get('user')
    const id = u.id
    for (const f of await store.smembers(friendsKey(id))) { await store.srem(friendsKey(f), id); await store.del(sinceKey(f, id), sinceKey(id, f)) }
    for (const iid of await store.smembers(inboxKey(id))) { const inv = await store.get(invKey(iid)); if (inv) { await store.srem(sentKey(inv.from), iid); await store.del(pairKey(inv.from, inv.to)) } await store.del(invKey(iid)) }
    for (const iid of await store.smembers(sentKey(id))) { const inv = await store.get(invKey(iid)); if (inv) { await store.srem(inboxKey(inv.to), iid); await store.del(pairKey(inv.from, inv.to)) } await store.del(invKey(iid)) }
    await dropAllFor(store, id) // every claim and gift where this user is giver or owner
    await dropDirectGiftsFor(store, id) // every direct gift where this user is giver or receiver (v1.7.4)
    await dropChipFor(store, id) // every chip-in record this user owns and every chip-in notice sent to them (v2.2)
    await dropBoardsFor(store, id) // off every board, and every monthly XP record gone
    invalidateGlobal()
    for (const wk of walletKeys(u)) await store.del(wkKey(wk)) // every linked wallet key (v1.7.11)
    await store.del(friendsKey(id), inboxKey(id), sentKey(id), codeKey(u.code), sharedKey(id), uKey(id))
    return c.json({ ok: true })
  })

  // ---- leaderboards -------------------------------------------------------------------------------------------
  // Opt-in, by XP the server has checked (deposits only), this UTC month. Rows never carry a wallet address or a hash.

  // The computed Global board, cached 60 s. Keyed by viewer because a row's level now depends on who is looking (a
  // friends-only level shows to its owner, not to others). Cleared whole when a membership or a visibility changes.
  let globalCache = new Map() // viewerId -> { at, rows }
  const invalidateGlobal = () => { globalCache.clear() }

  // Join or leave the boards. { friends, global } booleans. Joining sets joinedAt once; leaving removes the user at once.
  app.put('/v1/me/boards', async (c) => {
    const u = c.get('user')
    const body = parseJson(c.get('rawBody'))
    if (!body || typeof body !== 'object') return c.json({ error: 'BAD_REQUEST' }, 400)
    const want = { friends: body.friends === true, global: body.global === true }
    const before = boardsChoice(u)
    await setBoards(store, u, want)
    await saveUser(u)
    invalidateGlobal()
    const joins = BOARDS.filter((b) => want[b] && !before[b]).length // first join of a board the user was not on
    if (joins) bumpStats({ board_joins: joins }) // numbers only, never which board or who
    return c.json({ boards: boardsChoice(u) })
  })

  // Report a deposit: check it on the chain during this request and answer with the result. Accepted only while the
  // user is on at least one board. The hash is a 64-hex transaction id; it is never stored, only read and fingerprinted
  // for dedupe. Answers { ok, reason }: ok true when counted; otherwise the reason (not_found_yet when the chain does not
  // show it yet, or a rule: wrong_from, wrong_to, before_join, not_this_month, duplicate, day_cap, ...). The phone keeps
  // the hash and retries on not_found_yet (lib/boards.js); a restart cannot lose it because nothing waits in memory.
  app.post('/v1/me/xp/deposit', async (c) => {
    const me = c.get('me')
    const u = c.get('user')
    if (!limitXp(me, MINUTE, 20)) return c.json({ error: 'LIMIT' }, 429)
    if (!boardsChoice(u).friends && !boardsChoice(u).global) return c.json({ error: 'NOT_ON_BOARD' }, 409)
    const body = parseJson(c.get('rawBody'))
    const tx = typeof body?.tx === 'string' ? body.tx.toLowerCase() : ''
    if (!isHex64(tx)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const data = await fetchTx(tx)
    const reason = data ? (await countDeposit(store, u, tx, data)).reason : 'not_found_yet'
    console.log(`leaderboard deposit: ${reason}`) // one line, the reason only (never the hash, never an address)
    return c.json({ ok: reason === 'ok', reason })
  })

  // Is a member's level visible to this viewer? Their level visibility (friends / everyone / off) decides it, with self
  // always able to see its own. `friend` says whether the viewer is a friend of the member.
  const levelVisible = (member, relation) => {
    if (relation === 'self') return true
    const v = fullVisibility(member.visibility).level
    return v === 'everyone' || (v === 'friends' && relation === 'friend')
  }
  // The member's board avatar (v2.1.8): their chosen animal id, echoed on a row only when their own "Your avatar"
  // visibility lets this viewer see it, exactly as on their profile. Global rows need Everyone (strangers look there);
  // Friends rows need Friends or Everyone; the viewer's own row always carries it. No id (off, or a Nimiq Pay face that
  // never became a stored slug) means the row gets no avatar and the app draws the Dibs default, as before. Never a
  // picture, never the wallet.
  const avatarFor = (member, relation, board) => {
    if (!member?.avatarId) return undefined
    if (relation === 'self') return member.avatarId
    const v = fullVisibility(member.visibility).avatar
    const ok = board === 'global' ? v === 'everyone' : (v === 'everyone' || (v === 'friends' && relation === 'friend'))
    return ok ? member.avatarId : undefined
  }
  // Build one Global-board row as this viewer sees it (v1.9.0): id (the avatar seed) and name always; the stored level and
  // rank only when the member's level visibility lets this viewer see it, i.e. the member shares their level with everyone,
  // or the row is the viewer's own (levelVisible). Otherwise the row carries no level and gets no place (the app shows
  // "Level hidden"). A member with no stored level is also last with no place. No XP on Global rows. Never an avatar
  // picture, a wallet or anything else from the profile.
  async function globalRow(id, viewerId) {
    const u = await loadUser(id)
    if (!u) return null
    const relation = id === viewerId ? 'self' : 'other'
    const row = { id: u.id, name: u.name }
    const sh = await loadShared(id)
    if (sh.level && typeof sh.level.level === 'number' && levelVisible(u, relation)) {
      row.level = sh.level.level; row.rank = sh.level.rank
    }
    const av = avatarFor(u, relation, 'global')
    if (av) row.avatar = av // the animal id only; Global shows it when the member shares their avatar with everyone
    return row
  }

  // Build one Friends-board row. The Friends board ranks by the member's Profile XP (shared.level.xp), all time, so it
  // only carries a member who shares their level with this viewer. Returns 'hidden' for a joined friend who does not
  // share their level (counted in a muted line, never shown), or null when the user is gone. Self is always shown.
  async function friendRow(id, relation) {
    const u = await loadUser(id)
    if (!u) return null
    if (!levelVisible(u, relation)) return 'hidden'
    const sh = await loadShared(id)
    const row = { id: u.id, name: u.name, xp: sh.level?.xp || 0 }
    if (sh.level) row.level = sh.level.level
    // The name in their accent and the avatar in their rank frame (their stored look).
    row.look = cleanLook(u.look)
    const av = avatarFor(u, relation, 'friends') // the animal id only; shown when they share their avatar with friends
    if (av) row.avatar = av
    return row
  }

  // The Friends board: me plus my friends who joined it and share their level, ranked by Profile XP (all time, no monthly
  // reset). Returned only when I have at least 3 friends. `count` = friends shown; `hidden` = friends who joined but hide
  // their level (shown as a muted line, never ranked).
  app.get('/v1/boards/friends', async (c) => {
    const me = c.get('me')
    const friendIds = await store.smembers(friendsKey(me))
    if (friendIds.length < 3) return c.json({ needFriends: true, friends: friendIds.length })
    const onBoard = []
    for (const fid of friendIds) if (await store.sismember(`fr:board:friends`, fid)) onBoard.push(fid)
    const rows = []
    let hidden = 0
    const mine = await friendRow(me, 'self')
    if (mine && mine !== 'hidden') rows.push(mine)
    for (const fid of onBoard) {
      const r = await friendRow(fid, 'friend')
      if (r === 'hidden') { hidden += 1; continue }
      if (r) rows.push(r)
    }
    const count = rows.filter((r) => r.id !== me).length
    return c.json({ board: 'friends', count, hidden, rows: rankRows(rows) })
  })

  // The Global board (cached 60 s, v1.7.12): ranked by level, ties sharing a place; a member with no stored level is last
  // with no place. Rows carry place, id, name, level, rank. No XP, no monthly reset. Since v2.1.6 the response also lists
  // every member (rows, capped at 500); top (first 5), me and count are kept unchanged for older app versions.
  async function globalRanking(viewerId) {
    const hit = globalCache.get(viewerId)
    if (hit && Date.now() - hit.at < 60_000) return hit
    const ids = await boardMembers(store, 'global')
    const rows = []
    for (const id of ids) { const r = await globalRow(id, viewerId); if (r) rows.push(r) }
    for (const [k, v] of globalCache) if (Date.now() - v.at >= 60_000) globalCache.delete(k) // drop stale viewers
    const entry = { at: Date.now(), rows: rankByLevel(rows) }
    globalCache.set(viewerId, entry)
    return entry
  }
  app.get('/v1/boards/global', async (c) => {
    const me = c.get('me')
    const { rows } = await globalRanking(me)
    const top = rows.slice(0, 5)
    const mine = rows.find((r) => r.id === me) || null // my own row, with my place (or no place when my level is hidden)
    // The full ranked list, capped at 500 rows. Each row already carries only place, id, name, level, rank (globalRow),
    // so no field is added here. count stays the true member total even when the list is capped.
    const all = rows.slice(0, 500)
    return c.json({ board: 'global', count: rows.length, top, me: mine, rows: all })
  })

  // ---- lookup -------------------------------------------------------------------------------------------------

  app.get('/v1/lookup', async (c) => {
    const me = c.get('me')
    if (!limitLookupMin(me, MINUTE, 10) || !limitLookupDay(me, 24 * 60 * MINUTE, 100)) return c.json({ error: 'LIMIT' }, 429)
    const code = (c.req.query('code') || '').toUpperCase()
    if (!CODE_RE.test(code)) return c.json({ error: 'BAD_CODE' }, 404)
    const id = await store.get(codeKey(code))
    if (!id) return c.json({ error: 'BAD_CODE' }, 404)
    if (id === me) return c.json({ error: 'OWN_CODE' }, 400)
    const u = await loadUser(id)
    if (!u) return c.json({ error: 'BAD_CODE' }, 404)
    const out = { id: u.id, name: u.name, seed: u.id }
    if (fullVisibility(u.visibility).level !== 'off') { const sh = await loadShared(id); if (sh.level) { out.level = sh.level.level; out.rank = sh.level.rank } }
    return c.json(out)
  })

  // ---- invites ------------------------------------------------------------------------------------------------

  app.post('/v1/invites', async (c) => {
    const me = c.get('me')
    const body = parseJson(c.get('rawBody'))
    const code = (body?.code || '').toUpperCase()
    if (!CODE_RE.test(code)) return c.json({ error: 'BAD_CODE' }, 404)
    const toId = await store.get(codeKey(code))
    if (!toId) return c.json({ error: 'BAD_CODE' }, 404)
    if (toId === me) return c.json({ error: 'OWN_CODE' }, 400)
    if (await store.sismember(friendsKey(me), toId)) return c.json({ error: 'ALREADY_FRIENDS' }, 409)

    // A pending invite the other way: both become friends at once.
    const reverse = await store.get(pairKey(toId, me))
    if (reverse) { await makeFriends(me, toId); await removeInvite(reverse); return c.json({ friends: true }) }

    // A pending invite the same way: return the same invite.
    const existing = await store.get(pairKey(me, toId))
    if (existing) { const inv = await store.get(invKey(existing)); if (inv) return c.json({ invite: { id: inv.id } }) }

    if ((await store.smembers(friendsKey(me))).length >= MAX_FRIENDS) return c.json({ error: 'LIMIT' }, 429)
    if ((await store.smembers(sentKey(me))).length >= MAX_INVITES) return c.json({ error: 'LIMIT' }, 429)
    if ((await store.smembers(inboxKey(toId))).length >= MAX_INVITES) return c.json({ error: 'LIMIT' }, 429)

    const iid = randomId()
    const inv = { id: iid, from: me, to: toId, at: new Date().toISOString() }
    await store.set(invKey(iid), inv)
    await store.sadd(sentKey(me), iid)
    await store.sadd(inboxKey(toId), iid)
    await store.setIfAbsent(pairKey(me, toId), iid)
    return c.json({ invite: { id: iid } })
  })

  app.post('/v1/invites/:id/accept', async (c) => {
    const me = c.get('me')
    const iid = c.req.param('id')
    const inv = await store.get(invKey(iid))
    if (!inv || inv.to !== me) return c.json({ error: 'NOT_FOUND' }, 404)
    await makeFriends(inv.from, inv.to)
    await removeInvite(iid)
    return c.json({ friends: true })
  })

  // Receiver declines or sender cancels: silent either way. A declined invite stays visible to its sender
  // (as sent) for 7 days, then it expires quietly; the other side is never told.
  app.delete('/v1/invites/:id', async (c) => {
    const me = c.get('me')
    const iid = c.req.param('id')
    const inv = await store.get(invKey(iid))
    if (!inv || (inv.to !== me && inv.from !== me)) return c.json({ error: 'NOT_FOUND' }, 404)
    if (inv.from === me) {
      await removeInvite(iid)
    } else {
      await store.srem(inboxKey(me), iid)
      await store.del(pairKey(inv.from, inv.to))
      await store.expire(invKey(iid), DECLINE_TTL)
    }
    return c.json({ ok: true })
  })

  // ---- friends ------------------------------------------------------------------------------------------------

  app.get('/v1/friends', async (c) => {
    const me = c.get('me')
    const invites = []
    for (const iid of await store.smembers(inboxKey(me))) {
      const inv = await store.get(invKey(iid))
      if (!inv) { await store.srem(inboxKey(me), iid); continue }
      const from = await loadUser(inv.from)
      if (from) invites.push({ id: inv.id, from: { id: from.id, name: from.name, seed: from.id } })
    }
    const sent = []
    for (const iid of await store.smembers(sentKey(me))) {
      const inv = await store.get(invKey(iid))
      if (!inv) { await store.srem(sentKey(me), iid); continue }
      const to = await loadUser(inv.to)
      if (to) sent.push({ id: inv.id, to: { id: to.id, name: to.name, seed: to.id } })
    }
    const friends = []
    let i = 0
    for (const fid of await store.smembers(friendsKey(me))) {
      const f = await loadUser(fid)
      if (!f) { await store.srem(friendsKey(me), fid); continue }
      const vF = fullVisibility(f.visibility)
      const row = { id: f.id, name: f.name, seed: f.id, since: await store.get(sinceKey(me, fid)), look: cleanLook(f.look), sharesNothing: sharesNothing(f.visibility) }
      // The avatar rides on at most the first 50 rows; the level is unbounded. No totals on rows (it would read as a ranking).
      const wantAvatar = i < AVATAR_ROW_CAP && vF.avatar !== 'off'
      const sh = (vF.level !== 'off' || wantAvatar) ? await loadShared(fid) : null
      if (sh?.level && vF.level !== 'off') { row.level = sh.level.level; row.rank = sh.level.rank }
      if (sh?.avatar && wantAvatar) row.avatar = sh.avatar
      i += 1
      friends.push(row)
    }
    return c.json({ invites, sent, friends })
  })

  app.delete('/v1/friends/:id', async (c) => {
    const me = c.get('me')
    const fid = c.req.param('id')
    await store.srem(friendsKey(me), fid)
    await store.srem(friendsKey(fid), me)
    await store.del(sinceKey(me, fid), sinceKey(fid, me))
    await dropClaimedBetween(store, me, fid) // claims in state 'claimed' between the two go; sent gifts stay
    await stripDirectBoxesBetween(store, me, fid) // direct gift records stay; their sealed boxes are stripped (v1.7.4)
    return c.json({ ok: true })
  })

  // ---- a user's profile for me as viewer ----------------------------------------------------------------------

  app.get('/v1/users/:id', async (c) => {
    const me = c.get('me')
    const id = c.req.param('id')
    const u = await loadUser(id)
    if (!u) return c.json({ error: 'NOT_FOUND' }, 404)
    const rel = id === me ? 'self' : (await store.sismember(friendsKey(me), id)) ? 'friend' : 'stranger'
    const shared = await loadShared(id)
    const prof = visibleProfile({ id: u.id, name: u.name, visibility: u.visibility, shared, look: u.look }, rel)
    // A friend viewing the owner also learns the status of each wish on the owner's visible wishlist, from their own
    // side only. Never on the owner's own views (self) or a stranger's: the surprise holds. visibleProfile only
    // exposes `wishlist` when its visibility is friends/everyone, so `prof.wishlist` is the visible list.
    if (rel === 'friend' && Array.isArray(prof.wishlist) && prof.wishlist.length) {
      prof.wishes = wishesFor(prof.wishlist, await ownerClaims(store, id), me)
    }
    // A friend viewing the owner sees chipIn: true + ref on each active goal with a record (never the address, which is
    // read only via GET /v1/chip/:ref). Only for a friend: a stranger has no goals, and the owner's own views need no ref.
    if (rel === 'friend' && Array.isArray(prof.goals)) prof.goals = await annotateGoals(store, id, prof.goals)
    // The direct gifts THIS caller sent to this user (v1.7.4), giver-only delivered/opened/thanked flags, field by field.
    // Nobody else ever sees them; a caller who sent none (any stranger) gets no field at all, so other views are unchanged.
    if (id !== me) {
      const directSent = await directSentTo(store, me, id)
      if (directSent.length) prof.directSent = directSent
    }
    return c.json(prof)
  })

  // ---- gifts: call dibs on a friend's wish --------------------------------------------------------------------
  // A claim = (owner id, brand key) -> { by: giver id, state: 'claimed' | 'sent', thanked }. The giver saves for the
  // card in their OWN account and sends the code themselves; the server never sees a code, a value or an amount.

  const BRAND_RE = /^[a-z0-9_-]{1,32}$/

  // Can `me` call dibs on `owner`'s wish for `brand`? Allowed only when they are friends, the owner shares the
  // wishlist (friends or everyone) and the brand is on it. Any failure is the same 404, so nothing leaks.
  async function canClaim(me, owner, brand) {
    if (!BRAND_RE.test(brand) || owner === me) return false
    const u = await loadUser(owner)
    if (!u) return false
    if (!(await store.sismember(friendsKey(me), owner))) return false
    if (fullVisibility(u.visibility).wishlist === 'off') return false
    const shared = await loadShared(owner)
    return Array.isArray(shared.wishlist) && shared.wishlist.includes(brand)
  }

  app.post('/v1/users/:id/wishes/:brandKey/claim', async (c) => {
    const me = c.get('me')
    const owner = c.req.param('id')
    const brand = c.req.param('brandKey')
    if (!(await canClaim(me, owner, brand))) return c.json({ error: 'NOT_FOUND' }, 404)
    const r = await claim(store, owner, brand, me)
    if (r === 'taken') return c.json({ error: 'TAKEN' }, 409)
    if (r === 'again') return c.json({ ok: true, state: 'claimed' }) // idempotent for the same giver
    if ((await openClaimCount(store, me)) > MAX_OPEN_CLAIMS) { await release(store, owner, brand, me); return c.json({ error: 'LIMIT' }, 429) }
    return c.json({ ok: true, state: 'claimed' })
  })

  app.delete('/v1/users/:id/wishes/:brandKey/claim', async (c) => {
    const me = c.get('me')
    const r = await release(store, c.req.param('id'), c.req.param('brandKey'), me)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (r === 'sent') return c.json({ error: 'SENT' }, 409) // a sent gift cannot be released
    return c.json({ ok: true })
  })

  // Mark a claim as sent. An optional body { message?, banner?, value? } carries the gift text, banner and card value
  // (v1.7.6) the giver typed; a request with no body (old phones) works exactly as before. The code, PIN or link never
  // reach here (unchanged rule): only the message, the banner choice and the card value. All are stored only on the
  // transition to sent (see markSent); the value is shown only to the receiver.
  app.post('/v1/users/:id/wishes/:brandKey/sent', async (c) => {
    const me = c.get('me')
    const body = parseJson(c.get('rawBody'))
    let message = ''; let banner = ''; let value = ''
    if (body && typeof body === 'object') {
      message = cleanGiftMessage(body.message)
      if (message === null) return c.json({ error: 'BAD_MESSAGE' }, 400)
      banner = cleanGiftBanner(body.banner)
      if (banner === null) return c.json({ error: 'BAD_BANNER' }, 400)
      value = cleanGiftValue(body.value)
      if (value === null) return c.json({ error: 'BAD_VALUE' }, 400)
    }
    const owner = c.req.param('id'); const brand = c.req.param('brandKey')
    const before = (await ownerClaims(store, owner))[brand] // state before: only a claimed->sent is a new send
    const r = await markSent(store, owner, brand, me, { message, banner, value })
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (before?.state === 'claimed') bumpStats({ gifts_sent: 1 }) // first send of this wish; a repeat does not re-count
    return c.json({ ok: true, state: 'sent' })
  })

  app.post('/v1/me/gifts/:brandKey/thanks', async (c) => {
    const me = c.get('me')
    const r = await thank(store, me, c.req.param('brandKey'))
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    return c.json({ ok: true, thanked: true })
  })

  // The owner opened a gift in Dibs (v1.7.3): delete every box and mark it opened. Owner only, idempotent.
  app.post('/v1/me/gifts/:brandKey/opened', async (c) => {
    const me = c.get('me')
    const brand = c.req.param('brandKey')
    const wasOpened = Boolean((await ownerClaims(store, me))[brand]?.openedAt) // count only the first open
    const r = await openGift(store, me, brand)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (!wasOpened) bumpStats({ gifts_opened: 1 })
    return c.json({ ok: true, opened: true })
  })

  // A friend of the owner (v1.7.4) may read the owner's gift-encryption public keys, so they can seal a box for each of
  // the owner's devices. Encryption public keys are public by nature; a direct giver is a friend but not a wish claimer,
  // so v1.7.3's claim-only rule is widened to any friend. A giver who still holds a claim but is no longer a friend (a
  // sent wishlist gift survives unfriend) keeps access, so a resend still works. Anyone else: an indistinguishable 404.
  app.get('/v1/users/:id/enc-keys', async (c) => {
    const me = c.get('me')
    const owner = c.req.param('id')
    const u = await loadUser(owner)
    if (!u) return c.json({ error: 'NOT_FOUND' }, 404)
    let allowed = await store.sismember(friendsKey(me), owner)
    if (!allowed) {
      const claims = await ownerClaims(store, owner)
      allowed = Object.values(claims).some((r) => r.by === me && (r.state === 'claimed' || r.state === 'sent'))
    }
    if (!allowed) return c.json({ error: 'NOT_FOUND' }, 404)
    return c.json({ encKeys: [...new Set(Object.values(u.encKeys || {}))] })
  })

  // The giver delivers the sealed gift boxes on their own sent claim (v1.7.3). At most 5 boxes, each `to` one of the
  // owner's current encryption keys; the 4 KB body limit bounds the set. A resend replaces the boxes; refused once the
  // owner opened it. The server stores and relays the boxes but can never read them.
  app.post('/v1/users/:id/wishes/:brandKey/deliver', async (c) => {
    const me = c.get('me')
    const owner = c.req.param('id')
    const brand = c.req.param('brandKey')
    const body = parseJson(c.get('rawBody'))
    const boxes = body?.boxes
    if (!Array.isArray(boxes) || boxes.length < 1 || boxes.length > 5 || !boxes.every(validBox)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const u = await loadUser(owner)
    if (!u) return c.json({ error: 'NOT_FOUND' }, 404)
    const encPubs = new Set(Object.values(u.encKeys || {}))
    if (!boxes.every((b) => encPubs.has(b.to))) return c.json({ error: 'BAD_REQUEST' }, 400)
    const r = await deliverBoxes(store, owner, brand, me, boxes)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (r === 'not_sent') return c.json({ error: 'NOT_SENT' }, 409)
    if (r === 'opened') return c.json({ error: 'OPENED' }, 409)
    return c.json({ ok: true })
  })

  // ---- direct gifts: a gift from the caller's OWN goal to a friend (v1.7.4) -----------------------------------
  // Not tied to any wish. The record is keyed by a client-generated giftId so a retried send is idempotent. The caller
  // and the receiver must be friends; the message, banner and card value are validated exactly like the wishlist "sent" route.

  app.post('/v1/users/:id/gifts', async (c) => {
    const me = c.get('me')
    const receiver = c.req.param('id')
    if (receiver === me || !(await store.sismember(friendsKey(me), receiver))) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!(await loadUser(receiver))) return c.json({ error: 'NOT_FOUND' }, 404)
    const body = parseJson(c.get('rawBody'))
    const giftId = typeof body?.giftId === 'string' ? body.giftId.toLowerCase() : ''
    if (!GIFT_ID_RE.test(giftId)) return c.json({ error: 'BAD_REQUEST' }, 400)
    if (typeof body?.brandKey !== 'string' || !BRAND_RE.test(body.brandKey)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const message = cleanGiftMessage(body.message)
    if (message === null) return c.json({ error: 'BAD_MESSAGE' }, 400)
    const banner = cleanGiftBanner(body.banner)
    if (banner === null) return c.json({ error: 'BAD_BANNER' }, 400)
    const value = cleanGiftValue(body.value)
    if (value === null) return c.json({ error: 'BAD_VALUE' }, 400)
    const r = await createDirectGift(store, { giftId, giver: me, receiver, brandKey: body.brandKey, message, banner, value })
    if (r === 'conflict') return c.json({ error: 'CONFLICT' }, 409)
    if (r === 'limit') return c.json({ error: 'LIMIT' }, 429)
    if (r === 'created') bumpStats({ gifts_sent: 1 }) // first create only; an idempotent 'again' does not re-count
    return c.json({ ok: true }) // 'created' and 'again' (idempotent) both answer ok
  })

  // The giver delivers the sealed boxes on their own direct gift (same rules as the wishlist deliver route: at most 5
  // boxes, each `to` one of the receiver's current keys, the 4 KB body limit, replace on resend, refused after opened).
  app.post('/v1/users/:id/gifts/:giftId/deliver', async (c) => {
    const me = c.get('me')
    const receiver = c.req.param('id')
    const giftId = c.req.param('giftId')
    const body = parseJson(c.get('rawBody'))
    const boxes = body?.boxes
    if (!Array.isArray(boxes) || boxes.length < 1 || boxes.length > 5 || !boxes.every(validBox)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const rec = await getDirectGift(store, giftId)
    if (!rec || rec.giver !== me || rec.receiver !== receiver) return c.json({ error: 'NOT_FOUND' }, 404)
    const u = await loadUser(receiver)
    if (!u) return c.json({ error: 'NOT_FOUND' }, 404)
    const encPubs = new Set(Object.values(u.encKeys || {}))
    if (!boxes.every((b) => encPubs.has(b.to))) return c.json({ error: 'BAD_REQUEST' }, 400)
    const r = await deliverDirectBoxes(store, giftId, me, boxes)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (r === 'opened') return c.json({ error: 'OPENED' }, 409)
    return c.json({ ok: true })
  })

  // The receiver thanks a direct gift / marks it opened (deletes the boxes, sets openedAt). Receiver only, idempotent.
  app.post('/v1/me/gifts/direct/:giftId/thanks', async (c) => {
    const r = await thankDirect(store, c.req.param('giftId'), c.get('me'))
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    return c.json({ ok: true, thanked: true })
  })
  app.post('/v1/me/gifts/direct/:giftId/opened', async (c) => {
    const me = c.get('me'); const giftId = c.req.param('giftId')
    const before = await getDirectGift(store, giftId) // count only the first open, by the real receiver
    const r = await openDirectGift(store, giftId, me)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (before && before.receiver === me && !before.openedAt) bumpStats({ gifts_opened: 1 })
    return c.json({ ok: true, opened: true })
  })

  // ---- chip in: a friend adds NIM to the owner's goal, paid on chain (v2.2 Together, part 1) ------------------
  // The owner publishes one record per goal (address included) while the switch is on; accepted friends read the address
  // only via GET /v1/chip/:ref and pay the owner directly. The server stores and relays, it never touches the chain: both
  // phones verify the transaction (recipient, value, data, sender) themselves. No code, PIN, email, or friend address.

  // Create or update the owner's record for a goal. Owner only; 20 records max.
  app.put('/v1/me/chip/:ref', async (c) => {
    const me = c.get('me')
    const ref = c.req.param('ref')
    if (!REF_RE.test(ref)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const body = parseJson(c.get('rawBody'))
    const fields = cleanChipFields(body || {})
    if (!fields) return c.json({ error: 'BAD_REQUEST' }, 400)
    const r = await putChip(store, ref, me, fields)
    if (r === 'forbidden') return c.json({ error: 'FORBIDDEN' }, 403)
    if (r === 'cap') return c.json({ error: 'LIMIT' }, 429)
    return c.json({ ok: true, ref })
  })

  // Delete the owner's record at once (the switch turned off, the goal reached 100 %, is unlocking, deleted, or a gift).
  app.delete('/v1/me/chip/:ref', async (c) => {
    const me = c.get('me')
    const ref = c.req.param('ref')
    if (!REF_RE.test(ref)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const r = await deleteChip(store, ref, me)
    if (r === 'not_found') return c.json({ error: 'NOT_FOUND' }, 404)
    if (r === 'forbidden') return c.json({ error: 'FORBIDDEN' }, 403)
    return c.json({ ok: true })
  })

  // A friend reads a record (address included) to pay the chip-in. Accepted friends of the owner only; anyone else, or a
  // missing record, gets the same 404 so the record's existence is never revealed. This is the ONLY route with the address.
  app.get('/v1/chip/:ref', async (c) => {
    const me = c.get('me')
    const ref = c.req.param('ref')
    if (!REF_RE.test(ref)) return c.json({ error: 'NOT_FOUND' }, 404)
    const rec = await getChip(store, ref)
    if (!rec) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!(await store.sismember(friendsKey(me), rec.ownerId))) return c.json({ error: 'NOT_FOUND' }, 404)
    return c.json({ ref: rec.ref, brandKey: rec.brandKey, value: rec.value || '', pct: rec.pct, address: rec.address })
  })

  // A friend posts the sent notice after Nimiq Pay returns a hash and the friend's own app verified it on chain. Accepted
  // friends only (same 404). The hash is deduped per owner (409) so nobody re-posts another friend's transaction. Rate
  // limited per friend per UTC day. Stored for the owner with the friend's id; no friend address, no amount beyond nim.
  app.post('/v1/chip/:ref/sent', async (c) => {
    const me = c.get('me')
    const ref = c.req.param('ref')
    if (!REF_RE.test(ref)) return c.json({ error: 'NOT_FOUND' }, 404)
    const rec = await getChip(store, ref)
    if (!rec) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!(await store.sismember(friendsKey(me), rec.ownerId))) return c.json({ error: 'NOT_FOUND' }, 404)
    const body = parseJson(c.get('rawBody'))
    const hash = typeof body?.hash === 'string' ? body.hash.toLowerCase() : ''
    if (!HASH_RE.test(hash)) return c.json({ error: 'BAD_REQUEST' }, 400)
    if (!validNim(body?.nim)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const message = cleanGiftMessage(body.message)
    if (message === null) return c.json({ error: 'BAD_MESSAGE' }, 400)
    const banner = cleanGiftBanner(body.banner)
    if (banner === null) return c.json({ error: 'BAD_BANNER' }, 400)
    const r = await addSentNotice(store, rec.ownerId, me, { ref, hash, nim: body.nim, banner, message, brandKey: rec.brandKey })
    if (r === 'dup') return c.json({ error: 'DUPLICATE' }, 409)
    if (r === 'limit') return c.json({ error: 'LIMIT' }, 429)
    bumpStats({ chip_in_sent: 1 }) // an anonymous daily total: no ids, no amount
    return c.json({ ok: true }, 201)
  })

  // The owner marks a chip-in notice seen after the app read it: delete it. Idempotent.
  app.post('/v1/me/chip-ins/:hash/seen', async (c) => {
    const me = c.get('me')
    const hash = String(c.req.param('hash') || '').toLowerCase()
    if (!HASH_RE.test(hash)) return c.json({ error: 'BAD_REQUEST' }, 400)
    await seenNotice(store, me, hash)
    return c.json({ ok: true })
  })

  // The owner says thanks for a chip in (v2.2.2). A signed owner request, like the other /v1/me writes. The hash names the
  // chip-in; the marker the friend's sent notice left (chipIn.js) carries the friend id and brand, so a thanks still works
  // after the notice expired or the record was deleted. One thanks per hash (409). On 200 a small notice lands on the
  // friend who chipped in; it carries no amount, no address and no hash. Answers in order: 400, 404, 403, 409, 429, 200.
  app.post('/v1/me/chip-ins/:hash/thanks', async (c) => {
    const me = c.get('me')
    const hash = String(c.req.param('hash') || '').toLowerCase()
    if (!HASH_RE.test(hash)) return c.json({ error: 'BAD_REQUEST' }, 400)
    const body = parseJson(c.get('rawBody'))
    const message = cleanGiftMessage(body?.message)
    if (message === null) return c.json({ error: 'BAD_MESSAGE' }, 400)
    const marker = await getHashMarker(store, me, hash)
    // No marker, or an old flag marker (value 1, pre-2.2.2) without a friendId: nothing to thank.
    if (!marker || typeof marker !== 'object' || !marker.friendId) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!(await store.sismember(friendsKey(me), marker.friendId))) return c.json({ error: 'FORBIDDEN' }, 403)
    const r = await addThanks(store, me, hash, marker.friendId, marker.brandKey || '', message)
    if (r === 'dup') return c.json({ error: 'DUPLICATE' }, 409)
    if (r === 'limit') return c.json({ error: 'LIMIT' }, 429)
    bumpStats({ chip_thanks_sent: 1 }) // an anonymous daily total: no ids
    return c.json({ ok: true })
  })

  // The friend marks a received thanks seen after the app read it: delete it. Idempotent. (id is a 16-hex notice id.)
  app.post('/v1/me/chip-thanks/:id/seen', async (c) => {
    const me = c.get('me')
    const id = String(c.req.param('id') || '').toLowerCase()
    if (!THX_ID_RE.test(id)) return c.json({ error: 'BAD_REQUEST' }, 400)
    await seenThanks(store, me, id)
    return c.json({ ok: true })
  })

  // ---- admin: exact daily Friends counters ------------------------------------------------------------------
  // Gated by FRIENDS_ADMIN_KEY (set by Aziz in Render, never generated or printed here). If the env var is missing the
  // route does not exist: 404. Wrong or missing key: 401, no body, constant-time compare. ?from=YYYY-MM-DD&to=YYYY-MM-DD,
  // at most 400 days; a bad or too-wide range: 400. Returns { days: { day: {...} } }, numbers only.
  const adminKeyOk = (given) => {
    const key = env.FRIENDS_ADMIN_KEY || ''
    if (!key || typeof given !== 'string') return false
    const a = Buffer.from(given); const b = Buffer.from(key)
    return a.length === b.length && timingSafeEqual(a, b)
  }
  app.get('/v1/admin/counters', async (c) => {
    if (!env.FRIENDS_ADMIN_KEY) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!adminKeyOk(c.req.header('x-admin-key'))) return c.body(null, 401)
    const days = await readCounters(c.req.query('from'), c.req.query('to'))
    if (!days) return c.json({ error: 'BAD_RANGE' }, 400)
    return c.json({ days })
  })

  // ---- admin: the Christmas giveaway eligibility list (2026) --------------------------------------------------
  // Same FRIENDS_ADMIN_KEY gate as counters (404 when unset, 401 on a wrong key, constant-time compare, never printed).
  // The full list of Global-board members eligible for the draw: only what the Global board already shows a member
  // (name, level, rank) plus the friend code, needed to send the prize in Dibs. Never a wallet, key, device, email,
  // avatar, XP, wishlist or anything else. A member counts only when they are on the Global board, their level is
  // visible to others (the same levelVisible rule as globalRow, relation 'other' = shares level with everyone), and that
  // level is at least minLevel (integer 1..100, default 3, else 400). Friend codes listed in GIVEAWAY_EXCLUDE (env,
  // comma-separated; Aziz types it in Render; missing = no exclusions) are dropped: the response reports how many were
  // excluded, never which. Sorted by name (case-insensitive) then id; n is 1..count in that order. No store beyond the
  // reads the board already does, nothing logged, no caching.
  const giveawayExcludes = () =>
    new Set((env.GIVEAWAY_EXCLUDE || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))
  app.get('/v1/admin/giveaway', async (c) => {
    if (!env.FRIENDS_ADMIN_KEY) return c.json({ error: 'NOT_FOUND' }, 404)
    if (!adminKeyOk(c.req.header('x-admin-key'))) return c.body(null, 401)
    c.header('Cache-Control', 'no-store')
    const rawLevel = c.req.query('minLevel')
    let minLevel = 3
    if (rawLevel !== undefined) {
      if (!/^\d+$/.test(rawLevel)) return c.json({ error: 'BAD_LEVEL' }, 400)
      minLevel = Number(rawLevel)
      if (minLevel < 1 || minLevel > 100) return c.json({ error: 'BAD_LEVEL' }, 400)
    }
    const exclude = giveawayExcludes()
    let excluded = 0
    const rows = []
    for (const id of await boardMembers(store, 'global')) {
      const u = await loadUser(id)
      if (!u) continue
      const sh = await loadShared(id)
      // The level must be stored and visible to another member (shared with everyone), exactly as the Global board shows it.
      if (!(sh.level && typeof sh.level.level === 'number' && levelVisible(u, 'other'))) continue
      if (sh.level.level < minLevel) continue
      if (exclude.has(u.code)) { excluded += 1; continue }
      rows.push({ id: u.id, name: u.name, level: sh.level.level, rank: sh.level.rank, code: u.code })
    }
    rows.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const entries = rows.map((r, i) => ({ n: i + 1, name: r.name, level: r.level, rank: r.rank, code: r.code }))
    return c.json({ at: new Date().toISOString(), minLevel, count: entries.length, excluded, entries, sha256: sha256hex(json(entries)) })
  })

  app.notFound((c) => c.json({ error: 'NOT_FOUND' }, 404))
  app.onError((err, c) => { console.log(`ERROR ${c.req.routePath || '/v1/*'} ${err?.name || 'Error'}`); return c.json({ error: 'SERVER_ERROR' }, 500) })

  return app
}

// Run directly: refuse to start without a salt in production, then build the real store and listen.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.NODE_ENV === 'production' && !process.env.FRIENDS_SALT) {
    console.error('FRIENDS_SALT is required in production (rotating it unlinks every wallet). Refusing to start.')
    process.exit(1)
  }
  const store = createStore()
  const app = makeApp(store)
  const port = Number(process.env.PORT || 8788)
  serve({ fetch: app.fetch, port }, () => console.log(`friends server on http://localhost:${port} (store: ${store.kind}, version ${VERSION})`))
  // Sweep expired gift boxes now (the free instance may have slept through a daily timer) and every 6 h after.
  app.runSweep().catch((e) => console.log(`gift box sweep failed: ${e?.name || 'Error'}`))
  const sweepTimer = setInterval(() => app.runSweep().catch((e) => console.log(`gift box sweep failed: ${e?.name || 'Error'}`)), SWEEP_INTERVAL_MS)
  sweepTimer.unref?.()
}
