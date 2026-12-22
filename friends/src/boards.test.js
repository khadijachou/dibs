// Leaderboards: the deposit-XP rules (countDeposit) checked case by case, plus the routes end to end with a mocked RPC.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { createMemoryStore } from './store.js'
import { makeApp, rankRows, rankByLevel } from './index.js'
import { walletKey, addressOf } from './crypto.js'
import { countDeposit, setBoards, boardsChoice, joinedAtMs } from './boards.js'

const STAKING = 'NQ77 0000 0000 0000 0000 0000 0000 0000 0001'
const toHex = (u8) => Buffer.from(u8).toString('hex')
const utf8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'))
const concat = (...ps) => { const n = ps.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of ps) { o.set(p, i); i += p.length } return o }
const sha256hex = (s) => toHex(sha256(utf8(s)))
const newKey = () => { const sk = ed25519.utils.randomSecretKey(); return { sk, pub: toHex(ed25519.getPublicKey(sk)) } }
const space4 = (a) => a.replace(/(.{4})(?=.)/g, '$1 ') // the RPC returns addresses with spaces; the server strips them

// A wallet address with no spaces, and the matching walletKey the server stores.
const ADDR = 'NQ11AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH'
const WK = walletKey(ADDR)
// A second address of the same wallet (the one deposits are paid from), and its key (v1.7.11).
const ADDR2 = 'NQ22BBBBCCCCDDDDEEEEFFFFGGGGHHHHJJJJ'
const WK2 = walletKey(ADDR2)
const ms = (iso) => Date.parse(iso)

// A deposit tx data object as getTransactionByHash returns it (from with spaces, to the staking contract).
const depTx = (nim, iso, { from = space4(ADDR), to = STAKING, ok = true } = {}) =>
  ({ executionResult: ok, from, to, value: nim * 100_000, timestamp: ms(iso) })

const user = (over = {}) => ({ id: 'u1', wk: WK, boards: { friends: '2026-11-01T00:00:00.000Z' }, ...over })
const NOW = ms('2026-11-15T12:00:00Z')

// ---- countDeposit rules -------------------------------------------------------------------------------------

