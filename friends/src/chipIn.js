// Chip in to a friend's goal (v2.2 Together, part 1). The owner turns on "Friends can chip in" for one saving goal; that
// publishes a small per-goal record so accepted friends see a Chip in button and can read the owner's wallet address to
// pay it directly on chain (lib/nimiq.js sendChipIn). This module stores and relays, it never calls the chain: both
// phones verify the transaction themselves (spec section 1). It keeps NO gift code, PIN, email, or friend wallet address.
//
// Three things live here, all prefixed fr::
//   - the owner's record  fr:chip:<ref>            { ref, ownerId, goalId, brandKey, value, pct, address, updatedAt }
//     indexed by owner     fr:chips:by:<ownerId>   so profiles can list it and DELETE /v1/me can remove it
//   - a sent notice       fr:chipnote:<ownerId>:<hash>   { ref, friendId, hash, nim, banner?, message?, sentAt }
//     indexed by owner     fr:chipnotes:<ownerId>  with a 30-day TTL, deleted once the owner marks it seen
//   - a per-friend daily rate-limit counter fr:chiprate:<friendId>:<utcday> (a count, auto-expiring)
import { validValue } from './rules.js'
import { validAddress } from './crypto.js'

export const REF_RE = /^[0-9a-z]{8}$/ // the 8-char record id, lowercase alphanumerics (matches the on-chain dibs:ci:<ref>)
export const GOAL_ID_RE = /^[0-9a-z-]{1,64}$/ // the goal id the app already makes (crypto.randomUUID or a numeric fallback)
export const HASH_RE = /^[0-9a-f]{64}$/ // a transaction hash
export const MAX_RECORDS = 20 // chip-in records one owner may hold (one per goal)
export const MAX_NOTICES = 100 // newest sent notices kept per owner; the oldest drop with their index entry (like gifts)
export const MAX_SENT_PER_DAY = 20 // chip-in notices one friend may post per UTC day (like direct gifts)
export const NOTICE_TTL_SEC = 30 * 24 * 60 * 60 // a notice not marked seen expires after 30 days (same as gifts' boxes)
export const HASH_TTL_SEC = 400 * 24 * 60 * 60 // the dedupe marker outlives the notice: 400 days, like the counters
const RATE_TTL_SEC = 2 * 24 * 60 * 60 // the daily counter only needs to outlive its own UTC day

const chipKey = (ref) => `fr:chip:${ref}`
const byOwnerKey = (ownerId) => `fr:chips:by:${ownerId}`
const noteKey = (ownerId, hash) => `fr:chipnote:${ownerId}:${hash}`
const notesKey = (ownerId) => `fr:chipnotes:${ownerId}`
// A dedupe marker, kept apart from the notice: a notice is deleted on "seen" and expires after 30 days, but the marker
// lives on (400 days, like counters) so a hash already credited can never be re-posted by another friend under their own
// name. Indexed per owner so DELETE /v1/me can remove it.
const hashKey = (ownerId, hash) => `fr:chiphash:${ownerId}:${hash}`
const hashesKey = (ownerId) => `fr:chiphashes:${ownerId}`
const rateKey = (friendId, day) => `fr:chiprate:${friendId}:${day}`
const utcDay = (iso) => String(iso || '').slice(0, 10)

// validate a nim amount: a positive, finite number with at most 6 decimals (and a sane upper bound). JSON sends a number.
export function validNim(v) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 1e12) return false
  const scaled = v * 1e6
  return Math.abs(scaled - Math.round(scaled)) < 1e-3 // no more than 6 decimal places
}

// Clean and validate the fields of a PUT /v1/me/chip/:ref body. Returns the normalized fields or null when anything is
// wrong (the route answers 400). value is optional (plan cards have none): '' when absent, else a valid value string.
export function cleanChipFields({ goalId, brandKey, value, pct, address } = {}) {
  if (typeof goalId !== 'string' || !GOAL_ID_RE.test(goalId)) return null
  if (typeof brandKey !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(brandKey)) return null
  if (!Number.isInteger(pct) || pct < 0 || pct > 100) return null
  if (!validAddress(address)) return null
  let v = ''
  if (value !== undefined && value !== null && value !== '') { if (!validValue(value)) return null; v = value }
  return { goalId, brandKey, value: v, pct, address: String(address).replace(/\s+/g, '').toUpperCase() }
}

export const getChip = (store, ref) => store.get(chipKey(ref))

// Create or update the owner's record for a ref. Only the owner may write it. Returns 'ok', 'forbidden' (the ref already
// belongs to another owner), or 'cap' (this owner is at MAX_RECORDS and this ref is new).
export async function putChip(store, ref, ownerId, fields) {
  const existing = await store.get(chipKey(ref))
  if (existing && existing.ownerId !== ownerId) return 'forbidden'
  if (!existing) {
    const refs = await store.smembers(byOwnerKey(ownerId))
    // count live records only (prune any index entries whose record is gone)
    let live = 0
    for (const r of refs) { if (await store.get(chipKey(r))) live += 1; else await store.srem(byOwnerKey(ownerId), r) }
    if (live >= MAX_RECORDS) return 'cap'
  }
  const rec = { ref, ownerId, goalId: fields.goalId, brandKey: fields.brandKey, value: fields.value, pct: fields.pct, address: fields.address, updatedAt: new Date().toISOString() }
  await store.set(chipKey(ref), rec)
  await store.sadd(byOwnerKey(ownerId), ref)
  return 'ok'
}

