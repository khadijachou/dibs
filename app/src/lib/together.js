// Together, part 2 (v2.2.2): the owner says thanks for a chip in, the friend who chipped in sees the thanks. This module
// holds the pure rules (who contributed to a goal, how their names read, which chip-in a thanks belongs to), the phone
// storage (spec section 4) and the small signed Friends client. Display and relay only: no chain read, no money call.
//
// Two sides:
//   - Owner: marks a chip-in hash thanked (dibs.chip.thanked) after a 200/409, and remembers which goals have shown the
//     "together" sheet (dibs.together.shown). The send goes through POST /v1/me/chip-ins/:hash/thanks.
//   - Friend: keeps the thanks notices they received (dibs.chip.thanks) for the Home moment and the History row, and
//     marks each seen on the server once stored (POST /v1/me/chip-thanks/:id/seen).
// No amount, address, code or hash is ever stored in a friend's notice (the server strips them); the owner's `thanked`
// set holds only the chip-in hashes it already has (the same hashes the inbox carries).
import { friendInfo } from './friends.js'
import { request } from './friends.js'

export const HASH_RE = /^[0-9a-f]{64}$/ // a chip-in transaction hash (lowercased)
export const THX_ID_RE = /^[0-9a-f]{16}$/ // a thanks notice id (server-generated, 16 hex)
const MAX_THANKS = 100 // received-thanks kept on the friend's phone (spec section 4), like the server cap

const K = {
  thanked: 'dibs.chip.thanked', // owner: [hash] a thanks was sent for
  hidden: 'dibs.chip.thxHidden', // owner: [hash] the server refused a thanks for (403/404): never offer it again
  thanks: 'dibs.chip.thanks', // friend: [{ id, ownerId, brandKey, message, at, shown }] received
  shown: 'dibs.together.shown', // owner: [goalId] the together sheet has shown for
}
const readJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v == null ? fb : (JSON.parse(v) ?? fb) } catch { return fb } }
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const readArr = (k) => { const v = readJSON(k, []); return Array.isArray(v) ? v : [] }

// ---- owner: the thanked set (dibs.chip.thanked) ------------------------------------------------------------------
export const isThanked = (hash) => readArr(K.thanked).includes(hash)
export function markThanked(hash) {
  if (!hash) return
  const list = readArr(K.thanked)
  if (!list.includes(hash)) { list.push(hash); writeJSON(K.thanked, list) }
}

// The server refused a thanks for this chip-in (403 the friend is gone, 404 no marker / an old marker): hide the button
// for it so the owner is not offered a thanks that can never send. Distinct from `thanked`, which shows "Thanks sent".
export const isThxHidden = (hash) => readArr(K.hidden).includes(hash)
export function markThxHidden(hash) {
  if (!hash) return
  const list = readArr(K.hidden)
  if (!list.includes(hash)) { list.push(hash); writeJSON(K.hidden, list) }
}

// ---- owner: the together sheet seen set (dibs.together.shown) ----------------------------------------------------
export const togetherShown = (goalId) => readArr(K.shown).includes(goalId)
export function markTogetherShown(goalId) {
  if (!goalId) return
  const list = readArr(K.shown)
  if (!list.includes(goalId)) { list.push(goalId); writeJSON(K.shown, list) }
}

// ---- owner: the send (signed, through lib/friends.js request) ---------------------------------------------------
// POST /v1/me/chip-ins/:hash/thanks { message? }. The server answers 200 { ok:true } (stored), 409 (already thanked),
// 403 (the friend is no longer accepted), 404 (no marker / an old marker), 400 (bad hash or message). The caller maps
// the HTTP status; an empty message is sent as '' (the notice then carries no message).
export const sendThanks = (hash, message = '') => request('POST', `/v1/me/chip-ins/${encodeURIComponent(hash)}/thanks`, { message })

// Map the thanks endpoint's outcome to what the phone does (spec section 1): 'sent' (200 stored, or 409 already there:
// mark thanked, show "Thanks sent"), 'hidden' (403 the friend is gone, 404 no marker: the thanks can't be sent, hide the
// button for this hash), or 'retry' (anything else, e.g. a network error: keep the sheet open). A resolved request has
// no status (treated as 200); a refusal arrives as a thrown e.status.
export function thanksResult(status) {
  if (status == null || status === 200 || status === 204 || status === 409) return 'sent'
  if (status === 403 || status === 404) return 'hidden'
  return 'retry'
}

