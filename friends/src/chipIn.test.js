// Chip in to a friend's goal (v2.2 Together, part 1). The owner publishes one record per goal while the switch is on;
// accepted friends read the address only via GET /v1/chip/:ref and post a sent notice after they verify the chain. These
// tests prove the owner-only record lifecycle, the friend-only reads, the address never leaking into a profile view, the
// per-owner hash dedupe, the daily rate limit, message/banner filtering, the owner inbox, and every cleanup path.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { createMemoryStore } from './store.js'
import { makeApp } from './index.js'
import { addressOf } from './crypto.js'
import { THX_ID_RE } from './chipIn.js'

const toHex = (u8) => Buffer.from(u8).toString('hex')
const utf8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'))
const concat = (...ps) => { const n = ps.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of ps) { o.set(p, i); i += p.length } return o }
const sha256hex = (s) => toHex(sha256(utf8(s)))
const newKey = () => { const sk = ed25519.utils.randomSecretKey(); return { sk, pub: toHex(ed25519.getPublicKey(sk)) } }
const nimiqHash = (message) => { const m = utf8(message); return sha256(concat(Uint8Array.of(0x16), utf8('Nimiq Signed Message:\n'), utf8(String(m.length)), m)) }
const walletSign = (sk, message) => toHex(ed25519.sign(nimiqHash(message), sk))
const hash64 = () => toHex(randomBytes(32))
const ref8 = (s = '') => (s || toHex(randomBytes(8))).slice(0, 8) // 16 hex chars -> first 8, all [0-9a-f]

let ipN = 0
async function register(a, { name = 'U', dev = newKey(), wallet = newKey() } = {}) {
  const t = new Date().toISOString()
  const message = `Dibs Friends: link this wallet\nDevice: ${dev.pub}\nTime: ${t}`
  const body = { name, devicePub: dev.pub, wallet: { message, publicKey: wallet.pub, signature: walletSign(wallet.sk, message) } }
  const res = await a.request('/v1/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.4.${ipN++ >> 8}.${ipN & 255}` }, body: JSON.stringify(body) })
  const j = await res.json()
  return { id: j.id, dev, wallet, code: j.code, address: addressOf(wallet.pub) }
}
function signedHeaders(dev, id, method, path, bodyText) {
  const ts = Date.now(); const nonce = toHex(randomBytes(16))
  const canonical = `${method}\n${path}\n${ts}\n${nonce}\n${sha256hex(bodyText || '')}`
  return { 'X-Dibs-Id': id, 'X-Dibs-Ts': String(ts), 'X-Dibs-Nonce': nonce, 'X-Dibs-Sig': toHex(ed25519.sign(utf8(canonical), dev.sk)) }
}
async function call(a, who, method, path, bodyObj) {
  const bodyText = bodyObj === undefined ? '' : JSON.stringify(bodyObj)
  const headers = signedHeaders(who.dev, who.id, method, path, bodyText)
  const init = { method, headers }
  if (method !== 'GET') { headers['content-type'] = 'application/json'; init.body = bodyText }
  const res = await a.request(path, init)
  return { status: res.status, body: await res.json().catch(() => null) }
}
const user = async (a, name) => register(a, { name })
async function befriend(a, x, y) {
  await call(a, x, 'POST', '/v1/invites', { code: y.code })
  await call(a, y, 'POST', '/v1/invites', { code: x.code })
}
// A valid chip-in record body. The owner's address is a real Nimiq address (derived from the owner's wallet key).
const recBody = (owner, over = {}) => ({ goalId: 'a1b2c3d4-e5f6-4789-ab12-001122334455', brandKey: 'steam', value: '20 USD', pct: 40, address: owner.address, ...over })

test('create, update and delete by the owner; 403 for others', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()

  const made = await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  assert.equal(made.status, 200); assert.equal(made.body.ref, ref)

  // Update: same owner, new pct.
  const upd = await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O, { pct: 55 }))
  assert.equal(upd.status, 200)
  const read = await call(a, F, 'GET', `/v1/chip/${ref}`)
  assert.equal(read.status, 200); assert.equal(read.body.pct, 55)

  // Another user cannot overwrite or delete it.
  const steal = await call(a, F, 'PUT', `/v1/me/chip/${ref}`, recBody(F))
  assert.equal(steal.status, 403)
  const stealDel = await call(a, F, 'DELETE', `/v1/me/chip/${ref}`)
  assert.equal(stealDel.status, 403)

  // Owner deletes: the friend read is then 404.
  const del = await call(a, O, 'DELETE', `/v1/me/chip/${ref}`)
  assert.equal(del.status, 200)
  assert.equal((await call(a, F, 'GET', `/v1/chip/${ref}`)).status, 404)
  assert.equal((await call(a, O, 'DELETE', `/v1/me/chip/${ref}`)).status, 404)
})