// Delete a record at once. Only the owner may delete it. Returns 'ok', 'not_found', or 'forbidden'.
export async function deleteChip(store, ref, ownerId) {
  const rec = await store.get(chipKey(ref))
  if (!rec) return 'not_found'
  if (rec.ownerId !== ownerId) return 'forbidden'
  await store.del(chipKey(ref))
  await store.srem(byOwnerKey(ownerId), ref)
  return 'ok'
}

// Every live record of an owner (prunes stale index entries). Used to annotate profile goals and to clean up on delete.
export async function chipsForOwner(store, ownerId) {
  const out = []
  for (const ref of await store.smembers(byOwnerKey(ownerId))) {
    const rec = await store.get(chipKey(ref))
    if (!rec) { await store.srem(byOwnerKey(ownerId), ref); continue }
    out.push(rec)
  }
  return out
}

// Annotate an owner's visible goals (from visibleProfile) with chipIn: true + ref, for each goal that has a record.
// Matches a record to a goal entry by brandKey, preferring an entry whose pct also matches, so the right goal is marked
// when a brand has more than one. The address is NEVER added here. Returns a new goals array; input is not mutated.
export async function annotateGoals(store, ownerId, goals) {
  if (!Array.isArray(goals) || !goals.length) return goals
  const recs = await chipsForOwner(store, ownerId)
  if (!recs.length) return goals
  const used = new Set()
  const take = (brandKey, pct) => {
    const pool = recs.filter((r, i) => r.brandKey === brandKey && !used.has(i))
    if (!pool.length) return null
    const exact = pool.find((r) => r.pct === pct) || pool[0]
    used.add(recs.indexOf(exact))
    return exact.ref
  }
  return goals.map((g) => {
    const ref = take(g.brandKey, g.pct)
    return ref ? { ...g, chipIn: true, ref } : g
  })
}

// A friend posts a sent notice for a ref. The caller must already be an accepted friend of the owner (the route checks).
// Returns 'ok', 'dup' (this hash was already posted for this owner: 409), or 'limit' (friend over MAX_SENT_PER_DAY: 429).
export async function addSentNotice(store, ownerId, friendId, { ref, hash, nim, banner = '', message = '' }) {
  const sentAt = new Date().toISOString()
  const day = utcDay(sentAt)
  const count = Number(await store.get(rateKey(friendId, day))) || 0
  if (count >= MAX_SENT_PER_DAY) return 'limit'
  // dedupe on the long-lived marker, not the notice: a hash already posted (by anyone) for this owner is rejected, so
  // nobody can re-post another friend's transaction under their own name - even after the owner opened the first notice.
  if (!(await store.setIfAbsent(hashKey(ownerId, hash), 1, HASH_TTL_SEC))) return 'dup'
  await store.sadd(hashesKey(ownerId), hash)
  const note = { ref, friendId, hash, nim, sentAt }
  if (banner) note.banner = banner
  if (message) note.message = message
  await store.set(noteKey(ownerId, hash), note)
  await store.sadd(notesKey(ownerId), hash)
  await store.expire(noteKey(ownerId, hash), NOTICE_TTL_SEC)
  await store.set(rateKey(friendId, day), count + 1)
  await store.expire(rateKey(friendId, day), RATE_TTL_SEC)
  await capNotices(store, ownerId)
  return 'ok'
}

// Keep the owner's newest MAX_NOTICES notices (by sentAt); drop the oldest with their index entries. Prunes stale members.
async function capNotices(store, ownerId) {
  const notes = []
  for (const hash of await store.smembers(notesKey(ownerId))) {
    const rec = await store.get(noteKey(ownerId, hash))
    if (!rec) { await store.srem(notesKey(ownerId), hash); continue }
    notes.push(rec)
  }
  if (notes.length <= MAX_NOTICES) return
  notes.sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : 0)) // oldest first
  for (const rec of notes.slice(0, notes.length - MAX_NOTICES)) {
    await store.del(noteKey(ownerId, rec.hash))
    await store.srem(notesKey(ownerId), rec.hash)
  }
}

// The owner's pending chip-in notices, newest first. Prunes stale (expired or missing) index members along the way.
export async function listNotices(store, ownerId) {
  const out = []
  for (const hash of await store.smembers(notesKey(ownerId))) {
    const rec = await store.get(noteKey(ownerId, hash))
    if (!rec) { await store.srem(notesKey(ownerId), hash); continue }
    out.push({ ref: rec.ref, friendId: rec.friendId, hash: rec.hash, nim: rec.nim, banner: rec.banner || '', message: rec.message || '', sentAt: rec.sentAt })
  }
  out.sort((a, b) => (a.sentAt > b.sentAt ? -1 : a.sentAt < b.sentAt ? 1 : 0)) // newest first
  return out
}

// The owner marks a notice seen: delete it. Idempotent. Returns 'ok' (deleted) or 'not_found'.
export async function seenNotice(store, ownerId, hash) {
  const rec = await store.get(noteKey(ownerId, hash))
  await store.srem(notesKey(ownerId), hash)
  if (!rec) return 'not_found'
  await store.del(noteKey(ownerId, hash))
  return 'ok'
}

// Delete account: drop every record the owner holds, every notice addressed to them, and every dedupe marker, with all
// three indexes. The markers go only on account delete, never on "seen" or the cap, so a live account keeps its history.
export async function dropChipFor(store, ownerId) {
  for (const ref of await store.smembers(byOwnerKey(ownerId))) await store.del(chipKey(ref))
  for (const hash of await store.smembers(notesKey(ownerId))) await store.del(noteKey(ownerId, hash))
  for (const hash of await store.smembers(hashesKey(ownerId))) await store.del(hashKey(ownerId, hash))
  await store.del(byOwnerKey(ownerId), notesKey(ownerId), hashesKey(ownerId))
}