test('counts a valid deposit: 10 XP, and remembers the NIM', async () => {
  const s = createMemoryStore()
  const u = user()
  const r = await countDeposit(s, u, 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  assert.equal(r.counted, true)
  assert.equal(r.xp, 10)
  const rec = await s.get(`fr:xp:u1:2026-11`)
  assert.equal(rec.xp, 10)
  assert.equal(rec.nim, 50)
  assert.equal(rec.days['2026-11-10'], 1)
})

test('5 XP per 1,000 NIM crossed, cumulatively over the month', async () => {
  const s = createMemoryStore()
  const u = user()
  // 600 then 600: crosses 1,000 once on the second -> 10 + (10 + 5).
  const a = await countDeposit(s, u, 'a'.repeat(64), depTx(600, '2026-11-02T09:00:00Z'), NOW)
  const b = await countDeposit(s, u, 'b'.repeat(64), depTx(600, '2026-11-03T09:00:00Z'), NOW)
  assert.equal(a.xp, 10)
  assert.equal(b.xp, 15)
  // A single 2,500 NIM deposit crosses twice: 10 + 5*2.
  const s2 = createMemoryStore()
  const c = await countDeposit(s2, user(), 'c'.repeat(64), depTx(2500, '2026-11-02T09:00:00Z'), NOW)
  assert.equal(c.xp, 20)
})

test('a deposit from another wallet does not count', async () => {
  const s = createMemoryStore()
  const r = await countDeposit(s, user(), 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z', { from: space4('NQ99ZZZZ') }), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'wrong_from')
})

test('a deposit from a second linked wallet (wks) counts; an unlinked address still does not', async () => {
  const s = createMemoryStore()
  const u = user({ wks: [WK, WK2] }) // registration key plus the linked staking-address key
  const ok = await countDeposit(s, u, 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z', { from: space4(ADDR2) }), NOW)
  assert.equal(ok.counted, true)
  assert.equal(ok.xp, 10)
  const no = await countDeposit(s, user({ wks: [WK] }), 'b'.repeat(64), depTx(50, '2026-11-10T09:00:00Z', { from: space4(ADDR2) }), NOW)
  assert.equal(no.counted, false)
  assert.equal(no.reason, 'wrong_from')
})

test('an old user with only `wk` (no wks) still counts a deposit from it', async () => {
  const s = createMemoryStore()
  const u = { id: 'old', wk: WK, boards: { global: '2026-11-01T00:00:00.000Z' } } // pre-v1.7.11 record, no wks
  const r = await countDeposit(s, u, 'c'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  assert.equal(r.counted, true)
  assert.equal(r.xp, 10)
})

test('a deposit to another address does not count', async () => {
  const s = createMemoryStore()
  const r = await countDeposit(s, user(), 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z', { to: 'NQ00 0000' }), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'wrong_to')
})

test('a not-executed transaction does not count', async () => {
  const s = createMemoryStore()
  const r = await countDeposit(s, user(), 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z', { ok: false }), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'not_executed')
})

test('a deposit before the user joined does not count', async () => {
  const s = createMemoryStore()
  const u = user({ boards: { friends: '2026-11-12T00:00:00.000Z' } })
  const r = await countDeposit(s, u, 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'before_join')
})

test('a deposit from last month does not count', async () => {
  const s = createMemoryStore()
  const u = user({ boards: { friends: '2026-10-01T00:00:00.000Z' } })
  const r = await countDeposit(s, u, 'a'.repeat(64), depTx(50, '2026-10-20T09:00:00Z'), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'not_this_month')
})

test('the 4th counted deposit of a UTC day does not count', async () => {
  const s = createMemoryStore()
  const u = user()
  for (let i = 0; i < 3; i++) {
    const r = await countDeposit(s, u, String(i).repeat(64), depTx(10, '2026-11-10T09:00:00Z'), NOW)
    assert.equal(r.counted, true, `deposit ${i}`)
  }
  const fourth = await countDeposit(s, u, 'z'.repeat(64), depTx(10, '2026-11-10T20:00:00Z'), NOW)
  assert.equal(fourth.counted, false)
  assert.equal(fourth.reason, 'day_cap')
  // The next UTC day is fine again.
  const nextDay = await countDeposit(s, u, 'y'.repeat(64), depTx(10, '2026-11-11T01:00:00Z'), NOW)
  assert.equal(nextDay.counted, true)
})

test('the same transaction counts only once', async () => {
  const s = createMemoryStore()
  const u = user()
  const a = await countDeposit(s, u, 'd'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  const b = await countDeposit(s, u, 'd'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  assert.equal(a.counted, true)
  assert.equal(b.counted, false)
  assert.equal(b.reason, 'duplicate')
})

test('a user on no board does not count', async () => {
  const s = createMemoryStore()
  const r = await countDeposit(s, user({ boards: {} }), 'a'.repeat(64), depTx(50, '2026-11-10T09:00:00Z'), NOW)
  assert.equal(r.counted, false)
  assert.equal(r.reason, 'not_on_board')
})

// ---- setBoards / joinedAt -----------------------------------------------------------------------------------

test('joining sets joinedAt once; leaving removes it, rejoining sets a new one', async () => {
  const s = createMemoryStore()
  const u = { id: 'u1', wk: WK }
  await setBoards(s, u, { friends: true, global: false }, ms('2026-11-01T00:00:00Z'))
  assert.equal(u.boards.friends, '2026-11-01T00:00:00.000Z')
  assert.equal(boardsChoice(u).global, false)
  assert.ok(await s.sismember('fr:board:friends', 'u1'))
  // Staying on keeps the original joinedAt.
  await setBoards(s, u, { friends: true, global: true }, ms('2026-11-05T00:00:00Z'))
  assert.equal(u.boards.friends, '2026-11-01T00:00:00.000Z')
  assert.equal(u.boards.global, '2026-11-05T00:00:00.000Z')
  // Leaving friends removes membership; rejoining later sets a new time.
  await setBoards(s, u, { friends: false, global: true }, ms('2026-11-06T00:00:00Z'))
  assert.equal(u.boards.friends, undefined)
  assert.ok(!(await s.sismember('fr:board:friends', 'u1')))
  await setBoards(s, u, { friends: true, global: true }, ms('2026-11-10T00:00:00Z'))
  assert.equal(u.boards.friends, '2026-11-10T00:00:00.000Z')
  assert.equal(joinedAtMs(u), ms('2026-11-05T00:00:00Z')) // earliest active join (global)
})

// ---- rankRows: standard competition ranking, ties share a place ---------------------------------------------

test('two rows at 0 XP share place 1', () => {
  const out = rankRows([{ id: 'b', xp: 0 }, { id: 'a', xp: 0 }])
  assert.deepEqual(out.map((r) => r.place), [1, 1])
})

test('three rows, two tied: places are 1, 1, 3 (the next place skips the tie)', () => {
  const out = rankRows([{ id: 'x', xp: 10 }, { id: 'y', xp: 10 }, { id: 'z', xp: 0 }])
  assert.deepEqual(out.map((r) => r.place), [1, 1, 3])
})

test('a tie is ordered by level first (higher level ahead), both still sharing the place', () => {
  const out = rankRows([{ id: 'a', xp: 50, level: 2 }, { id: 'b', xp: 50, level: 7 }])
  assert.deepEqual(out.map((r) => r.id), ['b', 'a']) // level 7 ahead of level 2
  assert.deepEqual(out.map((r) => r.place), [1, 1]) // same XP, same place
})

test('my pinned row reads its shared place from the ranking when tied', () => {
  // Three at the top on 100 XP, then me on 40. Finding my row gives the place the ranking assigned.
  const ranked = rankRows([{ id: 'a', xp: 100 }, { id: 'me', xp: 40 }, { id: 'b', xp: 100 }, { id: 'c', xp: 100 }])
  const mine = ranked.find((r) => r.id === 'me')
  assert.equal(mine.place, 4) // three tied at place 1, so I am 4th, not 2nd
  // And when I tie for the top, my pinned place is the shared 1.
  const tied = rankRows([{ id: 'a', xp: 40 }, { id: 'me', xp: 40 }, { id: 'b', xp: 10 }])
  assert.equal(tied.find((r) => r.id === 'me').place, 1)
})

// ---- rankByLevel: the Global board order (v1.7.12) ----------------------------------------------------------

test('rankByLevel orders by level, ties share a place, then by name', () => {
  const out = rankByLevel([
    { id: 'a', name: 'Bea', level: 7 },
    { id: 'b', name: 'Ada', level: 7 },
    { id: 'c', name: 'Cy', level: 3 },
  ])
  assert.deepEqual(out.map((r) => r.name), ['Ada', 'Bea', 'Cy']) // level 7 first, tie broken by name
  assert.deepEqual(out.map((r) => r.place), [1, 1, 3]) // the tie shares place 1, the next skips to 3
})

test('rankByLevel puts members with no level last, with no place', () => {
  const out = rankByLevel([
    { id: 'a', name: 'Ada' }, // no level
    { id: 'b', name: 'Bea', level: 4 },
    { id: 'c', name: 'Cy' }, // no level
  ])
  assert.equal(out[0].id, 'b')
  assert.equal(out[0].place, 1)
  assert.equal(out[1].place, undefined) // no-level rows carry no place
  assert.equal(out[2].place, undefined)
  assert.deepEqual([out[1].name, out[2].name], ['Ada', 'Cy']) // no-level members in name order, at the end
})

// ---- routes, end to end with a mocked RPC -------------------------------------------------------------------

let ipN = 0
const nimiqHash = (message) => { const m = utf8(message); return sha256(concat(Uint8Array.of(0x16), utf8('Nimiq Signed Message:\n'), utf8(String(m.length)), m)) }
async function register(a, { dev = newKey(), wallet = newKey() } = {}) {
  const t = new Date().toISOString()
  const message = `Dibs Friends: link this wallet\nDevice: ${dev.pub}\nTime: ${t}`
  const sig = toHex(ed25519.sign(nimiqHash(message), wallet.sk))
  const body = { name: 'Tester', devicePub: dev.pub, wallet: { message, publicKey: wallet.pub, signature: sig } }
  const res = await a.request('/v1/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${ipN++ >> 8}.${ipN & 255}` }, body: JSON.stringify(body) })
  return { ...(await res.json()), dev, wallet }
}
function signed(dev, id, method, path, bodyText) {
  const ts = Date.now(); const nonce = toHex(randomBytes(16))
  const canonical = `${method}\n${path}\n${ts}\n${nonce}\n${sha256hex(bodyText || '')}`
  const sig = toHex(ed25519.sign(utf8(canonical), dev.sk))
  return { 'X-Dibs-Id': id, 'X-Dibs-Ts': String(ts), 'X-Dibs-Nonce': nonce, 'X-Dibs-Sig': sig }
}
async function call(a, who, method, path, bodyObj) {
  const bodyText = bodyObj === undefined ? '' : JSON.stringify(bodyObj)
  const headers = signed(who.dev, who.id, method, path, bodyText)
  const init = { method, headers }
  if (method !== 'GET') { headers['content-type'] = 'application/json'; init.body = bodyText }
  const res = await a.request(path, init)
  return { status: res.status, body: await res.json().catch(() => null) }
}
async function befriend(a, x, y) { // x invites y, y accepts
  const inv = await call(a, x, 'POST', '/v1/invites', { code: y.code })
  await call(a, y, 'POST', `/v1/invites/${inv.body.invite.id}/accept`)
}

// Build an app that resolves a deposit hash from a fixed map (mocked RPC), checked during the request (no queue).
function appWithRpc(txByHash) {
  const store = createMemoryStore()
  const a = makeApp(store, {}, { fetchTx: async (h) => txByHash[h] || null })
  return { a, store }
}

// A deposit tx from a registered user's own wallet (its address derived from the wallet public key, spaced like the RPC).
const depFrom = (who, nim, iso) => depTx(nim, iso, { from: space4(addressOf(who.wallet.pub)) })
const depFromPub = (pub, nim, iso) => depTx(nim, iso, { from: space4(addressOf(pub)) })
// Link another of the wallet's addresses: sign "add this wallet" with that address's key (keyPair = { sk, pub }).
async function addWallet(a, who, keyPair) {
  const message = `Dibs Friends: add this wallet\nDevice: ${who.dev.pub}\nTime: ${new Date().toISOString()}`
  const signature = toHex(ed25519.sign(nimiqHash(message), keyPair.sk))
  return call(a, who, 'POST', '/v1/me/wallets', { wallet: { message, publicKey: keyPair.pub, signature } })
}
// Share this user's level (and Profile XP): set the level visibility (friends by default, or everyone), then upload
// { level, rank, xp }. On Global, only an "everyone" level (or the viewer's own) is shown to a given viewer (v1.9.0).
async function shareLevel(a, who, { level = 1, xp = 0, rank = 'starter', vis = 'friends' } = {}) {
  await call(a, who, 'PATCH', '/v1/me', { visibility: { level: vis } })
  await call(a, who, 'PUT', '/v1/me/shared', { level: { level, rank, xp } })
}

// Share this user's board avatar (v2.1.8): set the "Your avatar" visibility and send the animal id (as the app does in
// its look PATCH). Only the id travels, never a picture or the wallet.
async function shareAvatar(a, who, { id = 'panda', vis = 'friends' } = {}) {
  await call(a, who, 'PATCH', '/v1/me', { visibility: { avatar: vis }, avatar: id })
}

test('reporting a deposit requires a board, rejects a bad hash, and is checked at once', async () => {
  const hash = 'a'.repeat(64)
  const { a } = appWithRpc({ [hash]: null }) // the chain does not show this hash yet
  const u = await register(a)
  // Not on a board yet: the report is refused.
  const refused = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: hash })
  assert.equal(refused.status, 409)
  // A bad hash is rejected.
  await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  const bad = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: 'nope' })
  assert.equal(bad.status, 400)
  // A valid hash the chain does not show yet: answered not_found_yet (the phone keeps it and retries), ok false.
  const pending = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: hash })
  assert.equal(pending.status, 200)
  assert.equal(pending.body.ok, false)
  assert.equal(pending.body.reason, 'not_found_yet')
})

test('the deposit route still records during the request; a restart cannot lose it (the record is deduped)', async () => {
  // The route and its XP record are kept but no longer feed the board; the app no longer reports deposits (v1.7.12).
  const store = createMemoryStore()
  const hash = 'b'.repeat(64)
  const txByHash = {}
  let a = makeApp(store, {}, { fetchTx: async (h) => txByHash[h] || null })
  const u = await register(a)
  await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  txByHash[hash] = depFrom(u, 500, new Date().toISOString()) // timestamped after the join, so it counts
  const r = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: hash })
  assert.equal(r.body.ok, true)
  assert.equal(r.body.reason, 'ok')
  // A fresh app over the same store (a server restart): the record persisted, nothing waited in memory.
  a = makeApp(store, {}, { fetchTx: async (h) => txByHash[h] || null })
  const again = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: hash })
  assert.equal(again.body.reason, 'duplicate') // deduped from the stored record
})