test('400 on a bad ref, address or pct', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen')
  assert.equal((await call(a, O, 'PUT', '/v1/me/chip/BADREF12', recBody(O))).status, 400) // uppercase
  assert.equal((await call(a, O, 'PUT', '/v1/me/chip/short', recBody(O))).status, 400) // not 8 chars
  assert.equal((await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O, { address: 'NQ00 NOTA REAL ADDR' }))).status, 400)
  assert.equal((await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O, { pct: 140 }))).status, 400)
  assert.equal((await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O, { pct: 3.5 }))).status, 400)
  assert.equal((await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O, { brandKey: 'Not A Brand' }))).status, 400)
  assert.equal((await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O, { goalId: 'bad id!' }))).status, 400)
})

test('friend read 200, stranger read 404, missing 404, and the address never appears in profile views', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay'); const S = await user(a, 'Stu')
  await befriend(a, O, F)
  // Owner shares goals so the friend profile carries them.
  await call(a, O, 'PATCH', '/v1/me', { visibility: { goals: 'friends' } })
  await call(a, O, 'PUT', '/v1/me/shared', { goals: [{ brandKey: 'steam', pct: 40, value: '20 USD' }] })
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))

  const fr = await call(a, F, 'GET', `/v1/chip/${ref}`)
  assert.equal(fr.status, 200)
  assert.deepEqual(fr.body, { ref, brandKey: 'steam', value: '20 USD', pct: 40, address: O.address })

  // A stranger (not a friend) gets the indistinguishable 404; a missing ref also 404.
  assert.equal((await call(a, S, 'GET', `/v1/chip/${ref}`)).status, 404)
  assert.equal((await call(a, F, 'GET', `/v1/chip/${ref8()}`)).status, 404)

  // The goal carries chipIn + ref on the friend profile and on /me/as-friend, but NEVER the address.
  const prof = await call(a, F, 'GET', `/v1/users/${O.id}`)
  const g = prof.body.goals.find((x) => x.brandKey === 'steam')
  assert.equal(g.chipIn, true); assert.equal(g.ref, ref)
  assert.ok(!JSON.stringify(prof.body).includes(O.address), 'address must not appear in the profile')
  const asFriend = await call(a, O, 'GET', '/v1/me/as-friend')
  const g2 = asFriend.body.goals.find((x) => x.brandKey === 'steam')
  assert.equal(g2.chipIn, true); assert.equal(g2.ref, ref)
  assert.ok(!JSON.stringify(asFriend.body).includes(O.address))
})

test('sent: accepted friend 201, stranger 404, duplicate hash 409, message filtering', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay'); const S = await user(a, 'Stu')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))

  // A stranger cannot post (same 404 as a missing record).
  assert.equal((await call(a, S, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 1000 })).status, 404)

  // A bad hash, a non-positive nim, too many decimals, a link message and a bad banner are each refused.
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: 'nothex', nim: 1000 })).status, 400)
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 0 })).status, 400)
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 1.1234567 })).status, 400)
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 10, message: 'go to shop.com/deal' })).status, 400)
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 10, banner: 'party' })).status, 400)

  const h = hash64()
  const ok = await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1500.5, banner: 'thanks', message: 'Here you go' })
  assert.equal(ok.status, 201)
  // Same hash again (even by the same friend) is rejected.
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1500.5 })).status, 409)
})

test('sent: rate limit per friend per day', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  for (let i = 0; i < 20; i++) {
    const r = await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 1 })
    assert.equal(r.status, 201, `send ${i} should pass`)
  }
  const over = await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: hash64(), nim: 1 })
  assert.equal(over.status, 429)
})

test('owner inbox lists newest-first, and seen deletes', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h1 = hash64(); const h2 = hash64()
  await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h1, nim: 1000, message: 'one' })
  await new Promise((r) => setTimeout(r, 5)) // distinct sentAt so the order is deterministic
  await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h2, nim: 2000, banner: 'thanks' })

  const me = await call(a, O, 'GET', '/v1/me')
  assert.equal(me.body.chipIns.length, 2)
  assert.equal(me.body.chipIns[0].hash, h2) // newest first
  assert.equal(me.body.chipIns[0].nim, 2000)
  assert.equal(me.body.chipIns[0].banner, 'thanks')
  assert.equal(me.body.chipIns[1].hash, h1)
  assert.equal(me.body.chipIns[1].friendId, F.id)
  assert.equal(me.body.chipIns[1].message, 'one')

  const seen = await call(a, O, 'POST', `/v1/me/chip-ins/${h1}/seen`)
  assert.equal(seen.status, 200)
  const me2 = await call(a, O, 'GET', '/v1/me')
  assert.equal(me2.body.chipIns.length, 1)
  assert.equal(me2.body.chipIns[0].hash, h2)
})