// ---- friend: mark a received thanks seen (the server deletes it). Idempotent.
export const markThanksSeen = (id) => request('POST', `/v1/me/chip-thanks/${encodeURIComponent(id)}/seen`)

// ---- friend: the received-thanks store (dibs.chip.thanks) -------------------------------------------------------
export const getThanks = () => readArr(K.thanks)

// Store the thanks notices from /v1/me (chipThanks), newest kept, deduped by id, capped at 100. Returns the entries that
// were new this call (so the caller queues one Home moment each and marks them seen). A malformed entry is skipped.
export function storeThanks(list) {
  if (!Array.isArray(list) || !list.length) return []
  const have = getThanks()
  const seen = new Set(have.map((e) => e.id))
  const fresh = []
  for (const n of list) {
    const id = n?.id
    if (typeof id !== 'string' || !THX_ID_RE.test(id) || seen.has(id)) continue
    seen.add(id)
    fresh.push({ id, ownerId: n.ownerId || '', brandKey: n.brandKey || '', message: n.message || '', at: n.at || new Date().toISOString(), shown: false })
  }
  if (!fresh.length) return []
  // newest first, capped
  const next = [...fresh, ...have].slice(0, MAX_THANKS)
  writeJSON(K.thanks, next)
  return fresh
}

// Mark a stored thanks as "its Home moment has played" (so it never queues twice). Idempotent.
export function markThanksMomentShown(id) {
  const list = getThanks()
  let changed = false
  for (const e of list) if (e.id === id && !e.shown) { e.shown = true; changed = true }
  if (changed) writeJSON(K.thanks, list)
}

// ---- pure: contributors of a goal (spec section 2) -------------------------------------------------------------
// The friend ids that chipped in to this goal, in first-deposit order, each once. Read from the goal's deposits: a
// chip-in deposit carries `from` (the friend id). No amount, no ranking.
export function contributorIds(goal) {
  const out = []
  const seen = new Set()
  for (const d of (goal?.deposits || [])) {
    const id = d?.from
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

// The chip-in hash to thank for a contributor: the first chip-in deposit from them that carries a chipHash. null when
// none (an old deposit saved before 2.2.2 has no hash, so it cannot be thanked).
export function chipHashFor(goal, friendId) {
  for (const d of (goal?.deposits || [])) if (d?.from === friendId && d.chipHash) return d.chipHash
  return null
}

// The live contributors of a goal: each { id, name, hash } in first-deposit order, dropping any friend no longer in the
// friends list (friendInfo missing). `info` and `hashFor` are injectable for the tests. hash may be null (un-thankable).
export function liveContributors(goal, { info = friendInfo, hashFor = (id) => chipHashFor(goal, id) } = {}) {
  const out = []
  for (const id of contributorIds(goal)) {
    const f = info(id)
    if (!f) continue // a removed friend is left out of the names
    out.push({ id, name: f.name || '', avatar: f.avatar || null, look: f.look || null, hash: hashFor(id) })
  }
  return out
}

// The first live contributor whose chip-in has not been thanked (for the together sheet's "Say thanks" button). null
// when every live contributor is thanked (or none can be thanked): the button is then hidden. `thanked` is injectable.
export function firstUnthanked(goal, { info = friendInfo, thanked = isThanked, hidden = isThxHidden } = {}) {
  for (const c of liveContributors(goal, { info })) if (c.hash && !thanked(c.hash) && !hidden(c.hash)) return c
  return null
}

// Join contributor names for the title (spec section 2): 1 "{a}", 2 "{a} and {b}", 3 "{a}, {b} and {c}", 4+ "{a}, {b}
// and {n} others". Pure; the component passes t and the resolved names.
export const joinNames = (t, names) => names.length <= 1 ? (names[0] || '')
  : names.length === 2 ? t('tg_join2', { a: names[0], b: names[1] })
    : names.length === 3 ? t('tg_join3', { a: names[0], b: names[1], c: names[2] })
      : t('tg_joinN', { a: names[0], b: names[1], n: names.length - 2 })