test('Friends board ranks by shared Profile XP with ties; a friend who hides their level is left out and counted', async () => {
  const { a } = appWithRpc({})
  const [me, f1, f2, f3] = await Promise.all([register(a), register(a), register(a), register(a)])
  await befriend(a, me, f1)
  await befriend(a, me, f2)
  await befriend(a, me, f3)
  for (const u of [me, f1, f2, f3]) await call(a, u, 'PUT', '/v1/me/boards', { friends: true, global: false })
  // Profile XP, shared as the level item: f1 and f2 tie on 500 (f1 the higher level, so first); me on 100. f3 hides level.
  await shareLevel(a, me, { level: 2, xp: 100 })
  await shareLevel(a, f1, { level: 5, xp: 500 })
  await shareLevel(a, f2, { level: 2, xp: 500 })
  // f3 joined but never turns its level on: it stays hidden.

  const fb = await call(a, me, 'GET', '/v1/boards/friends')
  assert.equal(fb.status, 200)
  assert.equal(fb.body.count, 2) // friends shown: f1, f2
  assert.equal(fb.body.hidden, 1) // f3 joined but hides its level
  const ids = fb.body.rows.map((r) => r.id)
  assert.ok(ids.includes(me.id) && ids.includes(f1.id) && ids.includes(f2.id) && !ids.includes(f3.id))
  assert.equal(fb.body.rows[0].id, f1.id) // 500 XP, higher level first
  assert.equal(fb.body.rows[1].id, f2.id) // 500 XP, tie
  assert.equal(fb.body.rows[0].place, 1)
  assert.equal(fb.body.rows[1].place, 1) // the tie shares the place
  assert.equal(fb.body.rows[0].xp, 500)
  assert.equal(fb.body.rows[2].id, me.id)
  assert.equal(fb.body.rows[2].place, 3) // the tie skips place 2
  assert.equal(fb.body.rows[2].xp, 100)
})