test('DELETE /v1/me cleans up records, indexes and notices', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = hash64()
  await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 100 })

  await call(a, O, 'DELETE', '/v1/me')
  // The record, its owner index, the notice index AND the dedupe markers are all gone.
  assert.equal(await store.get(`fr:chip:${ref}`), null)
  assert.deepEqual(await store.smembers(`fr:chips:by:${O.id}`), [])
  assert.deepEqual(await store.smembers(`fr:chipnotes:${O.id}`), [])
  assert.equal(await store.get(`fr:chiphash:${O.id}:${h}`), null)
  assert.deepEqual(await store.smembers(`fr:chiphashes:${O.id}`), [])
})

test('duplicate hash is still blocked after the owner marks the notice seen', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay'); const G = await user(a, 'Gil')
  await befriend(a, O, F); await befriend(a, O, G)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = hash64()

  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1000 })).status, 201)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/seen`)).status, 200)
  // The notice is gone from the inbox, but another friend re-posting the same transaction is still refused.
  assert.equal((await call(a, O, 'GET', '/v1/me')).body.chipIns.length, 0)
  const again = await call(a, G, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1000 })
  assert.equal(again.status, 409)
  assert.equal((await call(a, O, 'GET', '/v1/me')).body.chipIns.length, 0) // nothing re-credited
})

test('duplicate hash is still blocked after the notice is capped out', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay'); const G = await user(a, 'Gil')
  await befriend(a, O, F); await befriend(a, O, G)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  // Seed the owner's inbox with 100 newer notices directly, so the next real post is the oldest and the cap evicts it.
  for (let i = 0; i < 100; i++) {
    const fake = hash64()
    await store.set(`fr:chipnote:${O.id}:${fake}`, { ref, friendId: G.id, hash: fake, nim: 1, sentAt: `2099-01-01T00:00:${String(i % 60).padStart(2, '0')}.000Z` })
    await store.sadd(`fr:chipnotes:${O.id}`, fake)
  }
  const h = hash64() // sentAt is "now", older than every seeded 2099 notice, so the cap drops this one
  assert.equal((await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1000 })).status, 201)
  // The notice was evicted by the 100-notice cap, so it is not in the inbox...
  assert.ok(!(await call(a, O, 'GET', '/v1/me')).body.chipIns.some((n) => n.hash === h))
  // ...but the marker survives, so re-posting the same hash is still refused.
  assert.equal((await call(a, G, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1000 })).status, 409)
})

// ---- thanks (v2.2.2) --------------------------------------------------------------------------------------------
// Helper: post a chip-in and return its hash, so the owner has something to thank.
async function chipIn(a, O, F, ref, over = {}) {
  const h = hash64()
  const r = await call(a, F, 'POST', `/v1/chip/${ref}/sent`, { hash: h, nim: 1000, ...over })
  assert.equal(r.status, 201)
  return h
}

test('thanks: 200, the friend sees it, seen deletes it, and the notice carries no nim/address/hash', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O)) // brandKey 'steam'
  const h = await chipIn(a, O, F, ref)

  const thx = await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, { message: 'Thank you!' })
  assert.equal(thx.status, 200); assert.deepEqual(thx.body, { ok: true })

  // The friend's /v1/me lists the thanks; the owner's own /v1/me has none (thanks are for the friend).
  const fme = await call(a, F, 'GET', '/v1/me')
  assert.equal(fme.body.chipThanks.length, 1)
  const n = fme.body.chipThanks[0]
  assert.equal(n.ownerId, O.id); assert.equal(n.brandKey, 'steam'); assert.equal(n.message, 'Thank you!')
  assert.ok(THX_ID_RE.test(n.id)); assert.ok(n.at)
  // No amount, address or hash anywhere in the notice.
  assert.deepEqual(Object.keys(n).sort(), ['at', 'brandKey', 'id', 'message', 'ownerId'])
  assert.ok(!('nim' in n) && !('address' in n) && !('hash' in n))
  assert.ok(!JSON.stringify(n).includes(h) && !JSON.stringify(n).includes(O.address))
  assert.equal((await call(a, O, 'GET', '/v1/me')).body.chipThanks.length, 0)

  // Seen deletes it (idempotent), and the id must be 16 hex.
  assert.equal((await call(a, F, 'POST', `/v1/me/chip-thanks/${n.id}/seen`)).status, 200)
  assert.equal((await call(a, F, 'GET', '/v1/me')).body.chipThanks.length, 0)
  assert.equal((await call(a, F, 'POST', `/v1/me/chip-thanks/${n.id}/seen`)).status, 200) // idempotent
  assert.equal((await call(a, F, 'POST', `/v1/me/chip-thanks/nothex/seen`)).status, 400)
})

test('thanks: a second thanks for the same hash gives 409', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = await chipIn(a, O, F, ref)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, {})).status, 200)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, { message: 'again' })).status, 409)
  // Only the first thanks reached the friend.
  assert.equal((await call(a, F, 'GET', '/v1/me')).body.chipThanks.length, 1)
})

test('thanks: an empty message is allowed and the notice then has no message field', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = await chipIn(a, O, F, ref)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, {})).status, 200)
  const n = (await call(a, F, 'GET', '/v1/me')).body.chipThanks[0]
  assert.equal(n.message, '') // listThanks returns '' when no message was stored
})

test('thanks: a removed friend gives 403', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = await chipIn(a, O, F, ref)
  await call(a, O, 'DELETE', `/v1/friends/${F.id}`) // the owner removes the friend
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, {})).status, 403)
})

test('thanks: no marker gives 404, and an old flag marker (pre-2.2.2) gives 404', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  // No chip-in posted for this hash: no marker.
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${hash64()}/thanks`, {})).status, 404)
  // An old marker that still holds the flag 1 (no friendId): cannot be thanked.
  const old = hash64()
  await store.set(`fr:chiphash:${O.id}:${old}`, 1)
  await store.sadd(`fr:chiphashes:${O.id}`, old)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${old}/thanks`, {})).status, 404)
})

test('thanks: a bad hash or a link message gives 400', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = await chipIn(a, O, F, ref)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/nothex/thanks`, {})).status, 400)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, { message: 'see shop.com/deal' })).status, 400)
})

