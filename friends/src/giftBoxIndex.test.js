// The 30-day gift box sweep (giftBoxIndex.js): a sealed box that nobody reads again is still dropped on time, not left
// in the store forever. The index holds record keys only (no ciphertext). These tests drive the gift functions and the
// sweep directly (no HTTP), with an injected clock for the cutoff.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryStore } from './store.js'
import { claim, markSent, deliverBoxes, openGift, BOX_TTL_MS } from './gifts.js'
import { createDirectGift, deliverDirectBoxes, openDirectGift } from './directGifts.js'
import { sweepExpiredBoxes, BOX_INDEX_KEY } from './giftBoxIndex.js'

const OWNER = 'owneridbase32'
const GIVER = 'giveridbase32'
const claimKey = (owner, brand) => `fr:claim:${owner}:${brand}`
const giftKey = (id) => `fr:dgift:${id}`
const box = (to = 'devpub', ct = 'SECRET-CIPHERTEXT') => ({ to, eph: 'eph', iv: 'iv', ct })

// A sent wishlist claim with one delivered box.
async function deliveredClaim(store, brand = 'steam') {
  assert.equal(await claim(store, OWNER, brand, GIVER), 'claimed')
  assert.equal(await markSent(store, OWNER, brand, GIVER), 'sent')
  assert.equal(await deliverBoxes(store, OWNER, brand, GIVER, [box()]), 'ok')
}

test('index holds the record key only, no ciphertext', async () => {
  const store = createMemoryStore()
  await deliveredClaim(store)
  const members = await store.smembers(BOX_INDEX_KEY)
  assert.deepEqual(members, [claimKey(OWNER, 'steam')])
  assert.ok(!JSON.stringify(members).includes('SECRET'), 'the index never carries box content')
})

test('a delivered record older than 30 days loses its boxes on a sweep without being read', async () => {
  const store = createMemoryStore()
  await deliveredClaim(store)
  const later = Date.now() + BOX_TTL_MS + 1000 // just past the 30 days, record never read since delivery
  const r = await sweepExpiredBoxes(store, { now: later })
  assert.deepEqual(r, { checked: 1, dropped: 1 })
  const rec = await store.get(claimKey(OWNER, 'steam'))
  assert.equal(rec.state, 'sent', 'the claim and its history stay')
  assert.equal(rec.boxes, undefined, 'the sealed boxes are gone')
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [], 'and the index entry is dropped')
})

test('a younger delivered record keeps its boxes', async () => {
  const store = createMemoryStore()
  await deliveredClaim(store)
  const soon = Date.now() + BOX_TTL_MS - 1000 // still inside the 30 days
  const r = await sweepExpiredBoxes(store, { now: soon })
  assert.deepEqual(r, { checked: 1, dropped: 0 })
  const rec = await store.get(claimKey(OWNER, 'steam'))
  assert.ok(Array.isArray(rec.boxes) && rec.boxes.length === 1, 'boxes still there')
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [claimKey(OWNER, 'steam')], 'still indexed')
})

test('opening removes the index entry, so the sweep has nothing to do', async () => {
  const store = createMemoryStore()
  await deliveredClaim(store)
  assert.equal(await openGift(store, OWNER, 'steam'), 'ok')
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [], 'open drops the index entry')
  const r = await sweepExpiredBoxes(store, { now: Date.now() + BOX_TTL_MS + 1000 })
  assert.deepEqual(r, { checked: 0, dropped: 0 })
})

test('a second sweep changes nothing (idempotent)', async () => {
  const store = createMemoryStore()
  await deliveredClaim(store)
  const later = Date.now() + BOX_TTL_MS + 1000
  await sweepExpiredBoxes(store, { now: later })
  const second = await sweepExpiredBoxes(store, { now: later })
  assert.deepEqual(second, { checked: 0, dropped: 0 })
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [])
})

test('direct gifts are swept the same way', async () => {
  const store = createMemoryStore()
  const giftId = 'a'.repeat(32)
  assert.equal(await createDirectGift(store, { giftId, giver: GIVER, receiver: OWNER, brandKey: 'steam' }), 'created')
  assert.equal(await deliverDirectBoxes(store, giftId, GIVER, [box()]), 'ok')
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [giftKey(giftId)])
  const r = await sweepExpiredBoxes(store, { now: Date.now() + BOX_TTL_MS + 1000 })
  assert.deepEqual(r, { checked: 1, dropped: 1 })
  assert.equal((await store.get(giftKey(giftId))).boxes, undefined)
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [])
  // opening a direct gift also drops its index entry
  const g2 = 'b'.repeat(32)
  await createDirectGift(store, { giftId: g2, giver: GIVER, receiver: OWNER, brandKey: 'nike' })
  await deliverDirectBoxes(store, g2, GIVER, [box()])
  assert.equal(await openDirectGift(store, g2, OWNER), 'ok')
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [])
})

test('the sweep never throws when the index points at a record that is already gone', async () => {
  const store = createMemoryStore()
  await store.sadd(BOX_INDEX_KEY, 'fr:claim:ghost:steam') // stale entry, no record behind it
  const r = await sweepExpiredBoxes(store, { now: Date.now() })
  assert.deepEqual(r, { checked: 1, dropped: 0 })
  assert.deepEqual(await store.smembers(BOX_INDEX_KEY), [], 'the stale entry is cleaned up')
})