test('Global board ranks by level: ties share a place, no-level members are last with no place, and rows carry no xp', async () => {
  const { a } = appWithRpc({})
  const [me, f1, f2, f3] = await Promise.all([register(a), register(a), register(a), register(a)])
  for (const u of [me, f1, f2, f3]) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  // Levels shared with everyone, so they show to any viewer on the Global board.
  await shareLevel(a, me, { level: 3, vis: 'everyone' })
  await shareLevel(a, f1, { level: 7, vis: 'everyone' })
  await shareLevel(a, f2, { level: 7, vis: 'everyone' })
  // f3 joined but never shared a level: it has no stored level at all.

  const gb = await call(a, me, 'GET', '/v1/boards/global')
  assert.equal(gb.status, 200)
  assert.equal(gb.body.count, 4)
  const rows = gb.body.top
  for (const r of rows) assert.equal('xp' in r, false) // no XP on Global rows
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]))
  assert.equal(byId[f1.id].level, 7)
  assert.equal(byId[f1.id].place, 1)
  assert.equal(byId[f2.id].place, 1) // tie on level 7 shares place 1
  assert.equal(byId[me.id].level, 3)
  assert.equal(byId[me.id].place, 3) // the tie skips place 2
  assert.equal(byId[f3.id].level, undefined) // no stored level
  assert.equal(byId[f3.id].place, undefined) // last, no place ("Level hidden" on the app)
  assert.equal(rows[rows.length - 1].id, f3.id)
  assert.equal(gb.body.me.id, me.id)
  assert.equal(gb.body.me.place, 3) // my own row carries my place

  // f1 leaves the Global board: gone from it at once (cache invalidated on the membership change).
  await call(a, f1, 'PUT', '/v1/me/boards', { friends: false, global: false })
  const gb2 = await call(a, me, 'GET', '/v1/boards/global')
  assert.ok(!gb2.body.top.some((r) => r.id === f1.id))
  assert.equal(gb2.body.count, 3)

  // me deletes the profile: off the Global board.
  await call(a, me, 'DELETE', '/v1/me')
  const gb3 = await call(a, f2, 'GET', '/v1/boards/global')
  assert.ok(!gb3.body.top.some((r) => r.id === me.id))
})

