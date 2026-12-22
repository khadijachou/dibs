// The Christmas giveaway eligibility list (GET /v1/admin/giveaway): the full set of Global-board members whose level is
// visible and at least minLevel, each as { n, name, level, rank, code } and nothing else, behind the FRIENDS_ADMIN_KEY
// gate. Set up real members through the signed routes (register, share level, join the board), then read the admin list.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { createMemoryStore } from './store.js'
import { makeApp } from './index.js'
import { sha256hex } from './crypto.js'

const KEY = 'test-friends-key'
const toHex = (u8) => Buffer.from(u8).toString('hex')
const utf8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'))
const concat = (...ps) => { const n = ps.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of ps) { o.set(p, i); i += p.length } return o }
const sha256hexLocal = (s) => toHex(sha256(utf8(s)))
const newKey = () => { const sk = ed25519.utils.randomSecretKey(); return { sk, pub: toHex(ed25519.getPublicKey(sk)) } }
const nimiqHash = (message) => { const m = utf8(message); return sha256(concat(Uint8Array.of(0x16), utf8('Nimiq Signed Message:\n'), utf8(String(m.length)), m)) }

let ipN = 0
async function register(a, name = 'Tester') {
  const dev = newKey(); const wallet = newKey()
  const t = new Date().toISOString()
  const message = `Dibs Friends: link this wallet\nDevice: ${dev.pub}\nTime: ${t}`
  const sig = toHex(ed25519.sign(nimiqHash(message), wallet.sk))
  const body = { name, devicePub: dev.pub, wallet: { message, publicKey: wallet.pub, signature: sig } }
  const res = await a.request('/v1/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.7.${ipN++ >> 8}.${ipN & 255}` }, body: JSON.stringify(body) })
  return { ...(await res.json()), dev, wallet }
}
function signed(dev, id, method, path, bodyText) {
  const ts = Date.now(); const nonce = toHex(randomBytes(16))
  const canonical = `${method}\n${path}\n${ts}\n${nonce}\n${sha256hexLocal(bodyText || '')}`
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
// Put a member on the Global board with a level shared at the given visibility ('everyone' shows on the board to all).
async function member(a, name, { level, rank = 'saver', vis = 'everyone', board = true } = {}) {
  const u = await register(a, name)
  if (board) await call(a, u, 'PUT', '/v1/me/boards', { friends: false, global: true })
  if (level !== undefined) {
    await call(a, u, 'PATCH', '/v1/me', { visibility: { level: vis } })
    await call(a, u, 'PUT', '/v1/me/shared', { level: { level, rank, xp: 0 } })
  }
  return u
}
const giveaway = (a, query = '', key = KEY) =>
  a.request(`/v1/admin/giveaway${query}`, { headers: key ? { 'x-admin-key': key } : {} })
const app = (env = { FRIENDS_ADMIN_KEY: KEY }) => makeApp(createMemoryStore(), env)

// ---- the gate ------------------------------------------------------------------------------------------------

test('giveaway: 404 when FRIENDS_ADMIN_KEY is not set (the route does not exist)', async () => {
  const a = makeApp(createMemoryStore(), {})
  const res = await giveaway(a, '?minLevel=3')
  assert.equal(res.status, 404)
})

test('giveaway: 401 on a wrong or missing key, no body', async () => {
  const a = app()
  const wrong = await giveaway(a, '?minLevel=3', 'nope')
  assert.equal(wrong.status, 401)
  assert.equal((await wrong.text()).length, 0)
  const none = await giveaway(a, '?minLevel=3', null)
  assert.equal(none.status, 401)
})

test('giveaway: no-store on the eligible list', async () => {
  const a = app()
  const res = await giveaway(a, '')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

// ---- minLevel ------------------------------------------------------------------------------------------------

test('giveaway: 400 on a bad minLevel; default 3 when absent', async () => {
  const a = app()
  for (const q of ['?minLevel=0', '?minLevel=101', '?minLevel=-1', '?minLevel=3.5', '?minLevel=abc', '?minLevel=']) {
    assert.equal((await giveaway(a, q)).status, 400, `expected 400 for ${q}`)
  }
  const def = await giveaway(a, '') // absent -> default 3
  assert.equal(def.status, 200)
  assert.equal((await def.json()).minLevel, 3)
  const ok = await giveaway(a, '?minLevel=100')
  assert.equal(ok.status, 200)
  assert.equal((await ok.json()).minLevel, 100)
})

// ---- who is in the list --------------------------------------------------------------------------------------

test('giveaway: only Global members with a visible level at or above minLevel', async () => {
  const a = app()
  await member(a, 'Ada', { level: 5 }) // in: on board, level 5 shared with everyone
  await member(a, 'Ben', { level: 3 }) // in: exactly the minimum
  await member(a, 'Cal', { level: 2 }) // out: below the minimum
  await member(a, 'Dot', { level: 9, vis: 'friends' }) // out: level hidden from others (friends-only)
  await member(a, 'Eve', { board: false, level: 8 }) // out: shares a level but not on the Global board
  await member(a, 'Fay', { board: true }) // out: on the board but never shared a level

  const res = await giveaway(a, '?minLevel=3')
  assert.equal(res.status, 200)
  const body = await res.json()
  const names = body.entries.map((e) => e.name)
  assert.deepEqual(names, ['Ada', 'Ben'])
  assert.equal(body.count, 2)
  assert.equal(body.excluded, 0)
})

test('giveaway: GIVEAWAY_EXCLUDE drops members by friend code and counts them without naming them', async () => {
  const env = { FRIENDS_ADMIN_KEY: KEY } // the exclude list is read live per request, so we set it once we know a code
  const a = makeApp(createMemoryStore(), env)
  const ada = await member(a, 'Ada', { level: 5 })
  await member(a, 'Ben', { level: 4 })
  // Exclude Ada by code, spelled lowercase and padded to prove trimming and case-insensitive matching; DIBS-ZZZZ is nobody.
  env.GIVEAWAY_EXCLUDE = ` ${ada.code.toLowerCase()} , DIBS-ZZZZ `
  const body = await (await giveaway(a, '?minLevel=3')).json()
  assert.equal(body.count, 1)
  assert.equal(body.entries[0].name, 'Ben')
  assert.equal(body.excluded, 1) // Ada excluded by code; DIBS-ZZZZ matched nobody
  assert.ok(!JSON.stringify(body).includes(ada.code), 'an excluded code must never appear in the response')
})

// ---- order, numbering, hash, and fields ----------------------------------------------------------------------

test('giveaway: sorted by name (case-insensitive) then id, with n running 1..count', async () => {
  const a = app()
  await member(a, 'bob', { level: 5 })
  await member(a, 'Ada', { level: 5 })
  await member(a, 'Cal', { level: 5 })
  const body = await (await giveaway(a, '?minLevel=3')).json()
  assert.deepEqual(body.entries.map((e) => e.name), ['Ada', 'bob', 'Cal']) // case-insensitive: Ada, bob, Cal
  assert.deepEqual(body.entries.map((e) => e.n), [1, 2, 3])
})

test('giveaway: two members with the same name are ordered by id, deterministically', async () => {
  const a = app()
  const one = await member(a, 'Sam', { level: 5 })
  const two = await member(a, 'Sam', { level: 5 })
  const body = await (await giveaway(a, '?minLevel=3')).json()
  const ids = [one.id, two.id].sort()
  // Both are named Sam; the list orders them by id. We cannot read ids from the entries (not exposed), but the order is
  // stable across calls, and the codes follow the id order.
  const again = await (await giveaway(a, '?minLevel=3')).json()
  assert.deepEqual(body.entries.map((e) => e.code), again.entries.map((e) => e.code))
  const codeById = { [one.id]: one.code, [two.id]: two.code }
  assert.deepEqual(body.entries.map((e) => e.code), ids.map((id) => codeById[id]))
})

test('giveaway: sha256 is the hex SHA-256 of JSON.stringify(entries)', async () => {
  const a = app()
  await member(a, 'Ada', { level: 7 })
  await member(a, 'Ben', { level: 3 })
  const body = await (await giveaway(a, '?minLevel=3')).json()
  assert.equal(body.sha256, sha256hex(JSON.stringify(body.entries)))
  assert.equal(body.sha256, sha256hexLocal(JSON.stringify(body.entries))) // independent re-check
  assert.match(body.sha256, /^[0-9a-f]{64}$/)
})

test('giveaway: an entry carries only n, name, level, rank, code', async () => {
  const a = app()
  await member(a, 'Ada', { level: 6, rank: 'planner' })
  const body = await (await giveaway(a, '?minLevel=3')).json()
  assert.equal(body.entries.length, 1)
  const e = body.entries[0]
  assert.deepEqual(Object.keys(e).sort(), ['code', 'level', 'n', 'name', 'rank'])
  assert.equal(e.name, 'Ada')
  assert.equal(e.level, 6)
  assert.equal(e.rank, 'planner')
  assert.match(e.code, /^DIBS-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,5}$/)
  // No wallet, device, avatar, xp, wishlist, id or visibility anywhere in the whole response.
  for (const k of ['id', 'xp', 'wallet', 'wk', 'wks', 'devices', 'avatar', 'visibility', 'wishlist', 'boards']) {
    assert.ok(!(k in e), `entry leaked ${k}`)
  }
})