test('thanks: the daily limit gives 429 (per owner per day)', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  // The chip-in post itself caps at 20/friend/day, so seed 21 markers directly (what a posted chip-in leaves behind).
  const hashes = Array.from({ length: 21 }, () => hash64())
  for (const h of hashes) { await store.set(`fr:chiphash:${O.id}:${h}`, { friendId: F.id, brandKey: 'steam' }); await store.sadd(`fr:chiphashes:${O.id}`, h) }
  for (let i = 0; i < 20; i++) assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${hashes[i]}/thanks`, {})).status, 200, `thanks ${i}`)
  assert.equal((await call(a, O, 'POST', `/v1/me/chip-ins/${hashes[20]}/thanks`, {})).status, 429)
})

test('thanks: DELETE /v1/me cleans up for both the owner and the friend', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen'); const F = await user(a, 'Fay')
  await befriend(a, O, F)
  const ref = ref8()
  await call(a, O, 'PUT', `/v1/me/chip/${ref}`, recBody(O))
  const h = await chipIn(a, O, F, ref)
  const thx = await call(a, O, 'POST', `/v1/me/chip-ins/${h}/thanks`, { message: 'Thank you!' })
  assert.equal(thx.status, 200)
  const id = (await call(a, F, 'GET', '/v1/me')).body.chipThanks[0].id

  // The owner deletes the account: their thanks markers and index go.
  await call(a, O, 'DELETE', '/v1/me')
  assert.equal(await store.get(`fr:chipthx:${O.id}:${h}`), null)
  assert.deepEqual(await store.smembers(`fr:chipthxs:${O.id}`), [])
  // The friend deletes the account: their received thanks notice and index go.
  await call(a, F, 'DELETE', '/v1/me')
  assert.equal(await store.get(`fr:thxnote:${F.id}:${id}`), null)
  assert.deepEqual(await store.smembers(`fr:thxnotes:${F.id}`), [])
})

test('the 20-record cap', async () => {
  const store = createMemoryStore()
  const a = makeApp(store, {})
  const O = await user(a, 'Owen')
  for (let i = 0; i < 20; i++) {
    const r = await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O))
    assert.equal(r.status, 200, `record ${i} should be created`)
  }
  const over = await call(a, O, 'PUT', `/v1/me/chip/${ref8()}`, recBody(O))
  assert.equal(over.status, 429)
  // Updating an existing record is still fine (not a new one).
})