test('Global board respects level visibility: a friends-only level is hidden from other viewers, shown to its owner, and an everyone level shows to all', async () => {
  const { a } = appWithRpc({})
  const [owner, other] = await Promise.all([register(a), register(a)])
  for (const u of [owner, other]) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  await shareLevel(a, owner, { level: 9, vis: 'friends' }) // owner shares the level with friends only
  await shareLevel(a, other, { level: 2, vis: 'everyone' })

  // Another viewer (not a friend) sees the owner with no level and no place: "Level hidden", ranked last.
  const byOther = await call(a, other, 'GET', '/v1/boards/global')
  const ownerToOther = byOther.body.top.find((r) => r.id === owner.id)
  assert.equal(ownerToOther.level, undefined)
  assert.equal(ownerToOther.rank, undefined)
  assert.equal(ownerToOther.place, undefined) // no place when the level is hidden from this viewer
  assert.equal(byOther.body.top[byOther.body.top.length - 1].id, owner.id) // last, after the everyone member

  // The owner sees their own level and place (self is always visible).
  const bySelf = await call(a, owner, 'GET', '/v1/boards/global')
  assert.equal(bySelf.body.me.id, owner.id)
  assert.equal(bySelf.body.me.level, 9)
  assert.equal(bySelf.body.me.place, 1) // level 9 ahead of the everyone member on level 2

  // Owner widens to everyone: the other viewer now sees the level (the visibility change invalidated the cache).
  await call(a, owner, 'PATCH', '/v1/me', { visibility: { level: 'everyone' } })
  const after = await call(a, other, 'GET', '/v1/boards/global')
  const ownerAfter = after.body.top.find((r) => r.id === owner.id)
  assert.equal(ownerAfter.level, 9)
  assert.equal(ownerAfter.place, 1)
})

test('Global board lists every member in rows (v2.1.6): same order as top, carries only place, id, name, level, rank, and top/me/count are unchanged', async () => {
  const { a } = appWithRpc({})
  const [me, f1, f2, f3] = await Promise.all([register(a), register(a), register(a), register(a)])
  for (const u of [me, f1, f2, f3]) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  await shareLevel(a, me, { level: 3, vis: 'everyone' })
  await shareLevel(a, f1, { level: 7, vis: 'everyone' })
  await shareLevel(a, f2, { level: 7, vis: 'everyone' })
  // f3 shares no level: last, no place ("Level hidden" on the app).

  const gb = await call(a, me, 'GET', '/v1/boards/global')
  assert.equal(gb.status, 200)
  // rows holds every member, in the ranked order (and here it equals the full top, since there are only 4).
  assert.equal(gb.body.rows.length, 4)
  assert.equal(gb.body.count, 4)
  assert.deepEqual(gb.body.rows.map((r) => r.id), gb.body.top.map((r) => r.id))
  assert.equal(gb.body.rows[gb.body.rows.length - 1].id, f3.id) // the no-level member is last

  // Each row carries only the public ranking fields, nothing else (no xp, no wallet, no look, no visibility).
  const allowed = new Set(['place', 'id', 'name', 'level', 'rank'])
  for (const r of gb.body.rows) for (const k of Object.keys(r)) assert.ok(allowed.has(k), `unexpected field ${k} on a Global row`)
  // The no-level row carries neither a place nor a level.
  const last = gb.body.rows[gb.body.rows.length - 1]
  assert.equal(last.place, undefined)
  assert.equal(last.level, undefined)

  // top (first 5), me and count are the same as before: unchanged for older app versions.
  assert.deepEqual(gb.body.top, gb.body.rows.slice(0, 5))
  assert.equal(gb.body.me.id, me.id)
  assert.equal(gb.body.me.place, 3)
})

test('Global board rows are capped at 500, while count stays the true member total', async () => {
  const { a } = appWithRpc({})
  const members = []
  for (let i = 0; i < 502; i++) members.push(await register(a))
  for (const u of members) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  const gb = await call(a, members[0], 'GET', '/v1/boards/global')
  assert.equal(gb.status, 200)
  assert.equal(gb.body.count, 502) // the true total
  assert.equal(gb.body.rows.length, 500) // the list itself is capped
  assert.equal(gb.body.top.length, 5) // top is still the first 5
})

// ---- linking a second wallet address (v1.7.11) --------------------------------------------------------------

test('a second wallet is linked, then a deposit from it counts on the Global board', async () => {
  const txByHash = {}
  const store = createMemoryStore()
  const a = makeApp(store, {}, { fetchTx: async (h) => txByHash[h] || null })
  const u = await register(a)
  await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  assert.equal((await call(a, u, 'GET', '/v1/me')).body.wallets, 1) // just the registration address

  const other = newKey() // the staking address's key, different from the registration one
  // Before linking, a deposit from `other` is refused.
  txByHash['a'.repeat(64)] = depFromPub(other.pub, 500, new Date().toISOString())
  assert.equal((await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: 'a'.repeat(64) })).body.reason, 'wrong_from')
  // Link it: wallets becomes 2.
  const link = await addWallet(a, u, other)
  assert.equal(link.status, 200)
  assert.equal(link.body.wallets, 2)
  assert.equal((await call(a, u, 'GET', '/v1/me')).body.wallets, 2)
  // Now the same deposit (fresh hash) counts.
  txByHash['b'.repeat(64)] = depFromPub(other.pub, 500, new Date().toISOString())
  const after = await call(a, u, 'POST', '/v1/me/xp/deposit', { tx: 'b'.repeat(64) })
  assert.equal(after.body.ok, true)
  assert.equal(after.body.reason, 'ok')
})

test('linking is idempotent for an already linked key', async () => {
  const { a } = appWithRpc({})
  const u = await register(a)
  const w = newKey()
  assert.equal((await addWallet(a, u, w)).body.wallets, 2)
  assert.equal((await addWallet(a, u, w)).body.wallets, 2) // same key again: no change
})

test('a wallet key that belongs to another user is refused (WALLET_TAKEN)', async () => {
  const { a } = appWithRpc({})
  const a1 = await register(a)
  const a2 = await register(a)
  const taken = await addWallet(a, a2, a1.wallet) // a1's registration wallet
  assert.equal(taken.status, 409)
  assert.equal(taken.body.error, 'WALLET_TAKEN')
})

test('a sixth wallet is refused (max 5)', async () => {
  const { a } = appWithRpc({})
  const u = await register(a) // wallet #1 (registration)
  for (let i = 0; i < 4; i++) assert.equal((await addWallet(a, u, newKey())).body.wallets, i + 2) // #2..#5
  const sixth = await addWallet(a, u, newKey())
  assert.equal(sixth.status, 409)
  assert.equal(sixth.body.error, 'TOO_MANY_WALLETS')
})

test('deleting the profile frees every linked wallet key', async () => {
  const { a, store } = appWithRpc({})
  const u = await register(a)
  const w = newKey()
  await addWallet(a, u, w)
  await call(a, u, 'DELETE', '/v1/me')
  // The linked key is free again: registering with it makes a brand-new user, not a restore of the deleted one.
  const reuse = await register(a, { wallet: w })
  assert.equal(reuse.restored, false)
  assert.ok(typeof reuse.id === 'string' && reuse.id !== u.id)
})

// ---- v2.1.8: the picked avatar id on board rows (never a picture, never the wallet) --------------------------
test('Friends board: a friend\'s picked avatar id rides on their row when they share it (friends or everyone); off carries none; own row always carries it', async () => {
  const { a } = appWithRpc({})
  const [me, f1, f2, f3] = await Promise.all([register(a), register(a), register(a), register(a)])
  await befriend(a, me, f1); await befriend(a, me, f2); await befriend(a, me, f3)
  for (const u of [me, f1, f2, f3]) await call(a, u, 'PUT', '/v1/me/boards', { friends: true, global: false })
  for (const u of [me, f1, f2, f3]) await shareLevel(a, u, { level: 3, xp: 100, vis: 'everyone' })
  await shareAvatar(a, me, { id: 'fox', vis: 'friends' })
  await shareAvatar(a, f1, { id: 'panda', vis: 'friends' })
  await shareAvatar(a, f2, { id: 'owl', vis: 'everyone' })
  // f3 leaves "Your avatar" off (the default): no id to show.
  const fb = await call(a, me, 'GET', '/v1/boards/friends')
  const byId = Object.fromEntries(fb.body.rows.map((r) => [r.id, r]))
  assert.equal(byId[me.id].avatar, 'fox') // own row always carries my avatar
  assert.equal(byId[f1.id].avatar, 'panda') // shared with friends
  assert.equal(byId[f2.id].avatar, 'owl') // shared with everyone (also visible to a friend)
  assert.equal('avatar' in byId[f3.id], false) // off: the Dibs default, no id
})

test('Global board: a picked avatar id rides only when shared with everyone; a friends-only avatar is hidden from others but shown to self; a Nimiq face / bad id never rides', async () => {
  const { a } = appWithRpc({})
  const [me, other, third] = await Promise.all([register(a), register(a), register(a)])
  for (const u of [me, other, third]) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  for (const u of [me, other, third]) await shareLevel(a, u, { level: 4, vis: 'everyone' })
  await shareAvatar(a, me, { id: 'fox', vis: 'everyone' })
  await shareAvatar(a, other, { id: 'panda', vis: 'friends' }) // friends-only: not shown on Global to a non-friend
  await call(a, third, 'PATCH', '/v1/me', { visibility: { avatar: 'everyone' }, avatar: 'nimiq' }) // a Nimiq face: no id stored
  const gb = await call(a, me, 'GET', '/v1/boards/global')
  const byId = Object.fromEntries(gb.body.rows.map((r) => [r.id, r]))
  assert.equal(byId[me.id].avatar, 'fox') // own row, everyone
  assert.equal('avatar' in byId[other.id], false) // friends-only avatar hidden on Global from a non-friend
  assert.equal('avatar' in byId[third.id], false) // a Nimiq Pay face never becomes a board id
  // other, viewing their own Global row, still sees their own avatar.
  const gbOther = await call(a, other, 'GET', '/v1/boards/global')
  assert.equal(gbOther.body.rows.find((r) => r.id === other.id).avatar, 'panda')
})

test('turning Your avatar off drops the board avatar id at once', async () => {
  const { a } = appWithRpc({})
  const u = await register(a)
  await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  await shareLevel(a, u, { level: 2, vis: 'everyone' })
  await shareAvatar(a, u, { id: 'fox', vis: 'everyone' })
  const before = await call(a, u, 'GET', '/v1/boards/global')
  assert.equal(before.body.rows.find((r) => r.id === u.id).avatar, 'fox')
  await call(a, u, 'PATCH', '/v1/me', { visibility: { avatar: 'off' } })
  const after = await call(a, u, 'GET', '/v1/boards/global')
  assert.equal('avatar' in after.body.rows.find((r) => r.id === u.id), false)
})
